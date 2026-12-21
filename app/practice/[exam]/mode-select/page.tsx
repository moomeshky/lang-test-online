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
  scopePills: { icon: string; label: string; ltr?: boolean }[];
  description: string;
  features: string[];
  ctaText: string;
  accentCard: string;
  accentBadge: string;
  accentPill: string;
  accentTitle: string;
  accentCheck: string;
  accentBtn: string;
}

const EXAM_MOCK_DURATION: Record<ExamKey, { fa: string; en: string; hasWarmup: boolean }> = {
  celpip: { fa: "~۱۶۰ دقیقه کامل", en: "~160m Full Sitting", hasWarmup: true },
  pte: { fa: "~۱۲۰ دقیقه کامل", en: "~120m Full Sitting", hasWarmup: false },
  tcf: { fa: "~۱۵۵ دقیقه کامل", en: "~155m Full Sitting", hasWarmup: false },
  tef: { fa: "~۱۷۰ دقیقه کامل", en: "~170m Full Sitting", hasWarmup: false },
};

function getModeOptions(examKey: ExamKey): ModeOption[] {
  const mockInfo = EXAM_MOCK_DURATION[examKey] ?? EXAM_MOCK_DURATION.celpip;
  return [
    {
      id: "simulator",
      icon: "⏱️",
      badge: "شبیه‌ساز تک‌مهارته",
      titleFa: "تمرین در حالت آزمون",
      titleEn: "Exam Simulator Mode · Single-Skill / Task",
      scopePills: [
        { icon: "🎯", label: "تک‌مهارته / تسک" },
        { icon: "⏱️", label: "تایمر رسمی هر تسک" },
        { icon: "🔒", label: "راهنما قفل تا ثبت" },
      ],
      description:
        "شبیه‌سازی زمان‌دار روی یک مهارت یا یک تسک مشخص با قوانین رسمی آزمون؛ بدون نیاز به نشستن برای کل آزمون.",
      features: [
        "انتخاب آزاد هر مهارت یا تسک با تایمر معکوس استاندارد همان تسک",
        "قفل بودن راهنما، ترجمه لغات و پاسخ نمونه تا ثبت نهایی پاسخ",
        "تک‌پخش صوت رسمی و محاسبه دقیق نمره منطبق با CLB / NCLC",
      ],
      ctaText: "شروع تمرین تسک زمان‌دار",
      accentCard: "border-rose-200/80 dark:border-rose-900/60 hover:border-rose-500",
      accentBadge: "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
      accentPill: "bg-rose-50/70 dark:bg-rose-950/35 text-rose-800 dark:text-rose-200 border-rose-200/80 dark:border-rose-800/70",
      accentTitle: "text-rose-600 dark:text-rose-400",
      accentCheck: "text-rose-600 dark:text-rose-400",
      accentBtn: "bg-rose-600 hover:bg-rose-700 text-white shadow-sm",
    },
    {
      id: "practice",
      icon: "💡",
      badge: "یادگیری بدون تایمر",
      titleFa: "تمرین آزاد",
      titleEn: "Practice & Learning Mode · Untimed Study",
      scopePills: [
        { icon: "📚", label: "مطالعه و یادگیری" },
        { icon: "⏸", label: "زمان آزاد / قابل مکث" },
        { icon: "✨", label: "راهنما و ترجمه باز" },
      ],
      description:
        "محیط آموزشی آزاد بدون استرس زمان؛ همراه با ترجمه متنی، مترادف‌ها، نکات کلیدی، پخش مجدد صوت و پاسخ نمونه.",
      features: [
        "زمان آزاد با قابلیت مکث، رد کردن تایمر آماده‌سازی و تکرار نامحدود",
        "دسترسی آنی به ترجمه لغات در متن، تلفظ صوتی، شابلون و پاسخ نمونه",
        "ایده‌آل برای یادگیری تکنیک‌های هر تسک و رفع نقاط ضعف پیش از آزمون",
      ],
      ctaText: "شروع مطالعه و تمرین آزاد",
      accentCard: "border-emerald-200/80 dark:border-emerald-900/60 hover:border-emerald-500",
      accentBadge: "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
      accentPill: "bg-emerald-50/70 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-200 border-emerald-200/80 dark:border-emerald-800/70",
      accentTitle: "text-emerald-600 dark:text-emerald-400",
      accentCheck: "text-emerald-600 dark:text-emerald-400",
      accentBtn: "bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm",
    },
    {
      id: "mock",
      icon: "🏁",
      badge: "آزمون کامل ۴ مهارته",
      titleFa: "آزمون ماک",
      titleEn: `Full Mock Exam · ${mockInfo.en}`,
      scopePills: [
        { icon: "📋", label: "۴ مهارت متوالی" },
        { icon: "🕒", label: mockInfo.fa },
        { icon: "💾", label: "ذخیره خودکار توقف" },
      ],
      description:
        "شبیه‌سازی پیوسته و کامل کل آزمون از ابتدا تا انتها در یک نشست؛ شامل اجرای پشت‌سرهم بخش‌ها و امکان ادامه از محل توقف.",
      features: [
        "اجرای متوالی همه مهارت‌ها در یک جلسه کامل (Listening → Reading → Writing → Speaking)",
        mockInfo.hasWarmup
          ? "شامل دستورالعمل‌های رسمی و سوال دستگرمی (Practice Task) پیش از هر مهارت"
          : "شامل دستورالعمل‌های رسمی، زمان‌بندی کل نشست و کارنامه جامع پایانی",
        "ذخیره خودکار محل خروج برای ادامه در مراجعت بعدی (بدون ثبت نمره ناتمام)",
      ],
      ctaText: "شروع نشست کامل آزمون ماک",
      accentCard: "border-rose-300/90 dark:border-rose-800/80 hover:border-rose-800",
      accentBadge: "bg-rose-950/10 dark:bg-rose-950/70 text-rose-900 dark:text-rose-200 border-rose-300 dark:border-rose-800",
      accentPill: "bg-rose-950/10 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200 border-rose-300/80 dark:border-rose-800/80",
      accentTitle: "text-rose-900 dark:text-rose-300",
      accentCheck: "text-rose-800 dark:text-rose-300",
      accentBtn: "bg-rose-900 hover:bg-rose-800 text-white shadow-sm",
    },
  ];
}

