import { createClient } from "@supabase/supabase-js";
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
const { data } = await sb
  .from("exam_questions")
  .select("task_code, status, content")
  .like("task_code", "celpip_%")
  .eq("status", "published");
const counts = {};
for (const r of data || []) {
  const k = r.task_code;
  if (!counts[k]) counts[k] = { official: 0, recall: 0, original: 0, other: 0 };
  const s = r.content?.source_type;
  if (s === "official" || s === "recall" || s === "original") counts[k][s]++;
  else counts[k].other++;
}
console.table(Object.fromEntries(Object.entries(counts).sort()));
