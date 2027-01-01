import swMockOrder from "@/data/celpip_sw_mock_order.json";
import { getSupabaseClient } from "@/lib/supabase";
import { catalogCache, DEFAULT_CATALOG_STALE_TIME } from "@/lib/catalogCache";
import {
  PTE_MODULES_META,
  getSeedPteItemsByModule,
  type PteDescribeImageChartData,
  type PteModuleSlug,
  type PteQuestionItem,
} from "@/lib/pteCoreData";
import {
  SPEAKING_QUESTIONS_BANK,
  type CompareOptionCard,
} from "@/lib/speakingQuestionsData";
import { COMPREHENSION_SETS_BANK } from "@/lib/comprehensionQuestionsData";
import { HIGH_FREQUENCY_TOPICS } from "@/components/frequencyTopicsData";
import MOCK_QUESTIONS_EXTRA from "@/src/data/mock-questions.json";
import type { ExamType } from "@/components/PlatformContext";

/**
 * Optimized column projections for catalog and list views
 * Avoids retrieving heavy text columns ('passage', full 'content' JSONB) in list queries.
 */
export const CATALOG_COLUMNS_EXAM_QUESTIONS =
  "id, exam_type, skill, task_code, task_title, question_number, title, difficulty, is_prediction, status, curation_tier, quality_score, prep_seconds, duration_seconds, min_words, max_words, content, created_at";

export const CATALOG_COLUMNS_QUESTIONS =
  "id, exam, skill, task_id, title, curation_tier, status, content, metadata";

const VISUAL_TASK_CODES = new Set([
  "di",
  "describe_image",
  "celpip_s3",
  "celpip_s4",
  "celpip_s5",
  "celpip_s8",
  "celpip_r2",
  "tef_eo1",
  "tef_eo2",
  "tcf_eo2",
  "tcf_eo3",
]);

export function isVisualTaskCode(taskCode?: string | null): boolean {
  if (!taskCode) return false;
  const norm = taskCode.toLowerCase().trim().replace(/-/g, "_");
  return VISUAL_TASK_CODES.has(norm);
}

export function getDefaultVisualInstruction(
  exam: ExamKey | string,
  taskCode: string
): string {
  const norm = (taskCode || "").toLowerCase().trim().replace(/-/g, "_");
  const lowerExam = (exam || "").toLowerCase();

  if (norm === "di" || norm === "describe_image") {
    return "Look at the image below. In 25 seconds, please speak into the microphone and describe in detail what the image is showing. You will have 40 seconds to give your response.";
  }
  if (norm === "celpip_s3" || (lowerExam.includes("celpip") && norm === "3")) {
    return "Describe some things that are happening in the picture below as well as you can. The person with whom you are speaking cannot see the picture.";
  }
  if (norm === "celpip_s4" || (lowerExam.includes("celpip") && norm === "4")) {
    return "In this picture, what do you think will most probably happen next?";
  }
  if (norm === "celpip_s5" || (lowerExam.includes("celpip") && norm === "5")) {
    return "Compare the two options shown below and persuade your friend/colleague why your chosen option is better.";
  }
  if (norm === "celpip_s8" || (lowerExam.includes("celpip") && norm === "8")) {
    return "You are in an unusual situation. Call a friend or store associate and describe in detail what is in the picture.";
  }
  if (norm === "celpip_r2") {
    return "Examine the diagram/schedule carefully and answer the reading comprehension questions based on the information shown.";
  }
  if (norm === "tef_eo1" || (lowerExam.includes("tef") && norm === "1")) {
    return "Vous avez lu cette annonce. Vous téléphonez pour obtenir des renseignements complémentaires (posez une dizaine de questions).";
  }
  if (norm === "tef_eo2" || (lowerExam.includes("tef") && norm === "2")) {
    return "Vous avez vu cette publicité. Présentez le document à un(e) ami(e) et convainquez-le/la d'y participer avec vous.";
  }
  if (norm === "tcf_eo2" || norm === "tcf_eo3" || (lowerExam.includes("tcf") && (norm === "2" || norm === "3"))) {
    return "Interagissez avec l'examinateur en vous appuyant sur la situation et le document visuel ci-dessous.";
  }
  if (lowerExam.includes("tcf") || lowerExam.includes("tef")) {
    return "Observez attentivement le document visuel ci-dessous et répondez à la consigne.";
  }
  return "Look at the visual document below and respond according to the official task instructions.";
}

/* ============================================================================
   1. UNIFIED TYPES
   ============================================================================ */

export type ExamKey = "celpip" | "pte" | "tcf" | "tef";
export type SkillKey = "speaking" | "writing" | "reading" | "listening";
export type Difficulty = "Easy" | "Medium" | "Hard";
export type EngineKind = "writing" | "speaking" | "fib" | "mcq";

export interface DropdownGap {
  index: number;
  options: string[];
  answer: string;
}

export interface McqItem {
  prompt: string;
  options: string[];
  option_images?: string[];
  question_audio_url?: string;
  question_transcript?: string;
  segment_index?: number;
  correct_answer: string | string[];
  explanation_fa?: string;
}

export interface ListeningAudioSegment {
  index: number;
  label: string;
  audio_url: string;
  transcript?: string;
  image_url?: string;
}

export interface QuestionContent {
  source_type?: "official" | "recall" | "original";
  prompt_text?: string;
  passage_text?: string;
  document_2?: string;
  audio_script?: string;
  audio_url?: string;
  video_url?: string;
  audio_segments?: ListeningAudioSegment[];
  audio_only_questions?: boolean;
  image_url?: string;
  options?: string[];
  dropdown_gaps?: DropdownGap[];
  correct_answer?: string | string[];
  explanation_fa?: string;
  sample_answer?: string;
  /* Optional extensions (kept inside `content`, never at the top level) */
  fa_translation?: string;
  key_points?: string[];
  image_key_elements?: string[];
  chart_data?: PteDescribeImageChartData;
  reorder_items?: string[]; // paragraphs in the CORRECT order
  email_bullets?: string[];
  email_tone?: "formal" | "informal";
  email_recipient?: string;
  inline_cloze_text?: string;
  survey_options?: [string, string];
  mcq_items?: McqItem[]; // multi-question reading/listening sets
  compare_options?: CompareOptionCard[];
  compare_counter_option?: CompareOptionCard;
  compare_step1_prompt?: string;
  compare_step2_prompt?: string;
  shablons?: { label: string; phrase: string; fa: string }[];
  suggested_vocab?: { word: string; fa: string }[];
  examiner_replies?: { questionTopic: string; examinerResponse: string; faTranslation: string }[];
  diagram_table?: { title: string; headers: string[]; rows: string[][] };
  audio_speakers?: string;
  visual_type?: string;
  doc1?: string;
  doc2?: string;
}

export interface ExamQuestionMetadata {
  frequency?: "high" | "medium" | "standard";
  difficulty?: "easy" | "medium" | "hard";
  mock_set_id?: string | null;
  image_url?: string;
  [key: string]: any;
}

export type QuestionStatus = "published" | "quarantined" | "archived";
export type CurationTier = "Official Replica" | "Predicted" | "Standard";

export interface ExamQuestion {
  id: string;
  exam_type: ExamKey;
  skill: SkillKey;
  task_code: string;
  task_title: string;
  question_number?: string;
  title: string;
  difficulty: Difficulty;
  is_prediction?: boolean;
  source_type?: "official" | "recall" | "original";
  status?: QuestionStatus;
  curation_tier?: CurationTier;
  quality_score?: number;
  audit_notes?: string;
  frequency?: "High" | "Medium" | "Low" | "high" | "medium" | "standard" | string;
  content: QuestionContent;
  metadata?: ExamQuestionMetadata;
  prep_seconds?: number;
  duration_seconds?: number;
  min_words?: number;
  max_words?: number;
}

/* ============================================================================
   2. OFFICIAL TASK CATALOG (single source of truth for tasks per exam/skill)
   ============================================================================ */

export interface TaskDef {
  code: string;
  title: string;
  fa: string;
  titleFa?: string;
  desc?: string;
  engine: EngineKind;
  prep?: number;
  duration?: number;
  min?: number;
  max?: number;
}

export const EXAM_KEYS: ExamKey[] = ["celpip", "pte", "tcf", "tef"];
export const SKILL_KEYS: SkillKey[] = [
  "speaking",
  "writing",
  "reading",
  "listening",
];

export const EXAM_LABEL: Record<ExamKey, string> = {
  celpip: "CELPIP",
  pte: "PTE Core",
  tcf: "TCF",
  tef: "TEF",
};

export interface ExamMeta {
  key: ExamKey;
  label: string;
  fullTitle: string;
  lang: "en" | "fr";
  langLabel: string;
  flag: string;
  flags: string;
  desc: string;
}

export const EXAM_CATALOG: ExamMeta[] = [
  {
    key: "celpip",
    label: "CELPIP",
    fullTitle: "CELPIP General",
    lang: "en",
    langLabel: "انگلیسی",
    flag: "",
    flags: "",
    desc: "آزمون جنرال مهاجرت کانادا (IRCC)",
  },
  {
    key: "pte",
    label: "PTE Core",
    fullTitle: "PTE Core",
    lang: "en",
    langLabel: "انگلیسی",
    flag: "",
    flags: "",
    desc: "آزمون پیرسون جنرال مهاجرت کانادا",
  },
  {
    key: "tcf",
    label: "TCF Canada",
    fullTitle: "TCF Canada",
    lang: "fr",
    langLabel: "فرانسوی",
    flag: "",
    flags: "",
    desc: "سنجش فرانسوی وزارت آموزش فرانسه",
  },
  {
    key: "tef",
    label: "TEF Canada",
    fullTitle: "TEF Canada",
    lang: "fr",
    langLabel: "فرانسوی",
    flag: "",
    flags: "",
    desc: "سنجش فرانسوی اتاق بازرگانی پاریس",
  },
];

export interface SkillMeta {
  title: string;
  subFa: string;
  short: string;
  icon: string;
}

export function getSkillMeta(skill: SkillKey, exam: ExamKey): SkillMeta {
  const isFrench = exam === "tcf" || exam === "tef";
  if (isFrench) {
    switch (skill) {
      case "listening":
        return {
          title: "Compréhension Orale",
          subFa: "شنیداری",
          short: "CO",
          icon: "🎧",
        };
      case "reading":
        return {
          title: "Compréhension Écrite",
          subFa: "درک مطلب",
          short: "CE",
          icon: "📖",
        };
      case "writing":
        return {
          title: "Expression Écrite",
          subFa: "نگارش",
          short: "EE",
          icon: "✍️",
        };
      case "speaking":
        return {
          title: "Expression Orale",
          subFa: "مکالمه",
          short: "EO",
          icon: "🎙️",
        };
    }
  }
  switch (skill) {
    case "listening":
      return {
        title: "Listening",
        subFa: "شنیداری",
        short: "L",
        icon: "🎧",
      };
    case "reading":
      return {
        title: "Reading",
        subFa: "درک مطلب",
        short: "R",
        icon: "📖",
      };
    case "writing":
      return {
        title: "Writing",
        subFa: "نگارش",
        short: "W",
        icon: "✍️",
      };
    case "speaking":
      return {
        title: "Speaking",
        subFa: "مکالمه",
        short: "S",
        icon: "🎙️",
      };
  }
}

export const SKILL_LABEL: Record<SkillKey, { en: string; fa: string; icon: string }> = {
  speaking: { en: "Speaking", fa: "مکالمه", icon: "🎙️" },
  writing: { en: "Writing", fa: "نگارش", icon: "✍️" },
  reading: { en: "Reading", fa: "درک مطلب", icon: "📖" },
  listening: { en: "Listening", fa: "درک شنیداری", icon: "🎧" },
};

const celpipSpeaking: TaskDef[] = [
  ["Giving Advice", "نصیحت و راهنمایی", 30, 90],
  ["Talking about a Personal Experience", "تجربه شخصی", 30, 60],
  ["Describing a Scene", "توصیف تصویر", 30, 60],
  ["Making Predictions", "پیش‌بینی", 30, 60],
  ["Comparing and Persuading", "مقایسه و متقاعدسازی", 60, 60],
  ["Dealing with a Difficult Situation", "موقعیت دشوار", 60, 60],
  ["Expressing Opinions", "بیان نظر", 30, 90],
  ["Describing an Unusual Situation", "توصیف موقعیت غیرعادی", 30, 60],
].map(([t, fa, prep, dur], i) => ({
  code: `celpip_s${i + 1}`,
  title: `Task ${i + 1}: ${t}`,
  fa: `${fa as string}`,
  engine: "speaking" as const,
  prep: prep as number,
  duration: dur as number,
}));

