import fs from "fs";
import path from "path";
import { createRequire } from "module";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  findTask,
  type ExamKey,
  type SkillKey,
  type Difficulty,
  type QuestionStatus,
  type CurationTier,
  type QuestionContent,
  type DropdownGap,
  type McqItem,
  type ExamQuestion,
} from "@/lib/questionsRepo";

export const CRAWLER_DIR =
  process.env.PTE_CRAWLER_DIR || "D:\\AntiGravProj\\pteCrawler";
export const CRAWLER_DB_PATH = path.join(CRAWLER_DIR, "data", "pte_core.db");
export const CRAWLER_MEDIA_DIR = path.join(CRAWLER_DIR, "data", "media");

export interface CrawlerQuestionRow {
  id: number;
  content_hash: string;
  exam_type: string;
  skill: string;
  section: string;
  media_type: string;
  title: string;
  prompt_text: string;
  transcript: string | null;
  options_json: string | null;
  answer_key_json: string | null;
  explanation: string | null;
  image_path: string | null;
  image_source_url: string | null;
  audio_path: string | null;
  audio_source_url: string | null;
  difficulty: string;
  exam_probability: string;
  frequency_tier: string;
  historical_count: number;
  last_seen_exam_date: string | null;
  validity: string;
  validity_score: number;
  appeared_in_official_exam: number;
  source_name: string;
  source_url: string | null;
  tags_json: string | null;
  // Optional newer crawler columns (safely absent on older SQLite schemas)
  instruction_text?: string | null;
  passage_text?: string | null;
  prompt_html?: string | null;
  format_meta_json?: string | null;
  passage_audio_path?: string | null;
  video_path?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CrawlerQueueItemDTO {
  id: string;
  crawler_row_id: number;
  content_hash: string;
  exam: ExamKey;
  raw_exam_type: string;
  skill: SkillKey;
  task_id: string;
  raw_section: string;
  title: string;
  prompt_text: string;
  passage?: string;
  transcript?: string;
  options?: unknown;
  answer_key?: unknown;
  explanation?: string;
  media_type: string;
  image_path?: string | null;
  audio_path?: string | null;
  preview_image_url?: string | null;
  preview_audio_url?: string | null;
  sample_answer?: string;
  prep_time_seconds?: number;
  response_time_seconds?: number;
  validity: string;
  validity_score: number;
  appeared_in_official_exam: boolean;
  difficulty: Difficulty;
  source_name: string;
  source_url?: string | null;
  tags: string[];
  extracted_at?: string;
}

export interface CrawlerQueryParams {
  exam?: string | null;
  skill?: string | null;
  section?: string | null;
  media?: string | null;
  validity?: string | null;
  search?: string | null;
  page?: number;
  pageSize?: number;
  excludedIds?: Set<string>;
}

export interface CrawlerQueryResult {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  statsByExam: Record<string, number>;
  items: CrawlerQueueItemDTO[];
}

export function isCrawlerAvailable(): boolean {
  try {
    return fs.existsSync(CRAWLER_DB_PATH);
  } catch {
    return false;
  }
}

interface SqliteStatement {
  all: (...params: unknown[]) => unknown[];
  get: (...params: unknown[]) => unknown;
}

interface SqliteDatabase {
  prepare: (sql: string) => SqliteStatement;
  close: () => void;
}

function openCrawlerDb(): SqliteDatabase | null {
  if (!isCrawlerAvailable()) return null;
  try {
    const req = createRequire(import.meta.url);
    const modName = "node:" + "sqlite";
    const sqlite = req(modName) as {
      DatabaseSync: new (path: string, options?: { readOnly?: boolean }) => SqliteDatabase;
    };
    return new sqlite.DatabaseSync(CRAWLER_DB_PATH, { readOnly: true });
  } catch (err) {
    console.warn("[crawlerBridge] Unable to open SQLite DB:", err);
    return null;
  }
}

export function makeCrawlerQuestionId(row: Pick<CrawlerQuestionRow, "content_hash" | "id">): string {
  const hash = String(row.content_hash || "").trim();
  if (hash.length >= 16) {
    return `crawler_${hash.slice(0, 16)}`;
  }
  return `crawler_row_${row.id}`;
}

function safeJsonParse<T = unknown>(raw: string | null | undefined): T | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    return null;
  }
}

