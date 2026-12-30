/**
 * Authoritative Pearson PTE Core Official Specification
 * Source: January 2026 Pearson PTE Core Score Guide (p.9 CLB alignment & item rubrics)
 *         and Official Part 1–3 Test Interface Layouts.
 *
 * IMPORTANT:
 * - Database exam_type is `'pte'`; route slug is `'pte-core'`.
 * - PTE Core has NO "Write Essay" task (Core uses `we` — Write Email instead).
 * - `core p` (`is_prediction: true`) is strictly reserved for manual user screenshots;
 *   automated/crawler imports MUST remain in the main bank (`exam_type: 'pte'`, `is_prediction: false`).
 */

export type PteCoreSkill = "speaking" | "writing" | "reading" | "listening";

export type PteCoreTaskCode =
  // Part 1: Speaking & Writing
  | "ra"
  | "rs"
  | "di"
  | "rts"
  | "asq"
  | "swt"
  | "we"
  // Part 2: Reading
  | "fib_rw"
  | "mcm_r"
  | "ro"
  | "fib_r"
  | "mcs_r"
  // Part 3: Listening
  | "sst"
  | "mcm_l"
  | "fib_l"
  | "mcs_l"
  | "smw"
  | "hiw"
  | "wfd";

export interface PteScoreRange {
  min: number;
  max: number;
}

export interface PteClbAlignmentRow {
  clb: 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  listening: PteScoreRange;
  reading: PteScoreRange;
  speaking: PteScoreRange;
  writing: PteScoreRange;
}

export type PteSpeakingLayout =
  | "recorder_above_passage"
  | "audio_above_recorder"
  | "two_col_image_left_recorder_right"
  | "prompt_top_audio_middle_recorder_bottom";

export interface PteSpeakingTaskSpec {
  code: "ra" | "rs" | "di" | "rts" | "asq";
  title: string;
  skill: "speaking";
  playStartTone: boolean;
  singlePlay: boolean;
  singleRecord: boolean;
  silenceAutoStopSeconds: 3;
  autoStopStatusLabel: "Completed";
  prepSeconds: number | { min: number; max: number; note: string };
  recordSeconds: number | { min: number; max: number; note: string };
  audioDurationSeconds?: { min: number; max: number };
  maxPromptWords?: number;
  optionalImage?: boolean;
  officialUiLayout: PteSpeakingLayout;
  uiLayoutDescription: string;
}

export interface PteWordCountRubric {
  score2: { min: number; max: number };
  score1: Array<{ min: number; max: number }>;
  score0Note: string;
}

export interface PteSpellingRubric {
  score2MaxErrors: number;
  score1Range: { min: number; max: number };
  score0MinErrors: number;
}

export interface PteWritingSummaryTaskSpec {
  code: "swt" | "we" | "sst";
  title: string;
  skill: "writing" | "listening";
  durationMinutes: number;
  durationSeconds: number;
  maxSourceWords?: number;
  targetWords: { min: number; max: number };
  sentenceRule?: string;
  formRubric: PteWordCountRubric;
  spellingRubric?: PteSpellingRubric;
  zeroScoreGatingRule?: string;
  editorToolbar: readonly ["Cut", "Copy", "Paste"];
  showLiveWordCountUnderTextbox: true;
}

export interface PteCoreBankPolicy {
  examTypeDbValue: "pte";
  routeSlug: "pte-core";
  hasWriteEssayTask: false;
  essayReplacementTask: "we";
  corePPolicy: {
    reservedForManualUserScreenshotsOnly: true;
    crawlerImportExamType: "pte";
    crawlerImportIsPrediction: false;
    note: string;
  };
}

export const PTE_CORE_EXAM_META: PteCoreBankPolicy = {
  examTypeDbValue: "pte",
  routeSlug: "pte-core",
  hasWriteEssayTask: false,
  essayReplacementTask: "we",
  corePPolicy: {
    reservedForManualUserScreenshotsOnly: true,
    crawlerImportExamType: "pte",
    crawlerImportIsPrediction: false,
    note: "core p (is_prediction: true) is strictly reserved for manual user screenshots; automated/crawler rows must never be placed in core p.",
  },
};

/**
 * Official PTE Core <-> CLB Alignment Table (January 2026 Pearson PTE Core Score Guide, p. 9)
 * Note: Overall PTE Core score (10–90) is NOT a simple average of the four communicative skill scores.
 */
