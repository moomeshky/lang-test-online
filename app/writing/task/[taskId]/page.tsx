"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { usePlatform, type ExamType } from "@/components/PlatformContext";

interface TaskMetadata {
  badgeLabel: string;
  titleEnOrFr: string;
  titleFa: string;
  wordCountRange: string;
  timeLimit: string;
  instructionsEnOrFr: string;
  instructionsFa: string;
  topicsCount: number;
  monthsCount: number;
}

function normalizeTaskNumber(rawTaskId: string): "1" | "2" | "3" {
  const lower = rawTaskId.toLowerCase();
  if (lower.includes("2")) return "2";
  if (lower.includes("3")) return "3";
  return "1";
}

function getTaskMetadata(exam: ExamType, taskNum: "1" | "2" | "3"): TaskMetadata {
  switch (exam) {
    case "TCF": {
      if (taskNum === "2") {
        return {
          badgeLabel: "TCF Canada • Expression Écrite — Tâche 2",
          titleEnOrFr: "Rédaction d'un article ou d'un courrier",
          titleFa: "نوشتن مقاله یا نامه تجربه‌محور",
          wordCountRange: "120 to 150 words (۱۲۰ تا ۱۵۰ کلمه)",
          timeLimit: "20 minutes",
          instructionsEnOrFr:
            "Write an article, blog post, or letter sharing an experience (e.g., a trip, an event, or a service) while providing arguments, advice, or recommendations.",
          instructionsFa:
            "در تسک ۲ آزمون TCF، باید یک مقاله وبلاگی یا نامه بنویسید و ضمن روایت یک تجربه شخصی، نظر و پیشنهادهای خود را با انسجام بالا مطرح کنید.",
          topicsCount: 92,
          monthsCount: 54,
        };
      }
      if (taskNum === "3") {
        return {
          badgeLabel: "TCF Canada • Expression Écrite — Tâche 3",
          titleEnOrFr: "Comparaison de deux points de vue",
          titleFa: "مقایسه دو دیدگاه و ارائه نظر شخصی",
          wordCountRange: "120 to 180 words (۱۲۰ تا ۱۸۰ کلمه)",
          timeLimit: "25 minutes",
          instructionsEnOrFr:
            "Synthesize two opposing short documents in the first paragraph (40–60 words), then express and justify your personal stance on the debate (80–120 words).",
          instructionsFa:
            "در تسک ۳ آزمون TCF، ابتدا دو متن کوتاه با دیدگاه‌های مخالف را خلاصه کرده و در پاراگراف دوم نظر مستدل خود را بیان می‌کنید.",
          topicsCount: 78,
          monthsCount: 48,
        };
      }
      return {
        badgeLabel: "TCF Canada • Expression Écrite — Tâche 1",
        titleEnOrFr: "Rédaction d'un message",
        titleFa: "نوشتن پیام",
        wordCountRange: "60 to 120 words (۶۰ تا ۱۲۰ کلمه)",
        timeLimit: "15 minutes",
        instructionsEnOrFr:
          "Write a message to describe, tell, and/or invite one or more people. Ensure all bullet points in the prompt (date, place, activities, reason) are addressed clearly.",
        instructionsFa:
          "در تسک ۱ آزمون TCF، باید یک پیام کوتاه یا ایمیل دوستانه/نیمه‌رسمی در ۶۰ تا ۱۲۰ کلمه بنویسید و تمام نکات خواسته شده در صورت سوال را پوشش دهید.",
        topicsCount: 85,
        monthsCount: 50,
      };
    }

    case "TEF": {
      if (taskNum === "2" || taskNum === "3") {
        return {
          badgeLabel: "TEF Canada • Expression Écrite — Section B",
          titleEnOrFr: "Lettre argumentative au rédacteur",
          titleFa: "نگارش نامه استدلالی به سردبیر",
          wordCountRange: "Minimum 200 words (حداقل ۲۰۰ کلمه)",
          timeLimit: "40 minutes",
          instructionsEnOrFr:
            "Express and justify your point of view in response to a controversial statement published in a newspaper using at least three developed arguments and examples.",
          instructionsFa:
            "در بخش B آزمون TEF، باید در قالب یک نامه رسمی به سردبیر روزنامه، حداقل با ۳ استدلال و مثال عینی از دیدگاه خود دفاع کنید.",
          topicsCount: 74,
          monthsCount: 46,
        };
      }
      return {
        badgeLabel: "TEF Canada • Expression Écrite — Section A",
        titleEnOrFr: "La suite d'un fait divers",
        titleFa: "تکمیل خبر روزنامه (Fait divers)",
        wordCountRange: "Minimum 80 words (حداقل ۸۰ کلمه)",
        timeLimit: "20 minutes",
        instructionsEnOrFr:
          "Continue the beginning of a short news story using past tenses (passé composé, imparfait, plus-que-parfait) and passive voice while adding multiple plot twists.",
        instructionsFa:
          "در بخش A آزمون TEF، ادامه یک خبر کوتاه روزنامه را در حداقل ۸۰ کلمه با استفاده دقیق از زمان‌های گذشته فرانسوی می‌نویسید.",
        topicsCount: 80,
        monthsCount: 50,
      };
    }

    case "PTE Core": {
      if (taskNum === "2" || taskNum === "3") {
        return {
          badgeLabel: "PTE Core • Writing — Task 2",
          titleEnOrFr: "Summarize Written Text",
          titleFa: "خلاصه‌نویسی متن در ۵ تا ۳۰ کلمه",
          wordCountRange: "25 to 50 words (۲۵ تا ۵۰ کلمه)",
          timeLimit: "10 minutes",
          instructionsEnOrFr:
            "Read the passage below and summarize its main points concisely using clear connectors and accurate vocabulary within the strict word count range.",
          instructionsFa:
            "در این بخش از PTE Core، باید ایده‌های اصلی متن داده شده را به صورت دقیق و منسجم خلاصه کنید.",
          topicsCount: 68,
          monthsCount: 42,
        };
      }
      return {
        badgeLabel: "PTE Core • Writing — Task 1",
        titleEnOrFr: "Write an Email",
        titleFa: "نوشتن ایمیل کاربردی",
        wordCountRange: "Minimum 100 words (Optimal: 100 to 120 words)",
        timeLimit: "9 minutes",
        instructionsEnOrFr:
          "Read a description of a situation and write an email addressing all three bulleted themes using appropriate greeting, sign-off, and register.",
        instructionsFa:
          "در تسک ایمیل PTE Core، باید در ۹ دقیقه یک ایمیل ساختاریافته بنویسید که هر سه نکته خواسته شده را با لحن مناسب پوشش دهد.",
        topicsCount: 85,
        monthsCount: 50,
      };
    }

    case "CELPIP":
    default: {
      if (taskNum === "2" || taskNum === "3") {
        return {
          badgeLabel: "CELPIP General • Writing — Task 2",
          titleEnOrFr: "Responding to Survey Questions",
          titleFa: "پاسخ به سوالات نظرسنجی",
          wordCountRange: "150 to 200 words (۱۵۰ تا ۲۰۰ کلمه)",
          timeLimit: "26 minutes",
          instructionsEnOrFr:
            "Choose one of two options in a community or workplace survey and justify your choice with clear reasons, examples, and advanced discourse markers.",
          instructionsFa:
            "در تسک ۲ رایتینگ سلپیپ، باید بین دو گزینه نظرسنجی یکی را انتخاب کرده و در ۱۵۰ تا ۲۰۰ کلمه با دلایل و مثال‌های قوی از انتخاب خود دفاع کنید.",
          topicsCount: 82,
          monthsCount: 50,
        };
      }
      return {
        badgeLabel: "CELPIP General • Writing — Task 1",
        titleEnOrFr: "Writing an Email",
        titleFa: "نوشتن ایمیل",
        wordCountRange: "150 to 200 words (۱۵۰ تا ۲۰۰ کلمه)",
        timeLimit: "27 minutes",
        instructionsEnOrFr:
          "Read the scenario carefully and write a well-structured email (150 to 200 words) that completely addresses all 3 bullet points using the appropriate formal, semi-formal, or informal tone.",
        instructionsFa:
          "در تسک ۱ رایتینگ سلپیپ، باید در ۲۷ دقیقه یک ایمیل ۱۵۰ تا ۲۰۰ کلمه‌ای بنویسید که هر ۳ خواسته سوال را به طور کامل و با لحن متناسب پوشش دهد.",
        topicsCount: 85,
        monthsCount: 50,
      };
    }
  }
}