function detectFrenchTier(
  tags: string[],
  difficulty: string,
  section: string
): "1" | "2" | "3" {
  const tagText = tags.join(" ").toUpperCase();
  if (/\b(A1|A2)\b/.test(tagText)) return "1";
  if (/\b(C1|C2)\b/.test(tagText)) return "3";
  if (/\b(B1|B2)\b/.test(tagText)) return "2";

  const secLower = section.toLowerCase();
  if (secLower === "tcf_sl" || secLower === "tef_ls") return "2";

  const d = (difficulty || "").toLowerCase();
  if (d === "easy") return "1";
  if (d === "hard") return "3";
  return "2";
}

export function mapCrawlerSection(
  rawExamType: string,
  rawSkill: string,
  rawSection: string,
  tags: string[] = [],
  difficulty = "medium"
): { exam_type: ExamKey; skill: SkillKey; task_code: string } {
  const sec = (rawSection || "").toLowerCase().trim();
  const examLower = (rawExamType || "").toLowerCase().trim();
  const skillLower = (rawSkill || "reading").toLowerCase().trim();

  // CELPIP mappings
  if (examLower === "celpip" || sec.startsWith("celpip_")) {
    const celpipMap: Record<string, { skill: SkillKey; task_code: string }> = {
      celpip_l_part1: { skill: "listening", task_code: "celpip_l1" },
      celpip_l_part2: { skill: "listening", task_code: "celpip_l2" },
      celpip_l_part3: { skill: "listening", task_code: "celpip_l3" },
      celpip_l_part4: { skill: "listening", task_code: "celpip_l4" },
      celpip_l_part5: { skill: "listening", task_code: "celpip_l5" },
      celpip_l_part6: { skill: "listening", task_code: "celpip_l6" },
      celpip_r_part1: { skill: "reading", task_code: "celpip_r1" },
      celpip_r_part2: { skill: "reading", task_code: "celpip_r2" },
      celpip_r_part3: { skill: "reading", task_code: "celpip_r3" },
      celpip_r_part4: { skill: "reading", task_code: "celpip_r4" },
      celpip_s_task1: { skill: "speaking", task_code: "celpip_s1" },
      celpip_s_task2: { skill: "speaking", task_code: "celpip_s2" },
      celpip_s_task3: { skill: "speaking", task_code: "celpip_s3" },
      celpip_s_task4: { skill: "speaking", task_code: "celpip_s4" },
      celpip_s_task5: { skill: "speaking", task_code: "celpip_s5" },
      celpip_s_task6: { skill: "speaking", task_code: "celpip_s6" },
      celpip_s_task7: { skill: "speaking", task_code: "celpip_s7" },
      celpip_s_task8: { skill: "speaking", task_code: "celpip_s8" },
      celpip_w_task1: { skill: "writing", task_code: "celpip_w1" },
      celpip_w_task2: { skill: "writing", task_code: "celpip_w2" },
    };
    const hit = celpipMap[sec];
    if (hit) return { exam_type: "celpip", ...hit };
  }

  // PTE Core mappings
  if (examLower === "pte_core" || examLower === "pte") {
    const pteMap: Record<string, { skill: SkillKey; task_code: string }> = {
      read_aloud: { skill: "speaking", task_code: "ra" },
      repeat_sentence: { skill: "speaking", task_code: "rs" },
      describe_image: { skill: "speaking", task_code: "di" },
      respond_to_situation: { skill: "speaking", task_code: "rts" },
      answer_short_question: { skill: "speaking", task_code: "asq" },
      summarize_written_text: { skill: "writing", task_code: "swt" },
      write_email: { skill: "writing", task_code: "we" },
      rw_fill_in_blanks: { skill: "reading", task_code: "fib_rw" },
      r_fill_in_blanks: { skill: "reading", task_code: "fib_r" },
      reorder_paragraphs: { skill: "reading", task_code: "ro" },
      r_mc_multiple: { skill: "reading", task_code: "mcm_r" },
      r_mc_single: { skill: "reading", task_code: "mcs_r" },
      summarize_spoken_text: { skill: "listening", task_code: "sst" },
      l_mc_multiple: { skill: "listening", task_code: "mcm_l" },
      l_fill_in_blanks: { skill: "listening", task_code: "fib_l" },
      l_mc_single: { skill: "listening", task_code: "mcs_l" },
      select_missing_word: { skill: "listening", task_code: "smw" },
      highlight_incorrect_words: { skill: "listening", task_code: "hiw" },
      write_from_dictation: { skill: "listening", task_code: "wfd" },
    };
    const hit = pteMap[sec];
    if (hit) return { exam_type: "pte", ...hit };
  }

  // TCF Canada mappings
  if (examLower === "tcf" || sec.startsWith("tcf_")) {
    const tier = detectFrenchTier(tags, difficulty, sec);
    const tcfStatic: Record<string, { skill: SkillKey; task_code: string }> = {
      tcf_eo_t1: { skill: "speaking", task_code: "tcf_eo1" },
      tcf_eo_t2: { skill: "speaking", task_code: "tcf_eo2" },
      tcf_eo_t3: { skill: "speaking", task_code: "tcf_eo3" },
      tcf_ee_t1: { skill: "writing", task_code: "tcf_ee1" },
      tcf_ee_t2: { skill: "writing", task_code: "tcf_ee2" },
      tcf_ee_t3: { skill: "writing", task_code: "tcf_ee3" },
      tcf_co: { skill: "listening", task_code: `tcf_co${tier}` },
      tcf_ce: { skill: "reading", task_code: `tcf_ce${tier}` },
      tcf_sl: { skill: "reading", task_code: "tcf_ce2" },
    };
    const hit = tcfStatic[sec];
    if (hit) return { exam_type: "tcf", ...hit };
  }

  // TEF Canada mappings
  if (examLower === "tef" || sec.startsWith("tef_")) {
    const tier = detectFrenchTier(tags, difficulty, sec);
    const tefStatic: Record<string, { skill: SkillKey; task_code: string }> = {
      tef_eo_a: { skill: "speaking", task_code: "tef_eo1" },
      tef_eo_b: { skill: "speaking", task_code: "tef_eo2" },
      tef_ee_a: { skill: "writing", task_code: "tef_a" },
      tef_ee_b: { skill: "writing", task_code: "tef_b" },
      tef_co: { skill: "listening", task_code: `tef_co${tier}` },
      tef_ce: { skill: "reading", task_code: `tef_ce${tier}` },
      tef_ls: { skill: "reading", task_code: "tef_ce2" },
    };
    const hit = tefStatic[sec];
    if (hit) return { exam_type: "tef", ...hit };
  }

  const fallbackExam: ExamKey =
    examLower === "celpip"
      ? "celpip"
      : examLower === "tcf"
      ? "tcf"
      : examLower === "tef"
      ? "tef"
      : "pte";
  const fallbackSkill: SkillKey = ["speaking", "writing", "reading", "listening"].includes(
    skillLower
  )
    ? (skillLower as SkillKey)
    : "reading";
  return { exam_type: fallbackExam, skill: fallbackSkill, task_code: sec };
}

