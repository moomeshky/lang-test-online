import { createClient } from "@supabase/supabase-js";

const APPLY = process.argv.includes("--apply");
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
const geminiKey = process.env.GEMINI_API_KEY;
if (!geminiKey) { console.error("Missing GEMINI_API_KEY"); process.exit(1); }

const MODELS = ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"];

async function makeTitle(row) {
  const c = row.content || {};
  const textSample = JSON.stringify({
    passage: String(c.passage_text || c.passage || "").slice(0, 700),
    email: String(c.email_text || c.doc2 || "").slice(0, 500),
    questions: Array.isArray(c.questions) ? c.questions.slice(0, 3).map((q) => q?.text || q?.prompt || q?.question) : [],
  });

  const prompt = `Read this CELPIP Reading Part 2 (Apply a Diagram) question and return ONLY a crisp, specific 3-5 word English title describing the diagram/topic (e.g. "Community Pool Schedule Email", "Hotel Room Rate Comparison", "City Bus Pass Options"). No quotes, no "Part 2", no "Reading", no generic words like "Examine the diagram".\n\n${textSample}`;

  for (const model of MODELS) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 30 },
        }),
      });
      if (!res.ok) continue;
      const t = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const clean = t.replace(/^["'`]+|["'`]+$/g, "").replace(/\s+/g, " ").trim();
      if (clean.length >= 6 && clean.length <= 65 && !/examine the informational/i.test(clean)) return clean;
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

const targets = (rows || []).filter((r) => !r.title || /examine the informational/i.test(r.title));
console.log(`Found ${targets.length} / ${rows?.length || 0} R2 row(s) with generic titles.`);

const updates = [];
for (const r of targets) {
  const newTitle = await makeTitle(r);
  if (!newTitle) { console.log(`  SKIP ${r.id}`); continue; }
  console.log(`  [${r.question_number || r.id}] -> "${newTitle}"`);
  updates.push({ id: r.id, newTitle, content: { ...(r.content || {}), title: newTitle } });
  await new Promise((res) => setTimeout(res, 250));
}

if (!APPLY) {
  console.log(`\nDRY RUN complete (${updates.length} titles ready). Re-run with --apply to save.`);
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
console.log(`\nDONE! Updated ${ok} / ${updates.length} R2 title(s).`);
