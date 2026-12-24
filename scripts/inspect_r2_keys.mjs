import { createClient } from "@supabase/supabase-js";
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
const { data: r } = await sb
  .from("exam_questions")
  .select("id, title, content")
  .eq("task_code", "celpip_r2")
  .eq("status", "published")
  .limit(1)
  .single();
console.log("KEYS:", Object.keys(r?.content || {}));
for (const [k, v] of Object.entries(r?.content || {})) {
  const s = typeof v === "string" ? v.slice(0, 140) : JSON.stringify(v).slice(0, 140);
  console.log(`  ${k}: ${s}`);
}
