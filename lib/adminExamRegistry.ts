export type AdminExamKey = "celpip" | "pte" | "tcf";

export interface AdminTaskCapability {
  code: string;
  short: string;
  label: string;
  skill: "listening" | "reading" | "writing" | "speaking";
  needsAudio: boolean;
  needsImage: boolean;
  needsVideo: boolean;
  hasMcq: boolean;
  supportsPairS3S4: boolean;
  supportsCoreP: boolean;
  storagePrefix: string;
}

export interface AdminExamMeta {
  key: AdminExamKey;
  label: string;
  shortLabel: string;
  accentClass: string;
  badgeClass: string;
  tasks: AdminTaskCapability[];
}

export const CELPIP_ADMIN_TASKS: AdminTaskCapability[] = [
  { code: "celpip_w1", short: "W1", label: "CELPIP W1 — Writing an Email", skill: "writing", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "celpip/writing" },
  { code: "celpip_w2", short: "W2", label: "CELPIP W2 — Survey Response", skill: "writing", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "celpip/writing" },
  { code: "celpip_s1", short: "S1", label: "CELPIP S1 — Giving Advice", skill: "speaking", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "celpip/speaking" },
  { code: "celpip_s2", short: "S2", label: "CELPIP S2 — Personal Experience", skill: "speaking", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "celpip/speaking" },
  { code: "celpip_s3", short: "S3", label: "CELPIP S3 — Describing a Scene (S3+S4)", skill: "speaking", needsAudio: false, needsImage: true, needsVideo: false, hasMcq: false, supportsPairS3S4: true, supportsCoreP: false, storagePrefix: "images" },
  { code: "celpip_s4", short: "S4", label: "CELPIP S4 — Making Predictions", skill: "speaking", needsAudio: false, needsImage: true, needsVideo: false, hasMcq: false, supportsPairS3S4: true, supportsCoreP: false, storagePrefix: "images" },
  { code: "celpip_s5", short: "S5", label: "CELPIP S5 — Comparing & Persuading", skill: "speaking", needsAudio: false, needsImage: true, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "images" },
  { code: "celpip_s6", short: "S6", label: "CELPIP S6 — Difficult Situation", skill: "speaking", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "celpip/speaking" },
  { code: "celpip_s7", short: "S7", label: "CELPIP S7 — Expressing Opinions", skill: "speaking", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "celpip/speaking" },
  { code: "celpip_s8", short: "S8", label: "CELPIP S8 — Unusual Situation", skill: "speaking", needsAudio: false, needsImage: true, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "images" },
  { code: "celpip_r1", short: "R1", label: "CELPIP R1 — Correspondence", skill: "reading", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: true, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "celpip/reading" },
  { code: "celpip_r2", short: "R2", label: "CELPIP R2 — Apply a Diagram", skill: "reading", needsAudio: false, needsImage: true, needsVideo: false, hasMcq: true, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "images" },
  { code: "celpip_r3", short: "R3", label: "CELPIP R3 — Information", skill: "reading", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: true, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "celpip/reading" },
  { code: "celpip_r4", short: "R4", label: "CELPIP R4 — Viewpoints", skill: "reading", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: true, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "celpip/reading" },
  { code: "celpip_l1", short: "L1", label: "CELPIP L1 — Problem Solving", skill: "listening", needsAudio: true, needsImage: false, needsVideo: false, hasMcq: true, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "audio" },
  { code: "celpip_l2", short: "L2", label: "CELPIP L2 — Daily Life Conversation", skill: "listening", needsAudio: true, needsImage: false, needsVideo: false, hasMcq: true, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "audio" },
  { code: "celpip_l3", short: "L3", label: "CELPIP L3 — Listening for Information", skill: "listening", needsAudio: true, needsImage: false, needsVideo: false, hasMcq: true, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "audio" },
  { code: "celpip_l4", short: "L4", label: "CELPIP L4 — News Item", skill: "listening", needsAudio: true, needsImage: false, needsVideo: false, hasMcq: true, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "audio" },
  { code: "celpip_l5", short: "L5", label: "CELPIP L5 — Discussion (Video)", skill: "listening", needsAudio: true, needsImage: true, needsVideo: true, hasMcq: true, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "video" },
  { code: "celpip_l6", short: "L6", label: "CELPIP L6 — Viewpoints", skill: "listening", needsAudio: true, needsImage: false, needsVideo: false, hasMcq: true, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "audio" },
];