export const TASK_CATALOG: Record<ExamKey, Record<SkillKey, TaskDef[]>> = {
  celpip: {
    speaking: celpipSpeaking,
    writing: [
      { code: "celpip_w1", title: "Task 1: Writing an Email", fa: "نوشتن ایمیل", engine: "writing", duration: 1620, min: 150, max: 200 },
      { code: "celpip_w2", title: "Task 2: Responding to Survey Questions", fa: "پاسخ به نظرسنجی", engine: "writing", duration: 1560, min: 150, max: 200 },
    ],
    reading: [
      { code: "celpip_r1", title: "Part 1: Reading Correspondence", fa: "درک نامه‌ها", engine: "mcq" },
      { code: "celpip_r2", title: "Part 2: Reading to Apply a Diagram", fa: "درک نمودار", engine: "mcq" },
      { code: "celpip_r3", title: "Part 3: Reading for Information", fa: "درک اطلاعات", engine: "mcq" },
      { code: "celpip_r4", title: "Part 4: Reading for Viewpoints", fa: "درک دیدگاه‌ها", engine: "mcq" },
    ],
    listening: [
      { code: "celpip_l1", title: "Part 1: Listening to Problem Solving", fa: "حل مسئله", engine: "mcq" },
      { code: "celpip_l2", title: "Part 2: Listening to a Daily Life Conversation", fa: "مکالمه روزمره", engine: "mcq" },
      { code: "celpip_l3", title: "Part 3: Listening for Information", fa: "درک اطلاعات", engine: "mcq" },
      { code: "celpip_l4", title: "Part 4: Listening to a News Item", fa: "اخبار رادیویی", engine: "mcq" },
      { code: "celpip_l5", title: "Part 5: Listening to a Discussion", fa: "جلسه کاری و سناریو", engine: "mcq" },
      { code: "celpip_l6", title: "Part 6: Listening for Viewpoints", fa: "تحلیل دیدگاه‌ها", engine: "mcq" },
    ],
  },
  pte: {
    speaking: [
      { code: "ra", title: "RA — Read Aloud", fa: "روانخوانی متن", engine: "speaking", prep: 35, duration: 40 },
      { code: "rs", title: "RS — Repeat Sentence", fa: "تکرار جمله", engine: "speaking", prep: 0, duration: 40 },
      { code: "di", title: "DI — Describe Image", fa: "توصیف تصویر", engine: "speaking", prep: 25, duration: 40 },
      { code: "rts", title: "RTS — Respond to a Situation", fa: "پاسخ به موقعیت", engine: "speaking", prep: 20, duration: 40 },
      { code: "asq", title: "ASQ — Answer Short Question", fa: "پاسخ کوتاه", engine: "speaking", prep: 0, duration: 10 },
    ],
    writing: [
      { code: "swt", title: "SWT — Summarize Written Text", fa: "خلاصه‌نویسی متن (۲۵–۵۰ کلمه)", engine: "writing", duration: 600, min: 25, max: 50 },
      { code: "we", title: "WE — Write Email", fa: "نوشتن ایمیل (۸۰–۱۲۰ کلمه)", engine: "writing", duration: 540, min: 80, max: 120 },
    ],
    reading: [
      { code: "fib_rw", title: "FIB-RW — Reading & Writing: Fill in the Blanks", fa: "جای‌خالی با لیست کشویی", engine: "fib" },
      { code: "mcm_r", title: "MCM-R — Multiple Choice, Multiple Answers", fa: "چندگزینه‌ای چندپاسخه", engine: "mcq" },
      { code: "ro", title: "RO — Re-order Paragraphs", fa: "مرتب‌سازی پاراگراف‌ها", engine: "fib" },
      { code: "fib_r", title: "FIB-R — Reading: Fill in the Blanks", fa: "جای‌خالی با بانک کلمات", engine: "fib" },
      { code: "mcs_r", title: "MCS-R — Multiple Choice, Single Answer", fa: "چندگزینه‌ای تک‌پاسخه", engine: "mcq" },
    ],
    listening: [
      { code: "sst", title: "SST — Summarize Spoken Text", fa: "خلاصه متن شنیداری (۲۰–۳۰ کلمه در ۸ دقیقه)", engine: "writing", duration: 480, min: 20, max: 30 },
      { code: "mcm_l", title: "MCM-L — Multiple Choice, Multiple Answers", fa: "چندگزینه‌ای چندپاسخه شنیداری", engine: "mcq" },
      { code: "fib_l", title: "FIB-L — Listening: Fill in the Blanks", fa: "جای‌خالی هنگام شنیدن", engine: "fib" },
      { code: "mcs_l", title: "MCS-L — Multiple Choice, Single Answer", fa: "چندگزینه‌ای تک‌پاسخه شنیداری", engine: "mcq" },
      { code: "smw", title: "SMW — Select Missing Word", fa: "انتخاب کلمه جایگزین بوق", engine: "mcq" },
      { code: "hiw", title: "HIW — Highlight Incorrect Words", fa: "یافتن کلمات مغایر با صوت", engine: "fib" },
      { code: "wfd", title: "WFD — Write from Dictation", fa: "دیکته جملات پایانی", engine: "fib" },
    ],
  },
  tcf: {
    speaking: [
      { code: "tcf_eo1", title: "Tâche 1: Entretien dirigé (Sans prép • 2 min)", fa: "مصاحبه هدایت‌شده (بدون آمادگی • ۲ دقیقه)", engine: "speaking", prep: 0, duration: 120 },
      { code: "tcf_eo2", title: "Tâche 2: Exercice en interaction (2 min prép • 3m30s)", fa: "تمرین تعاملی و پرسش‌گری (۲ دقیقه آمادگی • ۳:۳۰ مکالمه)", engine: "speaking", prep: 120, duration: 210 },
      { code: "tcf_eo3", title: "Tâche 3: Expression d'un point de vue (Sans prép • 4m30s)", fa: "بیان دیدگاه و مونولوگ استدلالی (بدون آمادگی • ۴:۳۰)", engine: "speaking", prep: 0, duration: 270 },
    ],
    writing: [
      { code: "tcf_ee1", title: "Tâche 1: Message court (60–120 mots)", fa: "پیام کوتاه و اطلاع‌رسانی (۶۰ تا ۱۲۰ کلمه)", engine: "writing", duration: 900, min: 60, max: 120 },
      { code: "tcf_ee2", title: "Tâche 2: Article / Récit d'expérience (120–150 mots)", fa: "مقاله وبلاگ / روایت تجربه (۱۲۰ تا ۱۵۰ کلمه)", engine: "writing", duration: 1200, min: 120, max: 150 },
      { code: "tcf_ee3", title: "Tâche 3: Synthèse et argumentation (120–180 mots)", fa: "خلاصه دو سند متضاد و بیان دیدگاه (۱۲۰ تا ۱۸۰ کلمه)", engine: "writing", duration: 1500, min: 120, max: 180 },
    ],
    reading: [
      { code: "tcf_ce1", title: "Niveau 1: Messages courts et avis (A1–A2)", fa: "سطح ۱: پیام‌های کوتاه و اطلاعیه‌ها (A1-A2)", engine: "mcq" },
      { code: "tcf_ce2", title: "Niveau 2: Articles et textes informatifs (B1–B2)", fa: "سطح ۲: مقالات مطبوعاتی و متون تحلیلی (B1-B2)", engine: "mcq" },
      { code: "tcf_ce3", title: "Niveau 3: Textes complexes et spécialisés (C1–C2)", fa: "سطح ۳: متون تخصصی و آکادمیک پیشرفته (C1-C2)", engine: "mcq" },
      { code: "tcf_ce", title: "Compréhension écrite (Global)", fa: "درک مطلب جامع (۳۹ سوال)", engine: "mcq" },
    ],
    listening: [
      { code: "tcf_co1", title: "Niveau 1: Situations quotidiennes (A1–A2)", fa: "سطح ۱: موقعیت‌های روزمره و اطلاعیه‌ها (A1-A2)", engine: "mcq" },
      { code: "tcf_co2", title: "Niveau 2: Conversations et émissions radio (B1–B2)", fa: "سطح ۲: گفتگوها و برنامه‌های رادیویی (B1-B2)", engine: "mcq" },
      { code: "tcf_co3", title: "Niveau 3: Conférences et débats complexes (C1–C2)", fa: "سطح ۳: سخنرانی‌ها و مناظرات تخصصی (C1-C2)", engine: "mcq" },
      { code: "tcf_co", title: "Compréhension orale (Global)", fa: "درک شنیداری جامع (۳۹ سوال)", engine: "mcq" },
    ],
  },
  tef: {
    speaking: [
      { code: "tef_eo1", title: "Section A: Obtenir des informations (1 min prép + 5 min)", fa: "بخش A: کسب اطلاعات از روی آگهی (۱ دقیقه آمادگی + ۵ دقیقه)", engine: "speaking", prep: 60, duration: 300 },
      { code: "tef_eo2", title: "Section B: Convaincre un ami (1 min prép + 10 min)", fa: "بخش B: متقاعدسازی و استدلال شفاهی (۱ دقیقه آمادگی + ۱۰ دقیقه)", engine: "speaking", prep: 60, duration: 600 },
    ],
    writing: [
      { code: "tef_a", title: "Section A: Faits divers (≥ 80 mots)", fa: "بخش A: تکمیل خبر روزنامه (حداقل ۸۰ کلمه • ۲۵ دقیقه)", engine: "writing", duration: 1500, min: 80, max: 200 },
      { code: "tef_b", title: "Section B: Argumenter (≥ 200 mots)", fa: "بخش B: نامه استدلالی به سردبیر (حداقل ۲۰۰ کلمه • ۳۵ دقیقه)", engine: "writing", duration: 2100, min: 200, max: 350 },
    ],
    reading: [
      { code: "tef_ce1", title: "Section 1: Documents quotidiens & Lecture rapide (A2–B1)", fa: "بخش ۱: اسناد روزمره، تابلوها و خوانش سریع گراف‌ها (A2-B1)", engine: "mcq" },
      { code: "tef_ce2", title: "Section 2: Phrases & Textes lacunaires (B1–B2)", fa: "بخش ۲: تکمیل جملات و متون ناقص واژگانی و گرامری (B1-B2)", engine: "mcq" },
      { code: "tef_ce3", title: "Section 3: Documents administratifs & Presse (B2–C1)", fa: "بخش ۳: متون اداری، حرفه‌ای و مقالات مطبوعاتی (B2-C1)", engine: "mcq" },
      { code: "tef_ce", title: "Compréhension écrite (Global — 40 QCM)", fa: "درک مطلب جامع (۴۰ سوال • ۶۰ دقیقه)", engine: "mcq" },
    ],
    listening: [
      { code: "tef_co1", title: "Section 1: Dialogues illustrés, Annonces & Messages (A2–B1)", fa: "بخش ۱: مکالمات تصویری، پیام‌های تلفنی و اطلاعیه‌ها (A2-B1)", engine: "mcq" },
      { code: "tef_co2", title: "Section 2: Sondages radio, Micro-trottoirs & Chroniques (B1–B2)", fa: "بخش ۲: نظرسنجی‌های خیابانی و برنامه‌های رادیویی (B1-B2)", engine: "mcq" },
      { code: "tef_co3", title: "Section 3: Interviews, Reportages & Phrases rapides (B2–C1)", fa: "بخش ۳: مصاحبه‌ها، گزارش‌های تحلیلی و جملات سریع (B2-C1)", engine: "mcq" },
      { code: "tef_co", title: "Compréhension orale (Global — 40 QCM)", fa: "درک شنیداری جامع (۴۰ سوال • ۴۰ دقیقه)", engine: "mcq" },
    ],
  },
};

export function getTasks(exam: ExamKey, skill: SkillKey): TaskDef[] {
  return TASK_CATALOG[exam]?.[skill] ?? [];
}

export function canonicalExamKey(s?: string): ExamKey | undefined {
  if (!s) return undefined;
  const lower = s.trim().toLowerCase().replace(/[-_]/g, "");
  if (lower === "celpip") return "celpip";
  if (lower === "pte" || lower === "ptecore") return "pte";
  if (lower === "tcf" || lower === "tcfcanada") return "tcf";
  if (lower === "tef" || lower === "tefcanada") return "tef";
  return undefined;
}

export function canonicalTaskCode(rawCode: string, exam?: string, skill?: string): string {
  if (!rawCode) return "";
  const code = rawCode.trim().toLowerCase();
  const clean = code.replace(/[-_]/g, "");

  // 1. PTE Core Mappings
  if (clean === "readaloud" || clean === "ra") return "ra";
  if (clean === "repeatsentence" || clean === "rs") return "rs";
  if (clean === "describeimage" || clean === "di") return "di";
  if (
    clean === "respondsituation" ||
    clean === "respondtosituation" ||
    clean === "rts"
  ) return "rts";
  if (clean === "answershortquestion" || clean === "asq") return "asq";
  if (clean === "summarizewrittentext" || clean === "swt") return "swt";
  if (clean === "writeemail" || clean === "we") return "we";
  if (clean === "rwfillblanks" || clean === "fibrw") return "fib_rw";
  if (clean === "mcmreading" || clean === "mcmr") return "mcm_r";
  if (clean === "reorderparagraphs" || clean === "reorder" || clean === "ro") return "ro";
  if (clean === "rfillblanks" || clean === "fibr") return "fib_r";
  if (clean === "mcsreading" || clean === "mcsr") return "mcs_r";
  if (clean === "summarizespokentext" || clean === "sst") return "sst";
  if (clean === "mcmlistening" || clean === "mcml") return "mcm_l";
  if (clean === "listeningfillblanks" || clean === "fibl") return "fib_l";
  if (clean === "mcslistening" || clean === "mcsl") return "mcs_l";
  if (clean === "selectmissingword" || clean === "smw") return "smw";
  if (clean === "highlightincorrectwords" || clean === "hiw") return "hiw";
  if (clean === "writefromdictation" || clean === "wfd") return "wfd";

  // 2. CELPIP Mappings
  const normExam = canonicalExamKey(exam);
  if (normExam === "celpip" || (!normExam && (code.startsWith("celpip") || clean.startsWith("celpip")))) {
    const m = clean.match(/^(?:celpip)?([swrl])(\d)$/);
    if (m) {
      return `celpip_${m[1]}${m[2]}`;
    }
    const numMatch = clean.match(/^\d+$/);
    if (numMatch && skill) {
      const s = skill.toLowerCase();
      if (s.startsWith("speak")) return `celpip_s${numMatch[0]}`;
      if (s.startsWith("writ")) return `celpip_w${numMatch[0]}`;
      if (s.startsWith("read")) return `celpip_r${numMatch[0]}`;
      if (s.startsWith("listen")) return `celpip_l${numMatch[0]}`;
    }
    if (clean === "givingadvice" || clean.includes("advice")) return "celpip_s1";
    if (clean === "personalexperience" || clean.includes("personal")) return "celpip_s2";
    if (clean === "describingascene" || clean === "describingscene" || clean.includes("scene")) return "celpip_s3";
    if (clean === "makingpredictions" || clean.includes("prediction")) return "celpip_s4";
    if (clean === "comparingpersuading" || clean === "comparingandpersuading" || clean.includes("persuading")) return "celpip_s5";
    if (clean === "difficultsituation" || clean.includes("difficult")) return "celpip_s6";
    if (clean === "expressingopinions" || clean.includes("opinions")) return "celpip_s7";
    if (clean === "unusualsituation" || clean.includes("unusual")) return "celpip_s8";
    if (clean === "writinganemail" || clean === "writingemail" || clean.includes("email") || clean.includes("task1")) return "celpip_w1";
    if (clean === "survey" || clean === "respondingtosurvey" || clean.includes("survey") || clean.includes("task2")) return "celpip_w2";
    if (clean === "correspondence") return "celpip_r1";
    if (clean === "diagram") return "celpip_r2";
    if (clean === "information") return "celpip_r3";
    if (clean === "viewpoints") return "celpip_r4";
    if (clean === "problemsolving") return "celpip_l1";
    if (clean === "dailylife") return "celpip_l2";
  }

  // 3. TCF / TEF Mappings
  if (normExam === "tcf" || clean.startsWith("tcf")) {
    const numMatch = clean.match(/^\d+$/);
    if (numMatch && skill) {
      const s = skill.toLowerCase();
      if (s.startsWith("speak")) return `tcf_eo${numMatch[0]}`;
      if (s.startsWith("writ")) return `tcf_ee${numMatch[0]}`;
      if (s.startsWith("read")) return `tcf_ce${numMatch[0]}`;
      if (s.startsWith("listen")) return `tcf_co${numMatch[0]}`;
    }
    const m = clean.match(/^(?:tcf)?(eo|ee|ce|co)(?:p)?(\d)$/);
    if (m) return `tcf_${m[1]}${m[2]}`;
    if (clean.includes("ce") || clean.includes("read")) return "tcf_ce";
    if (clean.includes("co") || clean.includes("listen")) return "tcf_co";
  }

  if (normExam === "tef" || clean.startsWith("tef")) {
    if (clean.includes("ee1")) return "tef_a";
    if (clean.includes("ee2")) return "tef_b";
    const numMatch = clean.match(/^\d+$/);
    if (numMatch && skill) {
      const s = skill.toLowerCase();
      if (s.startsWith("speak")) return `tef_eo${numMatch[0]}`;
      if (s.startsWith("writ")) return numMatch[0] === "1" ? `tef_a` : `tef_b`;
      if (s.startsWith("read")) return `tef_ce${numMatch[0]}`;
      if (s.startsWith("listen")) return `tef_co${numMatch[0]}`;
    }
    const m = clean.match(/^(?:tef)?(eo|ce|co)(\d)$/);
    if (m) return `tef_${m[1]}${m[2]}`;
    if (clean === "tefa" || clean === "a") return "tef_a";
    if (clean === "tefb" || clean === "b") return "tef_b";
    if (clean.includes("ce") || clean.includes("read")) return "tef_ce";
    if (clean.includes("co") || clean.includes("listen")) return "tef_co";
  }

  return rawCode;
}

