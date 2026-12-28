import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/verifyAdminServer";
import { getSupabaseServerClient } from "@/lib/supabase";
import { getCelpipTaskSpec } from "@/lib/celpipCanonicalSpec";
import { CELPIP_20_TASKS, checkDuplicateContent } from "@/lib/celpipPublishGate";
import type { SkillKey } from "@/lib/questionsRepo";

const STUDIO_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
];

const OFFICIAL_S4_PROMPT =
  "In this picture, what do you think will most probably happen next?";

const VALID_CELPIP_CODES = new Set(CELPIP_20_TASKS.map((t) => t.code));

async function fetchGeminiWithFallback(apiKey: string, payload: unknown): Promise<Response> {
  let lastRes: Response | null = null;
  for (const model of STUDIO_GEMINI_MODELS) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
    if (res.ok) return res;
    lastRes = res;
    if (![404, 429, 500, 502, 503, 504].includes(res.status)) return res;
  }
  return lastRes as Response;
}

function normalizeCelpipTaskCode(raw: unknown): string | null {
  const clean = String(raw || "")
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, "_");
  if (VALID_CELPIP_CODES.has(clean)) return clean;
  const shortMatch = clean.match(/^(?:celpip_?)?([wlsr])(\d)$/);
  if (shortMatch) {
    const candidate = `celpip_${shortMatch[1]}${shortMatch[2]}`;
    if (VALID_CELPIP_CODES.has(candidate)) return candidate;
  }
  return null;
}

function inferSkill(code: string): SkillKey {
  if (code.startsWith("celpip_w")) return "writing";
  if (code.startsWith("celpip_s")) return "speaking";
  if (code.startsWith("celpip_r")) return "reading";
  if (code.startsWith("celpip_l")) return "listening";
  return "writing";
}

function makeHash(seed: string): string {
  return crypto.createHash("sha256").update(seed.trim().toLowerCase()).digest("hex").slice(0, 12);
}