function normalizeDifficulty(d?: string | null): Difficulty {
  const lower = (d || "").toLowerCase().trim();
  if (lower === "easy") return "Easy";
  if (lower === "hard") return "Hard";
  return "Medium";
}

function buildReorderItems(
  options: string[],
  answerKey: unknown
): string[] | undefined {
  if (!Array.isArray(answerKey) || options.length === 0) return undefined;
  const letterToIdx = new Map<string, number>();
  options.forEach((opt, i) => {
    const m = String(opt).trim().match(/^([A-Za-z])[)\].:\s]/);
    if (m) {
      letterToIdx.set(m[1].toUpperCase(), i);
    } else {
      letterToIdx.set(String.fromCharCode(65 + i), i);
    }
  });
  const ordered: string[] = [];
  for (const token of answerKey) {
    const key = String(token).trim().toUpperCase();
    const idx = letterToIdx.get(key);
    if (idx !== undefined && options[idx]) {
      ordered.push(options[idx]);
    }
  }
  return ordered.length === options.length ? ordered : undefined;
}

export function mapCrawlerRowToExamQuestion(
  row: CrawlerQuestionRow,
  mediaUrls?: { imageUrl?: string | null; audioUrl?: string | null },
  overrides?: {
    status?: QuestionStatus;
    title?: string;
    prompt_text?: string;
    task_code?: string;
    sample_answer?: string;
    explanation_fa?: string;
  }
): ExamQuestion & { audit_notes: string } {
  const tags = safeJsonParse<string[]>(row.tags_json) || [];
  const rawOptions = safeJsonParse<unknown>(row.options_json);
  const rawAnswerKey = safeJsonParse<unknown>(row.answer_key_json);
  const mapped = mapCrawlerSection(
    row.exam_type,
    row.skill,
    row.section,
    tags,
    row.difficulty
  );

  const taskCode = overrides?.task_code?.trim() || mapped.task_code;
  const taskDef = findTask(taskCode);
  const canonicalId = makeCrawlerQuestionId(row);
  const title = (overrides?.title || row.title || taskDef?.title || "Crawler Question").trim();
  const promptText = (overrides?.prompt_text ?? row.prompt_text ?? "").trim();

  const content: QuestionContent = {
    prompt_text: promptText,
  };

  // Populate passage_text for reading, RA, SWT, FIB, HIW tasks
  const passageTasks = new Set([
    "ra",
    "swt",
    "fib_rw",
    "fib_r",
    "fib_l",
    "hiw",
    "mcm_r",
    "mcs_r",
    "celpip_r1",
    "celpip_r2",
    "celpip_r3",
    "celpip_r4",
  ]);
  if (
    passageTasks.has(taskCode) ||
    mapped.skill === "reading"
  ) {
    if (promptText) {
      content.passage_text = promptText;
    }
  }

  if (row.transcript && row.transcript.trim()) {
    content.audio_script = row.transcript.trim();
  }

  const resolvedImg = mediaUrls?.imageUrl || row.image_source_url || undefined;
  const resolvedAud = mediaUrls?.audioUrl || row.audio_source_url || undefined;
  if (resolvedImg) content.image_url = resolvedImg;
  if (resolvedAud) content.audio_url = resolvedAud;

  // Map options & structural fields (FIB dropdowns, CELPIP multi-Q MCQ, RO paragraphs, plain options)
  if (Array.isArray(rawOptions) && rawOptions.length > 0) {
    const first = rawOptions[0];
    if (
      first &&
      typeof first === "object" &&
      "blank" in first &&
      "choices" in first
    ) {
      const answersArr = Array.isArray(rawAnswerKey) ? rawAnswerKey : [];
      const gaps: DropdownGap[] = (rawOptions as { blank: number; choices: string[] }[]).map(
        (g, idx) => ({
          index: typeof g.blank === "number" ? g.blank : idx + 1,
          options: Array.isArray(g.choices) ? g.choices.map(String) : [],
          answer: answersArr[idx] !== undefined ? String(answersArr[idx]) : "",
        })
      );
      content.dropdown_gaps = gaps;
    } else if (
      first &&
      typeof first === "object" &&
      "question" in first &&
      "choices" in first
    ) {
      const answersArr = Array.isArray(rawAnswerKey) ? rawAnswerKey : [];
      const mcqItems: McqItem[] = (rawOptions as { question: number; choices: string[] }[]).map(
        (qItem, idx) => ({
          prompt: `Question ${qItem.question ?? idx + 1}`,
          options: Array.isArray(qItem.choices) ? qItem.choices.map(String) : [],
          correct_answer:
            answersArr[idx] !== undefined ? String(answersArr[idx]) : "",
        })
      );
      content.mcq_items = mcqItems;
    } else {
      const strOpts = rawOptions.map(String);
      content.options = strOpts;
      if (taskCode === "ro") {
        const reordered = buildReorderItems(strOpts, rawAnswerKey);
        if (reordered) content.reorder_items = reordered;
      }
    }
  }

  // Answer key vs Sample answer mapping
  const isOpenSpeakingOrWriting =
    mapped.skill === "writing" ||
    (mapped.skill === "speaking" && taskCode !== "asq");

  if (overrides?.sample_answer?.trim()) {
    content.sample_answer = overrides.sample_answer.trim();
  }

  if (rawAnswerKey !== null && rawAnswerKey !== undefined) {
    if (Array.isArray(rawAnswerKey)) {
      content.correct_answer = rawAnswerKey.map(String);
    } else if (typeof rawAnswerKey === "string") {
      const cleanAns = rawAnswerKey.trim();
      if (cleanAns) {
        if (isOpenSpeakingOrWriting && cleanAns.length > 15) {
          if (!content.sample_answer) content.sample_answer = cleanAns;
        } else {
          content.correct_answer = cleanAns;
        }
      }
    } else if (typeof rawAnswerKey === "object") {
      content.correct_answer = JSON.stringify(rawAnswerKey);
    } else {
      content.correct_answer = String(rawAnswerKey);
    }
  }

  const explanationText = (overrides?.explanation_fa ?? row.explanation ?? "").trim();
  if (explanationText) {
    content.explanation_fa = explanationText;
  }

  // Store provenance inside content.crawler_meta since Supabase exam_questions does not have a top-level metadata column
  (content as Record<string, unknown>).crawler_meta = {
    crawler_row_id: row.id,
    content_hash: row.content_hash,
    raw_exam_type: row.exam_type,
    raw_section: row.section,
    source_name: row.source_name,
    source_url: row.source_url,
    validity: row.validity,
    tags,
  };

  const isPte = mapped.exam_type === "pte";
  const rawValidity = String(row.validity || "").toLowerCase().trim();
  const numericScore =
    typeof row.validity_score === "number" && Number.isFinite(row.validity_score)
      ? row.validity_score
      : null;
  const isExplicitlyVerified =
    rawValidity === "official_verified" || rawValidity === "verified";
  const isHighEnoughScore = numericScore !== null && numericScore >= 75;
  const isOfficial =
    Boolean(row.appeared_in_official_exam) || rawValidity === "official_verified";

  const curationTier: CurationTier =
    isOfficial && isHighEnoughScore
      ? "Official Replica"
      : row.exam_probability === "high"
      ? "Predicted"
      : "Standard";

  const isPrediction = isPte
    ? Boolean(
        row.exam_probability === "high" ||
          row.frequency_tier === "high" ||
          (isOfficial && isHighEnoughScore)
      )
    : false;

  // Only publish automatically when validity is explicitly verified AND score >= 75
  const autoStatus: QuestionStatus =
    isExplicitlyVerified && isHighEnoughScore ? "published" : "quarantined";
  const status: QuestionStatus = overrides?.status || autoStatus;

  const scoreLabel = numericScore !== null ? String(numericScore) : "نامشخص";
  const auditNotes =
    status === "quarantined"
      ? `نیازمند بررسی (${row.source_name || "Crawler"} • وضعیت: ${rawValidity || "نامشخص"} • امتیاز: ${scoreLabel})`
      : `تایید شده از مخزن pteCrawler (${row.source_name || "Crawler"} • وضعیت: ${rawValidity} • امتیاز: ${scoreLabel})`;

  // Safely pass through newer SQLite columns when present
  const contentAny = content as Record<string, unknown>;
  if (typeof row.instruction_text === "string" && row.instruction_text.trim()) {
    contentAny.instruction_text = row.instruction_text.trim();
  }
  if (typeof row.passage_text === "string" && row.passage_text.trim()) {
    contentAny.passage_text = contentAny.passage_text || row.passage_text.trim();
  }
  if (typeof row.prompt_html === "string" && row.prompt_html.trim()) {
    contentAny.prompt_html = row.prompt_html.trim();
  }
  if (typeof row.format_meta_json === "string" && row.format_meta_json.trim()) {
    const parsedFormatMeta = safeJsonParse<Record<string, unknown>>(row.format_meta_json);
    if (parsedFormatMeta) {
      contentAny.format_meta = parsedFormatMeta;
    }
  }
  if (typeof row.passage_audio_path === "string" && row.passage_audio_path.trim()) {
    contentAny.passage_audio_path = row.passage_audio_path.trim();
  }
  if (typeof row.video_path === "string" && row.video_path.trim()) {
    contentAny.video_path = row.video_path.trim();
  }

  return {
    id: canonicalId,
    exam_type: mapped.exam_type,
    skill: mapped.skill,
    task_code: taskCode,
    task_title: taskDef?.title || row.section,
    question_number: `#CR-${row.id}`,
    title,
    difficulty: normalizeDifficulty(row.difficulty),
    is_prediction: isPrediction,
    status,
    curation_tier: curationTier,
    quality_score: numericScore ?? 0,
    audit_notes: auditNotes,
    content,
    prep_seconds: taskDef?.prep,
    duration_seconds: taskDef?.duration,
    min_words: taskDef?.min,
    max_words: taskDef?.max,
  };
}