export function findTask(code: string): TaskDef | undefined {
  const norm = canonicalTaskCode(code);
  for (const exam of EXAM_KEYS) {
    for (const skill of SKILL_KEYS) {
      const hit = TASK_CATALOG[exam][skill].find(
        (t) =>
          t.code === code ||
          t.code === norm ||
          normTaskCode(t.code) === normTaskCode(code) ||
          normTaskCode(t.code) === normTaskCode(norm)
      );
      if (hit) return hit;
    }
  }
  return undefined;
}

export function engineForTask(code: string): EngineKind {
  const norm = canonicalTaskCode(code) || code;
  const task = findTask(norm) || findTask(code);
  if (task) return task.engine;
  const c = norm.toLowerCase();
  if (
    c.startsWith("celpip_s") ||
    c.startsWith("tcf_eo") ||
    c.startsWith("tef_eo") ||
    ["ra", "rs", "di", "rts", "asq"].includes(c) ||
    c.includes("speak") ||
    c.includes("aloud")
  ) {
    return "speaking";
  }
  if (
    c.startsWith("celpip_w") ||
    c.startsWith("tcf_ee") ||
    c.startsWith("tef_") ||
    ["swt", "we", "sst"].includes(c) ||
    c.includes("writ") ||
    c.includes("email")
  ) {
    return "writing";
  }
  if (["fib_rw", "fib_r", "fib_l", "ro", "wfd", "hiw"].includes(c) || c.includes("fib") || c.includes("blank")) {
    return "fib";
  }
  return "mcq";
}

export function examKeyFromType(exam: ExamType): ExamKey {
  return exam === "PTE Core" ? "pte" : (exam.toLowerCase() as ExamKey);
}

export function examTypeFromKey(key: ExamKey): ExamType {
  return key === "pte" ? "PTE Core" : (key.toUpperCase() as ExamType);
}

export function isExamKey(v: string): v is ExamKey {
  return canonicalExamKey(v) !== undefined;
}

export function isSkillKey(v: string): v is SkillKey {
  return (SKILL_KEYS as string[]).includes(v);
}

/* ============================================================================
   3. SEED ADAPTERS — convert every legacy bank into the unified interface
   ============================================================================ */

const PTE_CODE: Record<PteModuleSlug, string> = {
  "read-aloud": "ra",
  "repeat-sentence": "rs",
  "describe-image": "di",
  "respond-to-situation": "rts",
  "answer-short-question": "asq",
  "summarize-written-text": "swt",
  "write-email": "we",
  "rw-fill-blanks": "fib_rw",
  "mcm-reading": "mcm_r",
  "reorder-paragraphs": "ro",
  "r-fill-blanks": "fib_r",
  "mcs-reading": "mcs_r",
  "summarize-spoken-text": "sst",
  "mcm-listening": "mcm_l",
  "listening-fill-blanks": "fib_l",
  "mcs-listening": "mcs_l",
  "select-missing-word": "smw",
  "highlight-incorrect-words": "hiw",
  "write-from-dictation": "wfd",
};

function difficultyFromBadge(badge?: string): Difficulty {
  const m = badge?.match(/\d+/);
  if (!m) return "Medium";
  const n = Number(m[0]);
  if (n >= 9) return "Hard";
  if (n === 8) return "Medium";
  return "Easy";
}

function pteToUnified(it: PteQuestionItem): ExamQuestion {
  const code = PTE_CODE[it.moduleSlug];
  const task = findTask(code);
  const num = it.questionCode?.match(/(\d+)\s*$/)?.[1] ?? it.id.replace(/\D+/g, "");
  const content: QuestionContent = {
    explanation_fa: it.scoringNotesFa,
    sample_answer: it.modelAnswer,
    key_points: it.keyPoints,
    fa_translation: it.faPromptTranslation,
  };

  switch (it.moduleSlug) {
    case "read-aloud":
      content.passage_text = it.readAloudOrAudioText;
      content.prompt_text = it.readAloudOrAudioText;
      break;
    case "repeat-sentence":
      content.audio_script = it.readAloudOrAudioText;
      break;
    case "answer-short-question":
      content.audio_script = it.promptText;
      content.correct_answer = it.readAloudOrAudioText;
      break;
    case "describe-image":
      content.chart_data = it.chartData;
      content.prompt_text = it.chartData?.chartTitle;
      break;
    case "respond-to-situation":
      content.prompt_text = it.promptText;
      break;
    case "summarize-written-text":
      content.passage_text = it.passageText;
      break;
    case "write-email":
      content.prompt_text = it.promptText;
      content.email_bullets = it.emailBullets;
      break;
    case "rw-fill-blanks":
      content.passage_text = it.clozePassage;
      content.dropdown_gaps = (it.dropdownBlanks || []).map((b) => ({
        index: b.blankNumber,
        options: [...b.options],
        answer: b.options[b.correctIdx],
      }));
      content.explanation_fa =
        (it.dropdownBlanks || [])
          .map((b) => `(${b.blankNumber}) ${b.explanationFa}`)
          .join("\n") || it.scoringNotesFa;
      break;
    case "r-fill-blanks":
      content.prompt_text =
        "In the text below some words are missing. Drag words from the box below to the appropriate place in the text.";
      content.passage_text = it.clozePassage;
      content.options = it.wordBankOptions;
      content.dropdown_gaps = (it.wordBankBlanks || []).map((b) => ({
        index: b.blankNumber,
        options: [],
        answer: b.correctWord,
      }));
      content.explanation_fa =
        (it.wordBankBlanks || [])
          .map((b) => `(${b.blankNumber}) ${b.explanationFa}`)
          .join("\n") || it.scoringNotesFa;
      break;
    case "reorder-paragraphs":
      content.prompt_text =
        "The text boxes in the left panel have been placed in a random order. Restore the original order by dragging and dropping them into the right panel.";
      content.passage_text = (it.reorderItems || []).map((r) => r.text).join("\n\n");
      content.reorder_items = [...(it.reorderItems || [])]
        .sort((a, b) => a.correctPosition - b.correctPosition)
        .map((r) => r.text);
      break;
    case "mcm-reading":
    case "mcs-reading": {
      const choices = it.mcqChoices || [];
      const correct = choices.filter((c) => c.isCorrect).map((c) => c.text);
      content.passage_text = it.passageText;
      content.prompt_text = it.mcqQuestionPrompt;
      content.options = choices.map((c) => c.text);
      content.correct_answer =
        it.moduleSlug === "mcm-reading" ? correct : correct[0];
      break;
    }
    case "mcm-listening":
    case "mcs-listening":
    case "select-missing-word": {
      const choices = it.mcqChoices || [];
      const correct = choices.filter((c) => c.isCorrect).map((c) => c.text);
      content.audio_script = it.readAloudOrAudioText;
      content.prompt_text = it.mcqQuestionPrompt;
      content.options = choices.map((c) => c.text);
      content.correct_answer =
        it.moduleSlug === "mcm-listening" ? correct : correct[0];
      break;
    }
    case "highlight-incorrect-words":
      content.passage_text = it.passageText;
      content.audio_script = it.readAloudOrAudioText;
      content.correct_answer = it.hiwWrongWords || [];
      content.prompt_text =
        "You will hear a recording. Below is a transcription of the recording. Some words in the transcription differ from what the speaker(s) said. Please click on the words that are different.";
      break;
    case "summarize-spoken-text":
      content.audio_script = it.readAloudOrAudioText;
      break;
    case "listening-fill-blanks": {
      const blanks = it.listeningBlanks || [];
      content.passage_text = it.clozePassage;
      content.audio_script = it.readAloudOrAudioText;
      content.dropdown_gaps = blanks.map((b) => ({
        index: b.blankNumber,
        options: [],
        answer: b.correctWord,
      }));
      content.explanation_fa =
        blanks.map((b) => `(${b.blankNumber}) ${b.hintFa}`).join("\n") ||
        it.scoringNotesFa;
      break;
    }
    case "write-from-dictation":
      content.audio_script = it.readAloudOrAudioText;
      content.correct_answer = it.readAloudOrAudioText;
      break;
  }

  return {
    id: `pte-${code}-${num || it.id}`,
    exam_type: "pte",
    skill: it.skill,
    task_code: code,
    task_title: task?.title ?? it.moduleSlug,
    question_number: `#${num || it.id}`,
    title: it.title,
    difficulty: difficultyFromBadge(it.levelBadge),
    is_prediction: Boolean(it.isCoreP),
    content,
    prep_seconds: it.prepSeconds ?? task?.prep,
    duration_seconds: it.recordOrWorkSeconds ?? task?.duration,
    min_words: it.wordMin ?? task?.min,
    max_words: it.wordMax ?? task?.max,
  };
}

function makeCelpipSceneSvg(title: string, elements: string[]): string {
  const items = elements
    .slice(0, 4)
    .map(
      (el, i) =>
        `<rect x="25" y="${80 + i * 36}" width="550" height="28" rx="6" fill="#F8FAFC" stroke="#CBD5E1"/>` +
        `<circle cx="42" cy="${94 + i * 36}" r="5" fill="#0EA5E9"/>` +
        `<text x="58" y="${98 + i * 36}" font-family="system-ui, sans-serif" font-size="12" fill="#1E293B">${el.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").slice(0, 75)}</text>`
    )
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 250" width="100%" height="100%"><rect width="600" height="250" rx="10" fill="#F1F5F9" stroke="#94A3B8" stroke-width="2"/><rect x="20" y="16" width="560" height="42" rx="6" fill="#1E293B"/><text x="36" y="42" font-family="system-ui, sans-serif" font-size="14" font-weight="bold" fill="#F8FAFC">🖼️ CELPIP Visual Scene: ${title.replace(/&/g, "&amp;").slice(0, 45)}</text>${items}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function speakingSeeds(): ExamQuestion[] {
  const out: ExamQuestion[] = [];
  for (const s of SPEAKING_QUESTIONS_BANK) {
    if (s.exam === "PTE Core") continue; // PTE speaking lives in the PTE bank
    const exam = examKeyFromType(s.exam);
    const code =
      exam === "celpip"
        ? `celpip_s${s.taskId}`
        : exam === "tcf"
          ? `tcf_eo${s.taskId}`
          : `tef_eo${s.taskId}`;
    const task = findTask(code);
    const isVisual =
      exam === "celpip" &&
      ["3", "4", "5", "8"].includes(String(s.taskId)) &&
      !["scene_park", "compare_cards", "unusual_item"].includes(s.visualType);
    const imageUrl = isVisual
      ? makeCelpipSceneSvg(s.subjectTitle, s.imageKeyElements || [])
      : undefined;

    out.push({
      id: s.id,
      exam_type: exam,
      skill: "speaking",
      task_code: code,
      task_title: task?.title ?? s.taskTitle,
      question_number: `#${s.id.split("-").pop()?.replace(/\D/g, "") || "1"}`,
      title: s.subjectTitle,
      difficulty: "Medium",
      is_prediction: false,
      content: {
        prompt_text: s.promptText,
        fa_translation: s.faPromptTranslation,
        image_key_elements: s.imageKeyElements,
        image_url: imageUrl,
        key_points: s.tipsFa,
        sample_answer: s.nativeSampleTranscript,
        explanation_fa: s.tipsFa.join("\n"),
        compare_options: s.compareOptions,
        shablons: s.shablons,
        suggested_vocab: s.suggestedVocab,
        examiner_replies: s.examinerRoleplayReplies,
        visual_type: s.visualType,
      },
      prep_seconds: s.prepSeconds,
      duration_seconds: s.recordSeconds,
    });
  }
  return out;
}

function comprehensionSeeds(): ExamQuestion[] {
  const out: ExamQuestion[] = [];
  for (const set of COMPREHENSION_SETS_BANK) {
    if (set.skill === "grammar" || set.exam === "PTE Core") continue;
    const exam = examKeyFromType(set.exam);
    const skill = set.skill as SkillKey;
    const code =
      exam === "celpip"
        ? `celpip_${skill === "reading" ? "r" : "l"}${set.taskId}`
        : exam === "tcf"
          ? `tcf_${skill === "reading" ? "ce" : "co"}${set.taskId}`
          : exam === "tef"
            ? `tef_${skill === "reading" ? "ce" : "co"}${set.taskId}`
            : `${exam}_${skill === "reading" ? "ce" : "co"}`;
    const task = findTask(code);
    if (!task) continue;
    const table = set.diagramTable
      ? [
          set.diagramTable.title,
          set.diagramTable.headers.join(" | "),
          ...set.diagramTable.rows.map((r) => r.join(" | ")),
        ].join("\n")
      : undefined;
    out.push({
      id: set.id,
      exam_type: exam,
      skill,
      task_code: code,
      task_title: task.title,
      question_number: `#${set.id.split("-").slice(-2).join("").replace(/\D/g, "") || "1"}`,
      title: set.subjectTitle,
      difficulty: difficultyFromBadge(set.levelBadge),
      is_prediction: false,
      duration_seconds: set.recommendedMinutes * 60,
      content: {
        passage_text: set.passageParagraphs?.join("\n\n"),
        document_2: table,
        diagram_table: set.diagramTable,
        audio_script: set.audioScript,
        audio_speakers: set.audioSpeakers,
        prompt_text: set.questions[0]?.prompt,
        options: set.questions[0] ? [...set.questions[0].options] : undefined,
        correct_answer: set.questions[0]
          ? set.questions[0].options[set.questions[0].correctIdx]
          : undefined,
        explanation_fa: set.questions[0]?.explanationFa,
        mcq_items: set.questions.map((q) => ({
          prompt: q.prompt,
          options: [...q.options],
          correct_answer: q.options[q.correctIdx],
          explanation_fa: q.explanationFa,
        })),
      },
    });
  }
  return out;
}