function normalizeExamDate(raw: unknown): string | null {
  const s = String(raw || "").trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() + 1 !== month ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function computeIsoWeek(isoDate: string | null): string {
  const base = isoDate ? new Date(`${isoDate}T00:00:00Z`) : new Date();
  const utc = Number.isNaN(base.getTime())
    ? new Date()
    : new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

interface ExtractedDigestItem {
  task_code: string;
  title: string;
  prompt_text: string;
  exam_date: string | null;
  digest_week: string;
  source_url: string | null;
}

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req);
    if (auth.errorResponse) return auth.errorResponse;

    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json(
        { ok: false, error: "Supabase server client is not configured." },
        { status: 500 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawText = String(body?.text || "").trim();
    const sourceLabel = String(body?.source || "weekly_digest").trim() || "weekly_digest";

    if (rawText.length < 10) {
      return NextResponse.json(
        { ok: false, error: "متن دایجست هفتگی الزامی است." },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { ok: false, error: "GEMINI_API_KEY is missing on the server." },
        { status: 500 }
      );
    }

    const extractionPrompt = [
      "You are an expert CELPIP General exam recall extractor.",
      "You will receive raw copy-pasted weekly digest markdown containing student recalls organized across sections such as W1, W2, S1-S8, R1-R4, L1-L6.",
      "Task: Extract EVERY distinct real CELPIP exam recall item into a clean JSON array.",
      "Rules:",
      "- Ignore section headers, intro/outro chatter, formatting dividers, statistics, duplicates within the digest, and placeholder notes like 'no recalls found', 'none reported', or 'هیچ گزارشی یافت نشد'.",
      "- Map each item to its exact canonical CELPIP task_code from: celpip_w1, celpip_w2, celpip_s1, celpip_s2, celpip_s3, celpip_s4, celpip_s5, celpip_s6, celpip_s7, celpip_s8, celpip_r1, celpip_r2, celpip_r3, celpip_r4, celpip_l1, celpip_l2, celpip_l3, celpip_l4, celpip_l5, celpip_l6.",
      "- Write a concise, clear English title (max 90 chars) and a clean English prompt_text preserving all concrete details from the recall.",
      "- Capture exam_date as an ISO date string \"YYYY-MM-DD\" when a date is present in the post/section header (e.g. '## [2026-10-04]') or inline text; otherwise set exam_date to null.",
      "- Capture source_url as a direct URL string if a link (e.g. Reddit, YouTube, Telegram, forum URL) is attached to that recall item; otherwise set source_url to null.",
      "- Do NOT invent fake recalls or fake dates. If no valid recalls exist, return [].",
      'Return ONLY a valid JSON array of objects: [{ "task_code": string, "title": string, "prompt_text": string, "exam_date": string | null, "source_url": string | null }]',
      "",
      "RAW WEEKLY DIGEST:",
      rawText.slice(0, 45000),
    ].join("\n");

    const gRes = await fetchGeminiWithFallback(apiKey, {
      contents: [{ role: "user", parts: [{ text: extractionPrompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
        maxOutputTokens: 8192,
      },
    });

    if (!gRes.ok) {
      const errTxt = await gRes.text().catch(() => "");
      return NextResponse.json(
        { ok: false, error: `Gemini extraction failed (${gRes.status}): ${errTxt.slice(0, 180)}` },
        { status: 502 }
      );
    }

    const gJson = await gRes.json();
    const rawJsonStr = String(gJson?.candidates?.[0]?.content?.parts?.[0]?.text || "[]")
      .replace(/^```json\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    let parsed: unknown = [];
    try {
      parsed = JSON.parse(rawJsonStr);
    } catch {
      return NextResponse.json(
        { ok: false, error: "پاسخ استخراج‌شده از Gemini فرمت JSON معتبر نداشت." },
        { status: 502 }
      );
    }

    const rawItems = Array.isArray(parsed) ? parsed : [];
    const extracted: ExtractedDigestItem[] = [];
    for (const item of rawItems) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const task_code = normalizeCelpipTaskCode(rec.task_code);
      const title = String(rec.title || "").trim().slice(0, 140);
      const prompt_text = String(rec.prompt_text || "").trim();
      const exam_date = normalizeExamDate(rec.exam_date);
      const digest_week = computeIsoWeek(exam_date);
      const rawUrl = typeof rec.source_url === "string" ? rec.source_url.trim() : "";
      const source_url = rawUrl ? rawUrl : null;
      if (!task_code || !prompt_text || prompt_text.length < 15) continue;
      extracted.push({
        task_code,
        title: title || `CELPIP ${task_code.replace("celpip_", "").toUpperCase()} Recall`,
        prompt_text,
        exam_date,
        digest_week,
        source_url,
      });
    }

    if (extracted.length === 0) {
      return NextResponse.json({
        ok: true,
        total_found: 0,
        inserted: 0,
        skipped_duplicates: 0,
        items: [],
      });
    }

    // Load existing CELPIP rows per task_code for deduplication
    const neededCodes = new Set<string>(extracted.map((x) => x.task_code));
    if (neededCodes.has("celpip_s3")) neededCodes.add("celpip_s4");

    const { data: existingRows, error: exErr } = await supabase
      .from("exam_questions")
      .select("id, task_code, title, content")
      .eq("exam_type", "celpip")
      .in("task_code", Array.from(neededCodes))
      .in("status", ["published", "quarantined"])
      .limit(1000);

    if (exErr) {
      return NextResponse.json(
        { ok: false, error: `Supabase lookup error: ${exErr.message}` },
        { status: 500 }
      );
    }

    const poolByTask = new Map<
      string,
      Array<{ id?: string; title?: string; content?: Record<string, any> }>
    >();
    for (const r of existingRows || []) {
      const tc = String((r as any).task_code || "");
      if (!poolByTask.has(tc)) poolByTask.set(tc, []);
      poolByTask.get(tc)!.push({
        id: (r as any).id,
        title: (r as any).title,
        content: (r as any).content,
      });
    }

    const rowsToInsert: Array<Record<string, any>> = [];
    let skippedDuplicates = 0;

    for (const item of extracted) {
      const pool = poolByTask.get(item.task_code) || [];
      const dup = checkDuplicateContent(
        { title: item.title, content: { prompt_text: item.prompt_text } },
        pool,
        0.7
      );
      if (dup.isDuplicate) {
        skippedDuplicates++;
        continue;
      }

      const spec = getCelpipTaskSpec(item.task_code);
      const skill = (spec?.skill as SkillKey) || inferSkill(item.task_code);
      const seed = `${item.task_code}|${item.title}|${item.prompt_text.slice(0, 200)}`;
      const isS3 = item.task_code === "celpip_s3";
      const pairId = isS3 ? makeHash(`s3s4|${seed}`) : null;
      const rowId = isS3 ? `pair_s3_${pairId}` : `digest_${makeHash(seed)}`;

      const row = {
        id: rowId,
        exam_type: "celpip" as const,
        skill,
        task_code: item.task_code,
        task_title: (spec?.label || item.title).slice(0, 140),
        title: item.title,
        difficulty: "Medium" as const,
        ...(spec ? { prep_seconds: spec.prepSeconds, duration_seconds: spec.durationSeconds } : {}),
        is_prediction: true,
        status: "quarantined" as const,
        curation_tier: "Needs Review" as const,
        quality_score: 0,
        audit_notes: `Imported from weekly digest (${sourceLabel}).`,
        content: {
          prompt_text: item.prompt_text,
          source: sourceLabel,
          source_type: "recall",
          exam_date: item.exam_date,
          digest_week: item.digest_week,
          source_url: item.source_url,
          ...(pairId ? { pair_id: pairId, shared_pair_id: pairId } : {}),
        },
      };

      rowsToInsert.push(row);
      pool.push({ id: row.id, title: row.title, content: row.content });
      poolByTask.set(item.task_code, pool);

      // Automatically pair celpip_s3 with celpip_s4 sharing pair_id + official S4 prompt
      if (isS3 && pairId) {
        const s4Spec = getCelpipTaskSpec("celpip_s4");
        const s4Title = `${item.title.replace(/\s*\(describing a scene\)\s*/i, "").trim()} (Predictions)`.slice(0, 140);
        const s4Row = {
          id: `pair_s4_${pairId}`,
          exam_type: "celpip" as const,
          skill: "speaking" as const,
          task_code: "celpip_s4",
          task_title: s4Spec?.label || "Speaking Task 4: Making Predictions",
          title: s4Title,
          difficulty: "Medium" as const,
          ...(s4Spec ? { prep_seconds: s4Spec.prepSeconds, duration_seconds: s4Spec.durationSeconds } : {}),
          is_prediction: true,
          status: "quarantined" as const,
          curation_tier: "Needs Review" as const,
          quality_score: 0,
          audit_notes: `Auto-paired with ${rowId} from weekly digest (${sourceLabel}).`,
          content: {
            prompt_text: OFFICIAL_S4_PROMPT,
            source: sourceLabel,
            source_type: "recall",
            exam_date: item.exam_date,
            digest_week: item.digest_week,
            source_url: item.source_url,
            pair_id: pairId,
            shared_pair_id: pairId,
            paired_scene_description: item.prompt_text,
          },
        };
        rowsToInsert.push(s4Row);
        const s4Pool = poolByTask.get("celpip_s4") || [];
        s4Pool.push({ id: s4Row.id, title: s4Row.title, content: s4Row.content });
        poolByTask.set("celpip_s4", s4Pool);
      }
    }

    if (rowsToInsert.length > 0) {
      const { error: upsertErr } = await supabase
        .from("exam_questions")
        .upsert(rowsToInsert, { onConflict: "id" });
      if (upsertErr) {
        return NextResponse.json(
          { ok: false, error: `Supabase insert error: ${upsertErr.message}` },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      ok: true,
      total_found: extracted.length,
      inserted: rowsToInsert.length,
      skipped_duplicates: skippedDuplicates,
      items: rowsToInsert.map((r) => ({
        id: r.id,
        task_code: r.task_code,
        title: r.title,
        prompt_text: r.content.prompt_text,
        exam_date: r.content.exam_date ?? null,
        digest_week: r.content.digest_week,
        source_url: r.content.source_url ?? null,
        status: r.status,
      })),
    });
  } catch (e: unknown) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Unknown error" },
      { status: 500 }
    );
  }
}