function toCrawlerQueueDTO(row: CrawlerQuestionRow): CrawlerQueueItemDTO {
  const tags = safeJsonParse<string[]>(row.tags_json) || [];
  const options = safeJsonParse<unknown>(row.options_json);
  const answerKey = safeJsonParse<unknown>(row.answer_key_json);
  const mapped = mapCrawlerSection(
    row.exam_type,
    row.skill,
    row.section,
    tags,
    row.difficulty
  );
  const taskDef = findTask(mapped.task_code);
  const isOpen =
    mapped.skill === "writing" ||
    (mapped.skill === "speaking" && mapped.task_code !== "asq");

  let sampleAnswer: string | undefined;
  if (typeof answerKey === "string" && isOpen && answerKey.trim().length > 15) {
    sampleAnswer = answerKey.trim();
  }

  const previewImg =
    row.image_path && row.image_path.trim()
      ? `/api/admin/crawler-media?path=${encodeURIComponent(row.image_path.trim())}`
      : row.image_source_url || null;
  const previewAud =
    row.audio_path && row.audio_path.trim()
      ? `/api/admin/crawler-media?path=${encodeURIComponent(row.audio_path.trim())}`
      : row.audio_source_url || null;

  return {
    id: makeCrawlerQuestionId(row),
    crawler_row_id: row.id,
    content_hash: row.content_hash,
    exam: mapped.exam_type,
    raw_exam_type: row.exam_type,
    skill: mapped.skill,
    task_id: mapped.task_code,
    raw_section: row.section,
    title: row.title,
    prompt_text: row.prompt_text || "",
    transcript: row.transcript || undefined,
    options: options ?? undefined,
    answer_key: answerKey ?? undefined,
    explanation: row.explanation || undefined,
    media_type: row.media_type || "text",
    image_path: row.image_path,
    audio_path: row.audio_path,
    preview_image_url: previewImg,
    preview_audio_url: previewAud,
    sample_answer: sampleAnswer,
    prep_time_seconds: taskDef?.prep,
    response_time_seconds: taskDef?.duration,
    validity: row.validity || "needs_review",
    validity_score: typeof row.validity_score === "number" ? row.validity_score : 0,
    appeared_in_official_exam: Boolean(row.appeared_in_official_exam),
    difficulty: normalizeDifficulty(row.difficulty),
    source_name: row.source_name || "Unknown",
    source_url: row.source_url,
    tags,
    extracted_at: row.created_at,
  };
}