export const PTE_CORE_CLB_ALIGNMENT: readonly PteClbAlignmentRow[] = [
  {
    clb: 10,
    listening: { min: 89, max: 90 },
    reading: { min: 88, max: 90 },
    speaking: { min: 89, max: 90 },
    writing: { min: 90, max: 90 },
  },
  {
    clb: 9,
    listening: { min: 82, max: 88 },
    reading: { min: 78, max: 87 },
    speaking: { min: 84, max: 88 },
    writing: { min: 88, max: 89 },
  },
  {
    clb: 8,
    listening: { min: 71, max: 81 },
    reading: { min: 69, max: 77 },
    speaking: { min: 76, max: 83 },
    writing: { min: 79, max: 87 },
  },
  {
    clb: 7,
    listening: { min: 60, max: 70 },
    reading: { min: 60, max: 68 },
    speaking: { min: 68, max: 75 },
    writing: { min: 69, max: 78 },
  },
  {
    clb: 6,
    listening: { min: 50, max: 59 },
    reading: { min: 51, max: 59 },
    speaking: { min: 59, max: 67 },
    writing: { min: 60, max: 68 },
  },
  {
    clb: 5,
    listening: { min: 39, max: 49 },
    reading: { min: 42, max: 50 },
    speaking: { min: 51, max: 58 },
    writing: { min: 51, max: 59 },
  },
  {
    clb: 4,
    listening: { min: 28, max: 38 },
    reading: { min: 33, max: 41 },
    speaking: { min: 42, max: 50 },
    writing: { min: 41, max: 50 },
  },
  {
    clb: 3,
    listening: { min: 18, max: 27 },
    reading: { min: 24, max: 32 },
    speaking: { min: 34, max: 41 },
    writing: { min: 32, max: 40 },
  },
] as const;

export const PTE_CORE_OVERALL_SCORE_NOTE =
  "Overall PTE Core score (10–90) is weighted across all test items and is NOT a simple arithmetic average of the four communicative skill scores.";

/**
 * Helper: Convert a Pearson PTE Core skill score (10–90) to official CLB level (3–10, or 0 if below CLB 3).
 */
export function pteCoreScoreToClb(skill: PteCoreSkill, score: number): number {
  const rounded = Math.round(score);
  for (const row of PTE_CORE_CLB_ALIGNMENT) {
    const range = row[skill];
    if (rounded >= range.min) return row.clb;
  }
  return 0;
}

/**
 * Part 1 Speaking Task Specifications
 * Shared rule: 3 seconds of continuous silence auto-stops recording and sets status to "Completed".
 */
export const PTE_SPEAKING_SILENCE_AUTO_STOP_SECONDS = 3 as const;

export const PTE_CORE_SPEAKING_SPECS: Record<
  PteSpeakingTaskSpec["code"],
  PteSpeakingTaskSpec
> = {
  ra: {
    code: "ra",
    title: "Read Aloud",
    skill: "speaking",
    playStartTone: true,
    singlePlay: false,
    singleRecord: true,
    silenceAutoStopSeconds: 3,
    autoStopStatusLabel: "Completed",
    prepSeconds: { min: 30, max: 40, note: "Depends on passage length (30–40s)" },
    recordSeconds: { min: 30, max: 40, note: "Depends on passage length (30–40s)" },
    officialUiLayout: "recorder_above_passage",
    uiLayoutDescription: "Recorded Answer status/progress box above the reading passage.",
  },
  rs: {
    code: "rs",
    title: "Repeat Sentence",
    skill: "speaking",
    playStartTone: false,
    singlePlay: true,
    singleRecord: true,
    silenceAutoStopSeconds: 3,
    autoStopStatusLabel: "Completed",
    prepSeconds: 0,
    recordSeconds: 40,
    officialUiLayout: "audio_above_recorder",
    uiLayoutDescription: "Audio Player box (Volume + green progress bar) above Recorded Answer box.",
  },
  di: {
    code: "di",
    title: "Describe Image",
    skill: "speaking",
    playStartTone: true,
    singlePlay: false,
    singleRecord: true,
    silenceAutoStopSeconds: 3,
    autoStopStatusLabel: "Completed",
    prepSeconds: 25,
    recordSeconds: 40,
    officialUiLayout: "two_col_image_left_recorder_right",
    uiLayoutDescription: "2-column layout: image/chart on the left, Recorded Answer box on the right.",
  },
  rts: {
    code: "rts",
    title: "Respond to a Situation",
    skill: "speaking",
    playStartTone: true,
    singlePlay: true,
    singleRecord: true,
    silenceAutoStopSeconds: 3,
    autoStopStatusLabel: "Completed",
    maxPromptWords: 60,
    prepSeconds: 20,
    recordSeconds: 40,
    officialUiLayout: "prompt_top_audio_middle_recorder_bottom",
    uiLayoutDescription: "Prompt text at top, Audio Player box in middle, Recorded Answer box at bottom.",
  },
  asq: {
    code: "asq",
    title: "Answer Short Question",
    skill: "speaking",
    playStartTone: false,
    singlePlay: true,
    singleRecord: true,
    silenceAutoStopSeconds: 3,
    autoStopStatusLabel: "Completed",
    audioDurationSeconds: { min: 3, max: 9 },
    prepSeconds: 0,
    recordSeconds: 10,
    optionalImage: true,
    officialUiLayout: "audio_above_recorder",
    uiLayoutDescription: "Audio Player box above Recorded Answer box (with optional image).",
  },
};

