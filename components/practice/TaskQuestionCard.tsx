"use client";

import React from "react";
import { CheckCircle2, Circle, Flame, ArrowLeft, RotateCcw, Sparkles } from "lucide-react";
import type { ExamQuestion } from "@/lib/questionsRepo";
import type { QuestionAttemptStats } from "@/lib/submissionsRepo";

export interface TaskQuestionCardProps {
  question: ExamQuestion;
  index: number;
  displayNumber?: number | string;
  stats?: QuestionAttemptStats;
  isSolvedFallback?: boolean;
  onLaunch: (index: number, question: ExamQuestion) => void;
  exam?: string;
  className?: string;
}

const DIFF_COLORS: Record<string, string> = {
  easy: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
  medium: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  hard: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
};

export default function TaskQuestionCard({
  question,
  index,
  displayNumber,
  stats,
  isSolvedFallback = false,
  onLaunch,
  exam,
  className = "",
}: TaskQuestionCardProps) {
  const isPte =
    exam === "pte-core" ||
    exam === "pte" ||
    question.exam_type === "pte" ||
    (question.exam_type as string) === "pte-core";

  const isCoreP =
    isPte &&
    Boolean(
      question.is_prediction ||
      question.metadata?.is_prediction ||
      question.metadata?.is_core_p
    );

  const diffKey = (question.difficulty || "medium").toLowerCase();
  const diffBadgeClass = DIFF_COLORS[diffKey] || DIFF_COLORS.medium;

  // Determine attempted status
  const attemptsCount = stats ? stats.attempts_count : isSolvedFallback ? 1 : 0;
  const isAttempted = attemptsCount > 0;

  // Question index & short title formatting: e.g. "#12: Complaint to City Council about transit"
  const qNum =
    displayNumber ??
    (question.question_number
      ? question.question_number.replace(/\D/g, "") || question.question_number
      : index + 1);

  const cleanTitle = question.title?.trim() || `Prompt ${qNum}`;
  const headerTitle = cleanTitle.startsWith("#")
    ? cleanTitle
    : `#${qNum}: ${cleanTitle}`;

  // Prompt excerpt preview
  const promptPreview =
    question.content?.prompt_text ||
    question.content?.passage_text ||
    question.content?.audio_script ||
    question.content?.explanation_fa ||
    "دستورالعمل و متن سوال در مود تمرین در دسترس است.";

  // Best score label
  let bestScoreText: string | null = null;
  if (stats && (stats.benchmark_level || stats.best_score !== null)) {
    bestScoreText = stats.benchmark_level
      ? stats.benchmark_level
      : `نمره ${stats.best_score}`;
  }

  // Difficulty / Benchmark Badge text
  const difficultyLabel = question.difficulty
    ? question.difficulty === "Easy"
      ? "CLB 5+ (Easy)"
      : question.difficulty === "Medium"
      ? "CLB 7+ (Medium)"
      : "CLB 8+ (Hard)"
    : "CLB 7+";

  return (
    <div
      className={`p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xs hover:border-indigo-400 dark:hover:border-indigo-500 hover:shadow-xs transition-all flex flex-col justify-between gap-3 group ${className}`}
      dir="rtl"
    >
      {/* 1. Header row: Question index + Short Topic Title + Frequency / Difficulty Badges */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Left (Topic Title & Index) */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-mono font-bold text-xs shrink-0 border border-indigo-100 dark:border-indigo-900/60">
            #{qNum}
          </span>
          <h3
            className="font-bold text-sm sm:text-base text-slate-900 dark:text-slate-100 truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition"
            dir="ltr"
            title={cleanTitle}
          >
            {headerTitle}
          </h3>
        </div>

        {/* Right (Core P & Difficulty Badges) - Official Replica temporarily hidden */}
        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          {isCoreP && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 font-bold border border-orange-200 dark:border-orange-800 text-[11px] shadow-2xs">
              <Flame className="w-3 h-3 text-orange-500 fill-orange-500 shrink-0" />
              <span>Core P</span>
            </span>
          )}

          <span
            className={`px-2.5 py-0.5 rounded-full font-bold border text-[11px] shadow-2xs ${diffBadgeClass}`}
          >
            {difficultyLabel}
          </span>
        </div>
      </div>

      {/* 2. Prompt Preview: 1-2 truncated lines */}
      <div className="pt-0.5">
        <p
          className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed select-text"
          dir="ltr"
        >
          {promptPreview}
        </p>
      </div>

      {/* 3. Status & History Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs">
        {/* Left side: Status & Attempt History */}
        <div className="flex flex-wrap items-center gap-2">
          {isAttempted ? (
            <>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-800 shadow-2xs text-[11px]">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  تلاش: {attemptsCount} بار
                  {stats?.benchmark_level
                    ? ` | آخرین نمره: ${stats.benchmark_level}`
                    : bestScoreText
                    ? ` | آخرین نمره: ${bestScoreText}`
                    : ""}
                </span>
              </span>

              {stats?.needs_improvement && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-semibold border border-rose-200 dark:border-rose-900 text-[10px]">
                  <span>نیاز به تمرین بیشتر</span>
                </span>
              )}
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-medium text-[11px]">
              <Circle className="w-3 h-3 text-slate-400 shrink-0" />
              <span>حل‌نشده</span>
            </span>
          )}
        </div>

        {/* Right side: Action Button */}
        <div>
          {isAttempted ? (
            <button
              type="button"
              onClick={() => onLaunch(index, question)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-600 dark:bg-slate-800 dark:hover:bg-indigo-950/60 dark:text-slate-300 dark:hover:text-indigo-300 border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-700 font-bold text-xs transition cursor-pointer shadow-2xs hover:shadow-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>تمرین مجدد</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onLaunch(index, question)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-2xs hover:shadow-xs transition cursor-pointer"
            >
              <span>شروع تمرین</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
