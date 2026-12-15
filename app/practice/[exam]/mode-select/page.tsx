"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { usePlatform } from "@/components/PlatformContext";
import {
  EXAM_CATALOG,
  isExamKey,
  examTypeFromKey,
  type ExamKey,
} from "@/lib/questionsRepo";
import { EXAM_ROOT_HUBS } from "@/components/TopNav";

function normalizeExamParam(raw: string): ExamKey | null {
  const clean = raw.toLowerCase().trim();
  if (clean === "pte" || clean === "pte-core") return "pte";
  if (clean === "celpip") return "celpip";
  if (clean === "tcf" || clean === "tcf-canada") return "tcf";
  if (clean === "tef" || clean === "tef-canada") return "tef";
  if (isExamKey(clean)) return clean;
  return null;
}

const DATA_EXAM_MAP: Record<ExamKey, string> = {
  pte: "pte-core",
  celpip: "celpip",
  tcf: "tcf-canada",
  tef: "tef-canada",
};

interface ModeOption {
  id: "simulator" | "practice" | "mock";
  icon: string;
  badge: string;
  titleFa: string;
  titleEn: string;
  description: string;
  features: string[];
  ctaText: string;
  accentCard: string;
  accentBadge: string;
  accentTitle: string;
  accentCheck: string;
  accentBtn: string;
}

const MODE_OPTIONS: ModeOption[] = [
  {
    id: "simulator",
    icon: "⏱️",
    badge: "محیط رسمی و استاندارد",
    titleFa: "تمرین در حالت آزمون",
    titleEn: "Exam Simulator Mode",
    description:
      "محیط واقعی و زمان‌دار آزمون؛ مناسب برای سنجش آمادگی واقعی و ارزیابی سطح نهایی پیش از شرکت در امتحان اصلی.",
    features: [
      "تایمر رسمی معکوس و زمان‌بندی استاندارد هر تسک",
      "قفل بودن راهنما و پاسخ‌های نمونه تا ثبت نهایی کارنامه",
      "محاسبه دقیق نمره کلی منطبق با معیارهای رسمی CLB / NCLC",
    ],
    ctaText: "ورود به تمرین در حالت آزمون",
    accentCard: "hover:border-rose-500",
    accentBadge: "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
    accentTitle: "text-rose-600 dark:text-rose-400",
    accentCheck: "text-rose-600 dark:text-rose-400",
    accentBtn: "bg-rose-600 hover:bg-rose-700 text-white shadow-sm",
  },
  {
    id: "practice",
    icon: "💡",
    badge: "آموزش و یادگیری آزاد",
    titleFa: "تمرین آزاد",
    titleEn: "Practice & Learning Mode",
    description:
      "تمرین آزاد بدون استرس زمان با دسترسی لحظه‌ای به نکات کلیدی، پاسخ‌های نمونه سطح بالا و تحلیل هوشمند.",
    features: [
      "زمان آزاد با قابلیت مکث و رد کردن تایمر آماده‌سازی",
      "دسترسی آنی به پاسخ‌های نمونه، ترجمه لغات و تحلیل ساختار",
      "امکان تلاش مجدد نامحدود برای تسلط کامل بر نقاط ضعف",
    ],
    ctaText: "ورود به تمرین آزاد",
    accentCard: "hover:border-emerald-500",
    accentBadge: "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
    accentTitle: "text-emerald-600 dark:text-emerald-400",
    accentCheck: "text-emerald-600 dark:text-emerald-400",
    accentBtn: "bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm",
  },
  {
    id: "mock",
    icon: "🎯",
    badge: "آزمون کامل ۴ مهارته",
    titleFa: "آزمون ماک",
    titleEn: "Full Mock Exam",
    description:
      "تجربه کامل و پیوسته آزمون اصلی از ابتدا تا انتها (~۱۶۰ دقیقه) همراه با دستورالعمل رسمی، سوال دستگرمی و کارنامه جامع.",
    features: [
      "اجرای متوالی هر ۴ مهارت (Listening، Reading، Writing و Speaking)",
      "شامل دستورالعمل‌های رسمی و سوالات دستگرمی پیش از هر مهارت",
      "ذخیره خودکار محل توقف بدون ثبت نمره در صورت خروج پیش از پایان",
    ],
    ctaText: "ورود به آزمون ماک",
    accentCard: "hover:border-rose-800",
    accentBadge: "bg-rose-950/10 dark:bg-rose-950/70 text-rose-900 dark:text-rose-200 border-rose-300 dark:border-rose-800",
    accentTitle: "text-rose-900 dark:text-rose-300",
    accentCheck: "text-rose-800 dark:text-rose-300",
    accentBtn: "bg-rose-900 hover:bg-rose-800 text-white shadow-sm",
  },
];

