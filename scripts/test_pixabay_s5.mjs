import { createClient } from "@supabase/supabase-js";

const TARGET_NUMS = [34, 35, 37];
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const key = process.env.PIXABAY_API_KEY;
if (!key) { console.error("Missing PIXABAY_API_KEY in .env.local"); process.exit(1); }

const parseOrderNum = (v) => {
  const s = String(v ?? "").replace(/^#+/, "").trim();
  return /^\d{1,6}$/.test(s) && Number(s) > 0 ? Number(s) : 999999;
};
const srcType = (q) => {
  const m = q.content?.source_type;
  if (m === "official" || m === "recall" || m === "original") return m;
  return q.is_prediction || /^(pair_|studio_|tg_)/i.test(String(q.id || "")) ? "recall" : "official";
};

async function searchPixabay(query) {
  const url = `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(query)}&image_type=photo&orientation=horizontal&safesearch=true&per_page=3`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Pixabay ${res.status}`);
  const j = await res.json();
  return (j?.hits || []).slice(0, 1).map((h) => ({ tags: h.tags, url: h.webformatURL }))[0] || null;
}

const { data } = await sb.from("exam_questions").select("id,title,is_prediction,question_number,content").eq("task_code", "celpip_s5").eq("status", "published");
const sorted = (data || []).sort((a, b) => {
  const ae = srcType(a) !== "official" ? 1 : 0;
  const be = srcType(b) !== "official" ? 1 : 0;
  if (ae !== be) return ae - be;
  const an = parseOrderNum(a.question_number), bn = parseOrderNum(b.question_number);
  if (an !== bn) return an - bn;
  return String(a.id || "").localeCompare(String(b.id || ""));
});

for (const num of TARGET_NUMS) {
  const r = sorted[num - 1];
  if (!r) continue;
  console.log(`\n=== #${num} ${r.title} (${r.id}) ===`);
  const items = [
    ["A", r.content?.compare_options?.[0]?.title || r.content?.compare_options?.[0]?.name],
    ["B", r.content?.compare_options?.[1]?.title || r.content?.compare_options?.[1]?.name],
    ["C", r.content?.compare_counter_option?.title || r.content?.compare_counter_option?.name],
  ];
  for (const [lbl, t] of items) {
    if (!t) continue;
    const hit = await searchPixabay(t);
    console.log(`  [${lbl}] ${t}`);
    console.log(`      -> ${hit ? `${hit.tags}\n         ${hit.url}` : "NO MATCH"}`);
  }
}
