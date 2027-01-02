/**
 * Exam-Agnostic Full Mock Test Blueprint & Manifest Types.
 * Primary blueprint: Official Pearson PTE Core 65-item Full Mock (~1h 40m).
 * Extensible for CELPIP General and TCF Canada.
 */

export type MockExamKey = "pte" | "celpip" | "tcf";
export type MockDifficulty = "easy" | "medium" | "hard" | "standard";
export type MockStatus = "draft" | "published";
export type MockSkill = "speaking" | "writing" | "reading" | "listening";

export interface MockSlotSpec {
  taskCode: string;
  skill: MockSkill;
  count: number;
  partIndex: 1 | 2 | 3;
  partTitle: string;
  /** Shared timer block id (e.g. 'p1_speaking', 'p2_reading', 'p3_listening') or 'standalone' */
  timerBlockId: string;
  /** Standalone per-item timer in seconds (for swt=600, we=540, sst=480) */
  standaloneTimerSec?: number;
  /** Whether this task needs audio_url, image_url, or video_url for media readiness checks */
  requiresMedia?: "audio" | "image" | "video" | null;
}

export interface MockTimerBlockSpec {
  id: string;
  label: string;
  partIndex: 1 | 2 | 3;
  durationSec: number;
  itemCount: number;
  standalone?: boolean;
}

export interface MockExamBlueprint {
  examType: MockExamKey;
  examLabel: string;
  routeSlug: string;
  durationMinutes: number;
  durationLabel: string;
  totalItems: number;
  skillChips: string[];
  timerBlocks: MockTimerBlockSpec[];
  slots: MockSlotSpec[];
}

export interface AssembledMockSlot {
  slotIndex: number;
  partIndex: 1 | 2 | 3;
  partTitle: string;
  blockId: string;
  blockItemIndex: number;
  blockItemTotal: number;
  taskCode: string;
  skill: MockSkill;
  questionId: string;
  title?: string;
  isPrediction?: boolean;
  hasAudio?: boolean;
  hasImage?: boolean;
  standaloneTimerSec?: number;
}

export interface MockTestManifest {
  id: string;
  exam_type: MockExamKey;
  mock_index: number;
  title: string;
  difficulty: MockDifficulty;
  is_free: boolean;
  status: MockStatus;
  duration_minutes: number;
  total_items: number;
  items: AssembledMockSlot[];
  metadata?: {
    prioritize_core_p?: boolean;
    warnings?: string[];
    source?: "db" | "auto_seeded";
  };
  created_at?: string;
  updated_at?: string;
}

export interface MockItemAnswer {
  slotIndex: number;
  questionId: string;
  taskCode: string;
  skill: MockSkill;
  /** Selected option(s) for MCQ/SMW */
  selectedOptions?: string[];
  /** Blank index -> value for FIB-RW / FIB-R / FIB-L */
  blanks?: Record<number, string>;
  /** Ordered paragraph IDs/labels for RO */
  orderedIds?: string[];
  /** Highlighted word indices or tokens for HIW */
  highlightedWords?: string[];
  /** Written text for SWT / WE / SST / WFD */
  text?: string;
  /** Spoken transcript (live or transcribed) for Speaking tasks */
  transcript?: string;
  /** Uploaded or local blob/data audio URL for Speaking playback in review */
  audioUrl?: string;
  wordCount?: number;
  durationSec?: number;
  skipped?: boolean;
  submittedAt: string;
}

export interface MockTimersState {
  p1_speaking: number;
  p2_reading: number;
  p3_listening: number;
  item_remaining: number | null;
}

export interface MockItemScore {
  slotIndex: number;
  questionId: string;
  taskCode: string;
  skill: MockSkill;
  kind: "objective" | "ai";
  status: "graded" | "pending" | "error";
  earned: number;
  max: number;
  score90?: number;
  clb?: string;
  correctDisplay?: string;
  userDisplay?: string;
  /** AI rubric breakdown (Content, Pronunciation, Fluency, Grammar, Vocabulary, Form, Appropriacy...) */
  components?: Array<{ label: string; score: number; max: number; note?: string }>;
  feedbackFa?: string;
  errorMessage?: string;
}

