/**
 * Official Rubrics & Scoring Specifications for Language Writing Tasks
 * Covers: PTE Core, CELPIP General, TCF Canada, and TEF Canada.
 */

export type ExamWritingId = "pte-core" | "celpip" | "tcf-canada" | "tef-canada" | "pte" | "tcf" | "tef";

export interface RubricCriterion {
  id: string;
  name: string;
  nameFa: string;
  nameEn: string;
  maxScore: number;
  description: string;
  descriptionFa: string;
}

export interface ExamRubricDefinition {
  examId: ExamWritingId;
  examName: string;
  scoreScale: string; // e.g. "10-90", "CLB 1-12", "0-20 (NCLC 4-12)"
  maxScore: number;
  criteria: RubricCriterion[];
  calculateOverall: (subScores: Record<string, number>) => {
    overallScore: number;
    estimatedBenchmark: string;
  };
}

/* ============================================================================
   1. PTE CORE WRITING RUBRIC (Pearson Test of English - Core)
   Scaled 10-90 Pearson Score -> CLB 4-10+
   ============================================================================ */

export const PTE_CORE_SWT_RUBRIC: ExamRubricDefinition = {
  examId: "pte-core",
  examName: "PTE Core™ (Summarize Written Text)",
  scoreScale: "Pearson 10–90",
  maxScore: 90,
  criteria: [
    {
      id: "content",
      name: "Content",
      nameFa: "محتوا و پوشش نکات کلیدی متن",
      nameEn: "Content & Key Points Summary",
      maxScore: 2,
      description:
        "Provides a good summary of the text. All relevant aspects and main points are mentioned (0–2 points).",
      descriptionFa:
        "پوشش کامل ایده‌های اصلی متن بدون برداشت نادرست از موضوع (۰ تا ۲ امتیاز)",
    },
    {
      id: "form",
      name: "Form",
      nameFa: "قالب و تعداد کلمات (۲۵ تا ۵۰ کلمه)",
      nameEn: "Form & Word Count (25–50 words)",
      maxScore: 2,
      description:
        "2 points for 25–50 words; 1 point for 20–24 or 51–60 words; 0 points for <20 or >60 words, all caps, or bullet points. (1 to 3 sentences allowed in PTE Core).",
      descriptionFa:
        "۲ امتیاز برای ۲۵ تا ۵۰ کلمه؛ ۱ امتیاز برای ۲۰–۲۴ یا ۵۱–۶۰ کلمه؛ ۰ امتیاز برای کمتر از ۲۰ یا بیشتر از ۶۰ کلمه",
    },
    {
      id: "grammar",
      name: "Grammar",
      nameFa: "گرامر و ساختار جمله",
      nameEn: "Grammatical Structure",
      maxScore: 2,
      description:
        "Has correct grammatical structure and complex/compound synthesis (0–2 points).",
      descriptionFa:
        "ساختار دستوری صحیح و ترکیب اصولی جملات بدون خطای گرامری (۰ تا ۲ امتیاز)",
    },
    {
      id: "vocabulary",
      name: "Vocabulary",
      nameFa: "واژگان و بازنویسی (Paraphrasing)",
      nameEn: "Appropriate Choice of Words",
      maxScore: 2,
      description:
        "Has appropriate choice of words and effective paraphrasing without copying long verbatim strings (0–2 points).",
      descriptionFa:
        "انتخاب واژگان متناسب و بازنویسی (Paraphrase) بدون کپی کردن عین جملات متن (۰ تا ۲ امتیاز)",
    },
  ],
  calculateOverall: (subScores) => {
    // Total raw max = 8 points (2 + 2 + 2 + 2)
    const rawTotal = Object.values(subScores).reduce((acc, v) => acc + (v || 0), 0);
    const maxRaw = 8;
    const ratio = Math.min(1, Math.max(0, rawTotal / maxRaw));

    const overallScore = rawTotal === 0 ? 10 : Math.round(10 + ratio * 80);

    let estimatedBenchmark = "CLB 4";
    if (overallScore >= 88) estimatedBenchmark = "CLB 10+";
    else if (overallScore >= 79) estimatedBenchmark = "CLB 9";
    else if (overallScore >= 69) estimatedBenchmark = "CLB 8";
    else if (overallScore >= 60) estimatedBenchmark = "CLB 7";
    else if (overallScore >= 51) estimatedBenchmark = "CLB 6";
    else if (overallScore >= 41) estimatedBenchmark = "CLB 5";
    else if (overallScore >= 33) estimatedBenchmark = "CLB 4";
    else estimatedBenchmark = "زیر CLB 4";

    return { overallScore, estimatedBenchmark };
  },
};