function buildSqlFilterClause(params: CrawlerQueryParams): {
  whereSql: string;
  sqlParams: (string | number)[];
} {
  const clauses: string[] = [];
  const sqlParams: (string | number)[] = [];

  const examFilter = (params.exam || "").toLowerCase().trim();
  if (examFilter && examFilter !== "all") {
    const dbExam =
      examFilter === "pte" || examFilter === "pte-core"
        ? "pte_core"
        : examFilter === "tcf-canada"
        ? "tcf"
        : examFilter === "tef-canada"
        ? "tef"
        : examFilter;
    clauses.push("exam_type = ?");
    sqlParams.push(dbExam);
  }

  const skillFilter = (params.skill || "").toLowerCase().trim();
  if (skillFilter && skillFilter !== "all") {
    clauses.push("skill = ?");
    sqlParams.push(skillFilter);
  }

  const sectionFilter = (params.section || "").toLowerCase().trim();
  if (sectionFilter && sectionFilter !== "all") {
    clauses.push("section = ?");
    sqlParams.push(sectionFilter);
  }

  const mediaFilter = (params.media || "").toLowerCase().trim();
  if (mediaFilter === "image") {
    clauses.push("(image_path IS NOT NULL AND image_path != '')");
  } else if (mediaFilter === "audio") {
    clauses.push("(audio_path IS NOT NULL AND audio_path != '')");
  } else if (mediaFilter === "has_media") {
    clauses.push(
      "((image_path IS NOT NULL AND image_path != '') OR (audio_path IS NOT NULL AND audio_path != ''))"
    );
  }

  const validityFilter = (params.validity || "").toLowerCase().trim();
  if (validityFilter === "official_verified") {
    clauses.push("(validity = 'official_verified' OR appeared_in_official_exam = 1)");
  } else if (validityFilter === "high_standard") {
    clauses.push("validity_score >= 85");
  }

  const q = (params.search || "").trim();
  if (q) {
    const like = `%${q}%`;
    clauses.push(
      "(title LIKE ? OR prompt_text LIKE ? OR section LIKE ? OR source_name LIKE ?)"
    );
    sqlParams.push(like, like, like, like);
  }

  return {
    whereSql: clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "",
    sqlParams,
  };
}