export interface MockScoreReport {
  overall90: number;
  overallClb: string;
  skills: {
    speaking: { score90: number; clb: string; earned: number; max: number };
    writing: { score90: number; clb: string; earned: number; max: number };
    reading: { score90: number; clb: string; earned: number; max: number };
    listening: { score90: number; clb: string; earned: number; max: number };
  };
  items: Record<string, MockItemScore>;
  pendingAiSlots: number[];
  gradedAt: string;
}

export interface MockAttemptRecord {
  id: string;
  mock_id: string;
  exam_type: MockExamKey;
  status: "setup" | "in_progress" | "completed";
  current_stage: "setup" | "exam" | "transition_p2" | "transition_p3" | "completed";
  current_slot_index: number;
  timers_state: MockTimersState;
  answers: Record<string, MockItemAnswer>;
  scores?: MockScoreReport | null;
  started_at: string;
  completed_at?: string | null;
  updated_at: string;
}

/**
 * Authoritative 65-item PTE Core Full Mock Blueprint (~1h 40m).
 * Matches official Pearson PTE Core exam flow & our reference mock recording.
 */
export const PTE_CORE_MOCK_BLUEPRINT: MockExamBlueprint = {
  examType: "pte",
  examLabel: "PTE Core",
  routeSlug: "pte-core",
  durationMinutes: 100,
  durationLabel: "~1h 40m",
  totalItems: 65,
  skillChips: ["Speaking & Writing", "Reading", "Listening"],
  timerBlocks: [
    { id: "p1_speaking", label: "Part 1: Speaking", partIndex: 1, durationSec: 30 * 60, itemCount: 30 },
    { id: "p1_swt_1", label: "Part 1: Summarize Written Text (1)", partIndex: 1, durationSec: 10 * 60, itemCount: 1, standalone: true },
    { id: "p1_swt_2", label: "Part 1: Summarize Written Text (2)", partIndex: 1, durationSec: 10 * 60, itemCount: 1, standalone: true },
    { id: "p1_we_1", label: "Part 1: Write Email (1)", partIndex: 1, durationSec: 9 * 60, itemCount: 1, standalone: true },
    { id: "p1_we_2", label: "Part 1: Write Email (2)", partIndex: 1, durationSec: 9 * 60, itemCount: 1, standalone: true },
    { id: "p2_reading", label: "Part 2: Reading", partIndex: 2, durationSec: 30 * 60, itemCount: 16 },
    { id: "p3_sst", label: "Part 3: Summarize Spoken Text", partIndex: 3, durationSec: 8 * 60, itemCount: 1, standalone: true },
    { id: "p3_listening", label: "Part 3: Listening", partIndex: 3, durationSec: 23 * 60, itemCount: 14 },
  ],
  slots: [
    // Part 1: Speaking (30 items, shared 30:00)
    { taskCode: "ra", skill: "speaking", count: 7, partIndex: 1, partTitle: "Part 1: Speaking & Writing", timerBlockId: "p1_speaking", requiresMedia: null },
    { taskCode: "rs", skill: "speaking", count: 11, partIndex: 1, partTitle: "Part 1: Speaking & Writing", timerBlockId: "p1_speaking", requiresMedia: "audio" },
    { taskCode: "di", skill: "speaking", count: 4, partIndex: 1, partTitle: "Part 1: Speaking & Writing", timerBlockId: "p1_speaking", requiresMedia: "image" },
    { taskCode: "rts", skill: "speaking", count: 2, partIndex: 1, partTitle: "Part 1: Speaking & Writing", timerBlockId: "p1_speaking", requiresMedia: "audio" },
    { taskCode: "asq", skill: "speaking", count: 6, partIndex: 1, partTitle: "Part 1: Speaking & Writing", timerBlockId: "p1_speaking", requiresMedia: "audio" },
    // Part 1: Writing (4 standalone items, 1 of 1 each)
    { taskCode: "swt", skill: "writing", count: 2, partIndex: 1, partTitle: "Part 1: Speaking & Writing", timerBlockId: "standalone_swt", standaloneTimerSec: 10 * 60, requiresMedia: null },
    { taskCode: "we", skill: "writing", count: 2, partIndex: 1, partTitle: "Part 1: Speaking & Writing", timerBlockId: "standalone_we", standaloneTimerSec: 9 * 60, requiresMedia: null },
    // Part 2: Reading (16 items, shared 30:00)
    { taskCode: "fib_rw", skill: "reading", count: 5, partIndex: 2, partTitle: "Part 2: Reading", timerBlockId: "p2_reading", requiresMedia: null },
    { taskCode: "mcm_r", skill: "reading", count: 2, partIndex: 2, partTitle: "Part 2: Reading", timerBlockId: "p2_reading", requiresMedia: null },
    { taskCode: "ro", skill: "reading", count: 2, partIndex: 2, partTitle: "Part 2: Reading", timerBlockId: "p2_reading", requiresMedia: null },
    { taskCode: "fib_r", skill: "reading", count: 5, partIndex: 2, partTitle: "Part 2: Reading", timerBlockId: "p2_reading", requiresMedia: null },
    { taskCode: "mcs_r", skill: "reading", count: 2, partIndex: 2, partTitle: "Part 2: Reading", timerBlockId: "p2_reading", requiresMedia: null },
    // Part 3: Listening (15 items: 1 standalone SST 08:00 + 14 shared 23:00)
    { taskCode: "sst", skill: "listening", count: 1, partIndex: 3, partTitle: "Part 3: Listening", timerBlockId: "p3_sst", standaloneTimerSec: 8 * 60, requiresMedia: "audio" },
    { taskCode: "mcm_l", skill: "listening", count: 2, partIndex: 3, partTitle: "Part 3: Listening", timerBlockId: "p3_listening", requiresMedia: "audio" },
    { taskCode: "fib_l", skill: "listening", count: 3, partIndex: 3, partTitle: "Part 3: Listening", timerBlockId: "p3_listening", requiresMedia: "audio" },
    { taskCode: "mcs_l", skill: "listening", count: 1, partIndex: 3, partTitle: "Part 3: Listening", timerBlockId: "p3_listening", requiresMedia: "audio" },
    { taskCode: "smw", skill: "listening", count: 2, partIndex: 3, partTitle: "Part 3: Listening", timerBlockId: "p3_listening", requiresMedia: "audio" },
    { taskCode: "hiw", skill: "listening", count: 2, partIndex: 3, partTitle: "Part 3: Listening", timerBlockId: "p3_listening", requiresMedia: "audio" },
    { taskCode: "wfd", skill: "listening", count: 4, partIndex: 3, partTitle: "Part 3: Listening", timerBlockId: "p3_listening", requiresMedia: "audio" },
  ],
};

