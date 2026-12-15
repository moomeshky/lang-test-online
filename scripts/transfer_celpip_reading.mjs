import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createClient } from "@supabase/supabase-js";
import { buildReadingSetsFromCrawler } from "./lib/celpipReadingParser.mjs";

const APP_ROOT = process.cwd();
const CRAWLER_DIR = process.env.PTE_CRAWLER_DIR || "D:\\AntiGravProj\\pteCrawler";
const CRAWLER_DB_PATH = path.join(CRAWLER_DIR, "data", "pte_core.db");
const GENERATED_TITLES_PATH = path.join(APP_ROOT, "data", "celpip_generated_titles.json");

function loadEnvLocal() {
  const envPath = path.join(APP_ROOT, ".env.local");
  const env = { ...process.env };
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
      const m = line.match(/^([^#=]+)=(.*)$/);
      if (m) {
        const k = m[1].trim();
        const v = m[2].trim().replace(/^['"]|['"]$/g, "");
        if (!env[k]) env[k] = v;
      }
    }
  }
  return env;
}

async function main() {
  if (!fs.existsSync(CRAWLER_DB_PATH)) {
    throw new Error(`Crawler DB not found at ${CRAWLER_DB_PATH}`);
  }

  const db = new DatabaseSync(CRAWLER_DB_PATH, { readOnly: true });
  let records;
  try {
    records = buildReadingSetsFromCrawler(db);
  } finally {
    db.close();
  }

  const byTask = {};
  const clozeCountByTask = {};
  const errors = [];

  for (const r of records) {
    byTask[r.task_code] = (byTask[r.task_code] || 0) + 1;
    const c = r.content || {};
    if (c.inline_cloze_text) {
      clozeCountByTask[r.task_code] = (clozeCountByTask[r.task_code] || 0) + 1;
    }
    if (/CELPIP Golden|Set\s+\d+|Test\s+[AB]/i.test(r.title)) {
      errors.push(`${r.id}: forbidden source marker in title`);
    }
    if (r.task_code === "celpip_r2" && !c.image_url) {
      errors.push(`${r.id}: Part 2 missing diagram image_url`);
    }
    const payloadStr = JSON.stringify(c);
    if (/Show Answer|The correct option is:|<[^>]+>/i.test(payloadStr)) {
      errors.push(`${r.id}: dirty marker/HTML leaked`);
    }
    if (!Array.isArray(c.mcq_items) || c.mcq_items.length < 3) {
      errors.push(`${r.id}: < 3 mcq_items`);
    }
  }

  console.log("Built CELPIP Reading sets:", records.length, byTask);
  console.log("With inline_cloze_text:", clozeCountByTask);
  if (errors.length > 0) {
    console.error("Validation errors:", errors.slice(0, 20));
    process.exit(1);
  }

  if (process.argv.includes("--dry-run")) {
    const r1 = records.find((x) => x.task_code === "celpip_r1");
    const r2 = records.find((x) => x.task_code === "celpip_r2");
    console.log("Sample R1 cloze:", r1?.content?.inline_cloze_text);
    console.log("Sample R2 cloze:", r2?.content?.inline_cloze_text?.slice(0, 450));
    return;
  }

  const existingTitles = fs.existsSync(GENERATED_TITLES_PATH)
    ? JSON.parse(fs.readFileSync(GENERATED_TITLES_PATH, "utf-8"))
    : {};
  for (const r of records) {
    existingTitles[r.id] = r.title;
  }
  fs.writeFileSync(GENERATED_TITLES_PATH, JSON.stringify(existingTitles, null, 2) + "\n", "utf-8");

  const env = loadEnvLocal();
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    env.SUPABASE_SERVICE_ROLE_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or Supabase Key in .env.local");
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let upserted = 0;
  for (let i = 0; i < records.length; i += 35) {
    const batch = records.slice(i, i + 35);
    const { data, error } = await supabase
      .from("exam_questions")
      .upsert(batch, { onConflict: "id" })
      .select("id");
    if (error) {
      throw new Error(`Supabase upsert error at batch ${i}: ${error.message} (${error.code})`);
    }
    upserted += Array.isArray(data) ? data.length : batch.length;
  }
  console.log(`Upserted ${upserted}/${records.length} CELPIP Reading sets to Supabase!`);
}

main().catch((err) => {
  console.error("READING TRANSFER FAILED:", err);
  process.exit(1);
});
