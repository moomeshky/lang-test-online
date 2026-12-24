import { createClient } from "@supabase/supabase-js";
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

// Restore ALL official CELPIP rows back to published (none were deleted!)
const { data: qOff, error } = await sb
  .from("exam_questions")
  .select("id, task_code, status")
  .like("task_code", "celpip_%")
  .eq("content->>source_type", "official")
  .neq("status", "published");
if (error) { console.error(error); process.exit(1); }

console.log(`Found ${qOff?.length || 0} official CELPIP row(s) falsely moved to quarantine.`);

if (qOff?.length) {
  const ids = qOff.map((r) => r.id);
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const { error: uErr } = await sb
      .from("exam_questions")
      .update({ status: "published", curation_tier: "Standard", audit_notes: "Restored official CELPIP question after Audit Bank false quarantine" })
      .in("id", chunk);
    if (uErr) console.error("ERR:", uErr.message);
    else console.log(`  Restored batch ${i + 1}-${i + chunk.length}`);
  }
}

// Verify live published official counts across all 20 CELPIP tasks
const { data: allPub } = await sb
  .from("exam_questions")
  .select("task_code, content")
  .like("task_code", "celpip_%")
  .eq("status", "published");

const counts = {};
for (const r of allPub || []) {
  const k = r.task_code;
  if (!counts[k]) counts[k] = { official: 0, recall: 0, original: 0 };
  const s = r.content?.source_type;
  if (s === "official" || s === "recall" || s === "original") counts[k][s]++;
}
console.table(Object.fromEntries(Object.entries(counts).sort()));