function ModeSelectInner() {
  const params = useParams<{ exam: string }>();
  const router = useRouter();
  const { setActiveExam, setActiveLanguage, setPracticeMode, setExamMode } =
    usePlatform();

  const examKey = normalizeExamParam(params?.exam ?? "");
  const [isMounted, setIsMounted] = useState(false);
  const [expandedMode, setExpandedMode] = useState<string | null>(null);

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
  const modeOptions = getModeOptions(examKey);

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
      } else if (examKey === "pte") {
        router.push("/practice/pte-core/mocks");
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
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {modeOptions.map((option) => (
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
              className={`ui-card group relative min-w-0 ${option.accentCard} hover:shadow-lg transition-all cursor-pointer flex flex-col justify-between gap-5 p-5 sm:p-6`}
            >
              <div className="space-y-4 min-w-0">
                {/* Icon & Badge */}
                <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                  <span className={`w-11 h-11 rounded-2xl border flex items-center justify-center text-xl shrink-0 group-hover:scale-105 transition-transform ${option.accentBadge}`}>
                    {option.icon}
                  </span>
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap shrink-0 ${option.accentBadge}`}>
                    {option.badge}
                  </span>
                </div>

                {/* Titles & Description */}
                <div className="min-w-0">
                  <h2 className="text-lg sm:text-xl font-extrabold text-text-main leading-snug">
                    {option.titleFa}
                  </h2>
                  <p dir="ltr" className={`text-[11px] font-bold font-en mt-0.5 text-end truncate ${option.accentTitle}`}>
                    {option.titleEn}
                  </p>

                  {/* Distinct Scope & Duration Metadata Pills */}
                  <div className="flex flex-wrap items-center gap-1.5 mt-3">
                    {option.scopePills.map((pill, pIdx) => (
                      <span
                        key={pIdx}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 ${option.accentPill}`}
                      >
                        <span aria-hidden="true">{pill.icon}</span>
                        <span>{pill.label}</span>
                      </span>
                    ))}
                  </div>

                  <p className="text-xs sm:text-sm text-text-muted mt-3 leading-relaxed">
                    {option.description}
                  </p>
                </div>

                {/* Progressive Disclosure Toggle for Detailed Rules */}
                <div className="pt-2 border-t border-card-border/70">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedMode((prev) =>
                        prev === option.id ? null : option.id
                      );
                    }}
                    aria-expanded={expandedMode === option.id}
                    className="w-full flex items-center justify-between gap-2 text-[11px] font-bold text-text-muted hover:text-text-main transition cursor-pointer py-1"
                  >
                    <span>
                      {expandedMode === option.id
                        ? "بستن جزئیات و قوانین"
                        : "مشاهده جزئیات و قوانین این حالت"}
                    </span>
                    <span className="text-xs shrink-0">
                      {expandedMode === option.id ? "▲" : "▼"}
                    </span>
                  </button>

                  {expandedMode === option.id && (
                    <ul className="space-y-2 text-xs text-text-main pt-2.5">
                      {option.features.map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2 min-w-0">
                          <span className={`font-black shrink-0 mt-0.5 ${option.accentCheck}`}>
                            ✓
                          </span>
                          <span className="leading-relaxed min-w-0">{feat}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Action CTA Button */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  selectMode(option.id);
                }}
                className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center justify-between gap-2 cursor-pointer group/btn ${option.accentBtn}`}
              >
                <span className="truncate">{option.ctaText}</span>
                <span className="text-base shrink-0 transition-transform group-hover/btn:-translate-x-1">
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
