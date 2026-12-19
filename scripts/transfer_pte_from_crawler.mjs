import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createClient } from "@supabase/supabase-js";

/**
 * Idempotent PTE Core crawler -> Supabase transfer script.
 *
 * Usage:
 *   node scripts/transfer_pte_from_crawler.mjs --dry-run
 *   node scripts/transfer_pte_from_crawler.mjs --limit=20 --apply
 *   node scripts/transfer_pte_from_crawler.mjs --apply
 *
 * Env overrides:
 *   PTE_CRAWLER_DIR   (default: D:\AntiGravProj\pteCrawler)
 *   EXAM_MEDIA_BUCKET (default: exam-media)
 */

const APP_ROOT = process.cwd();
const CRAWLER_DIR = process.env.PTE_CRAWLER_DIR || "D:\\AntiGravProj\\pteCrawler";
const CRAWLER_DB_PATH = path.join(CRAWLER_DIR, "data", "pte_core.db");
const CRAWLER_MEDIA_DIR = path.join(CRAWLER_DIR, "data", "media");
const MEDIA_BUCKET = process.env.EXAM_MEDIA_BUCKET || "exam-media";

const BATCH_SIZE = 50;
const MIN_PROMPT_LENGTH = 8;

const PTE_SECTION_META = {
  read_aloud: {
    skill: "speaking",
    task_code: "ra",
    task_title: "Read Aloud",
    prep: 35,
    dur: 40,
    min: null,
    max: null,
    requiresAudio: false,
    requiresImage: false,
  },
  repeat_sentence: {
    skill: "speaking",
    task_code: "rs",
    task_title: "Repeat Sentence",
    prep: 0,
    dur: 15,
    min: null,
    max: null,
    requiresAudio: true,
    requiresImage: false,
  },
  describe_image: {
    skill: "speaking",
    task_code: "di",
    task_title: "Describe Image",
    prep: 25,
    dur: 40,
    min: null,
    max: null,
    requiresAudio: false,
    requiresImage: true,
  },
  respond_to_situation: {
    skill: "speaking",
    task_code: "rts",
    task_title: "Respond to a Situation",
    prep: 20,
    dur: 40,
    min: null,
    max: null,
    requiresAudio: false,
    requiresImage: false,
  },
  answer_short_question: {
    skill: "speaking",
    task_code: "asq",
    task_title: "Answer Short Question",
    prep: 0,
    dur: 10,
    min: null,
    max: null,
    requiresAudio: true,
    requiresImage: false,
  },
  summarize_written_text: {
    skill: "writing",
    task_code: "swt",
    task_title: "Summarize Written Text",
    prep: null,
    dur: 600,
    min: 25,
    max: 50,
    requiresAudio: false,
    requiresImage: false,
  },
  write_email: {
    skill: "writing",
    task_code: "we",
    task_title: "Write Email",
    prep: null,
    dur: 540,
    min: 50,
    max: 120,
    requiresAudio: false,
    requiresImage: false,
  },
  rw_fill_in_blanks: {
    skill: "reading",
    task_code: "fib_rw",
    task_title: "Reading & Writing: Fill in the Blanks",
    prep: null,
    dur: 180,
    min: null,
    max: null,
    requiresAudio: false,
    requiresImage: false,
  },
  r_fill_in_blanks: {
    skill: "reading",
    task_code: "fib_r",
    task_title: "Reading: Fill in the Blanks",
    prep: null,
    dur: 120,
    min: null,
    max: null,
    requiresAudio: false,
    requiresImage: false,
  },
  reorder_paragraphs: {
    skill: "reading",
    task_code: "ro",
    task_title: "Re-order Paragraphs",
    prep: null,
    dur: 150,
    min: null,
    max: null,
    requiresAudio: false,
    requiresImage: false,
  },
  r_mc_multiple: {
    skill: "reading",
    task_code: "mcm_r",
    task_title: "Multiple Choice, Multiple Answers (Reading)",
    prep: null,
    dur: 120,
    min: null,
    max: null,
    requiresAudio: false,
    requiresImage: false,
  },
  r_mc_single: {
    skill: "reading",
    task_code: "mcs_r",
    task_title: "Multiple Choice, Single Answer (Reading)",
    prep: null,
    dur: 90,
    min: null,
    max: null,
    requiresAudio: false,
    requiresImage: false,
  },
  summarize_spoken_text: {
    skill: "listening",
    task_code: "sst",
    task_title: "Summarize Spoken Text",
    prep: null,
    dur: 480,
    min: 20,
    max: 30,
    requiresAudio: true,
    requiresImage: false,
  },
  l_mc_multiple: {
    skill: "listening",
    task_code: "mcm_l",
    task_title: "Multiple Choice, Multiple Answers (Listening)",
    prep: null,
    dur: 90,
    min: null,
    max: null,
    requiresAudio: true,
    requiresImage: false,
  },
  l_fill_in_blanks: {
    skill: "listening",
    task_code: "fib_l",
    task_title: "Fill in the Blanks (Listening)",
    prep: null,
    dur: 90,
    min: null,
    max: null,
    requiresAudio: true,
    requiresImage: false,
  },
  l_mc_single: {
    skill: "listening",
    task_code: "mcs_l",
    task_title: "Multiple Choice, Single Answer (Listening)",
    prep: null,
    dur: 60,
    min: null,
    max: null,
    requiresAudio: true,
    requiresImage: false,
  },
  select_missing_word: {
    skill: "listening",
    task_code: "smw",
    task_title: "Select Missing Word",
    prep: null,
    dur: 60,
    min: null,
    max: null,
    requiresAudio: true,
    requiresImage: false,
  },
  highlight_incorrect_words: {
    skill: "listening",
    task_code: "hiw",
    task_title: "Highlight Incorrect Words",
    prep: null,
    dur: 90,
    min: null,
    max: null,
    requiresAudio: true,
    requiresImage: false,
  },
  write_from_dictation: {
    skill: "listening",
    task_code: "wfd",
    task_title: "Write from Dictation",
    prep: null,
    dur: 45,
    min: null,
    max: null,
    requiresAudio: true,
    requiresImage: false,
  },
};

