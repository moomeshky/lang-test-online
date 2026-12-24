import { createClient } from "@supabase/supabase-js";

const APPLY = process.argv.includes("--apply");
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const PREFIX =
  "Simple naive hand-drawn 2D colored cartoon illustration, thin slightly uneven black ink pen outlines, flat bright marker fills, clean uncluttered light background: ";

function to2DCartoonPrompt(raw) {
  let s = String(raw || "").trim();
  if (!s) return s;
  // Already starts with our 2D cartoon prefix
  if (/^simple naive hand-drawn 2d colored cartoon/i.test(s)) return s;

  s = s
    .replace(/\b(?:a\s+)?(?:surreal|realistic|photorealistic|hyper-realistic|editorial|candid|eye-level|cinematic|documentary)\s+photo(?:graph)?\s+of\b/gi, "")
    .replace(/\b(?:a\s+)?photo(?:graph)?\s+of\b/gi, "")
    .replace(/\b(?:surreal|photorealistic|hyper-realistic|realistic|bokeh|depth of field|blurred background|close-up|eye-level photo)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,.:;-]+/, "")
    .trim();

  return PREFIX + s;
}

const { data: rows, error } = await sb
  .from("exam_questions")
  .select("id, task_code, status, title, content")
  .in("task_code", ["celpip_s3", "celpip_s4", "celpip_s8"]);
if (error) { console.error(error); process.exit(1); }

const changes = [];
for (const r of rows || []) {
  const c = r.content || {};
  const oldP = String(c.image_prompt || "").trim();
  if (!oldP) continue;
  const newP = to2DCartoonPrompt(oldP);
  if (newP !== oldP) {
    changes.push({ id: r.id, task_code: r.task_code, title: r.title, oldP, newP, content: { ...c, image_prompt: newP } });
  }
}

console.log(`Scanned ${rows?.length || 0} S3/S4/S8 row(s). Prompts to update: ${changes.length}`);
for (const ch of changes.slice(0, 10)) {
  console.log(`\n[${ch.task_code}] ${ch.id} (${ch.title})`);
  console.log(`  OLD: ${ch.oldP.slice(0, 110)}...`);
  console.log(`  NEW: ${ch.newP.slice(0, 120)}...`);
}
if (changes.length > 10) console.log(`... and ${changes.length - 10} more.`);

if (!APPLY) {
  console.log("\nDRY RUN only. Re-run with --apply to save all.");
  process.exit(0);
}

let ok = 0;
for (const ch of changes) {
  const { error: uErr } = await sb.from("exam_questions").update({ content: ch.content }).eq("id", ch.id);
  if (uErr) console.error("ERR", ch.id, uErr.message);
  else ok++;
}
console.log(`\nDONE! Updated ${ok} / ${changes.length} S3/S4/S8 prompt(s) to 2D cartoon style.`);