function writingSeeds(): ExamQuestion[] {
  const out: ExamQuestion[] = [];
  for (const t of HIGH_FREQUENCY_TOPICS) {
    const exam: ExamKey = t.examGroup === "FR" ? "tcf" : "celpip";
    const code = exam === "tcf" ? "tcf_ee1" : "celpip_w1";
    const task = findTask(code)!;
    out.push({
      id: t.id,
      exam_type: exam,
      skill: "writing",
      task_code: code,
      task_title: task.title,
      question_number: `#${t.id.split("-").length}${t.frequency}`,
      title: t.title,
      difficulty: t.ambiguityLevel >= 6 ? "Hard" : t.ambiguityLevel >= 3 ? "Medium" : "Easy",
      is_prediction: false,
      duration_seconds: task.duration,
      min_words: task.min,
      max_words: task.max,
      content: {
        prompt_text: t.promptText,
        fa_translation: t.translationFa,
      },
    });
  }
  const extra: ExamQuestion[] = [
    {
      id: "celpip-w2-remote-work",
      exam_type: "celpip",
      skill: "writing",
      task_code: "celpip_w2",
      task_title: "Task 2: Responding to Survey Questions",
      question_number: "#201",
      title: "Remote work vs. office work",
      difficulty: "Medium",
      is_prediction: false,
      duration_seconds: 1560,
      min_words: 150,
      max_words: 200,
      content: {
        prompt_text:
          "Your company is deciding between allowing employees to work from home permanently or requiring a return to the office. Which option do you prefer? Choose one and explain your reasons with specific examples.",
        sample_answer:
          "I strongly favour permanent remote work. First, eliminating the daily commute gives employees roughly ten extra hours a week, which directly improves focus and wellbeing. Second, companies save significantly on office rent and utilities. Finally, remote teams can recruit talent from across the country rather than a single city.",
      },
    },
    {
      id: "celpip-w2-public-transit",
      exam_type: "celpip",
      skill: "writing",
      task_code: "celpip_w2",
      task_title: "Task 2: Responding to Survey Questions",
      question_number: "#202",
      title: "Public Transit Expansion Survey",
      difficulty: "Medium",
      is_prediction: false,
      duration_seconds: 1560,
      min_words: 150,
      max_words: 200,
      content: {
        prompt_text:
          "City council is conducting a survey on community transportation improvements. Option A: Invest funds in expanding the subway and light rail network to outer suburbs. Option B: Invest funds in subsidizing electric vehicle charging stations and upgrading existing roads. Choose one option and explain your reasons with personal or community examples (150–200 words).",
        sample_answer:
          "I firmly advocate for Option A: expanding our subway and light rail infrastructure into outer suburbs. First, affordable rapid transit serves all demographics regardless of income, ensuring that students, seniors, and non-car owners have equal mobility across the municipality. In contrast, subsidizing EV chargers primarily assists households that can already afford private vehicles. Second, rail transit removes thousands of cars from commuter highways each morning, significantly cutting greenhouse gas emissions and easing congestion. Expanding suburban rail networks represents the most sustainable, equitable investment for our city's future growth.",
      },
    },
    {
      id: "celpip-w2-community-park",
      exam_type: "celpip",
      skill: "writing",
      task_code: "celpip_w2",
      task_title: "Task 2: Responding to Survey Questions",
      question_number: "#203",
      title: "Community Park Development Survey",
      difficulty: "Medium",
      is_prediction: false,
      duration_seconds: 1560,
      min_words: 150,
      max_words: 200,
      content: {
        prompt_text:
          "Your neighbourhood association is deciding how to develop an empty 5-acre municipal plot. Option A: Construct an all-season sports complex with soccer and tennis courts. Option B: Create a natural wooded botanical garden with walking paths and seating areas. Choose one option and justify your preference (150–200 words).",
        sample_answer:
          "I strongly recommend Option B: creating a natural botanical garden with walking trails and seating areas. Our neighbourhood already contains several municipal soccer pitches, but it sorely lacks peaceful green spaces where residents can unwind and connect with nature. A landscaped botanical garden would provide an inclusive sanctuary for young families, senior citizens, and pet owners looking for a safe, low-impact recreation spot. Additionally, preserving native plants and tree canopies fosters urban biodiversity and offers cooling shade during hot summer months. Developing a tranquil botanical garden best enriches our entire community's quality of life.",
      },
    },
    {
      id: "tcf-ee1-fete-voisins",
      exam_type: "tcf",
      skill: "writing",
      task_code: "tcf_ee1",
      task_title: "Tâche 1: Message court (60–120 mots)",
      question_number: "#101",
      title: "Organisation de la fête des voisins",
      difficulty: "Easy",
      is_prediction: false,
      duration_seconds: 900,
      min_words: 60,
      max_words: 120,
      content: {
        prompt_text:
          "Vous souhaitez organiser une fête des voisins dans la cour de votre immeuble le samedi prochain. Vous écrivez un courriel aux résidents de l'immeuble pour les inviter. Vous précisez la date, l'heure, le lieu, le déroulement de la soirée et ce que chacun peut apporter (60 à 120 mots).",
        fa_translation:
          "شما می‌خواهید شنبه آینده یک «جشن همسایگان» در حیاط ساختمان خود برگزار کنید. ایمیلی به ساکنین ساختمان بنویسید و آن‌ها را دعوت کنید. تاریخ، ساعت، مکان، نحوه برگزاری مهمانی و چیزهایی که هرکس می‌تواند همراه بیاورد را مشخص کنید (۶۰ تا ۱۲۰ کلمه).",
        key_points: [
          "Salutation conviviale aux voisins (« Chers voisins, »)",
          "Date, heure et lieu précis (ex: samedi 18 mai dès 18h dans la cour intérieure)",
          "Programme / ambiance (repas partagé, musique, rencontre des nouveaux résidents)",
          "Contribution de chacun (boisson, dessert ou chaises pliantes) et formule de clôture",
        ],
        shablons: [
          {
            label: "شروع صمیمانه پیام",
            phrase: "Chers voisins, / Bonjour à toutes et à tous,",
            fa: "همسایگان عزیز، / سلام به همگی،",
          },
          {
            label: "هدف دعوت و جزئیات مکان/زمان",
            phrase: "Avec le retour des beaux jours, je vous propose de nous réunir ce samedi à partir de 18 heures dans la cour de l'immeuble.",
            fa: "با بازگشت روزهای آفتابی، پیشنهاد می‌کنم این شنبه از ساعت ۱۸ در حیاط ساختمان دور هم جمع شویم.",
          },
          {
            label: "پیشنهاد مشارکت و پایان پیام",
            phrase: "Chacun peut apporter un plat salé ou une boisson à partager. Au plaisir de vous y retrouver nombreux !",
            fa: "هرکس می‌تواند یک غذا یا نوشیدنی برای اشتراک بیاورد. به امید دیدار تک‌تک شما!",
          },
        ],
        sample_answer:
          "Chers voisins,\n\nAvec l'arrivée des beaux jours, j'ai le plaisir de vous inviter à notre fête annuelle des voisins qui aura lieu ce samedi 20 mai, à partir de 18 h 30, dans le jardin communautaire de notre immeuble.\n\nCe sera l'occasion idéale de faire connaissance avec les nouveaux résidents autour d'un buffet convivial et d'un fond musical. Pour faciliter l'organisation, chacun est invité à apporter une spécialité culinaire ou des rafraîchissements à partager. Je m'occuperai des tables, des assiettes réutilisables et des jus pour les enfants.\n\nMerci de me confirmer votre présence d'ici jeudi soir. Au plaisir de passer cette belle soirée ensemble !\n\nBien cordialement,\nSami (Appartement 304)",
      },
    },
    {
      id: "tcf-ee2-velo-ville",
      exam_type: "tcf",
      skill: "writing",
      task_code: "tcf_ee2",
      task_title: "Tâche 2: Article / Récit d'expérience (120–150 mots)",
      question_number: "#201",
      title: "Mon expérience du vélo en ville",
      difficulty: "Medium",
      is_prediction: false,
      duration_seconds: 1200,
      min_words: 120,
      max_words: 150,
      content: {
        prompt_text:
          "Vous écrivez un article pour le blog de votre quartier afin de raconter votre expérience de déplacement à vélo en ville au quotidien. Vous expliquez les avantages que vous y avez trouvés, mentionnez une difficulté rencontrée et donnez des conseils pour encourager vos voisins à adopter ce mode de transport (120 à 150 mots).",
        fa_translation:
          "مقاله‌ای برای وبلاگ محله خود بنویسید و تجربه روزانه‌تان از تردد با دوچرخه در شهر را روایت کنید. مزایایی که تجربه کرده‌اید را توضیح دهید، به یک چالش اشاره‌ کنید و توصیه‌هایی برای تشویق همسایگان به استفاده از دوچرخه ارائه دهید (۱۲۰ تا ۱۵۰ کلمه).",
        key_points: [
          "Titre accrocheur pour l'article de blog",
          "Récit du changement d'habitude (pourquoi avoir remplacé la voiture/le bus par le vélo)",
          "Avantages concrets (gain de temps, économies, bien-être physique et écologique)",
          "Difficulté surmontée (météo, sécurité) + conseil motivant pour les lecteurs",
        ],
        shablons: [
          {
            label: "شروع جذاب مقاله وبلاگ",
            phrase: "Il y a six mois, j'ai pris une décision qui a transformé mon quotidien : troquer ma voiture contre un vélo.",
            fa: "شش ماه پیش تصمیمی گرفتم که زندگی روزمره‌ام را متحول کرد: تعویض خودرو با دوچرخه.",
          },
          {
            label: "بیان چالش و راه‌حل (NCLC 8+)",
            phrase: "Certes, les jours de pluie exigeaient une certaine adaptation au début, mais un bon équipement imperméable a vite réglé ce détail.",
            fa: "البته روزهای بارانی در ابتدا نیازمند کمی سازگاری بود، اما یک لباس ضدآب مناسب خیلی زود این موضوع را حل کرد.",
          },
          {
            label: "توصیه پایانی به خوانندگان",
            phrase: "Si vous hésitez encore, commencez par les pistes cyclables sécurisées du quartier : vous ne le regretterez pas !",
            fa: "اگر هنوز مردد هستید، از مسیرهای دوچرخه‌سواری ایمن محله شروع کنید؛ پشیمان نخواهید شد!",
          },
        ],
        sample_answer:
          "Pédaler vers le travail : un choix gagnant au quotidien !\n\nIl y a six mois, lassé des embouteillages interminables aux heures de pointe, j'ai décidé de remplacer ma voiture par un vélo pour mes trajets professionnels. Aujourd'hui, le bilan est extrêmement positif.\n\nD'une part, je mets désormais vingt minutes fixes pour rejoindre mon bureau tout en réalisant des économies substantielles sur le carburant et le stationnement. D'autre part, cette activité physique matinale me procure une énergie remarquable avant de commencer ma journée.\n\nCertes, la circulation dense et la pluie m'inquiétaient au début, mais l'achat d'une veste imperméable et d'un éclairage puissant m'a permis de rouler en toute sérénité. Si vous hésitez encore, testez les nouvelles pistes cyclables du quartier ce week-end : adopter le vélo, c'est conjuguer santé et écologie !",
      },
    },
    {
      id: "tcf-ee3-teletravail",
      exam_type: "tcf",
      skill: "writing",
      task_code: "tcf_ee3",
      task_title: "Tâche 3: Synthèse et argumentation (120–180 mots)",
      question_number: "#301",
      title: "Le télétravail : progrès social ou risque d'isolement ?",
      difficulty: "Hard",
      is_prediction: false,
      duration_seconds: 1500,
      min_words: 120,
      max_words: 180,
      content: {
        passage_text:
          "Document 1 (Tribune syndicale) : « L'essor du télétravail constitue une avancée majeure pour l'équilibre entre vie professionnelle et vie familiale. En supprimant les déplacements quotidiens stressants, les salariés gagnent en autonomie, réduisent leur fatigue et affichent une concentration accrue sur leurs dossiers complexes. »",
        document_2:
          "Document 2 (Étude en sociologie du travail) : « La généralisation du travail à domicile comporte des effets pervers préoccupants. L'absence d'échanges informels affaiblit la cohésion des équipes, accentue le sentiment de solitude et brouille dangereusement la frontière entre le temps de repos et les exigences professionnelles. »",
        doc1:
          "« L'essor du télétravail constitue une avancée majeure pour l'équilibre entre vie professionnelle et vie familiale. En supprimant les déplacements quotidiens stressants, les salariés gagnent en autonomie, réduisent leur fatigue et affichent une concentration accrue sur leurs dossiers complexes. »",
        doc2:
          "« La généralisation du travail à domicile comporte des effets pervers préoccupants. L'absence d'échanges informels affaiblit la cohésion des équipes, accentue le sentiment de solitude et brouille dangereusement la frontière entre le temps de repos et les exigences professionnelles. »",
        prompt_text:
          "À partir des deux documents ci-dessus, rédigez un texte comparatif et argumentatif (120 à 180 mots) :\n• 1re partie (40 à 60 mots) : Faites la synthèse des deux points de vue opposés avec vos propres mots (sans copier les textes).\n• 2e partie (80 à 120 mots) : Donnez votre opinion personnelle sur ce sujet en l'appuyant sur des arguments et des exemples précis.",
        fa_translation:
          "بر اساس دو سند متضاد بالا، یک متن تحلیلی در دو پاراگراف (مجموعاً ۱۲۰ تا ۱۸۰ کلمه) بنویسید:\n• بخش اول (۴۰ تا ۶۰ کلمه): خلاصه و بازنویسی هر دو دیدگاه متضاد با کلمات خودتان (بدون کپی کردن جملات).\n• بخش دوم (۸۰ تا ۱۲۰ کلمه): بیان نظر و موضع شخصی با استدلال و مثال مشخص.",
        key_points: [
          "1re partie (Synthèse — 40 à 60 mots) : Reformuler l'opposition entre les bienfaits du télétravail (autonomie, gain de temps) et ses dérives (isolement, perte du lien collectif)",
          "Interdiction stricte de recopier des phrases entières des documents sources",
          "2e partie (Argumentation — 80 à 120 mots) : Prendre position clairement (ex: modèle hybride équilibré) avec connecteurs logiques C1",
          "Respect strict de la fourchette globale de 120 à 180 mots",
        ],
        shablons: [
          {
            label: "شروع پاراگراف اول (Synthèse C1)",
            phrase: "Ces deux documents abordent la question controversée du télétravail sous deux angles opposés. Tandis que le premier met en avant..., le second souligne en revanche...",
            fa: "این دو سند به موضوع بحث‌برانگیز دورکاری از دو زاویه متضاد می‌پردازند. در حالی که اولی بر ... تاکید دارد، دومی در مقابل به ... اشاره می‌کند.",
          },
          {
            label: "ورود به پاراگراف دوم (پوزیشن شخصی NCLC 9+)",
            phrase: "Pour ma part, j'estime que la solution idéale réside dans un modèle hybride encadré. En effet, bien que...",
            fa: "به نوبه خود، معتقدم راه‌حل ایده‌آل در یک مدل ترکیبی قانون‌مند نهفته است. در واقع، با وجود اینکه...",
          },
          {
            label: "جمع‌بندی استدلالی",
            phrase: "Ainsi, conjuguer deux jours au bureau et trois jours à domicile permet de préserver tant la synergie collective que la qualité de vie.",
            fa: "بدین ترتیب، ترکیب دو روز حضور در دفتر و سه روز کار در خانه هم هم‌افزایی تیمی و هم کیفیت زندگی را حفظ می‌کند.",
          },
        ],
        sample_answer:
          "Ces deux documents traitent de l'impact du travail à distance sur les salariés. Tandis que le premier texte valorise cette pratique pour le gain d'autonomie, d'efficacité et de bien-être lié à la fin des trajets quotidiens, le second alerte sur les risques d'isolement social, d'effritement de l'esprit d'équipe et de confusion entre sphère privée et professionnelle.\n\nPour ma part, je suis convaincu que le télétravail constitue un progrès indéniable à condition d'être pratiqué selon une formule hybride. En effet, travailler exclusivement chez soi finit par nuire à la créativité collective et au sentiment d'appartenance. En revanche, alterner trois jours à domicile pour les tâches exigeant une forte concentration et deux jours au bureau pour les réunions collaboratives offre un compromis optimal. De plus, l'instauration d'un droit strict à la déconnexion après dix-huit heures permet de protéger efficacement l'équilibre familial.",
      },
    },
    {
      id: "tef-a-incendie-quartier",
      exam_type: "tef",
      skill: "writing",
      task_code: "tef_a",
      task_title: "Section A: Faits divers (≥ 80 mots)",
      question_number: "#101",
      title: "Incendie spectaculaire dans un immeuble du centre-ville",
      difficulty: "Medium",
      is_prediction: false,
      duration_seconds: 1500,
      min_words: 80,
      max_words: 200,
      content: {
        prompt_text:
          "Voici le début d'un article de presse paru dans la rubrique « Faits divers » d'un quotidien local :\n\n« FRAYEUR NOCTURNE AU CENTRE-VILLE — Un incendie s'est déclaré hier soir, peu avant minuit, au troisième étage d'un immeuble résidentiel situé sur l'avenue des Érables. Alertés par d'épaisses fumées noires, les voisins ont immédiatement donné l'alerte... »\n\nVous continuez cet article en imaginant la suite des événements : l'intervention des pompiers, le témoignage d'un habitant, les causes probables du sinistre et le bilan final (80 mots minimum).",
        fa_translation:
          "ابتدای یک خبر در ستون «حوادث روزنامه» داده شده است: «وحشت شبانه در مرکز شهر — شب گذشته کمی پیش از نیمه‌شب، آتش‌سوزی در طبقه سوم یک ساختمان مسکونی در خیابان اِرابل رخ داد. همسایگان با دیدن دود غلیظ سیاه فوراً زنگ خطر را به صدا درآوردند...» ادامه این گزارش خبری را بنویسید: حضور آتش‌نشانان، نقل قول یک شاهد عینی، علت احتمالی حادثه و نتیجه نهایی (حداقل ۸۰ کلمه).",
        key_points: [
          "حفظ لحن خبری و سوم شخص روزنامه‌نگاری (سبک Fait divers)",
          "استفاده دقیق از زمان‌های گذشته (Imparfait برای توصیف صحنه، Passé composé برای وقایع اصلی، Plus-que-parfait برای وقایع پیشین)",
          "به‌کارگیری ساختار مجهول (Voix passive: ont été évacués, a été maîtrisé) و حداقل یک نقل قول مستقیم یا غیرمستقیم از شاهد عینی",
          "رعایت حداقل ۸۰ کلمه (بازه ایده‌آل: ۹۰ تا ۱۴۰ کلمه در ۲۵ دقیقه)",
        ],
        shablons: [
          {
            label: "شروع روایت عملیات امداد (پاسه کمپوزه)",
            phrase: "Dépêchés rapidement sur les lieux, une vingtaine de sapeurs-pompiers ont déployé la grande échelle afin de secourir les occupants.",
            fa: "حدود بیست آتش‌نشان که به سرعت به محل اعزام شده بودند، نردبان بلند را برای نجات ساکنان مستقر کردند.",
          },
          {
            label: "نقل قول مستقیم از شاهد عینی",
            phrase: "« J'étais en train de dormir lorsque l'alarme incendie a retenti », a témoigné un résident encore sous le choc.",
            fa: "یک ساکن که هنوز در شوک بود شهادت داد: «در حال خواب بودم که آژیر آتش‌سوزی به صدا درآمد.»",
          },
          {
            label: "بیان علت احتمالی حادثه با Conditionnel و مجهول",
            phrase: "Selon les premières constatations, le sinistre aurait été provoqué par un court-circuit électrique.",
            fa: "بر اساس مشاهدات اولیه، حادثه احتمالاً بر اثر اتصال کوتاه برق رخ داده است.",
          },
          {
            label: "جمع‌بندی نهایی خبر (Dénouement)",
            phrase: "Plus de peur que de mal : aucune victime n'est à déplorer, bien que les dégâts matériels soient considérables.",
            fa: "خوشبختانه ترس ماجرا بیشتر از زیان جانی بود: هیچ تلفات جانی گزارش نشده، هرچند خسارات مالی قابل توجه است.",
          },
        ],
        sample_answer:
          "Dépêchés sur les lieux en moins de dix minutes, une trentaine de sapeurs-pompiers ont aussitôt déployé la grande échelle pour secourir une famille bloquée sur son balcon. Grâce à leur sang-froid, tous les occupants de l'édifice ont été évacués sains et saufs avant que les flammes ne se propagent aux étages supérieurs. « Nous étions en train de dormir lorsque la fumée a envahi le couloir ; sans la réactivité des secours, le pire serait arrivé », a confié un locataire encore sous le choc. Le brasier a finalement été maîtrisé vers deux heures du matin. Selon les premières constatations des enquêteurs, le sinistre aurait été causé par un chauffage d'appoint défectueux. Fort heureusement, aucune victime n'est à déplorer, et la municipalité a relogé provisoirement les sinistrés dans un gymnase voisin.",
      },
    },
    {
      id: "tef-a-animaux-autoroute",
      exam_type: "tef",
      skill: "writing",
      task_code: "tef_a",
      task_title: "Section A: Faits divers (≥ 80 mots)",
      question_number: "#102",
      title: "Insolite : Un troupeau de chèvres bloque l'autoroute 40",
      difficulty: "Medium",
      is_prediction: true,
      duration_seconds: 1500,
      min_words: 80,
      max_words: 200,
      content: {
        prompt_text:
          "Voici le début d'un article de presse :\n\n« EMBUTEILLAGE INSOLITE CE MATIN — Les automobilistes qui circulaient sur l'autoroute 40 à l'heure de pointe ont vécu une scène surréaliste. Vers 7 h 30, une douzaine de chèvres en liberté ont envahi les voies rapides, paralysant totalement le trafic sur plusieurs kilomètres... »\n\nContinuez cet article de faits divers en précisant d'où venaient ces animaux, la réaction des conducteurs, l'intervention de la police et le dénouement de l'histoire (80 mots minimum).",
        fa_translation:
          "ابتدای خبر: «ترافیک عجیب صبح امروز — رانندگانی که در ساعت اوج ترافیک در بزرگراه ۴۰ حرکت می‌کردند با صحنه‌ای باورنکردنی روبه‌رو شدند. حدود ساعت ۷:۳۰ صبح، دوازده بز آزادانه وارد خطوط سریع‌السیر شدند و ترافیک را برای چندین کیلومتر کاملاً فلج کردند...» ادامه خبر را بنویسید: این حیوانات از کجا آمده بودند، واکنش رانندگان، دخالت پلیس و پایان ماجرا (حداقل ۸۰ کلمه).",
        key_points: [
          "ترکیب واژگان روزنامه‌نگاری طنزآمیز/عجیب (insolite, stupéfaits, sains et saufs)",
          "استفاده از Plus-que-parfait برای توضیح فرار حیوانات (s'étaient échappées d'une ferme voisine)",
          "نقل قول از یک راننده یا مامور پلیس",
        ],
        shablons: [
          {
            label: "توضیح منشأ حادثه با Plus-que-parfait",
            phrase: "Ces visiteurs inattendus s'étaient échappés à l'aube d'une ferme écologique située à proximité.",
            fa: "این مهمانان ناخوانده سحرگاه از یک مزرعه بوم‌گردی در همان حوالی فرار کرده بودند.",
          },
          {
            label: "توصیف واکنش رانندگان",
            phrase: "Amusés plutôt qu'irrités, plusieurs conducteurs sont sortis de leur véhicule pour immortaliser la scène.",
            fa: "چندین راننده که بیشتر سرگرم شده بودند تا عصبانی، برای ثبت این صحنه از خودروهای خود پیاده شدند.",
          },
          {
            label: "پایان خوش خبر",
            phrase: "Après une heure de course-poursuite, les patrouilleurs ont finalement réussi à rassembler le troupeau sain et sauf.",
            fa: "پس از یک ساعت تعقیب و گریز، ماموران گشت سرانجام موفق شدند گله را صحیح و سالم جمع‌آوری کنند.",
          },
        ],
        sample_answer:
          "Ces visiteurs pour le moins inattendus s'étaient échappés à l'aube d'une ferme pédagogique située à deux kilomètres de là, après qu'une clôture en bois eut cédé sous la poussée du vent. D'abord stupéfaits, la plupart des conducteurs ont pris ce contretemps avec humour, certains sortant même leur téléphone pour photographier les caprins qui broutaient paisiblement sur le terre-plein central. Alertés, les agents de la Sûreté routière, aidés par le propriétaire de l'exploitation agricole, ont dû faire preuve de patience et utiliser des seaux de grains pour attirer les fugitifs hors de la chaussée. « En vingt ans de carrière, je n'avais jamais dressé de constat pour excès de lenteur à un troupeau de chèvres ! », a plaisanté le sergent responsable de l'opération. Vers neuf heures, toutes les bêtes avaient regagné leur enclos saines et sauves et la circulation a pu reprendre normalement.",
      },
    },
    {
      id: "tef-b-reseaux-sociaux",
      exam_type: "tef",
      skill: "writing",
      task_code: "tef_b",
      task_title: "Section B: Argumenter (≥ 200 mots)",
      question_number: "#201",
      title: "Les réseaux sociaux isolent-ils la jeunesse ?",
      difficulty: "Hard",
      is_prediction: false,
      duration_seconds: 2100,
      min_words: 200,
      max_words: 350,
      content: {
        prompt_text:
          "Vous avez lu l'affirmation suivante dans le courrier des lecteurs d'un grand quotidien francophone :\n\n« Les réseaux sociaux détruisent les relations humaines authentiques et enferment les jeunes dans une solitude virtuelle dangereuse. »\n\nÉcrivez une lettre au rédacteur en chef du journal pour donner votre point de vue sur cette déclaration. Développez au moins trois arguments structurés et illustrés par des exemples précis (200 mots minimum).",
        fa_translation:
          "در بخش «نامه‌های خوانندگان» یک روزنامه فرانسوی‌زبان این جمله را خوانده‌اید: «شبکه‌های اجتماعی روابط انسانی اصیل را نابود می‌کنند و جوانان را در یک تنهایی مجازی خطرناک حبس می‌نمایند.» نامه‌ای رسمی به سردبیر روزنامه بنویسید و دیدگاه خود را با حداقل سه استدلال ساختاریافته و مثال‌های مشخص بیان کنید (حداقل ۲۰۰ کلمه).",
        key_points: [
          "قالب رسمی نامه به سردبیر روزنامه (Monsieur le Rédacteur en chef + فرمول پایانی محترمانه)",
          "بازنویسی دیدگاه مطرح‌شده در مقدمه بدون کپی کردن جملات صورت سوال",
          "ارائه حداقل ۳ استدلال منسجم همراه با حروف ربط منطقی (En premier lieu, Par ailleurs, Néanmoins) و مثال‌های ملموس",
          "استفاده از گرامر سطح B2/C1 (Subjonctif، Conditionnel، ضمایر موصولی مرکب) و رعایت حداقل ۲۰۰ کلمه",
        ],
        shablons: [
          {
            label: "شروع رسمی نامه به سردبیر و بازنویسی موضوع",
            phrase: "Monsieur le Rédacteur en chef,\nC'est avec un vif intérêt que j'ai pris connaissance de l'article consacré à... Permettez-moi d'apporter quelques nuances à cette affirmation.",
            fa: "جناب آقای سردبیر، با علاقه فراوان مقاله مربوط به... را مطالعه کردم. اجازه دهید چند نکته ظریف در نقد این ادعا مطرح کنم.",
          },
          {
            label: "پذیرش نسبی دیدگاه مقابل (Concession)",
            phrase: "Certes, force est de constater que l'usage excessif des écrans peut parfois nuire aux échanges en face à face.",
            fa: "البته باید اذعان کرد که استفاده بیش از حد از صفحه‌نمایش گاهی می‌تواند به تعاملات چهره‌به‌چهره آسیب بزند.",
          },
          {
            label: "رد ادعای مطلق و ارائه استدلال اصلی",
            phrase: "Toutefois, il serait réducteur de condamner globalement ces plateformes numériques, lesquelles constituent aussi un formidable vecteur d'entraide et d'ouverture culturelle.",
            fa: "با این حال، محکوم کردن کلی این پلتفرم‌های دیجیتال ساده‌انگارانه خواهد بود، چرا که آن‌ها بستر فوق‌العاده‌ای برای همیاری و تبادل فرهنگی نیز هستند.",
          },
          {
            label: "جمع‌بندی با Subjonctif و فرمول پایانی نامه",
            phrase: "En définitive, bien qu'il soit indispensable d'éduquer les jeunes à un usage raisonné, ces outils demeurent précieux. Veuillez agréer, Monsieur le Rédacteur en chef, l'expression de mes salutations distinguées.",
            fa: "در نهایت، هرچند آموزش استفاده آگاهانه به جوانان ضروری است، این ابزارها همچنان ارزشمندند. جناب آقای سردبیر، احترامات فائقه مرا بپذیرید.",
          },
        ],
        sample_answer:
          "Monsieur le Rédacteur en chef,\n\nC'est avec un vif intérêt que j'ai lu la tribune publiée hier dans votre quotidien, selon laquelle les réseaux sociaux détruiraient les liens humains et plongeraient la jeunesse dans l'isolement. Bien que je comprenne les inquiétudes légitimes des parents, cette affirmation me semble excessivement catégorique et mérite d'être nuancée.\n\nEn premier lieu, il convient de reconnaître que la dérive algorithmique de certaines applications peut engendrer une dépendance réelle. Lorsqu'un adolescent passe cinq heures par jour devant son écran, cette surconsommation empiète inévitablement sur le sommeil, les activités sportives et les discussions familiales.\n\nToutefois, il serait injuste de réduire le numérique à une source d'aliénation. Tout d'abord, ces plateformes permettent aux jeunes issus de régions éloignées ou partageant des passions rares — comme l'astronomie, la programmation ou l'écriture — de tisser des liens d'amitié solides au-delà des frontières géographiques. De surcroît, les réseaux sociaux jouent aujourd'hui un rôle civique majeur : ils mobilisent la nouvelle génération autour de causes essentielles telles que la protection de l'environnement ou le bénévolat communautaire, débouchant très souvent sur des rencontres bien réelles.\n\nEn définitive, ce n'est pas l'outil technologique en lui-même qui isole, mais l'absence d'encadrement. Plutôt que de diaboliser ces médias, il est primordial que l'école et les familles forment les jeunes à un usage critique et équilibré.\n\nJe vous prie d'agréer, Monsieur le Rédacteur en chef, l'expression de ma considération distinguée.",
      },
    },
    {
      id: "tef-b-transports-gratuits",
      exam_type: "tef",
      skill: "writing",
      task_code: "tef_b",
      task_title: "Section B: Argumenter (≥ 200 mots)",
      question_number: "#202",
      title: "La gratuité totale des transports en commun en ville",
      difficulty: "Hard",
      is_prediction: true,
      duration_seconds: 2100,
      min_words: 200,
      max_words: 350,
      content: {
        prompt_text:
          "Dans la rubrique « Débats » d'un journal local, vous avez lu cette opinion :\n\n« Pour sauver le climat et désengorger les métropoles, les transports en commun devraient être totalement gratuits pour tous les citoyens. »\n\nÉcrivez une lettre argumentée au rédacteur en chef pour exprimer et justifier votre opinion à l'aide d'au moins trois arguments illustrés d'exemples (200 mots minimum).",
        fa_translation:
          "در ستون «مناظرات» یک روزنامه محلی این دیدگاه را خوانده‌اید: «برای نجات اقلیم و رفع ترافیک کلان‌شهرها، حمل‌ونقل عمومی باید برای تمام شهروندان کاملاً رایگان شود.» نامه‌ای استدلالی به سردبیر بنویسید و نظر خود را با حداقل سه استدلال و مثال تشریح کنید (حداقل ۲۰۰ کلمه).",
        key_points: [
          "رعایت ساختار رسمی نامه به سردبیر",
          "بررسی جنبه‌های زیست‌محیطی، اجتماعی و مالی (مالیات و کیفیت زیرساخت)",
          "استفاده از حداقل ۲۰۰ کلمه و تنوع واژگانی (congestion routière, pouvoir d'achat, financement pérenne)",
        ],
        shablons: [
          {
            label: "شروع رسمی نامه به سردبیر",
            phrase: "Monsieur le Rédacteur en chef,\nFaisant suite à votre dossier portant sur la gratuité des transports collectifs, je tiens à vous faire part de ma réflexion.",
            fa: "جناب آقای سردبیر، پیرو پرونده منتشرشده شما درباره رایگان شدن حمل‌ونقل عمومی، مایلم دیدگاه خود را با شما در میان بگذارم.",
          },
          {
            label: "استدلال موافق (مزایای زیست‌محیطی و اجتماعی)",
            phrase: "D'un côté, rendre l'autobus et le métro gratuits constituerait une mesure écologique et sociale forte.",
            fa: "از یک سو، رایگان کردن اتوبوس و مترو اقدامی قدرتمند از نظر زیست‌محیطی و عدالت اجتماعی خواهد بود.",
          },
          {
            label: "استدلال مخالف/مالی (چالش بودجه نگهداری)",
            phrase: "D'un autre côté, la suppression des recettes tarifaires risquerait de priver les sociétés de transport des budgets nécessaires à l'entretien du réseau.",
            fa: "از سوی دیگر، حذف درآمد حاصل از فروش بلیت ممکن است شرکت‌های حمل‌ونقل را از بودجه لازم برای نگهداری شبکه محروم کند.",
          },
        ],
        sample_answer:
          "Monsieur le Rédacteur en chef,\n\nFaisant suite à la publication de votre dossier consacré à la gratuité intégrale des transports en commun, je souhaite partager mon point de vue avec vos lecteurs. Si cette proposition paraît séduisante à première vue, sa mise en œuvre exige une analyse nuancée.\n\nD'une part, force est d'admettre que la gratuité présente des atouts écologiques et sociaux indéniables. En incitant les automobilistes à délaisser leur véhicule individuel au profit du métro ou de l'autobus, les municipalités réduiraient drastiquement les émissions de gaz à effet de serre ainsi que la congestion routière aux heures de pointe. En outre, dans un contexte d'inflation persistante, une telle mesure soutiendrait directement le pouvoir d'achat des ménages modestes et des étudiants.\n\nCependant, la gratuité universelle soulève un défi budgétaire majeur. Les recettes issues de la vente des titres de transport financent une part essentielle de la modernisation des infrastructures. Sans ces revenus, les villes devraient soit augmenter les impôts locaux, soit ralentir l'extension des lignes vers les banlieues mal desservies. Or, ce qui dissuade la majorité des conducteurs de prendre le bus n'est pas tant le prix du billet que le manque de fréquence et de ponctualité.\n\nEn conclusion, plutôt qu'une gratuité générale coûteuse, il me semblerait plus judicieux d'instaurer une tarification solidaire réservée aux jeunes, aux aînés et aux personnes à faible revenu, tout en investissant massivement dans la fiabilité du réseau.\n\nVeuillez agréer, Monsieur le Rédacteur en chef, mes salutations distinguées.",
      },
    },
  ];
  return out.concat(extra);
}

