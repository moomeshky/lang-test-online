/**
 * Official Speaking Rubrics & Scoring Specifications
 * Covers: PTE Core, CELPIP General, TCF Canada, and TEF Canada.
 */

export type ExamSpeakingId =
  | "pte-core"
  | "celpip"
  | "tcf-canada"
  | "tef-canada"
  | "pte"
  | "tcf"
  | "tef";

export interface SpeakingCriterion {
  id: string;
  name: string;
  nameFa: string;
  nameEn: string;
  maxScore: number;
  description: string;
  descriptionFa: string;
}

export interface ExamSpeakingRubricDefinition {
  examId: ExamSpeakingId;
  examName: string;
  scoreScale: string; // e.g. "Pearson 10–90", "CLB 1–12", "0–20 (NCLC 4–10+)"
  maxScore: number;
  criteria: SpeakingCriterion[];
  optimalWpmRange: [number, number];
  calculateOverall: (subScores: Record<string, number>) => {
    overallScore: number;
    estimatedBenchmark: string;
  };
}

export const PTE_READ_ALOUD_RUBRIC: ExamSpeakingRubricDefinition = {
  examId: "pte-core",
  examName: "PTE Core™ (Read Aloud)",
  scoreScale: "Pearson 10–90",
  maxScore: 90,
  optimalWpmRange: [110, 160],
  criteria: [
    {
      id: "content",
      name: "Content",
      nameFa: "محتوا و انطباق با متن اصلی",
      nameEn: "Content & Reading Accuracy",
      maxScore: 3,
      description: "Appropriate accuracy of words read aloud according to the prompt passage without omissions, substitutions, or insertions.",
      descriptionFa: "خواندن کامل و دقیق متن بدون حذف، اضافه کردن یا اشتباه خواندن واژه‌ها",
    },
    {
      id: "pronunciation",
      name: "Pronunciation",
      nameFa: "تلفظ و وضوح آواها",
      nameEn: "Phonetic Clarity & Stress",
      maxScore: 5,
      description: "Accurate vowel and consonant articulation, word stress, intelligible to international speakers.",
      descriptionFa: "تلفظ صحیح صداها، استرس کلمات و شفافیت گفتار برای سنجش‌گر استاندارد پیرسون",
    },
    {
      id: "oral_fluency",
      name: "Oral Fluency",
      nameFa: "روانی کلام و ریتم گفتار",
      nameEn: "Rhythm & Hesitation Control",
      maxScore: 5,
      description: "Smooth rhythm, continuous phrasing without unnatural pauses longer than 2s.",
      descriptionFa: "ریتم یکنواخت گفتار، پرهیز از مکث‌های طولانی بالای ۲ ثانیه و تپق زدن",
    },
  ],
  calculateOverall: (subScores) => {
    const rawTotal = (subScores.content || 0) + (subScores.pronunciation || 0) + (subScores.oral_fluency || 0);
    const maxRaw = 13; // 3 + 5 + 5 (Official Pearson PTE Read Aloud standard)
    const ratio = Math.min(1, Math.max(0, rawTotal / maxRaw));
    const overallScore = Math.round(10 + ratio * 80);

    let estimatedBenchmark = "CLB 4";
    if (overallScore >= 88) estimatedBenchmark = "CLB 10+";
    else if (overallScore >= 79) estimatedBenchmark = "CLB 9";
    else if (overallScore >= 69) estimatedBenchmark = "CLB 8";
    else if (overallScore >= 60) estimatedBenchmark = "CLB 7";
    else if (overallScore >= 51) estimatedBenchmark = "CLB 6";
    else if (overallScore >= 42) estimatedBenchmark = "CLB 5";

    return { overallScore, estimatedBenchmark };
  },
};

