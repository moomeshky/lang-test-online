import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const apply = process.argv.includes("--apply");
const TARGET_NUMS = [34, 35, 37, 40, 42, 43, 45, 46, 50, 53, 56];
const DIR = path.join(process.cwd(), "s5_uploads");

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const geminiKey = process.env.GEMINI_API_KEY;
if (!geminiKey) { console.error("Missing GEMINI_API_KEY"); process.exit(1); }

const parseOrderNum = (v) => {
  const s = String(v ?? "").replace(/^#+/, "").trim();
  return /^\d{1,6}$/.test(s) && Number(s) > 0 ? Number(s) : 999999;
};
const srcType = (q) => {
  const m = q.content?.source_type;
  if (m === "official" || m === "recall" || m === "original") return m;
  return q.is_prediction || /^(pair_|studio_|tg_)/i.test(String(q.id || "")) ? "recall" : "official";
};

const files = fs.readdirSync(DIR).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).sort();
console.log(`Found ${files.length} image(s) in s5_uploads/ (no renaming needed!)`);
if (!files.length) process.exit(0);

const { data, error } = await sb
  .from("exam_questions")
  .select("id, title, is_prediction, question_number, content")
  .eq("task_code", "celpip_s5")
  .eq("status", "published");
if (error) { console.error(error); process.exit(1); }

const sorted = (data || []).sort((a, b) => {
  const ae = srcType(a) !== "official" ? 1 : 0;
  const be = srcType(b) !== "official" ? 1 : 0;
  if (ae !== be) return ae - be;
  const an = parseOrderNum(a.question_number), bn = parseOrderNum(b.question_number);
  if (an !== bn) return an - bn;
  return String(a.id || "").localeCompare(String(b.id || ""));
});

// Build the catalog of all 33 target slots
const slots = [];
const rowByNum = new Map();
for (const num of TARGET_NUMS) {
  const row = sorted[num - 1];
  if (!row) continue;
  rowByNum.set(num, row);
  const defs = [
    ["a", row.content?.compare_options?.[0]],
    ["b", row.content?.compare_options?.[1]],
    ["c", row.content?.compare_counter_option],
  ];
  for (const [slot, obj] of defs) {
    const title = obj?.title || obj?.name || "";
    if (title) slots.push({ key: `${num}_${slot}`, num, slot, title, rowTitle: row.title });
  }
}

async function identifyImage(filePath, mime, remaining) {
  const b64 = fs.readFileSync(filePath).toString("base64");
  const listText = remaining.map((s) => `${s.key}: ${s.title} (task: ${s.rowTitle})`).join("\n");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${geminiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{
        parts: [
          { text: `Look at this photo and pick the SINGLE BEST matching key from the list below. Return ONLY valid JSON: {"key":"<num>_<a|b|c>","confidence":"high|medium|low","seen":"brief 3-word description"}.\n\nCandidates:\n${listText}` },
          { inlineData: { mimeType: mime, data: b64 } },
        ],
      }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.0, maxOutputTokens: 120 },
    }),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}`);
  const txt = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
  return JSON.parse(txt.replace(/```json|```/g, "").trim());
}

const usedKeys = new Set();
const matches = [];
for (const f of files) {
  const full = path.join(DIR, f);
  const ext = path.extname(f).toLowerCase().replace(".", "").replace("jpeg", "jpg");
  const mime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  const remaining = slots.filter((s) => !usedKeys.has(s.key));
  if (!remaining.length) break;
  try {
    const r = await identifyImage(full, mime, remaining);
    const chosen = remaining.find((s) => s.key === r.key);
    if (chosen) {
      usedKeys.add(chosen.key);
      matches.push({ file: f, ext, mime, key: chosen.key, num: chosen.num, slot: chosen.slot, title: chosen.title, conf: r.confidence, seen: r.seen });
    } else {
      matches.push({ file: f, key: "UNMATCHED", title: r.seen || "?" });
    }
  } catch (e) {
    // Fallback: match by word overlap with filename (handles temporary Gemini 503/429)
    const fTokens = new Set(f.toLowerCase().replace(/[^a-z0-9]+/g, " ").split(/s+/).filter((w) => w.length > 2));
    let best = null, bestScore = 0;
    for (const cand of remaining) {
      const cTokens = cand.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").split(/s+/).filter((w) => w.length > 2);
      const score = cTokens.filter((w) => fTokens.has(w)).length;
      if (score > bestScore) { bestScore = score; best = cand; }
    }
    if (best && bestScore >= 1) {
      usedKeys.add(best.key);
      matches.push({ file: f, ext, mime, key: best.key, num: best.num, slot: best.slot, title: best.title, conf: "filename", seen: "matched from filename" });
    } else {
      matches.push({ file: f, key: "ERROR", title: e.message });
    }
  }
}

console.table(matches.map((m) => ({ file: m.file.slice(0, 28), target: m.key, option_title: m.title, conf: m.conf || "", seen: m.seen || "" })));

if (!apply) {
  console.log("\nDRY-RUN complete. If the table looks right, run with --apply to upload all.");
  process.exit(0);
}

// Group uploads by row number
const byNum = new Map();
for (const m of matches) {
  if (!m.num) continue;
  if (!byNum.has(m.num)) byNum.set(m.num, []);
  byNum.get(m.num).push(m);
}

for (const [num, items] of byNum.entries()) {
  const row = rowByNum.get(num);
  const c = { ...(row.content || {}) };
  const opts = Array.isArray(c.compare_options) ? [...c.compare_options] : [];
  let co = c.compare_counter_option ? { ...c.compare_counter_option } : null;

  for (const m of items) {
    const buf = fs.readFileSync(path.join(DIR, m.file));
    const sp = `images/${row.id}_flow_${m.slot}_${Date.now()}.${m.ext}`;
    const { error: upErr } = await sb.storage.from("exam-media").upload(sp, buf, { contentType: m.mime, upsert: true });
    if (upErr) { console.error("UPLOAD ERR", m.file, upErr.message); continue; }
    const url = `${sb.storage.from("exam-media").getPublicUrl(sp).data.publicUrl}?v=${Date.now()}`;
    if (m.slot === "a") opts[0] = { ...(opts[0] || {}), image_url: url };
    if (m.slot === "b") opts[1] = { ...(opts[1] || {}), image_url: url };
    if (m.slot === "c") co = { ...(co || {}), image_url: url };
  }
  c.compare_options = opts;
  if (co) c.compare_counter_option = co;
  const { error: dbErr } = await sb.from("exam_questions").update({ content: c }).eq("id", row.id);
  if (dbErr) console.error("DB ERR", row.id, dbErr.message);
  else console.log(`SAVED #${num} (${items.length} photo(s))`);
}