export const PTE_CORE_SST_RUBRIC: ExamRubricDefinition = {
  examId: "pte-core",
  examName: "PTE Core™ (Summarize Spoken Text)",
  scoreScale: "Pearson 10–90",
  maxScore: 90,
  criteria: [
    {
      id: "content",
      name: "Content",
      nameFa: "پوشش نکات کلیدی فایل صوتی",
      nameEn: "Content & Main Ideas",
      maxScore: 2,
      description: "Provides a good summary of the text. All relevant aspects of the spoken audio are mentioned.",
      descriptionFa: "پوشش دقیق پیام اصلی و نکات کلیدی فایل صوتی بدون تحریف اطلاعات",
    },
    {
      id: "form",
      name: "Form",
      nameFa: "تعداد کلمات (۲۰ تا ۳۰ کلمه)",
      nameEn: "Word Count & Format (20–30 words)",
      maxScore: 2,
      description: "2 points: 20–30 words. 1 point: 15–19 or 31–35 words. 0 points: <15 or >35 words, all caps, or bullet points.",
      descriptionFa: "رعایت بازه رسمی ۲۰ تا ۳۰ کلمه در PTE Core (بازه مرزی ۱۵–۱۹ یا ۳۱–۳۵ دارای ۱ امتیاز)",
    },
    {
      id: "grammar",
      name: "Grammar",
      nameFa: "گرامر و ساختار جمله",
      nameEn: "Grammatical Accuracy",
      maxScore: 2,
      description: "Has correct grammatical structure with no errors.",
      descriptionFa: "ساختار دستوری صحیح و ترکیب اصولی جملات",
    },
    {
      id: "vocabulary",
      name: "Vocabulary",
      nameFa: "واژگان و انتخاب کلمات",
      nameEn: "Lexical Choice",
      maxScore: 2,
      description: "Has appropriate choice of words and accurate paraphrasing.",
      descriptionFa: "انتخاب واژگان دقیق و متناسب با موضوع فایل صوتی",
    },
    {
      id: "spelling",
      name: "Spelling",
      nameFa: "املای واژگان",
      nameEn: "Spelling Accuracy",
      maxScore: 2,
      description: "Correct spelling in consistent English convention (0 errors = 2, 1 error = 1, >1 errors = 0).",
      descriptionFa: "املای صحیح تمامی واژگان (بدون خطای املایی = ۲ امتیاز، یک خطا = ۱ امتیاز)",
    },
  ],
  calculateOverall: (subScores) => {
    const rawTotal = Object.values(subScores).reduce((acc, v) => acc + (v || 0), 0);
    const maxRaw = 10; // 2 + 2 + 2 + 2 + 2
    const ratio = Math.min(1, Math.max(0, rawTotal / maxRaw));
    const overallScore = Math.round(10 + ratio * 80);

    let estimatedBenchmark = "CLB 4";
    if (overallScore >= 88) estimatedBenchmark = "CLB 10+";
    else if (overallScore >= 79) estimatedBenchmark = "CLB 9";
    else if (overallScore >= 69) estimatedBenchmark = "CLB 8";
    else if (overallScore >= 60) estimatedBenchmark = "CLB 7";
    else if (overallScore >= 51) estimatedBenchmark = "CLB 6";
    else if (overallScore >= 41) estimatedBenchmark = "CLB 5";
    else if (overallScore >= 33) estimatedBenchmark = "CLB 4";
    else estimatedBenchmark = "زیر CLB 4";

    return { overallScore, estimatedBenchmark };
  },
};

