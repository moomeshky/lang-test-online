import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const APPLY = process.argv.includes("--apply");

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false },
});

const PREFIX_RE = /^(?:(?:celpip\s+)?(?:speaking\s+)?(?:task\s*[1-8]|s[1-8])|(?:giving|give)\s+advice|advice|(?:talking\s+about\s+a\s+)?(?:personal\s+)?experience|(?:describing|describe)(?:\s+a)?\s+scene|scene|(?:making|make)(?:\s+a)?\s+predictions?|predictions?|(?:comparing\s+and\s+persuading|compare\s+and\s+persuade|persuading|persuasion)|(?:dealing\s+with\s+a\s+)?difficult\s+situation|(?:expressing|express)(?:\s+an?)?\s+opinions?|opinions?|(?:describing|describe)(?:\s+an?)?\s+unusual\s+(?:situation|scene)|unusual\s+(?:situation|scene))\s*:\s*/i;

function cleanTitle(raw) {
  if (typeof raw !== "string") return raw;
  let s = raw.trim();
  let prev;
  // Handle rare stacked prefixes like "Task 3: Scene: Park Picnic"
  do {
    prev = s;
    s = s.replace(PREFIX_RE, "").trim();
  } while (s !== prev && s.length > 0);
  return s || raw.trim();
}

async function fetchSpeakingRows() {
  const rows = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("exam_questions")
      .select("id, task_code, title, content")
      .like("task_code", "celpip_s%")
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < pageSize) break;
  }
  return rows;
}

const rows = await fetchSpeakingRows();
console.log(`Loaded ${rows.length} speaking rows.`);

const prefixCounts = new Map();
const unmatchedCounts = new Map();
const changes = [];

for (const row of rows) {
  const oldTitle = typeof row.title === "string" ? row.title : "";
  const newTitle = cleanTitle(oldTitle);

  const oldContentTitle = typeof row.content?.title === "string" ? row.content.title : null;
  const newContentTitle = oldContentTitle !== null ? cleanTitle(oldContentTitle) : null;

  if (oldTitle.includes(":")) {
    const p = oldTitle.slice(0, oldTitle.indexOf(":") + 1).trim();
    if (oldTitle !== newTitle) {
      prefixCounts.set(p, (prefixCounts.get(p) || 0) + 1);
    } else {
      unmatchedCounts.set(p, (unmatchedCounts.get(p) || 0) + 1);
    }
  }

  const titleChanged = oldTitle !== newTitle;
  const contentTitleChanged = oldContentTitle !== null && oldContentTitle !== newContentTitle;

  if (titleChanged || contentTitleChanged) {
    const patch = {};
    if (titleChanged) patch.title = newTitle;
    if (contentTitleChanged) {
      patch.content = { ...(row.content || {}), title: newContentTitle };
    }
    changes.push({ id: row.id, task_code: row.task_code, oldTitle, newTitle, patch });
  }
}

console.log("\n=== Matched prefixes to remove ===");
for (const [p, c] of [...prefixCounts.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${String(c).padStart(3)}x  ${p}`);
}

if (unmatchedCounts.size > 0) {
  console.log("\n=== Unmatched prefixes before ':' (kept untouched) ===");
  for (const [p, c] of [...unmatchedCounts.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${String(c).padStart(3)}x  ${p}`);
  }
}

console.log(`\nTotal rows to update: ${changes.length}`);
for (const item of changes.slice(0, 20)) {
  console.log(`  [${item.task_code}] "${item.oldTitle}"  ->  "${item.newTitle}"`);
}
if (changes.length > 20) console.log(`  ... and ${changes.length - 20} more.`);

if (!APPLY) {
  console.log("\nDRY RUN only. Re-run with --apply to save changes.");
  process.exit(0);
}

let updated = 0;
let failed = 0;
for (const item of changes) {
  const { error } = await supabase
    .from("exam_questions")
    .update(item.patch)
    .eq("id", item.id);
  if (error) {
    failed++;
    console.error(`FAIL ${item.id}: ${error.message}`);
  } else {
    updated++;
  }
}
console.log(`\nDone. Updated: ${updated}, Failed: ${failed}`);


