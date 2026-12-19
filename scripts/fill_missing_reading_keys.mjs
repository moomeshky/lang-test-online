import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnv(file = ".env.local") {
  const out = { ...process.env };
  const p = path.resolve(file);
  if (!fs.existsSync(p)) return out;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i === -1) continue;
    const k = t.slice(0, i).trim();
    const v = t.slice(i + 1).trim().replace(/^["']|["']$/g, "");
    if (!out[k]) out[k] = v;
  }
  return out;
}

const args = process.argv.slice(2);
const APPLY = args.includes("--apply");
const limitArg = args.find((a) => a.startsWith("--limit="));
const LIMIT = limitArg ? Number(limitArg.split("=")[1]) : Infinity;

const env = loadEnv();
const supabaseUrl = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceKey) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}
const openrouterKey = env.OPENROUTER_API_KEY;
const geminiKey = env.GEMINI_API_KEY;
if (!openrouterKey && !geminiKey) {
  console.error("Missing OPENROUTER_API_KEY or GEMINI_API_KEY in .env.local");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceKey);

function isValidKey(val, optLen) {
  const n = Number(String(val ?? "").trim());
  return Number.isInteger(n) && n >= 1 && n <= optLen;
}

async function solveMissing(row, missing) {
  const c = row.content || {};
  const prompt = [
    "You are an official CELPIP Reading answer-key verifier.",
    "Read the passage(s) and choose the single best option (1-based index as a string: \"1\"..\"4\") for each missing question.",
    "Return ONLY valid JSON: {\"answers\":[{\"id\":\"...\",\"correct_answer\":\"1\",\"explanation_fa\":\"توضیح کوتاه فارسی\"}]}",
    c.passage_text ? `\nPASSAGE:\n${c.passage_text}` : "",
    c.document_2 ? `\nDOCUMENT 2:\n${c.document_2}` : "",
    c.inline_cloze_text ? `\nINLINE REPLY/CLOZE:\n${c.inline_cloze_text}` : "",
    "\nMISSING QUESTIONS:\n" + JSON.stringify(missing.map((q) => ({ id: q.id, prompt: q.prompt, options: q.options })), null, 2),
  ].join("\n");

  if (openrouterKey) {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${openrouterKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-4o-mini",
        temperature: 0, max_tokens: 1200,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: prompt }],
      }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json?.error?.message || `OpenRouter HTTP ${res.status}`);
    return JSON.parse(json.choices[0].message.content);
  }

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${geminiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 1200, responseMimeType: "application/json" },
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message || `Gemini HTTP ${res.status}`);
  return JSON.parse(json.candidates[0].content.parts[0].text);
}

const { data: rows, error } = await supabase
  .from("exam_questions")
  .select("id,task_code,title,status,content,audit_notes")
  .eq("exam_type", "celpip")
  .eq("skill", "reading")
  .eq("status", "quarantined");

if (error) throw error;
const targets = rows.slice(0, LIMIT);
console.log(`Mode: ${APPLY ? "APPLY" : "DRY-RUN"} | Quarantined rows: ${rows.length} | Processing: ${targets.length}`);

let fixedRows = 0;
let filledItems = 0;
for (const row of targets) {
  const items = Array.isArray(row.content?.mcq_items) ? [...row.content.mcq_items] : [];
  const missing = items.filter((q) => Array.isArray(q.options) && q.options.length >= 2 && !isValidKey(q.correct_answer, q.options.length));
  if (!missing.length) {
    console.log(`[SKIP-COMPLETE] ${row.id}`);
    continue;
  }
  try {
    const out = await solveMissing(row, missing);
    const map = new Map((out.answers || []).map((a) => [String(a.id), a]));
    let added = 0;
    const updated = items.map((q) => {
      if (isValidKey(q.correct_answer, q.options?.length || 0)) return q;
      const ans = map.get(String(q.id));
      if (ans && isValidKey(ans.correct_answer, q.options?.length || 0)) {
        added++;
        return { ...q, correct_answer: String(ans.correct_answer).trim(), explanation_fa: ans.explanation_fa || q.explanation_fa };
      }
      return q;
    });
    const allValid = updated.every((q) => Array.isArray(q.options) && q.options.length >= 2 && isValidKey(q.correct_answer, q.options.length));
    console.log(`[${APPLY ? "UPDATED" : "WOULD-UPDATE"}] ${row.id} (${row.task_code}) +${added}/${missing.length} | allValid=${allValid}`);
    if (APPLY && added > 0) {
      const { error: uErr } = await supabase
        .from("exam_questions")
        .update({
          content: { ...row.content, mcq_items: updated },
          status: allValid ? "published" : "quarantined",
          audit_notes: `کلیدهای خالی (${added} مورد) با AI روی temperature=0 تکمیل و اعتبارسنجی شدند`,
        })
        .eq("id", row.id);
      if (uErr) throw uErr;
    }
    fixedRows++;
    filledItems += added;
    await new Promise((r) => setTimeout(r, 4500));
  } catch (e) {
    console.error(`[ERROR] ${row.id}:`, e.message);
  }
}
console.log(`Done. Rows touched: ${fixedRows}, keys filled: ${filledItems}`);