let seedCache: ExamQuestion[] | null = null;

export function getSeedQuestions(): ExamQuestion[] {
  if (seedCache) return seedCache;
  const pte: ExamQuestion[] = [];
  for (const m of PTE_MODULES_META) {
    for (const it of getSeedPteItemsByModule(m.slug)) pte.push(pteToUnified(it));
  }
  const scrapedExtra: ExamQuestion[] = Array.isArray(MOCK_QUESTIONS_EXTRA)
    ? (MOCK_QUESTIONS_EXTRA as ExamQuestion[]).filter((q) => {
        const ex = String(q?.exam_type || "").toLowerCase().trim();
        return ex !== "pte" && ex !== "pte-core" && ex !== "pte_core";
      })
    : [];
  const all = [
    ...pte,
    ...speakingSeeds(),
    ...comprehensionSeeds(),
    ...writingSeeds(),
    ...scrapedExtra,
  ];
  const seen = new Set<string>();
  seedCache = all.filter((q) => (seen.has(q.id) ? false : (seen.add(q.id), true)));
  return seedCache;
}

/* ============================================================================
   4. STORAGE — Supabase `exam_questions` + localStorage + seed fallback
   ============================================================================ */

const LS_KEY = "linguaprep_exam_questions_v1";
const LS_DELETED_KEY = "linguaprep_deleted_question_ids_v1";

