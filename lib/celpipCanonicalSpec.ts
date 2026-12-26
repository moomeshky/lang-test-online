/**
 * Canonical 20-Task CELPIP-General Specification
 * Derived directly from data/celpip-mocks/mock-01.json.
 * Shared by studio-generate-original, studio-repair, celpipPublishGate, and QA scripts
 * so there are zero conflicting task definitions across the codebase.
 */

export type CelpipSkill = "listening" | "reading" | "writing" | "speaking";
export type CelpipMediaRequirement = "none" | "audio" | "audio_3seg" | "video" | "image" | "images_3cards";
export type CelpipQuestionFormat =
  | "audio_or_text_mcq"
  | "inline_dropdown"
  | "correspondence_mcq_cloze"
  | "diagram_cloze_mcq"
  | "paragraph_match"
  | "viewpoints_mcq_cloze"
  | "email_prompt"
  | "survey_prompt"
  | "speaking_prompt"
  | "speaking_scene"
  | "speaking_compare_2stage"
  | "speaking_difficult_either_or";

export interface CelpipTaskSpec {
  code: string;
  short: string;
  skill: CelpipSkill;
  taskNumber: number;
  label: string;
  prepSeconds: number;
  durationSeconds: number;
  questionCount: number;
  optionCount: number;
  clozeRange?: [number, number];
  audioSegmentCount?: number;
  /** Default 0-indexed segment mapping per question for multi-segment L1 (Q1–2 -> 0, Q3–5 -> 1, Q6–8 -> 2) */
  defaultSegmentMap?: number[];
  requiresQuestionAudioOrText?: boolean;
  media: CelpipMediaRequirement;
  format: CelpipQuestionFormat;
  minPromptChars?: number;
  /** Content word-count targets calibrated from the 28 official CELPIP mocks (for W1/W2, candidate response target) */
  minWords?: number;
  maxWords?: number;
  /** Per-segment word-count target for 3-segment L1 */
  segmentMinWords?: number;
  segmentMaxWords?: number;
  /** Derived target audio duration in seconds at ~145 wpm (L1–L6) */
  targetAudioSeconds?: number;
  /** Cloze reply/email word-count target for R1, R2, R4 */
  clozeMinWords?: number;
  clozeMaxWords?: number;
  /** Prompt word-count range calibrated from the 28 official mocks (W1, W2) */
  promptMinWords?: number;
  promptMaxWords?: number;
  emailBulletsRange?: [number, number];
  surveyOptionsCount?: number;
  s5SpecsRange?: [number, number];
  s5MaxNameChars?: number;
  requiresChooseOneEitherOr?: boolean;
  supportsVisionCheck?: boolean;
}

