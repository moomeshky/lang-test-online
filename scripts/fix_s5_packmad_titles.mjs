import { createClient } from "@supabase/supabase-js";

const apply = process.argv.includes("--apply");
const limitArg = process.argv.find((a) => a.startsWith("--limit="));
const limit = limitArg ? Number(limitArg.split("=")[1]) : 35;

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const geminiKey = process.env.GEMINI_API_KEY;
if (!geminiKey) { console.error("Missing GEMINI_API_KEY"); process.exit(1); }

const GENERIC = new Set(["", "option a", "option b", "option c", "alternative option", "alternative choice"]);
const isGeneric = (s) => {
  const t = String(s || "").trim().toLowerCase();
  return !t || t.length < 4 || GENERIC.has(t) || /\bis better\b|\bprefer\b|\bchoose\b/i.test(t);
};

async function suggestTitles(row) {
  const c = row.content || {};
  const optA = c.compare_options?.[0] || {};
  const optB = c.compare_options?.[1] || {};
  const optC = c.compare_counter_option || {};

  const prompt = [
    "Return ONLY valid JSON: {\"a\":\"...\",\"b\":\"...\",\"c\":\"...\"}.",
    "Write a short, concrete 2-4 word English noun phrase title for each CELPIP Speaking Task 5 option below (NO verbs like 'is better', 'prefer', 'choose', NO 'Option A/B').",
    `Task Title: ${row.title}`,
    `Step 1 Prompt: ${c.compare_step1_prompt || c.prompt_text || ""}`,
    `Option A specs: ${(optA.specs || optA.bullets || []).join(" | ")}`,
    `Option B specs: ${(optB.specs || optB.bullets || []).join(" | ")}`,
    `Step 2 Counter Prompt: ${c.compare_step2_prompt || ""}`,
    `Option C specs: ${(optC.specs || optC.bullets || []).join(" | ")}`,
  ].join("\n");

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${geminiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.2, maxOutputTokens: 200 },
    }),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}`);
  const j = await res.json();
  const txt = j?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
  return JSON.parse(txt.replace(/```json|```/g, "").trim());
}

const { data, error } = await sb
  .from("exam_questions")
  .select("id, title, content")
  .eq("task_code", "celpip_s5")
  .eq("status", "published");
if (error) { console.error(error); process.exit(1); }

const targets = (data || []).filter((r) => {
  const c = r.content || {};
  const a = c.compare_options?.[0]?.title || c.compare_options?.[0]?.name || "";
  const b = c.compare_options?.[1]?.title || c.compare_options?.[1]?.name || "";
  const co = c.compare_counter_option?.title || c.compare_counter_option?.name || "";
  return isGeneric(a) || isGeneric(b) || isGeneric(co);
}).slice(0, limit);

console.log(`Found ${targets.length} S5 rows needing clean option titles (${apply ? "APPLY" : "DRY-RUN"})...`);

const table = [];
for (const r of targets) {
  try {
    const t = await suggestTitles(r);
    table.push({ id: r.id, title: r.title.slice(0, 32), A: t.a, B: t.b, C: t.c });
    if (apply) {
      const c = { ...(r.content || {}) };
      if (Array.isArray(c.compare_options)) {
        if (c.compare_options[0] && t.a) c.compare_options[0] = { ...c.compare_options[0], title: t.a, name: t.a };
        if (c.compare_options[1] && t.b) c.compare_options[1] = { ...c.compare_options[1], title: t.b, name: t.b };
      }
      if (c.compare_counter_option && t.c) {
        c.compare_counter_option = { ...c.compare_counter_option, title: t.c, name: t.c };
      }
      const { error: uErr } = await sb.from("exam_questions").update({ content: c }).eq("id", r.id);
      if (uErr) console.error("ERR", r.id, uErr.message);
    }
    await new Promise((res) => setTimeout(res, 600));
  } catch (e) {
    console.error("FAIL", r.id, e.message);
  }
}

console.table(table);
if (!apply) console.log("DRY-RUN finished. Re-run with --apply to save.");
