import { createClient } from "@supabase/supabase-js";

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const acc = process.env.CLOUDFLARE_ACCOUNT_ID;
const tok = process.env.CLOUDFLARE_API_TOKEN;
if (!acc || !tok) { console.error("Missing CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN"); process.exit(1); }

async function genPhotoAndUpload(prompt, fileKey) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${acc}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
    method: "POST",
    headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: `Clean realistic daylight product photo, natural lighting, no text overlays: ${prompt}`.slice(0, 900), steps: 4 }),
  });
  if (!res.ok) throw new Error(`CF ${res.status}: ${(await res.text()).slice(0, 120)}`);
  const json = await res.json();
  const b64 = json?.result?.image;
  if (!b64) throw new Error("No image returned from Cloudflare");
  const buf = Buffer.from(b64, "base64");
  const path = `images/${fileKey}.jpg`;
  const { error } = await sb.storage.from("exam-media").upload(path, buf, { contentType: "image/jpeg", upsert: true });
  if (error) throw error;
  const { data } = sb.storage.from("exam-media").getPublicUrl(path);
  return `${data.publicUrl}?v=${Date.now()}`;
}

const { data: rows, error } = await sb
  .from("exam_questions")
  .select("id, title, status, content")
  .eq("task_code", "celpip_s5")
  .eq("status", "published");
if (error) { console.error(error); process.exit(1); }

const targets = (rows || []).filter((r) => !String(r.id).startsWith("crawler_"));
console.log(`Found ${targets.length} non-crawler published celpip_s5 row(s).`);

for (const r of targets) {
  const c = { ...(r.content || {}) };
  let changed = false;

  if (Array.isArray(c.compare_options)) {
    for (let i = 0; i < c.compare_options.length; i++) {
      const opt = { ...(c.compare_options[i] || {}) };
      if (!opt.image_url && opt.title) {
        const p = opt.image_prompt || `${opt.title}, ${(opt.bullets || []).slice(0, 3).join(", ")}`;
        console.log(`  Generating Option ${i + 1} for ${r.id}: ${opt.title}`);
        opt.image_url = await genPhotoAndUpload(p, `${r.id}_opt${i + 1}`);
        c.compare_options[i] = opt;
        changed = true;
      }
    }
  }

  if (c.compare_counter_option?.title && !c.compare_counter_option.image_url) {
    const co = { ...c.compare_counter_option };
    const p = co.image_prompt || `${co.title}, ${co.reason || ""}`;
    console.log(`  Generating Counter Option C for ${r.id}: ${co.title}`);
    co.image_url = await genPhotoAndUpload(p, `${r.id}_optC`);
    c.compare_counter_option = co;
    changed = true;
  }

  if (changed) {
    const { error: uErr } = await sb.from("exam_questions").update({ content: c }).eq("id", r.id);
    if (uErr) console.error("UPDATE ERR", r.id, uErr.message);
    else console.log(`  SAVED all 3 images for ${r.id} (${r.title})`);
  } else {
    console.log(`  SKIP ${r.id} (${r.title}) — already has images`);
  }
}
