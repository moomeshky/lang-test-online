import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// 1) Collect all published/non-published celpip_s5 rows from Supabase
const { data: rows, error } = await sb
  .from("exam_questions")
  .select("id, title, status, question_number, is_prediction, content")
  .eq("task_code", "celpip_s5")
  .order("id", { ascending: true });

if (error) { console.error(error); process.exit(1); }

const officials = rows.filter((r) => r.content?.source_type === "official");
const nonPublished = rows.filter((r) => r.status !== "published");
const dupNums = new Map();
for (const r of officials) {
  const k = String(r.question_number ?? "");
  dupNums.set(k, (dupNums.get(k) || 0) + 1);
}

console.log(`Supabase celpip_s5 total=${rows.length}, official=${officials.length}, non-published=${nonPublished.length}`);
console.log("Official question_numbers present:",
  officials.map((r) => r.question_number).sort((a, b) => Number(a) - Number(b)).join(", ")
);
if (nonPublished.length) {
  console.log("\nNon-published S5 rows:");
  for (const r of nonPublished) console.log(`  [${r.status}] ${r.id} #${r.question_number} "${r.title}"`);
}

// 2) Scan data/ for set-*.json files and find any S5 prompt not in official set
function findSetFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) findSetFiles(full, out);
    else if (/^set-.*\.json$/i.test(ent.name)) out.push(full);
  }
  return out;
}

const setFiles = findSetFiles(path.join(process.cwd(), "data"));
console.log(`\nFound ${setFiles.length} set-*.json file(s).`);

const officialTitles = new Set(officials.map((r) => norm(r.title)));
const officialPrompts = new Set(officials.map((r) => norm(r.content?.prompt_text || r.content?.question || r.content?.prompt)));

const allRowIndex = rows.map((r) => ({
  ...r,
  nt: norm(r.title),
  np: norm(r.content?.prompt_text || r.content?.question || r.content?.prompt),
}));

for (const file of setFiles.sort()) {
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  const text = JSON.stringify(raw);
  // Recursively look for Speaking Task 5 objects
  const hits = [];
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    const tc = String(node.task_code || node.taskCode || node.id || "").toLowerCase();
    const t = String(node.title || node.task_title || "");
    if (tc.includes("s5") || /comparing\s+and\s+persuading|task\s*5/i.test(t) || Array.isArray(node.compare_options)) {
      if (node.title || node.prompt || node.prompt_text) hits.push(node);
    }
    Object.values(node).forEach(walk);
  };
  walk(raw);
  if (!hits.length && !/s5|comparing/i.test(text)) continue;

  for (const h of hits.slice(0, 1)) {
    const nt = norm(h.title);
    const np = norm(h.prompt_text || h.prompt || h.question);
    const matched = (nt && officialTitles.has(nt)) || (np && officialPrompts.has(np));
    if (!matched) {
      console.log(`\nMISSING from official: ${path.basename(file)} | title="${h.title}" | prompt="${String(h.prompt_text || h.prompt || "").slice(0, 80)}"`);
      const near = allRowIndex.find((r) => (nt && r.nt && (r.nt.includes(nt.slice(0, 15)) || nt.includes(r.nt.slice(0, 15)))) || (np && r.np && r.np.slice(0, 30) === np.slice(0, 30)));
      if (near) {
        console.log(`   -> Closest in DB: id=${near.id} status=${near.status} source_type=${near.content?.source_type} #${near.question_number} title="${near.title}"`);
      }
    }
  }
}