function isGenericRaInstruction(text?: string): boolean {
  if (!text) return true;
  const t = text.trim().toLowerCase();
  return (
    t.length < 20 ||
    (t.startsWith("look at the text below") && t.length < 190) ||
    (t.includes("read this text aloud") && t.length < 190) ||
    (t.includes("read the text aloud") && t.length < 190)
  );
}

function deriveCleanShortTitle(
  rawTitle: string | undefined,
  passageOrPrompt: string | undefined,
  taskCode: string
): string {
  // حذف پیشوندهای تکراری از ابتدای عنوان (مثل "RA — Read Aloud:" یا "RA -")
  const stripTaskPrefix = (str: string) =>
    str
      .replace(
        /^(?:ra|rs|di|rts|asq|swt|we|sst|wfd|fib[_\s-]*[a-z]*|ro|rop)\s*[—–\-:]+\s*/i,
        ""
      )
      .replace(
        /^(?:read\s+aloud|repeat\s+sentence|describe\s+image|respond\s+to\s+a?\s*situation|answer\s+short\s+question)\s*[—–\-:]+\s*/i,
        ""
      )
      .trim();

  const cleanRaw = stripTaskPrefix(rawTitle ? rawTitle.trim() : "");
  const lowerRaw = cleanRaw.toLowerCase();

  const isGenericPlaceholder =
    lowerRaw.includes("most repeated") ||
    lowerRaw.includes("practice question") ||
    lowerRaw.includes("practice item") ||
    lowerRaw === "ra" ||
    lowerRaw === "read aloud" ||
    cleanRaw.length <= 2;

  const isCelpipTask = (taskCode || "").toLowerCase().startsWith("celpip");
  const prefix = taskCode && !isCelpipTask ? `${taskCode.toUpperCase()} — ` : "";

  // اگر عنوان فعلی کوتاه و معنادار است (تا ۱۲ کلمه و ۹۵ کاراکتر)، همان را با پیشوند استاندارد برگردان
  if (!isGenericPlaceholder && cleanRaw.split(/\s+/).length <= 12 && cleanRaw.length <= 95) {
    return `${prefix}${cleanRaw}`;
  }

  // در غیر این صورت، استخراج ۳ تا ۵ کلمه کلیدی از جمله اول متن سوال
  const cleanedPassage = stripTaskPrefix(
    passageOrPrompt ? passageOrPrompt.trim() : ""
  );
  const sourceText = !isGenericPlaceholder ? cleanRaw : cleanedPassage;

  if (!sourceText) return `${prefix}Speaking Passage`;

  const stopWords = new Set([
    "the",
    "a",
    "an",
    "in",
    "on",
    "at",
    "to",
    "for",
    "of",
    "is",
    "are",
    "was",
    "were",
    "it",
    "this",
    "that",
    "during",
    "when",
    "while",
  ]);

  const firstSentence = sourceText.split(/[.!?]/)[0].trim();
  const words = firstSentence
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean);

  const meaningful = words.filter((w) => !stopWords.has(w.toLowerCase()));
  const chosen =
    meaningful.length >= 2 ? meaningful.slice(0, 5) : words.slice(0, 5);

  const formatted = chosen
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");

  return formatted ? `${prefix}${formatted}` : `${prefix}Speaking Passage`;
}


function sortQuestionsCanonical(arr: ExamQuestion[]): ExamQuestion[] {
  const parseOrderNum = (v: unknown): number | null => {
    const s = String(v ?? "").replace(/^#+/, "").trim();
    if (!/^\d{1,6}$/.test(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const mOf = (id: unknown): number | null => {
    const m = String(id || "").match(/(?:set|s)_?(\d{2})_([ab])/i);
    if (m) return (Number(m[1]) - 1) * 2 + (m[2].toLowerCase() === "b" ? 2 : 1);
    const mapped = (swMockOrder as Record<string, number>)[String(id || "")];
    return typeof mapped === "number" ? mapped : null;
  };
  const effectiveNum = (q: ExamQuestion): number => {
    const explicit = parseOrderNum(q.question_number);
    if (explicit !== null) return explicit;
    if (resolveSourceType(q) === "official") {
      const slot = mOf(q.id);
      if (slot !== null) return slot;
    }
    return 999999;
  };
  return arr.sort((a, b) => {
    const an = effectiveNum(a);
    const bn = effectiveNum(b);
    if (an !== bn) return an - bn;
    return String(a.id || "").localeCompare(String(b.id || ""));
  });
}


export type QuestionSourceType = "official" | "recall" | "original";

export function resolveSourceType(q: Partial<ExamQuestion>): QuestionSourceType {
  const m = (q.content as Record<string, unknown> | undefined)?.source_type ?? q.metadata?.source_type;
  if (m === "official" || m === "recall" || m === "original") return m;
  if (q.source_type === "official" || q.source_type === "recall" || q.source_type === "original") return q.source_type;
  if (q.is_prediction || /^(pair_|studio_|tg_)/i.test(String(q.id || ""))) return "recall";
  return "official";
}

export function normalizeExamQuestion(q: ExamQuestion): ExamQuestion {
  const isPte =
    q.exam_type === "pte" || (q.exam_type as string) === "pte-core";
  const c = { ...(q.content ? q.content : {}) };

  if (q.task_code === "ra" || q.task_code === "read_aloud") {
    const candidates = [
      c.passage_text,
      c.prompt_text,
      c.audio_script,
      c.sample_answer,
    ];
    const found = candidates.find((txt) => !isGenericRaInstruction(txt));
    const best =
      found ||
      c.passage_text ||
      c.prompt_text ||
      c.audio_script ||
      c.sample_answer ||
      "";
    if (best) {
      c.passage_text = best;
      c.prompt_text = best;
    }
  }

  const cleanTitle = deriveCleanShortTitle(
    q.title,
    c.passage_text ? c.passage_text : c.prompt_text,
    q.task_code
  );

  const isPrediction = Boolean(
        q.is_prediction ||
          q.metadata?.frequency === "high" ||
          q.metadata?.is_prediction ||
          q.metadata?.is_core_p
      );

  const metadata = q.metadata ? { ...q.metadata } : undefined;
  if (metadata && !isPte) {
    delete metadata.is_core_p;
  }

  const status: QuestionStatus = q.status ? q.status : "published";
  const curationTier: CurationTier = q.curation_tier
    ? q.curation_tier
    : isPte && isPrediction
    ? "Predicted"
    : "Standard";
  const qualityScore =
    typeof q.quality_score === "number" ? q.quality_score : 100;
  const auditNotes = q.audit_notes ? q.audit_notes : "";

  const CELPIP_STANDARD_DURATIONS: Record<string, number> = {
    celpip_l1: 480,
    celpip_l2: 300,
    celpip_l3: 360,
    celpip_l4: 300,
    celpip_l5: 480,
    celpip_l6: 480,
    celpip_r1: 660,
    celpip_r2: 540,
    celpip_r3: 600,
    celpip_r4: 780,
    celpip_w1: 1620,
    celpip_w2: 1560,
    celpip_s1: 90,
    celpip_s7: 90,
  };
  const tcLower = (q.task_code || "").trim().toLowerCase();
  const expectedCelpipDur = CELPIP_STANDARD_DURATIONS[tcLower];
  const normalizedDurationSeconds =
    expectedCelpipDur && (!q.duration_seconds || q.duration_seconds <= 60)
      ? expectedCelpipDur
      : q.duration_seconds;

  return {
    ...q,
    title: cleanTitle,
    is_prediction: isPrediction,
    status,
    curation_tier: curationTier,
    quality_score: qualityScore,
    audit_notes: auditNotes,
    duration_seconds: normalizedDurationSeconds,
    content: c,
    metadata,
  };
}

function getDeletedIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(LS_DELETED_KEY);
    return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
  } catch {
    return new Set();
  }
}

function writeDeletedIds(ids: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LS_DELETED_KEY, JSON.stringify(Array.from(ids)));
  } catch {}
}

export function getLocalQuestions(): ExamQuestion[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    const list = raw ? (JSON.parse(raw) as ExamQuestion[]) : [];
    return list.map(normalizeExamQuestion);
  } catch {
    return [];
  }
}

