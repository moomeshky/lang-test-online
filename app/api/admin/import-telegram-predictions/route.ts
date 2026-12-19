import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { canonicalExamKey, type Difficulty, type ExamKey, type SkillKey } from "@/lib/questionsRepo";

export const runtime = "nodejs";

type ImportExamInput = "celpip" | "pte_core";

interface RawTelegramItem {
  exam?: string;
  exam_type?: string;
  skill?: string;
  task_id?: string | number;
  task_code?: string;
  task_title?: string;
  title?: string;
  difficulty?: string;
  prompt_text?: string;
  prompt?: string;
  passage_text?: string;
  audio_script?: string;
  options?: string[];
  correct_answer?: string | string[];
  sample_answer?: string;
  explanation_fa?: string;
  source?: string;
  source_channel?: string;
  source_url?: string;
  source_summary?: string;
  source_post_id?: string | number;
  content?: Record<string, unknown>;
}

interface ParsedPost { postId: string; numericId: number; text: string; }

async function requireAdmin(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return { errorResponse: NextResponse.json({ success: false, error: "SUPABASE_SERVICE_ROLE_KEY missing" }, { status: 500 }) };
  }
  const token = (req.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) {
    return { errorResponse: NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 }) };
  }
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) {
    return { errorResponse: NextResponse.json({ success: false, error: "Invalid token" }, { status: 401 }) };
  }
  if (data.user.app_metadata?.role !== "admin") {
    return { errorResponse: NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 }) };
  }
  return { supabase };
}

function makeId(seed: string) {
  return `tg_pred_${crypto.createHash("sha256").update(seed.trim().toLowerCase()).digest("hex").slice(0, 12)}`;
}

function inferSkill(val: unknown, code: string): SkillKey {
  const r = String(val || "").toLowerCase();
  if (r === "speaking" || r === "writing" || r === "reading" || r === "listening") return r;
  const c = code.toLowerCase();
  if (c.includes("_w") || c === "write_email" || c === "summarize_written_text" || c === "we" || c === "swt") return "writing";
  if (c.includes("_r") || c.startsWith("fib_r") || c === "ro") return "reading";
  if (c.includes("_l") || c === "wfd" || c === "hiw" || c === "smw") return "listening";
  return "speaking";
}

function mapItem(item: RawTelegramItem, forcedExam?: ExamKey, sourceTag = "telegram_predictions_json") {
  const cObj = item.content && typeof item.content === "object" ? item.content : {};
  const examRaw = String(item.exam_type || item.exam || "").toLowerCase();
  const exam_type: ExamKey = forcedExam || (examRaw === "celpip" ? "celpip" : examRaw === "pte_core" || examRaw === "pte" ? "pte" : (canonicalExamKey(examRaw) as ExamKey) || "celpip");
  const task_code = String(item.task_code || item.task_id || (exam_type === "celpip" ? "celpip_w1" : "ra")).toLowerCase().trim();
  const skill = inferSkill(item.skill, task_code);
  const prompt_text = String(item.prompt_text || item.prompt || cObj.prompt_text || cObj.prompt || "").trim();
  if (!prompt_text) return null;
  const title = String(item.title || `${exam_type.toUpperCase()} Prediction`).trim().slice(0, 140);
  const difficulty: Difficulty = String(item.difficulty || "").toLowerCase() === "hard" ? "Hard" : String(item.difficulty || "").toLowerCase() === "easy" ? "Easy" : "Medium";
  return {
    id: makeId(`${exam_type}|${task_code}|${title}|${prompt_text.slice(0, 200)}`),
    exam_type,
    skill,
    task_code,
    task_title: String(item.task_title || title).trim().slice(0, 140),
    title,
    difficulty,
    is_prediction: true,
    status: "quarantined" as const,
    curation_tier: "Needs Review" as const,
    quality_score: 0,
    audit_notes: `Imported from ${sourceTag}${item.source_summary ? `: ${item.source_summary}` : ""}`,
    content: { ...cObj, prompt_text, source: item.source || sourceTag, source_url: item.source_url || "", source_summary: item.source_summary || "" },
  };
}

