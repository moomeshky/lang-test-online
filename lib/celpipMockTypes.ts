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
  speaking_recorded: number;
  speaking_total: number;
  average_objective_clb: number;
}

const STORAGE_KEY = "celpip_mock_progress_v1";
const CHECKPOINT_STORAGE_KEY = "celpip_mock_in_progress_v1";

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
    // Keep latest or best average objective CLB
    if (!prev || record.average_objective_clb >= prev.average_objective_clb) {
      map[slug] = record;
    } else {
      map[slug] = { ...record, average_objective_clb: prev.average_objective_clb };
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent("celpip_mock_updated", { detail: { slug } }));
  } catch {
    // ignore storage quota errors
  }
}
