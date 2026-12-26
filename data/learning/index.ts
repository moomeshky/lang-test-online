import type { LearningCard, LearningExam, LearningModuleId } from "@/lib/learningHub/srs";
import { CELPIP_TEMPLATE_CARDS } from "./celpipTemplates";
import { CELPIP_CONNECTOR_CARDS } from "./celpipConnectors";
import { CELPIP_COLLOCATION_CARDS } from "./celpipCollocations";
import { CELPIP_PREPOSITION_CARDS } from "./celpipPrepositions";

export interface LearningModuleMeta {
  id: LearningModuleId;
  href: string;
  icon: string;
  titleFa: string;
  shortTitleFa: string;
  subtitleFa: string;
  accentClass: string;
  exams: LearningExam[];
}

export const LEARNING_MODULES: LearningModuleMeta[] = [
  {
    id: "templates",
    href: "/learn/templates",
    icon: "🧩",
    titleFa: "قالب‌های پاسخ (CLB 7 vs 10)",
    shortTitleFa: "قالب‌های پاسخ",
    subtitleFa: "مقایسه زنده CLB 7 با CLB 10 برای Writing (W1–W2) و Speaking (S1–S8)",
    accentClass: "from-rose-500 to-orange-500",
    exams: ["celpip"],
  },
  {
    id: "connectors",
    href: "/learn/connectors",
    icon: "🔗",
    titleFa: "اتصال جملات بدون ارور",
    shortTitleFa: "اتصال جملات",
    subtitleFa: "رفع Comma Splice، Run-on، تله Although...but و نشانه‌گذاری حرفه‌ای",
    accentClass: "from-indigo-500 to-sky-500",
    exams: ["celpip"],
  },
  {
    id: "collocations",
    href: "/learn/collocations",
    icon: "💎",
    titleFa: "کالوکیشن‌های نمره‌ساز",
    shortTitleFa: "کالوکیشن‌ها",
    subtitleFa: "جایگزینی ترجمه‌های تحت‌اللفظی فارسی با ترکیب‌های طبیعی در ۶ موضوع اصلی CELPIP",
    accentClass: "from-emerald-500 to-teal-500",
    exams: ["celpip"],
  },
  {
    id: "prepositions",
    href: "/learn/prepositions",
    icon: "🎯",
    titleFa: "حروف اضافه کاربردی",
    shortTitleFa: "حروف اضافه",
    subtitleFa: "in/on/at، فعل و صفت + حرف اضافه و تله‌های کلاسیک فارسی‌زبانان",
    accentClass: "from-amber-500 to-rose-500",
    exams: ["celpip"],
  },
];

export const ALL_CELPIP_LEARNING_CARDS: LearningCard[] = [
  ...CELPIP_TEMPLATE_CARDS,
  ...CELPIP_CONNECTOR_CARDS,
  ...CELPIP_COLLOCATION_CARDS,
  ...CELPIP_PREPOSITION_CARDS,
];

export function getLearningCards(
  exam: LearningExam = "celpip",
  module?: LearningModuleId
): LearningCard[] {
  const pool = exam === "celpip" ? ALL_CELPIP_LEARNING_CARDS : [];
  if (!module) return pool;
  return pool.filter((c) => c.module === module);
}
