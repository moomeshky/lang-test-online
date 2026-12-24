import { createClient } from "@supabase/supabase-js";

const apply = process.argv.includes("--apply");
const TARGET_NUMS = [34, 35, 37, 40, 42, 43, 45, 46, 50, 53, 56];

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const acc = process.env.CLOUDFLARE_ACCOUNT_ID;
const tok = process.env.CLOUDFLARE_API_TOKEN;

function parseOrderNum(v) {
  const s = String(v ?? "").replace(/^#+/, "").trim();
  if (!/^\d{1,6}$/.test(s)) return 999999;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : 999999;
}

function resolveSourceType(q) {
  const m = q.content?.source_type;
  if (m === "official" || m === "recall" || m === "original") return m;
  if (q.is_prediction || /^(pair_|studio_|tg_)/i.test(String(q.id || ""))) return "recall";
  return "official";
}

function sortCanonical(arr) {
  return arr.sort((a, b) => {
    const ae = resolveSourceType(a) !== "official" ? 1 : 0;
    const be = resolveSourceType(b) !== "official" ? 1 : 0;
    if (ae !== be) return ae - be;
    const an = parseOrderNum(a.question_number);
    const bn = parseOrderNum(b.question_number);
    if (an !== bn) return an - bn;
    return String(a.id || "").localeCompare(String(b.id || ""));
  });
}

async function genRealPhoto(title, specs, fileKey) {
  const cleanSpecs = Array.isArray(specs) ? specs.slice(0, 3).join(", ") : String(specs || "");
  const prompt = `Clean realistic daylight photograph of ${title}${cleanSpecs ? `, ${cleanSpecs}` : ""}, natural lighting, real-world photography, shot on DSLR camera, crisp focus, no text overlays`.slice(0, 800);
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${acc}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
    method: "POST",
    headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, steps: 4 }),
  });
  if (!res.ok) throw new Error(`CF ${res.status}: ${(await res.text()).slice(0, 120)}`);
  const b64 = (await res.json())?.result?.image;
  if (!b64) throw new Error("No image returned");
  const buf = Buffer.from(b64, "base64");
  const path = `images/${fileKey}.jpg`;
  const { error } = await sb.storage.from("exam-media").upload(path, buf, { contentType: "image/jpeg", upsert: true });
  if (error) throw error;
  return `${sb.storage.from("exam-media").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
}

const { data, error } = await sb
  .from("exam_questions")
  .select("id, title, status, is_prediction, question_number, content")
  .eq("task_code", "celpip_s5")
  .eq("status", "published");
if (error) { console.error(error); process.exit(1); }

const sorted = sortCanonical(data || []);
const picked = TARGET_NUMS.map((num) => ({ num, row: sorted[num - 1] })).filter((x) => x.row);

console.table(picked.map(({ num, row }) => ({
  num,
  id: row.id,
  title: row.title,
  A: row.content?.compare_options?.[0]?.title || row.content?.compare_options?.[0]?.name || "",
  B: row.content?.compare_options?.[1]?.title || row.content?.compare_options?.[1]?.name || "",
  C: row.content?.compare_counter_option?.title || row.content?.compare_counter_option?.name || "",
})));

if (!apply) {
  console.log("DRY-RUN complete. If these 11 rows match, re-run with --apply");
  process.exit(0);
}

for (const { num, row } of picked) {
  const c = { ...(row.content || {}) };
  console.log(`\n[#${num}] ${row.title} (${row.id})`);
  if (Array.isArray(c.compare_options)) {
    for (let i = 0; i < c.compare_options.length; i++) {
      const opt = { ...(c.compare_options[i] || {}) };
      const t = opt.title || opt.name || "Item";
      console.log(`  Option ${i + 1}: ${t}`);
      opt.image_url = await genRealPhoto(t, opt.specs || opt.bullets, `${row.id}_real_opt${i + 1}`);
      c.compare_options[i] = opt;
    }
  }
  if (c.compare_counter_option) {
    const co = { ...c.compare_counter_option };
    const t = co.title || co.name || "Alternative item";
    console.log(`  Option C: ${t}`);
    co.image_url = await genRealPhoto(t, co.specs || co.bullets || co.reason, `${row.id}_real_optC`);
    c.compare_counter_option = co;
  }
  const { error: uErr } = await sb.from("exam_questions").update({ content: c }).eq("id", row.id);
  if (uErr) console.error("  UPDATE ERR:", uErr.message);
  else console.log(`  DONE #${num}`);
}
