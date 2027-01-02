"use client";
​
import React from "react";
import { usePathname, useRouter } from "next/navigation";
import { usePlatform, type ExamMode } from "@/components/PlatformContext";
import { BookOpen, Trophy, Target, Info } from "lucide-react";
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
  const isActivePracticePage =
    /^\/practice\/[^/]+\/(speaking|writing|reading|listening)(\/|$)/.test(lowerPath);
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
      router.push("/mock/pte-core");
    } else {
      router.push("/practice/celpip/mocks");
    }
  };

  const examActiveAccent =
    resolvedExamKey === "pte-core"
      ? "bg-indigo-600 text-white shadow-xs"
      : resolvedExamKey === "tcf-canada"
      ? "bg-blue-600 text-white shadow-xs"
      : "bg-rose-600 text-white shadow-xs";
​
  return (
    <div
      dir="rtl"
      data-exam={resolvedExamKey}
      className={`w-full min-h-[36px] flex flex-wrap items-center justify-between gap-2 min-w-0 select-none transition-all ${className}`}
    >
      {/* 1. Right Side (RTL): Compact Segmented Mode Switcher (Practice / Simulator / Full Mock for CELPIP) */}
      <div
        className="bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl p-0.5 rounded-xl border border-slate-200/80 dark:border-slate-700/70 inline-flex items-center gap-0.5 shrink-0 max-w-full overflow-x-auto no-scrollbar shadow-2xs"
        role="radiogroup"
        aria-label="انتخاب حالت آزمون"
      >
        <button
          type="button"
          onClick={() => handleSelect("practice")}
          className={`px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            !isMocksPage && !isSimulation
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-xs"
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
          className={`px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            !isMocksPage && isSimulation
              ? examActiveAccent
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
            className={`px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              isMocksPage
                ? resolvedExamKey === "pte-core"
                  ? "bg-indigo-900 text-white shadow-2xs"
                  : "bg-slate-900 text-white shadow-2xs"
                : resolvedExamKey === "pte-core"
                ? "text-indigo-800 dark:text-indigo-300 hover:bg-indigo-900/10"
                : "text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10"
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
      {/* 2. Concise 1-line mode indicator (hidden inside active practice question views to save vertical chrome) */}
      {!isMocksPage && !isActivePracticePage && (
        <div data-testid="mode-short-desc" className="hidden md:flex flex-1 min-w-[200px] items-center justify-start">
          {isSimulation ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-600 shrink-0" />
              شبیه‌ساز تسک: تایمر رسمی و قفل راهنما تا ثبت پاسخ
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              تمرین آزاد: تایمر قابل توقف و دسترسی کامل به راهنما
            </span>
          )}
        </div>
      )}

      {/* 3. Left Side (RTL): Compact Subtle Guide Trigger */}
      {showGuideButton && (
        <div className="shrink-0">
          <ExamGuideModal
            examKey={resolvedExamKey}
            trigger={(open) => (
              <button
                type="button"
                onClick={open}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/70 border border-transparent hover:border-slate-200/80 dark:hover:border-slate-700/70 transition-colors cursor-pointer"
                title="راهنما و ساختار آزمون"
              >
                <Info className="w-3.5 h-3.5 text-slate-400 dark:text-slate-400 shrink-0" />
                <span>راهنما</span>
              </button>
            )}
          />
        </div>
      )}
    </div>
  );
}