function parseArgs(argv) {
  let apply = false;
  let dryRun = false;
  let limit = null;

  for (const arg of argv) {
    if (arg === "--apply") {
      apply = true;
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg.startsWith("--limit=")) {
      const n = Number(arg.slice("--limit=".length));
      if (Number.isInteger(n) && n > 0) limit = n;
    }
  }

  // Default to dry-run whenever --apply is not explicitly passed
  if (!apply) dryRun = true;
  return { apply, dryRun, limit };
}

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
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function normalizePromptKey(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function makeDedupeKey(skill, taskCode, promptText) {
  return `${String(skill || "").toLowerCase().trim()}::${String(taskCode || "")
    .toLowerCase()
    .trim()}::${normalizePromptKey(promptText)}`;
}

function makeCanonicalId(row, meta) {
  const hashSource = row.content_hash || `${row.id}:${row.section}:${row.prompt_text || ""}`;
  const shortHash = crypto.createHash("sha1").update(String(hashSource)).digest("hex").slice(0, 12);
  return `pte-core-${meta.task_code}-${row.id}-${shortHash}`;
}

function normalizeDifficulty(raw) {
  const d = String(raw || "").toLowerCase().trim();
  if (d === "easy") return "Easy";
  if (d === "hard") return "Hard";
  return "Medium";
}

function guessContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const map = {
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".ogg": "audio/ogg",
    ".webm": "audio/webm",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
  };
  return map[ext] || "application/octet-stream";
}

function resolveLocalMediaPath(rawPath) {
  if (!rawPath || typeof rawPath !== "string") return null;
  const trimmed = rawPath.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return null;

  if (path.isAbsolute(trimmed) && fs.existsSync(trimmed)) return trimmed;

  const candidates = [
    path.join(CRAWLER_MEDIA_DIR, trimmed),
    path.join(CRAWLER_DIR, "data", trimmed),
    path.join(CRAWLER_DIR, trimmed),
  ];
  for (const cand of candidates) {
    if (fs.existsSync(cand)) return cand;
  }
  return "__MISSING__:" + trimmed;
}

