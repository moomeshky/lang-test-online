import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const ITEMS = [
  { id: "celpip_s7_set14a_mature_students", taskCode: "celpip_s7", file: "set-14-a.json", sectionRe: /s_task7|task\s*7/i, title: "Mature Students Returning to University", qnum: "#CR-SET14A" },
  { id: "celpip_w1_set01b_shopping_mall", taskCode: "celpip_w1", file: "set-01-b.json", sectionRe: /w_task1|writing.*task\s*1|email/i, title: "Local Shopping Mall Concerns", qnum: "#CR-SET01B" },
  { id: "celpip_w1_set13b_apartment", taskCode: "celpip_w1", file: "set-13-b.json", sectionRe: /w_task1|writing.*task\s*1|email/i, title: "Friend's Apartment Building Issue", qnum: "#CR-SET13B" },
  { id: "celpip_w2_set02a_news_survey", taskCode: "celpip_w2", file: "set-02-a.json", sectionRe: /w_task2|writing.*task\s*2|survey/i, title: "Online vs. Print News Survey", qnum: "#CR-SET02A" },
];

const mockDir = path.join(process.cwd(), "data", "celpip-mocks");

for (const item of ITEMS) {
  const { data: tpl } = await sb
    .from("exam_questions")
    .select("*")
    .eq("task_code", item.taskCode)
    .eq("status", "published")
    .eq("content->>source_type", "official")
    .limit(1)
    .single();
  if (!tpl) { console.error("No template for", item.taskCode); continue; }

  const raw = JSON.parse(fs.readFileSync(path.join(mockDir, item.file), "utf8"));
  let hit = null;
  const walk = (node) => {
    if (hit || !node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    const sec = String(node.section || node.task_code || "");
    const title = String(node.title || "");
    if (item.sectionRe.test(sec) || (item.taskCode === "celpip_w1" && /task\s*1.*email/i.test(title)) || (item.taskCode === "celpip_w2" && /task\s*2.*survey/i.test(title))) {
      if (node.prompt_text || node.prompt || node.question) { hit = node; return; }
    }
    Object.values(node).forEach(walk);
  };
  walk(raw);
  if (!hit) { console.error("Section not found in", item.file); continue; }

  const promptText = hit.prompt_text || hit.prompt || hit.question || "";
  const newRow = {
    id: item.id,
    exam_type: tpl.exam_type,
    skill: tpl.skill,
    task_code: tpl.task_code,
    task_title: tpl.task_title,
    question_number: item.qnum,
    title: item.title,
    status: "published",
    is_prediction: false,
    prep_seconds: hit.prep_seconds ?? tpl.prep_seconds,
    duration_seconds: hit.duration_seconds ?? tpl.duration_seconds,
    content: {
      ...hit,
      source_type: "official",
      title: item.title,
      prompt: promptText,
      question: promptText,
    },
  };

  const { error } = await sb.from("exam_questions").upsert(newRow, { onConflict: "id" });
  if (error) console.error("ERR", item.id, error.message);
  else console.log(`INSERTED ${item.id} (${item.taskCode} <- ${item.file})`);
}

for (const tc of ["celpip_s7", "celpip_w1", "celpip_w2"]) {
  const { count } = await sb
    .from("exam_questions")
    .select("id", { count: "exact", head: true })
    .eq("task_code", tc)
    .eq("status", "published")
    .eq("content->>source_type", "official");
  console.log(`${tc} published official count = ${count}`);
}