/**
 * Writing & Spoken Summary Task Specifications
 * All Writing/Summary textboxes provide Cut / Copy / Paste toolbar buttons + live Total Word Count underneath.
 */
export const PTE_CORE_WRITING_SUMMARY_SPECS: Record<
  PteWritingSummaryTaskSpec["code"],
  PteWritingSummaryTaskSpec
> = {
  swt: {
    code: "swt",
    title: "Summarize Written Text",
    skill: "writing",
    durationMinutes: 10,
    durationSeconds: 600,
    maxSourceWords: 200,
    targetWords: { min: 25, max: 50 },
    sentenceRule: "1 or more complete sentences, starting with a capital letter and ending with a period.",
    formRubric: {
      score2: { min: 25, max: 50 },
      score1: [
        { min: 5, max: 24 },
        { min: 51, max: 60 },
      ],
      score0Note: "<5 or >60 words (or not written in complete sentences).",
    },
    editorToolbar: ["Cut", "Copy", "Paste"],
    showLiveWordCountUnderTextbox: true,
  },
  we: {
    code: "we",
    title: "Write Email",
    skill: "writing",
    durationMinutes: 9,
    durationSeconds: 540,
    maxSourceWords: 100,
    targetWords: { min: 80, max: 120 },
    formRubric: {
      score2: { min: 50, max: 120 },
      score1: [
        { min: 30, max: 49 },
        { min: 121, max: 140 },
      ],
      score0Note: "<30 or >140 words.",
    },
    spellingRubric: {
      score2MaxErrors: 2,
      score1Range: { min: 3, max: 4 },
      score0MinErrors: 5,
    },
    zeroScoreGatingRule: "Content = 0 OR Form = 0 gates total Write Email score to 0.",
    editorToolbar: ["Cut", "Copy", "Paste"],
    showLiveWordCountUnderTextbox: true,
  },
  sst: {
    code: "sst",
    title: "Summarize Spoken Text",
    skill: "listening",
    durationMinutes: 8,
    durationSeconds: 480,
    targetWords: { min: 20, max: 30 },
    formRubric: {
      score2: { min: 20, max: 30 },
      score1: [
        { min: 5, max: 19 },
        { min: 31, max: 40 },
      ],
      score0Note: "<5 or >40 words.",
    },
    spellingRubric: {
      score2MaxErrors: 1,
      score1Range: { min: 2, max: 3 },
      score0MinErrors: 4,
    },
    zeroScoreGatingRule: "Content = 0 OR Form = 0 gates total Summarize Spoken Text score to 0.",
    editorToolbar: ["Cut", "Copy", "Paste"],
    showLiveWordCountUnderTextbox: true,
  },
};

/**
 * Part 2: Reading Task Specifications
 * Shared 27–37 min section timer (NO per-item timer).
 */
export interface PteReadingTaskSpec {
  code: "fib_rw" | "mcm_r" | "ro" | "fib_r" | "mcs_r";
  title: string;
  skill: "reading";
  contributingSkills: readonly PteCoreSkill[];
  maxPassageWords: number;
  scoringRule: string;
  negativeMarking: boolean;
  officialUiLayout: string;
}

export const PTE_CORE_READING_SECTION_TIMER = {
  sharedSectionTimerMinutes: { min: 27, max: 37 },
  hasPerItemTimer: false as const,
};