export function queryCrawlerQueue(params: CrawlerQueryParams): CrawlerQueryResult {
  const db = openCrawlerDb();
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize) || 20));
  const excluded = params.excludedIds || new Set<string>();

  if (!db) {
    return {
      total: 0,
      page,
      pageSize,
      totalPages: 0,
      statsByExam: {},
      items: [],
    };
  }

  try {
    // Overall counts per exam excluding already published/discarded items
    const statsByExam: Record<string, number> = {
      celpip: 0,
      pte: 0,
      tcf: 0,
      tef: 0,
    };
    const allHashes = db
      .prepare("SELECT exam_type, content_hash, id FROM questions")
      .all() as { exam_type: string; content_hash: string; id: number }[];

    for (const r of allHashes) {
      const cid = makeCrawlerQuestionId(r);
      if (excluded.has(cid)) continue;
      const exKey = r.exam_type === "pte_core" ? "pte" : r.exam_type;
      if (exKey in statsByExam) statsByExam[exKey]++;
    }

    const { whereSql, sqlParams } = buildSqlFilterClause(params);
    const matchingRows = db
      .prepare(
        `SELECT * FROM questions ${whereSql} ORDER BY appeared_in_official_exam DESC, validity_score DESC, id DESC`
      )
      .all(...sqlParams) as CrawlerQuestionRow[];

    const stagedRows = matchingRows.filter(
      (r) => !excluded.has(makeCrawlerQuestionId(r))
    );

    const total = stagedRows.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * pageSize;
    const pageSlice = stagedRows.slice(startIdx, startIdx + pageSize);

    return {
      total,
      page: safePage,
      pageSize,
      totalPages,
      statsByExam,
      items: pageSlice.map(toCrawlerQueueDTO),
    };
  } finally {
    db.close();
  }
}

