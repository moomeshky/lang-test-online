import type { ExamType, LanguageCode } from "@/components/PlatformContext";
import type { ExamKey } from "@/lib/questionsRepo";

export type EnabledExamSlug = "celpip" | "pte-core" | "tcf-canada" | "tef-canada";

/**
 * Central feature flag controlling which exams are visible in user-facing
 * navigation, home page cards, exam switcher, and footer.
 *
 * Order determines display priority (CELPIP primary, PTE Core secondary).
 * Underlying routes and components for hidden exams remain intact so they
 * can be re-enabled at any time by adding their slug here.
 */
export const ENABLED_EXAMS: readonly EnabledExamSlug[] = [
  "celpip",
  "pte-core",
] as const;

/** Controls whether unreleased / "Coming Soon" language cards appear on Home. */
export const SHOW_COMING_SOON_LANGUAGES = false;

export interface ExamDisplayConfig {
  slug: EnabledExamSlug;
  key: ExamKey;
  examType: ExamType;
  language: LanguageCode;
  dataExam: EnabledExamSlug;
  hubHref: string;
  modeSelectHref: string;
  label: string;
  fullTitle: string;
  subtitleFa: string;
  descriptionFa: string;
  highlightsFa: string[];
  badgeFa: string;
  flags: ("ca" | "gb" | "fr")[];
  isPrimary?: boolean;
  isVisible: boolean;
}

const ENABLED_SET = new Set<string>(ENABLED_EXAMS);

export const EXAM_CONFIG_LIST: ExamDisplayConfig[] = [
  {
    slug: "celpip",
    key: "celpip",
    examType: "CELPIP",
    language: "en",
    dataExam: "celpip",
    hubHref: "/practice/celpip",
    modeSelectHref: "/practice/celpip/mode-select",
    label: "CELPIP",
    fullTitle: "CELPIP General",
    subtitleFa: "آزمون رسمی مهاجرت و شهروندی کانادا (IRCC)",
    descriptionFa:
      "شبیه‌ساز کامل ۴ مهارت (Listening، Reading، Writing، Speaking) همراه با ۲۸ آزمون ماک ۱۶۰ دقیقه‌ای و نمره‌دهی CLB 1–12.",
    highlightsFa: [
      "۲۸ آزمون کامل ماک (شماره ۱ تا ۲۸)",
      "تمرین تک‌تسک در حالت آزمون و تمرین آزاد",
      "ارزیابی هوشمند مکالمه و نگارش بر پایه CLB",
    ],
    badgeFa: "آزمون اصلی · پیشنهادی",
    flags: ["ca"],
    isPrimary: true,
    isVisible: ENABLED_SET.has("celpip"),
  },
  {
    slug: "pte-core",
    key: "pte",
    examType: "PTE Core",
    language: "en",
    dataExam: "pte-core",
    hubHref: "/practice/pte-core",
    modeSelectHref: "/practice/pte/mode-select",
    label: "PTE Core",
    fullTitle: "PTE Core",
    subtitleFa: "آزمون کامپیوتری پیرسون مورد تایید IRCC کانادا",
    descriptionFa:
      "تمرین استاندارد تمام ۱۹ تسک رسمی PTE Core با ارزیابی هوشمند اسپیکینگ و رایتینگ، شبیه‌ساز زمان‌دار و تبدیل نمره به CLB.",
    highlightsFa: [
      "پوشش کامل ۱۹ تسک رسمی ۴ مهارت",
      "تمرین تک‌تسک زمان‌دار و حالت یادگیری آزاد",
      "تصحیح هوشمند گرامر، واژگان و تلفظ",
    ],
    badgeFa: "آزمون فعال",
    flags: ["ca", "gb"],
    isPrimary: false,
    isVisible: ENABLED_SET.has("pte-core"),
  },
  {
    slug: "tcf-canada",
    key: "tcf",
    examType: "TCF",
    language: "fr",
    dataExam: "tcf-canada",
    hubHref: "/practice/tcf-canada",
    modeSelectHref: "/practice/tcf/mode-select",
    label: "TCF Canada",
    fullTitle: "TCF Canada",
    subtitleFa: "آزمون رسمی زبان فرانسه کانادا (FEI)",
    descriptionFa:
      "تمرین درک مطلب، شنیداری، نگارش و مکالمه فرانسوی منطبق با استاندارد NCLC.",
    highlightsFa: ["۴ مهارت رسمی FEI", "ارزیابی بر پایه NCLC"],
    badgeFa: "فرانسوی",
    flags: ["ca", "fr"],
    isVisible: ENABLED_SET.has("tcf-canada"),
  },
  {
    slug: "tef-canada",
    key: "tef",
    examType: "TEF",
    language: "fr",
    dataExam: "tef-canada",
    hubHref: "/practice/tef-canada",
    modeSelectHref: "/practice/tef/mode-select",
    label: "TEF Canada",
    fullTitle: "TEF Canada",
    subtitleFa: "آزمون رسمی زبان فرانسه اتاق بازرگانی پاریس (CCI)",
    descriptionFa:
      "شبیه‌سازی رسمی بخش‌های A و B مکالمه و نگارش همراه با درک مطلب و شنیداری.",
    highlightsFa: ["۴ مهارت رسمی CCI Paris", "ارزیابی بر پایه NCLC"],
    badgeFa: "فرانسوی",
    flags: ["ca", "fr"],
    isVisible: ENABLED_SET.has("tef-canada"),
  },
];

export function getVisibleExamConfigs(): ExamDisplayConfig[] {
  const orderMap = new Map<string, number>(
    ENABLED_EXAMS.map((slug, idx) => [slug, idx])
  );
  return EXAM_CONFIG_LIST.filter((e) => e.isVisible).sort(
    (a, b) => (orderMap.get(a.slug) ?? 99) - (orderMap.get(b.slug) ?? 99)
  );
}

export function isExamKeyVisible(key: ExamKey): boolean {
  return EXAM_CONFIG_LIST.some((e) => e.key === key && e.isVisible);
}

export function isExamTypeVisible(examType: ExamType): boolean {
  return EXAM_CONFIG_LIST.some((e) => e.examType === examType && e.isVisible);
}
