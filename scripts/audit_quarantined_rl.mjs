import { createClient } from "@supabase/supabase-js";
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
const { data } = await sb
  .from("exam_questions")
  .select("id, task_code, status, title, content")
  .or("task_code.like.celpip_l%,task_code.like.celpip_r%");

const qRows = (data || []).filter((r) => r.status !== "published");
console.log(`Non-published Reading/Listening rows: ${qRows.length}`);
const byTask = {};
for (const r of qRows) {
  const c = r.content || {};
  const tx = [c.transcript, c.audio_script, c.passage_text, c.passage].filter((x) => typeof x === "string").join(" ").trim();
  const hasRealText = tx.length > 120 && !/^\[Section 1\]\s*\[Section 2\]/i.test(tx);
  const k = r.task_code;
  if (!byTask[k]) byTask[k] = { total: 0, hasRealText: 0, emptyStub: 0 };
  byTask[k].total++;
  if (hasRealText) byTask[k].hasRealText++;
  else byTask[k].emptyStub++;
}
console.table(byTask);
