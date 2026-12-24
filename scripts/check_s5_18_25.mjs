import { createClient } from "@supabase/supabase-js";
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
const parseOrderNum = (v) => {
  const s = String(v ?? "").replace(/^#+/, "").trim();
  return /^\d{1,6}$/.test(s) && Number(s) > 0 ? Number(s) : 999999;
};
const srcType = (q) => {
  const m = q.content?.source_type;
  if (m === "official" || m === "recall" || m === "original") return m;
  return q.is_prediction || /^(pair_|studio_|tg_)/i.test(String(q.id || "")) ? "recall" : "official";
};
const { data } = await sb
  .from("exam_questions")
  .select("id, question_number, title, is_prediction, content")
  .eq("task_code", "celpip_s5")
  .eq("status", "published");
const sorted = (data || []).sort((a, b) => {
  const ae = srcType(a) !== "official" ? 1 : 0;
  const be = srcType(b) !== "official" ? 1 : 0;
  if (ae !== be) return ae - be;
  const an = parseOrderNum(a.question_number), bn = parseOrderNum(b.question_number);
  if (an !== bn) return an - bn;
  return String(a.id || "").localeCompare(String(b.id || ""));
});
for (const idx of [18, 25, 29]) {
  const r = sorted[idx - 1];
  console.log(`\n=== S5 #${idx} | ${r?.question_number} | ${r?.title} (${r?.id}) ===`);
  console.log("A:", r?.content?.compare_options?.[0]?.name, "->", r?.content?.compare_options?.[0]?.specs);
  console.log("B:", r?.content?.compare_options?.[1]?.name, "->", r?.content?.compare_options?.[1]?.specs);
  console.log("C:", r?.content?.compare_counter_option?.name, "->", r?.content?.compare_counter_option?.specs);
}

