import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const getArg = (name, def) => {
  const i = args.indexOf(name);
  return i !== -1 && args[i + 1] ? args[i + 1] : def;
};

const TASK = String(getArg("--task", "celpip_r3")).toLowerCase();
const COUNT = Math.max(1, Math.min(20, Number(getArg("--count", "3")) || 3));
const PUBLISH = args.includes("--publish");
const DRY = args.includes("--dry-run");

if (!["celpip_r1", "celpip_r3", "celpip_r4"].includes(TASK)) {
  console.error("Supported tasks: celpip_r1, celpip_r3, celpip_r4");
  process.exit(1);
}

const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
const geminiKey = process.env.GEMINI_API_KEY;
if (!geminiKey) { console.error("Missing GEMINI_API_KEY in .env.local"); process.exit(1); }

const MODELS = ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"];
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const { data: tpl, error: tplErr } = await sb
  .from("exam_questions")
  .select("*")
  .eq("task_code", TASK)
  .eq("status", "published")
  .eq("content->>source_type", "official")
  .limit(1)
  .single();
if (tplErr || !tpl) { console.error("Template row not found:", tplErr?.message); process.exit(1); }

const { data: existingRows } = await sb
  .from("exam_questions")
  .select("title")
  .eq("task_code", TASK);
const seenTitles = new Set((existingRows || []).map((r) => norm(r.title)));

const TASK_PROMPTS = {
  celpip_r1: `Create ONE brand-new, authentic CELPIP Reading Part 1 (Reading Correspondence) exam set (CLB 8-12 level, realistic Canadian everyday or workplace context).
Return ONLY valid JSON:
{
  "title": "Short unique 3-5 word topic title",
  "passage_text": "Realistic letter/email (~240-320 words) with greeting and sign-off",
  "inline_cloze_text": "Short reply email (~130-170 words) containing exactly 5 blanks numbered [7], [8], [9], [10], [11]",
  "mcq_items": [
    {"id":"r1-q1","prompt":"...","options":["...","...","...","..."],"correct_answer":"1","explanation_fa":"یک جمله کوتاه توضیح فارسی"}
  ]
}
Rules:
- EXACTLY 11 mcq_items: r1-q1..r1-q6 are comprehension questions about passage_text; r1-q7..r1-q11 fill blanks [7]..[11] in inline_cloze_text.
- Every item MUST have exactly 4 plausible options.
- correct_answer MUST be a 1-indexed string: "1", "2", "3", or "4".
- Avoid these existing titles: `,

  celpip_r3: `Create ONE brand-new, authentic CELPIP Reading Part 3 (Reading for Information) exam set (CLB 9-12 level, realistic Canadian science, history, nature, or society article).
Return ONLY valid JSON:
{
  "title": "Short unique 3-5 word topic title",
  "passage_text": "A. (paragraph 1, ~95 words)\\n\\nB. (paragraph 2, ~95 words)\\n\\nC. (paragraph 3, ~95 words)\\n\\nD. (paragraph 4, ~95 words)",
  "mcq_items": [
    {"id":"r3-q1","prompt":"Factual paraphrase statement...","options":["A","B","C","D","E"],"correct_answer":"2","explanation_fa":"یک جمله توضیح فارسی با اشاره به پاراگراف"}
  ]
}
Rules:
- passage_text MUST have exactly 4 labeled paragraphs starting with "A. ", "B. ", "C. ", "D. ".
- EXACTLY 9 mcq_items (r3-q1..r3-q9). At least 1-2 statements MUST be Not Given ("5" = E), and spread answers across A-E.
- Every item MUST have options: ["A","B","C","D","E"].
- correct_answer MUST be a 1-indexed string: "1" (A), "2" (B), "3" (C), "4" (D), or "5" (E).
- Avoid these existing titles: `,

  celpip_r4: `Create ONE brand-new, authentic CELPIP Reading Part 4 (Reading for Viewpoints) exam set (CLB 9-12 level, Canadian editorial/news debate article with two competing perspectives).
Return ONLY valid JSON:
{
  "title": "Short unique 3-5 word topic title",
  "passage_text": "Editorial article (~380-460 words, 4 paragraphs presenting two named experts with differing viewpoints)",
  "inline_cloze_text": "Short reader comment (~120-160 words) containing exactly 5 blanks numbered [6], [7], [8], [9], [10]",
  "mcq_items": [
    {"id":"r4-q1","prompt":"...","options":["...","...","...","..."],"correct_answer":"3","explanation_fa":"یک جمله توضیح فارسی"}
  ]
}
Rules:
- EXACTLY 10 mcq_items: r4-q1..r4-q5 are comprehension questions about passage_text; r4-q6..r4-q10 fill blanks [6]..[10] in inline_cloze_text.
- Every item MUST have exactly 4 plausible options.
- correct_answer MUST be a 1-indexed string: "1", "2", "3", or "4".
- Avoid these existing titles: `,
};

