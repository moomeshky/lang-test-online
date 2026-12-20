import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const formatS6 = (s) => {
  if (typeof s !== "string" || !/Choose\s+ONE\s*:/i.test(s) || !/\bEITHER\b/.test(s) || !/\bOR\b/.test(s)) return s;
  return s
    .replace(/\s*Choose\s+ONE\s*:\s*/i, "\nChoose ONE:\n")
    .replace(/\s*\bEITHER\b\s*:?\s*/, "EITHER\n")
    .replace(/\s*\bOR\b\s*:?\s*/, "\nOR\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

// 1. Supabase celpip_s6
const env = { ...process.env };
for (const line of fs.readFileSync(path.join(process.cwd(), ".env.local"), "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/);
  if (m && !env[m[1].trim()]) env[m[1].trim()] = m[2].trim().replace(/^['"]|['"]$/g, "");
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data: rows, error } = await sb.from("exam_questions").select("id, content").eq("task_code", "celpip_s6");
if (error) throw new Error(error.message);

let dbFixed = 0;
for (const r of rows || []) {
  const c = { ...(r.content || {}) };
  let changed = false;
  for (const k of ["prompt_text", "prompt"]) {
    if (typeof c[k] === "string") {
      const nv = formatS6(c[k]);
      if (nv !== c[k]) { c[k] = nv; changed = true; }
    }
  }
  if (changed) {
    const { error: uErr } = await sb.from("exam_questions").update({ content: c }).eq("id", r.id);
    if (uErr) throw new Error(uErr.message);
    dbFixed++;
  }
}
console.log(`Supabase celpip_s6 formatted: ${dbFixed}`);

// 2. Local mock JSONs
const dir = path.join(process.cwd(), "data", "celpip-mocks");
let jsonFixed = 0;
if (fs.existsSync(dir)) {
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    const fp = path.join(dir, f);
    const m = JSON.parse(fs.readFileSync(fp, "utf8"));
    let ch = false;
    for (const t of m.speaking || []) {
      if (Number(t.task_number) === 6 && typeof t.prompt === "string") {
        const nv = formatS6(t.prompt);
        if (nv !== t.prompt) { t.prompt = nv; ch = true; }
      }
    }
    if (ch) { fs.writeFileSync(fp, JSON.stringify(m, null, 2) + "\n", "utf8"); jsonFixed++; }
  }
}
console.log(`Mock JSON files formatted: ${jsonFixed}`);
