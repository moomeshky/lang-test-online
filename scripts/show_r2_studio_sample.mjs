import { createClient } from "@supabase/supabase-js";
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
const { data: r, error } = await sb
  .from("exam_questions")
  .select("id, title, content")
  .eq("id", "studio_97d817d661c9")
  .single();
if (error) { console.error(error); process.exit(1); }
console.log("TITLE:", r.title);
console.log(JSON.stringify(r.content, null, 2));
