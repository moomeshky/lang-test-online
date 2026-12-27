import type { CompareOptionCard } from "@/lib/speakingQuestionsData";
import type { ListeningAudioSegment } from "@/lib/questionsRepo";

export interface MockListeningItem {
  id: string;
  prompt: string;
  options: string[];
  option_images?: string[];
  question_audio_url?: string;
  question_transcript?: string;
  segment_index?: number;
  correct_index: number;
}

export interface MockListeningPart {
  part_number: number; // 1..6
  section: string; // celpip_l_part1..6
  title: string;
  topic_title: string;
  duration_seconds: number;
  audio_only_questions: boolean;
  audio_url?: string;
  video_url?: string;
  image_url?: string;
  context_intro?: string;
  audio_segments?: ListeningAudioSegment[];
  transcript?: string;
  items: MockListeningItem[];
}

export interface MockReadingItem {
  id: string;
  number: number;
  prompt: string;
  options: string[];
  correct_index: number | null; // null if source was truncated
}

export interface MockReadingPart {
  part_number: number; // 1..4
  section: string; // celpip_r_part1..4
  title: string;
  duration_seconds: number;
  passage_text: string;
  secondary_passage?: string;
  inline_cloze_text?: string;
  image_url?: string;
  items: MockReadingItem[];
}

export interface MockWritingTask {
  task_number: number; // 1..2
  section: string; // celpip_w_task1..2
  title: string;
  duration_seconds: number;
  min_words: number;
  max_words: number;
  prompt_text: string;
  email_bullets?: string[];
  email_tone?: "formal" | "informal";
  email_recipient?: string;
  option_a?: string;
  option_b?: string;
  sample_answer?: string;
}

export interface MockSpeakingTask {
  task_number: number; // 1..8
  section: string; // celpip_s_task1..8
  title: string;
  prep_seconds: number;
  duration_seconds: number;
  prompt_text: string;
  image_url?: string;
  compare_options?: CompareOptionCard[];
  compare_counter_option?: CompareOptionCard;
  compare_step1_prompt?: string;
  compare_step2_prompt?: string;
}

export interface CelpipMockTest {
  slug: string; // e.g. "mock-01"
  set_number?: number; // 1..14
  variant?: "A" | "B";
  title: string; // "CELPIP Mock Test 1"
  source_title?: string;
  duration_minutes: number;
  listening: MockListeningPart[];
  reading: MockReadingPart[];
  writing: MockWritingTask[];
  speaking: MockSpeakingTask[];
}

export interface CelpipMockSummary {
  slug: string;
  mock_number?: number;
  set_number?: number;
  variant?: "A" | "B";
  title: string;
  duration_minutes: number;
  counts: {
    listening_parts: number;
    listening_questions: number;
    reading_parts: number;
    reading_questions: number;
    writing_tasks: number;
    speaking_tasks: number;
  };
}

export interface MockSkillRubricItem {
  criterion: string;
  score: number;
  max_score: number;
  feedback: string;
}

export interface MockWritingTaskScore {
  overall_score: number; // 1..12
  estimated_clb?: string;
  sub_scores?: MockSkillRubricItem[];
  feedback?: string;
  strengths?: string[];
  improvements?: string[];
}

export interface MockSpeakingTaskScore {
  overall_score: number; // 1..12
  estimated_clb?: string;
  transcript?: string;
  wpm?: number;
  pause_count?: number;
  sub_scores?: MockSkillRubricItem[];
  feedback?: string;
  strengths?: string[];
  improvements?: string[];
}

export interface MockAttemptRecord {
  slug: string;
  completed_at: string;
  mode: "practice" | "simulator";
  listening_correct: number;
  listening_total: number;
  listening_clb: number;
  reading_correct: number;
  reading_total: number;
  reading_clb: number;
  writing_words: [number, number];
  writing_clb?: number | null;
  writing_scores?: {
    w1?: MockWritingTaskScore | null;
    w2?: MockWritingTaskScore | null;
  };
  speaking_recorded: number;
  speaking_total: number;
  speaking_clb?: number | null;
  speaking_scores?: Record<string, MockSpeakingTaskScore>;
  average_objective_clb: number;
  overall_clb?: number | null;
  lowest_clb?: number | null;
  lowest_skill?: "listening" | "reading" | "writing" | "speaking" | null;
  supabase_submission_id?: string | null;
}

const STORAGE_KEY = "celpip_mock_progress_v1";
const CHECKPOINT_STORAGE_KEY = "celpip_mock_in_progress_v1";