export function getCrawlerRowByCanonicalId(
  canonicalId: string
): CrawlerQuestionRow | null {
  const db = openCrawlerDb();
  if (!db) return null;
  try {
    if (canonicalId.startsWith("crawler_row_")) {
      const rowId = parseInt(canonicalId.replace("crawler_row_", ""), 10);
      if (!isNaN(rowId)) {
        return (
          (db.prepare("SELECT * FROM questions WHERE id = ?").get(rowId) as
            | CrawlerQuestionRow
            | undefined) || null
        );
      }
      return null;
    }

    if (canonicalId.startsWith("crawler_")) {
      const hashPrefix = canonicalId.replace("crawler_", "").trim();
      if (!hashPrefix) return null;
      return (
        (db
          .prepare("SELECT * FROM questions WHERE content_hash LIKE ? LIMIT 1")
          .get(`${hashPrefix}%`) as CrawlerQuestionRow | undefined) || null
      );
    }

    return null;
  } finally {
    db.close();
  }
}

export function getCrawlerRowsByCanonicalIds(
  canonicalIds: string[]
): Map<string, CrawlerQuestionRow> {
  const result = new Map<string, CrawlerQuestionRow>();
  if (!canonicalIds.length) return result;
  const db = openCrawlerDb();
  if (!db) return result;

  try {
    const stmtHash = db.prepare(
      "SELECT * FROM questions WHERE content_hash LIKE ? LIMIT 1"
    );
    const stmtRow = db.prepare("SELECT * FROM questions WHERE id = ?");

    for (const cid of canonicalIds) {
      let row: CrawlerQuestionRow | undefined;
      if (cid.startsWith("crawler_row_")) {
        const rowId = parseInt(cid.replace("crawler_row_", ""), 10);
        if (!isNaN(rowId)) {
          row = stmtRow.get(rowId) as CrawlerQuestionRow | undefined;
        }
      } else if (cid.startsWith("crawler_")) {
        const hashPrefix = cid.replace("crawler_", "").trim();
        if (hashPrefix) {
          row = stmtHash.get(`${hashPrefix}%`) as CrawlerQuestionRow | undefined;
        }
      }
      if (row) result.set(cid, row);
    }
    return result;
  } finally {
    db.close();
  }
}

