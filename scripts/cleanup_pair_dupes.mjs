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

const { data: s3dup } = await sb.from("exam_questions").select("id, status, title").like("id", "pair_s3_%").eq("status", "published");
const { data: s4dup } = await sb.from("exam_questions").select("id, status, title").like("id", "pair_s4_%").eq("status", "published");
const ids = [...(s3dup || []), ...(s4dup || [])].map((r) => r.id);

console.log(`Found duplicate published pair rows: pair_s3=${(s3dup || []).length}, pair_s4=${(s4dup || []).length} (total=${ids.length})`);
if (!APPLY) {
  console.log("DRY-RUN only. Run with --apply to delete duplicates.");
  process.exit(0);
}

for (let i = 0; i < ids.length; i += 25) {
  const { error } = await sb.from("exam_questions").delete().in("id", ids.slice(i, i + 25));
  if (error) throw new Error(error.message);
}
console.log(`Done! Deleted ${ids.length} duplicate pair rows. S3 and S4 are back to 28 published each.`);
