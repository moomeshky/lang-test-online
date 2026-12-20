import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const APPLY = process.argv.includes("--apply");
const env = { ...process.env };
for (const line of fs.readFileSync(path.join(process.cwd(), ".env.local"), "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/);
  if (m && !env[m[1].trim()]) env[m[1].trim()] = m[2].trim().replace(/^['"]|['"]$/g, "");
}

const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const TAG_RE = /^\s*\[(?:CELPIP\s*(?:Golden|Mock|Practice|Official)[^\]]*|Official\s+Replica[^\]]*|Set\s*\d+[^\]]*)\]\s*/i;
const clean = (v) => (typeof v === "string" ? v.replace(TAG_RE, "").trim() : v);

let all = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await sb.from("exam_questions").select("id, task_code, title, content").range(from, from + 999);
  if (error) throw new Error(error.message);
  if (!data || !data.length) break;
  all.push(...data);
  if (data.length < 1000) break;
}
console.log(`Scanned total rows: ${all.length}`);

const CONTENT_KEYS = ["prompt_text", "prompt", "instructions", "task_prompt", "question_text"];
const updates = [];
for (const row of all) {
  const c = row.content || {};
  const newTitle = clean(row.title);
  const newC = { ...c };
  let changed = newTitle !== row.title;
  for (const k of CONTENT_KEYS) {
    if (typeof c[k] === "string") {
      const nv = clean(c[k]);
      if (nv !== c[k]) { newC[k] = nv; changed = true; }
    }
  }
  if (changed) updates.push({ id: row.id, task_code: row.task_code, title: newTitle, content: newC });
}

console.log(`Found ${updates.length} rows with [CELPIP Golden / Mock / Set ...] tags.`);
console.log("Sample:", updates.slice(0, 6).map((u) => ({ id: u.id, task: u.task_code, prompt: String(u.content.prompt_text || u.content.prompt || "").slice(0, 60) })));

if (!APPLY) {
  console.log("DRY-RUN only. Run with --apply to clean ALL of them.");
  process.exit(0);
}

for (const u of updates) {
  const { error: uErr } = await sb.from("exam_questions").update({ title: u.title, content: u.content }).eq("id", u.id);
  if (uErr) throw new Error(uErr.message);
}
console.log(`Done! Cleaned ${updates.length} rows in Supabase.`);
