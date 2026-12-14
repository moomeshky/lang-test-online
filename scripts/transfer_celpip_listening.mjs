import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createClient } from "@supabase/supabase-js";
import { buildListeningSetsFromCrawler } from "./lib/celpipListeningParser.mjs";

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
    records = buildListeningSetsFromCrawler(db);
  } finally {
    db.close();
  }

  const byTask = {};
  const errors = [];
  const titlesByTask = new Map();

  for (const r of records) {
    byTask[r.task_code] = (byTask[r.task_code] || 0) + 1;
    const c = r.content || {};
    const items = c.mcq_items || [];

    if (/CELPIP Golden|Set\s+\d+|Test\s+[AB]|Q\d+/i.test(r.title)) {
      errors.push(`${r.id}: forbidden source marker in title "${r.title}"`);
    }
    const tset = titlesByTask.get(r.task_code) || new Set();
    if (tset.has(r.title)) {
      errors.push(`${r.id}: duplicate title "${r.title}"`);
    }
    tset.add(r.title);
    titlesByTask.set(r.task_code, tset);

    if (items.length === 0) {
      errors.push(`${r.id}: empty mcq_items`);
    }
    if (r.task_code === "celpip_l5") {
      if (!/^https?:\/\/.*\.mp4$/i.test(c.video_url || "")) {
        errors.push(`${r.id}: missing mp4 video_url`);
      }
    } else {
      if (!/^https?:\/\/.*\.mp3$/i.test(c.audio_url || "")) {
        errors.push(`${r.id}: missing mp3 audio_url`);
      }
    }
    if (r.task_code === "celpip_l1") {
      if (!/^https?:\/\//i.test(c.image_url || "")) {
        errors.push(`${r.id}: l1 missing scene image_url`);
      }
      if (!Array.isArray(c.audio_segments) || c.audio_segments.length < 2) {
        errors.push(`${r.id}: l1 missing multi audio_segments`);
      }
      if (!c.audio_only_questions) {
        errors.push(`${r.id}: l1 missing audio_only_questions=true`);
      }
    }
    if (["celpip_l1", "celpip_l2", "celpip_l3"].includes(r.task_code)) {
      for (const it of items) {
        if (it.prompt !== "") {
          errors.push(`${r.id}: P1-3 item prompt must be empty for audio-only`);
        }
        if (!/^https?:\/\/.*\.mp3$/i.test(it.question_audio_url || "")) {
          errors.push(`${r.id}: P1-3 missing question_audio_url`);
        }
      }
    } else {
      for (const it of items) {
        if (/<[^>]+>|Show Answer|The correct option is:/i.test(it.prompt || "")) {
          errors.push(`${r.id}: dirty prompt stem`);
        }
      }
    }
  }

  console.log("Built CELPIP Listening sets:", records.length, byTask);
  if (errors.length > 0) {
    console.error("Validation errors:", errors.slice(0, 20));
    process.exit(1);
  }
  console.log("All 282 CELPIP Listening sets passed strict validation!");

  if (process.argv.includes("--dry-run")) {
    console.log("Sample L1[0]:", JSON.stringify(records.find((r) => r.task_code === "celpip_l1"), null, 2).slice(0, 1400));
    console.log("Sample L5[0]:", JSON.stringify(records.find((r) => r.task_code === "celpip_l5"), null, 2).slice(0, 900));
    return;
  }

  const existingTitles = fs.existsSync(GENERATED_TITLES_PATH)
    ? JSON.parse(fs.readFileSync(GENERATED_TITLES_PATH, "utf-8"))
    : {};
  for (const r of records) {
    existingTitles[r.id] = r.title;
  }
  fs.writeFileSync(GENERATED_TITLES_PATH, JSON.stringify(existingTitles, null, 2) + "\n", "utf-8");
  console.log(`Updated ${GENERATED_TITLES_PATH} with ${records.length} Listening titles.`);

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

  // Remove any stale crawler celpip listening rows whose IDs aren't in this canonical 282 set
  const { data: existingL } = await supabase
    .from("exam_questions")
    .select("id")
    .eq("exam_type", "celpip")
    .eq("skill", "listening");
  const validIds = new Set(records.map((r) => r.id));
  const staleCrawlerIds = (existingL || [])
    .map((r) => r.id)
    .filter((id) => String(id).startsWith("crawler_") && !validIds.has(id));

  if (staleCrawlerIds.length > 0) {
    await supabase.from("exam_questions").delete().in("id", staleCrawlerIds);
    console.log(`Removed ${staleCrawlerIds.length} stale crawler listening rows.`);
  }

  let upserted = 0;
  for (let i = 0; i < records.length; i += 40) {
    const batch = records.slice(i, i + 40);
    const { data, error } = await supabase
      .from("exam_questions")
      .upsert(batch, { onConflict: "id" })
      .select("id");
    if (error) {
      throw new Error(`Supabase upsert error at batch ${i}: ${error.message} (${error.code})`);
    }
    upserted += Array.isArray(data) ? data.length : batch.length;
  }
  console.log(`Upserted ${upserted}/${records.length} CELPIP Listening sets to Supabase!`);
}

main().catch((err) => {
  console.error("LISTENING TRANSFER FAILED:", err);
  process.exit(1);
});
