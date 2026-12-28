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

export function isEmptyZeroMockAttempt(rec?: MockAttemptRecord | null): boolean {
  if (!rec) return true;
  const w0 = Array.isArray(rec.writing_words) ? Number(rec.writing_words[0] || 0) : 0;
  const w1 = Array.isArray(rec.writing_words) ? Number(rec.writing_words[1] || 0) : 0;
  return (
    Number(rec.listening_correct || 0) === 0 &&
    Number(rec.reading_correct || 0) === 0 &&
    Number(rec.speaking_recorded || 0) === 0 &&
    w0 === 0 &&
    w1 === 0 &&
    typeof rec.writing_clb !== "number" &&
    typeof rec.speaking_clb !== "number"
  );
}

export function getMockAttemptScoredSkillCount(rec?: MockAttemptRecord | null): number {
  if (!rec || isEmptyZeroMockAttempt(rec)) return 0;
  let count = 0;
  if (Number(rec.listening_correct || 0) > 0 || Number(rec.listening_clb || 0) > 2) count++;
  if (Number(rec.reading_correct || 0) > 0 || Number(rec.reading_clb || 0) > 2) count++;
  if (typeof rec.writing_clb === "number" && Number.isFinite(rec.writing_clb)) count++;
  if (typeof rec.speaking_clb === "number" && Number.isFinite(rec.speaking_clb)) count++;
  return count;
}

/**
 * Picks the richer / more complete mock attempt when deduplicating records for the same mock slug.
 * Guarantees an empty 0/38 (CLB 2) record NEVER beats a real scored attempt, and a record with
 * more graded skills (e.g. L+R+W+S) wins over a partial (L+R only) record.
 */
export function pickBetterMockAttempt<T extends MockAttemptRecord>(a: T, b: T): T {
  const aEmpty = isEmptyZeroMockAttempt(a);
  const bEmpty = isEmptyZeroMockAttempt(b);
  if (aEmpty && !bEmpty) return b;
  if (bEmpty && !aEmpty) return a;

  const aSkills = getMockAttemptScoredSkillCount(a);
  const bSkills = getMockAttemptScoredSkillCount(b);
  if (bSkills !== aSkills) return bSkills > aSkills ? b : a;

  const aActivity =
    Number(a.listening_correct || 0) +
    Number(a.reading_correct || 0) +
    Number(a.speaking_recorded || 0);
  const bActivity =
    Number(b.listening_correct || 0) +
    Number(b.reading_correct || 0) +
    Number(b.speaking_recorded || 0);
  if (aActivity === 0 && bActivity > 0) return b;
  if (bActivity === 0 && aActivity > 0) return a;

  const aTime = Date.parse(a.completed_at || "") || 0;
  const bTime = Date.parse(b.completed_at || "") || 0;
  return bTime >= aTime ? b : a;
}

export function saveCelpipMockAttempt(slug: string, record: MockAttemptRecord): void {
  if (typeof window === "undefined") return;
  try {
    const map = getCelpipMockProgressMap();
    const canonical = normalizeCelpipMockSlug(slug);
    const prev = map[canonical] || map[slug];

    // Never overwrite a real scored attempt with an empty 0/38 (CLB 2) record
    if (prev && !isEmptyZeroMockAttempt(prev) && isEmptyZeroMockAttempt(record)) {
      return;
    }

    const bestObj = prev
      ? Math.max(record.average_objective_clb, prev.average_objective_clb)
      : record.average_objective_clb;

    const merged: MockAttemptRecord = {
      ...(prev || {}),
      ...record,
      slug: canonical,
      average_objective_clb: bestObj,
      writing_clb:
        typeof record.writing_clb === "number"
          ? record.writing_clb
          : prev?.writing_clb ?? null,
      writing_scores: record.writing_scores ?? prev?.writing_scores,
      speaking_clb:
        typeof record.speaking_clb === "number"
          ? record.speaking_clb
          : prev?.speaking_clb ?? null,
      speaking_scores: record.speaking_scores ?? prev?.speaking_scores,
      supabase_submission_id:
        record.supabase_submission_id ?? prev?.supabase_submission_id ?? null,
    };

    map[canonical] = merged;
    if (slug !== canonical && slug in map) {
      delete map[slug];
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent("celpip_mock_updated", { detail: { slug: canonical } }));
  } catch (err) {
    console.error("[CELPIP Mock] Failed to save mock attempt to localStorage:", err);
  }
}

export interface PersistMockResult {
  ok: boolean;
  submissionId: string | null;
  guest?: boolean;
  skippedEmpty?: boolean;
  error?: string;
}

/**
 * Persists a completed CELPIP full-mock attempt (and subsequent W/S AI grade updates)
 * into Supabase `practice_submissions` for authenticated users without requiring schema changes.
 * Falls back to INSERT if UPDATE is blocked by RLS (0 rows updated or permission error).
 */
