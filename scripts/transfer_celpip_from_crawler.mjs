import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createClient } from "@supabase/supabase-js";

import { loadW1Curation, parseCleanW1Prompt } from "./lib/celpipW1Parser.mjs";
import { parseCleanW2Prompt } from "./lib/celpipW2Parser.mjs";
import { buildListeningSetsFromCrawler } from "./lib/celpipListeningParser.mjs";
import { buildReadingSetsFromCrawler } from "./lib/celpipReadingParser.mjs";

const APP_ROOT = process.cwd();
const CRAWLER_DIR = process.env.PTE_CRAWLER_DIR || "D:\\AntiGravProj\\pteCrawler";
const CRAWLER_DB_PATH = path.join(CRAWLER_DIR, "data", "pte_core.db");
const CRAWLER_MEDIA_DIR = path.join(CRAWLER_DIR, "data", "media");
const AUDIT_REPORT_PATH = path.join(APP_ROOT, "data", "celpip_crawler_audit_report.json");
const GENERATED_TITLES_PATH = path.join(APP_ROOT, "data", "celpip_generated_titles.json");
const S5_ENRICHED_PATH = path.join(APP_ROOT, "data", "celpip_s5_enriched.json");

function loadJsonCache(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch {
    // ignore invalid cache and fall back
  }
  return {};
}

const GENERATED_TITLES = loadJsonCache(GENERATED_TITLES_PATH);
const S5_ENRICHED = loadJsonCache(S5_ENRICHED_PATH);
const W1_CURATION = loadW1Curation();

const STRICT_GARBAGE_RE =
  /Reset Test|Show Answer|The correct option is:|Time remaining:|Click .NEXT.|Answer key|This playbar|\*NOTE:|<\/?(?:br|ul|li|div|p|span|b|strong)\b|Word Count|AI \(\d+ Seconds\)|Reading Instructional|I designed these|In this book|Sentence Model|\bNEXT\b.*\bBack\b|\bBack\s*$|Writing Part \d+:|Preparation Time|Recording Time|Response Time/i;

const VALID_CELPIP_TASK_CODES = new Set([
  "celpip_s1", "celpip_s2", "celpip_s3", "celpip_s4",
  "celpip_s5", "celpip_s6", "celpip_s7", "celpip_s8",
  "celpip_w1", "celpip_w2",
  "celpip_r1", "celpip_r2", "celpip_r3", "celpip_r4",
  "celpip_l1", "celpip_l2", "celpip_l3", "celpip_l4", "celpip_l5", "celpip_l6",
]);

