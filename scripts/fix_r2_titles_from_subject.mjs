import { createClient } from "@supabase/supabase-js";

const APPLY = process.argv.includes("--apply");
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
const geminiKey = process.env.GEMINI_API_KEY;
const MODELS = ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"];

function titleCase(str) {
  return String(str || "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

function extractSubject(c) {
  const txt = String(c.inline_cloze_text || c.document_2 || "");
  const m = txt.match(/Subject\s*:\s*([^\n\r]+?)(?:\s+To\s*:|\s+From\s*:|\s+Date\s*:|$)/i);
  if (m && m[1]) {
    const clean = m[1].replace(/^(?:Re|Fwd)\s*:\s*/i, "").trim();
    if (clean.length >= 4 && clean.length <= 70) return titleCase(clean);
  }
  return null;
}

async function geminiTitleFromDoc(c) {
  if (!geminiKey) return null;
  const doc = String(c.inline_cloze_text || c.document_2 || "").slice(0, 900);
  if (!doc) return null;
  const prompt = `Read this email/text from a CELPIP Reading Part 2 question and return ONLY a short 3-5 word English title summarizing its real topic (no quotes, no "Reading", no "Diagram").\n\n${doc}`;
  for (const model of MODELS) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 24 },
        }),
      });
      if (!res.ok) continue;
      const t = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const clean = t.replace(/^["'`]+|["'`]+$/g, "").trim();
      if (clean.length >= 4 && clean.length <= 65) return titleCase(clean);
    } catch {}
  }
  return null;
}

const { data: rows, error } = await sb
  .from("exam_questions")
  .select("id, question_number, title, content")
  .eq("task_code", "celpip_r2")
  .eq("status", "published")
  .order("id", { ascending: true });
if (error) { console.error(error); process.exit(1); }

const updates = [];
for (const r of rows || []) {
  const c = r.content || {};
  let newTitle = extractSubject(c);
  const src = newTitle ? "subject" : "gemini";
  if (!newTitle) newTitle = await geminiTitleFromDoc(c);
  if (!newTitle) { console.log(`  SKIP ${r.question_number || r.id}`); continue; }
  console.log(`  [${r.question_number || r.id}] (${src}) -> "${newTitle}"`);
  updates.push({ id: r.id, newTitle, content: { ...c, title: newTitle } });
}

if (!APPLY) {
  console.log(`\nDRY RUN complete (${updates.length} / ${rows?.length || 0} titles ready). Re-run with --apply to save.`);
  process.exit(0);
}

let ok = 0;
for (const u of updates) {
  const { error: uErr } = await sb
    .from("exam_questions")
    .update({ title: u.newTitle, content: u.content })
    .eq("id", u.id);
  if (uErr) console.error("ERR", u.id, uErr.message);
  else ok++;
}
console.log(`\nDONE! Updated ${ok} / ${updates.length} R2 titles!`);
