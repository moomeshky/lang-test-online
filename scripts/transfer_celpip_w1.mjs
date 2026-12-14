import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createClient } from "@supabase/supabase-js";
import { loadW1Curation, parseCleanW1Prompt } from "./lib/celpipW1Parser.mjs";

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

function safeJsonParse(raw) {
  if (!raw || typeof raw !== "string") return null;
  const t = raw.trim();
  if (!t) return null;
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
}

async function main() {
  if (!fs.existsSync(CRAWLER_DB_PATH)) {
    throw new Error(`Crawler DB not found at ${CRAWLER_DB_PATH}`);
  }

  const curation = loadW1Curation();
  const approvedIds = new Set(Object.keys(curation).map((k) => String(k)));

  const db = new DatabaseSync(CRAWLER_DB_PATH, { readOnly: true });
  let rawRows;
  try {
    rawRows = db
      .prepare("SELECT * FROM questions WHERE exam_type = 'celpip' AND section = 'celpip_w_task1' ORDER BY id")
      .all();
  } finally {
    db.close();
  }

  console.log(`Loaded ${rawRows.length} celpip_w_task1 rows from pteCrawler.`);
  console.log(`Approved curation IDs: ${approvedIds.size}`);

  const existingTitles = fs.existsSync(GENERATED_TITLES_PATH)
    ? JSON.parse(fs.readFileSync(GENERATED_TITLES_PATH, "utf-8"))
    : {};

  const parsedRecords = [];
  const excludedIds = [];
  const validationErrors = [];

  for (const row of rawRows) {
    const idKey = String(row.id);
    if (!approvedIds.has(idKey)) {
      excludedIds.push({ id: row.id, title: row.title });
      continue;
    }

    const meta = curation[idKey];
    let parsed;
    try {
      parsed = parseCleanW1Prompt(row.prompt_text, row.id);
    } catch (err) {
      validationErrors.push({ id: row.id, error: err.message });
      continue;
    }

    const canonicalId =
      row.content_hash && row.content_hash.trim().length >= 16
        ? `crawler_${row.content_hash.trim().slice(0, 16)}`
        : `crawler_row_${row.id}`;

    const ans = safeJsonParse(row.answer_key_json);
    const tags = safeJsonParse(row.tags_json) || [];
    const diffLower = String(row.difficulty || "").toLowerCase();
    const difficulty = diffLower === "easy" ? "Easy" : diffLower === "hard" ? "Hard" : "Medium";
    const isOfficial =
      Boolean(row.appeared_in_official_exam) || row.validity === "official_verified";

    const content = {
      prompt_text: parsed.prompt_text,
      email_bullets: parsed.email_bullets,
      email_tone: meta.email_tone,
      email_recipient: meta.email_recipient,
      ...(typeof ans === "string" && ans.trim().length > 50 ? { sample_answer: ans.trim() } : {}),
      ...(row.explanation ? { explanation_fa: row.explanation } : {}),
      crawler_meta: {
        crawler_row_id: row.id,
        content_hash: row.content_hash,
        raw_section: row.section,
        source_name: row.source_name,
        source_url: row.source_url,
        validity: row.validity,
        tags,
      },
    };

    parsedRecords.push({
      id: canonicalId,
      exam_type: "celpip",
      skill: "writing",
      task_code: "celpip_w1",
      task_title: "Task 1: Writing an Email",
      question_number: `#CR-${row.id}`,
      title: meta.title,
      difficulty,
      is_prediction: false,
      status: "published",
      curation_tier: isOfficial ? "Official Replica" : "Standard",
      quality_score: typeof row.validity_score === "number" ? row.validity_score : 90,
      audit_notes: "✅ تایید استاندارد ایمیل رسمی/غیررسمی و انتقال تمیز از مخزن pteCrawler",
      content,
      prep_seconds: null,
      duration_seconds: 1620,
      min_words: 150,
      max_words: 200,
    });

    existingTitles[canonicalId] = meta.title;
  }

  console.log(`Excluded non-question/corrupted rows (${excludedIds.length}):`, excludedIds.map((e) => e.id));
  if (validationErrors.length > 0) {
    console.error("Validation errors detected:", validationErrors);
    process.exit(1);
  }
  if (parsedRecords.length !== approvedIds.size) {
    throw new Error(`Expected ${approvedIds.size} parsed records, got ${parsedRecords.length}`);
  }

  // Check title & prompt uniqueness
  const titleSet = new Set();
  const promptSet = new Set();
  for (const r of parsedRecords) {
    if (titleSet.has(r.title)) {
      throw new Error(`Duplicate title detected: ${r.title}`);
    }
    titleSet.add(r.title);
    const normPrompt = r.content.prompt_text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (promptSet.has(normPrompt)) {
      throw new Error(`Duplicate prompt detected for ${r.id} (${r.title})`);
    }
    promptSet.add(normPrompt);
  }

  const toneCounts = { formal: 0, informal: 0 };
  for (const r of parsedRecords) {
    toneCounts[r.content.email_tone] = (toneCounts[r.content.email_tone] || 0) + 1;
  }
  console.log(`All ${parsedRecords.length} rows passed self-validation cleanly!`, toneCounts);

  if (process.argv.includes("--dry-run")) {
    console.log("Dry run complete; skipping file write and Supabase upsert.");
    return;
  }

  // Write merged titles JSON (sorted keys optional, keep insertion/existing order cleanly)
  fs.writeFileSync(GENERATED_TITLES_PATH, JSON.stringify(existingTitles, null, 2) + "\n", "utf-8");
  console.log(`Updated ${GENERATED_TITLES_PATH} with ${parsedRecords.length} W1 titles.`);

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

  // Upsert 54 curated crawler rows in batches of 25
  let upserted = 0;
  for (let i = 0; i < parsedRecords.length; i += 25) {
    const batch = parsedRecords.slice(i, i + 25);
    const { data, error } = await supabase
      .from("exam_questions")
      .upsert(batch, { onConflict: "id" })
      .select("id");
    if (error) {
      throw new Error(`Supabase upsert error at batch ${i}: ${error.message} (${error.code})`);
    }
    upserted += Array.isArray(data) ? data.length : batch.length;
  }
  console.log(`Upserted ${upserted}/${parsedRecords.length} curated celpip_w1 rows to Supabase.`);

  // Patch the 2 pre-existing Supabase celpip_w1 rows with email_tone & email_recipient inside content
  const EXISTING_PATCHES = {
    "celpip-writing-t1-b3ce00": {
      email_tone: "formal",
      email_recipient: "Transit Customer Service Manager",
    },
    "gen_celpip_celpip_w1_1793592380240": {
      email_tone: "formal",
      email_recipient: "Landlord",
    },
  };

  for (const [id, patch] of Object.entries(EXISTING_PATCHES)) {
    const { data: rowData, error: fetchErr } = await supabase
      .from("exam_questions")
      .select("id, content")
      .eq("id", id)
      .maybeSingle();
    if (fetchErr) {
      throw new Error(`Error fetching existing W1 row ${id}: ${fetchErr.message}`);
    }
    if (!rowData) {
      console.warn(`Pre-existing row ${id} not found in Supabase; skipping patch.`);
      continue;
    }
    const mergedContent = {
      ...(rowData.content || {}),
      ...patch,
    };
    const { error: updErr } = await supabase
      .from("exam_questions")
      .update({ content: mergedContent })
      .eq("id", id);
    if (updErr) {
      throw new Error(`Error patching existing W1 row ${id}: ${updErr.message}`);
    }
    console.log(`Patched existing row ${id} with tone=${patch.email_tone}.`);
  }
}

main().catch((err) => {
  console.error("W1 TRANSFER FAILED:", err);
  process.exit(1);
});