export const PTE_CORE_RUBRIC: ExamRubricDefinition = {
  examId: "pte-core",
  examName: "PTE Core™",
  scoreScale: "Pearson 10–90",
  maxScore: 90,
  criteria: [
    {
      id: "content",
      name: "Content",
      nameFa: "محتوا و انطباق با تسک",
      nameEn: "Content & Prompt Fulfillment",
      maxScore: 3,
      description: "All prompt elements addressed with relevant supporting information.",
      descriptionFa: "پاسخ به تمام بخش‌های تسک و مرتبط بودن ایده‌ها با صورت سوال",
    },
    {
      id: "form",
      name: "Form & Length",
      nameFa: "تعداد واژگان و قالب",
      nameEn: "Form & Word Count Adherence",
      maxScore: 2,
      description: "Adherence to expected word count (e.g. 100-120 words for email) and formatting.",
      descriptionFa: "رعایت دقیق بازه مجاز واژگان و قالب‌بندی استاندارد ایمیل/متن",
    },
    {
      id: "grammar",
      name: "Grammar",
      nameFa: "گرامر و ساختار جمله",
      nameEn: "Grammatical Accuracy & Range",
      maxScore: 2,
      description: "Grammatical control, variety of simple and complex sentence structures.",
      descriptionFa: "صحت دستوری، کاربرد ساختارهای ساده و مرکب با کمترین خطا",
    },
    {
      id: "vocabulary",
      name: "Vocabulary",
      nameFa: "واژگان و اصطلاحات",
      nameEn: "Lexical Resource & Precision",
      maxScore: 2,
      description: "Appropriate word choice, range of workplace/academic vocabulary, natural collocations.",
      descriptionFa: "تنوع دایره لغات، کاربرد صحیح کالوکیشن‌ها و لحن کاری مناسب",
    },
    {
      id: "spelling",
      name: "Spelling",
      nameFa: "املای کلمات",
      nameEn: "Spelling Conventions",
      maxScore: 2,
      description: "Consistent spelling in standard UK, US, or Canadian English.",
      descriptionFa: "صحت املای کلمات بر پایه یک استاندارد پیوسته (کانادایی، آمریکایی یا بریتانیایی)",
    },
  ],
  calculateOverall: (subScores) => {
    // Total raw max = 11 points (3 + 2 + 2 + 2 + 2)
    const rawTotal = Object.values(subScores).reduce((acc, v) => acc + (v || 0), 0);
    const maxRaw = 11;
    const ratio = Math.min(1, Math.max(0, rawTotal / maxRaw));

    // Scale to Pearson 10–90
    const overallScore = Math.round(10 + ratio * 80);

    // Official IRCC conversion for PTE Core Writing:
    let estimatedBenchmark = "CLB 4";
    if (overallScore >= 88) estimatedBenchmark = "CLB 10+";
    else if (overallScore >= 79) estimatedBenchmark = "CLB 9";
    else if (overallScore >= 69) estimatedBenchmark = "CLB 8";
    else if (overallScore >= 60) estimatedBenchmark = "CLB 7";
    else if (overallScore >= 51) estimatedBenchmark = "CLB 6";
    else if (overallScore >= 41) estimatedBenchmark = "CLB 5";
    else if (overallScore >= 33) estimatedBenchmark = "CLB 4";
    else estimatedBenchmark = "زیر CLB 4";

    return { overallScore, estimatedBenchmark };
  },
};

/* ============================================================================
   2. CELPIP GENERAL WRITING RUBRIC
   Scaled CLB 1-12
   ============================================================================ */

export const CELPIP_RUBRIC: ExamRubricDefinition = {
  examId: "celpip",
  examName: "CELPIP General",
  scoreScale: "CLB 1–12",
  maxScore: 12,
  criteria: [
    {
      id: "content_completeness",
      name: "Content / Completeness",
      nameFa: "محتوا و پاسخ به تمام بندها",
      nameEn: "Content & Completeness",
      maxScore: 12,
      description: "Depth and relevance of ideas, full coverage of all bullet points or survey options.",
      descriptionFa: "کیفیت و عمق ایده‌ها و پوشش کامل تمام بولت‌پوینت‌های مطرح شده در سوال",
    },
    {
      id: "vocabulary",
      name: "Vocabulary",
      nameFa: "دامنه لغات و دقت معنایی",
      nameEn: "Vocabulary & Word Choice",
      maxScore: 12,
      description: "Word choice precision, collocations, idiomatic expressions, avoiding repetition.",
      descriptionFa: "تنوع لغوی، اصطلاحات طبیعی کانادایی و عدم تکرار غیرضروری واژگان",
    },
    {
      id: "readability",
      name: "Readability & Coherence",
      nameFa: "خوانایی و پیوستگی متن",
      nameEn: "Readability & Coherence",
      maxScore: 12,
      description: "Logical transition between paragraphs, sentence flow, formatting, punctuation.",
      descriptionFa: "انسجام پاراگراف‌ها، اتصال‌دهنده‌های منطقی (Connectors) و نقطه‌گذاری اصولی",
    },
    {
      id: "task_fulfillment",
      name: "Task Fulfillment",
      nameFa: "انجام وظیفه و لحن متناسب",
      nameEn: "Task Fulfillment & Register",
      maxScore: 12,
      description: "Adherence to 150-200 word count, appropriate register (formal/informal) and tone.",
      descriptionFa: "رعایت بازه ۱۵۰ تا ۲۰۰ واژه، حفظ لحن رسمی/دوستانه مناسب و اقناع مخاطب",
    },
  ],
  calculateOverall: (subScores) => {
    const scores = Object.values(subScores);
    if (!scores.length) return { overallScore: 5, estimatedBenchmark: "CLB 5" };
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    const overallScore = Math.round(avg * 10) / 10;
    const rounded = Math.round(overallScore);
    const estimatedBenchmark = `CLB ${rounded >= 10 ? "10+" : rounded}`;
    return { overallScore, estimatedBenchmark };
  },
};

