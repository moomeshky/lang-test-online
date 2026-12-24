import fs from "fs";
import { createClient } from "@supabase/supabase-js";

const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

function getRealText(c, task) {
  const candidates = task.startsWith("celpip_l")
    ? [c.transcript, c.audio_script, c.dialogue, c.script]
    : task.startsWith("celpip_r")
    ? [c.passage_text, c.passage, c.document_2, c.inline_cloze_text]
    : [c.prompt_text, c.prompt, c.question, c.compare_step1_prompt];
  const joined = candidates.filter((x) => typeof x === "string").join(" ").replace(/\s+/g, " ").trim();
  // Detect empty section placeholders like "[Section 1] [Section 2] [Section 3]"
  const cleaned = joined.replace(/\[Section\s*\d+\]/gi, "").trim();
  return cleaned;
}

function validateRow(row) {
  const task = String(row.task_code || "").toLowerCase();
  const c = row.content || {};
  const missing = [];
  const realText = getRealText(c, task);
  const title = String(row.title || "").trim();

  // Check for empty hollow stub first
  const isHollowStub =
    realText.length < 40 ||
    /^listen to the recording carefully and answer the \d+ questions\.?$/i.test(realText);

  if (isHollowStub && !(task === "celpip_s5" && Array.isArray(c.compare_options) && c.compare_options.length >= 2)) {
    return { bucket: "EMPTY_STUB", missing: ["real_content"], task, id: row.id, title };
  }

  // Common checks
  if (!title || title.length < 4) missing.push("title");
  if (!String(c.sample_answer || "").trim() || String(c.sample_answer || "").trim().length < 50) {
    if (task.startsWith("celpip_s") || task.startsWith("celpip_w")) missing.push("sample_answer");
  }

  // Task-specific structural checks
  if (["celpip_s3", "celpip_s4", "celpip_s8"].includes(task)) {
    if (!c.image_url) missing.push("image_url");
    if (!c.image_prompt) missing.push("image_prompt");
  }

  if (task === "celpip_s5") {
    const opts = Array.isArray(c.compare_options) ? c.compare_options : [];
    const co = c.compare_counter_option;
    if (opts.length < 2) missing.push("compare_options(2)");
    if (!co) missing.push("compare_counter_option");
    for (const [lbl, card] of [["optA", opts[0]], ["optB", opts[1]], ["optC", co]]) {
      if (!card) continue;
      if (!card.image_url) missing.push(`${lbl}_image`);
      const sp = Array.isArray(card.specs) ? card.specs.filter((x) => String(x || "").trim()) : [];
      if (sp.length < 3) missing.push(`${lbl}_specs(<3)`);
    }
  }

  if (task.startsWith("celpip_r")) {
    const mcqs = Array.isArray(c.mcq_items) ? c.mcq_items : [];
    if (realText.length < 120) missing.push("passage_text");
    if (mcqs.length < 6) missing.push(`mcq_items(${mcqs.length})`);
    if (["celpip_r1", "celpip_r2"].includes(task) && !c.inline_cloze_text && !c.document_2) {
      missing.push("inline_cloze_text");
    }
    if (task === "celpip_r2" && !c.image_url) missing.push("diagram_svg");
  }

  if (task.startsWith("celpip_l")) {
    const mcqs = Array.isArray(c.mcq_items) ? c.mcq_items : [];
    if (realText.length < 120) missing.push("transcript");
    if (mcqs.length < 4) missing.push(`mcq_items(${mcqs.length})`);
    if (!c.audio_url) missing.push("audio_url");
  }

  return {
    bucket: missing.length === 0 ? "READY" : "NEEDS_FIX",
    missing,
    task,
    id: row.id,
    title: title.slice(0, 42),
  };
}

// Load ALL non-published rows
const rows = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await sb
    .from("exam_questions")
    .select("id, task_code, status, title, content")
    .neq("status", "published")
    .order("task_code", { ascending: true })
    .range(from, from + 999);
  if (error) { console.error(error); process.exit(1); }
  if (!data?.length) break;
  rows.push(...data);
  if (data.length < 1000) break;
}

const results = rows.map(validateRow);
const summary = {};
const totals = { READY: 0, NEEDS_FIX: 0, EMPTY_STUB: 0 };

for (const r of results) {
  totals[r.bucket]++;
  if (!summary[r.task]) summary[r.task] = { READY: 0, NEEDS_FIX: 0, EMPTY_STUB: 0 };
  summary[r.task][r.bucket]++;
}

console.log(`Scanned ${rows.length} unpublished row(s).`);
console.log("Totals:", totals);
console.table(summary);

const ready = results.filter((r) => r.bucket === "READY");
const needsFix = results.filter((r) => r.bucket === "NEEDS_FIX");
const stubs = results.filter((r) => r.bucket === "EMPTY_STUB");

if (ready.length) {
  console.log(`\n=== READY sample (${ready.length}) ===`);
  ready.slice(0, 10).forEach((r) => console.log(`  [${r.task}] ${r.id} — "${r.title}"`));
}
if (needsFix.length) {
  console.log(`\n=== NEEDS_FIX sample (${needsFix.length}) ===`);
  needsFix.slice(0, 15).forEach((r) => console.log(`  [${r.task}] ${r.id} — missing: ${r.missing.join(", ")} | "${r.title}"`));
}

fs.writeFileSync(
  "scripts/quarantine_report.json",
  JSON.stringify({ totals, summary, ready, needsFix, emptyStubIds: stubs.map((s) => s.id) }, null, 2),
  "utf8"
);
console.log("\nSaved full report to scripts/quarantine_report.json");