export async function persistCelpipMockAttemptToSupabase(
  record: MockAttemptRecord,
  mockTitle: string,
  existingSubmissionId?: string | null
): Promise<PersistMockResult> {
  if (typeof window === "undefined") {
    return { ok: false, submissionId: existingSubmissionId ?? null, error: "server_context" };
  }
  if (isEmptyZeroMockAttempt(record)) {
    return { ok: false, submissionId: existingSubmissionId ?? null, skippedEmpty: true };
  }
  try {
    const { getSupabaseClient } = await import("@/lib/supabase");
    const supabase = getSupabaseClient();
    if (!supabase) {
      return { ok: false, submissionId: existingSubmissionId ?? null, guest: true };
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) {
      return { ok: false, submissionId: existingSubmissionId ?? null, guest: true };
    }

    const canonicalSlug = normalizeCelpipMockSlug(record.slug);
    const normalizedRecord: MockAttemptRecord = { ...record, slug: canonicalSlug };
    const overallVal = normalizedRecord.overall_clb ?? normalizedRecord.average_objective_clb;
    const benchmarkLabel = `CLB ${overallVal}${normalizedRecord.lowest_clb ? ` (Min: CLB ${normalizedRecord.lowest_clb})` : ""}`;
    const subScores = [
      {
        criterion: "Listening",
        score: normalizedRecord.listening_clb,
        max_score: 12,
        feedback: `${normalizedRecord.listening_correct}/${normalizedRecord.listening_total}`,
      },
      {
        criterion: "Reading",
        score: normalizedRecord.reading_clb,
        max_score: 12,
        feedback: `${normalizedRecord.reading_correct}/${normalizedRecord.reading_total}`,
      },
      ...(typeof normalizedRecord.writing_clb === "number"
        ? [{ criterion: "Writing", score: normalizedRecord.writing_clb, max_score: 12, feedback: "AI Estimate" }]
        : []),
      ...(typeof normalizedRecord.speaking_clb === "number"
        ? [{ criterion: "Speaking", score: normalizedRecord.speaking_clb, max_score: 12, feedback: "AI Estimate" }]
        : []),
    ];

    const summaryText = `L: ${normalizedRecord.listening_correct}/${normalizedRecord.listening_total} (CLB ${normalizedRecord.listening_clb}) | R: ${normalizedRecord.reading_correct}/${normalizedRecord.reading_total} (CLB ${normalizedRecord.reading_clb}) | W: ${normalizedRecord.writing_clb ?? "pending"} | S: ${normalizedRecord.speaking_clb ?? "pending"}`;

    const feedbackPayload = {
      kind: "celpip_full_mock",
      question_id: canonicalSlug,
      mock_attempt: normalizedRecord,
    };

    if (existingSubmissionId) {
      const { data: updatedRows, error: updateErr } = await supabase
        .from("practice_submissions")
        .update({
          user_response_text: summaryText,
          overall_score: overallVal,
          benchmark_level: benchmarkLabel,
          sub_scores: subScores,
          feedback_data: feedbackPayload,
        })
        .eq("id", existingSubmissionId)
        .eq("user_id", userId)
        .select("id");

      if (!updateErr && Array.isArray(updatedRows) && updatedRows.length > 0) {
        return { ok: true, submissionId: existingSubmissionId };
      }

      console.warn(
        "[CELPIP Mock] Supabase UPDATE did not modify row (falling back to INSERT):",
        updateErr?.message || "0 rows updated (likely no UPDATE RLS policy)"
      );
    }

    const insertPayload: Record<string, any> = {
      user_id: userId,
      exam: "celpip",
      skill: "listening",
      task_id: "celpip_full_mock",
      question_id: canonicalSlug,
      prompt_text: mockTitle || canonicalSlug,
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

    if (error || !data?.id) {
      console.error("[CELPIP Mock] Supabase INSERT failed:", error);
      return {
        ok: false,
        submissionId: existingSubmissionId ?? null,
        error: error?.message || "Insert returned no row ID",
      };
    }
    return { ok: true, submissionId: String(data.id) };
  } catch (err) {
    console.error("[CELPIP Mock] Unexpected Supabase persist error:", err);
    return {
      ok: false,
      submissionId: existingSubmissionId ?? null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Fetches completed CELPIP full-mock attempts from Supabase `practice_submissions`
 * for the currently authenticated user (deduped per mock slug, keeping the richest/newest record).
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
      .limit(80);

    if (error) {
      console.error("[CELPIP Mock] Failed to fetch mock history from Supabase:", error);
      return [];
    }
    if (!Array.isArray(data)) return [];

    const bestBySlug = new Map<
      string,
      MockAttemptRecord & { mock_title?: string; source: "supabase" }
    >();

    for (const row of data) {
      const fb = (row.feedback_data || {}) as Record<string, any>;
      const attempt = fb.mock_attempt as MockAttemptRecord | undefined;
      if (!attempt || !attempt.slug) continue;
      const canonicalSlug = normalizeCelpipMockSlug(attempt.slug);
      const candidate: MockAttemptRecord & { mock_title?: string; source: "supabase" } = {
        ...attempt,
        slug: canonicalSlug,
        completed_at: attempt.completed_at || row.created_at || new Date().toISOString(),
        supabase_submission_id: String(row.id),
        mock_title: String(row.prompt_text || "").trim() || undefined,
        source: "supabase",
      };
      const existing = bestBySlug.get(canonicalSlug);
      bestBySlug.set(
        canonicalSlug,
        existing ? pickBetterMockAttempt(existing, candidate) : candidate
      );
    }

    return Array.from(bestBySlug.values()).sort(
      (a, b) => Date.parse(b.completed_at || "") - Date.parse(a.completed_at || "")
    );
  } catch (err) {
    console.error("[CELPIP Mock] Unexpected error fetching mock history:", err);
    return [];
  }
}
