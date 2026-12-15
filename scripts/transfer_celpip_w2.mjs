import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createClient } from "@supabase/supabase-js";
import { parseCleanW2Prompt } from "./lib/celpipW2Parser.mjs";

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

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "for", "with", "from", "into", "about",
  "this", "that", "these", "those", "here", "there", "they", "their", "them",
  "you", "your", "yours", "will", "would", "should", "could", "have", "has",
  "had", "been", "were", "was", "are", "is", "what", "which", "when", "where",
  "why", "how", "who", "survey", "opinion", "choose", "prefer", "explain",
  "reasons", "choice", "write", "words", "think", "believe", "some", "other",
  "one", "two", "very", "much", "more", "most", "want", "wants", "asked",
]);

function deriveW2Title(promptText, optA, optB, usedSet) {
  // Prefer short clean labels from Option A / Option B if formatted "Title: ..."
  const mA = optA.match(/^([A-Z][A-Za-z0-9\s'&-]{2,34}):/);
  const mB = optB.match(/^([A-Z][A-Za-z0-9\s'&-]{2,34}):/);
  let title = "";
  if (mA && mB) {
    title = `Survey: ${mA[1].trim()} vs. ${mB[1].trim()}`;
  } else {
    const words = `${promptText} ${optA} ${optB}`
      .replace(/Choose the option[\s\S]*$/i, "")
      .replace(/[^a-zA-Z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOPWORDS.has(w.toLowerCase()));
    const picked = [];
    const seen = new Set();
    for (const w of words) {
      const low = w.toLowerCase();
      if (seen.has(low)) continue;
      seen.add(low);
      picked.push(w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
      if (picked.length >= 4) break;
    }
    title = `Survey: ${picked.join(" ") || "Community Choice"}`;
  }

  let candidate = title;
  let n = 2;
  while (usedSet.has(candidate)) {
    candidate = `${title} (${n++})`;
  }
  usedSet.add(candidate);
  return candidate;
}

async function main() {
  if (!fs.existsSync(CRAWLER_DB_PATH)) {
    throw new Error(`Crawler DB not found at ${CRAWLER_DB_PATH}`);
  }

  const db = new DatabaseSync(CRAWLER_DB_PATH, { readOnly: true });
  let rows;
  try {
    rows = db
      .prepare("SELECT * FROM questions WHERE exam_type = 'celpip' AND section = 'celpip_w_task2' ORDER BY id")
      .all();
  } finally {
    db.close();
  }

  const existingTitles = fs.existsSync(GENERATED_TITLES_PATH)
    ? JSON.parse(fs.readFileSync(GENERATED_TITLES_PATH, "utf-8"))
    : {};

  const usedTitles = new Set();
  const seenPrompts = new Set();
  const records = [];
  const skipped = [];

  for (const r of rows) {
    let parsed;
    try {
      parsed = parseCleanW2Prompt(r.prompt_text, r.id);
    } catch (err) {
      console.error(`Parse error on row ${r.id}:`, err.message);
      process.exit(1);
    }
    if (!parsed) {
      skipped.push(r.id);
      continue;
    }

    const normPrompt = parsed.prompt_text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (seenPrompts.has(normPrompt)) {
      skipped.push(`${r.id}(dup)`);
      continue;
    }
    seenPrompts.add(normPrompt);

    const canonicalId =
      r.content_hash && r.content_hash.trim().length >= 16
        ? `crawler_${r.content_hash.trim().slice(0, 16)}`
        : `crawler_row_${r.id}`;

    let title = existingTitles[canonicalId];
    if (!title || /CELPIP Golden|Set\s+\d+|Test\s+[AB]/i.test(title) || usedTitles.has(title)) {
      title = deriveW2Title(parsed.prompt_text, parsed.survey_options[0], parsed.survey_options[1], usedTitles);
    } else {
      usedTitles.add(title);
    }
    existingTitles[canonicalId] = title;

    const ans = safeJsonParse(r.answer_key_json);
    const tags = safeJsonParse(r.tags_json) || [];
    const diffLower = String(r.difficulty || "").toLowerCase();
    const difficulty = diffLower === "easy" ? "Easy" : diffLower === "hard" ? "Hard" : "Medium";
    const isOfficial = Boolean(r.appeared_in_official_exam) || r.validity === "official_verified";

    records.push({
      id: canonicalId,
      exam_type: "celpip",
      skill: "writing",
      task_code: "celpip_w2",
      task_title: "Task 2: Responding to Survey Questions",
      question_number: `#CR-${r.id}`,
      title,
      difficulty,
      is_prediction: false,
      status: "published",
      curation_tier: isOfficial ? "Official Replica" : "Standard",
      quality_score: typeof r.validity_score === "number" ? r.validity_score : 92,
      audit_notes: "✅ تایید استاندارد نظرسنجی سلپیپ با استخراج دقیق گزینه‌های Option A و Option B",
      prep_seconds: null,
      duration_seconds: 1560,
      min_words: 150,
      max_words: 200,
      content: {
        prompt_text: parsed.prompt_text,
        survey_options: parsed.survey_options,
        ...(typeof ans === "string" && ans.trim().length > 50 ? { sample_answer: ans.trim() } : {}),
        ...(r.explanation ? { explanation_fa: r.explanation } : {}),
        crawler_meta: {
          crawler_row_id: r.id,
          content_hash: r.content_hash,
          raw_section: r.section,
          source_name: r.source_name,
          source_url: r.source_url,
          validity: r.validity,
          tags,
        },
      },
    });
  }

  console.log(`Processed ${rows.length} celpip_w_task2 rows -> Valid: ${records.length}, Skipped:`, skipped);

  if (process.argv.includes("--dry-run")) {
    console.log("Sample W2[0]:", records[0].title, records[0].content.survey_options);
    console.log("Sample W2[last]:", records[records.length - 1].title, records[records.length - 1].content.survey_options);
    return;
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
  for (let i = 0; i < records.length; i += 25) {
    const batch = records.slice(i, i + 25);
    const { data, error } = await supabase
      .from("exam_questions")
      .upsert(batch, { onConflict: "id" })
      .select("id");
    if (error) {
      throw new Error(`Supabase upsert error at batch ${i}: ${error.message} (${error.code})`);
    }
    upserted += Array.isArray(data) ? data.length : batch.length;
  }
  console.log(`Upserted ${upserted}/${records.length} celpip_w2 rows to Supabase.`);
}

main().catch((err) => {
  console.error("W2 TRANSFER FAILED:", err);
  process.exit(1);
});
