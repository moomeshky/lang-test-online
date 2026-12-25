import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { canonicalExamKey, type Difficulty, type ExamKey, type SkillKey } from "@/lib/questionsRepo";
import { composeHybridR2BrochureSvg } from "@/lib/r2BrochureComposer";
import { checkDuplicateContent, stripLeadingClozeIntro } from "@/lib/celpipPublishGate";

const IMAGE_TASKS = new Set(["celpip_s3", "celpip_s4", "celpip_s5", "celpip_s8", "celpip_r2", "describe_image", "di"]);
const CELPIP_2D_TASKS = new Set(["celpip_s3", "celpip_s4", "celpip_s8"]);
const CELPIP_2D_SUFFIX = "Simple naive hand-drawn 2D colored cartoon illustration, thin slightly uneven black ink pen outlines, flat bright marker fills, simple everyday cartoon people and objects, clean uncluttered light background:";
const BUCKET = "exam-media";

async function requireAdmin(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { errorResponse: NextResponse.json({ success: false, error: "SUPABASE_SERVICE_ROLE_KEY missing" }, { status: 500 }) };
  const token = (req.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) return { errorResponse: NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 }) };
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return { errorResponse: NextResponse.json({ success: false, error: "Invalid token" }, { status: 401 }) };
  if (data.user.app_metadata?.role !== "admin") return { errorResponse: NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 }) };
  return { supabase };
}

function inferSkill(code: string, fallback?: string): SkillKey {
  const c = code.toLowerCase();
  if (c.startsWith("celpip_s") || ["ra", "rs", "di", "describe_image", "rts", "asq"].includes(c)) return "speaking";
  if (c.startsWith("celpip_w") || ["swt", "we", "write_email", "summarize_written_text"].includes(c)) return "writing";
  if (c.startsWith("celpip_r") || ["fib_rw", "fib_r", "mcm_r", "mcs_r", "ro"].includes(c)) return "reading";
  if (c.startsWith("celpip_l") || ["sst", "mcm_l", "fib_l", "mcs_l", "smw", "hiw", "wfd"].includes(c)) return "listening";
  const f = String(fallback || "").toLowerCase();
  return f === "speaking" || f === "writing" || f === "reading" || f === "listening" ? f : "writing";
}

function makeId(prefix: string, seed: string) {
  return `${prefix}_${crypto.createHash("sha256").update(seed.toLowerCase()).digest("hex").slice(0, 12)}`;
}

async function generateCloudflareImage(prompt: string): Promise<{ buf: Buffer | null; error?: string }> {
  const acc = process.env.CLOUDFLARE_ACCOUNT_ID;
  const tok = process.env.CLOUDFLARE_API_TOKEN;
  if (!acc || !tok) return { buf: null, error: "Missing CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN" };
  try {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${acc}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: prompt.slice(0, 1000), steps: 4 }),
    });
    if (!res.ok) {
      const txt = await res.text();
      return { buf: null, error: `Cloudflare ${res.status}: ${txt.slice(0, 160)}` };
    }
    const data = await res.json();
    const b64 = data?.result?.image;
    if (!b64) return { buf: null, error: "Cloudflare returned empty image payload" };
    return { buf: Buffer.from(b64, "base64") };
  } catch (e) {
    return { buf: null, error: e instanceof Error ? e.message : "Cloudflare fetch error" };
  }
}

async function uploadToBucket(
  supabase: any,
  storagePath: string,
  buf: Buffer
): Promise<{ url: string | null; error?: string }> {
  const { error } = await supabase.storage.from(BUCKET).upload(storagePath, buf, { contentType: "image/png", upsert: true });
  if (error) return { url: null, error: `Storage upload error (${storagePath}): ${error.message}` };
  return { url: supabase.storage.from(BUCKET).getPublicUrl(storagePath).data.publicUrl };
}