/**
 * Resolves a canonical 1-based mock number from either `mock-XX` or legacy `set-XX-a`/`set-XX-b` slugs.
 * Examples: set-01-a -> 1, set-01-b -> 2, set-02-a -> 3, set-07-b -> 14, mock-28 -> 28.
 */
export function resolveCelpipMockNumberFromSlug(slug?: string | null): number | null {
  const s = String(slug || "").trim();
  if (!s) return null;
  const mockMatch = s.match(/^mock[-_]?0*(\d+)$/i);
  if (mockMatch) {
    const n = Number(mockMatch[1]);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  const setMatch = s.match(/^set[-_]?0*(\d+)[-_]?([ab])$/i);
  if (setMatch) {
    const setNum = Number(setMatch[1]);
    if (!Number.isFinite(setNum) || setNum <= 0) return null;
    return setNum * 2 - (setMatch[2].toLowerCase() === "a" ? 1 : 0);
  }
  return null;
}

export function normalizeCelpipMockSlug(slug?: string | null): string {
  const n = resolveCelpipMockNumberFromSlug(slug);
  if (n !== null) return `mock-${String(n).padStart(2, "0")}`;
  return String(slug || "").trim();
}

export interface MockInProgressCheckpoint {
  slug: string;
  stepIdx: number;
  stepLabel: string;
  stepTimerLeft: number;
  listeningAnswers: Record<string, Record<string, number>>;
  readingAnswers: Record<string, Record<string, number>>;
  writingTexts: Record<string, string>;
  writingSurveyChoice: "A" | "B" | null;
  savedAt: string;
}

export function getCelpipMockCheckpointMap(): Record<string, MockInProgressCheckpoint> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(CHECKPOINT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function getCelpipMockCheckpoint(slug: string): MockInProgressCheckpoint | null {
  const map = getCelpipMockCheckpointMap();
  return map[slug] || null;
}

export function saveCelpipMockCheckpoint(
  slug: string,
  checkpoint: MockInProgressCheckpoint
): void {
  if (typeof window === "undefined") return;
  try {
    const map = getCelpipMockCheckpointMap();
    map[slug] = checkpoint;
    localStorage.setItem(CHECKPOINT_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent("celpip_mock_updated", { detail: { slug } }));
  } catch {
    // ignore storage quota errors
  }
}

export function clearCelpipMockCheckpoint(slug: string): void {
  if (typeof window === "undefined") return;
  try {
    const map = getCelpipMockCheckpointMap();
    if (slug in map) {
      delete map[slug];
      localStorage.setItem(CHECKPOINT_STORAGE_KEY, JSON.stringify(map));
      window.dispatchEvent(new CustomEvent("celpip_mock_updated", { detail: { slug } }));
    }
  } catch {
    // ignore storage errors
  }
}

export function estimateCelpipClb(correct: number, total: number): number {
  if (!total || total <= 0) return 4;
  const pct = (correct / total) * 100;
  if (pct >= 94) return 12;
  if (pct >= 88) return 11;
  if (pct >= 82) return 10;
  if (pct >= 75) return 9;
  if (pct >= 67) return 8;
  if (pct >= 58) return 7;
  if (pct >= 48) return 6;
  if (pct >= 36) return 5;
  return 4;
}

export function getCelpipMockProgressMap(): Record<string, MockAttemptRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCelpipMockAttempt(slug: string, record: MockAttemptRecord): void {
  if (typeof window === "undefined") return;
  try {
    const map = getCelpipMockProgressMap();
    const prev = map[slug];
    const bestObj = prev
      ? Math.max(record.average_objective_clb, prev.average_objective_clb)
      : record.average_objective_clb;
    map[slug] = {
      ...(prev || {}),
      ...record,
      average_objective_clb: bestObj,
      writing_scores: record.writing_scores ?? prev?.writing_scores,
      speaking_scores: record.speaking_scores ?? prev?.speaking_scores,
      supabase_submission_id:
        record.supabase_submission_id ?? prev?.supabase_submission_id ?? null,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent("celpip_mock_updated", { detail: { slug } }));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Persists a completed CELPIP full-mock attempt (and subsequent W/S AI grade updates)
 * into Supabase `practice_submissions` for authenticated users without requiring schema changes.
 */
export async function persistCelpipMockAttemptToSupabase(
  record: MockAttemptRecord,
  mockTitle: string,
  existingSubmissionId?: string | null
): Promise<string | null> {
  if (typeof window === "undefined") return existingSubmissionId ?? null;
  try {
    const { getSupabaseClient } = await import("@/lib/supabase");
    const supabase = getSupabaseClient();
    if (!supabase) return existingSubmissionId ?? null;

    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) return existingSubmissionId ?? null;

    const overallVal = record.overall_clb ?? record.average_objective_clb;
    const benchmarkLabel = `CLB ${overallVal}${record.lowest_clb ? ` (Min: CLB ${record.lowest_clb})` : ""}`;
    const subScores = [
      {
        criterion: "Listening",
        score: record.listening_clb,
        max_score: 12,
        feedback: `${record.listening_correct}/${record.listening_total}`,
      },
      {
        criterion: "Reading",
        score: record.reading_clb,
        max_score: 12,
        feedback: `${record.reading_correct}/${record.reading_total}`,
      },
      ...(typeof record.writing_clb === "number"
        ? [{ criterion: "Writing", score: record.writing_clb, max_score: 12, feedback: "AI Estimate" }]
        : []),
      ...(typeof record.speaking_clb === "number"
        ? [{ criterion: "Speaking", score: record.speaking_clb, max_score: 12, feedback: "AI Estimate" }]
        : []),
    ];

    const summaryText = `L: ${record.listening_correct}/${record.listening_total} (CLB ${record.listening_clb}) | R: ${record.reading_correct}/${record.reading_total} (CLB ${record.reading_clb}) | W: ${record.writing_clb ?? "pending"} | S: ${record.speaking_clb ?? "pending"}`;

    const feedbackPayload = {
      kind: "celpip_full_mock",
      question_id: record.slug,
      mock_attempt: record,
    };

    if (existingSubmissionId) {
      const { error } = await supabase
        .from("practice_submissions")
        .update({
          user_response_text: summaryText,
          overall_score: overallVal,
          benchmark_level: benchmarkLabel,
          sub_scores: subScores,
          feedback_data: feedbackPayload,
        })
        .eq("id", existingSubmissionId)
        .eq("user_id", userId);
      if (!error) return existingSubmissionId;
    }

    const insertPayload: Record<string, any> = {
      user_id: userId,
      exam: "celpip",
      skill: "listening",
      task_id: "celpip_full_mock",
      question_id: record.slug,
      prompt_text: mockTitle || record.slug,
      user_response_text: summaryText,
      overall_score: overallVal,
      benchmark_level: benchmarkLabel,
      sub_scores: subScores,
      feedback_data: feedbackPayload,
    };

    let { data, error } = await supabase
      .from("practice_submissions")
      .insert(insertPayload)
      .select("id")
      .single();

    if (
      error &&
      error.message &&
      (error.message.toLowerCase().includes("question_id") ||
        error.message.toLowerCase().includes("uuid") ||
        error.code === "22P02" ||
        error.code === "42703")
    ) {
      const fallbackPayload = { ...insertPayload };
      delete fallbackPayload.question_id;
      const retry = await supabase
        .from("practice_submissions")
        .insert(fallbackPayload)
        .select("id")
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error || !data?.id) return existingSubmissionId ?? null;
    return String(data.id);
  } catch {
    return existingSubmissionId ?? null;
  }
}

/**
 * Fetches completed CELPIP full-mock attempts from Supabase `practice_submissions`
 * for the currently authenticated user (newest first). Returns [] for guests or on error.
 */
export async function fetchCelpipMockHistoryFromSupabase(): Promise<
  Array<MockAttemptRecord & { mock_title?: string; source: "supabase" }>
> {
  if (typeof window === "undefined") return [];
  try {
    const { getSupabaseClient } = await import("@/lib/supabase");
    const supabase = getSupabaseClient();
    if (!supabase) return [];

    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) return [];

    const { data, error } = await supabase
      .from("practice_submissions")
      .select("id, question_id, prompt_text, overall_score, feedback_data, created_at")
      .eq("user_id", userId)
      .eq("task_id", "celpip_full_mock")
      .order("created_at", { ascending: false })
      .limit(30);

    if (error || !Array.isArray(data)) return [];

    const out: Array<MockAttemptRecord & { mock_title?: string; source: "supabase" }> = [];
    for (const row of data) {
      const fb = (row.feedback_data || {}) as Record<string, any>;
      const attempt = fb.mock_attempt as MockAttemptRecord | undefined;
      if (!attempt || !attempt.slug) continue;
      out.push({
        ...attempt,
        completed_at: attempt.completed_at || row.created_at || new Date().toISOString(),
        supabase_submission_id: String(row.id),
        mock_title: String(row.prompt_text || "").trim() || undefined,
        source: "supabase",
      });
    }
    return out;
  } catch {
    return [];
  }
}
