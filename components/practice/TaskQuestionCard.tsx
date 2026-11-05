"use client";

import React from "react";
import { CheckCircle2, Circle, Flame, ArrowLeft, RotateCcw } from "lucide-react";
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

const DIFF_LABELS_FA: Record<string, string> = {
  easy: "ساده",
  medium: "متوسط",
  hard: "سخت",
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
  const diffLabelFa = DIFF_LABELS_FA[diffKey] || "متوسط";

  // Determine attempted status
  const attemptsCount = stats ? stats.attempts_count : isSolvedFallback ? 1 : 0;
  const isAttempted = attemptsCount > 0;

  // Question index: e.g. #1, #2
  const qNum =
    displayNumber ??
    (question.question_number
      ? question.question_number.replace(/\D/g, "") || question.question_number
      : index + 1);

  // Extract English prompt/passage snippet, stripping any boilerplate/placeholder
  const rawSnippet =
    question.content?.passage_text ||
    question.content?.prompt_text ||
    question.content?.audio_script ||
    question.content?.sample_answer ||
    "";

  const isPlaceholder =
    !rawSnippet ||
    rawSnippet.includes("متن کامل") ||
    rawSnippet.includes("قرار میگیرد") ||
    rawSnippet.includes("دستورالعمل و متن سوال");

  const cleanSnippet = isPlaceholder
    ? (question.title && !question.title.includes("متن") ? question.title : `Reading prompt item #${qNum}`)
    : rawSnippet.trim();

  return (
    <div
      className={`flex items-center justify-between gap-3 sm:gap-4 p-3 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] hover:shadow-xs transition-colors min-h-[52px] group ${className}`}
      dir="rtl"
    >
      {/* Right Side (Leading): Index badge + Difficulty chip + Core P */}
      <div className="flex items-center gap-2 shrink-0">
        <span className="px-2 py-0.5 rounded-md bg-[var(--theme-surface)] text-[var(--text-muted)] font-mono font-bold text-xs border border-[var(--card-border)] min-w-[32px] text-center">
          #{qNum}
        </span>
        <span
          className={`px-2 py-0.5 rounded-md font-bold text-[11px] border ${diffBadgeClass}`}
        >
          {diffLabelFa}
        </span>
        {isCoreP && (
          <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 font-bold border border-orange-200 dark:border-orange-800 text-[10px]">
            <Flame className="w-2.5 h-2.5 text-orange-500 fill-orange-500 shrink-0" />
            <span>Core P</span>
          </span>
        )}
      </div>

      {/* Middle (Main Content): Single-line prompt preview with truncate */}
      <div className="min-w-0 flex-1 px-1 sm:px-2">
        <p
          className="text-xs sm:text-sm text-[var(--text-main)] font-serif truncate leading-normal select-text"
          dir="ltr"
          title={cleanSnippet}
        >
          {cleanSnippet}
        </p>
      </div>

      {/* Left Side (Actions & Status) */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Status indicator */}
        {isAttempted ? (
          <>
            <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-200 dark:border-emerald-800 text-[11px]">
              <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>تمرین شده</span>
              {attemptsCount > 1 && (
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono">
                  ({attemptsCount})
                </span>
              )}
            </span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 md:hidden shrink-0" />
          </>
        ) : (
          <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800/80 text-[var(--text-muted)] font-medium text-[11px]">
            <Circle className="w-2 h-2 text-slate-400 shrink-0" />
            <span>تمرین نشده</span>
          </span>
        )}

        {/* Compact action button */}
        {isAttempted ? (
          <button
            type="button"
            onClick={() => onLaunch(index, question)}
            className="bg-[var(--theme-surface)] hover:bg-[var(--card-border)]/50 text-[var(--text-main)] border border-[var(--card-border)] text-xs px-3 py-1.5 rounded-lg hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition font-medium shadow-2xs"
          >
            <RotateCcw className="w-3 h-3 text-[var(--text-muted)]" />
            <span>تمرین مجدد</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onLaunch(index, question)}
            className="bg-primary text-white text-xs px-3.5 py-1.5 rounded-lg hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition font-medium shadow-2xs"
          >
            <span>شروع تمرین</span>
            <ArrowLeft className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  );
}