interface NavModeItem {
  id: string;
  titleEn: string;
  titleFa: string;
  descEn: string;
  descFa: string;
  slug: string;
  isLocked?: boolean;
  accentGradient: string;
  iconBg: string;
  svgIcon: React.ReactNode;
}

function getNavigationModes(taskId: string): NavModeItem[] {
  return [
    {
      id: "search",
      titleEn: "Search",
      titleFa: "جست و جو",
      descEn: "Search topics by keyword, prompt scenario, or key vocabulary.",
      descFa: "جستجوی سریع در میان تمام سوژه‌ها بر اساس کلمه کلیدی یا موضوع",
      slug: `/writing/task/${taskId}/search`,
      accentGradient: "hover:border-sky-500",
      iconBg: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
      svgIcon: (
        <svg
          className="w-6 h-6"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
          />
        </svg>
      ),
    },
    {
      id: "by-month",
      titleEn: "By Month",
      titleFa: "بر حسب ماه",
      descEn: "Browse real exam topics organized chronologically by month and year.",
      descFa: "مرور سوالات واقعی آزمون‌ها به تفکیک ماه و سال برگزاری",
      slug: `/writing/task/${taskId}/by-month`,
      accentGradient: "hover:border-indigo-500",
      iconBg:
        "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",
      svgIcon: (
        <svg
          className="w-6 h-6"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5"
          />
        </svg>
      ),
    },
    {
      id: "by-frequency",
      titleEn: "High Frequency",
      titleFa: "سوژه‌های پر تکرار",
      descEn: "Practice the most repeated exam questions first to maximize readiness.",
      descFa: "تمرکز روی پرتکرارترین سوالات گزارش‌شده در آزمون‌های اخیر",
      slug: `/writing/task/${taskId}/by-frequency`,
      accentGradient: "hover:border-amber-500",
      iconBg:
        "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
      svgIcon: (
        <svg
          className="w-6 h-6"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15.362 5.214A8.252 8.252 0 0112 21 8.25 8.25 0 016.038 7.048 8.287 8.287 0 009 9.6a8.983 8.983 0 013.361-6.867 8.21 8.21 0 003 2.48z"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 18a3.75 3.75 0 00.495-7.467 5.99 5.99 0 00-1.925 3.546 5.974 5.974 0 01-2.133-1A3.75 3.75 0 0012 18z"
          />
        </svg>
      ),
    },
    {
      id: "by-category",
      titleEn: "By Category",
      titleFa: "گروه‌بندی شده",
      descEn: "Topics grouped by theme (Housing, Workplace, Community, Travel, Services).",
      descFa: "دسته‌بندی موضوعی سوژه‌ها (مسکن، محیط کار، خدمات شهری، سفر و ...)",
      slug: `/writing/task/${taskId}/by-category`,
      accentGradient: "hover:border-emerald-500",
      iconBg:
        "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
      svgIcon: (
        <svg
          className="w-6 h-6"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z"
          />
        </svg>
      ),
    },
    {
      id: "semantic-map",
      titleEn: "Semantic Map 🔒",
      titleFa: "نقشه معنایی سوژه‌ها",
      descEn: "Interactive visual graph where semantically similar topics are clustered together.",
      descFa: "گراف تعاملی هوشمند که سوژه‌های هم‌خانواده را در کنار هم خوشه‌بندی می‌کند",
      slug: `/writing/task/${taskId}/semantic-map`,
      isLocked: true,
      accentGradient: "hover:border-purple-500",
      iconBg:
        "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300",
      svgIcon: (
        <svg
          className="w-6 h-6"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <circle cx="6" cy="6" r="2.5" />
          <circle cx="18" cy="6" r="2.5" />
          <circle cx="12" cy="18" r="2.5" />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M8.2 7.2l7.6 0M7.2 8.2l3.8 7.6M16.8 8.2l-3.8 7.6"
          />
        </svg>
      ),
    },
    {
      id: "export",
      titleEn: "Export",
      titleFa: "خروجی گرفتن",
      descEn: "Export topics along with your saved responses and AI evaluations (PDF / JSON).",
      descFa: "دریافت فایل خروجی از سوالات به همراه پاسخ‌ها و تصحیح‌های ذخیره شده شما",
      slug: `/writing/task/${taskId}/export`,
      accentGradient: "hover:border-teal-500",
      iconBg: "bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300",
      svgIcon: (
        <svg
          className="w-6 h-6"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"
          />
        </svg>
      ),
    },
    {
      id: "samples",
      titleEn: "Sample Answers",
      titleFa: "نمونه پاسخ‌ها",
      descEn: "Browse topics with verified CLB 9+ / NCLC 9+ high-scoring sample responses.",
      descFa: "مطالعه نمونه پاسخ‌های استاندارد نمره بالا به همراه تحلیل ساختار و لغات",
      slug: `/writing/task/${taskId}/samples`,
      accentGradient: "hover:border-rose-500",
      iconBg: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
      svgIcon: (
        <svg
          className="w-6 h-6"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
          />
        </svg>
      ),
    },
    {
      id: "by-structure",
      titleEn: "By Structure 🔒",
      titleFa: "بر حسب ساختار",
      descEn: "Grouped by writing structure & tone (Formal complaint, Informal invitation, Requesting info, Expressing opinion).",
      descFa: "تفکیک بر اساس ساختار و لحن (شکایت رسمی، دعوت دوستانه، درخواست اطلاعات، بیان دیدگاه)",
      slug: `/writing/task/${taskId}/by-structure`,
      isLocked: true,
      accentGradient: "hover:border-cyan-500",
      iconBg: "bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300",
      svgIcon: (
        <svg
          className="w-6 h-6"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25H12"
          />
        </svg>
      ),
    },
  ];
}

