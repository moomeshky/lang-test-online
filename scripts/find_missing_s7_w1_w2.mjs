import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const mockDir = path.join(process.cwd(), "data", "celpip-mocks");
const setFiles = fs.readdirSync(mockDir).filter((f) => /^set-.*\.json$/i.test(f)).sort();

const TARGETS = [
  { taskCode: "celpip_s7", sectionMatch: /s_task7|task\s*7/i, label: "S7" },
  { taskCode: "celpip_w1", sectionMatch: /w_task1|writing.*task\s*1|email/i, label: "W1" },
  { taskCode: "celpip_w2", sectionMatch: /w_task2|writing.*task\s*2|survey/i, label: "W2" },
];

for (const tgt of TARGETS) {
  const { data: rows } = await sb
    .from("exam_questions")
    .select("id, question_number, title, status, content")
    .eq("task_code", tgt.taskCode);

  const officials = (rows || []).filter((r) => r.status === "published" && r.content?.source_type === "official");
  const offPrompts = officials.map((r) => norm(r.content?.prompt_text || r.content?.prompt || r.content?.question || r.title));
  const allDb = (rows || []).map((r) => ({
    ...r,
    np: norm(r.content?.prompt_text || r.content?.prompt || r.content?.question || r.title),
  }));

  console.log(`\n=== ${tgt.label} (${tgt.taskCode}) | DB official=${officials.length} / ${setFiles.length} mocks ===`);
  for (const file of setFiles) {
    const raw = JSON.parse(fs.readFileSync(path.join(mockDir, file), "utf8"));
    let hit = null;
    const walk = (node) => {
      if (hit || !node || typeof node !== "object") return;
      if (Array.isArray(node)) { node.forEach(walk); return; }
      const sec = String(node.section || node.task_code || "");
      const title = String(node.title || "");
      if (tgt.sectionMatch.test(sec) || (tgt.taskCode === "celpip_s7" && node.task_number === 7 && /speaking/i.test(sec))) {
        if (node.prompt_text || node.prompt || node.question) hit = node;
        return;
      }
      if (tgt.taskCode === "celpip_w1" && /task\s*1.*email/i.test(title) && node.prompt_text) { hit = node; return; }
      if (tgt.taskCode === "celpip_w2" && /task\s*2.*survey/i.test(title) && node.prompt_text) { hit = node; return; }
      Object.values(node).forEach(walk);
    };
    walk(raw);
    if (!hit) { console.log(`  [NO SECTION] ${file}`); continue; }
    const np = norm(hit.prompt_text || hit.prompt || hit.question);
    const keySlice = np.slice(0, 45);
    const matched = offPrompts.some((op) => keySlice && (op.includes(keySlice) || op.slice(0, 45) === keySlice));
    if (!matched) {
      const near = allDb.find((r) => keySlice && r.np.includes(keySlice.slice(0, 28)));
      console.log(`  MISSING: ${file} | "${String(hit.prompt_text || hit.prompt || "").slice(0, 85)}..."`);
      if (near) console.log(`     -> Closest in DB: ${near.id} [${near.status}/${near.content?.source_type}] ${near.question_number} "${near.title}"`);
    }
  }
}