function buildStorageObjectPath(section, rowId, kind, localFilePath) {
  const ext = path.extname(localFilePath).toLowerCase() || (kind === "audio" ? ".mp3" : ".png");
  const base = path
    .basename(localFilePath, ext)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .slice(0, 48);
  return `pte-core/${section}/${kind}/${rowId}-${base || "media"}${ext}`;
}

async function uploadMediaIfNeeded(supabase, localPath, objectPath, cache, dryRun) {
  if (!localPath) return null;
  if (cache.has(objectPath)) return cache.get(objectPath);

  if (dryRun) {
    const simulatedUrl = `[dry-run-upload] ${MEDIA_BUCKET}/${objectPath}`;
    cache.set(objectPath, simulatedUrl);
    return simulatedUrl;
  }

  const bytes = fs.readFileSync(localPath);
  const contentType = guessContentType(localPath);
  const { error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(objectPath, bytes, {
      contentType,
      upsert: true,
    });

  if (error) {
    throw new Error(`Storage upload failed (${objectPath}): ${error.message}`);
  }

  const { data } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(objectPath);
  const publicUrl = data?.publicUrl;
  if (!publicUrl) {
    throw new Error(`Could not derive public URL for uploaded object: ${objectPath}`);
  }

  cache.set(objectPath, publicUrl);
  return publicUrl;
}

async function fetchExistingPteDedupeSet(supabase) {
  const dedupe = new Set();
  const existingIds = new Set();
  const pageSize = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("exam_questions")
      .select("id, skill, task_code, content")
      .eq("exam_type", "pte")
      .range(from, from + pageSize - 1);

    if (error) {
      throw new Error(`Failed reading existing PTE rows from Supabase: ${error.message}`);
    }
    if (!data || data.length === 0) break;

    for (const row of data) {
      if (row.id) existingIds.add(String(row.id));
      const promptText =
        row.content?.prompt_text ||
        row.content?.passage_text ||
        row.content?.audio_script ||
        "";
      if (normalizePromptKey(promptText)) {
        dedupe.add(makeDedupeKey(row.skill, row.task_code, promptText));
      }
    }

    if (data.length < pageSize) break;
    from += pageSize;
  }

  return { dedupe, existingIds };
}

function buildContentObject(row, meta, mediaUrls) {
  const options = safeJsonParse(row.options_json);
  const answerKey = safeJsonParse(row.answer_key_json);
  const formatMeta = safeJsonParse(row.format_meta_json);
  const tags = safeJsonParse(row.tags_json) || [];

  const content = {
    prompt_text: String(row.prompt_text || "").trim(),
  };

  if (typeof row.instruction_text === "string" && row.instruction_text.trim()) {
    content.instruction_text = row.instruction_text.trim();
  }
  if (typeof row.passage_text === "string" && row.passage_text.trim()) {
    content.passage_text = row.passage_text.trim();
  }
  if (typeof row.prompt_html === "string" && row.prompt_html.trim()) {
    content.prompt_html = row.prompt_html.trim();
  }
  if (typeof row.transcript === "string" && row.transcript.trim()) {
    content.audio_script = row.transcript.trim();
  }
  if (typeof row.explanation === "string" && row.explanation.trim()) {
    content.explanation_fa = row.explanation.trim();
  }
  if (options !== null) {
    content.options = options;
  }
  if (answerKey !== null) {
    content.answer_key = answerKey;
    const isOpen =
      meta.skill === "writing" ||
      (meta.skill === "speaking" && meta.task_code !== "asq");
    if (typeof answerKey === "string" && isOpen && answerKey.trim().length > 15) {
      content.sample_answer = answerKey.trim();
    }
  }
  if (formatMeta !== null) {
    content.format_meta = formatMeta;
  }
  if (mediaUrls.audioUrl) {
    content.audio_url = mediaUrls.audioUrl;
  }
  if (mediaUrls.imageUrl) {
    content.image_url = mediaUrls.imageUrl;
  }

  content.crawler_meta = {
    crawler_row_id: row.id,
    content_hash: row.content_hash || null,
    raw_exam_type: row.exam_type,
    raw_section: row.section,
    source_name: row.source_name || null,
    source_url: row.source_url || null,
    validity: row.validity || null,
    validity_score: typeof row.validity_score === "number" ? row.validity_score : null,
    tags,
  };

  return content;
}

