import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const APP_ROOT = process.cwd();
const TITLES_PATH = path.join(APP_ROOT, "data", "celpip_generated_titles.json");

const REQUIRED_PREFIX = {
  celpip_s1: "Advice:",
  celpip_s2: "Experience:",
  celpip_s3: "Scene:",
  celpip_s4: "Prediction:",
  celpip_s5: "Comparing:",
  celpip_s6: "Situation:",
  celpip_s7: "Opinion:",
  celpip_s8: "Unusual Scene:",
  celpip_w1: "Email:",
  celpip_w2: "Survey:",
};

const FORBIDDEN_RE =
  /\b(?:CELPIP|Golden|Mad)\b|\bSet\s+\d+\b|\bTest\s+[AB]\b|\[[SWLR]\d\]/i;

function loadEnvLocal() {
  const envPath = path.join(APP_ROOT, ".env.local");
  const env = { ...process.env };
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
      const m = line.match(/^\s*([^#=]+?)\s*=\s*(.*)\s*$/);
      if (m) {
        const k = m[1].trim();
        const v = m[2].trim().replace(/^['"]|['"]$/g, "");
        if (!env[k]) env[k] = v;
      }
    }
  }
  return env;
}

async function runPool(items, concurrency, worker) {
  let idx = 0;
  async function next() {
    while (idx < items.length) {
      const i = idx++;
      await worker(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, next));
}

async function main() {
  if (!fs.existsSync(TITLES_PATH)) {
    throw new Error(`Missing titles file: ${TITLES_PATH}`);
  }
  const titlesMap = JSON.parse(fs.readFileSync(TITLES_PATH, "utf-8"));

  const env = loadEnvLocal();
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    env.SUPABASE_SERVICE_ROLE_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Missing Supabase env vars in .env.local");
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const rows = [];
  for (let from = 0; from < 5000; from += 1000) {
    const { data, error } = await supabase
      .from("exam_questions")
      .select("id, task_code, title")
      .eq("exam_type", "celpip")
      .order("task_code")
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }

  console.log(`Loaded ${rows.length} CELPIP rows from Supabase.`);

  const seenByTask = {};
  const errors = [];

  for (const r of rows) {
    const expectedPrefix = REQUIRED_PREFIX[r.task_code];
    if (!expectedPrefix) {
      errors.push(`Unknown task_code ${r.task_code} on ${r.id}`);
      continue;
    }
    const t = titlesMap[r.id];
    if (typeof t !== "string" || !t.trim()) {
      errors.push(`Missing title for ${r.id} (${r.task_code})`);
      continue;
    }
    if (!t.startsWith(`${expectedPrefix} `)) {
      errors.push(`Bad prefix on ${r.id} (${r.task_code}): "${t}"`);
    }
    if (t.length < 10 || t.length > 72) {
      errors.push(`Bad length (${t.length}) on ${r.id}: "${t}"`);
    }
    if (FORBIDDEN_RE.test(t)) {
      errors.push(`Forbidden token on ${r.id}: "${t}"`);
    }
    const key = t.toLowerCase().trim();
    const seen = (seenByTask[r.task_code] = seenByTask[r.task_code] || new Set());
    if (seen.has(key)) {
      errors.push(`Duplicate title in ${r.task_code}: "${t}" (${r.id})`);
    }
    seen.add(key);
  }

  if (errors.length > 0) {
    console.error("Validation errors:", errors);
    process.exit(1);
  }

  console.log(`Validated all ${rows.length} titles (0 missing, 0 duplicates, 0 forbidden tokens).`);

  let updated = 0;
  await runPool(rows, 15, async (row) => {
    const newTitle = titlesMap[row.id];
    const { error } = await supabase
      .from("exam_questions")
      .update({ title: newTitle })
      .eq("id", row.id);
    if (error) {
      throw new Error(`Supabase update error for ${row.id}: ${error.message} (${error.code})`);
    }
    updated++;
    if (updated % 100 === 0 || updated === rows.length) {
      console.log(`  Supabase title updates: ${updated}/${rows.length}`);
    }
  });

  console.log(`Successfully updated ONLY 'title' column for ${updated}/${rows.length} CELPIP rows.`);
}

main().catch((err) => {
  console.error("APPLY TITLES FAILED:", err);
  process.exit(1);
});
