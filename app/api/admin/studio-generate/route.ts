import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { canonicalExamKey, type Difficulty, type ExamKey, type SkillKey } from "@/lib/questionsRepo";
import { composeHybridR2BrochureSvg } from "@/lib/r2BrochureComposer";
import { checkDuplicateContent, stripLeadingClozeIntro } from "@/lib/celpipPublishGate";
import { ensureR3NotGivenLine, R3_NOT_GIVEN_LINE } from "@/lib/celpipPublishGate";
import { getCelpipTaskSpec } from "@/lib/celpipCanonicalSpec";

const TOPIC_CATEGORIES = [
  "Workplace",
  "Housing/Landlord",
  "Healthcare",
  "Community/Events",
  "Travel/Transit",
  "Retail/Customer Service",
  "Education/Training",
  "Technology/Software",
  "Environment/City Services",
  "Personal/Family",
] as const;

const CATEGORY_KEYWORDS: Record<(typeof TOPIC_CATEGORIES)[number], RegExp> = {
  Workplace: /\b(office|boss|manager|coworker|colleague|shift|salary|meeting|company|job|workplace|hr|employee|promotion)\b/i,
  "Housing/Landlord": /\b(apartment|landlord|rent|lease|tenant|condo|building|neighbour|neighbor|plumbing|heating|balcony|roof)\b/i,
  Healthcare: /\b(doctor|clinic|hospital|dentist|pharmacy|medicine|appointment|health|patient|nurse|prescription|medical)\b/i,
  "Community/Events": /\b(community|volunteer|festival|charity|library|park|club|centre|center|concert|neighbourhood|event|museum)\b/i,
  "Travel/Transit": /\b(bus|train|flight|airport|hotel|transit|subway|ticket|trip|vacation|commute|shuttle|ferry|travel|luggage)\b/i,
  "Retail/Customer Service": /\b(store|shop|refund|warranty|order|delivery|receipt|restaurant|cafe|customer|purchase|product|return)\b/i,
  "Education/Training": /\b(school|college|university|course|class|teacher|professor|student|workshop|training|tuition|exam|campus)\b/i,
  "Technology/Software": /\b(software|app|computer|laptop|internet|wifi|phone|website|account|password|login|system|tech|printer)\b/i,
  "Environment/City Services": /\b(recycling|garbage|waste|energy|solar|water|city|municipal|council|traffic|bike|green|climate|pollution)\b/i,
  "Personal/Family": /\b(friend|family|wedding|birthday|parent|sister|brother|child|pet|dog|hobby|dinner|gift|gym)\b/i,
};

function resolveTopicCategory(raw: unknown, title: string, content: Record<string, any>): string {
  const s = String(raw || "").trim();
  if ((TOPIC_CATEGORIES as readonly string[]).includes(s)) return s;
  const blob = `${title} ${String(content.prompt_text || "").slice(0, 250)} ${String(content.passage_text || "").slice(0, 250)} ${String(content.transcript || content.audio_script || "").slice(0, 250)}`;
  for (const cat of TOPIC_CATEGORIES) {
    if (CATEGORY_KEYWORDS[cat].test(blob)) return cat;
  }
  return "Community/Events";
}

