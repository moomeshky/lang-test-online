import { createClient } from "@supabase/supabase-js";
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
const nums = ["#CR-4973", "#CR-5150", "#CR-5169", "#CR-5149"];
const { data } = await sb
  .from("exam_questions")
  .select("id, question_number, title, content")
  .eq("task_code", "celpip_s5")
  .in("question_number", nums);

for (const r of data || []) {
  console.log(`\n==================== ${r.question_number} | ${r.title} (${r.id}) ====================`);
  console.log("A:", r.content?.compare_options?.[0]?.name, "->", r.content?.compare_options?.[0]?.specs);
  console.log("B:", r.content?.compare_options?.[1]?.name, "->", r.content?.compare_options?.[1]?.specs);
  console.log("C:", r.content?.compare_counter_option?.name, "->", r.content?.compare_counter_option?.specs);
}
