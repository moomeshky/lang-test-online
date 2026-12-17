"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { usePlatform } from "@/components/PlatformContext";
import type {
  CelpipEvaluationResult,
  ParagraphCheckResult,
} from "@/app/api/evaluate-celpip/route";
import { useAIQuota } from "@/hooks/useAIQuota";
import { AIQuotaBadge } from "@/components/practice/AIQuotaBadge";
import { QuotaExceededModal } from "@/components/practice/QuotaExceededModal";

const SAMPLE_PROMPT = {
  context:
    "You recently moved into a new apartment building, and for the past two weeks, the heating system in your unit has been malfunctioning—dropping to uncomfortable temperatures overnight despite multiple phone calls to the front desk.",
  instruction:
    "Write an email to the building property manager in about 150–200 words. Your email must do the following things:",
  bullets: [
    "Describe the heating problem in detail and explain how it is affecting your daily life.",
    "Mention your previous attempts to resolve the issue with the front desk staff.",
    "Propose a specific, reasonable resolution and state a clear timeline for action.",
  ],
};

const CLB9_TEMPLATES = [
  {
    category: "شروع رسمی ایمیل (Formal Opening)",
    faTip: "به‌جای جملات ساده، هدف ایمیل و فوریت موضوع را در همان جمله اول مشخص کنید.",
    englishTemplate:
      "Dear Property Management Team,\n\nI am writing to formally bring to your urgent attention a persistent malfunction with the heating system in my apartment (Unit 408).",
  },
  {
    category: "توصیف مشکل و تاثیر بر زندگی (Bullet 1)",
    faTip: "از ساختارهای علت و معلولی پیشرفته (Consequently, To make matters worse) استفاده کنید.",
    englishTemplate:
      "Over the past fortnight, the indoor temperature has plummeted below 14°C overnight, rendering the living space nearly uninhabitable and severely disrupting my sleep and remote work schedule.",
  },
  {
    category: "اشاره به پیگیری‌های قبلی (Bullet 2)",
    faTip: "استفاده از Despite یا Notwithstanding نمره گرامر و Readability شما را به CLB 9+ می‌رساند.",
    englishTemplate:
      "Despite having contacted the front desk on three separate occasions since October 14th, I have only received vague assurances without any technician visiting my unit.",
  },
  {
    category: "پیشنهاد راه‌حل و ضرب‌الاجل (Bullet 3)",
    faTip: "درخواست خود را محترمانه اما قاطع به همراه تاریخ مشخص مطرح کنید.",
    englishTemplate:
      "I kindly request that a certified HVAC technician inspect and repair the unit by this Friday, November 1st; otherwise, I ask that portable heaters be provided immediately along with a partial rent adjustment.",
  },
  {
    category: "جمع‌بندی و امضای رسمی (Sign-off)",
    faTip: "پایان‌بندی حرفه‌ای متناسب با لحن نیمه‌رسمی/رسمی.",
    englishTemplate:
      "Thank you for your prompt attention to this matter. I look forward to your confirmation by tomorrow afternoon.\n\nSincerely,\nAlex Morgan",
  },
];

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getScoreBadgeColor(score: number): string {
  if (score >= 9) {
    return "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-700";
  }
  if (score >= 7) {
    return "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-700";
  }
  return "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-700";
}