export const PTE_ADMIN_TASKS: AdminTaskCapability[] = [
  { code: "ra", short: "RA", label: "PTE RA — Read Aloud", skill: "speaking", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/ra" },
  { code: "rs", short: "RS", label: "PTE RS — Repeat Sentence", skill: "speaking", needsAudio: true, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/audio/rs" },
  { code: "di", short: "DI", label: "PTE DI — Describe Image", skill: "speaking", needsAudio: false, needsImage: true, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/core-p-di" },
  { code: "rts", short: "RTS", label: "PTE RTS — Respond to a Situation", skill: "speaking", needsAudio: true, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/audio/rts" },
  { code: "asq", short: "ASQ", label: "PTE ASQ — Answer Short Question", skill: "speaking", needsAudio: true, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/audio/asq" },
  { code: "swt", short: "SWT", label: "PTE SWT — Summarize Written Text", skill: "writing", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/swt" },
  { code: "we", short: "WE", label: "PTE WE — Write Email", skill: "writing", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/we" },
  { code: "fib_rw", short: "FIB-RW", label: "PTE FIB-RW — Reading & Writing: Fill in the Blanks", skill: "reading", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/fib_rw" },
  { code: "mcm_r", short: "MCM-R", label: "PTE MCM-R — Reading Multiple Choice (Multiple)", skill: "reading", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: true, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/mcm_r" },
  { code: "ro", short: "RO", label: "PTE RO — Re-order Paragraphs", skill: "reading", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/ro" },
  { code: "fib_r", short: "FIB-R", label: "PTE FIB-R — Reading: Fill in the Blanks", skill: "reading", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/fib_r" },
  { code: "mcs_r", short: "MCS-R", label: "PTE MCS-R — Reading Multiple Choice (Single)", skill: "reading", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: true, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/mcs_r" },
  { code: "sst", short: "SST", label: "PTE SST — Summarize Spoken Text", skill: "listening", needsAudio: true, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/audio/sst" },
  { code: "mcm_l", short: "MCM-L", label: "PTE MCM-L — Listening Multiple Choice (Multiple)", skill: "listening", needsAudio: true, needsImage: false, needsVideo: false, hasMcq: true, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/audio/mcm_l" },
  { code: "fib_l", short: "FIB-L", label: "PTE FIB-L — Listening: Fill in the Blanks", skill: "listening", needsAudio: true, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/audio/fib_l" },
  { code: "mcs_l", short: "MCS-L", label: "PTE MCS-L — Listening Multiple Choice (Single)", skill: "listening", needsAudio: true, needsImage: false, needsVideo: false, hasMcq: true, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/audio/mcs_l" },
  { code: "smw", short: "SMW", label: "PTE SMW — Select Missing Word", skill: "listening", needsAudio: true, needsImage: false, needsVideo: false, hasMcq: true, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/audio/smw" },
  { code: "hiw", short: "HIW", label: "PTE HIW — Highlight Incorrect Words", skill: "listening", needsAudio: true, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/audio/hiw" },
  { code: "wfd", short: "WFD", label: "PTE WFD — Write from Dictation", skill: "listening", needsAudio: true, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: true, storagePrefix: "pte-core/audio/wfd" },
];

export const TCF_ADMIN_TASKS: AdminTaskCapability[] = [
  { code: "tcf_co", short: "CO", label: "TCF CO — Compréhension orale", skill: "listening", needsAudio: true, needsImage: false, needsVideo: false, hasMcq: true, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "tcf-canada/audio/co" },
  { code: "tcf_ce", short: "CE", label: "TCF CE — Compréhension écrite", skill: "reading", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: true, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "tcf-canada/ce" },
  { code: "tcf_ee_t1", short: "EE T1", label: "TCF EE T1 — Message simple", skill: "writing", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "tcf-canada/ee" },
  { code: "tcf_ee_t2", short: "EE T2", label: "TCF EE T2 — Récit / Article", skill: "writing", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "tcf-canada/ee" },
  { code: "tcf_ee_t3", short: "EE T3", label: "TCF EE T3 — Synthèse & Opinion", skill: "writing", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "tcf-canada/ee" },
  { code: "tcf_eo_t1", short: "EO T1", label: "TCF EO T1 — Entretien dirigé", skill: "speaking", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "tcf-canada/eo" },
  { code: "tcf_eo_t2", short: "EO T2", label: "TCF EO T2 — Exercice en interaction", skill: "speaking", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "tcf-canada/eo" },
  { code: "tcf_eo_t3", short: "EO T3", label: "TCF EO T3 — Expression d'un point de vue", skill: "speaking", needsAudio: false, needsImage: false, needsVideo: false, hasMcq: false, supportsPairS3S4: false, supportsCoreP: false, storagePrefix: "tcf-canada/eo" },
];

export const ADMIN_EXAM_REGISTRY: Record<AdminExamKey, AdminExamMeta> = {
  celpip: {
    key: "celpip",
    label: "CELPIP General",
    shortLabel: "CELPIP",
    accentClass: "bg-rose-600 text-white",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
    tasks: CELPIP_ADMIN_TASKS,
  },
  pte: {
    key: "pte",
    label: "PTE Core",
    shortLabel: "PTE Core",
    accentClass: "bg-indigo-600 text-white",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800",
    tasks: PTE_ADMIN_TASKS,
  },
  tcf: {
    key: "tcf",
    label: "TCF Canada",
    shortLabel: "TCF Canada",
    accentClass: "bg-blue-600 text-white",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
    tasks: TCF_ADMIN_TASKS,
  },
};

export const ACTIVE_ADMIN_EXAMS: AdminExamMeta[] = [
  ADMIN_EXAM_REGISTRY.celpip,
  ADMIN_EXAM_REGISTRY.pte,
  ADMIN_EXAM_REGISTRY.tcf,
];

export function normalizeAdminExamKey(raw?: string | null): AdminExamKey | null {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "celpip") return "celpip";
  if (s === "pte" || s === "pte_core" || s === "pte-core") return "pte";
  if (s === "tcf" || s === "tcf_canada" || s === "tcf-canada") return "tcf";
  return null;
}

export function getAdminTaskCapability(
  exam: AdminExamKey | string,
  taskCode: string
): AdminTaskCapability | undefined {
  const key = normalizeAdminExamKey(exam);
  const tc = String(taskCode || "").trim().toLowerCase().replace(/-/g, "_");
  if (key) {
    const found = ADMIN_EXAM_REGISTRY[key].tasks.find((t) => t.code === tc);
    if (found) return found;
  }
  for (const ex of ACTIVE_ADMIN_EXAMS) {
    const found = ex.tasks.find((t) => t.code === tc);
    if (found) return found;
  }
  return undefined;
}

/**
 * Builds the direct deep-link practice URL for a specific question ID across all 3 active exams.
 * - CELPIP:     /practice/celpip/<skill>/<taskNum>?qid=<id>&mode=practice
 * - PTE Core:   /practice/pte/<skill>/<id>
 * - TCF Canada: /practice/tcf/<skill>/<id>
 */
export function buildAdminQuestionPracticeHref(
  exam: AdminExamKey | string,
  skill: string | undefined | null,
  taskCode: string | undefined | null,
  questionId: string
): string {
  const examKey = normalizeAdminExamKey(exam) || "celpip";
  const cap = getAdminTaskCapability(examKey, String(taskCode || ""));
  const resolvedSkill = (
    cap?.skill ||
    String(skill || "").trim().toLowerCase() ||
    "writing"
  );
  const encodedId = encodeURIComponent(questionId);

  if (examKey === "celpip") {
    const tc = String(taskCode || "").trim().toLowerCase();
    const numMatch = tc.match(/(\d+)$/);
    const taskNum = numMatch ? numMatch[1] : "1";
    return `/practice/celpip/${resolvedSkill}/${taskNum}?qid=${encodedId}&mode=practice`;
  }

  if (examKey === "pte") {
    return `/practice/pte/${resolvedSkill}/${encodedId}`;
  }

  return `/practice/tcf/${resolvedSkill}/${encodedId}`;
}

export interface QuestionBadgeLabels {
  filterGroupLabel: string;
  officialLabel: string | null;
  defaultLabel: string;
  recallLabel: string;
  originalLabel: string;
  predictionBadge: string;
  drawerSpecialPill: string;
  drawerRowSpecialTag: string;
}

/**
 * Single source of truth for exam-specific source/prediction badge labels.
 * Ensures each exam displays ONLY its own accurate terminology while leaving
 * DB columns (`is_prediction`, `content.source_type`) untouched.
 */
export function getQuestionBadgeLabels(
  exam?: AdminExamKey | string | null
): QuestionBadgeLabels {
  const key = normalizeAdminExamKey(exam) || "celpip";
  if (key === "pte") {
    return {
      filterGroupLabel: "احتمال تکرار:",
      officialLabel: null,
      defaultLabel: "معمولی",
      recallLabel: "محتمل (Core P)",
      originalLabel: "تالیفی",
      predictionBadge: "Core P",
      drawerSpecialPill: "Core P",
      drawerRowSpecialTag: "Core P",
    };
  }
  if (key === "tcf") {
    return {
      filterGroupLabel: "منبع:",
      officialLabel: null,
      defaultLabel: "تجربه قبلی",
      recallLabel: "تجربه قبلی",
      originalLabel: "تالیفی",
      predictionBadge: "پرتکرار",
      drawerSpecialPill: "پرتکرار",
      drawerRowSpecialTag: "پرتکرار",
    };
  }
  return {
    filterGroupLabel: "منبع:",
    officialLabel: "رسمی",
    defaultLabel: "رسمی",
    recallLabel: "تجربه قبلی",
    originalLabel: "تالیفی",
    predictionBadge: "پرتکرار",
    drawerSpecialPill: "رسمی",
    drawerRowSpecialTag: "رسمی",
  };
}

export function getQuestionSourceBadgeText(
  exam?: AdminExamKey | string | null,
  sourceType?: string | null,
  isPrediction?: boolean | null
): string | null {
  const key = normalizeAdminExamKey(exam) || "celpip";
  const labels = getQuestionBadgeLabels(key);
  const st = String(sourceType || "").trim().toLowerCase();

  if (key === "pte") {
    return isPrediction ? labels.predictionBadge : labels.defaultLabel;
  }
  if (key === "tcf") {
    if (st === "original") return labels.originalLabel;
    if (st === "recall") return labels.recallLabel;
    return isPrediction ? labels.predictionBadge : null;
  }
  // celpip
  if (st === "official") return labels.officialLabel;
  if (st === "original") return labels.originalLabel;
  if (st === "recall") return labels.recallLabel;
  return null;
}