function normChannel(raw: string) {
  const c = raw.trim().replace(/^https?:\/\/(www\.)?(t\.me|telegram\.me)\/(s\/)?/i, "").replace(/^@+/, "").split(/[/?#]/)[0]?.trim() || "";
  return /^[A-Za-z0-9_]{3,64}$/.test(c) ? c : null;
}

async function fetchChannel(channel: string, pages: number): Promise<ParsedPost[]> {
  const seen = new Set<string>();
  const out: ParsedPost[] = [];
  let before: number | null = null;
  for (let p = 0; p < pages; p++) {
    const res = await fetch(`https://t.me/s/${encodeURIComponent(channel)}${before ? `?before=${before}` : ""}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`Telegram fetch failed (${res.status})`);
    const html = await res.text();
    const blocks = html.split(/<div[^>]*class="[^"]*tgme_widget_message\b[^"]*"[^>]*>/i).slice(1);
    if (!blocks.length) break;
    let minId = Infinity;
    for (const b of blocks) {
      const postId = b.match(/data-post="([^"]+)"/i)?.[1] || "";
      const numId = Number(postId.split("/").pop());
      if (!Number.isFinite(numId) || numId <= 0) continue;
      if (numId < minId) minId = numId;
      const rawTxt = b.match(/<div[^>]*class="[^"]*tgme_widget_message_text\b[^"]*"[^>]*>([\s\S]*?)<\/div>/i)?.[1] || "";
      const text = rawTxt.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
      if (text.length >= 25 && !seen.has(postId)) { seen.add(postId); out.push({ postId, numericId: numId, text: text.slice(0, 1500) }); }
    }
    if (!Number.isFinite(minId) || (before !== null && minId >= before)) break;
    before = minId;
  }
  return out;
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if ("errorResponse" in auth) return auth.errorResponse;
    const { supabase } = auth;
    const body = await req.json();

    let rows: NonNullable<ReturnType<typeof mapItem>>[] = [];
    if (Array.isArray(body?.items)) {
      rows = body.items.map((x: RawTelegramItem) => mapItem(x)).filter(Boolean) as typeof rows;
    } else if (typeof body?.channel === "string" && body.channel.trim()) {
      const channel = normChannel(body.channel);
      if (!channel) return NextResponse.json({ success: false, error: "Invalid channel" }, { status: 400 });
      const examInput: ImportExamInput = body.exam_type === "celpip" ? "celpip" : "pte_core";
      const pages = Math.max(1, Math.min(5, Math.floor(Number(body.pages) || 1)));
      const posts = await fetchChannel(channel, pages);
      if (!posts.length) return NextResponse.json({ success: true, count: 0, message: "Added/Updated 0 drafts as quarantined" });
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) return NextResponse.json({ success: false, error: "GEMINI_API_KEY missing" }, { status: 500 });
      const codes = examInput === "celpip" ? "celpip_w1, celpip_w2, celpip_s1..celpip_s8, celpip_r1..celpip_r4, celpip_l1..celpip_l6" : "write_email, summarize_written_text, read_aloud, repeat_sentence, describe_image, respond_situation";
      const gRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: `Extract ONLY real ${examInput} exam topic reports from these Telegram messages. Ignore ads/chat. Write one ORIGINAL prediction question per unique report. Use task_code in [${codes}]. Return ONLY JSON array with keys: skill, task_code, title, prompt_text, source_summary, source_post_id.\n\n${posts.slice(0, 50).map((p) => `[${p.postId}] ${p.text}`).join("\n---\n")}` }] }],
          generationConfig: { temperature: 0.3, responseMimeType: "application/json" },
        }),
      });
      if (!gRes.ok) throw new Error(`Gemini error ${gRes.status}`);
      const gData = await gRes.json();
      const drafts = JSON.parse(String(gData?.candidates?.[0]?.content?.parts?.[0]?.text || "[]").replace(/^```json\s*/i, "").replace(/\s*```$/, ""));
      if (Array.isArray(drafts)) {
        rows = drafts.map((d: RawTelegramItem) => mapItem({ ...d, source_url: d.source_post_id ? `https://t.me/${d.source_post_id}` : `https://t.me/s/${channel}` }, examInput === "celpip" ? "celpip" : "pte", "telegram_channel_scan")).filter(Boolean) as typeof rows;
      }
    } else {
      return NextResponse.json({ success: false, error: "Provide items[] or channel" }, { status: 400 });
    }

    const deduped = Array.from(new Map(rows.map((r) => [r.id, r])).values());
    if (!deduped.length) return NextResponse.json({ success: true, count: 0, message: "Added/Updated 0 drafts as quarantined" });

    const { error } = await supabase.from("exam_questions").upsert(deduped, { onConflict: "id" });
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, count: deduped.length, message: `Added/Updated ${deduped.length} drafts as quarantined` });
  } catch (e: unknown) {
    return NextResponse.json({ success: false, error: e instanceof Error ? e.message : "Unknown error" }, { status: 500 });
  }
}
