import { createClient } from "@supabase/supabase-js";
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
for (const tc of ["celpip_r1", "celpip_r3", "celpip_r4"]) {
  const { data: r } = await sb
    .from("exam_questions")
    .select("id, task_code, title, content")
    .eq("task_code", tc)
    .eq("status", "published")
    .eq("content->>source_type", "official")
    .limit(1)
    .single();
  const c = r?.content || {};
  console.log(`\n=== ${tc} (${r?.id}) ===`);
  console.log("KEYS:", Object.keys(c));
  console.log("MCQ[0]:", JSON.stringify(c.mcq_items?.[0] || null));
  if (c.mcq_items?.length > 1) console.log("MCQ[last]:", JSON.stringify(c.mcq_items[c.mcq_items.length - 1]));
}
