import fs from "fs";
import { createClient } from "@supabase/supabase-js";

const TARGET_NUMS = [34, 35, 37, 40, 42, 43, 45, 46, 50, 53, 56];
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const parseOrderNum = (v) => {
  const s = String(v ?? "").replace(/^#+/, "").trim();
  return /^\d{1,6}$/.test(s) && Number(s) > 0 ? Number(s) : 999999;
};
const srcType = (q) => {
  const m = q.content?.source_type;
  if (m === "official" || m === "recall" || m === "original") return m;
  return q.is_prediction || /^(pair_|studio_|tg_)/i.test(String(q.id || "")) ? "recall" : "official";
};

const { data, error } = await sb
  .from("exam_questions")
  .select("id, title, is_prediction, question_number, content")
  .eq("task_code", "celpip_s5")
  .eq("status", "published");
if (error) { console.error(error); process.exit(1); }

const sorted = (data || []).sort((a, b) => {
  const ae = srcType(a) !== "official" ? 1 : 0;
  const be = srcType(b) !== "official" ? 1 : 0;
  if (ae !== be) return ae - be;
  const an = parseOrderNum(a.question_number), bn = parseOrderNum(b.question_number);
  if (an !== bn) return an - bn;
  return String(a.id || "").localeCompare(String(b.id || ""));
});

const lines = [];
for (const num of TARGET_NUMS) {
  const r = sorted[num - 1];
  if (!r) continue;
  lines.push(`=== #${num} | ${r.title} (${r.id}) ===`);
  const items = [
    ["Option A", r.content?.compare_options?.[0]],
    ["Option B", r.content?.compare_options?.[1]],
    ["Option C", r.content?.compare_counter_option],
  ];
  for (const [lbl, obj] of items) {
    const title = obj?.title || obj?.name || "Item";
    const specs = Array.isArray(obj?.specs || obj?.bullets)
      ? (obj.specs || obj.bullets).slice(0, 3).join(", ")
      : String(obj?.reason || "");
    const prompt = `Clean realistic daylight photograph of ${title}${specs ? ` (${specs})` : ""}, natural lighting, real-world photography, crisp focus, plain uncluttered background, no text overlays.`;
    lines.push(`${lbl} (${title}):`);
    lines.push(prompt);
    lines.push("");
  }
}

const out = lines.join("\n");
fs.writeFileSync("s5_prompts.txt", out, "utf8");
console.log(out);
console.log("\nSAVED -> s5_prompts.txt");