export function getMimeTypeForFile(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".png":
      return "image/png";
    case ".svg":
      return "image/svg+xml";
    case ".webp":
      return "image/webp";
    case ".gif":
      return "image/gif";
    case ".mp3":
      return "audio/mpeg";
    case ".wav":
      return "audio/wav";
    case ".m4a":
      return "audio/mp4";
    case ".ogg":
      return "audio/ogg";
    case ".webm":
      return "audio/webm";
    default:
      return "application/octet-stream";
  }
}

export function resolveCrawlerMediaFile(relPath: string): string | null {
  if (!relPath || typeof relPath !== "string") return null;
  let cleaned = relPath.trim().replace(/\\/g, "/");
  cleaned = cleaned.replace(/^\/+/, "");
  if (cleaned.startsWith("media/")) {
    cleaned = cleaned.slice("media/".length);
  }
  if (!cleaned || cleaned.includes("..")) return null;

  const mediaRoot = path.resolve(CRAWLER_MEDIA_DIR);
  const resolved = path.resolve(mediaRoot, cleaned);
  if (!resolved.startsWith(mediaRoot + path.sep)) {
    return null;
  }
  if (!fs.existsSync(resolved)) return null;
  const stat = fs.statSync(resolved);
  if (!stat.isFile()) return null;
  return resolved;
}

export async function publishCrawlerMediaFile(
  relPath: string | null | undefined,
  examType: ExamKey,
  taskCode: string,
  supabase: SupabaseClient | null
): Promise<{ url: string | null; storageTarget: "supabase" | "local" | "none" }> {
  if (!relPath) return { url: null, storageTarget: "none" };
  const localFile = resolveCrawlerMediaFile(relPath);
  if (!localFile) return { url: null, storageTarget: "none" };

  const safeExam = examType.replace(/[^a-z0-9_-]/gi, "_");
  const safeTask = taskCode.replace(/[^a-z0-9_-]/gi, "_");
  const baseName = path.basename(localFile);
  const storageKey = `crawler/${safeExam}/${safeTask}/${baseName}`;
  const mimeType = getMimeTypeForFile(localFile);
  const fileBuffer = fs.readFileSync(localFile);

  if (supabase) {
    const candidateBuckets = ["exam-media", "audio-responses"];
    for (const bucket of candidateBuckets) {
      try {
        const { error: upErr } = await supabase.storage
          .from(bucket)
          .upload(storageKey, fileBuffer, {
            contentType: mimeType,
            upsert: true,
          });
        if (!upErr) {
          const { data: pubData } = supabase.storage
            .from(bucket)
            .getPublicUrl(storageKey);
          if (pubData?.publicUrl) {
            return { url: pubData.publicUrl, storageTarget: "supabase" };
          }
        }
      } catch {
        // Fallback to next bucket or local public copy
      }
    }
  }

  // Tier 2 Fallback: Copy into public/crawler-media/<exam>/<task>/<file>
  const publicDir = path.join(
    process.cwd(),
    "public",
    "crawler-media",
    safeExam,
    safeTask
  );
  fs.mkdirSync(publicDir, { recursive: true });
  const destPath = path.join(publicDir, baseName);
  if (!fs.existsSync(destPath)) {
    fs.copyFileSync(localFile, destPath);
  }
  return {
    url: `/crawler-media/${safeExam}/${safeTask}/${baseName}`,
    storageTarget: "local",
  };
}