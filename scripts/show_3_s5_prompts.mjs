import { createClient } from "@supabase/supabase-js";
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
const { data: rows } = await sb
  .from("exam_questions")
  .select("question_number, title, content")
  .eq("task_code", "celpip_s5")
  .in("question_number", ["#CR-3850", "#CR-3876", "#CR-4495"]);

for (const r of rows || []) {
  console.log(`\n=== ${r.question_number} | ${r.title} ===`);
  console.log("A:", r.content?.compare_options?.[0]?.name, "->", r.content?.compare_options?.[0]?.specs);
  console.log("B:", r.content?.compare_options?.[1]?.name, "->", r.content?.compare_options?.[1]?.specs);
  console.log("C:", r.content?.compare_counter_option?.name, "->", r.content?.compare_counter_option?.specs);
}