const TASK_META = {
  celpip_s_task1: { skill: "speaking", task_code: "celpip_s1", task_title: "Task 1: Giving Advice", prep: 30, dur: 90, min: null, max: null, needsImage: false },
  celpip_s_task2: { skill: "speaking", task_code: "celpip_s2", task_title: "Task 2: Talking about a Personal Experience", prep: 30, dur: 60, min: null, max: null, needsImage: false },
  celpip_s_task3: { skill: "speaking", task_code: "celpip_s3", task_title: "Task 3: Describing a Scene", prep: 30, dur: 60, min: null, max: null, needsImage: true },
  celpip_s_task4: { skill: "speaking", task_code: "celpip_s4", task_title: "Task 4: Making Predictions", prep: 30, dur: 60, min: null, max: null, needsImage: true },
  celpip_s_task5: { skill: "speaking", task_code: "celpip_s5", task_title: "Task 5: Comparing and Persuading", prep: 60, dur: 60, min: null, max: null, needsImage: true },
  celpip_s_task6: { skill: "speaking", task_code: "celpip_s6", task_title: "Task 6: Dealing with a Difficult Situation", prep: 60, dur: 60, min: null, max: null, needsImage: false },
  celpip_s_task7: { skill: "speaking", task_code: "celpip_s7", task_title: "Task 7: Expressing Opinions", prep: 30, dur: 90, min: null, max: null, needsImage: false },
  celpip_s_task8: { skill: "speaking", task_code: "celpip_s8", task_title: "Task 8: Describing an Unusual Situation", prep: 30, dur: 60, min: null, max: null, needsImage: true },
  celpip_w_task1: { skill: "writing", task_code: "celpip_w1", task_title: "Task 1: Writing an Email", prep: null, dur: 1620, min: 150, max: 200, needsImage: false },
  celpip_w_task2: { skill: "writing", task_code: "celpip_w2", task_title: "Task 2: Responding to Survey Questions", prep: null, dur: 1560, min: 150, max: 200, needsImage: false },
  celpip_l_part1: { skill: "listening", task_code: "celpip_l1", task_title: "Part 1: Listening to Problem Solving", prep: null, dur: 480, min: null, max: null, needsImage: false },
  celpip_l_part2: { skill: "listening", task_code: "celpip_l2", task_title: "Part 2: Listening to a Daily Life Conversation", prep: null, dur: 300, min: null, max: null, needsImage: false },
  celpip_l_part3: { skill: "listening", task_code: "celpip_l3", task_title: "Part 3: Listening for Information", prep: null, dur: 360, min: null, max: null, needsImage: false },
  celpip_l_part4: { skill: "listening", task_code: "celpip_l4", task_title: "Part 4: Listening to a News Item", prep: null, dur: 300, min: null, max: null, needsImage: false },
  celpip_l_part5: { skill: "listening", task_code: "celpip_l5", task_title: "Part 5: Listening to a Discussion", prep: null, dur: 480, min: null, max: null, needsImage: false },
  celpip_l_part6: { skill: "listening", task_code: "celpip_l6", task_title: "Part 6: Listening for Viewpoints", prep: null, dur: 480, min: null, max: null, needsImage: false },
  celpip_r_part1: { skill: "reading", task_code: "celpip_r1", task_title: "Part 1: Reading Correspondence", prep: null, dur: 660, min: null, max: null, needsImage: false },
  celpip_r_part2: { skill: "reading", task_code: "celpip_r2", task_title: "Part 2: Reading to Apply a Diagram", prep: null, dur: 540, min: null, max: null, needsImage: false },
  celpip_r_part3: { skill: "reading", task_code: "celpip_r3", task_title: "Part 3: Reading for Information", prep: null, dur: 600, min: null, max: null, needsImage: false },
  celpip_r_part4: { skill: "reading", task_code: "celpip_r4", task_title: "Part 4: Reading for Viewpoints", prep: null, dur: 780, min: null, max: null, needsImage: false },
};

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

function resolveLocalMedia(relPath) {
  if (!relPath || typeof relPath !== "string") return null;
  let cleaned = relPath.trim().replace(/\\/g, "/").replace(/^\/+/, "");
  if (cleaned.startsWith("media/")) cleaned = cleaned.slice("media/".length);
  if (!cleaned || cleaned.includes("..")) return null;
  const mediaRoot = path.resolve(CRAWLER_MEDIA_DIR);
  const full = path.resolve(mediaRoot, cleaned);
  if (!full.startsWith(mediaRoot + path.sep)) return null;
  if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return null;
  return full;
}

function copyLocalMediaToPublic(localPath, taskCode) {
  const baseName = path.basename(localPath);
  const publicDir = path.join(APP_ROOT, "public", "crawler-media", "celpip", taskCode);
  fs.mkdirSync(publicDir, { recursive: true });
  const dest = path.join(publicDir, baseName);
  if (!fs.existsSync(dest)) {
    fs.copyFileSync(localPath, dest);
  }
  return `/crawler-media/celpip/${taskCode}/${baseName}`;
}

