import { createClient } from "@supabase/supabase-js";
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const terms = ["full frame glasses", "half-frame glasses", "round frame glasses", "pack/4/b/speaking", "pair of glasses"];

for (const table of ["exam_questions", "questions"]) {
  let all = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(table).select("*").range(from, from + 999);
    if (error) { console.log(`[${table}] error:`, error.message); break; }
    if (!data?.length) break;
    all.push(...data);
    if (data.length < 1000) break;
  }
  console.log(`\nScanned ${table}: ${all.length} row(s)`);
  const hits = all.filter((r) => {
    const s = JSON.stringify(r).toLowerCase();
    return terms.some((t) => s.includes(t));
  });
  console.log(`Matches in ${table}: ${hits.length}`);
  for (const h of hits) {
    console.log({
      id: h.id,
      task_code: h.task_code,
      status: h.status,
      question_number: h.question_number,
      source_type: h.content?.source_type,
      title: h.title,
    });
  }
}