export const PTE_CORE_SPEAKING_RUBRIC: ExamSpeakingRubricDefinition = {
  examId: "pte-core",
  examName: "PTE Core™",
  scoreScale: "Pearson 10–90",
  maxScore: 90,
  optimalWpmRange: [110, 160],
  criteria: [
    {
      id: "content",
      name: "Content",
      nameFa: "محتوا و انطباق با تسک",
      nameEn: "Content & Prompt Fulfillment",
      maxScore: 3,
      description: "Appropriate details, complete coverage of prompt, relevant arguments.",
      descriptionFa: "پوشش تمام بخش‌های خواسته شده در سوال با جزئیات شفاف و مرتبط",
    },
    {
      id: "pronunciation",
      name: "Pronunciation",
      nameFa: "تلفظ و وضوح آواها",
      nameEn: "Phonetic Clarity & Stress",
      maxScore: 5,
      description: "Accurate vowel and consonant articulation, word stress, intelligible to international speakers.",
      descriptionFa: "تلفظ صحیح صداها، استرس کلمات و شفافیت گفتار برای سنجش‌گر استاندارد پیرسون",
    },
    {
      id: "oral_fluency",
      name: "Oral Fluency",
      nameFa: "روانی کلام و ریتم گفتار",
      nameEn: "Rhythm & Hesitation Control",
      maxScore: 5,
      description: "Smooth rhythm, continuous phrasing without unnatural pauses longer than 2s.",
      descriptionFa: "ریتم یکنواخت گفتار، پرهیز از مکث‌های طولانی بالای ۲ ثانیه و تپق زدن",
    },
    {
      id: "grammar_vocab",
      name: "Grammar & Vocabulary",
      nameFa: "دستور زبان و تنوع واژگان",
      nameEn: "Lexical & Grammatical Range",
      maxScore: 5,
      description: "Accurate syntactic structures, appropriate collocations, register.",
      descriptionFa: "استفاده از ساختارهای متنوع گرامری و دایره لغات متناسب با موقعیت کاری/عمومی",
    },
  ],
  calculateOverall: (subScores) => {
    const rawTotal = Object.values(subScores).reduce((acc, v) => acc + (v || 0), 0);
    const maxRaw = 18; // 3 + 5 + 5 + 5
    const ratio = Math.min(1, Math.max(0, rawTotal / maxRaw));
    const overallScore = Math.round(10 + ratio * 80);

    let estimatedBenchmark = "CLB 4";
    if (overallScore >= 88) estimatedBenchmark = "CLB 10+";
    else if (overallScore >= 79) estimatedBenchmark = "CLB 9";
    else if (overallScore >= 69) estimatedBenchmark = "CLB 8";
    else if (overallScore >= 60) estimatedBenchmark = "CLB 7";
    else if (overallScore >= 51) estimatedBenchmark = "CLB 6";
    else if (overallScore >= 42) estimatedBenchmark = "CLB 5";

    return { overallScore, estimatedBenchmark };
  },
};

export const CELPIP_SPEAKING_RUBRIC: ExamSpeakingRubricDefinition = {
  examId: "celpip",
  examName: "CELPIP General",
  scoreScale: "CLB 1–12",
  maxScore: 12,
  optimalWpmRange: [105, 155],
  criteria: [
    {
      id: "task_fulfillment",
      name: "Task Fulfillment",
      nameFa: "تحقق هدف تسک و ارتباط با مخاطب",
      nameEn: "Task Fulfillment & Relevance",
      maxScore: 3,
      description: "Addressing all parts of the situation, tone, completeness, social appropriateness.",
      descriptionFa: "پاسخ کامل به سناریو، تناسب لحن صحبت و رعایت ادب اجتماعی متناسب با موقعیت",
    },
    {
      id: "fluency_coherence",
      name: "Fluency & Coherence",
      nameFa: "روانی کلام و انسجام منطقی",
      nameEn: "Fluency & Cohesion",
      maxScore: 3,
      description: "Natural pacing, effective transition words, logical idea progression.",
      descriptionFa: "سرعت طبیعی گفتار، کاربرد بجای کلمات ربط و اتصال روان ایده‌ها",
    },
    {
      id: "vocabulary",
      name: "Vocabulary",
      nameFa: "دایره واژگان و دقت اصطلاحات",
      nameEn: "Vocabulary & Precision",
      maxScore: 3,
      description: "Precise word choice, idiomatic expressions, natural collocations.",
      descriptionFa: "کاربرد واژگان دقیق، عدم تکرار کلمات پیش‌پاافتاده و استفاده از عبارات اصطلاحی طبیعی",
    },
    {
      id: "grammar_clarity",
      name: "Grammar & Clarity",
      nameFa: "صحت گرامری و وضوح بیان",
      nameEn: "Grammar & Intelligibility",
      maxScore: 3,
      description: "Accurate complex sentences, clear pronunciation, intelligible accent.",
      descriptionFa: "ساختار دستوری صحیح با جملات ترکیبی و تلفظ بدون ابهام",
    },
  ],
  calculateOverall: (subScores) => {
    const rawTotal = Object.values(subScores).reduce((acc, v) => acc + (v || 0), 0);
    const maxRaw = 12; // 3 * 4
    const ratio = Math.min(1, Math.max(0, rawTotal / maxRaw));
    const overallScore = Math.max(1, Math.min(12, Math.round(ratio * 12)));
    const estimatedBenchmark = `CLB ${overallScore}`;
    return { overallScore, estimatedBenchmark };
  },
};