function getSectionStatsBucket(map, section) {
  if (!map[section]) {
    map[section] = {
      total: 0,
      willInsert: 0,
      skippedNeedsReview: 0,
      skippedEmptyOrShort: 0,
      skippedMissingMedia: 0,
      skippedDuplicate: 0,
      skippedUnknownSection: 0,
      mediaUploads: 0,
    };
  }
  return map[section];
}

async function main() {
  const { apply, dryRun, limit } = parseArgs(process.argv.slice(2));
  const modeLabel = dryRun ? "DRY-RUN (no writes)" : "APPLY (uploading media + upserting)";

  console.log(`\n=== PTE Core Transfer: ${modeLabel} ===`);
  console.log(`Crawler DB : ${CRAWLER_DB_PATH}`);
  console.log(`Media dir  : ${CRAWLER_MEDIA_DIR}`);
  console.log(`Bucket     : ${MEDIA_BUCKET}`);
  if (limit) console.log(`Limit      : ${limit} rows`);

  if (!fs.existsSync(CRAWLER_DB_PATH)) {
    throw new Error(`Crawler SQLite DB not found at: ${CRAWLER_DB_PATH}`);
  }

  const env = loadEnvLocal();
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    env.SUPABASE_SERVICE_ROLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local"
    );
  }
  if (apply && !env.SUPABASE_SERVICE_ROLE_KEY) {
    console.warn(
      "[WARN] SUPABASE_SERVICE_ROLE_KEY is not set; falling back to anon key (uploads/upserts may fail under RLS)."
    );
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const db = new DatabaseSync(CRAWLER_DB_PATH, { readOnly: true });
  const rows = db
    .prepare(
      `SELECT * FROM questions
       WHERE exam_type = 'pte_core'
       ORDER BY section ASC, id ASC`
    )
    .all();
  db.close();

  console.log(`SQLite rows (exam_type='pte_core'): ${rows.length}`);

  const { dedupe, existingIds } = await fetchExistingPteDedupeSet(supabase);
  console.log(`Existing Supabase PTE rows loaded for deduplication: ${existingIds.size}`);

  const statsBySection = {};
  const uploadCache = new Map();
  const toInsert = [];

  for (const row of rows) {
    if (limit && toInsert.length >= limit) break;

    const section = String(row.section || "").trim();
    const bucket = getSectionStatsBucket(statsBySection, section || "unknown");
    bucket.total += 1;

    const meta = PTE_SECTION_META[section];
    if (!meta) {
      bucket.skippedUnknownSection += 1;
      continue;
    }

    const rawValidity = String(row.validity || "").toLowerCase().trim();
    if (rawValidity === "needs_review") {
      bucket.skippedNeedsReview += 1;
      continue;
    }

    const promptText = String(row.prompt_text || "").trim();
    const passageText = String(row.passage_text || "").trim();
    const primaryText = promptText || passageText || String(row.transcript || "").trim();
    if (!primaryText || primaryText.length < MIN_PROMPT_LENGTH) {
      bucket.skippedEmptyOrShort += 1;
      continue;
    }

    // Resolve local media paths (skip if referenced local file does not exist on disk)
    const audioResolved = resolveLocalMediaPath(row.audio_path);
    const imageResolved = resolveLocalMediaPath(row.image_path);

    if (
      (audioResolved && audioResolved.startsWith("__MISSING__:")) ||
      (imageResolved && imageResolved.startsWith("__MISSING__:"))
    ) {
      bucket.skippedMissingMedia += 1;
      continue;
    }

    const fallbackAudioUrl =
      !audioResolved && typeof row.audio_source_url === "string" && /^https?:\/\//i.test(row.audio_source_url.trim())
        ? row.audio_source_url.trim()
        : null;
    const fallbackImageUrl =
      !imageResolved && typeof row.image_source_url === "string" && /^https?:\/\//i.test(row.image_source_url.trim())
        ? row.image_source_url.trim()
        : null;

    if (meta.requiresAudio && !audioResolved && !fallbackAudioUrl) {
      bucket.skippedMissingMedia += 1;
      continue;
    }
    if (meta.requiresImage && !imageResolved && !fallbackImageUrl) {
      bucket.skippedMissingMedia += 1;
      continue;
    }

    // Normalized deduplication by (skill, task_code, prompt_text)
    const dedupeKey = makeDedupeKey(meta.skill, meta.task_code, promptText || primaryText);
    const canonicalId = makeCanonicalId(row, meta);
    if (existingIds.has(canonicalId) || dedupe.has(dedupeKey)) {
      bucket.skippedDuplicate += 1;
      continue;
    }

    // Upload local media to Supabase Storage (or simulate during dry-run)
    let audioUrl = fallbackAudioUrl;
    let imageUrl = fallbackImageUrl;

    if (audioResolved) {
      const objPath = buildStorageObjectPath(section, row.id, "audio", audioResolved);
      audioUrl = await uploadMediaIfNeeded(supabase, audioResolved, objPath, uploadCache, dryRun);
      bucket.mediaUploads += 1;
    }
    if (imageResolved) {
      const objPath = buildStorageObjectPath(section, row.id, "image", imageResolved);
      imageUrl = await uploadMediaIfNeeded(supabase, imageResolved, objPath, uploadCache, dryRun);
      bucket.mediaUploads += 1;
    }

    const numericScore =
      typeof row.validity_score === "number" && Number.isFinite(row.validity_score)
        ? row.validity_score
        : null;
    const isVerified =
      rawValidity === "official_verified" || rawValidity === "verified";
    const isPassingScore = numericScore !== null && numericScore >= 75;
    const status = isVerified && isPassingScore ? "published" : "quarantined";
    const curationTier =
      Boolean(row.appeared_in_official_exam) && isPassingScore
        ? "Official Replica"
        : row.exam_probability === "high"
        ? "Predicted"
        : "Standard";

    const content = buildContentObject(row, meta, { audioUrl, imageUrl });
    const record = {
      id: canonicalId,
      exam_type: "pte",
      skill: meta.skill,
      task_code: meta.task_code,
      task_title: meta.task_title,
      question_number: `#PTE-${row.id}`,
      title: String(row.title || "").trim() || `${meta.task_title} #${row.id}`,
      difficulty: normalizeDifficulty(row.difficulty),
      is_prediction: Boolean(
        row.exam_probability === "high" ||
          row.frequency_tier === "high" ||
          (Boolean(row.appeared_in_official_exam) && isPassingScore)
      ),
      status,
      curation_tier: curationTier,
      quality_score: numericScore,
      audit_notes:
        status === "published"
          ? `منتقل شده از pteCrawler (وضعیت: ${rawValidity} • امتیاز: ${numericScore})`
          : `منتقل شده از pteCrawler — نیازمند بررسی قبل از انتشار (وضعیت: ${rawValidity || "نامشخص"} • امتیاز: ${numericScore ?? "نامشخص"})`,
      content,
      prep_seconds: meta.prep,
      duration_seconds: meta.dur,
      min_words: meta.min,
      max_words: meta.max,
    };

    toInsert.push(record);
    dedupe.add(dedupeKey);
    existingIds.add(canonicalId);
    bucket.willInsert += 1;
  }

  console.log("\n=== Per-Section Summary ===");
  console.table(statsBySection);

  const totalWillInsert = toInsert.length;
  console.log(`\nTotal ready to insert: ${totalWillInsert}`);

  if (dryRun) {
    console.log("Dry-run complete. Re-run with --apply to upload media and upsert rows.");
    return;
  }

  if (totalWillInsert === 0) {
    console.log("Nothing new to insert. Exiting cleanly.");
    return;
  }

  let inserted = 0;
  for (let i = 0; i < toInsert.length; i += BATCH_SIZE) {
    const batch = toInsert.slice(i, i + BATCH_SIZE);
    const { error } = await supabase
      .from("exam_questions")
      .upsert(batch, { onConflict: "id" });

    if (error) {
      throw new Error(
        `Upsert failed at batch ${Math.floor(i / BATCH_SIZE) + 1}: ${error.message}`
      );
    }
    inserted += batch.length;
    console.log(`Upserted ${inserted}/${totalWillInsert}`);
  }

  console.log(`\nDone! Upserted ${inserted} PTE Core rows into public.exam_questions.`);
}

main().catch((err) => {
  console.error("[transfer_pte_from_crawler] FATAL:", err);
  process.exit(1);
});