/**
 * Exam-agnostic blueprint registry so CELPIP and TCF Canada can share the Admin Mock Generator
 * and future mock runners seamlessly.
 */
export const MOCK_BLUEPRINTS_BY_EXAM: Record<MockExamKey, MockExamBlueprint> = {
  pte: PTE_CORE_MOCK_BLUEPRINT,
  celpip: {
    examType: "celpip",
    examLabel: "CELPIP General",
    routeSlug: "celpip",
    durationMinutes: 160,
    durationLabel: "~2h 40m",
    totalItems: 20,
    skillChips: ["Listening", "Reading", "Writing", "Speaking"],
    timerBlocks: [
      { id: "celpip_listening", label: "Listening", partIndex: 1, durationSec: 47 * 60, itemCount: 6 },
      { id: "celpip_reading", label: "Reading", partIndex: 2, durationSec: 55 * 60, itemCount: 4 },
      { id: "celpip_writing", label: "Writing", partIndex: 3, durationSec: 53 * 60, itemCount: 2 },
      { id: "celpip_speaking", label: "Speaking", partIndex: 3, durationSec: 20 * 60, itemCount: 8 },
    ],
    slots: [
      { taskCode: "celpip_l1", skill: "listening", count: 1, partIndex: 1, partTitle: "Listening", timerBlockId: "celpip_listening", requiresMedia: "audio" },
      { taskCode: "celpip_l2", skill: "listening", count: 1, partIndex: 1, partTitle: "Listening", timerBlockId: "celpip_listening", requiresMedia: "audio" },
      { taskCode: "celpip_l3", skill: "listening", count: 1, partIndex: 1, partTitle: "Listening", timerBlockId: "celpip_listening", requiresMedia: "audio" },
      { taskCode: "celpip_l4", skill: "listening", count: 1, partIndex: 1, partTitle: "Listening", timerBlockId: "celpip_listening", requiresMedia: "audio" },
      { taskCode: "celpip_l5", skill: "listening", count: 1, partIndex: 1, partTitle: "Listening", timerBlockId: "celpip_listening", requiresMedia: "video" },
      { taskCode: "celpip_l6", skill: "listening", count: 1, partIndex: 1, partTitle: "Listening", timerBlockId: "celpip_listening", requiresMedia: "audio" },
      { taskCode: "celpip_r1", skill: "reading", count: 1, partIndex: 2, partTitle: "Reading", timerBlockId: "celpip_reading", requiresMedia: null },
      { taskCode: "celpip_r2", skill: "reading", count: 1, partIndex: 2, partTitle: "Reading", timerBlockId: "celpip_reading", requiresMedia: "image" },
      { taskCode: "celpip_r3", skill: "reading", count: 1, partIndex: 2, partTitle: "Reading", timerBlockId: "celpip_reading", requiresMedia: null },
      { taskCode: "celpip_r4", skill: "reading", count: 1, partIndex: 2, partTitle: "Reading", timerBlockId: "celpip_reading", requiresMedia: null },
      { taskCode: "celpip_w1", skill: "writing", count: 1, partIndex: 3, partTitle: "Writing", timerBlockId: "celpip_writing", requiresMedia: null },
      { taskCode: "celpip_w2", skill: "writing", count: 1, partIndex: 3, partTitle: "Writing", timerBlockId: "celpip_writing", requiresMedia: null },
      { taskCode: "celpip_s1", skill: "speaking", count: 1, partIndex: 3, partTitle: "Speaking", timerBlockId: "celpip_speaking", requiresMedia: null },
      { taskCode: "celpip_s2", skill: "speaking", count: 1, partIndex: 3, partTitle: "Speaking", timerBlockId: "celpip_speaking", requiresMedia: null },
      { taskCode: "celpip_s3", skill: "speaking", count: 1, partIndex: 3, partTitle: "Speaking", timerBlockId: "celpip_speaking", requiresMedia: "image" },
      { taskCode: "celpip_s4", skill: "speaking", count: 1, partIndex: 3, partTitle: "Speaking", timerBlockId: "celpip_speaking", requiresMedia: "image" },
      { taskCode: "celpip_s5", skill: "speaking", count: 1, partIndex: 3, partTitle: "Speaking", timerBlockId: "celpip_speaking", requiresMedia: "image" },
      { taskCode: "celpip_s6", skill: "speaking", count: 1, partIndex: 3, partTitle: "Speaking", timerBlockId: "celpip_speaking", requiresMedia: null },
      { taskCode: "celpip_s7", skill: "speaking", count: 1, partIndex: 3, partTitle: "Speaking", timerBlockId: "celpip_speaking", requiresMedia: null },
      { taskCode: "celpip_s8", skill: "speaking", count: 1, partIndex: 3, partTitle: "Speaking", timerBlockId: "celpip_speaking", requiresMedia: "image" },
    ],
  },
  tcf: {
    examType: "tcf",
    examLabel: "TCF Canada",
    routeSlug: "tcf-canada",
    durationMinutes: 167,
    durationLabel: "~2h 45m",
    totalItems: 12,
    skillChips: ["CO", "CE", "Expression écrite", "Expression orale"],
    timerBlocks: [
      { id: "tcf_co", label: "Compréhension orale", partIndex: 1, durationSec: 35 * 60, itemCount: 3 },
      { id: "tcf_ce", label: "Compréhension écrite", partIndex: 2, durationSec: 60 * 60, itemCount: 3 },
      { id: "tcf_ee_eo", label: "Expression écrite & orale", partIndex: 3, durationSec: 72 * 60, itemCount: 6 },
    ],
    slots: [
      { taskCode: "tcf_co", skill: "listening", count: 3, partIndex: 1, partTitle: "Compréhension orale", timerBlockId: "tcf_co", requiresMedia: "audio" },
      { taskCode: "tcf_ce", skill: "reading", count: 3, partIndex: 2, partTitle: "Compréhension écrite", timerBlockId: "tcf_ce", requiresMedia: null },
      { taskCode: "tcf_ee_t1", skill: "writing", count: 1, partIndex: 3, partTitle: "Expression écrite", timerBlockId: "tcf_ee_eo", requiresMedia: null },
      { taskCode: "tcf_ee_t2", skill: "writing", count: 1, partIndex: 3, partTitle: "Expression écrite", timerBlockId: "tcf_ee_eo", requiresMedia: null },
      { taskCode: "tcf_ee_t3", skill: "writing", count: 1, partIndex: 3, partTitle: "Expression écrite", timerBlockId: "tcf_ee_eo", requiresMedia: null },
      { taskCode: "tcf_eo_t1", skill: "speaking", count: 1, partIndex: 3, partTitle: "Expression orale", timerBlockId: "tcf_ee_eo", requiresMedia: null },
      { taskCode: "tcf_eo_t2", skill: "speaking", count: 1, partIndex: 3, partTitle: "Expression orale", timerBlockId: "tcf_ee_eo", requiresMedia: null },
      { taskCode: "tcf_eo_t3", skill: "speaking", count: 1, partIndex: 3, partTitle: "Expression orale", timerBlockId: "tcf_ee_eo", requiresMedia: null },
    ],
  },
};