function validateAndEvaluateRow(row) {
  const meta = TASK_META[row.section];
  if (!meta) return { ok: false, reason: "unknown_section" };

  if (row.section === "celpip_w_task1") {
    const w1Meta = W1_CURATION[String(row.id)];
    if (!w1Meta) {
      return { ok: false, reason: "w1_excluded_non_question_or_corrupted" };
    }
    try {
      const parsedW1 = parseCleanW1Prompt(row.prompt_text, row.id);
      const ans = safeJsonParse(row.answer_key_json);
      return {
        ok: true,
        meta,
        opts: null,
        ans,
        localImg: null,
        localAud: null,
        hasHttpImg: false,
        hasHttpAud: false,
        parsedW1,
        w1Meta,
      };
    } catch {
      return { ok: false, reason: "w1_parse_failed" };
    }
  }

  if (row.section === "celpip_w_task2") {
    try {
      const parsedW2 = parseCleanW2Prompt(row.prompt_text, row.id);
      if (!parsedW2) return { ok: false, reason: "w2_excluded_tutorial" };
      const ans = safeJsonParse(row.answer_key_json);
      return {
        ok: true,
        meta,
        opts: null,
        ans,
        localImg: null,
        localAud: null,
        hasHttpImg: false,
        hasHttpAud: false,
        parsedW2,
      };
    } catch {
      return { ok: false, reason: "w2_parse_failed" };
    }
  }

  const promptRaw = row.prompt_text ?? "";
  const promptTrimmed = promptRaw.trim();

  if (promptTrimmed.length < 10) {
    return { ok: false, reason: "prompt_too_short" };
  }
  if (STRICT_GARBAGE_RE.test(promptRaw)) {
    return { ok: false, reason: "scraped_ui_or_html_or_answer_leak" };
  }

  const opts = safeJsonParse(row.options_json);
  const ans = safeJsonParse(row.answer_key_json);
  const localImg = resolveLocalMedia(row.image_path);
  const localAud = resolveLocalMedia(row.audio_path);
  const hasHttpImg = typeof row.image_source_url === "string" && /^https?:\/\//i.test(row.image_source_url.trim());
  const hasHttpAud = typeof row.audio_source_url === "string" && /^https?:\/\//i.test(row.audio_source_url.trim());

  if (meta.skill === "speaking") {
    if (meta.needsImage && !hasHttpImg && !localImg) {
      return { ok: false, reason: "missing_required_speaking_image" };
    }
    if (row.section === "celpip_s_task1") {
      if (promptTrimmed.length < 60 || promptTrimmed.length > 500) {
        return { ok: false, reason: "s1_length_out_of_official_range" };
      }
    } else if (row.section === "celpip_s_task2") {
      if (promptTrimmed.length < 55 || promptTrimmed.length > 500) {
        return { ok: false, reason: "s2_length_out_of_official_range" };
      }
    } else if (row.section === "celpip_s_task3") {
      if (/^\s*describ(?:e|ing)\s+(?:this\s+)?scene\s*$/i.test(promptTrimmed) || promptTrimmed.length < 40) {
        return { ok: false, reason: "s3_stub_or_too_short" };
      }
    } else if (row.section === "celpip_s_task4") {
      if (/^\s*make predictions\s*$/i.test(promptTrimmed) || promptTrimmed.length < 30) {
        return { ok: false, reason: "s4_stub_or_too_short" };
      }
    } else if (row.section === "celpip_s_task5") {
      const imgUrl = (row.image_source_url || "").trim();
      const isStep1Img = /\/(?:CE_S_compare_1\.jpg|3\.jpg)$/i.test(imgUrl);
      if (!isStep1Img || promptTrimmed.length < 250) {
        return { ok: false, reason: "s5_incomplete_second_screen_only" };
      }
    } else if (row.section === "celpip_s_task6") {
      if (promptTrimmed.length < 150) {
        return { ok: false, reason: "s6_prompt_too_short" };
      }
    } else if (row.section === "celpip_s_task7") {
      if (promptTrimmed.length < 55) {
        return { ok: false, reason: "s7_prompt_too_short" };
      }
    } else if (row.section === "celpip_s_task8") {
      if (promptTrimmed.length < 60) {
        return { ok: false, reason: "s8_prompt_too_short" };
      }
    }
  } else if (meta.skill === "writing") {
    if (promptTrimmed.length < 60) {
      return { ok: false, reason: "writing_prompt_too_short" };
    }
    if (row.section === "celpip_w_task1" && /survey/i.test(promptRaw) && !/email|write to/i.test(promptRaw)) {
      return { ok: false, reason: "section_mismatch_survey_in_email" };
    }
    if (row.section === "celpip_w_task2") {
      if (/write an email/i.test(promptRaw) && !/survey|option/i.test(promptRaw)) {
        return { ok: false, reason: "section_mismatch_email_in_survey" };
      }
      if (promptTrimmed.length < 200 || !/survey|option|choose|prefer/i.test(promptRaw)) {
        return { ok: false, reason: "w2_missing_survey_or_options" };
      }
    }
  } else if (meta.skill === "listening") {
    const isSampleAud = typeof row.audio_path === "string" && row.audio_path.includes("_sample.wav");
    if (isSampleAud || (!hasHttpAud && !localAud)) {
      return { ok: false, reason: "missing_or_sample_audio" };
    }
    if (/q_best\/CE_best_q_\d+\.mp3/i.test(row.audio_source_url || "")) {
      return { ok: false, reason: "listening_question_clip_only_no_conversation_audio" };
    }
    if (!Array.isArray(opts) || opts.length < 2 || typeof opts[0] !== "string") {
      return { ok: false, reason: "missing_or_unparsed_options" };
    }
    if (ans === null || ans === undefined || String(ans).trim() === "") {
      return { ok: false, reason: "missing_answer_key" };
    }
  } else if (meta.skill === "reading") {
    if (!Array.isArray(opts) || opts.length === 0) {
      return { ok: false, reason: "missing_options" };
    }
    if (ans === null || ans === undefined || (Array.isArray(ans) ? ans.length === 0 : String(ans).trim() === "")) {
      return { ok: false, reason: "missing_answer_key" };
    }
  }

  return { ok: true, meta, opts, ans, localImg, localAud, hasHttpImg, hasHttpAud };
}