export const CELPIP_CANONICAL_SPECS: Record<string, CelpipTaskSpec> = {
  // === LISTENING (L1–L6) ===
  celpip_l1: {
    code: "celpip_l1",
    short: "L1",
    skill: "listening",
    taskNumber: 1,
    label: "Listening Part 1 (Problem Solving)",
    prepSeconds: 0,
    durationSeconds: 480,
    questionCount: 8,
    optionCount: 4,
    audioSegmentCount: 3,
    defaultSegmentMap: [0, 0, 1, 1, 1, 2, 2, 2],
    requiresQuestionAudioOrText: true,
    media: "audio_3seg",
    format: "audio_or_text_mcq",
    minWords: 370,
    maxWords: 470,
    segmentMinWords: 115,
    segmentMaxWords: 165,
    targetAudioSeconds: 175,
  },
  celpip_l2: {
    code: "celpip_l2",
    short: "L2",
    skill: "listening",
    taskNumber: 2,
    label: "Listening Part 2 (Daily Life Conversation)",
    prepSeconds: 0,
    durationSeconds: 300,
    questionCount: 5,
    optionCount: 4,
    audioSegmentCount: 1,
    requiresQuestionAudioOrText: true,
    media: "audio",
    format: "audio_or_text_mcq",
    minWords: 280,
    maxWords: 375,
    targetAudioSeconds: 138,
  },
  celpip_l3: {
    code: "celpip_l3",
    short: "L3",
    skill: "listening",
    taskNumber: 3,
    label: "Listening Part 3 (Information)",
    prepSeconds: 0,
    durationSeconds: 360,
    questionCount: 6,
    optionCount: 4,
    audioSegmentCount: 1,
    requiresQuestionAudioOrText: true,
    media: "audio",
    format: "audio_or_text_mcq",
    minWords: 325,
    maxWords: 440,
    targetAudioSeconds: 153,
  },
  celpip_l4: {
    code: "celpip_l4",
    short: "L4",
    skill: "listening",
    taskNumber: 4,
    label: "Listening Part 4 (News Item)",
    prepSeconds: 0,
    durationSeconds: 300,
    questionCount: 5,
    optionCount: 4,
    media: "audio",
    format: "inline_dropdown",
    minWords: 175,
    maxWords: 225,
    targetAudioSeconds: 80,
  },
  celpip_l5: {
    code: "celpip_l5",
    short: "L5",
    skill: "listening",
    taskNumber: 5,
    label: "Listening Part 5 (Discussion Video)",
    prepSeconds: 0,
    durationSeconds: 480,
    questionCount: 8,
    optionCount: 4,
    media: "video",
    format: "inline_dropdown",
    minWords: 375,
    maxWords: 515,
    targetAudioSeconds: 186,
  },
  celpip_l6: {
    code: "celpip_l6",
    short: "L6",
    skill: "listening",
    taskNumber: 6,
    label: "Listening Part 6 (Viewpoints)",
    prepSeconds: 0,
    durationSeconds: 480,
    questionCount: 6,
    optionCount: 4,
    media: "audio",
    format: "inline_dropdown",
    minWords: 380,
    maxWords: 460,
    targetAudioSeconds: 177,
  },

  // === READING (R1–R4) ===
  celpip_r1: {
    code: "celpip_r1",
    short: "R1",
    skill: "reading",
    taskNumber: 1,
    label: "Reading Part 1 (Correspondence)",
    prepSeconds: 0,
    durationSeconds: 660,
    questionCount: 11,
    optionCount: 4,
    clozeRange: [7, 11],
    media: "none",
    format: "correspondence_mcq_cloze",
    minWords: 330,
    maxWords: 395,
    clozeMinWords: 90,
    clozeMaxWords: 135,
  },
  celpip_r2: {
    code: "celpip_r2",
    short: "R2",
    skill: "reading",
    taskNumber: 2,
    label: "Reading Part 2 (Apply a Diagram)",
    prepSeconds: 0,
    durationSeconds: 540,
    questionCount: 8,
    optionCount: 4,
    clozeRange: [1, 5],
    media: "image",
    format: "diagram_cloze_mcq",
    supportsVisionCheck: true,
    minWords: 115,
    maxWords: 175,
    clozeMinWords: 115,
    clozeMaxWords: 175,
  },
  celpip_r3: {
    code: "celpip_r3",
    short: "R3",
    skill: "reading",
    taskNumber: 3,
    label: "Reading Part 3 (Information)",
    prepSeconds: 0,
    durationSeconds: 600,
    questionCount: 9,
    optionCount: 5,
    media: "none",
    format: "paragraph_match",
    minWords: 390,
    maxWords: 460,
  },
  celpip_r4: {
    code: "celpip_r4",
    short: "R4",
    skill: "reading",
    taskNumber: 4,
    label: "Reading Part 4 (Viewpoints)",
    prepSeconds: 0,
    durationSeconds: 780,
    questionCount: 10,
    optionCount: 4,
    clozeRange: [6, 10],
    media: "none",
    format: "viewpoints_mcq_cloze",
    minWords: 330,
    maxWords: 370,
    clozeMinWords: 90,
    clozeMaxWords: 130,
  },

  // === WRITING (W1–W2) ===
  celpip_w1: {
    code: "celpip_w1",
    short: "W1",
    skill: "writing",
    taskNumber: 1,
    label: "Writing Task 1 (Email)",
    prepSeconds: 0,
    durationSeconds: 1620,
    questionCount: 0,
    optionCount: 0,
    media: "none",
    format: "email_prompt",
    minPromptChars: 80,
    minWords: 150,
    maxWords: 200,
    promptMinWords: 35,
    promptMaxWords: 75,
    emailBulletsRange: [3, 4],
  },
  celpip_w2: {
    code: "celpip_w2",
    short: "W2",
    skill: "writing",
    taskNumber: 2,
    label: "Writing Task 2 (Survey)",
    prepSeconds: 0,
    durationSeconds: 1560,
    questionCount: 0,
    optionCount: 0,
    media: "none",
    format: "survey_prompt",
    minPromptChars: 80,
    minWords: 150,
    maxWords: 200,
    promptMinWords: 70,
    promptMaxWords: 125,
    surveyOptionsCount: 2,
  },

  // === SPEAKING (S1–S8) ===
  celpip_s1: {
    code: "celpip_s1",
    short: "S1",
    skill: "speaking",
    taskNumber: 1,
    label: "Speaking Task 1 (Advice)",
    prepSeconds: 30,
    durationSeconds: 90,
    questionCount: 0,
    optionCount: 0,
    media: "none",
    format: "speaking_prompt",
    minPromptChars: 45,
  },
  celpip_s2: {
    code: "celpip_s2",
    short: "S2",
    skill: "speaking",
    taskNumber: 2,
    label: "Speaking Task 2 (Experience)",
    prepSeconds: 30,
    durationSeconds: 60,
    questionCount: 0,
    optionCount: 0,
    media: "none",
    format: "speaking_prompt",
    minPromptChars: 45,
  },
  celpip_s3: {
    code: "celpip_s3",
    short: "S3",
    skill: "speaking",
    taskNumber: 3,
    label: "Speaking Task 3 (Scene)",
    prepSeconds: 30,
    durationSeconds: 60,
    questionCount: 0,
    optionCount: 0,
    media: "image",
    format: "speaking_scene",
    minPromptChars: 45,
    supportsVisionCheck: true,
  },
  celpip_s4: {
    code: "celpip_s4",
    short: "S4",
    skill: "speaking",
    taskNumber: 4,
    label: "Speaking Task 4 (Predictions)",
    prepSeconds: 30,
    durationSeconds: 60,
    questionCount: 0,
    optionCount: 0,
    media: "image",
    format: "speaking_scene",
    minPromptChars: 30,
    supportsVisionCheck: true,
  },
  celpip_s5: {
    code: "celpip_s5",
    short: "S5",
    skill: "speaking",
    taskNumber: 5,
    label: "Speaking Task 5 (Comparing)",
    prepSeconds: 60,
    durationSeconds: 60,
    questionCount: 0,
    optionCount: 0,
    media: "images_3cards",
    format: "speaking_compare_2stage",
    s5SpecsRange: [1, 4],
    s5MaxNameChars: 50,
    supportsVisionCheck: true,
  },
  celpip_s6: {
    code: "celpip_s6",
    short: "S6",
    skill: "speaking",
    taskNumber: 6,
    label: "Speaking Task 6 (Difficult)",
    prepSeconds: 60,
    durationSeconds: 60,
    questionCount: 0,
    optionCount: 0,
    media: "none",
    format: "speaking_difficult_either_or",
    minPromptChars: 45,
    requiresChooseOneEitherOr: true,
  },
  celpip_s7: {
    code: "celpip_s7",
    short: "S7",
    skill: "speaking",
    taskNumber: 7,
    label: "Speaking Task 7 (Opinions)",
    prepSeconds: 30,
    durationSeconds: 90,
    questionCount: 0,
    optionCount: 0,
    media: "none",
    format: "speaking_prompt",
    minPromptChars: 45,
  },
  celpip_s8: {
    code: "celpip_s8",
    short: "S8",
    skill: "speaking",
    taskNumber: 8,
    label: "Speaking Task 8 (Unusual)",
    prepSeconds: 30,
    durationSeconds: 60,
    questionCount: 0,
    optionCount: 0,
    media: "image",
    format: "speaking_scene",
    minPromptChars: 45,
    supportsVisionCheck: true,
  },
};

export const CELPIP_CANONICAL_TASK_LIST: CelpipTaskSpec[] = Object.values(CELPIP_CANONICAL_SPECS);

export const CELPIP_SUPPORTED_TASK_CODES = new Set(Object.keys(CELPIP_CANONICAL_SPECS));

export function getCelpipTaskSpec(taskCode: string): CelpipTaskSpec | undefined {
  return CELPIP_CANONICAL_SPECS[String(taskCode || "").toLowerCase().trim()];
}