function writeLocal(list: ExamQuestion[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(LS_KEY, JSON.stringify(list));
}

let lastSupabaseError: { code?: string; message?: string; hint?: string } | null = null;

export function getLastSupabaseError() {
  return lastSupabaseError;
}

export function clearLastSupabaseError() {
  lastSupabaseError = null;
}

export const normTaskCode = (s?: string) =>
  (s || "").trim().toLowerCase().replace(/[-_]/g, "");

export async function fetchRemoteQuestions(options?: {
  exam?: string;
  skill?: string;
  taskCode?: string;
  columns?: "catalog" | "full" | string;
}): Promise<ExamQuestion[]> {
  const sb = getSupabaseClient();
  let questions: ExamQuestion[] = [];
  const projection =
    options?.columns === "full"
      ? "*"
      : options?.columns === "catalog"
      ? CATALOG_COLUMNS_EXAM_QUESTIONS
      : options?.columns
      ? options.columns
      : CATALOG_COLUMNS_EXAM_QUESTIONS;

  if (sb) {
    try {
      const collected: ExamQuestion[] = [];
      let hadError = false;
      for (let from = 0; from < 5000; from += 1000) {
        let query = sb
          .from("exam_questions")
          .select(projection)
          .or("status.is.null,status.eq.published");
        if (options?.exam) {
          query = query.eq("exam_type", options.exam.toLowerCase());
        }
        if (options?.skill) {
          query = query.eq("skill", options.skill.toLowerCase());
        }
        if (options?.taskCode) {
          const alt = options.taskCode.includes("_")
            ? options.taskCode.replace(/_/g, "-")
            : options.taskCode.replace(/-/g, "_");
          query = query.in("task_code", [
            options.taskCode,
            alt,
            options.taskCode.toLowerCase(),
          ]);
        }
        const { data, error } = await query
          .order("is_prediction", { ascending: true, nullsFirst: true })
          .order("question_number", { ascending: true, nullsFirst: false })
          .order("id", { ascending: true })
          .range(from, from + 999);
        if (error) {
          console.warn("[questionsRepo] Supabase query notice:", error.message);
          lastSupabaseError = {
            code: error.code,
            message: error.message,
            hint: error.hint ? error.hint : undefined,
          };
          hadError = true;
          break;
        }
        const batch = (data as unknown as ExamQuestion[]) || [];
        collected.push(...batch);
        if (batch.length < 1000) break;
      }

      sortQuestionsCanonical(collected);
      if (!hadError && collected.length > 0) {
        lastSupabaseError = null;
        questions = collected.map(normalizeExamQuestion);
        return questions;
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.warn("[questionsRepo] Supabase fallback notice:", errMsg);
      lastSupabaseError = { message: errMsg };
    }
  }

  if (typeof window !== "undefined") {
    try {
      const params = new URLSearchParams();
      if (options?.exam) params.set("exam", options.exam);
      if (options?.skill) params.set("skill", options.skill);
      if (options?.taskCode) params.set("task", options.taskCode);
      if (options?.columns) params.set("columns", options.columns);
      params.set("limit", "5000");

      const apiHeaders: Record<string, string> = {};
      if (typeof window !== "undefined") {
        try {
          const sb = getSupabaseClient();
          const token = (await sb?.auth.getSession())?.data.session?.access_token;
          if (token) apiHeaders.Authorization = `Bearer ${token}`;
        } catch {}
      }

      const res = await fetch(`/api/exam-questions?${params.toString()}`, {
        headers: apiHeaders,
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        if (json.error) {
          lastSupabaseError = json.error;
        }
        if (json.questions && json.questions.length > 0) {
          lastSupabaseError = null;
          return (json.questions as ExamQuestion[]).map(normalizeExamQuestion);
        }
      }
    } catch (apiErr) {
      console.warn("[questionsRepo] /api/exam-questions fetch notice:", apiErr);
    }
  }

  return questions;
}

/**
 * Fetches the full record of a single question by ID.
 * Retrieves all columns including heavy 'passage_text' / 'content' exclusively for this question.
 */
export async function fetchSingleRemoteQuestion(id: string): Promise<ExamQuestion | null> {
  const sb = getSupabaseClient();
  if (sb) {
    try {
      const { data, error } = await sb
        .from("exam_questions")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (!error && data) {
        return normalizeExamQuestion(data as ExamQuestion);
      }

      // Fallback: check questions table if present
      const { data: dataFlat, error: errorFlat } = await sb
        .from("questions")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (!errorFlat && dataFlat) {
        return normalizeExamQuestion(dataFlat as any);
      }
    } catch (err) {
      console.warn("[questionsRepo] Error in fetchSingleRemoteQuestion:", err);
    }
  }

  if (typeof window !== "undefined") {
    try {
      const apiHeaders: Record<string, string> = {};
      try {
        const sb = getSupabaseClient();
        const token = (await sb?.auth.getSession())?.data.session?.access_token;
        if (token) apiHeaders.Authorization = `Bearer ${token}`;
      } catch {}
      const res = await fetch(
        `/api/exam-questions?id=${encodeURIComponent(id)}&view=full`,
        { headers: apiHeaders, cache: "no-store" }
      );
      if (res.ok) {
        const json = await res.json();
        if (json.question) return normalizeExamQuestion(json.question);
        if (json.questions && json.questions.length > 0) return normalizeExamQuestion(json.questions[0]);
      }
    } catch {}
  }

  return null;
}

/**
 * Loads questions with client-side query caching (15-min staleTime) and light column projection.
 * Navigating back and forth between tasks hits the cache without re-querying exam_questions.
 */
export async function loadAllQuestions(
  filterTask?: string,
  options?: {
    exam?: string;
    skill?: string;
    columns?: "catalog" | "full";
    force?: boolean;
    staleTime?: number;
  }
): Promise<ExamQuestion[]> {
  const columns = options?.columns || "catalog";
  const staleTime = options?.staleTime ?? DEFAULT_CATALOG_STALE_TIME;
  const cacheKey = catalogCache.getKey(options?.exam, options?.skill, filterTask, columns);

  // 1. Check in-memory catalog cache (honor 15-minute staleTime)
  if (!options?.force) {
    const cached = catalogCache.get(cacheKey, staleTime);
    if (cached && cached.length > 0) {
      return cached;
    }
    const inFlight = catalogCache.getInFlight(cacheKey);
    if (inFlight) {
      return inFlight;
    }
  }

  const fetchPromise = (async () => {
    try {
      const deleted = getDeletedIds();
      const map = new Map<string, ExamQuestion>();

      // Fetch live questions from Supabase (or /api/exam-questions)
      const remote = await fetchRemoteQuestions({
        exam: options?.exam,
        skill: options?.skill,
        taskCode: filterTask,
        columns,
      });

      // Set of task codes that exist in live Supabase data
      const liveTasks = new Set<string>();
      const livePteTitleKeys = new Set<string>();
      for (const q of remote) {
        if (q.task_code) liveTasks.add(normTaskCode(q.task_code));
        if (normTaskCode(q.exam_type) === "pte" && q.task_code && q.title) {
          livePteTitleKeys.add(`${normTaskCode(q.task_code)}|${q.title.trim().toLowerCase()}`);
        }
      }

      // 1. Add seeds:
      //    - For PTE Core: merge non-colliding seed items alongside live Supabase rows
      //      so publishing the first few Tier 1 items expands the bank instead of hiding seeds.
      //    - For CELPIP / other exams: add seeds ONLY if there are no live questions for that task.
      for (const q of getSeedQuestions()) {
        if (deleted.has(q.id)) continue;
        const isPteSeed = normTaskCode(q.exam_type) === "pte";
        if (isPteSeed) {
          const titleKey = `${normTaskCode(q.task_code)}|${(q.title || "").trim().toLowerCase()}`;
          if (livePteTitleKeys.has(titleKey)) continue;
        } else if (liveTasks.has(normTaskCode(q.task_code))) {
          continue;
        }
        map.set(q.id, normalizeExamQuestion(q));
      }

      // 2. Add all live remote questions from Supabase
      for (const q of remote) {
        if (!deleted.has(q.id)) {
          map.set(q.id, normalizeExamQuestion(q));
        }
      }

      // 3. Add local questions (user created in browser) without overwriting live Supabase rows
      for (const q of getLocalQuestions()) {
        if (!deleted.has(q.id) && !map.has(q.id)) {
          map.set(q.id, normalizeExamQuestion(q));
        }
      }

      const result = sortQuestionsCanonical(Array.from(map.values()));
      catalogCache.set(cacheKey, result);
      return result;
    } finally {
      catalogCache.clearInFlight(cacheKey);
    }
  })();

  catalogCache.setInFlight(cacheKey, fetchPromise);
  return fetchPromise;
}

export function createMockQuestionForTask(
  examKey: ExamKey,
  skillKey: SkillKey,
  taskCode: string,
  slugOrId?: string
): ExamQuestion {
  const canonical = canonicalTaskCode(taskCode, examKey, skillKey) || taskCode;
  const task = findTask(canonical);
  const engine = task?.engine ?? engineForTask(canonical);
  const safeSlugLabel =
    slugOrId && !/crawler|_|^[a-f0-9-]{8,}$/i.test(slugOrId) ? slugOrId : null;
  const title = task?.title || safeSlugLabel || `${EXAM_LABEL[examKey] || "Exam"} Practice Question`;
  const num = "#1";
  const qId = `mock-${examKey}-${canonical}-${Date.now()}`;

  let content: QuestionContent = {
    prompt_text: `Complete this ${title} exercise according to the official test guidelines.`,
    fa_translation: `تمرین ${task?.fa || title} — بر اساس دستورالعمل رسمی آزمون پاسخ دهید.`,
  };

  if (canonical === "ra" || canonical === "read_aloud") {
    content = {
      prompt_text:
        "Market research indicates that consumer preferences have shifted noticeably toward sustainable, ethically sourced goods over the past decade. Retailers that fail to adapt their supply chains risk losing significant market share to forward-thinking competitors.",
      passage_text:
        "Market research indicates that consumer preferences have shifted noticeably toward sustainable, ethically sourced goods over the past decade. Retailers that fail to adapt their supply chains risk losing significant market share to forward-thinking competitors.",
      fa_translation:
        "تحقیقات بازار نشان می‌دهد ترجیحات مصرف‌کنندگان در دهه گذشته به طور محسوسی به سمت کالاهای پایدار و با منبع اخلاقی تغییر کرده است. خرده‌فروشانی که نتوانند زنجیره تامین خود را تطبیق دهند، با ریسک از دست دادن سهم بازار قابل توجهی به رقبای پیشرو مواجه هستند.",
      sample_answer:
        "Market research indicates that consumer preferences have shifted noticeably toward sustainable, ethically sourced goods over the past decade. Retailers that fail to adapt their supply chains risk losing significant market share to forward-thinking competitors.",
    };
  } else if (canonical === "rs" || canonical === "repeat_sentence") {
    content = {
      audio_script:
        "The university cafeteria will be closed this Friday for scheduled facility maintenance.",
      prompt_text: "Listen to the recording and repeat the sentence exactly as you hear it.",
      fa_translation:
        "ترجمه: غذاخوری دانشگاه این جمعه به دلیل تعمیرات دوره‌ای تاسیسات بسته خواهد بود.",
      sample_answer:
        "The university cafeteria will be closed this Friday for scheduled facility maintenance.",
    };
  } else if (canonical === "di" || canonical === "describe_image") {
    content = {
      prompt_text: "Annual Renewable Energy Adoption in Canada (2018–2024)",
      chart_data: {
        chartType: "bar",
        chartTitle: "Annual Renewable Energy Adoption in Canada (2018–2024)",
        unitLabel: "Gigawatt Hours (GWh)",
        series: [
          { label: "2018", value1: 420 },
          { label: "2020", value1: 580 },
          { label: "2022", value1: 790 },
          { label: "2024", value1: 1100 },
        ],
      },
      fa_translation:
        "نمودار ستونی رشد استفاده از انرژی‌های تجدیدپذیر در کانادا بین سال‌های ۲۰۱۸ تا ۲۰۲۴.",
      sample_answer:
        "The given bar chart illustrates the adoption of renewable energy in Canada between 2018 and 2024. Overall, there was a steady upward trend throughout the period. In 2018, adoption stood at 420 GWh, before climbing substantially to reach a peak of 1,100 GWh in 2024. In conclusion, clean energy usage more than doubled over the six-year span.",
    };
  } else if (canonical === "rts" || canonical === "respond_situation") {
    content = {
      prompt_text:
        "You reserved a rental car online for an urgent business trip, but when you arrive at the agency counter, the representative informs you that no vehicles are available in your booked tier. Explain your situation politely but firmly, request an immediate complimentary upgrade to the next available category, and ensure you make your scheduled client meeting on time.",
      fa_translation:
        "شما برای یک سفر کاری فوری خودرویی را آنلاین رزرو کرده‌اید، اما پس از مراجعه، متصدی اعلام می‌کند خودروی رده شما موجود نیست. محترمانه اما قاطعانه وضعیت را توضیح داده و تقاضای ارتقای رایگان به کلاس بالاتر نمایید.",
      sample_answer:
        "Hello, I understand that you are facing unexpected fleet shortages today; however, I made a prepaid reservation for a full-size sedan specifically to transport out-of-town clients this afternoon. Since the booked category is unavailable through no fault of mine, I would appreciate it if you could immediately upgrade me to an available premium sedan or SUV at no extra charge so that I can reach my client meeting promptly. Thank you for your assistance.",
    };
  } else if (canonical === "asq" || canonical === "answer_short_question") {
    content = {
      audio_script:
        "What do you call a medical doctor who specializes in treating children?",
      prompt_text: "Listen to the question and give a simple, short answer.",
      correct_answer: "pediatrician",
      fa_translation:
        "پزشکی که متخصص درمان کودکان است چه نامیده می‌شود؟ (پاسخ: متخصص اطفال / pediatrician)",
      sample_answer: "Pediatrician",
    };
  } else if (canonical === "we" || canonical === "write_email") {
    content = {
      prompt_text:
        "You recently purchased a smart home monitor online, but it stopped functioning after three days of use. Write an email to the customer support team (80–120 words). In your email:\n• Explain the issue with the device\n• Mention that you have the receipt and original packaging\n• Request either a replacement unit or a full refund",
      email_bullets: [
        "Explain the issue with the device",
        "Mention that you have the receipt and original packaging",
        "Request either a replacement unit or a full refund",
      ],
      fa_translation:
        "ایمیلی به پشتیبانی مشتری بنویسید (۸۰ تا ۱۲۰ کلمه) و خرابی دستگاه هوشمند را گزارش داده، اعلام کنید فاکتور دارید و درخواست تعویض یا استرداد وجه نمایید.",
      sample_answer:
        "Dear Customer Support,\n\nI am writing to report a defect with the smart home monitor I ordered from your website on October 12th (Order #84920). After working properly for just three days, the display screen suddenly stopped turning on and the device no longer responds to touch.\n\nI have kept the original purchase receipt and all packaging intact. Given that the unit failed within the 30-day warranty window, I would like to request either an immediate replacement or a complete refund to my original payment method.\n\nThank you for your assistance, and I look forward to your prompt response.\n\nSincerely,\nCandidate",
    };
  } else if (canonical === "swt" || canonical === "summarize_written_text") {
    content = {
      passage_text:
        "Urban agriculture has gained tremendous popularity in metropolitan centres across North America over the past two decades. By cultivating vegetables, fruits, and herbs on rooftops, abandoned industrial lots, and community gardens, city residents gain direct access to fresh, nutritious produce while reducing the carbon emissions associated with long-distance food transport. Furthermore, green rooftop initiatives help mitigate the urban heat island effect by absorbing solar radiation, improving local air quality, and retaining stormwater runoff that would otherwise overwhelm municipal drainage systems. While upfront installation expenses and zoning regulations present initial challenges for municipal planners, public health researchers consistently argue that the psychological benefits of community farming, combined with tangible climate resilience, make urban cultivation an essential pillar of future urban development.",
      prompt_text:
        "Read the passage below and summarize it using between 25 and 50 words. Type your response in the box at the bottom of the screen. You have 10 minutes to finish this task. Your response will be judged on the quality of your writing and on how well your response presents the key points in the passage.",
      fa_translation:
        "متن درباره مزایای کشاورزی شهری در آمریکای شمالی است. آن را در قالب یک خلاصه بین ۲۵ تا ۵۰ کلمه (۱ تا ۲ جمله) خلاصه کنید.",
      sample_answer:
        "Although urban agriculture faces initial regulatory and financial hurdles, it offers vital environmental, health, and psychological benefits by supplying fresh produce, reducing transportation emissions, and mitigating urban heat islands.",
    };
  } else if (canonical.startsWith("celpip_s")) {
    const taskNum = canonical.replace("celpip_s", "");
    content = {
      prompt_text: `CELPIP Speaking Task ${taskNum}: ${task?.title || "Speaking Task"}. Prepare your response within the allocated preparation time and speak clearly into the microphone.`,
      fa_translation: `تسک ${taskNum} گفتاری سلپیپ: ${task?.fa || "تمرین مکالمه"}. در زمان مشخص‌شده پاسخ خود را با لحن طبیعی ضبط کنید.`,
      sample_answer:
        "In my opinion, taking a structured approach to this situation is the best course of action because it allows all parties to communicate openly and reach a fair solution.",
    };
  } else if (canonical.startsWith("celpip_w")) {
    content = {
      prompt_text:
        "You volunteer at a local community recreation centre. The director is asking for suggestions from volunteers on how to improve evening sports programs for adults. Write an email to the director (150–200 words) suggesting two new activities and explaining how to schedule them effectively.",
      fa_translation:
        "شما در یک مرکز ورزشی محلی داوطلب هستید. ایمیلی به مدیر (۱۵۰ تا ۲۰۰ کلمه) بنویسید و دو فعالیت جدید ورزشی عصرگاهی پیشنهاد دهید.",
      sample_answer:
        "Dear Mr. Thompson,\n\nI am writing to share two suggestions to enhance our evening adult sports schedule at the community centre. First, introducing an indoor badminton league on Tuesday evenings would attract a large demographic of young working professionals who prefer fast-paced, non-contact sports after office hours. Second, offering a beginner yoga and mobility class on Thursday nights would appeal to members looking for stress relief and flexibility training.\n\nIn terms of scheduling, we could divide the main gymnasium using the retractable partition, allowing badminton matches on one side while holding yoga sessions in the multi-purpose fitness studio. This arrangement maximizes our existing facilities without requiring extra equipment rentals.\n\nI believe these additions will significantly boost community engagement and membership retention. Thank you for considering my suggestions.\n\nBest regards,\nAlex Morgan",
    };
  }

  return {
    id: qId,
    exam_type: examKey,
    skill: skillKey,
    task_code: canonical,
    task_title: task?.title ?? title,
    question_number: num,
    title: task?.title ?? title,
    difficulty: "Medium",
    is_prediction: examKey === "pte",
    content,
    prep_seconds: task?.prep ?? (skillKey === "speaking" ? 30 : undefined),
    duration_seconds: task?.duration ?? (skillKey === "speaking" ? 60 : 600),
    min_words: task?.min,
    max_words: task?.max,
  };
}

export async function loadQuestionsByTask(
  exam: string,
  skill: string,
  taskCode: string,
  options?: { force?: boolean }
): Promise<ExamQuestion[]> {
  const normExam = canonicalExamKey(exam) || exam;
  const canonicalCode = canonicalTaskCode(taskCode, normExam, skill);
  const all = await loadAllQuestions(canonicalCode, {
    exam: normExam,
    skill,
    force: options?.force,
  });
  const filtered = all.filter(
    (q) =>
      (!q.status || q.status === "published") &&
      normTaskCode(q.exam_type) === normTaskCode(normExam) &&
      normTaskCode(q.skill) === normTaskCode(skill) &&
      (normTaskCode(q.task_code) === normTaskCode(canonicalCode) ||
        normTaskCode(q.task_code) === normTaskCode(taskCode))
  );
  if (filtered.length > 0) return sortQuestionsCanonical(filtered);

  // If taskCode was actually a specific question ID (e.g. "crawler_l_4_s01_b"),
  // resolve the question directly and load its real sibling task questions.
  const directHit = await fetchSingleRemoteQuestion(taskCode);
  if (directHit) {
    const resolvedTask = directHit.task_code || canonicalCode;
    const siblings = await loadAllQuestions(resolvedTask, { exam: normExam, skill });
    const matchedSiblings = siblings.filter(
      (q) =>
        normTaskCode(q.exam_type) === normTaskCode(normExam) &&
        normTaskCode(q.skill) === normTaskCode(skill) &&
        normTaskCode(q.task_code) === normTaskCode(resolvedTask)
    );
    if (matchedSiblings.length > 0) return matchedSiblings;
    return [directHit];
  }

  const fallback = createMockQuestionForTask(
    (canonicalExamKey(exam) || "pte") as ExamKey,
    (skill.toLowerCase() as SkillKey) || "speaking",
    canonicalCode,
    taskCode
  );
  return [fallback];
}

export function getQuestionCountForTask(
  exam: string,
  skill: string,
  taskCode: string
): number {
  const normExam = canonicalExamKey(exam) || exam;
  const canonicalCode = canonicalTaskCode(taskCode, normExam, skill);
  const seeds = getSeedQuestions();
  const local = typeof window !== "undefined" ? getLocalQuestions() : [];
  const combined = [...seeds, ...local];
  const seen = new Set<string>();
  let count = 0;
  for (const q of combined) {
    if (seen.has(q.id)) continue;
    seen.add(q.id);
    if (
      normTaskCode(q.exam_type) === normTaskCode(normExam) &&
      normTaskCode(q.skill) === normTaskCode(skill) &&
      (normTaskCode(q.task_code) === normTaskCode(canonicalCode) ||
        normTaskCode(q.task_code) === normTaskCode(taskCode))
    ) {
      count++;
    }
  }
  return Math.max(count, 1);
}

export async function fetchRemoteTaskCounts(
  exam: string
): Promise<Record<string, number>> {
  const normExam = (canonicalExamKey(exam) || exam).toLowerCase();
  const counts: Record<string, number> = {};

  // Prefer the same server /api/exam-questions endpoint used by the Catalog so Hub and Catalog counts never diverge
  if (typeof window !== "undefined") {
    try {
      const res = await fetch(
        `/api/exam-questions?exam=${encodeURIComponent(normExam)}&countsOnly=true`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const json = await res.json();
        const rawCounts = (json?.counts || {}) as Record<string, number>;
        const normalized: Record<string, number> = {};
        for (const [tc, cnt] of Object.entries(rawCounts)) {
          const key = normTaskCode(tc);
          normalized[key] = (normalized[key] || 0) + Number(cnt || 0);
        }
        if (Object.keys(normalized).length > 0) {
          return normalized;
        }
      }
    } catch {
      // fall through to direct Supabase client
    }
  }

  const sb = getSupabaseClient();
  if (sb) {
    try {
      let hadError = false;
      for (let from = 0; from < 10000; from += 1000) {
        const { data, error } = await sb
          .from("exam_questions")
          .select("task_code")
          .eq("exam_type", normExam)
          .or("status.is.null,status.eq.published")
          .order("id", { ascending: true })
          .range(from, from + 999);
        if (error) {
          hadError = true;
          break;
        }
        const rows = (data as Array<{ task_code?: string | null }>) || [];
        for (const row of rows) {
          if (!row.task_code) continue;
          const key = normTaskCode(row.task_code);
          counts[key] = (counts[key] || 0) + 1;
        }
        if (rows.length < 1000) break;
      }
      if (!hadError && Object.keys(counts).length > 0) {
        return counts;
      }
    } catch {
      // ignore fallback failure
    }
  }

  return counts;
}

export async function getQuestionById(
  id: string,
  context?: { exam?: string; skill?: string }
): Promise<ExamQuestion | undefined> {
  const deleted = getDeletedIds();
  if (deleted.has(id)) return undefined;

  // 1. Direct ID match in local storage
  const local = getLocalQuestions().find((q) => q.id === id);
  if (local) return normalizeExamQuestion(local);

  // 2. Fetch single remote question directly by ID (retrieves full passage / content)
  const single = await fetchSingleRemoteQuestion(id);
  if (single) return single;

  // 3. Match from seeds
  const seed = getSeedQuestions().find((q) => q.id === id);
  if (seed) return normalizeExamQuestion(seed);

  // 4. Normalized ID match
  const normTarget = normTaskCode(id);
  const normHit =
    getLocalQuestions().find((q) => normTaskCode(q.id) === normTarget) ||
    getSeedQuestions().find((q) => normTaskCode(q.id) === normTarget);
  if (normHit) return normalizeExamQuestion(normHit);

  // 5. Fallback: match by task code / slug / number
  const normExam = canonicalExamKey(context?.exam);
  const normSkill = (context?.skill || "").toLowerCase() as SkillKey;
  const taskCode = canonicalTaskCode(id, normExam, normSkill);

  const allSeeds = getSeedQuestions();
  const exactTaskMatches = allSeeds.filter((q) => {
    const codeMatch =
      normTaskCode(q.task_code) === normTaskCode(taskCode) ||
      normTaskCode(q.task_code) === normTarget;
    if (!codeMatch) return false;
    if (normExam && normTaskCode(q.exam_type) !== normTaskCode(normExam)) return false;
    if (normSkill && normTaskCode(q.skill) !== normTaskCode(normSkill)) return false;
    return true;
  });

  if (exactTaskMatches.length > 0) {
    return normalizeExamQuestion(exactTaskMatches[0]);
  }

  const looseTaskMatches = allSeeds.filter((q) => {
    if (!normTaskCode(q.id).includes(normTarget)) return false;
    if (normExam && normTaskCode(q.exam_type) !== normTaskCode(normExam)) return false;
    if (normSkill && normTaskCode(q.skill) !== normTaskCode(normSkill)) return false;
    return true;
  });

  if (looseTaskMatches.length > 0) {
    return normalizeExamQuestion(looseTaskMatches[0]);
  }

  // 6. Check loaded questions from remote/local
  try {
    const all = await loadAllQuestions(taskCode, { exam: normExam, skill: normSkill });
    const matched = all.find((q) => {
      const codeMatch =
        normTaskCode(q.task_code) === normTaskCode(taskCode) ||
        normTaskCode(q.task_code) === normTarget;
      if (!codeMatch) return false;
      if (normExam && normTaskCode(q.exam_type) !== normTaskCode(normExam)) return false;
      if (normSkill && normTaskCode(q.skill) !== normTaskCode(normSkill)) return false;
      return true;
    });
    if (matched) return normalizeExamQuestion(matched);
  } catch (err) {
    console.warn("[questionsRepo] Error in getQuestionById loadAllQuestions:", err);
  }

  // 7. Ultimate Fallback: Synthesize mock question so question is ALWAYS found
  const finalExam: ExamKey =
    normExam ||
    (id.startsWith("celpip")
      ? "celpip"
      : id.startsWith("tcf")
        ? "tcf"
        : id.startsWith("tef")
          ? "tef"
          : "pte");
  const finalSkill: SkillKey =
    normSkill || (engineForTask(taskCode) === "speaking" ? "speaking" : "writing");
  return createMockQuestionForTask(finalExam, finalSkill, taskCode, id);
}

export async function saveQuestion(
  rawQ: ExamQuestion
): Promise<{ local: boolean; remote: boolean; error?: string }> {
  const q = normalizeExamQuestion(rawQ);
  const deleted = getDeletedIds();
  if (deleted.has(q.id)) {
    deleted.delete(q.id);
    writeDeletedIds(deleted);
  }

  const list = getLocalQuestions().filter((x) => x.id !== q.id);
  list.push(q);
  writeLocal(list);

  // Invalidate catalog cache so newly saved question is immediately loaded
  catalogCache.invalidate();

  // In browser context, use the authenticated server-side admin API route
  if (typeof window !== "undefined") {
    const sb = getSupabaseClient();
    const { data: sessionData } = sb ? await sb.auth.getSession() : { data: null };
    const token = sessionData?.session?.access_token;
    if (!token) {
      return { local: true, remote: false, error: "Authentication required." };
    }

    try {
      const res = await fetch("/api/admin/save-question", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(q),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        return { local: true, remote: true };
      }
      if (data.error) {
        console.warn("[saveQuestion API notice]", data.error);
        return { local: true, remote: false, error: data.error };
      }
      return {
        local: true,
        remote: false,
        error: `Save request failed (${res.status}).`,
      };
    } catch (e) {
      console.warn("[saveQuestion API error]", e);
      return {
        local: true,
        remote: false,
        error: e instanceof Error ? e.message : "Failed to save question.",
      };
    }
  }

  return { local: true, remote: false, error: "Authentication required." };
}

export async function deleteQuestion(
  id: string
): Promise<{ ok: boolean; remote: boolean; error?: string }> {
  // 1. Remove from localStorage custom questions and record tombstone so seed doesn't resurrect
  writeLocal(getLocalQuestions().filter((q) => q.id !== id));
  const deleted = getDeletedIds();
  deleted.add(id);
  writeDeletedIds(deleted);

  // Invalidate catalog cache on deletion
  catalogCache.invalidate();

  // In browser context, use the authenticated server-side admin API route
  if (typeof window !== "undefined") {
    const sb = getSupabaseClient();
    const { data: sessionData } = sb ? await sb.auth.getSession() : { data: null };
    const token = sessionData?.session?.access_token;
    if (!token) {
      return { ok: false, remote: false, error: "Authentication required." };
    }

    try {
      const res = await fetch(`/api/admin/save-question?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        return { ok: true, remote: true };
      }
      if (data.error) {
        console.warn("[deleteQuestion API notice]", data.error);
        return { ok: false, remote: false, error: data.error };
      }
      return {
        ok: false,
        remote: false,
        error: `Delete request failed (${res.status}).`,
      };
    } catch (e) {
      console.warn("[deleteQuestion API error]", e);
      return {
        ok: false,
        remote: false,
        error: e instanceof Error ? e.message : "Failed to delete question.",
      };
    }
  }

  return { ok: false, remote: false, error: "Authentication required." };
}

export function deleteLocalQuestion(id: string) {
  void deleteQuestion(id);
}