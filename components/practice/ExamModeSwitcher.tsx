"use client";

import React from "react";
import { usePathname, useRouter } from "next/navigation";
import { usePlatform, type ExamMode } from "@/components/PlatformContext";
import { BookOpen, Trophy, Sparkles, ShieldCheck, Target } from "lucide-react";
import ExamGuideModal from "@/components/common/ExamGuideModal";

export interface ExamModeSwitcherProps {
  className?: string;
  examKey?: "celpip" | "pte-core" | "tcf-canada" | "tef-canada";
  isFrench?: boolean;
  onChange?: (mode: ExamMode) => void;
  showGuideButton?: boolean;
}

export default function ExamModeSwitcher({
  className = "",
  examKey,
  onChange,
  showGuideButton = true,
}: ExamModeSwitcherProps) {
  const {
    examMode,
    setExamMode,
    practiceMode,
    setPracticeMode,
    activeExam,
  } = usePlatform();

  const resolvedExamKey: "celpip" | "pte-core" | "tcf-canada" | "tef-canada" =
    examKey ||
    (activeExam === "PTE Core"
      ? "pte-core"
      : activeExam === "TCF"
      ? "tcf-canada"
      : activeExam === "TEF"
      ? "tef-canada"
      : "celpip");

  const pathname = usePathname() || "";
  const router = useRouter();
  const isWritingPage = pathname.includes("/writing");
  const isReadingPage = pathname.includes("/reading");
  const isMocksPage = pathname.startsWith("/practice/celpip/mocks");

  const isSimulation =
    examMode === "simulation" || practiceMode === "simulator";

  const handleSelect = (mode: ExamMode) => {
    const nextPracticeMode = mode === "simulation" ? "simulator" : "practice";
    setExamMode(mode);
    setPracticeMode(nextPracticeMode);
    try {
      localStorage.setItem("lang_exam_mode", mode);
      localStorage.setItem("lang_practice_mode", nextPracticeMode);
    } catch {}
    if (isMocksPage) {
      router.push(`/practice/celpip?mode=${nextPracticeMode}`);
    } else if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.has("mode")) {
        params.set("mode", nextPracticeMode);
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
      }
    }
    onChange?.(mode);
  };

  const handleSelectMock = () => {
    setExamMode("simulation");
    setPracticeMode("simulator");
    router.push("/practice/celpip/mocks");
  };

  return (
    <div
      dir="rtl"
      data-exam={resolvedExamKey}
      className={`w-full min-h-[44px] py-1.5 flex flex-wrap items-center justify-between gap-2.5 min-w-0 select-none transition-colors ${className}`}
    >
      {/* 1. Right Side (RTL): Segmented Mode Switcher (Practice / Simulator / Full Mock for CELPIP) */}
      <div
        className="bg-surface p-1 rounded-xl border border-card-border inline-flex items-center gap-0.5 shrink-0 max-w-full overflow-x-auto no-scrollbar"
        role="radiogroup"
        aria-label="انتخاب حالت آزمون"
      >
        <button
          type="button"
          onClick={() => handleSelect("practice")}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            !isMocksPage && !isSimulation
              ? "bg-emerald-600 text-white shadow-2xs"
              : "text-text-muted hover:text-text-main"
          }`}
          aria-checked={!isMocksPage && !isSimulation}
          role="radio"
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span>تمرین آزاد</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelect("simulation")}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            !isMocksPage && isSimulation
              ? "bg-rose-600 text-white shadow-2xs"
              : "text-text-muted hover:text-text-main"
          }`}
          aria-checked={!isMocksPage && isSimulation}
          role="radio"
        >
          <Trophy className="w-3.5 h-3.5 shrink-0" />
          <span>شبیه‌ساز تک‌تسک</span>
        </button>

        {resolvedExamKey === "celpip" && (
          <button
            type="button"
            onClick={handleSelectMock}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              isMocksPage
                ? "bg-rose-900 text-white shadow-2xs"
                : "text-rose-800 dark:text-rose-300 hover:bg-rose-900/10"
            }`}
            aria-checked={isMocksPage}
            role="radio"
          >
            <Target className="w-3.5 h-3.5 shrink-0" />
            <span>آزمون کامل ماک (۲۸)</span>
          </button>
        )}
      </div>

      {/* 2. Center: Dynamic Persian Status Text */}
      <div className="flex-1 basis-[240px] flex items-center justify-center min-w-0 px-1 text-center">
        {isMocksPage ? (
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-rose-900 dark:text-rose-200">
            <Target className="w-4 h-4 text-rose-800 dark:text-rose-300 shrink-0 hidden sm:inline" />
            <span className="leading-snug">
              آزمون کامل ماک: اجرای متوالی ۴ مهارت (~۱۶۰ دقیقه)، سوال دستگرمی و ذخیره خودکار محل توقف
            </span>
          </div>
        ) : isSimulation ? (
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-text-main">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0 hidden sm:inline" />
            <span className="leading-snug">
              {isWritingPage
                ? "شبیه‌ساز تک‌تسک: تایمر رسمی همین تسک، قفل بودن راهنما و شابلون تا ثبت نهایی"
                : isReadingPage
                ? "شبیه‌ساز تک‌تسک: تایمر رسمی همین تسک و قفل بودن پاسخ نمونه تا ثبت نهایی"
                : "شبیه‌ساز تک‌تسک: تایمر رسمی همین تسک، تک‌پخش صوت و قفل بودن راهنما تا ثبت نهایی"}
            </span>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 text-xs font-medium text-text-muted">
            <Sparkles className="w-4 h-4 text-primary shrink-0 hidden sm:inline" />
            <span className="leading-snug">
              {isWritingPage
                ? "تمرین آزاد (بدون تایمر اجباری): دسترسی به ترجمه، شابلون راهنما و پاسخ نمونه"
                : isReadingPage
                ? "تمرین آزاد (بدون تایمر اجباری): دسترسی به ترجمه متنی، هایلایت و پاسخ تشریحی"
                : "تمرین آزاد (بدون تایمر اجباری): پخش مجدد صوت، ترجمه متنی و مشاهده پاسخ نمونه"}
            </span>
          </div>
        )}
      </div>

      {/* 3. Left Side (RTL): Exam Guide Modal Trigger */}
      {showGuideButton && (
        <div className="shrink-0 self-end md:self-center">
          <ExamGuideModal examKey={resolvedExamKey} />
        </div>
      )}
    </div>
  );
}