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
      className={`w-full min-h-[48px] px-3 py-2 rounded-2xl border flex flex-wrap items-center justify-between gap-2.5 min-w-0 select-none transition-all ${!isMocksPage && !isSimulation ? "bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/50" : !isMocksPage && isSimulation ? "bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-800/50" : "bg-card border-card-border"} ${className}`}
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
                ? resolvedExamKey === "pte-core"
                  ? "bg-indigo-900 text-white shadow-2xs"
                  : "bg-rose-900 text-white shadow-2xs"
                : resolvedExamKey === "pte-core"
                ? "text-indigo-800 dark:text-indigo-300 hover:bg-indigo-900/10"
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
      
​
      {/* 2. Concise 1-line mode indicator */}
      {!isMocksPage && (
        <div data-testid="mode-short-desc" className="flex-1 min-w-[200px] flex items-center justify-center sm:justify-start">
          {isSimulation ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-300">
              <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0" />
              شبیه‌ساز تسک: تایمر رسمی و قفل راهنما تا ثبت پاسخ
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
              تمرین آزاد: تایمر قابل توقف و دسترسی کامل به راهنما
            </span>
          )}
        </div>
      )}

      {/* 3. Left Side (RTL): Exam Guide Modal Trigger */}
      {showGuideButton && (
        <div className="shrink-0 self-end md:self-center">
          <ExamGuideModal examKey={resolvedExamKey} />
        </div>
      )}
    </div>
  );
}