function getCorrectionTypeBadge(type: "grammar" | "vocabulary" | "tone"): string {
  switch (type) {
    case "grammar":
      return "bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800";
    case "vocabulary":
      return "bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-800";
    case "tone":
      return "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

export default function CelpipWritingTask1Page() {
  const { savedShablons, addStudiedMinutes, setExamMode, setPracticeMode } = usePlatform();

  type WritingStudyMode = "practice" | "exam" | "mock";
  const [mode, setMode] = useState<WritingStudyMode>("practice");
  const isExamOrMock = mode === "exam" || mode === "mock";
  const [isTutorSidebarOpen, setIsTutorSidebarOpen] = useState(true);
  const [userResponse, setUserResponse] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(27 * 60);
  const [isTimerRunning, setIsTimerRunning] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<CelpipEvaluationResult | null>(
    null
  );
  const [isRewriteOpen, setIsRewriteOpen] = useState(false);
  const [showQuotaModal, setShowQuotaModal] = useState(false);
  const { quota, isLoading: quotaLoading, isExceeded, refreshQuota } = useAIQuota();
  const [clipboardNotice, setClipboardNotice] = useState(false);
  const [savedMistakeMap, setSavedMistakeMap] = useState<
    Record<number, boolean>
  >({});

  const handleAddSingleMistakeToSupabase = async (
    idx: number,
    item: {
      original: string;
      corrected: string;
      explanation: string;
      type: string;
    }
  ) => {
    try {
      await fetch("/api/mistakes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wrong_text: item.original,
          correct_text: item.corrected,
          category: item.type,
          explanation: item.explanation,
        }),
      });
    } catch {
      // Ignore network fallback error
    } finally {
      setSavedMistakeMap((prev) => ({ ...prev, [idx]: true }));
    }
  };

  // Instant paragraph-by-paragraph check state in Tutor Mode
  const [selectedParagraphIdx, setSelectedParagraphIdx] = useState<number>(0);
  const [isCheckingParagraph, setIsCheckingParagraph] = useState(false);
  const [paragraphResult, setParagraphResult] =
    useState<ParagraphCheckResult | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const raw = (params.get("mode") || "").trim().toLowerCase();
      if (raw === "mock") {
        setMode("mock");
      } else if (raw === "exam" || raw === "simulator" || raw === "simulation") {
        setMode("exam");
      } else {
        setMode("practice");
      }
    }
  }, []);

  useEffect(() => {
    if (isExamOrMock) {
      setPracticeMode("simulator");
      setExamMode("simulation");
      setIsTimerRunning(true);
      setParagraphResult(null);
    } else {
      setPracticeMode("practice");
      setExamMode("practice");
    }
  }, [isExamOrMock, setExamMode, setPracticeMode]);

  useEffect(() => {
    if (!isExamOrMock || !isTimerRunning || evaluation) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [isExamOrMock, isTimerRunning, evaluation]);

  const wordCount = useMemo(() => countWords(userResponse), [userResponse]);

  const paragraphs = useMemo(() => {
    return userResponse
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
  }, [userResponse]);

  const wordCountStatus = useMemo(() => {
    if (wordCount >= 150 && wordCount <= 200) {
      return {
        label: "Optimal Range (150–200 words) / محدوده ایده‌آل",
        badgeClass:
          "bg-emerald-100 text-emerald-800 border-emerald-400 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-700",
        dotClass: "bg-emerald-500",
      };
    }
    if (
      (wordCount >= 135 && wordCount < 150) ||
      (wordCount > 200 && wordCount <= 220)
    ) {
      return {
        label: "Borderline (Aim for 150–200) / مرزی",
        badgeClass:
          "bg-amber-100 text-amber-800 border-amber-400 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-700",
        dotClass: "bg-amber-500",
      };
    }
    return {
      label:
        wordCount < 135
          ? "Under Target (150–200 words) / کمتر از حد مجاز"
          : "Over Target (150–200 words) / بیشتر از حد مجاز",
      badgeClass:
        "bg-rose-100 text-rose-800 border-rose-400 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-700",
      dotClass: "bg-rose-500",
    };
  }, [wordCount]);

  const fullTaskPromptText = useMemo(() => {
    return `${SAMPLE_PROMPT.context}\n\n${SAMPLE_PROMPT.instruction}\n${SAMPLE_PROMPT.bullets
      .map((b) => `- ${b}`)
      .join("\n")}`;
  }, []);

  const handleRestrictedClipboard = (
    e: React.ClipboardEvent<HTMLTextAreaElement>
  ) => {
    if (!isExamOrMock) return; // Allowed in Practice Mode
    e.preventDefault();
    setClipboardNotice(true);
    setTimeout(() => setClipboardNotice(false), 2500);
  };

  const handleInsertTemplate = (templateText: string) => {
    setUserResponse((prev) => {
      if (!prev.trim()) return templateText;
      return `${prev.trim()}\n\n${templateText}`;
    });
  };

  const handleCheckParagraph = async () => {
    const targetParagraph =
      paragraphs[selectedParagraphIdx] || userResponse.trim();
    if (isExceeded) {
      setShowQuotaModal(true);
      return;
    }
    if (!targetParagraph) {
      setError("لطفاً ابتدا حداقل یک پاراگراف بنویسید تا بررسی شود.");
      return;
    }

    setIsCheckingParagraph(true);
    setError(null);

    try {
      const response = await fetch("/api/evaluate-celpip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskPrompt: fullTaskPromptText,
          userResponse: targetParagraph,
          wordCount: countWords(targetParagraph),
          mode: "paragraph_check",
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        if (response.status === 429 || data?.error === "QUOTA_EXCEEDED" || data?.error === "quota_exceeded") {
          setShowQuotaModal(true);
        }
        throw new Error(data.message || data.error || "خطا در بررسی پاراگراف.");
      }

      setParagraphResult(data as ParagraphCheckResult);
      refreshQuota();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "خطایی در ارتباط با سرور رخ داد."
      );
    } finally {
      setIsCheckingParagraph(false);
    }
  };

  const handleSubmitFull = async () => {
    if (isExceeded) {
      setShowQuotaModal(true);
      return;
    }
    if (!userResponse.trim()) {
      setError(
        "Please write your email response before submitting. / لطفاً متن ایمیل خود را وارد کنید."
      );
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/evaluate-celpip", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          taskPrompt: fullTaskPromptText,
          userResponse,
          wordCount,
          mode: "full",
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        if (response.status === 429 || data?.error === "QUOTA_EXCEEDED" || data?.error === "quota_exceeded") {
          setShowQuotaModal(true);
        }
        throw new Error(data.message || data.error || "Failed to evaluate your response.");
      }

      setEvaluation(data as CelpipEvaluationResult);
      setIsRewriteOpen(false);
      addStudiedMinutes(15);
      refreshQuota();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred."
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 overflow-x-hidden">
      {/* Top Workspace Bar: Breadcrumb + 3-Mode Switcher + Exam Timer */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Link href="/" className="hover:text-sky-600 font-semibold">
              ← Dashboard (خانه)
            </Link>
            <span>/</span>
            <span>CELPIP Writing</span>
          </div>
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
            CELPIP Writing Task 1: Writing an Email
          </h1>
        </div>

        {/* 3-Mode Switcher: Practice | Exam | Mock */}
        <div
          role="radiogroup"
          aria-label="Workspace Mode Switcher"
          className="inline-flex flex-wrap p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 gap-1 shrink-0"
        >
          {(
            [
              { id: "practice", label: "🎓 تمرین آزاد", activeCls: "bg-emerald-600 text-white shadow-sm" },
              { id: "exam", label: "⏱️ حالت آزمون", activeCls: "bg-rose-600 text-white shadow-sm" },
              { id: "mock", label: "🏁 آزمون ماک", activeCls: "bg-rose-900 text-white shadow-sm" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={mode === item.id}
              onClick={() => setMode(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                mode === item.id
                  ? item.activeCls
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Right: AI Quota Badge & Strict Timer in Exam/Mock OR Practice Sidebar Toggle */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <AIQuotaBadge
            quota={quota}
            isLoading={quotaLoading}
            onClick={() => setShowQuotaModal(true)}
          />
          {isExamOrMock ? (
            <div
              role="timer"
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border font-mono text-sm sm:text-base font-bold ${
                secondsLeft <= 180
                  ? "bg-rose-50 dark:bg-rose-950 border-rose-400 text-rose-700 dark:text-rose-300 animate-pulse"
                  : "bg-slate-900 text-white border-slate-700"
              }`}
            >
              <span className="text-xs font-sans uppercase tracking-wider text-slate-300">
                {mode === "mock" ? "Mock Timer:" : "Exam Timer:"}
              </span>
              <span>{formatTime(secondsLeft)}</span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span
                dir="rtl"
                className="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold whitespace-nowrap"
              >
                بدون محدودیت زمان • راهنمای فارسی فعال
              </span>
              <button
                type="button"
                onClick={() => setIsTutorSidebarOpen((prev) => !prev)}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition cursor-pointer whitespace-nowrap"
              >
                {isTutorSidebarOpen
                  ? "بستن پنل شابلون‌ها"
                  : "نمایش شابلون‌های CLB 9+"}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Split-Screen Workspace (+ Collapsible RTL Practice Panel when in Practice Mode) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Panel: The Prompt */}
        <div
          className={`${
            !isExamOrMock && isTutorSidebarOpen
              ? "lg:col-span-4"
              : "lg:col-span-5"
          } rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md p-6 flex flex-col justify-between min-w-0`}
        >
          <div className="space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[#1e3c72] dark:text-sky-400">
                Reading &amp; Task Prompt
              </span>
              <span dir="rtl" className="text-xs font-semibold text-slate-500">
                صورت سوال (۱۵۰ تا ۲۰۰ کلمه)
              </span>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/70 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Scenario ({isExamOrMock && !evaluation ? "فقط هایلایت فعال است" : "انتخاب متن برای ترجمه و تلفظ"})
              </h2>
              <p
                data-selectable-study-text="true"
                data-study-unlocked={evaluation ? "true" : undefined}
                dir="ltr"
                className="text-slate-800 dark:text-slate-100 leading-relaxed text-sm sm:text-base"
              >
                {SAMPLE_PROMPT.context}
              </p>
            </div>

            <div
              data-selectable-study-text="true"
              data-study-unlocked={evaluation ? "true" : undefined}
              dir="ltr"
              className="space-y-3 pt-1"
            >
              <p className="font-semibold text-slate-900 dark:text-white text-sm sm:text-base">
                {SAMPLE_PROMPT.instruction}
              </p>
              <ul className="space-y-3 ps-1">
                {SAMPLE_PROMPT.bullets.map((bullet, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3 text-slate-700 dark:text-slate-200 text-sm sm:text-base"
                  >
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#1e3c72] text-white text-xs font-bold shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div
            dir="rtl"
            className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1 text-end"
          >
            {isExamOrMock ? (
              <>
                <p className="font-bold text-slate-700 dark:text-slate-300">
                  {mode === "mock"
                    ? "شرایط آزمون کامل ماک فعال است:"
                    : "شرایط شبیه‌ساز آزمون رسمی فعال است:"}
                </p>
                <p>
                  • تایمر غیرقابل توقف است؛ شابلون‌ها، کپی/پیست و بررسی پاراگراف تا ثبت نهایی قفل هستند.
                </p>
                <p>
                  • تعداد کلمات باید بین ۱۵۰ تا ۲۰۰ کلمه باشد تا کسر نمره نداشته باشید.
                </p>
              </>
            ) : (
              <>
                <p className="font-bold text-emerald-700 dark:text-emerald-400">
                  حالت تمرین آزاد فعال است:
                </p>
                <p>
                  • می‌توانید از پنل کناری، قالب‌های آماده CLB 9+ را با یک کلیک وارد متن کنید.
                </p>
                <p>
                  • هر پاراگراف را به صورت مجزا با هوش مصنوعی بررسی کنید.
                </p>
              </>
            )}
          </div>
        </div>

        {/* Center/Right Panel: The Editor */}
        <div
          className={`${
            !isExamOrMock && isTutorSidebarOpen
              ? "lg:col-span-5"
              : "lg:col-span-7"
          } rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md p-6 flex flex-col justify-between min-w-0`}
        >
          <div className="flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <label
                htmlFor="celpip-email-editor"
                className="text-xs font-bold uppercase tracking-wider text-[#1e3c72] dark:text-sky-400"
              >
                Your Email Response ({mode === "mock" ? "Full Mock" : mode === "exam" ? "Strict Exam" : "Practice"})
              </label>
              {clipboardNotice && (
                <span className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded">
                  Copy/Paste is disabled in Exam/Mock Mode
                </span>
              )}
            </div>

            <textarea
              id="celpip-email-editor"
              value={userResponse}
              onChange={(e) => setUserResponse(e.target.value)}
              onCopy={handleRestrictedClipboard}
              onPaste={handleRestrictedClipboard}
              onCut={handleRestrictedClipboard}
              spellCheck={!isExamOrMock}
              autoCorrect={!isExamOrMock ? "on" : "off"}
              autoCapitalize={!isExamOrMock ? "on" : "off"}
              autoComplete="off"
              placeholder="Dear Property Manager,&#10;&#10;Type your email response here..."
              className="ltr-box w-full flex-1 min-h-[360px] p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:border-[#1e3c72] focus:ring-2 focus:ring-[#1e3c72]/20 outline-none resize-none font-sans text-slate-900 dark:text-slate-100 text-base leading-relaxed transition"
            />
          </div>

          {/* Instant Paragraph-by-Paragraph AI Checker (Shown in Practice Mode only) */}
          {!isExamOrMock && (
            <div
              dir="rtl"
              className="mt-4 p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-extrabold text-emerald-900 dark:text-emerald-300 block">
                    🔍 بررسی آنی پاراگراف‌به‌پاراگراف (Instant Paragraph Check)
                  </span>
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">
                    پاراگراف مورد نظر را انتخاب کنید تا قبل از ارسال نهایی، بازخورد فارسی و بازنویسی CLB 10 بگیرید:
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={selectedParagraphIdx}
                    onChange={(e) =>
                      setSelectedParagraphIdx(Number(e.target.value))
                    }
                    className="text-xs px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                  >
                    {paragraphs.length === 0 ? (
                      <option value={0}>کل متن فعلی</option>
                    ) : (
                      paragraphs.map((p, idx) => (
                        <option key={idx} value={idx}>
                          پاراگراف {idx + 1} ({countWords(p)} کلمه)
                        </option>
                      ))
                    )}
                  </select>

                  <button
                    type="button"
                    onClick={handleCheckParagraph}
                    disabled={isCheckingParagraph}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-400 text-white text-xs font-bold transition cursor-pointer"
                  >
                    {isCheckingParagraph
                      ? "در حال بررسی..."
                      : "بررسی این پاراگراف"}
                  </button>
                </div>
              </div>

              {paragraphResult && (
                <div className="p-3.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      سطح تخمینی این پاراگراف:
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full font-extrabold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                      CLB {paragraphResult.estimated_clb}
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                    {paragraphResult.persian_feedback}
                  </p>
                  <div
                    dir="ltr"
                    className="p-2.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-medium text-start"
                  >
                    <div className="text-[10px] font-bold uppercase text-emerald-600 mb-1">
                      CLB 10 Polished Paragraph:
                    </div>
                    {paragraphResult.improved_english_paragraph}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Bottom Bar: Real-time Word Count & Submit Action */}
          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <div
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-sm font-semibold transition ${wordCountStatus.badgeClass}`}
              >
                <span
                  className={`w-2.5 h-2.5 rounded-full ${wordCountStatus.dotClass}`}
                />
                <span>Word Count: {wordCount}</span>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {wordCountStatus.label}
              </span>
            </div>

            <button
              type="button"
              onClick={handleSubmitFull}
              disabled={isLoading}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#1e3c72] hover:bg-[#152a4a] disabled:bg-slate-400 text-white font-bold text-sm shadow-sm transition cursor-pointer disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <svg
                    className="animate-spin h-4 w-4 text-white"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                    />
                  </svg>
                  <span>در حال تصحیح هوشمند (AI Grading)...</span>
                </>
              ) : (
                <span>Submit for AI Grading / تصحیح نهایی</span>
              )}
            </button>
          </div>

          {error && (
            <div className="mt-4 p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
              <span className="font-semibold">Error: </span>
              {error}
            </div>
          )}
        </div>

        {/* Collapsible RTL Persian Side-Panel in Practice Mode: قالب‌های آماده و نکات نمره بالا */}
        {!isExamOrMock && isTutorSidebarOpen && (
          <aside
            dir="rtl"
            aria-label="CLB 9+ Templates and Tips"
            className="lg:col-span-3 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 shadow-md p-5 space-y-4 text-end"
          >
            <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
              <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 block">
                CLB 9+ Templates &amp; Tips
              </span>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white mt-0.5">
                قالب‌های آماده و نکات نمره بالا
              </h2>
            </div>

            <div className="space-y-3 max-h-[520px] overflow-y-auto pe-1">
              {CLB9_TEMPLATES.map((tpl, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2"
                >
                  <div className="text-xs font-bold text-[#1e3c72] dark:text-sky-300">
                    {tpl.category}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    💡 {tpl.faTip}
                  </p>
                  <div
                    data-selectable-study-text="true"
                    data-study-unlocked="true"
                    dir="ltr"
                    className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 text-start font-mono"
                  >
                    {tpl.englishTemplate}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleInsertTemplate(tpl.englishTemplate)}
                    className="w-full py-1.5 rounded-lg bg-emerald-600/10 hover:bg-emerald-600 text-emerald-700 dark:text-emerald-300 hover:text-white border border-emerald-500/30 text-xs font-bold transition cursor-pointer"
                  >
                    + درج در متن ایمیل
                  </button>
                </div>
              ))}

              {/* User's Saved Shablons */}
              {savedShablons.length > 0 && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
                    ✨ شابلون‌های ذخیره‌شده شما ({savedShablons.length})
                  </div>
                  {savedShablons.map((sh) => (
                    <div
                      key={sh.id}
                      className="p-2.5 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-1.5"
                    >
                      <div
                        dir="ltr"
                        className="text-xs text-slate-800 dark:text-slate-200 text-start"
                      >
                        {sh.text}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleInsertTemplate(sh.text)}
                        className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                      >
                        + درج این عبارت
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}
      </section>

      {/* Bilingual Feedback Dashboard (English corrections + RTL Persian explanations) */}
      {evaluation && (
        <section
          aria-label="Official Examiner Feedback Report"
          className="bg-white dark:bg-slate-900 rounded-2xl shadow-lg border border-slate-300 dark:border-slate-800 overflow-hidden"
        >
          {/* Report Header & Overall CLB Badge */}
          <div className="bg-slate-900 text-white px-6 sm:px-8 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-sky-400">
                Paragon CELPIP Rubric Evaluation • کارنامه تحلیلی رایتینگ
              </span>
              <h2 className="text-2xl font-bold mt-1">
                Examiner Performance Report
              </h2>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-end">
                <div className="text-xs uppercase tracking-wider text-slate-400">
                  Overall Score / نمره کل
                </div>
                <div className="text-sm text-slate-300">
                  Submitted Length: {wordCount} words
                </div>
              </div>
              <div
                className={`px-5 py-2.5 rounded-xl border-2 font-extrabold text-2xl tracking-tight ${getScoreBadgeColor(
                  evaluation.overall_clb_score
                )}`}
              >
                CLB {evaluation.overall_clb_score}
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-8">
            {/* 4 Dimension Score Badges */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                  Dimension Breakdown
                </h3>
                <span dir="rtl" className="text-xs font-bold text-slate-500">
                  ریز نمرات چهارگانه سلپیپ
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: "Content / Coherence",
                    fa: "انسجام و محتوا",
                    score: evaluation.dimension_scores.content_coherence,
                  },
                  {
                    label: "Vocabulary",
                    fa: "دامنه لغات",
                    score: evaluation.dimension_scores.vocabulary,
                  },
                  {
                    label: "Readability",
                    fa: "خوانایی و گرامر",
                    score: evaluation.dimension_scores.readability,
                  },
                  {
                    label: "Task Fulfillment",
                    fa: "انجام کامل تسک",
                    score: evaluation.dimension_scores.task_fulfillment,
                  },
                ].map((dim) => (
                  <div
                    key={dim.label}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between"
                  >
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-100 text-sm block">
                        {dim.label}
                      </span>
                      <span
                        dir="rtl"
                        className="text-xs text-slate-500 dark:text-slate-400"
                      >
                        {dim.fa}
                      </span>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-sm font-bold border ${getScoreBadgeColor(
                        dim.score
                      )}`}
                    >
                      CLB {dim.score}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Bullet Point Coverage Checklist */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                  Task Prompt Bullet Point Checklist
                </h3>
                <span dir="rtl" className="text-xs font-bold text-slate-500">
                  بررسی پوشش هر ۳ خواسته سوال
                </span>
              </div>
              <div className="space-y-3">
                {evaluation.bullet_points_covered.map((item, index) => (
                  <div
                    key={index}
                    className={`p-4 rounded-xl border flex items-start gap-3.5 ${
                      item.covered
                        ? "bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800"
                        : "bg-rose-50/60 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800"
                    }`}
                  >
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold shrink-0 mt-0.5 ${
                        item.covered
                          ? "bg-emerald-600 text-white"
                          : "bg-rose-600 text-white"
                      }`}
                    >
                      {item.covered ? "✓" : "✕"}
                    </span>
                    <div className="flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white text-sm">
                          {item.bullet}
                        </span>
                        <span
                          className={`text-xs px-2 py-0.5 rounded font-semibold ${
                            item.covered
                              ? "bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200"
                              : "bg-rose-100 dark:bg-rose-900 text-rose-800 dark:text-rose-200"
                          }`}
                        >
                          {item.covered
                            ? "Covered / کامل"
                            : "Missing / ناقص"}
                        </span>
                      </div>
                      <p
                        dir="rtl"
                        className="text-sm text-slate-700 dark:text-slate-300 text-end leading-relaxed"
                      >
                        {item.comment}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Side-by-Side Grammar, Vocabulary & Tone Corrections */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                  Side-by-Side Corrections ({evaluation.corrections.length})
                </h3>
                <span dir="rtl" className="text-xs font-bold text-slate-500">
                  اصلاحات جمله‌به‌جمله با توضیحات فارسی
                </span>
              </div>
              {evaluation.corrections.length === 0 ? (
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm">
                  No significant grammar, vocabulary, or tone issues found.
                </div>
              ) : (
                <div className="space-y-4">
                  {evaluation.corrections.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900 shadow-2xs"
                    >
                      <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-500">
                            Correction #{idx + 1}
                          </span>
                          <span
                            className={`text-xs font-bold uppercase px-2.5 py-0.5 rounded border ${getCorrectionTypeBadge(
                              item.type
                            )}`}
                          >
                            {item.type}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleAddSingleMistakeToSupabase(idx, item)
                          }
                          disabled={Boolean(savedMistakeMap[idx])}
                          className={`px-3 py-1 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                            savedMistakeMap[idx]
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-500 hover:bg-amber-400 text-slate-950"
                          }`}
                        >
                          {savedMistakeMap[idx]
                            ? "✓ به دفتر خطاها اضافه شد"
                            : "📓 افزودن به دفتر خطاها (Add to My Mistakes)"}
                        </button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800">
                        <div className="p-4 bg-rose-50/40 dark:bg-rose-950/20">
                          <div className="text-xs font-bold uppercase text-rose-700 dark:text-rose-400 mb-1">
                            Original (جمله شما)
                          </div>
                          <p className="text-sm text-slate-800 dark:text-slate-200 line-through decoration-rose-400">
                            {item.original}
                          </p>
                        </div>
                        <div className="p-4 bg-emerald-50/40 dark:bg-emerald-950/20">
                          <div className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400 mb-1">
                            Suggested Upgrade (پیشنهاد CLB 9+)
                          </div>
                          <p className="text-sm text-slate-900 dark:text-white font-medium">
                            {item.corrected}
                          </p>
                        </div>
                      </div>
                      <div
                        dir="rtl"
                        className="px-4 py-3 bg-slate-50/80 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-700 dark:text-slate-200 text-end leading-relaxed"
                      >
                        <span className="font-bold text-[#1e3c72] dark:text-sky-400">
                          توضیح ممتحن:{" "}
                        </span>
                        {item.explanation}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Strengths & Actionable CLB 9+ Tips (RTL Persian) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6" dir="rtl">
              <div className="p-5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/25 text-end">
                <h3 className="text-sm font-extrabold text-emerald-900 dark:text-emerald-300 mb-3">
                  نقاط قوت نگارش شما (Strengths)
                </h3>
                <ul className="space-y-2 text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  {evaluation.strengths.map((str, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-emerald-600 font-bold">✓</span>
                      <span>{str}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/25 text-end">
                <h3 className="text-sm font-extrabold text-indigo-900 dark:text-indigo-300 mb-3">
                  توصیه‌های کلیدی برای رسیدن به CLB 9+
                </h3>
                <ul className="space-y-2 text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  {evaluation.actionable_tips_for_clb_9_plus.map((tip, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-indigo-600 font-bold">←</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Collapsible CLB 10+ Rewritten Version (English) */}
            <div className="rounded-xl border border-slate-300 dark:border-slate-700 overflow-hidden">
              <button
                type="button"
                onClick={() => setIsRewriteOpen((prev) => !prev)}
                className="w-full px-6 py-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-700 flex items-center justify-between text-start transition cursor-pointer"
              >
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#1e3c72] dark:text-sky-400 block">
                    Model Benchmark • نمونه بازنویسی شده سطح CLB 10+
                  </span>
                  <span className="text-base font-bold text-slate-900 dark:text-white">
                    Rewritten CLB 10+ Sample Version
                  </span>
                </div>
                <span className="text-sm font-semibold text-[#1e3c72] dark:text-sky-400">
                  {isRewriteOpen ? "Hide Sample ▲" : "View Sample ▼"}
                </span>
              </button>

              {isRewriteOpen && (
                <div className="p-6 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
                  <div
                    data-selectable-study-text="true"
                    data-study-unlocked="true"
                    dir="ltr"
                    className="whitespace-pre-wrap text-slate-800 dark:text-slate-100 leading-relaxed text-sm sm:text-base font-sans bg-slate-50 dark:bg-slate-950 p-5 rounded-lg border border-slate-200 dark:border-slate-800"
                  >
                    {evaluation.rewritten_clb_10_version}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Quota Exceeded Modal */}
      <QuotaExceededModal
        isOpen={showQuotaModal}
        onClose={() => setShowQuotaModal(false)}
        quota={quota}
      />
    </div>
  );
}