/* ============================================================================
   3. TCF CANADA WRITING RUBRIC (FEI Grille officielle)
   Scaled 0-20 points -> NCLC 4-12
   ============================================================================ */

export const TCF_CANADA_RUBRIC: ExamRubricDefinition = {
  examId: "tcf-canada",
  examName: "TCF Canada",
  scoreScale: "0–20 (NCLC 4–12)",
  maxScore: 20,
  criteria: [
    {
      id: "respect_consigne",
      name: "Respect de la consigne",
      nameFa: "رعایت دستورالعمل و قالب",
      nameEn: "Task Compliance & Format",
      maxScore: 5,
      description: "Adéquation à la situation de communication, respect de la longueur et du type de texte.",
      descriptionFa: "انطباق با موقعیت ارتباطی، رعایت تعداد کلمات و فرمت نامه/پیام فرانسوی",
    },
    {
      id: "correction_linguistique",
      name: "Correction linguistique",
      nameFa: "صحت دستوری و گرامر فرانسوی",
      nameEn: "Grammatical Accuracy",
      maxScore: 5,
      description: "Morphosyntaxe, temps verbaux (subjonctif, passé composé, etc.), accords et orthographe.",
      descriptionFa: "درستی ساختارهای گرامری، تطابق صفت و موصوف، زمان‌های افعال و ارتوگراف",
    },
    {
      id: "richesse_vocabulaire",
      name: "Richesse du vocabulaire",
      nameFa: "غنای واژگان و اصطلاحات فرانسوی",
      nameEn: "Lexical Resource",
      maxScore: 5,
      description: "Étendue lexicale, précision des termes, registres de langue adaptés.",
      descriptionFa: "دامنه واژگان، اصطلاحات دقیق فرانسوی و استفاده از لحن متناسب با مخاطب",
    },
    {
      id: "coherence_textuelle",
      name: "Cohérence textuelle",
      nameFa: "انسجام و پیوستگی متنی",
      nameEn: "Textual Coherence & Connectors",
      maxScore: 5,
      description: "Enchaînement logique des idées, connecteurs logiques, fluidité de la lecture.",
      descriptionFa: "چیدمان منطقی استدلال‌ها، حروف ربط فرانسوی و پیوستگی پاراگراف‌ها",
    },
  ],
  calculateOverall: (subScores) => {
    const rawTotal = Object.values(subScores).reduce((a, b) => a + (b || 0), 0);
    const overallScore = Math.min(20, Math.max(0, Math.round(rawTotal * 10) / 10));

    // NCLC conversion for TCF Canada Writing:
    let estimatedBenchmark = "NCLC 4 (A2)";
    if (overallScore >= 16) estimatedBenchmark = "NCLC 9+ (C1/C2)";
    else if (overallScore >= 14) estimatedBenchmark = "NCLC 8 (B2 Avancé)";
    else if (overallScore >= 10) estimatedBenchmark = "NCLC 7 (B2 Standard)";
    else if (overallScore >= 7) estimatedBenchmark = "NCLC 5-6 (B1)";
    else if (overallScore >= 4) estimatedBenchmark = "NCLC 4 (A2)";
    else estimatedBenchmark = "زیر NCLC 4";

    return { overallScore, estimatedBenchmark };
  },
};