function buildCanonicalRecord(row, evalResult) {
  const { meta, opts, ans, localImg, localAud, hasHttpImg, hasHttpAud } = evalResult;
  const tags = safeJsonParse(row.tags_json) || [];
  const canonicalId =
    row.content_hash && row.content_hash.trim().length >= 16
      ? `crawler_${row.content_hash.trim().slice(0, 16)}`
      : `crawler_row_${row.id}`;

  const imageUrl = hasHttpImg
    ? row.image_source_url.trim()
    : localImg
    ? copyLocalMediaToPublic(localImg, meta.task_code)
    : undefined;

  const audioUrl = hasHttpAud
    ? row.audio_source_url.trim()
    : localAud
    ? copyLocalMediaToPublic(localAud, meta.task_code)
    : undefined;

  // Keep every text field 100% verbatim
  const content = {
    prompt_text: evalResult.parsedW1
      ? evalResult.parsedW1.prompt_text
      : evalResult.parsedW2
      ? evalResult.parsedW2.prompt_text
      : row.prompt_text,
    ...(evalResult.parsedW1 ? { email_bullets: evalResult.parsedW1.email_bullets } : {}),
    ...(evalResult.parsedW2 ? { survey_options: evalResult.parsedW2.survey_options } : {}),
    ...(evalResult.w1Meta
      ? { email_tone: evalResult.w1Meta.email_tone, email_recipient: evalResult.w1Meta.email_recipient }
      : {}),
    ...(row.transcript ? { audio_script: row.transcript } : {}),
    ...(imageUrl ? { image_url: imageUrl } : {}),
    ...(audioUrl ? { audio_url: audioUrl } : {}),
    ...(opts ? { options: opts } : {}),
  };

  if (ans !== null && ans !== undefined) {
    if (meta.skill === "writing" && typeof ans === "string" && ans.length > 50) {
      content.sample_answer = ans;
    } else if (meta.skill === "speaking" && typeof ans === "string" && ans.length > 15) {
      content.sample_answer = ans;
    } else {
      content.correct_answer = ans;
    }
  }

  if (row.explanation) {
    content.explanation_fa = row.explanation;
  }

  if (meta.task_code === "celpip_s5" && S5_ENRICHED[canonicalId]) {
    const s5 = S5_ENRICHED[canonicalId];
    if (s5.compare_options) content.compare_options = s5.compare_options;
    if (s5.compare_counter_option) content.compare_counter_option = s5.compare_counter_option;
    if (s5.compare_step1_prompt) content.compare_step1_prompt = s5.compare_step1_prompt;
    if (s5.compare_step2_prompt) content.compare_step2_prompt = s5.compare_step2_prompt;
  }

  content.crawler_meta = {
    crawler_row_id: row.id,
    content_hash: row.content_hash,
    raw_section: row.section,
    source_name: row.source_name,
    source_url: row.source_url,
    validity: row.validity,
    tags,
  };

  const diffLower = String(row.difficulty || "").toLowerCase();
  const difficulty =
    diffLower === "easy" ? "Easy" : diffLower === "hard" ? "Hard" : "Medium";

  const rawValidity = String(row.validity || "").toLowerCase().trim();
  const numericScore =
    typeof row.validity_score === "number" && Number.isFinite(row.validity_score)
      ? row.validity_score
      : null;
  const isVerified =
    rawValidity === "official_verified" || rawValidity === "verified";
  const isPassingScore = numericScore !== null && numericScore >= 75;
  const isOfficial =
    Boolean(row.appeared_in_official_exam) || rawValidity === "official_verified";
  const status = isVerified && isPassingScore ? "published" : "quarantined";
  const scoreText = numericScore !== null ? String(numericScore) : "نامشخص";

  return {
    id: canonicalId,
    exam_type: "celpip",
    skill: meta.skill,
    task_code: meta.task_code,
    task_title: meta.task_title,
    question_number: `#CR-${row.id}`,
    title: evalResult.w1Meta?.title || GENERATED_TITLES[canonicalId] || row.title,
    difficulty,
    is_prediction: false,
    status,
    curation_tier: isOfficial && isPassingScore ? "Official Replica" : "Standard",
    quality_score: numericScore,
    audit_notes:
      status === "published"
        ? `تایید شده از مخزن pteCrawler (وضعیت: ${rawValidity} • امتیاز: ${scoreText})`
        : `نیازمند بررسی قبل از انتشار (وضعیت: ${rawValidity || "نامشخص"} • امتیاز: ${scoreText})`,
    content,
    prep_seconds: meta.prep,
    duration_seconds: meta.dur,
    min_words: meta.min,
    max_words: meta.max,
  };
}