export const PTE_CORE_READING_SPECS: Record<
  PteReadingTaskSpec["code"],
  PteReadingTaskSpec
> = {
  fib_rw: {
    code: "fib_rw",
    title: "Reading & Writing: Fill in the Blanks",
    skill: "reading",
    contributingSkills: ["reading", "writing"],
    maxPassageWords: 200,
    scoringRule: "+1 per correct blank; no negative marking.",
    negativeMarking: false,
    officialUiLayout: "Single-column passage with inline 4-option dropdowns.",
  },
  mcm_r: {
    code: "mcm_r",
    title: "Multiple Choice, Multiple Answers",
    skill: "reading",
    contributingSkills: ["reading"],
    maxPassageWords: 275,
    scoringRule: "+1 per correct choice, -1 per incorrect choice (minimum 0).",
    negativeMarking: true,
    officialUiLayout: "2-column: passage left, question + ~5 checkboxes right with yellow selection highlight.",
  },
  ro: {
    code: "ro",
    title: "Re-order Paragraphs",
    skill: "reading",
    contributingSkills: ["reading"],
    maxPassageWords: 110,
    scoringRule: "+1 per correctly ordered adjacent pair; no negative marking.",
    negativeMarking: false,
    officialUiLayout: "2-panel Source/Target boxes with drag-and-drop and arrow controls.",
  },
  fib_r: {
    code: "fib_r",
    title: "Reading: Fill in the Blanks",
    skill: "reading",
    contributingSkills: ["reading"],
    maxPassageWords: 80,
    scoringRule: "+1 per correct blank; no negative marking.",
    negativeMarking: false,
    officialUiLayout: "Single-column passage with inline drop zones + bottom 5-column word bank.",
  },
  mcs_r: {
    code: "mcs_r",
    title: "Multiple Choice, Single Answer",
    skill: "reading",
    contributingSkills: ["reading"],
    maxPassageWords: 110,
    scoringRule: "+1 correct / 0 incorrect; no negative marking.",
    negativeMarking: false,
    officialUiLayout: "2-column: passage left, bold prompt + question + radio buttons right with yellow selection highlight.",
  },
};

/**
 * Part 3: Listening Task Specifications
 * Shared 22–37 min section timer (except `sst` which has an independent 8-minute / 480s timer).
 * Audio/video auto-plays once.
 */
export interface PteListeningTaskSpec {
  code: "sst" | "mcm_l" | "fib_l" | "mcs_l" | "smw" | "hiw" | "wfd";
  title: string;
  skill: "listening";
  contributingSkills: readonly PteCoreSkill[];
  audioDurationSeconds?: { min: number; max: number };
  prepSeconds?: number;
  independentDurationSeconds?: number;
  autoPlaysOnce: true;
  endsWithBeep?: boolean;
  scoringRule: string;
  negativeMarking: boolean;
  officialUiLayout: string;
}

export const PTE_CORE_LISTENING_SECTION_TIMER = {
  sharedSectionTimerMinutes: { min: 22, max: 37 },
  sstIndependentDurationSeconds: 480 as const,
  autoPlaysOnce: true as const,
};

export const PTE_CORE_LISTENING_SPECS: Record<
  PteListeningTaskSpec["code"],
  PteListeningTaskSpec