function normalizeDialogueNewlines(script: string): string {
  return String(script || "")
    .replace(/\r\n/g, "\n")
    .replace(/(?:^|\n|\s+)(Speaker\s+[A-C])\s*:\s*(?:[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\s*:\s*)?/g, "\n$1: ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

function resolveBlankAnswerText(rawAns: unknown, options: string[]): string {
  const s = String(rawAns ?? "").trim();
  if (!s) return "";
  if (options.length > 0) {
    const exact = options.find((o) => o.toLowerCase() === s.toLowerCase());
    if (exact) return exact;
    if (/^[1-9]$/.test(s)) {
      const idx = Number(s) - 1;
      if (idx >= 0 && idx < options.length) return options[idx];
    }
    if (/^[A-E]$/i.test(s)) {
      const idx = s.toUpperCase().charCodeAt(0) - 65;
      if (idx >= 0 && idx < options.length) return options[idx];
    }
  }
  return s;
}

function normalizePteFibContent(taskCode: string, c: Record<string, any>): void {
  if (!["fib_rw", "fib_r", "fib_l"].includes(taskCode)) return;

  // Normalize passage_text from passage_with_blanks and convert [[BLANK:N]] / [N] -> {{N}}
  let passage = String(c.passage_text || c.passage_with_blanks || "").trim();
  if (passage) {
    passage = passage
      .replace(/\[\[BLANK:(\d+)\]\]/gi, "{{$1}}")
      .replace(/\[(\d{1,2})\]/g, "{{$1}}");
    c.passage_text = passage;
  }

  const rawList: any[] =
    Array.isArray(c.blanks) && c.blanks.length > 0
      ? c.blanks
      : Array.isArray(c.dropdown_gaps) && c.dropdown_gaps.length > 0
      ? c.dropdown_gaps
      : Array.isArray(c.mcq_items) && c.mcq_items.length > 0
      ? c.mcq_items
      : [];

  const byIndex = new Map<number, { index: number; options: string[]; correct_answer: string }>();

  rawList.forEach((item: any, i: number) => {
    const idxNum = Number(item?.index ?? item?.blankNumber ?? item?.blank_index ?? i + 1);
    const index = Number.isFinite(idxNum) && idxNum > 0 ? idxNum : i + 1;
    const opts = Array.isArray(item?.options)
      ? item.options.map((x: any) => String(x || "").trim()).filter(Boolean)
      : Array.isArray(item?.choices)
      ? item.choices.map((x: any) => String(x || "").trim()).filter(Boolean)
      : [];
    const ans = resolveBlankAnswerText(item?.correct_answer ?? item?.answer, opts);
    const existing = byIndex.get(index);
    // Deduplicate partial/truncated OCR blank entries by keeping the fuller entry
    const score = opts.length * 10 + (ans ? 20 : 0);
    const prevScore = existing ? existing.options.length * 10 + (existing.correct_answer ? 20 : 0) : -1;
    if (!existing || score > prevScore) {
      byIndex.set(index, { index, options: opts, correct_answer: ans });
    }
  });

  // Fallback for fib_r / fib_l with flat correct_answers array
  if (byIndex.size === 0 && Array.isArray(c.correct_answers) && c.correct_answers.length > 0) {
    c.correct_answers.forEach((ans: any, i: number) => {
      const a = String(ans || "").trim();
      if (a) byIndex.set(i + 1, { index: i + 1, options: [], correct_answer: a });
    });
  }

  const normalizedBlanks = Array.from(byIndex.values()).sort((a, b) => a.index - b.index);
  if (normalizedBlanks.length > 0) {
    c.blanks = normalizedBlanks;
    c.dropdown_gaps = normalizedBlanks.map((b) => ({
      index: b.index,
      options: b.options,
      answer: b.correct_answer,
    }));
  }

  if (taskCode === "fib_r") {
    const bank = Array.isArray(c.word_bank) && c.word_bank.length > 0
      ? c.word_bank.map((x: any) => String(x || "").trim()).filter(Boolean)
      : Array.isArray(c.options) && c.options.length > 0
      ? c.options.map((x: any) => String(x || "").trim()).filter(Boolean)
      : [];
    if (bank.length > 0) {
      c.word_bank = bank;
      c.options = bank;
    }
  }
}

const IMAGE_TASKS = new Set(["celpip_s3", "celpip_s4", "celpip_s5", "celpip_s8", "celpip_r2", "describe_image", "di"]);
const CELPIP_2D_TASKS = new Set(["celpip_s3", "celpip_s4", "celpip_s8"]);
const CELPIP_2D_SUFFIX = "Simple naive hand-drawn 2D colored cartoon illustration, thin slightly uneven black ink pen outlines, flat bright marker fills, simple everyday cartoon people and objects, clean uncluttered light background:";
const CELPIP_S5_PHOTO_PREFIX = "Clean realistic daylight product photography, natural lighting, sharp focus, real-world photograph, no text overlays:";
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
    const existingByTaskCache = new Map<
      string,
      Array<{
        id?: string;
        exam_type?: string;
        is_prediction?: boolean;
        status?: string;
        title?: string;
        content?: Record<string, any>;
      }>
    >();
    const loadExistingForTask = async (tc: string) => {
      if (existingByTaskCache.has(tc)) return existingByTaskCache.get(tc)!;
      const { data: exRows } = await supabase
        .from("exam_questions")
        .select("id, exam_type, is_prediction, status, title, content")
        .eq("task_code", tc)
        .in("status", ["published", "quarantined"])
        .limit(1000);
      const list = (exRows || []).map((r: any) => ({
        id: r.id,
        exam_type: r.exam_type,
        is_prediction: Boolean(r.is_prediction),
        status: r.status,
        title: r.title,
        content: r.content,
      }));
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
      "Input may be Persian or English student recall text (1-2 lines OR a list/paste containing MULTIPLE distinct task ideas/prompts) and/or a screenshot.",
      examOverride !== "auto" ? `FORCE exam_type="${examOverride}".` : "Auto-detect exam_type (celpip or pte).",
      taskOverride
        ? `FORCE task_code="${taskOverride}" for EVERY draft object. CRITICAL: If the pasted input contains MULTIPLE distinct task ideas, prompts, bullet points, numbered items, or separate scenarios, SPLIT them and return ONE separate JSON draft object in the array for EACH distinct idea (up to 10 items) — NEVER merge multiple ideas into one question and NEVER stop after the first idea.`
        : "CRITICAL MULTI-TASK SPLITTING: Detect ALL distinct exam task ideas, prompts, bullet points, numbered items, or separate recall entries in the input (whether different task_codes OR multiple ideas for the same task_code) and return ONE separate JSON draft object in the array for EACH distinct idea (up to 10 items). NEVER merge multiple ideas into one question and NEVER drop ideas after the first one.",
      ...(avoidLine ? [avoidLine] : []),
      "STRICT OFFICIAL RULES:",
      "- Ground image_prompt FIRST in every concrete detail the student described; fill gaps only if sparse.",
      "- CELPIP Speaking S3, S4, and S8 images ONLY (NEVER S5) MUST describe a simple, naive, slightly amateurish hand-drawn 2D colored illustration like an old ESL textbook or children's storybook page, thin slightly uneven black ink outlines, flat soft watercolor/marker washes, simple cartoon people with dot eyes. Describe only the visual elements on paper with zero camera or negative words.",
      "- celpip_s3 or celpip_s4: ALWAYS output BOTH celpip_s3 (Describing a Scene) AND celpip_s4 (Making Predictions) as two items sharing the exact same title stem and identical image_prompt (busy 5-8 person 2D scene with 1-2 mid-action prediction clues).",
      "- celpip_s5: MUST include content.compare_options (array of 2 objects: { label: 'Option A'|'Option B', title, bullets: string[], price?, image_prompt }) AND content.compare_counter_option ({ label: 'Option C', title, bullets: string[], price?, image_prompt }). Every S5 option's image_prompt MUST describe a clean, realistic product or real-world daylight photograph (NEVER cartoon, hand-drawn, watercolor, or sketch illustration).",
      "- celpip_s8: image_prompt MUST be unmistakably bizarre/unusual/quirky in simple 2D CELPIP cartoon style drawn as a simple naive hand-drawn 2D ink-and-watercolor sketch on a plain uncluttered white background.",
      "- celpip_r2: image_prompt MUST specify a clean flat brochure/schedule diagram WITH readable English headings/labels. MUST ALSO include content.inline_cloze_text (an email with headers Subject:/To:/From: and EXACTLY 5 inline blanks written as [[BLANK:1]], [[BLANK:2]], [[BLANK:3]], [[BLANK:4]], [[BLANK:5]]) AND content.mcq_items (array of EXACTLY 8 objects with id 'r2-q1'..'r2-q8', options: 4 distinct strings, correct_answer: '1'|'2'|'3'|'4' (1-based), prompt: 'Blank #1'..'Blank #5' for Q1-Q5 and full comprehension question stems for Q6-Q8, plus explanation_fa).",
      "- ALL CELPIP Listening tasks (celpip_l1..celpip_l6): MUST include content.speaker_profiles as an array of { label: 'Speaker A'|'Speaker B'|'Speaker C', name: string, role: string, gender: 'male'|'female' }, introduce names/roles naturally in the dialogue, and NEVER write literal 'Speaker A', 'Speaker B', or 'Speaker C' inside mcq_items prompts or options (always refer to speakers naturally by gender, role, or name such as 'the man', 'the woman', 'Mark', or 'the clerk').",
      "- celpip_l1: MUST output content.audio_segments as an array of EXACTLY 3 sequential conversation parts (115-165 words per section, 370-470 words total, ~3 min at 145 wpm: [{ index: 0, label: 'Conversation Section 1', script: 'Speaker A: ...\\nSpeaker B: ...' }, { index: 1, ... }, { index: 2, ... }]). Use ONLY plain 'Speaker A:' and 'Speaker B:' labels (NO custom role names like 'Homeowner:' or 'Agent:'), with EVERY turn on its own newline (\\n). Also output content.mcq_items with EXACTLY 8 items (Q1-Q2 segment_index: 0, Q3-Q5 segment_index: 1, Q6-Q8 segment_index: 2), each strictly grounded in its assigned section, with 4 options and 1-based correct_answer '1'|'2'|'3'|'4'.",
      "- Official Listening script lengths (calibrated from 28 mocks at ~145 wpm — NEVER write short summaries!): celpip_l2 (280-375 words, ~2.3 min), celpip_l3 (325-440 words, ~2.5 min), celpip_l4 (175-225 words, ~1.3 min), celpip_l5 (375-515 words, ~3.1 min, 3 speakers A/B/C + 6 sequential 8s-10s Google Flow prompts in content.video_prompts), celpip_l6 (380-460 words, ~3.0 min).",
      `- Official Reading passage lengths: celpip_r1 (330-395 words formatted cleanly as greeting + 3-4 short paragraphs + sign-off separated by \\n\\n, NEVER a single wall of text + 90-135 word reply cloze formatted cleanly with greeting, short paragraphs, and sign-off separated by \\n\\n), celpip_r2 (115-175 word email cloze), celpip_r3 (390-460 words across 4 paragraphs A-D, NEVER a 5th content paragraph E, ending with exact line "${R3_NOT_GIVEN_LINE}", plus 9 mcq_items with options ["A","B","C","D","E"] including 1-2 "5"=E answers), celpip_r4 (330-370 words + 90-130 word comment cloze).`,
      `- PTE Core Fill in the Blanks (fib_rw, fib_r, fib_l): ALWAYS put numbered blanks in content.passage_text as {{1}}, {{2}}, ... AND emit matching deduplicated content.blanks: [{"index":1,"options":["opt1","opt2","opt3","opt4"],"correct_answer":"exact option word"}]. Deduplicate any partial/truncated OCR lines (e.g. a cut-off "1. word1, word2," before the full "1." line — keep ONLY the complete entry per blank index). For fib_r also emit content.word_bank (all answers + distractors). For fib_l also emit content.audio_script (complete spoken text).`,
      `- Valid CELPIP codes: celpip_w1, celpip_w2, celpip_s1..celpip_s8, celpip_r1..celpip_r4, celpip_l1..celpip_l6. PTE codes: ra, rs, di, rts, asq, swt, we, fib_rw, mcm_r, ro, fib_r, mcs_r, sst, mcm_l, fib_l, mcs_l, smw, hiw, wfd.`,
      `- Tag every draft with difficulty_tier ("easy"|"medium"|"hard") and topic_category (strictly one of: ${TOPIC_CATEGORIES.join(", ")}).`,
      'Return ONLY valid JSON array: [{ "exam_type": "celpip"|"pte", "skill": string, "task_code": string, "task_title": string, "title": string, "difficulty": "Easy"|"Medium"|"Hard", "difficulty_tier": "easy"|"medium"|"hard", "topic_category": string, "content": { "prompt_text": string, "passage_text"?: string, "audio_script"?: string, "speaker_profiles"?: any[], "audio_segments"?: any[], "mcq_items"?: any[], "image_prompt"?: string, "video_prompts"?: string[], "compare_options"?: any[], "compare_counter_option"?: any, "sample_answer"?: string, "explanation_fa"?: string } }]',
    ].join("\n");

    const parts: Array<Record<string, unknown>> = [{ text: `${sys}\n\nUSER INPUT:\n${text || "(see attached screenshot)"}` }];
    if (imageBase64) parts.push({ inline_data: { mime_type: imageMime, data: imageBase64.replace(/^data:[^;]+;base64,/, "") } });

    const gRes = await fetchGeminiWithFallback(encodeURIComponent(apiKey), { contents: [{ role: "user", parts }], generationConfig: { temperature: 0.4, responseMimeType: "application/json", maxOutputTokens: 8192 } });
    if (!gRes.ok) throw new Error(`Gemini error ${gRes.status}`);
    const gJson = await gRes.json();
    const rawStr = String(gJson?.candidates?.[0]?.content?.parts?.[0]?.text || "[]").replace(/^```json\s*/i, "").replace(/\s*```$/, "").trim();
    const parsedDrafts = JSON.parse(rawStr);
    const drafts = Array.isArray(parsedDrafts) ? parsedDrafts : parsedDrafts && typeof parsedDrafts === "object" ? [parsedDrafts] : [];
    if (!drafts.length) return NextResponse.json({ success: true, rows: [], warnings: ["No exam task detected."] });

    const warnings: string[] = [];
    const hasCf = !!(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN);
    if (!hasCf) warnings.push("CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN روی Vercel/سرور تنظیم نشده؛ فقط پرامپت عکس ذخیره شد.");

    const pairByStem = new Map<string, { pairId: string; imageUrl?: string }>();
    const rows = [];
    const promotedRows: any[] = [];

    for (const d of drafts) {
      const examRaw = String(d.exam_type || "celpip").toLowerCase();
      const exam_type: ExamKey = examRaw === "celpip" ? "celpip" : examRaw === "pte" || examRaw === "pte_core" ? "pte" : (canonicalExamKey(examRaw) as ExamKey) || "celpip";
      const task_code = String(d.task_code || "celpip_w1").toLowerCase().trim();
      const canonicalSpec = getCelpipTaskSpec(task_code);
      const skill = (canonicalSpec?.skill as SkillKey) || inferSkill(task_code, d.skill);
      const title = String(d.title || `${exam_type.toUpperCase()} ${task_code}`).trim().slice(0, 140);
      const c = d.content && typeof d.content === "object" ? { ...d.content } : {};
      if (typeof c.inline_cloze_text === "string") {
        c.inline_cloze_text = stripLeadingClozeIntro(c.inline_cloze_text);
      }
      if (exam_type === "pte" && ["fib_rw", "fib_r", "fib_l"].includes(task_code)) {
        normalizePteFibContent(task_code, c);
      }

      // Normalize celpip_l1 3-segment structure & speaker turn newlines from canonical spec
      if (task_code === "celpip_l1" && Array.isArray(c.audio_segments) && c.audio_segments.length === 3) {
        const cleanSegs = c.audio_segments.map((seg: any, idx: number) => {
          const sc = normalizeDialogueNewlines(String(seg?.script || seg?.transcript || ""));
          return {
            index: idx,
            label: `Conversation Section ${idx + 1}`,
            audio_url: String(seg?.audio_url || ""),
            script: sc,
            transcript: sc,
          };
        });
        c.audio_segments = cleanSegs;
        c.transcript = cleanSegs.map((s: any, idx: number) => `[Section ${idx + 1}]\n${s.script}`).join("\n\n");
        c.audio_script = c.transcript;
        c.audio_only_questions = true;
      }
      if (canonicalSpec?.defaultSegmentMap && Array.isArray(c.mcq_items)) {
        c.mcq_items = c.mcq_items.map((it: any, idx: number) => ({
          ...it,
          id: it?.id || `${task_code.replace("celpip_", "")}-q${idx + 1}`,
          segment_index:
            it?.segment_index === 0 || it?.segment_index === 1 || it?.segment_index === 2
              ? it.segment_index
              : canonicalSpec.defaultSegmentMap![idx] ?? 2,
        }));
      }

      // Duplicate prevention against published + quarantined rows for this task_code
      const existingPool = await loadExistingForTask(task_code);
      const dup = checkDuplicateContent({ title, content: c }, existingPool, 0.7);
      if (dup.isDuplicate) {
        const matchedRow = dup.matchedId
          ? existingPool.find((x) => x.id === dup.matchedId)
          : undefined;

        // PTE Core Core-P promotion: if an existing main-bank PTE row (is_prediction = false) matches,
        // promote it in-place to is_prediction = true (merging cleaner/more complete content, leaving zero duplicates).
        if (
          exam_type === "pte" &&
          matchedRow &&
          String(matchedRow.exam_type || "").toLowerCase() === "pte" &&
          !matchedRow.is_prediction
        ) {
          const exContent =
            matchedRow.content && typeof matchedRow.content === "object"
              ? { ...matchedRow.content }
              : {};
          const mergedContent: Record<string, any> = { ...exContent };

          for (const key of [
            "prompt_text",
            "passage_text",
            "audio_script",
            "transcript",
            "sample_answer",
            "explanation_fa",
            "image_url",
            "audio_url",
          ]) {
            const newVal = typeof c[key] === "string" ? c[key].trim() : "";
            const oldVal = typeof exContent[key] === "string" ? exContent[key].trim() : "";
            if (newVal && (!oldVal || newVal.length > oldVal.length * 1.15)) {
              mergedContent[key] = newVal;
            }
          }

          for (const arrKey of [
            "mcq_items",
            "blanks",
            "options",
            "key_points",
            "image_key_elements",
          ]) {
            if (
              Array.isArray(c[arrKey]) &&
              c[arrKey].length > 0 &&
              (!Array.isArray(exContent[arrKey]) || exContent[arrKey].length === 0)
            ) {
              mergedContent[arrKey] = c[arrKey];
            }
          }

          const chosenTitle =
            String(matchedRow.title || "").trim().length >= 4 ? String(matchedRow.title).trim() : title;

          const { data: promoted, error: promoteErr } = await supabase
            .from("exam_questions")
            .update({
              is_prediction: true,
              title: chosenTitle,
              content: mergedContent,
              audit_notes: `Promoted existing PTE question to Core P via Admin Studio (${dup.reason}).`,
            })
            .eq("id", matchedRow.id)
            .select("*")
            .single();

          if (promoteErr) {
            warnings.push(
              `Failed to promote existing PTE question ${matchedRow.id} to Core P: ${promoteErr.message}`
            );
          } else {
            matchedRow.is_prediction = true;
            matchedRow.content = mergedContent;
            if (promoted) promotedRows.push(promoted);
            warnings.push(
              `Promoted existing question to Core P: ${chosenTitle} (${matchedRow.id}) — سوال موجود به Core P ارتقا یافت`
            );
          }
          continue;
        }

        warnings.push(`Skipped duplicate (${dup.reason}) for ${task_code}: "${title}" ≈ "${dup.matchedTitle}"`);
        continue;
      }

      const rawTier = String(d.difficulty_tier || d.difficulty || "medium").toLowerCase().trim();
      const difficultyTier: "easy" | "medium" | "hard" =
        rawTier === "hard" ? "hard" : rawTier === "easy" ? "easy" : "medium";
      const difficulty: Difficulty =
        difficultyTier === "hard" ? "Hard" : difficultyTier === "easy" ? "Easy" : "Medium";
      const topicCategory = resolveTopicCategory(d.topic_category ?? c.topic_category, title, c);
      c.difficulty_tier = difficultyTier;
      c.topic_category = topicCategory;
      const isPair = task_code === "celpip_s3" || task_code === "celpip_s4";
      const pairStemKey = isPair
        ? title.toLowerCase().replace(/\b(describing a scene|making predictions|speaking task [34]|s[34])\b/gi, "").replace(/[^a-z0-9]+/g, " ").trim() || "default"
        : "";
      let pairEntry = isPair ? pairByStem.get(pairStemKey) : undefined;
      if (isPair && !pairEntry) {
        pairEntry = { pairId: makeId("pair", `${pairStemKey}|${title}`).slice(5) };
        pairByStem.set(pairStemKey, pairEntry);
      }
      const sharedPairId = pairEntry?.pairId ?? null;
      if (isPair && sharedPairId) c.shared_pair_id = sharedPairId;

      const id = isPair ? `${task_code === "celpip_s3" ? "pair_s3" : "pair_s4"}_${sharedPairId}` : makeId("studio", `${exam_type}|${task_code}|${title}|${String(c.prompt_text || "").slice(0, 120)}`);
      const applyStyle = (p: string) => {
        if (task_code === "celpip_s5") {
          const cleanPhoto = p
            .replace(/\b(simple|naive|amateurish|hand-drawn|2d|colored|cartoon|illustration|watercolor|marker|sketch|ink\s+outlines?|storybook|esl\s+textbook|dot\s+eyes)\b[^,.;]*/gi, "")
            .replace(/\s{2,}/g, " ")
            .replace(/^[,.;:\-\s]+/, "")
            .trim();
          return `${CELPIP_S5_PHOTO_PREFIX} ${cleanPhoto || title}`;
        }
        const clean = p
          .replace(/\b(no|never)\s+(3d|pixar|cgi|anime|photorealism|photorealistic|photo|digital airbrush|glossy|cinematic)[^,.;]*/gi, "")
          .replace(/,?\s*(shot in|shallow depth of field|depth of field|dslr|bokeh|photorealistic|photo-realistic|3d render|pixar|cgi|cinematic lighting)[^,.;]*/gi, "")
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
        if (isPair && pairEntry?.imageUrl) {
          c.image_url = pairEntry.imageUrl;
        } else {
          const gen = await generateCloudflareImage(applyStyle(String(c.image_prompt)));
          if (!gen.buf) warnings.push(`${task_code}: ${gen.error}`);
          else {
            const up = await uploadToBucket(supabase, `images/${id}.png`, gen.buf);
            if (!up.url) warnings.push(`${task_code}: ${up.error}`);
            else {
              c.image_url = up.url;
              if (isPair && pairEntry) pairEntry.imageUrl = up.url;
            }
          }
        }
      }

      if (task_code === "celpip_r3") {
        if (typeof c.passage_text === "string") {
          c.passage_text = ensureR3NotGivenLine(c.passage_text);
        }
        if (Array.isArray(c.mcq_items)) {
          c.mcq_items = c.mcq_items.map((it: any) => ({
            ...it,
            options: ["A", "B", "C", "D", "E"],
          }));
        }
      }

      const isPredDefault = exam_type === "pte" ? Boolean(body?.isPrediction ?? body?.is_prediction ?? false) : true;
      const rowObj = {
        id,
        exam_type,
        skill,
        task_code,
        task_title: String(d.task_title || canonicalSpec?.label || title).trim().slice(0, 140),
        title,
        difficulty,
        ...(canonicalSpec ? { prep_seconds: canonicalSpec.prepSeconds, duration_seconds: canonicalSpec.durationSeconds } : {}),
        is_prediction: isPredDefault,
        status: "quarantined" as const,
        curation_tier: "Needs Review" as const,
        quality_score: 0,
        audit_notes: "Created via Admin Question Studio v2 (pending review).",
        content: { ...c, source_type: "recall" },
      };
      rows.push(rowObj);
      existingPool.push({
        id: rowObj.id,
        exam_type: rowObj.exam_type,
        is_prediction: isPredDefault,
        status: rowObj.status,
        title: rowObj.title,
        content: rowObj.content,
      });
    }

    if (rows.length === 0) {
      return NextResponse.json({ success: true, rows: promotedRows, warnings });
    }

    const { error } = await supabase.from("exam_questions").upsert(rows, { onConflict: "id" });
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, rows: [...promotedRows, ...rows], warnings });
  } catch (e: unknown) {
    return NextResponse.json({ success: false, error: e instanceof Error ? e.message : "Unknown error" }, { status: 500 });
  }
}
