"use client";

import React from "react";
import { Flame, Bookmark } from "lucide-react";
import type { ExamQuestion } from "@/lib/questionsRepo";
import type { QuestionAttemptStats } from "@/lib/submissionsRepo";
import { formatCelpipPracticeScore } from "@/lib/celpipScoring";
import { cleanQuestionDisplayTitle } from "@/lib/cleanQuestionTitle";

export interface TaskQuestionCardProps {
  question: ExamQuestion;
  index: number;
  displayNumber?: number | string;
  stats?: QuestionAttemptStats;
  isSolvedFallback?: boolean;
  isBookmarked?: boolean;
  onToggleBookmark?: (questionId: string) => void;
  onLaunch: (index: number, question: ExamQuestion) => void;
  exam?: string;
  topicBadge?: string;
  topicAccentClass?: string;
  emailTone?: "formal" | "informal";
  className?: string;
}

const PTE_OBJECTIVE_TASK_CODES = new Set([
  "fib_rw",
  "fib_r",
  "fib_l",
  "ro",
  "rop",
  "reorder_paragraphs",
  "mcm_r",
  "mcm_l",
  "mcs_r",
  "mcs_l",
  "smw",
  "hiw",
  "asq",
]);

export default function TaskQuestionCard({
  question,
  index,
  displayNumber,
  stats,
  isSolvedFallback = false,
  isBookmarked = false,
  onToggleBookmark,
  onLaunch,
  exam,
  topicBadge,
  topicAccentClass,
  emailTone,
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

  // تعداد دفعات تمرین
  const attemptsCount =
    stats && typeof stats.attempts_count === "number" && stats.attempts_count > 0
      ? stats.attempts_count
      : isSolvedFallback
      ? 1
      : 0;

  const isAttempted = attemptsCount > 0;

  // استخراج آخرین نمره (از stats ارسالی)
  const rawScore =
    stats && typeof stats.latest_score === "number"
      ? stats.latest_score
      : stats && typeof stats.best_score === "number"
      ? stats.best_score
      : stats &&
        typeof (stats as unknown as Record<string, unknown>).last_score ===
          "number"
      ? Number((stats as unknown as Record<string, unknown>).last_score)
      : null;

  const isCelpip = String(question.exam_type || "").toLowerCase().includes("celpip");
  const inferredSkill = (() => {
    const sk = String(question.skill || "").toLowerCase();
    if (sk === "listening" || sk === "reading" || sk === "writing" || sk === "speaking") return sk;
    const tc = String(question.task_code || "").toLowerCase();
    if (tc.startsWith("celpip_l")) return "listening";
    if (tc.startsWith("celpip_r")) return "reading";
    if (tc.startsWith("celpip_w")) return "writing";
    if (tc.startsWith("celpip_s")) return "speaking";
    return sk;
  })();
  const isCelpipObjectiveLR = isCelpip && (inferredSkill === "listening" || inferredSkill === "reading");
  const normalizedTaskCode = String(question.task_code || "")
    .toLowerCase()
    .trim()
    .replace(/-/g, "_");
  const isPteObjective = isPte && PTE_OBJECTIVE_TASK_CODES.has(normalizedTaskCode);
  const maxScore = isPte ? 90 : isCelpip ? 12 : 90;
  const rawCorrect =
    typeof stats?.correct_count === "number" ? stats.correct_count : null;
  const rawTotal =
    typeof stats?.total_count === "number" ? stats.total_count : null;
  const hasRawPair = rawCorrect !== null && rawTotal !== null && rawTotal > 0;
  const celpipDisplayScore = isCelpip
    ? formatCelpipPracticeScore({
        skill: inferredSkill,
        score: rawScore,
        correct: rawCorrect,
        total: rawTotal,
      })
    : null;
  const hasDisplayScore =
    hasRawPair || (rawScore !== null && rawScore > 0);
  const scoreRatio =
    hasRawPair
      ? rawCorrect / rawTotal
      : rawScore === null
      ? 0
      : isPteObjective
      ? rawScore > 100
        ? 0
        : rawScore / 100
      : isCelpipObjectiveLR
      ? rawScore / 100
      : isCelpip && rawScore > 12
      ? rawScore / 100
      : rawScore / maxScore;

  const scoreToneClass =
    scoreRatio >= 0.8
      ? "text-emerald-600 dark:text-emerald-400"
      : scoreRatio >= 0.5
      ? "text-amber-600 dark:text-amber-400"
      : "text-rose-600 dark:text-rose-400";

  const rawDiff = String(question.difficulty || "").trim().toLowerCase();
  const normalizedDifficulty: "Easy" | "Medium" | "Hard" | null =
    rawDiff === "easy"
      ? "Easy"
      : rawDiff === "medium"
      ? "Medium"
      : rawDiff === "hard"
      ? "Hard"
      : null;

  // شماره سوال (مثلاً #4 یا #147) — جلوگیری از نمایش شناسه‌های طولانی مثل #pte-core-read-aloud-7e10...
  const resolveCleanQuestionNumber = (): string => {
    const candidates = [displayNumber, question.question_number];
    for (const cand of candidates) {
      if (cand === undefined || cand === null) continue;
      const stripped = String(cand).replace(/^#+/, "").trim();
      if (/^\d{1,6}$/.test(stripped)) {
        return `#${stripped}`;
      }
    }
    return `#${index + 1}`;
  };

  const formattedNum = resolveCleanQuestionNumber();
  const cleanTitle = cleanQuestionDisplayTitle(question, formattedNum);

  return (
    <div
      onClick={() => onLaunch(index, question)}
      className={`flex items-center justify-between gap-4 px-4 py-3.5 border-b border-slate-200/70 dark:border-slate-800/80 bg-transparent hover:bg-white/65 dark:hover:bg-slate-800/50 transition-colors cursor-pointer group ${className}`}
      dir="ltr"
    >
      {/* سمت چپ (LTR): شماره سوال + عنوان کوتاه + بج‌های وضعیت (دقیقاً به سبک APEUni) */}
      <div className="flex items-center gap-2.5 min-w-0 flex-1 font-en">
        <span
          className="text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors"
          title={question.title}
        >
          {cleanTitle}
        </span>

        <span className="px-2 py-0.5 rounded bg-slate-100/90 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-mono text-[11px] font-semibold border border-slate-200/80 dark:border-slate-700/70 shrink-0">
          {formattedNum}
        </span>

        {emailTone && (
          <span
            dir="rtl"
            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border shrink-0 ${
              emailTone === "informal"
                ? "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200 dark:bg-fuchsia-950/40 dark:text-fuchsia-300 dark:border-fuchsia-800"
                : "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800"
            }`}
          >
            {emailTone === "informal" ? "💬 غیررسمی (Informal)" : "🏛️ رسمی (Formal)"}
          </span>
        )}

        {topicBadge && (
          <span
            dir="rtl"
            className={`hidden md:inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border shrink-0 ${
              topicAccentClass ||
              "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800"
            }`}
          >
            {topicBadge}
          </span>
        )}

        {isCoreP && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 font-bold border border-orange-500/25 text-[11px] shrink-0">
            <Flame className="w-3 h-3 text-orange-500 fill-orange-500" />
            <span>Core P</span>
          </span>
        )}
      </div>

      {/* ستون میانی خلوت: فقط پیل سطح سختی (در صورت وجود مقدار واقعی) */}
      {normalizedDifficulty && (
        <span
          className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border shrink-0 font-en ${
            normalizedDifficulty === "Easy"
              ? "bg-emerald-50/70 text-emerald-700/90 border-emerald-200/70 dark:bg-emerald-950/30 dark:text-emerald-300/90 dark:border-emerald-900/60"
              : normalizedDifficulty === "Hard"
              ? "bg-rose-50/70 text-rose-700/90 border-rose-200/70 dark:bg-rose-950/30 dark:text-rose-300/90 dark:border-rose-900/60"
              : "bg-slate-100/80 text-slate-600 border-slate-200/80 dark:bg-slate-800/70 dark:text-slate-300 dark:border-slate-700/70"
          }`}
        >
          {normalizedDifficulty}
        </span>
      )}

      {/* سمت راست (LTR): آخرین نمره (My Score) + دکمه Practice * N + نشانک */}
      <div className="flex items-center gap-4 sm:gap-6 shrink-0 font-en">
        {/* ستون نمره (My Score) */}
        <div className="min-w-[68px] text-right whitespace-nowrap">
          {hasDisplayScore ? (
            isCelpip && celpipDisplayScore ? (
              <span className={`text-xs sm:text-sm font-bold ${scoreToneClass}`}>
                {celpipDisplayScore}
              </span>
            ) : isPteObjective ? (
              hasRawPair ? (
                <span className="text-xs sm:text-sm font-bold text-text-muted">
                  <strong className={scoreToneClass}>{rawCorrect}</strong> / {rawTotal}
                </span>
              ) : (
                <span className={`text-xs sm:text-sm font-bold ${scoreToneClass}`}>
                  {Math.round(scoreRatio * 100)}%
                </span>
              )
            ) : (
              <span className="text-xs sm:text-sm font-bold text-text-muted">
                <strong className={scoreToneClass}>{rawScore}</strong> / {maxScore}
              </span>
            )
          ) : (
            <span className="text-xs text-text-muted/40 font-mono">—</span>
          )}
        </div>

        {/* دکمه Practice * N */}
        <div className="flex items-center gap-2.5">
          {isAttempted ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onLaunch(index, question);
              }}
              className="px-3 py-1 rounded-md bg-teal-500 hover:bg-teal-600 text-white text-xs font-bold shadow-2xs transition cursor-pointer min-w-[92px] text-center"
            >
              Practice * {attemptsCount}
            </button>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onLaunch(index, question);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-rose-600 text-white dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-rose-500 dark:hover:text-white text-xs font-semibold shadow-2xs transition cursor-pointer min-w-[92px] text-center"
            >
              Practice
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleBookmark?.(question.id);
            }}
            aria-label={isBookmarked ? "حذف از بوکمارک" : "افزودن به بوکمارک"}
            title={isBookmarked ? "حذف از بوکمارک" : "ذخیره در بوکمارک"}
            className="p-1 rounded-md transition-colors hidden sm:inline-flex items-center justify-center cursor-pointer hover:bg-amber-50 dark:hover:bg-amber-950/40"
          >
            <Bookmark
              className={`w-4 h-4 transition-colors ${
                isBookmarked
                  ? "text-amber-500 fill-amber-500"
                  : "text-text-muted/35 hover:text-amber-500"
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
}