> = {
  sst: {
    code: "sst",
    title: "Summarize Spoken Text",
    skill: "listening",
    contributingSkills: ["listening", "writing"],
    audioDurationSeconds: { min: 45, max: 75 },
    independentDurationSeconds: 480,
    autoPlaysOnce: true,
    scoringRule: "Form (2=20-30w, 1=5-19/31-40w, 0=<5/>40w); Content=0 OR Form=0 gates total to 0; Spelling (2=<=1, 1=2-3, 0=>3).",
    negativeMarking: false,
    officialUiLayout: "Audio player above textarea with Cut / Copy / Paste toolbar and live Total Word Count.",
  },
  mcm_l: {
    code: "mcm_l",
    title: "Multiple Choice, Multiple Answers",
    skill: "listening",
    contributingSkills: ["listening"],
    audioDurationSeconds: { min: 50, max: 90 },
    prepSeconds: 7,
    autoPlaysOnce: true,
    scoringRule: "+1 per correct choice, -1 per incorrect choice (minimum 0).",
    negativeMarking: true,
    officialUiLayout: "2-column: question + up to 7 checkboxes left, media player right.",
  },
  fib_l: {
    code: "fib_l",
    title: "Listening: Fill in the Blanks",
    skill: "listening",
    contributingSkills: ["listening", "writing"],
    audioDurationSeconds: { min: 30, max: 60 },
    autoPlaysOnce: true,
    scoringRule: "+1 per correctly spelled word; no negative marking.",
    negativeMarking: false,
    officialUiLayout: "Centered audio player + full-width transcript with inline inputs (Tab advances).",
  },
  mcs_l: {
    code: "mcs_l",
    title: "Multiple Choice, Single Answer",
    skill: "listening",
    contributingSkills: ["listening"],
    audioDurationSeconds: { min: 30, max: 60 },
    prepSeconds: 5,
    autoPlaysOnce: true,
    scoringRule: "+1 correct / 0 incorrect; no negative marking.",
    negativeMarking: false,
    officialUiLayout: "2-column: question + 4 radio buttons left, media player right.",
  },
  smw: {
    code: "smw",
    title: "Select Missing Word",
    skill: "listening",
    contributingSkills: ["listening"],
    audioDurationSeconds: { min: 20, max: 70 },
    autoPlaysOnce: true,
    endsWithBeep: true,
    scoringRule: "+1 correct / 0 incorrect; no negative marking.",
    negativeMarking: false,
    officialUiLayout: "2-column: 3–5 radio buttons left (yellow selection, click again deselects), media player right.",
  },
  hiw: {
    code: "hiw",
    title: "Highlight Incorrect Words",
    skill: "listening",
    contributingSkills: ["listening", "reading"],
    autoPlaysOnce: true,
    scoringRule: "+1 per correct highlight, -1 per wrong highlight (minimum 0).",
    negativeMarking: true,
    officialUiLayout: "Centered audio player + full-width clickable-word transcript (yellow highlight).",
  },
  wfd: {
    code: "wfd",
    title: "Write from Dictation",
    skill: "listening",
    contributingSkills: ["listening", "writing"],
    audioDurationSeconds: { min: 3, max: 5 },
    prepSeconds: 4,
    autoPlaysOnce: true,
    scoringRule: "+1 per correctly spelled word; no negative marking.",
    negativeMarking: false,
    officialUiLayout: "Centered audio player + textarea + Cut / Copy / Paste toolbar + Total Word Count.",
  },
};

/**
 * Official PTE Core Scoring Rules
 */
export const PTE_CORE_SCORING_RULES = {
  /** Tasks with +1 correct / -1 incorrect (floored at 0) negative marking */
  negativeMarkingTasks: ["mcm_r", "mcm_l", "hiw"] as const satisfies readonly PteCoreTaskCode[],
  /** Tasks with NO negative marking */
  nonNegativeMcqTasks: ["mcs_r", "mcs_l", "smw"] as const satisfies readonly PteCoreTaskCode[],
  /** Re-order Paragraphs adjacent pair scoring */
  reorderParagraphs: {
    taskCode: "ro" as const,
    rule: "+1 point per correctly ordered adjacent pair (max = N - 1).",
  },
  /** Minimum floor for any negatively marked item */
  negativeMarkingFloor: 0 as const,
} as const;

export function hasPteNegativeMarking(taskCode: string): boolean {
  const norm = taskCode.trim().toLowerCase().replace(/-/g, "_");
  return (PTE_CORE_SCORING_RULES.negativeMarkingTasks as readonly string[]).includes(norm);
}

export function scorePteWritingForm(
  taskCode: "swt" | "we" | "sst",
  wordCount: number
): 0 | 1 | 2 {
  const rubric = PTE_CORE_WRITING_SUMMARY_SPECS[taskCode].formRubric;
  if (wordCount >= rubric.score2.min && wordCount <= rubric.score2.max) return 2;
  if (rubric.score1.some((r) => wordCount >= r.min && wordCount <= r.max)) return 1;
  return 0;
}

export function scorePteSpelling(
  taskCode: "we" | "sst",
  errorCount: number
): 0 | 1 | 2 {
  const rubric = PTE_CORE_WRITING_SUMMARY_SPECS[taskCode].spellingRubric;
  if (!rubric) return 2;
  if (errorCount <= rubric.score2MaxErrors) return 2;
  if (errorCount >= rubric.score1Range.min && errorCount <= rubric.score1Range.max) return 1;
  return 0;
}