/* ============================================================================
   4. TEF CANADA WRITING RUBRIC (CCIP Grille d'évaluation)
   ============================================================================ */

export const TEF_CANADA_RUBRIC: ExamRubricDefinition = {
  examId: "tef-canada",
  examName: "TEF Canada",
  scoreScale: "0–20 (NCLC 4–12)",
  maxScore: 20,
  criteria: [
    {
      id: "respect_consigne",
      name: "Respect de la consigne et argumentation",
      nameFa: "رعایت دستورالعمل و استدلال",
      nameEn: "Task Compliance & Argumentation",
      maxScore: 5,
      description: "Prise en compte du destinataire, force des arguments (Section B) ou fait divers (Section A).",
      descriptionFa: "توجه به مخاطب، قدرت استدلال‌های منطقی در بخش B یا تکمیل خبر حادثه در بخش A",
    },
    {
      id: "correction_linguistique",
      name: "Correction linguistique",
      nameFa: "صحت ساختارهای دستوری فرانسوی",
      nameEn: "Grammatical Correctness",
      maxScore: 5,
      description: "Maîtrise des structures syntaxiques complexes, accords et conjugaisons.",
      descriptionFa: "تسلط بر جملات پیچیده، صرف افعال در وجوه مختلف و تطابق‌های دستوری",
    },
    {
      id: "richesse_vocabulaire",
      name: "Richesse du vocabulaire",
      nameFa: "تنوع واژگان فرانسوی",
      nameEn: "Vocabulary Range & Variety",
      maxScore: 5,
      description: "Variété, justesse et expressivité du vocabulaire utilisé.",
      descriptionFa: "تنوع واژگان، کاربرد کلمات مترادف و اجتناب از تکرار لغات عمومی",
    },
    {
      id: "coherence_organisation",
      name: "Cohérence et organisation",
      nameFa: "انسجام و ساختار پاراگراف‌ها",
      nameEn: "Coherence & Organization",
      maxScore: 5,
      description: "Progression logique du texte, découpage en paragraphes et connecteurs logiques.",
      descriptionFa: "تقسیم‌بندی منطقی پاراگراف‌ها و استفاده هوشمندانه از حروف ربط فرانسوی",
    },
  ],
  calculateOverall: (subScores) => {
    const rawTotal = Object.values(subScores).reduce((a, b) => a + (b || 0), 0);
    const overallScore = Math.min(20, Math.max(0, Math.round(rawTotal * 10) / 10));

    let estimatedBenchmark = "NCLC 4 (A2)";
    if (overallScore >= 16) estimatedBenchmark = "NCLC 9+ (C1/C2)";
    else if (overallScore >= 14) estimatedBenchmark = "NCLC 8 (B2 Avancé)";
    else if (overallScore >= 10) estimatedBenchmark = "NCLC 7 (B2 Standard)";
    else if (overallScore >= 7) estimatedBenchmark = "NCLC 5-6 (B1)";
    else if (overallScore >= 4) estimatedBenchmark = "NCLC 4 (A2)";
    else estimatedBenchmark = "زیر NCLC 4";

    return { overallScore, estimatedBenchmark };
  },
};

/**
 * Returns the official rubric definition for any supported exam and optional taskId.
 */
export function getRubricForExam(exam: string, taskId?: string): ExamRubricDefinition {
  const normalized = exam.toLowerCase().replace(/_/g, "-");
  const lowerTask = (taskId || "").toLowerCase();
  if (normalized.includes("pte")) {
    if (
      lowerTask === "swt" ||
      lowerTask.includes("summarize_written_text") ||
      lowerTask.includes("summarize-written-text") ||
      lowerTask.includes("summarize written text")
    ) {
      return PTE_CORE_SWT_RUBRIC;
    }
    if (
      lowerTask === "sst" ||
      lowerTask.includes("summarize_spoken_text") ||
      lowerTask.includes("summarize-spoken-text") ||
      lowerTask.includes("summarize spoken text")
    ) {
      return PTE_CORE_SST_RUBRIC;
    }
    return PTE_CORE_RUBRIC;
  }
  if (normalized.includes("tcf")) return TCF_CANADA_RUBRIC;
  if (normalized.includes("tef")) return TEF_CANADA_RUBRIC;
  return CELPIP_RUBRIC;
}