function normalizePromptKey(promptText) {
  return String(promptText || "")
    .replace(/^\[CELPIP\s+Golden[^\]]*\]\s*/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function isValidNonCrawlerCelpipRow(row) {
  if (row.status && row.status !== "published") return false;
  if (!VALID_CELPIP_TASK_CODES.has(row.task_code)) return false;
  if (String(row.id || "").startsWith("celpip-giving-advice-")) return false;

  const title = String(row.title || "");
  const prompt = String(row.content?.prompt_text || "").trim();
  const combined = `${title}\n${prompt}`;

  if (!prompt || prompt.length < 40) return false;
  if (/[\u0600-\u06FF]/.test(combined)) return false;
  if (/thank you|awesome|worth every penny|Teacher Alan|celtestpip|CTP is|customer service was|subscription|tutoring|recommended|highly recommend|Great website|This website has|The website provided|my study routine|helped me A LOT|practice materials|boosted my confi/i.test(combined)) {
    return false;
  }
  if (/Locked|Target CLB|Upgrade to Start|Test \d+\s*\/\s*\d+/i.test(combined)) {
    return false;
  }
  if (/Task \d+ explained|Matthew Zare|Video transcript|1500\+ free|Begin your preparation|Welcome to Your Online|Free study guides|marked automatically|scan, find key details|even when accents/i.test(combined)) {
    return false;
  }
  if (row.skill === "speaking" && /Sample \d+:|Write an email/i.test(combined)) {
    return false;
  }
  if (STRICT_GARBAGE_RE.test(combined)) return false;

  return true;
}

async function main() {
  if (!fs.existsSync(CRAWLER_DB_PATH)) {
    throw new Error(`Crawler DB not found at ${CRAWLER_DB_PATH}`);
  }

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

  const db = new DatabaseSync(CRAWLER_DB_PATH, { readOnly: true });
  let rows;
  let listeningSets;
  let readingSets;
  try {
    rows = db
      .prepare("SELECT * FROM questions WHERE exam_type = 'celpip' ORDER BY section, id")
      .all();
    listeningSets = buildListeningSetsFromCrawler(db);
    readingSets = buildReadingSetsFromCrawler(db);
  } finally {
    db.close();
  }

  console.log(`Scanned ${rows.length} total CELPIP rows from pteCrawler (${listeningSets.length} Listening sets, ${readingSets.length} Reading sets).`);

  const candidates = [];
  const rejectedBySectionReason = {};
  const rejectedSamples = [];

  for (const row of rows) {
    if (row.skill === "listening" || row.skill === "reading") {
      // Listening & Reading are cleanly built via buildListeningSetsFromCrawler / buildReadingSetsFromCrawler
      continue;
    }
    const res = validateAndEvaluateRow(row);
    if (!res.ok) {
      const k = `${row.section}::${res.reason}`;
      rejectedBySectionReason[k] = (rejectedBySectionReason[k] || 0) + 1;
      if (rejectedSamples.length < 80) {
        rejectedSamples.push({
          crawler_id: row.id,
          section: row.section,
          reason: res.reason,
          title: row.title,
        });
      }
      continue;
    }

    const record = buildCanonicalRecord(row, res);
    candidates.push({ row, record });
  }

  // Prefer rows without "[CELPIP Golden ...]" prefix if two rows share the same (task_code, image_url) or normalized prompt
  candidates.sort((a, b) => {
    const aHasPrefix = /^\[CELPIP\s+Golden/i.test((a.record.content?.prompt_text || "").trim()) ? 1 : 0;
    const bHasPrefix = /^\[CELPIP\s+Golden/i.test((b.record.content?.prompt_text || "").trim()) ? 1 : 0;
    if (aHasPrefix !== bHasPrefix) return aHasPrefix - bHasPrefix;
    return a.row.id - b.row.id;
  });

  const IMAGE_ONLY_DEDUP_TASKS = new Set(["celpip_s3", "celpip_s4"]);
  const seenImgByTask = new Set();
  const seenPromptByTask = new Set();
  const passedRecords = [];
  const passedBySection = {};

  for (const { row, record } of candidates) {
    const imgUrl = (record.content?.image_url || "").trim();
    const imgKey = imgUrl ? `${record.task_code}::${imgUrl}` : "";
    const normP = normalizePromptKey(record.content?.prompt_text || "");
    const pKey = normP ? `${record.task_code}::${normP}` : "";
    const isImageOnlyDedup = IMAGE_ONLY_DEDUP_TASKS.has(record.task_code);

    const isDupImg = Boolean(imgKey && seenImgByTask.has(imgKey));
    const isDupPrompt = !isImageOnlyDedup && Boolean(pKey && seenPromptByTask.has(pKey));

    if (isDupImg || isDupPrompt) {
      const k = `${row.section}::duplicate_image_or_prompt`;
      rejectedBySectionReason[k] = (rejectedBySectionReason[k] || 0) + 1;
      if (rejectedSamples.length < 80) {
        rejectedSamples.push({
          crawler_id: row.id,
          section: row.section,
          reason: "duplicate_image_or_prompt",
          title: row.title,
        });
      }
      continue;
    }

    if (imgKey) seenImgByTask.add(imgKey);
    if (!isImageOnlyDedup && pKey) seenPromptByTask.add(pKey);
    passedRecords.push(record);
    passedBySection[record.task_code] = (passedBySection[record.task_code] || 0) + 1;
  }

  for (const ls of listeningSets) {
    passedRecords.push(ls);
    passedBySection[ls.task_code] = (passedBySection[ls.task_code] || 0) + 1;
  }
  for (const rs of readingSets) {
    passedRecords.push(rs);
    passedBySection[rs.task_code] = (passedBySection[rs.task_code] || 0) + 1;
  }

  console.log(`Passed strict standard gate: ${passedRecords.length} | Rejected: ${rows.length - passedRecords.length}`);
  console.log("Passed breakdown by task_code:", passedBySection);

  // Strict Supabase cleanup / pruning pass: remove ALL non-standard, duplicate, quarantined, or garbage CELPIP rows
  const existingCelpip = [];
  for (let from = 0; from < 10000; from += 1000) {
    const { data, error } = await supabase
      .from("exam_questions")
      .select("id, skill, task_code, title, status, content")
      .eq("exam_type", "celpip")
      .range(from, from + 999);
    if (error) {
      throw new Error(`Supabase scan error at ${from}: ${error.message} (${error.code})`);
    }
    existingCelpip.push(...(data || []));
    if (!data || data.length < 1000) break;
  }

  const validCrawlerIds = new Set(passedRecords.map((r) => r.id));
  const toDeleteIds = [];
  const deletedByTaskCode = {};

  for (const row of existingCelpip) {
    const keep = row.id.startsWith("crawler_")
      ? validCrawlerIds.has(row.id)
      : isValidNonCrawlerCelpipRow(row);
    if (!keep) {
      toDeleteIds.push(row.id);
      const tc = row.task_code || "unknown";
      deletedByTaskCode[tc] = (deletedByTaskCode[tc] || 0) + 1;
    }
  }

  console.log(`Supabase existing CELPIP rows: ${existingCelpip.length} | Pruning ${toDeleteIds.length} non-standard/duplicate/garbage rows...`);
  console.log("Deleted breakdown by task_code:", deletedByTaskCode);

  const BATCH_SIZE = 50;
  let deletedCount = 0;
  for (let i = 0; i < toDeleteIds.length; i += BATCH_SIZE) {
    const batch = toDeleteIds.slice(i, i + BATCH_SIZE);
    const { data, error } = await supabase
      .from("exam_questions")
      .delete()
      .in("id", batch)
      .select("id");
    if (error) {
      throw new Error(`Supabase delete error at batch ${i}..${i + batch.length}: ${error.message} (${error.code})`);
    }
    deletedCount += Array.isArray(data) ? data.length : batch.length;
  }
  console.log(`Deleted ${deletedCount}/${toDeleteIds.length} non-standard CELPIP rows from Supabase.`);

  // Upsert remaining verified standard records
  let upsertedCount = 0;
  for (let i = 0; i < passedRecords.length; i += BATCH_SIZE) {
    const batch = passedRecords.slice(i, i + BATCH_SIZE);
    const { data, error } = await supabase
      .from("exam_questions")
      .upsert(batch, { onConflict: "id" })
      .select("id");

    if (error) {
      throw new Error(`Supabase upsert error at batch ${i}..${i + batch.length}: ${error.message} (${error.code})`);
    }
    upsertedCount += Array.isArray(data) ? data.length : batch.length;
    console.log(`Upserted ${upsertedCount}/${passedRecords.length}...`);
  }

  // Recount final kept rows in Supabase
  const finalCelpip = [];
  for (let from = 0; from < 5000; from += 1000) {
    const { data, error } = await supabase
      .from("exam_questions")
      .select("id, task_code, status")
      .eq("exam_type", "celpip")
      .range(from, from + 999);
    if (error) throw new Error(`Supabase recount error: ${error.message}`);
    finalCelpip.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const keptByTaskCode = {};
  for (const r of finalCelpip) {
    keptByTaskCode[r.task_code] = (keptByTaskCode[r.task_code] || 0) + 1;
  }
  console.log(`Final CELPIP rows in Supabase: ${finalCelpip.length}`, keptByTaskCode);

  const report = {
    generated_at: new Date().toISOString(),
    source_db: CRAWLER_DB_PATH,
    total_scanned: rows.length,
    total_passed_and_published: passedRecords.length,
    total_rejected_excluded: rows.length - passedRecords.length,
    upserted_count: upsertedCount,
    deleted_from_supabase_count: deletedCount,
    deleted_by_task_code: deletedByTaskCode,
    kept_total_in_supabase: finalCelpip.length,
    kept_by_task_code: keptByTaskCode,
    passed_by_task_code: passedBySection,
    rejected_by_section_reason: rejectedBySectionReason,
    sample_rejected_items: rejectedSamples,
  };

  fs.mkdirSync(path.dirname(AUDIT_REPORT_PATH), { recursive: true });
  fs.writeFileSync(AUDIT_REPORT_PATH, JSON.stringify(report, null, 2), "utf-8");
  console.log(`Audit report written to ${AUDIT_REPORT_PATH}`);
}

main().catch((err) => {
  console.error("TRANSFER FAILED:", err);
  process.exit(1);
});