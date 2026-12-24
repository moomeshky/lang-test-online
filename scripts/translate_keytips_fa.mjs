import fs from "fs";

const p = "data/exam-specifications.ts";
let src = fs.readFileSync(p, "utf8");
const geminiKey = process.env.GEMINI_API_KEY;
if (!geminiKey) { console.error("Missing GEMINI_API_KEY in .env.local"); process.exit(1); }

const MODELS = ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"];

// Extract every string inside keyTips: [ ... ] arrays
const arrayRe = /keyTips\s*:\s*\[([\s\S]*?)\]/g;
const strRe = /"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'/g;
const candidates = new Set();

for (const am of src.matchAll(arrayRe)) {
  const body = am[1];
  for (const sm of body.matchAll(strRe)) {
    const val = sm[1] ?? sm[2] ?? "";
    if (/[a-zA-Z]{4,}/.test(val) && !/[\u0600-\u06FF]{4,}/.test(val)) {
      candidates.add(val);
    }
  }
}

const list = [...candidates];
console.log(`Found ${list.length} English keyTips item(s) to translate.`);
if (!list.length) process.exit(0);

async function translateBatch(items) {
  const prompt = `Translate each CELPIP/PTE/TCF/TEF exam strategic tip below into concise, natural, practical Persian (Farsi) for Iranian language-exam candidates.
Keep official English exam terms/acronyms (CELPIP, PTE Core, CLB, Speaking, Writing, Reading, Listening, Task 1) where natural.
Return ONLY a valid JSON array of strings in the EXACT same order and length.\n\nInput:\n${JSON.stringify(items)}`;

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
for (let i = 0; i < list.length; i += 10) {
  const chunk = list.slice(i, i + 10);
  const tr = await translateBatch(chunk);
  if (!tr) { console.warn(`Batch ${i} failed, skipping`); continue; }
  chunk.forEach((orig, idx) => map.set(orig, String(tr[idx] || orig)));
  console.log(`Translated ${Math.min(i + 10, list.length)} / ${list.length}`);
}

let replaced = 0;
src = src.replace(arrayRe, (full, body) => {
  const newBody = body.replace(strRe, (m, dq, sq) => {
    const val = dq ?? sq ?? "";
    if (!map.has(val)) return m;
    replaced++;
    return JSON.stringify(map.get(val));
  });
  return full.replace(body, newBody);
});

fs.writeFileSync(p, src, "utf8");
console.log(`UPDATED ${replaced} keyTips string(s) in ${p}`);
