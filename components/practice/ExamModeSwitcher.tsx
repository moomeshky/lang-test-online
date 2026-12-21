"use client";
​
import React from "react";
import { usePathname, useRouter } from "next/navigation";
import { usePlatform, type ExamMode } from "@/components/PlatformContext";
import { BookOpen, Trophy, Sparkles, ShieldCheck, Target } from "lucide-react";
import ExamGuideModal from "@/components/common/ExamGuideModal";
​
export interface ExamModeSwitcherProps {
  className?: string;
  examKey?: "celpip" | "pte-core" | "tcf-canada" | "tef-canada";
  isFrench?: boolean;
  onChange?: (mode: ExamMode) => void;
  showGuideButton?: boolean;
}
​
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
​
  const pathname = usePathname() || "";
  const router = useRouter();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const lowerPath = pathname.toLowerCase();
  const pathExamKey: "celpip" | "pte-core" | "tcf-canada" | "tef-canada" | null =
    lowerPath.includes("/celpip")
      ? "celpip"
      : lowerPath.includes("/pte-core") || lowerPath.includes("/pte")
      ? "pte-core"
      : lowerPath.includes("/tcf-canada") || lowerPath.includes("/tcf")
      ? "tcf-canada"
      : lowerPath.includes("/tef-canada") || lowerPath.includes("/tef")
      ? "tef-canada"
      : null;

  // Prefer explicit prop or SSR-safe usePathname() so server and initial client render match.
  const resolvedExamKey: "celpip" | "pte-core" | "tcf-canada" | "tef-canada" =
    examKey ||
    pathExamKey ||
    (mounted
      ? activeExam === "PTE Core"
        ? "pte-core"
        : activeExam === "TCF"
        ? "tcf-canada"
        : activeExam === "TEF"
        ? "tef-canada"
        : "celpip"
      : "pte-core");
  const isWritingPage = pathname.includes("/writing");
  const isReadingPage = pathname.includes("/reading");
  const isMocksPage =
    pathname.startsWith("/practice/celpip/mocks") ||
    pathname.startsWith("/practice/pte-core/mocks");
​
  const isSimulation =
    examMode === "simulation" || practiceMode === "simulator";
​
  const handleSelect = (mode: ExamMode) => {
    const nextPracticeMode = mode === "simulation" ? "simulator" : "practice";
    setExamMode(mode);
    setPracticeMode(nextPracticeMode);
    try {
      localStorage.setItem("lang_exam_mode", mode);
      localStorage.setItem("lang_practice_mode", nextPracticeMode);
    } catch {}
    if (isMocksPage) {
      const hub = resolvedExamKey === "pte-core" ? "/practice/pte-core" : "/practice/celpip";
      router.push(`${hub}?mode=${nextPracticeMode}`);
    } else if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.has("mode")) {
        params.set("mode", nextPracticeMode);
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
      }
    }
    onChange?.(mode);
  };
​
  const handleSelectMock = () => {
    setExamMode("simulation");
    setPracticeMode("simulator");
    if (resolvedExamKey === "pte-core") {
      router.push("/practice/pte-core/mocks");
    } else {
      router.push("/practice/celpip/mocks");
    }
  };
​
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
​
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
          <span>شبیه‌ساز تسک</span>
        </button>
​
        {(resolvedExamKey === "celpip" || resolvedExamKey === "pte-core") && (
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
            <span>
              {resolvedExamKey === "celpip" ? "آزمون کامل ماک (۲۸)" : "آزمون کامل ماک"}
            </span>
          </button>
        )}
      </div>
​
      {/* 2. Center: Dynamic Persian Status Text (Full Mode Explanation) */}
      <div className="flex-1 basis-[260px] flex items-center justify-center min-w-0 px-1 text-center">
        {isMocksPage ? (
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-rose-900 dark:text-rose-200">
            <Target className="w-4 h-4 text-rose-800 dark:text-rose-300 shrink-0 hidden sm:inline" />
            <span className="leading-relaxed">
              {resolvedExamKey === "pte-core"
                ? "آزمون کامل ماک PTE Core: اجرای متوالی ۳ بخش (~۱۲۰ دقیقه) با مقیاس ۱۰ تا ۹۰ و معادل CLB"
                : "آزمون کامل ماک: اجرای متوالی ۴ مهارت (~۱۶۰ دقیقه)، سوال دستگرمی و ذخیره خودکار محل توقف"}
            </span>
          </div>
        ) : isSimulation ? (
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-text-main">
            <ShieldCheck className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 hidden sm:inline" />
            <span className="leading-relaxed">
              {isWritingPage ? (
                "شبیه‌ساز تسک: تمرین زمان‌دار روی همین تسک با تایمر رسمی، قفل بودن راهنما، شابلون و پاسخ نمونه تا ثبت نهایی"
              ) : isReadingPage ? (
                "شبیه‌ساز تسک: تمرین زمان‌دار روی همین تسک با تایمر رسمی و قفل بودن ترجمه و پاسخ نمونه تا ثبت نهایی"
              ) : resolvedExamKey === "celpip" ? (
                <>
                  شبیه‌ساز تسک: تمرین زمان‌دار روی هر تسک به‌صورت مجزا با تایمر رسمی، پخش تک‌مرتبه‌ای صوت در{" "}
                  <span dir="ltr" className="font-en">Listening</span> و قفل بودن راهنما تا ثبت پاسخ (برای نشست کامل ۱۶۰ دقیقه‌ای از «آزمون کامل ماک» استفاده کنید).
                </>
              ) : (
                "شبیه‌ساز تسک: تمرین زمان‌دار روی هر تسک به‌صورت مجزا با تایمر رسمی، پخش تک‌بار فایل صوتی و قفل بودن متن و نمونه پاسخ تا ثبت نهایی."
              )}
            </span>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 text-xs font-medium text-text-muted">
            <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 hidden sm:inline" />
            <span className="leading-relaxed">
              {isWritingPage ? (
                <>
                  تمرین آزاد: امکان توقف یا رد کردن تایمر، دسترسی به ترجمه فارسی، شابلون‌های{" "}
                  <span dir="ltr" className="font-en font-bold">CLB 9+</span> و پاسخ نمونه در حین تمرین
                </>
              ) : isReadingPage ? (
                "تمرین آزاد: امکان توقف یا رد کردن تایمر، دسترسی به ترجمه متنی، هایلایت و پاسخ تشریحی در حین تمرین"
              ) : (
                <>
                  تمرین آزاد: امکان توقف یا رد کردن تایمر، پخش چندباره صوت، مشاهده متن مخفی، شابلون‌ها و نمونه پاسخ استاندارد{" "}
                  <span dir="ltr" className="font-en font-bold">CLB 9+</span> و ترجمه فارسی در هر لحظه
                </>
              )}
            </span>
          </div>
        )}
      </div>
​
      {/* 3. Left Side (RTL): Exam Guide Modal Trigger */}
      {showGuideButton && (
        <div className="shrink-0 self-end md:self-center">
          <ExamGuideModal examKey={resolvedExamKey} />
        </div>
      )}
    </div>
  );
}