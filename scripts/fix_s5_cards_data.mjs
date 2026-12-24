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

async function splitWithGemini(promptText, card, isCounter) {
  const raw = JSON.stringify({ name: card.name || card.title || "", price: card.price || "", specs: card.specs || [] });
  const sys = `You fix CELPIP Speaking Task 5 comparison cards.
Given the task prompt and one raw card JSON, return ONLY valid JSON:
{"name":"short 2-5 word title","specs":["bullet 1","bullet 2","bullet 3"],"badge":"${isCounter ? "Your Friend's Choice / Your Family's Choice / Your Boss's Choice etc matching prompt" : ""}"}
Rules:
- Separate any specs/price concatenated into "name" out into "specs".
- Keep EVERY fact and price verbatim from the input. Do NOT invent prices.
- "specs" MUST have at least 3 concise, natural English bullet points.
- Put any price inside "specs" as its own bullet (e.g. "costs $35"), never inside "name".`;

  for (const model of MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${sys}\n\nPrompt: ${promptText}\nCard: ${raw}` }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.1, maxOutputTokens: 300 },
        }),
      });
      if (!res.ok) continue;
      const txt = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const parsed = JSON.parse(txt.replace(/```json|```/g, "").trim());
      if (parsed?.name && Array.isArray(parsed?.specs) && parsed.specs.length >= 2) return parsed;
    } catch {}
  }
  return null;
}

const { data: rows, error } = await sb
  .from("exam_questions")
  .select("id, question_number, title, content")
  .eq("task_code", "celpip_s5")
  .eq("status", "published");
if (error) { console.error(error); process.exit(1); }

let scanned = 0, fixedCards = 0, updatedRows = 0;

for (const r of rows || []) {
  const c = { ...(r.content || {}) };
  const opts = Array.isArray(c.compare_options) ? c.compare_options.map((x) => ({ ...x })) : [];
  let co = c.compare_counter_option ? { ...c.compare_counter_option } : null;
  const promptText = c.compare_step1_prompt || c.prompt_text || c.prompt || "";

  let rowDirty = false;
  const checkAndFix = async (card, isCounter, label) => {
    if (!card) return card;
    scanned++;
    const name = String(card.name || card.title || "").trim();
    const specs = Array.isArray(card.specs) ? card.specs.map((x) => String(x || "").trim()).filter(Boolean) : [];
    const needsFix =
      name.length > 40 ||
      specs.length < 3 ||
      (specs.length === 1 && specs[0].toLowerCase().includes(name.toLowerCase().slice(0, 15))) ||
      (isCounter && (!card.badge || /^option\s*[abc]$/i.test(String(card.badge))));
    if (!needsFix) return card;

    let res = null;
    if (name.includes("•") || (specs.length === 1 && specs[0].includes("•"))) {
      const merged = [name, ...specs].join(" • ").split(/\s*•\s*/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
      const uniq = [...new Set(merged)];
      if (uniq.length >= 3) res = { name: uniq[0], specs: uniq.slice(1), badge: isCounter ? "Your Family's Choice" : "" };
    }
    if (!res) {
      await new Promise((r) => setTimeout(r, 500));
      res = await splitWithGemini(promptText, card, isCounter);
    }
    if (!res) {
      console.log(`  SKIP (Gemini failed): ${r.id} [${label}] "${name.slice(0, 40)}"`);
      return card;
    }
    console.log(`\n[${r.question_number || r.id}] ${label}:`);
    console.log(`  OLD name: "${name}" | specs(${specs.length}): ${specs.join(" ; ")}`);
    console.log(`  NEW name: "${res.name}" | specs(${res.specs.length}): ${res.specs.join(" ; ")}${isCounter && res.badge ? ` | badge: "${res.badge}"` : ""}`);
    fixedCards++;
    rowDirty = true;
    return {
      ...card,
      name: res.name,
      title: res.name,
      price: "",
      specs: res.specs,
      bullets: res.specs,
      ...(isCounter && res.badge ? { badge: res.badge } : {}),
    };
  };

  if (opts[0]) opts[0] = await checkAndFix(opts[0], false, "A");
  if (opts[1]) opts[1] = await checkAndFix(opts[1], false, "B");
  if (co) co = await checkAndFix(co, true, "C");

  if (rowDirty) {
    updatedRows++;
    if (APPLY) {
      c.compare_options = opts;
      if (co) c.compare_counter_option = co;
      const { error: uErr } = await sb.from("exam_questions").update({ content: c }).eq("id", r.id);
      if (uErr) console.error("DB ERR", r.id, uErr.message);
      else console.log(`  SAVED ${r.id}`);
    }
  }
}

console.log(`\nSummary: scanned=${scanned} cards, fixedCards=${fixedCards}, updatedRows=${updatedRows}, mode=${APPLY ? "APPLY" : "DRY-RUN"}`);