const STUDIO_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash-lite",
];
async function fetchGeminiWithFallback(apiKey: string, payload: unknown): Promise<Response> {
  let lastRes: Response | null = null;
  for (const model of STUDIO_GEMINI_MODELS) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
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


function normTitleTokens(s: string): Set<string> {
  const stop = new Set(["the", "a", "an", "in", "on", "at", "of", "to", "for", "and", "or", "with", "scene", "unusual", "busy"]);
  return new Set(
    String(s || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter((w) => w.length > 2 && !stop.has(w))
  );
}

function isDuplicateTitle(newTitle: string, existingTitles: string[]): string | null {
  const nt = String(newTitle || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const nSet = normTitleTokens(newTitle);
  for (const ex of existingTitles) {
    const et = String(ex || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (!et) continue;
    if (nt && nt === et) return ex;
    const eSet = normTitleTokens(ex);
    if (nSet.size >= 2 && eSet.size >= 2) {
      let overlap = 0;
      for (const w of nSet) if (eSet.has(w)) overlap++;
      if (overlap / Math.min(nSet.size, eSet.size) >= 0.75) return ex;
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if ("errorResponse" in auth) return auth.errorResponse;
    const { supabase } = auth;
    const body = await req.json();
    const text = String(body?.text || "").trim();
    const imageBase64 = String(body?.imageBase64 || "").trim();
    const imageMime = String(body?.imageMime || "image/png").trim();
    const examOverride = String(body?.examOverride || "auto").toLowerCase();
    const taskOverride = String(body?.taskOverride || "").trim().toLowerCase();

    if (!text && !imageBase64) return NextResponse.json({ success: false, error: "متن یا اسکرین‌شات الزامی است." }, { status: 400 });
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return NextResponse.json({ success: false, error: "GEMINI_API_KEY missing" }, { status: 500 });

    // Fetch existing titles/topics for taskOverride (when specified) to steer Gemini away from duplicates
    const existingByTaskCache = new Map<string, Array<{ id?: string; title?: string; content?: Record<string, any> }>>();
    const loadExistingForTask = async (tc: string) => {
      if (existingByTaskCache.has(tc)) return existingByTaskCache.get(tc)!;
      const { data: exRows } = await supabase
        .from("exam_questions")
        .select("id, title, content")
        .eq("task_code", tc)
        .in("status", ["published", "quarantined"])
        .limit(300);
      const list = (exRows || []).map((r: any) => ({ id: r.id, title: r.title, content: r.content }));
      existingByTaskCache.set(tc, list);
      return list;
    };

    let avoidLine = "";
    if (taskOverride) {
      const exList = await loadExistingForTask(taskOverride);
      const recent = exList.map((r) => String(r.title || "").trim()).filter(Boolean).slice(-35);
      if (recent.length > 0) avoidLine = `AVOID REPEATING these existing titles/topics: ${recent.join("; ")}`;
    }

    const sys = [
      "You are an official CELPIP & PTE Core exam question studio engine.",
      "Input may be Persian or English student recall text (1-2 lines OR mentioning MULTIPLE tasks) and/or a screenshot.",
      examOverride !== "auto" ? `FORCE exam_type="${examOverride}".` : "Auto-detect exam_type (celpip or pte).",
      taskOverride ? `FORCE task_code="${taskOverride}".` : "Auto-detect ALL distinct exam tasks mentioned and return ONE draft object per task.",
      ...(avoidLine ? [avoidLine] : []),
      "STRICT OFFICIAL RULES:",
      "- Ground image_prompt FIRST in every concrete detail the student described; fill gaps only if sparse.",
      "- ALL CELPIP Speaking images (S3, S4, S5, S8) MUST describe a simple, naive, slightly amateurish hand-drawn 2D colored illustration like an old ESL textbook or children's storybook page, thin slightly uneven black ink outlines, flat soft watercolor/marker washes, simple cartoon people with dot eyes. Describe only the visual elements on paper with zero camera or negative words.",
      "- celpip_s3 or celpip_s4: ALWAYS output BOTH celpip_s3 (Describing a Scene) AND celpip_s4 (Making Predictions) as two items sharing the exact same title stem and identical image_prompt (busy 5-8 person 2D scene with 1-2 mid-action prediction clues).",
      "- celpip_s5: MUST include content.compare_options (array of 2 objects: { label: 'Option A'|'Option B', title, bullets: string[], price?, image_prompt }) AND content.compare_counter_option ({ label: 'Option C', title, bullets: string[], price?, image_prompt }). Every option MUST have its own clear visual image_prompt!",
      "- celpip_s8: image_prompt MUST be unmistakably bizarre/unusual/quirky in simple 2D CELPIP cartoon style drawn as a simple naive hand-drawn 2D ink-and-watercolor sketch on a plain uncluttered white background.",
      "- celpip_r2: image_prompt MUST specify a clean flat brochure/schedule diagram WITH readable English headings/labels. MUST ALSO include content.inline_cloze_text (an email with headers Subject:/To:/From: and EXACTLY 5 inline blanks written as [[BLANK:1]], [[BLANK:2]], [[BLANK:3]], [[BLANK:4]], [[BLANK:5]]) AND content.mcq_items (array of EXACTLY 8 objects with id 'r2-q1'..'r2-q8', options: 4 distinct strings, correct_answer: '1'|'2'|'3'|'4' (1-based), prompt: 'Blank #1'..'Blank #5' for Q1-Q5 and full comprehension question stems for Q6-Q8, plus explanation_fa).",
      "- celpip_l4 (~220 words), celpip_l5 (~310 words, 3 speakers A/B/C + 6 sequential 8s-10s Google Flow prompts in content.video_prompts), celpip_l6 (~400 words).",
      "- Valid CELPIP codes: celpip_w1, celpip_w2, celpip_s1..celpip_s8, celpip_r1..celpip_r4, celpip_l1..celpip_l6. PTE codes: ra, rs, di, rts, asq, swt, we, fib_rw, mcm_r, ro, fib_r, mcs_r, sst, mcm_l, fib_l, mcs_l, smw, hiw, wfd.",
      'Return ONLY valid JSON array: [{ "exam_type": "celpip"|"pte", "skill": string, "task_code": string, "task_title": string, "title": string, "difficulty": "Easy"|"Medium"|"Hard", "content": { "prompt_text": string, "passage_text"?: string, "audio_script"?: string, "image_prompt"?: string, "video_prompts"?: string[], "compare_options"?: any[], "compare_counter_option"?: any, "sample_answer"?: string, "explanation_fa"?: string } }]',
    ].join("\n");

    const parts: Array<Record<string, unknown>> = [{ text: `${sys}\n\nUSER INPUT:\n${text || "(see attached screenshot)"}` }];
    if (imageBase64) parts.push({ inline_data: { mime_type: imageMime, data: imageBase64.replace(/^data:[^;]+;base64,/, "") } });

    const gRes = await fetchGeminiWithFallback(encodeURIComponent(apiKey), { contents: [{ role: "user", parts }], generationConfig: { temperature: 0.4, responseMimeType: "application/json" } });
    if (!gRes.ok) throw new Error(`Gemini error ${gRes.status}`);
    const gJson = await gRes.json();
    const rawStr = String(gJson?.candidates?.[0]?.content?.parts?.[0]?.text || "[]").replace(/^```json\s*/i, "").replace(/\s*```$/, "").trim();
    const drafts = JSON.parse(rawStr);
    if (!Array.isArray(drafts) || !drafts.length) return NextResponse.json({ success: true, rows: [], warnings: ["No exam task detected."] });

    const warnings: string[] = [];
    const hasCf = !!(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN);
    if (!hasCf) warnings.push("CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN روی Vercel/سرور تنظیم نشده؛ فقط پرامپت عکس ذخیره شد.");

    let sharedPairId: string | null = null;
    let sharedImageUrl: string | null = null;
    const rows = [];

    for (const d of drafts) {
      const examRaw = String(d.exam_type || "celpip").toLowerCase();
      const exam_type: ExamKey = examRaw === "celpip" ? "celpip" : examRaw === "pte" || examRaw === "pte_core" ? "pte" : (canonicalExamKey(examRaw) as ExamKey) || "celpip";
      const task_code = String(d.task_code || "celpip_w1").toLowerCase().trim();
      const skill = inferSkill(task_code, d.skill);
      const title = String(d.title || `${exam_type.toUpperCase()} ${task_code}`).trim().slice(0, 140);
      const c = d.content && typeof d.content === "object" ? { ...d.content } : {};
      if (typeof c.inline_cloze_text === "string") {
        c.inline_cloze_text = stripLeadingClozeIntro(c.inline_cloze_text);
      }

      // Duplicate prevention against published + quarantined rows for this task_code
      const existingPool = await loadExistingForTask(task_code);
      const dup = checkDuplicateContent({ title, content: c }, existingPool, 0.7);
      if (dup.isDuplicate) {
        warnings.push(`Skipped duplicate (${dup.reason}) for ${task_code}: "${title}" ≈ "${dup.matchedTitle}"`);
        continue;
      }

      const difficulty: Difficulty = d.difficulty === "Hard" ? "Hard" : d.difficulty === "Easy" ? "Easy" : "Medium";
      const isPair = task_code === "celpip_s3" || task_code === "celpip_s4";
      if (isPair && !sharedPairId) sharedPairId = makeId("pair", title).slice(5);
      if (isPair) c.shared_pair_id = sharedPairId;

      const id = isPair ? `${task_code === "celpip_s3" ? "pair_s3" : "pair_s4"}_${sharedPairId}` : makeId("studio", `${exam_type}|${task_code}|${title}|${String(c.prompt_text || "").slice(0, 120)}`);
      const applyStyle = (p: string) => {
        const clean = p
          .replace(/\b(no|never)\s+(3d|pixar|cgi|anime|photorealism|photorealistic|photo|digital airbrush|glossy|cinematic)[^,.;]*/gi, "")
          .replace(/,?s*(shot in|shallow depth of field|depth of field|dslr|bokeh|photorealistic|photo-realistic|3d render|pixar|cgi|cinematic lighting)[^,.;]*/gi, "")
          .replace(/\s{2,}/g, " ")
          .trim();
        return CELPIP_2D_TASKS.has(task_code) ? `${CELPIP_2D_SUFFIX} ${clean}` : clean;
      };

      if (task_code === "celpip_r2") {
        try {
          const svg = await composeHybridR2BrochureSvg({ title, content: c });
          const sp = `images/${id}_r2_${Date.now()}.svg`;
          const { error: upErr } = await supabase.storage.from(BUCKET).upload(sp, Buffer.from(svg, "utf8"), { contentType: "image/svg+xml", upsert: true });
          if (upErr) warnings.push(`celpip_r2 upload: ${upErr.message}`);
          else c.image_url = `${supabase.storage.from(BUCKET).getPublicUrl(sp).data.publicUrl}?v=${Date.now()}`;
        } catch (r2Err) {
          warnings.push(`celpip_r2 brochure: ${r2Err instanceof Error ? r2Err.message : String(r2Err)}`);
        }
      } else if (task_code === "celpip_s5" && hasCf) {
        const opts = Array.isArray(c.compare_options) ? c.compare_options : [];
        for (let i = 0; i < opts.length; i++) {
          const opt = opts[i];
          if (!opt?.image_prompt) continue;
          const gen = await generateCloudflareImage(applyStyle(String(opt.image_prompt)));
          if (!gen.buf) { warnings.push(`S5 Option ${i + 1}: ${gen.error}`); continue; }
          const up = await uploadToBucket(supabase, `images/${id}_opt${i + 1}.png`, gen.buf);
          if (!up.url) { warnings.push(`S5 Option ${i + 1}: ${up.error}`); continue; }
          opt.image_url = up.url;
          if (i === 0) { c.option_a_image = up.url; c.image_url = up.url; }
          if (i === 1) c.option_b_image = up.url;
        }
        if (c.compare_counter_option?.image_prompt) {
          const gen = await generateCloudflareImage(applyStyle(String(c.compare_counter_option.image_prompt)));
          if (!gen.buf) warnings.push(`S5 Option C: ${gen.error}`);
          else {
            const up = await uploadToBucket(supabase, `images/${id}_opt3.png`, gen.buf);
            if (!up.url) warnings.push(`S5 Option C: ${up.error}`);
            else c.compare_counter_option.image_url = up.url;
          }
        }
      } else if (IMAGE_TASKS.has(task_code) && c.image_prompt && hasCf) {
        if (isPair && sharedImageUrl) {
          c.image_url = sharedImageUrl;
        } else {
          const gen = await generateCloudflareImage(applyStyle(String(c.image_prompt)));
          if (!gen.buf) warnings.push(`${task_code}: ${gen.error}`);
          else {
            const up = await uploadToBucket(supabase, `images/${id}.png`, gen.buf);
            if (!up.url) warnings.push(`${task_code}: ${up.error}`);
            else {
              c.image_url = up.url;
              if (isPair) sharedImageUrl = up.url;
            }
          }
        }
      }

      const rowObj = {
        id,
        exam_type,
        skill,
        task_code,
        task_title: String(d.task_title || title).trim().slice(0, 140),
        title,
        difficulty,
        is_prediction: true,
        status: "quarantined" as const,
        curation_tier: "Needs Review" as const,
        quality_score: 0,
        audit_notes: "Created via Admin Question Studio v2 (pending review).",
        content: { ...c, source_type: "recall" },
      };
      rows.push(rowObj);
      existingPool.push({ id: rowObj.id, title: rowObj.title, content: rowObj.content });
    }

    if (rows.length === 0) {
      return NextResponse.json({ success: true, rows: [], warnings });
    }

    const { error } = await supabase.from("exam_questions").upsert(rows, { onConflict: "id" });
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, rows, warnings });
  } catch (e: unknown) {
    return NextResponse.json({ success: false, error: e instanceof Error ? e.message : "Unknown error" }, { status: 500 });
  }
}