export function createInitialPteTimersState(): MockTimersState {
  return {
    p1_speaking: 30 * 60,
    p2_reading: 30 * 60,
    p3_listening: 23 * 60,
    item_remaining: null,
  };
}

export function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * Deterministic assembler for any exam blueprint from a pool of published exam_questions rows.
 * - Prioritizes `is_prediction === true` (Core P) when `prioritizeCoreP` is true.
 * - Prioritizes rows with valid media (`audio_url` / `image_url`) when the task requires media.
 * - Excludes any question IDs in `excludeIds` so zero duplicates occur across mocks.
 * - Flags any slot shortage or missing media in `warnings`.
 */
export function assembleMockFromPool(params: {
  examType: MockExamKey;
  pool: Array<{
    id: string;
    task_code: string;
    skill?: string;
    title?: string;
    is_prediction?: boolean;
    content?: Record<string, any>;
  }>;
  excludeIds?: Set<string>;
  prioritizeCoreP?: boolean;
  seedOffset?: number;
}): {
  items: AssembledMockSlot[];
  warnings: string[];
  slotSummary: Array<{
    taskCode: string;
    needed: number;
    assembled: number;
    missingMedia: number;
  }>;
} {
  const { examType, pool, excludeIds = new Set(), prioritizeCoreP = true, seedOffset = 0 } = params;
  const blueprint = MOCK_BLUEPRINTS_BY_EXAM[examType];
  const usedIds = new Set<string>(excludeIds);
  const warnings: string[] = [];
  const slotSummary: Array<{
    taskCode: string;
    needed: number;
    assembled: number;
    missingMedia: number;
  }> = [];

  // Group available pool by normalized task_code
  const byTask = new Map<string, typeof pool>();
  for (const row of pool) {
    const tc = String(row.task_code || "").trim().toLowerCase().replace(/-/g, "_");
    if (!tc) continue;
    const arr = byTask.get(tc) || [];
    arr.push(row);
    byTask.set(tc, arr);
  }

  const rawSelected: Array<{
    spec: MockSlotSpec;
    row: (typeof pool)[number];
    hasAudio: boolean;
    hasImage: boolean;
    blockId: string;
  }> = [];

  const standaloneCounters: Record<string, number> = {};

  for (const spec of blueprint.slots) {
    const tc = spec.taskCode.toLowerCase();
    const candidates = (byTask.get(tc) || []).filter((r) => !usedIds.has(r.id));

    const scored = candidates.map((r) => {
      const c = r.content || {};
      const audioUrl = String(c.audio_url || "").trim();
      const imageUrl = String(c.image_url || "").trim();
      const videoUrl = String(c.video_url || "").trim();
      const hasAudio = audioUrl.startsWith("https://") || audioUrl.startsWith("/");
      const hasImage = imageUrl.startsWith("https://") || imageUrl.startsWith("/");
      const hasVideo = videoUrl.startsWith("https://") || videoUrl.startsWith("/");
      const mediaScore =
        spec.requiresMedia === "audio"
          ? hasAudio
            ? 2
            : 0
          : spec.requiresMedia === "video"
          ? hasVideo
            ? 2
            : 0
          : spec.requiresMedia === "image"
          ? hasImage
            ? 2
            : 0
          : 1;
      const predScore = prioritizeCoreP && r.is_prediction ? 1 : 0;
      return { r, hasAudio, hasImage, hasVideo, mediaScore, predScore };
    });

    // Deterministic sort: valid media first -> Core P first -> deterministic id order rotated by seedOffset
    scored.sort((a, b) => {
      if (b.mediaScore !== a.mediaScore) return b.mediaScore - a.mediaScore;
      if (b.predScore !== a.predScore) return b.predScore - a.predScore;
      return a.r.id.localeCompare(b.r.id);
    });

    // Rotate within same tier using seedOffset for variety across mocks when pool is large
    const picked = scored.slice(0, spec.count);
    if (seedOffset > 0 && scored.length > spec.count) {
      const start = (seedOffset * spec.count) % Math.max(1, scored.length - spec.count + 1);
      // Keep media-ready items prioritized by only rotating among items with equal top mediaScore
      const topMedia = scored[0]?.mediaScore ?? 0;
      const mediaReady = scored.filter((x) => x.mediaScore === topMedia);
      if (mediaReady.length >= spec.count) {
        const rot = (seedOffset * spec.count) % mediaReady.length;
        const rotated = [...mediaReady.slice(rot), ...mediaReady.slice(0, rot)];
        picked.splice(0, picked.length, ...rotated.slice(0, spec.count));
      } else if (start > 0 && start + spec.count <= scored.length) {
        // leave top media-ready first
      }
    }

    let missingMediaCount = 0;
    for (const item of picked) {
      usedIds.add(item.r.id);
      if (
        (spec.requiresMedia === "audio" && !item.hasAudio) ||
        (spec.requiresMedia === "video" && !item.hasVideo) ||
        (spec.requiresMedia === "image" && !item.hasImage)
      ) {
        missingMediaCount++;
      }

      let blockId = spec.timerBlockId;
      if (spec.standaloneTimerSec) {
        standaloneCounters[tc] = (standaloneCounters[tc] || 0) + 1;
        blockId =
          tc === "sst"
            ? "p3_sst"
            : `p1_${tc}_${standaloneCounters[tc]}`;
      }

      rawSelected.push({
        spec,
        row: item.r,
        hasAudio: item.hasAudio,
        hasImage: item.hasImage,
        blockId,
      });
    }

    if (picked.length < spec.count) {
      warnings.push(
        `تسک ${tc.toUpperCase()}: تنها ${picked.length} از ${spec.count} سوال منتشرشده در دسترس بود.`
      );
    }
    if (missingMediaCount > 0) {
      warnings.push(
        `تسک ${tc.toUpperCase()}: ${missingMediaCount} سوال انتخاب‌شده بدون فایل ${
          spec.requiresMedia === "audio"
            ? "صوتی (audio_url)"
            : spec.requiresMedia === "video"
            ? "ویدیویی (video_url)"
            : "تصویری (image_url)"
        } است.`
      );
    }

    slotSummary.push({
      taskCode: tc,
      needed: spec.count,
      assembled: picked.length,
      missingMedia: missingMediaCount,
    });
  }

  // Compute block totals and per-block 1-based counters (e.g. X of 30, 1 of 1, X of 16, X of 14)
  const blockTotals: Record<string, number> = {};
  for (const entry of rawSelected) {
    blockTotals[entry.blockId] = (blockTotals[entry.blockId] || 0) + 1;
  }
  const blockRunning: Record<string, number> = {};

  const items: AssembledMockSlot[] = rawSelected.map((entry, idx) => {
    blockRunning[entry.blockId] = (blockRunning[entry.blockId] || 0) + 1;
    return {
      slotIndex: idx,
      partIndex: entry.spec.partIndex,
      partTitle: entry.spec.partTitle,
      blockId: entry.blockId,
      blockItemIndex: blockRunning[entry.blockId],
      blockItemTotal: blockTotals[entry.blockId],
      taskCode: entry.spec.taskCode,
      skill: entry.spec.skill,
      questionId: entry.row.id,
      title: entry.row.title || "",
      isPrediction: Boolean(entry.row.is_prediction),
      hasAudio: entry.hasAudio,
      hasImage: entry.hasImage,
      standaloneTimerSec: entry.spec.standaloneTimerSec,
    };
  });

  return { items, warnings, slotSummary };
}
