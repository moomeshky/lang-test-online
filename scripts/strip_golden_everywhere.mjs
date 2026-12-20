import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const RE = /\[CELPIP\s*(?:Golden|Mock|Practice|Official)[^\]]*\]\s*/gi;

function deepClean(v) {
  if (typeof v === "string") return v.replace(RE, "").replace(/^\s+/, "");
  if (Array.isArray(v)) return v.map(deepClean);
  if (v && typeof v === "object") {
    const out = {};
    for (const [k, val] of Object.entries(v)) out[k] = deepClean(val);
    return out;
  }
  return v;
}

// 1. Clean all local mock JSON files (data/celpip-mocks/set-*.json)
const dir = path.join(process.cwd(), "data", "celpip-mocks");
let jsonFixed = 0;
if (fs.existsSync(dir)) {
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    const fp = path.join(dir, f);
    const raw = fs.readFileSync(fp, "utf8");
    const next = raw.replace(RE, "");
    if (next !== raw) { fs.writeFileSync(fp, next, "utf8"); jsonFixed++; }
  }
}
console.log(`Local mock JSON files cleaned: ${jsonFixed}`);

// 2. Deep-clean ALL Supabase exam_questions rows
const env = { ...process.env };
for (const line of fs.readFileSync(path.join(process.cwd(), ".env.local"), "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/);
  if (m && !env[m[1].trim()]) env[m[1].trim()] = m[2].trim().replace(/^['"]|['"]$/g, "");
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let all = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await sb.from("exam_questions").select("id, title, task_title, content").range(from, from + 999);
  if (error) throw new Error(error.message);
  if (!data?.length) break;
  all.push(...data);
  if (data.length < 1000) break;
}

let dbFixed = 0;
for (const r of all) {
  const orig = JSON.stringify([r.title, r.task_title, r.content]);
  if (!RE.test(orig)) continue;
  RE.lastIndex = 0;
  const newTitle = deepClean(r.title);
  const newTaskTitle = deepClean(r.task_title);
  const newContent = deepClean(r.content);
  const { error } = await sb.from("exam_questions").update({ title: newTitle, task_title: newTaskTitle, content: newContent }).eq("id", r.id);
  if (error) throw new Error(error.message);
  dbFixed++;
}
console.log(`Supabase rows cleaned: ${dbFixed}`);
