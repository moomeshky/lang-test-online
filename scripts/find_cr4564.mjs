import { createClient } from "@supabase/supabase-js";
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const { data, error } = await sb
  .from("exam_questions")
  .select("id, task_code, status, question_number, is_prediction, title, content")
  .ilike("question_number", "%4564%");

if (error) { console.error(error); process.exit(1); }
console.log(`Supabase matches for 4564: ${data?.length || 0}`);
for (const r of data || []) {
  console.log({
    id: r.id,
    task_code: r.task_code,
    status: r.status,
    question_number: r.question_number,
    is_prediction: r.is_prediction,
    source_type: r.content?.source_type,
    title: r.title,
    compare_options: r.content?.compare_options?.map((o) => o?.title || o?.name),
    image_url: r.content?.image_url,
  });
}
