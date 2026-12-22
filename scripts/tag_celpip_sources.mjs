import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const apply = process.argv.includes("--apply");
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/\[celpip golden[^\]]*\]/gi, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const mockDir = path.join(process.cwd(), "data", "celpip-mocks");
const files = fs.readdirSync(mockDir).filter((f) => /^set-.*\.json$/i.test(f)).sort();
console.log(`Reading ${files.length} mock files (set-*.json)...`);

const mockTitles = new Set();
const mockPrompts = new Set();

function collect(obj) {
  if (!obj || typeof obj !== "object") return;
  if (Array.isArray(obj)) { obj.forEach(collect); return; }
  if (obj.title) {
    const nt = norm(obj.title);
    if (nt.length >= 6) mockTitles.add(nt);
  }
  for (const field of [obj.prompt_text, obj.prompt, obj.passage_text, obj.passage]) {
    if (field) {
      const np = norm(String(field).slice(0, 120));
      if (np.length >= 25) mockPrompts.add(np);
    }
  }
  for (const v of Object.values(obj)) {
    if (v && typeof v === "object") collect(v);
  }
}

for (const f of files) {
  collect(JSON.parse(fs.readFileSync(path.join(mockDir, f), "utf8")));
}
console.log(`Collected ${mockTitles.size} titles, ${mockPrompts.size} text signatures.`);

(async () => {
  let all = [];
  let page = 0;
  while (true) {
    const { data, error } = await sb
      .from("exam_questions")
      .select("id, task_code, title, status, is_prediction, content")
      .eq("exam_type", "celpip")
      .range(page * 1000, page * 1000 + 999);
    if (error) { console.error(error); process.exit(1); }
    if (!data || !data.length) break;
    all.push(...data);
    if (data.length < 1000) break;
    page++;
  }

  const byTask = new Map();
  const updates = [];

  for (const r of all) {
    const k = r.task_code || "unknown";
    if (!byTask.has(k)) byTask.set(k, { pub: 0, official: 0, recall: 0 });
    const nt = norm(r.title);
    const p1 = norm(String(r.content?.prompt_text || r.content?.prompt || "").slice(0, 120));
    const p2 = norm(String(r.content?.passage_text || r.content?.passage || "").slice(0, 120));

    const isExtraId = r.is_prediction || /^(pair_|studio_|tg_)/i.test(String(r.id || ""));
    const matchedMock =
      !isExtraId &&
      ((nt.length >= 6 && mockTitles.has(nt)) ||
        (p1.length >= 25 && mockPrompts.has(p1)) ||
        (p2.length >= 25 && mockPrompts.has(p2)));

    const target = matchedMock ? "official" : "recall";

    if ((r.status || "published") === "published") {
      byTask.get(k).pub++;
      if (target === "official") byTask.get(k).official++;
      else byTask.get(k).recall++;
    }

    if (r.content?.source_type !== target) {
      updates.push({
        id: r.id,
        content: { ...(r.content || {}), source_type: target },
      });
    }
  }

  console.table(
    [...byTask.entries()]
      .sort()
      .map(([task, v]) => ({ task, published: v.pub, official_from_mocks: v.official, recall: v.recall }))
  );
  console.log(`${apply ? "APPLYING" : "DRY-RUN"}: ${updates.length} rows to update`);

  if (!apply) return;

  let ok = 0;
  for (const u of updates) {
    const { error } = await sb.from("exam_questions").update({ content: u.content }).eq("id", u.id);
    if (error) console.error("ERR", u.id, error.message);
    else ok++;
  }
  console.log(`DONE: updated ${ok}/${updates.length} rows`);
})();
