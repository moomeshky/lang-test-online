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

async function rebuildPrompt(passage, item) {
  const optsText = (item.options || []).map((o, i) => `${i + 1}) ${o}`).join("\n");
  const prompt = `A CELPIP Reading question lost its stem and only says "${item.prompt}".
Read the passage, the 4 options, and the correct answer (#${item.correct_answer}), and write ONLY the exact, concise, natural English question stem or sentence-completion lead-in that fits ALL 4 options cleanly (just like an official CELPIP question, e.g., "Why did Mark write to Sarah?" or "In the letter, Sarah").
Do NOT include the options, numbering, or quotes.

Passage:
${String(passage || "").slice(0, 2200)}

Options:
${optsText}
Correct answer: #${item.correct_answer}`;

  for (const model of MODELS) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.15, maxOutputTokens: 60 },
        }),
      });
      if (!res.ok) continue;
      const txt = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const clean = txt.replace(/^["'`]+|["'`]+$/g, "").replace(/\s+/g, " ").trim();
      if (clean.length >= 6 && !/^question\s*\d+$/i.test(clean)) return clean;
    } catch {}
  }
  return null;
}

const { data: rows, error } = await sb
  .from("exam_questions")
  .select("id, task_code, question_number, title, content")
  .in("task_code", ["celpip_r1", "celpip_r4"])
  .eq("status", "published");
if (error) { console.error(error); process.exit(1); }

let fixedCount = 0;
for (const r of rows || []) {
  const c = JSON.parse(JSON.stringify(r.content || {}));
  const qs = Array.isArray(c.mcq_items) ? c.mcq_items : [];
  let dirty = false;

  const maxQ = r.task_code === "celpip_r1" ? 6 : 5; for (let i = 0; i < Math.min(qs.length, maxQ); i++) {
    const p = String(qs[i]?.prompt || "").trim();
    if (!/^question\s*\d+$/i.test(p)) continue;

    const newStem = await rebuildPrompt(c.passage_text, qs[i]);
    if (!newStem) { console.log(`  SKIP ${r.id} Q${i + 1}`); continue; }
    console.log(`[${r.task_code} ${r.question_number || r.id}] Q${i + 1}: "${p}" -> "${newStem}"`);
    console.log(`   opts: ${(qs[i].options || []).join(" | ")} (ans: #${qs[i].correct_answer})`);
    qs[i].prompt = newStem;
    dirty = true;
    fixedCount++;
    await new Promise((res) => setTimeout(res, 250));
  }

  if (dirty && APPLY) {
    c.mcq_items = qs;
    const { error: uErr } = await sb.from("exam_questions").update({ content: c }).eq("id", r.id);
    if (uErr) console.error("DB ERR", r.id, uErr.message);
    else console.log(`  SAVED ${r.id}`);
  }
}

console.log(`\nDONE! ${fixedCount} placeholder prompt(s) ${APPLY ? "updated" : "previewed (DRY-RUN)"}.`);

