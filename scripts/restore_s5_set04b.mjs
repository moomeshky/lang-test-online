import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const { data: rows, error } = await sb
  .from("exam_questions")
  .select("*")
  .eq("task_code", "celpip_s5");
if (error) { console.error(error); process.exit(1); }

const template = rows.find((r) => r.status === "published" && r.content?.source_type === "official");
if (!template) { console.error("No official S5 template row found"); process.exit(1); }

const file = path.join(process.cwd(), "data", "celpip-mocks", "set-04-b.json");
const raw = JSON.parse(fs.readFileSync(file, "utf8"));

let s5 = null;
const walk = (node) => {
  if (s5 || !node || typeof node !== "object") return;
  if (Array.isArray(node)) { node.forEach(walk); return; }
  if (node.section === "celpip_s_task5" && Array.isArray(node.compare_options)) {
    s5 = node;
    return;
  }
  Object.values(node).forEach(walk);
};
walk(raw);
if (!s5) { console.error("Could not locate S5 in set-04-b.json"); process.exit(1); }

const newRow = {
  id: "celpip_s5_set04b_glasses",
  exam_type: template.exam_type,
  skill: template.skill,
  task_code: template.task_code,
  task_title: template.task_title,
  question_number: "#CR-SET04B",
  title: "Choosing a New Pair of Glasses",
  status: "published",
  is_prediction: false,
  content: {
    ...s5,
    source_type: "official",
    title: "Choosing a New Pair of Glasses",
    prompt: s5.prompt_text,
    question: s5.prompt_text,
  },
};

const { error: iErr } = await sb.from("exam_questions").upsert(newRow, { onConflict: "id" });
if (iErr) { console.error("INSERT ERR:", iErr); process.exit(1); }

const { count } = await sb
  .from("exam_questions")
  .select("id", { count: "exact", head: true })
  .eq("task_code", "celpip_s5")
  .eq("status", "published")
  .eq("content->>source_type", "official");

console.log(`INSERTED celpip_s5_set04b_glasses successfully! S5 published official count = ${count}`);

