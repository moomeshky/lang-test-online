import fs from "fs";

const p = "data/exam-specifications.ts";
let src = fs.readFileSync(p, "utf8");
const geminiKey = process.env.GEMINI_API_KEY;
if (!geminiKey) { console.error("Missing GEMINI_API_KEY in .env.local"); process.exit(1); }

const MODELS = ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"];

// Collect unique English strategic tip strings
const tipRe = /((?:strategicTip|strategicTips|strategy|strategyTip|keyTip|proTip)\s*:\s*)(["'])((?:\\.|(?!\2).)*)\2/g;
const matches = [...src.matchAll(tipRe)];
const toTranslate = [...new Set(matches.map((m) => m[3]).filter((t) => /[a-zA-Z]{4,}/.test(t) && !/[\u0600-\u06FF]{5,}/.test(t)))];

console.log(`Found ${toTranslate.length} English strategic tip string(s) to translate.`);

async function translateBatch(items) {
  const prompt = `Translate each CELPIP/PTE/TCF/TEF exam strategic tip below into concise, natural, practical Persian (Farsi) for Iranian language-exam candidates.
Keep official exam terms/acronyms (like CELPIP, PTE Core, CLB, TCF, TEF, Speaking, Writing, Reading, Listening, Task 1) in English where natural.
Return ONLY a valid JSON array of strings in the EXACT same order and length as the input.\n\nInput:\n${JSON.stringify(items)}`;

  for (const model of MODELS) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.2, maxOutputTokens: 4096 },
        }),
      });
      if (!res.ok) continue;
      const txt = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const arr = JSON.parse(txt.replace(/```json|```/g, "").trim());
      if (Array.isArray(arr) && arr.length === items.length) return arr;
    } catch {}
  }
  return null;
}

const map = new Map();
for (let i = 0; i < toTranslate.length; i += 10) {
  const chunk = toTranslate.slice(i, i + 10);
  const tr = await translateBatch(chunk);
  if (!tr) { console.warn(`Batch ${i}-${i + chunk.length} skipped`); continue; }
  chunk.forEach((orig, idx) => map.set(orig, String(tr[idx] || orig).replace(/\\/g, "\\\\").replace(/"/g, '\\"')));
  console.log(`Translated ${Math.min(i + 10, toTranslate.length)} / ${toTranslate.length}`);
}

let replaced = 0;
src = src.replace(tipRe, (full, prefix, quote, inner) => {
  if (!map.has(inner)) return full;
  replaced++;
  return `${prefix}${JSON.stringify(map.get(inner).replace(/\\"/g, '"').replace(/\\\\/g, "\\"))}`;
});

fs.writeFileSync(p, src, "utf8");
console.log(`UPDATED ${replaced} strategic tip(s) in ${p}`);
