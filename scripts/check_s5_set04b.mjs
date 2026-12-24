import { createClient } from "@supabase/supabase-js";
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
const { data, error } = await sb
  .from("exam_questions")
  .select("id, title, status, question_number, content")
  .eq("task_code", "celpip_s5");
if (error) { console.error(error); process.exit(1); }

const hits = (data || []).filter((r) => {
  const blob = JSON.stringify({ title: r.title, content: r.content }).toLowerCase();
  return blob.includes("new job") && blob.includes("professional");
});
console.log(`Matches found: ${hits.length}`);
for (const h of hits) {
  console.log({
    id: h.id,
    status: h.status,
    question_number: h.question_number,
    source_type: h.content?.source_type,
    title: h.title,
    prompt_preview: String(h.content?.prompt_text || h.content?.question || h.content?.prompt || "").slice(0, 120),
  });
}