function ModeSelectInner() {
  const params = useParams<{ exam: string }>();
  const router = useRouter();
  const { setActiveExam, setActiveLanguage, setPracticeMode, setExamMode } =
    usePlatform();

  const examKey = normalizeExamParam(params?.exam ?? "");
  const [isMounted, setIsMounted] = useState(false);

  const currentExam =
    EXAM_CATALOG.find((e) => e.key === examKey) ?? EXAM_CATALOG[0];

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isMounted) return;
    if (!examKey) {
      router.replace("/");
      return;
    }
    const examType = examTypeFromKey(examKey);
    setActiveExam(examType);
    setActiveLanguage(examKey === "tcf" || examKey === "tef" ? "fr" : "en");
    try {
      localStorage.setItem("lang_active_exam", examType);
      localStorage.setItem("activeExam", examKey);
    } catch {}
  }, [isMounted, examKey, router, setActiveExam, setActiveLanguage]);

  if (!isMounted || !examKey) return null;

  const dataExamAttr = DATA_EXAM_MAP[examKey];

  const selectMode = (mode: "simulator" | "practice" | "mock") => {
    if (mode === "mock") {
      setPracticeMode("simulator");
      setExamMode("simulation");
      try {
        localStorage.setItem("lang_practice_mode", "simulator");
        localStorage.setItem("lang_exam_mode", "simulation");
      } catch {}
      if (examKey === "celpip") {
        router.push("/practice/celpip/mocks");
      } else {
        router.push("/mock-exam");
      }
      return;
    }

    setPracticeMode(mode);
    setExamMode(mode === "simulator" ? "simulation" : "practice");
    try {
      localStorage.setItem("lang_practice_mode", mode);
      localStorage.setItem(
        "lang_exam_mode",
        mode === "simulator" ? "simulation" : "practice"
      );
    } catch {}

    const targetHub = EXAM_ROOT_HUBS[examKey] ?? "/dashboard";
    router.push(`${targetHub}?mode=${mode}`);
  };

  return (
    <div
      data-exam={dataExamAttr}
      className="min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center px-4 sm:px-6 py-10 bg-background text-foreground"
    >
      <div className="w-full max-w-6xl mx-auto space-y-8">
        {/* 1. Top Breadcrumb & Active Exam Pill */}
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-text-muted hover:text-primary transition group"
          >
            <span className="transition-transform group-hover:translate-x-1">
              →
            </span>
            <span>بازگشت به انتخاب آزمون‌ها</span>
          </Link>

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-surface border border-primary/25 text-xs font-extrabold text-primary font-en shadow-2xs">
            <span className="w-2 h-2 rounded-full bg-primary" />
            <span>{currentExam.fullTitle}</span>
          </div>
        </div>

        {/* 2. Page Title Header */}
        <header className="text-center space-y-2.5">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-text-main tracking-tight">
            انتخاب حالت تمرین برای{" "}
            <span className="text-primary font-en">{currentExam.label}</span>
          </h1>
          <p className="text-xs sm:text-sm text-text-muted max-w-xl mx-auto leading-relaxed">
            نحوه اجرای سوالات و تسک‌ها را مشخص کنید. در هر زمان می‌توانید این حالت را از نوار بالای صفحه تغییر دهید.
          </p>
        </header>

        {/* 3. Symmetrical 3-Card Mode Selection Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {MODE_OPTIONS.map((option) => (
            <div
              key={option.id}
              onClick={() => selectMode(option.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  selectMode(option.id);
                }
              }}
              className={`ui-card group relative ${option.accentCard} hover:shadow-lg transition-all cursor-pointer flex flex-col justify-between gap-6 p-6`}
            >
              <div className="space-y-4">
                {/* Icon & Badge */}
                <div className="flex items-center justify-between gap-3">
                  <span className={`w-12 h-12 rounded-2xl border flex items-center justify-center text-2xl shrink-0 group-hover:scale-105 transition-transform ${option.accentBadge}`}>
                    {option.icon}
                  </span>
                  <span className={`px-3 py-1 rounded-full text-xs font-bold border ${option.accentBadge}`}>
                    {option.badge}
                  </span>
                </div>

                {/* Titles & Description */}
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-text-main">
                    {option.titleFa}
                  </h2>
                  <p className={`text-xs font-bold font-en mt-0.5 ${option.accentTitle}`}>
                    {option.titleEn}
                  </p>
                  <p className="text-xs sm:text-sm text-text-muted mt-2.5 leading-relaxed">
                    {option.description}
                  </p>
                </div>

                {/* Feature Checklist */}
                <ul className="space-y-2.5 text-xs sm:text-sm text-text-main border-t border-card-border pt-4">
                  {option.features.map((feat, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className={`font-black shrink-0 mt-0.5 ${option.accentCheck}`}>
                        ✓
                      </span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Action CTA Button */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  selectMode(option.id);
                }}
                className={`w-full h-12 px-4 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center justify-between cursor-pointer group/btn ${option.accentBtn}`}
              >
                <span>{option.ctaText}</span>
                <span className="text-base transition-transform group-hover/btn:-translate-x-1">
                  ←
                </span>
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ModeSelectPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-text-muted">
          در حال بارگذاری...
        </div>
      }
    >
      <ModeSelectInner />
    </Suspense>
  );
}