const EXPECTED_Q = TASK === "celpip_r1" ? 11 : TASK === "celpip_r3" ? 9 : 10;
const EXPECTED_OPTS = TASK === "celpip_r3" ? 5 : 4;

async function generateOne(attemptIdx) {
  const avoidList = [...seenTitles].slice(-30).join("; ");
  const prompt = TASK_PROMPTS[TASK] + avoidList + `\n(Unique seed: ${attemptIdx}-${Date.now()})`;

  for (const model of MODELS) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(45000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.7, maxOutputTokens: 4096 },
        }),
      });
      if (!res.ok) continue;
      const txt = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const j = JSON.parse(txt.replace(/```json|```/g, "").trim());
      // Strict validation matching live site schema
      if (!j?.title || !j?.passage_text || !Array.isArray(j?.mcq_items)) continue;
      if (j.mcq_items.length !== EXPECTED_Q) continue;
      const validItems = j.mcq_items.every(
        (m) =>
          m?.prompt &&
          Array.isArray(m?.options) &&
          m.options.length === EXPECTED_OPTS &&
          new RegExp(`^[1-${EXPECTED_OPTS}]$`).test(String(m?.correct_answer))
      );
      if (!validItems) continue;
      if (seenTitles.has(norm(j.title))) continue;
      return j;
    } catch {}
  }
  return null;
}

console.log(`Generating ${COUNT} original ${TASK} set(s) [status=${PUBLISH ? "published" : "quarantined"}, mode=${DRY ? "DRY-RUN" : "SAVE"}]...`);
let created = 0;

for (let i = 1; i <= COUNT; i++) {
  const gen = await generateOne(i);
  if (!gen) { console.log(`  [${i}/${COUNT}] SKIP (validation or Gemini error)`); continue; }

  const shortId = crypto.randomBytes(6).toString("hex");
  const id = `orig_${TASK}_${shortId}`;
  const content = {
    source_type: "original",
    passage_text: gen.passage_text,
    mcq_items: gen.mcq_items,
    ...(gen.inline_cloze_text ? { inline_cloze_text: gen.inline_cloze_text, document_2: gen.inline_cloze_text } : {}),
  };

  console.log(`  [${i}/${COUNT}] OK: "${gen.title}" (${gen.mcq_items.length} MCQs) -> ${id}`);
  seenTitles.add(norm(gen.title));

  if (!DRY) {
    const row = {
      id,
      exam_type: tpl.exam_type,
      skill: tpl.skill,
      task_code: tpl.task_code,
      task_title: tpl.task_title,
      question_number: `#OR-${shortId.slice(0, 4).toUpperCase()}`,
      title: gen.title.trim(),
      status: PUBLISH ? "published" : "quarantined",
      is_prediction: false,
      prep_seconds: tpl.prep_seconds,
      duration_seconds: tpl.duration_seconds,
      content,
    };
    const { error } = await sb.from("exam_questions").insert(row);
    if (error) { console.error("  DB ERR:", error.message); continue; }
    created++;
  }
  await new Promise((r) => setTimeout(r, 500));
}

console.log(`\nDONE! Saved ${DRY ? 0 : created} / ${COUNT} new original ${TASK} question set(s).`);