export const TCF_SPEAKING_RUBRIC: ExamSpeakingRubricDefinition = {
  examId: "tcf-canada",
  examName: "TCF Canada (Expression Orale)",
  scoreScale: "0–20 (NCLC 4–12)",
  maxScore: 20,
  optimalWpmRange: [95, 150],
  criteria: [
    {
      id: "aisance_oral",
      name: "Aisance à l'oral & fluidité",
      nameFa: "روانی کلام و راحتی در تکلم فرانسه",
      nameEn: "Oral Fluency & Spontaneity",
      maxScore: 5,
      description: "Débit verbal continu, spontanéité, maîtrise du rythme et des liaisons.",
      descriptionFa: "روانی در صحبت، آهنگ کلام و پرهیز از مکث‌های سنگین بین کلمات",
    },
    {
      id: "structure_discours",
      name: "Structure du discours",
      nameFa: "ساختار و انسجام استدلال",
      nameEn: "Discourse Structure & Organization",
      maxScore: 5,
      description: "Organisation claire des arguments, utilisation de connecteurs logiques.",
      descriptionFa: "چینش منظم استدلال‌ها با کمک حروف ربط منطقی مناسب",
    },
    {
      id: "richesse_lexicale",
      name: "Richesse lexicale",
      nameFa: "تنوع واژگان و اصطلاحات",
      nameEn: "Lexical Range & Idiomatic Usage",
      maxScore: 5,
      description: "Étendue du vocabulaire, précision des termes, registres de langue adaptés.",
      descriptionFa: "گستره لغات متنوع و دقیق متناسب با موقعیت‌های اداری و روزمره کانادایی",
    },
    {
      id: "correction_grammaticale",
      name: "Correction grammaticale",
      nameFa: "صحت دستوری و ساختار جملات",
      nameEn: "Grammatical Accuracy & Syntax",
      maxScore: 5,
      description: "Maîtrise des temps verbaux, accords, syntaxe complexe sans erreurs récurrentes.",
      descriptionFa: "کاربرد درست زمان‌ها، تطابق صفت و موصوف و ساختارهای پیچیده جملات",
    },
  ],
  calculateOverall: (subScores) => {
    const rawTotal = Object.values(subScores).reduce((acc, v) => acc + (v || 0), 0);
    const overallScore = Math.max(1, Math.min(20, Math.round(rawTotal)));

    let estimatedBenchmark = "NCLC 4 (A2)";
    if (overallScore >= 18) estimatedBenchmark = "NCLC 10+ (C2)";
    else if (overallScore >= 15) estimatedBenchmark = "NCLC 9 (C1)";
    else if (overallScore >= 13) estimatedBenchmark = "NCLC 8 (B2+)";
    else if (overallScore >= 11) estimatedBenchmark = "NCLC 7 (B2)";
    else if (overallScore >= 9) estimatedBenchmark = "NCLC 6 (B1+)";
    else if (overallScore >= 6) estimatedBenchmark = "NCLC 5 (B1)";

    return { overallScore, estimatedBenchmark };
  },
};

export const TEF_SPEAKING_RUBRIC: ExamSpeakingRubricDefinition = {
  ...TCF_SPEAKING_RUBRIC,
  examId: "tef-canada",
  examName: "TEF Canada (Expression Orale)",
};

export function getSpeakingRubricForExam(exam: string, taskId?: string): ExamSpeakingRubricDefinition {
  const norm = (exam || "").trim().toLowerCase().replace(/[_\s]+/g, "-");
  const taskNorm = (taskId || "").trim().toLowerCase().replace(/[_\s]+/g, "-");

  if (norm.includes("pte")) {
    if (taskNorm.includes("read-aloud") || taskNorm === "ra") {
      return PTE_READ_ALOUD_RUBRIC;
    }
    return PTE_CORE_SPEAKING_RUBRIC;
  }
  if (norm.includes("celpip")) return CELPIP_SPEAKING_RUBRIC;
  if (norm.includes("tef")) return TEF_SPEAKING_RUBRIC;
  if (norm.includes("tcf")) return TCF_SPEAKING_RUBRIC;
  return PTE_CORE_SPEAKING_RUBRIC;
}