function TaskOverviewInner() {
  const params = useParams<{ taskId: string }>();
  const rawTaskId = params?.taskId || "1";
  const taskNum = normalizeTaskNumber(rawTaskId);

  const { activeExam } = usePlatform();
  const taskMeta = getTaskMetadata(activeExam, taskNum);
  const navModes = getNavigationModes(rawTaskId);

  const maxTasks = activeExam === "TCF" ? (["1", "2", "3"] as const) : (["1", "2"] as const);

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Breadcrumb & Task Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          <Link
            href="/dashboard"
            className="font-semibold hover:text-[#1e3c72] dark:hover:text-sky-400 transition"
          >
            ← Home Dashboard (داشبورد)
          </Link>
          <span>/</span>
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {activeExam} Writing
          </span>
          <span>/</span>
          <span className="font-bold text-[#1e3c72] dark:text-sky-400">
            Task {taskNum}
          </span>
        </div>

        {/* Task Number Switcher Pills */}
        <div className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          {maxTasks.map((num) => {
            const isCurrent = taskNum === num;
            return (
              <Link
                key={num}
                href={`/writing/task/${num}`}
                className={`h-9 sm:h-10 px-3.5 inline-flex items-center justify-center rounded-lg text-xs font-bold transition select-none ${
                  isCurrent
                    ? "bg-[#1e3c72] text-white shadow-2xs"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {activeExam === "TCF" ? `Tâche ${num}` : `Task ${num}`}
              </Link>
            );
          })}
        </div>
      </div>

      {/* 1. Task Info Header Box */}
      <section
        aria-label="Task Information Header"
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md overflow-hidden"
      >
        <div className="bg-gradient-to-r from-[#1e3c72] to-[#2a5298] px-6 sm:px-8 py-6 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-white/15 border border-white/25 text-sky-100">
              {taskMeta.badgeLabel}
            </span>

            {/* Bilingual Task Title */}
            <div className="flex flex-wrap items-baseline gap-3 pt-1">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                {taskMeta.titleEnOrFr}
              </h1>
              <span className="text-white/50 text-xl font-light">/</span>
              <span
                dir="rtl"
                className="text-xl sm:text-2xl font-bold text-amber-300"
              >
                {taskMeta.titleFa}
              </span>
            </div>
          </div>

          {/* Stat Badges showing total topics and months covered */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="px-4 py-2.5 rounded-xl bg-white/10 border border-white/20 backdrop-blur-xs text-center min-w-[110px]">
              <div className="text-xl font-black text-white">
                {taskMeta.topicsCount} topics
              </div>
              <div dir="rtl" className="text-[11px] text-sky-200 font-semibold">
                {taskMeta.topicsCount} سوژه واقعی
              </div>
            </div>

            <div className="px-4 py-2.5 rounded-xl bg-white/10 border border-white/20 backdrop-blur-xs text-center min-w-[110px]">
              <div className="text-xl font-black text-amber-300">
                {taskMeta.monthsCount} months
              </div>
              <div dir="rtl" className="text-[11px] text-sky-200 font-semibold">
                {taskMeta.monthsCount} ماه آرشیو
              </div>
            </div>

            <Link
              href="/writing/celpip-task-1"
              className="px-4 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs sm:text-sm shadow-md transition flex items-center gap-2"
            >
              <span>✍️ Launch AI Simulator</span>
              <span dir="rtl" className="text-xs font-bold">
                (شروع شبیه‌ساز)
              </span>
            </Link>
          </div>
        </div>

        {/* Task Instructions & Word Count Details */}
        <div className="p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-200 text-xs sm:text-sm font-bold">
              <span>📏 Required Word Count:</span>
              <span className="font-extrabold">{taskMeta.wordCountRange}</span>
            </span>

            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs sm:text-sm font-bold">
              <span>⏱️ Recommended Time:</span>
              <span className="font-extrabold">{taskMeta.timeLimit}</span>
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-1">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Official Task Instructions
              </div>
              <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed">
                {taskMeta.instructionsEnOrFr}
              </p>
            </div>

            <div
              dir="rtl"
              className="p-4 rounded-xl bg-sky-50/50 dark:bg-sky-950/20 border border-sky-200/70 dark:border-sky-900/50 text-end"
            >
              <div className="text-xs font-bold text-sky-700 dark:text-sky-400 mb-1.5">
                راهنمای فارسی تسک و معیار نمره‌دهی
              </div>
              <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed">
                {taskMeta.instructionsFa}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. 8-Card Navigation Mode Grid */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
              Choose your navigation mode
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select how you would like to explore the {taskMeta.topicsCount}{" "}
              real exam prompts for {activeExam}.
            </p>
          </div>
          <span
            dir="rtl"
            className="text-base sm:text-lg font-extrabold text-[#1e3c72] dark:text-sky-400"
          >
            روش مرور سوالات را انتخاب کنید
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {navModes.map((modeCard) => (
            <Link
              key={modeCard.id}
              href={modeCard.slug}
              className={`group rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 ${modeCard.accentGradient} p-5 shadow-xs hover:shadow-lg transition-all flex flex-col justify-between`}
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div
                    className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${modeCard.iconBg}`}
                  >
                    {modeCard.svgIcon}
                  </div>

                  {modeCard.isLocked ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300/60">
                      PRO 🔒
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      {taskMeta.topicsCount} Topics
                    </span>
                  )}
                </div>

                {/* Bilingual Card Title */}
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white group-hover:text-[#1e3c72] dark:group-hover:text-sky-400 transition-colors">
                    {modeCard.titleEn}
                  </h3>
                  <span
                    dir="rtl"
                    className="text-sm font-bold text-sky-700 dark:text-sky-400 text-end"
                  >
                    {modeCard.titleFa}
                  </span>
                </div>

                {/* English & Persian Descriptions */}
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-2.5 leading-relaxed">
                  {modeCard.descEn}
                </p>
                <p
                  dir="rtl"
                  className="text-xs text-slate-600 dark:text-slate-300 mt-2 leading-relaxed text-end border-t border-slate-100 dark:border-slate-800/80 pt-2"
                >
                  {modeCard.descFa}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-bold text-[#1e3c72] dark:text-sky-400">
                <span>Browse Mode</span>
                <span
                  dir="rtl"
                  className="group-hover:-translate-x-0.5 transition-transform"
                >
                  مشاهده سوالات ←
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function TaskNavigationOverviewPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center text-sm text-slate-500">
          Loading Task Navigation Overview... / در حال بارگذاری صفحه مرور سوالات...
        </div>
      }
    >
      <TaskOverviewInner />
    </Suspense>
  );
}

