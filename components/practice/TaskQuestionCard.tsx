"use client";

import React from "react";
import { Flame, Bookmark } from "lucide-react";
import type { ExamQuestion } from "@/lib/questionsRepo";
import type { QuestionAttemptStats } from "@/lib/submissionsRepo";
import { formatCelpipPracticeScore } from "@/lib/celpipScoring";

export interface TaskQuestionCardProps {
  question: ExamQuestion;
  index: number;
  displayNumber?: number | string;
  stats?: QuestionAttemptStats;
  isSolvedFallback?: boolean;
  onLaunch: (index: number, question: ExamQuestion) => void;
  exam?: string;
  topicBadge?: string;
  topicAccentClass?: string;
  emailTone?: "formal" | "informal";
  className?: string;
}

export default function TaskQuestionCard({
  question,
  index,
  displayNumber,
  stats,
  isSolvedFallback = false,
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
  const maxScore = isPte ? 90 : isCelpip ? 12 : 90;
  const rawCorrect =
    typeof stats?.correct_count === "number" ? stats.correct_count : null;
  const rawTotal =
    typeof stats?.total_count === "number" ? stats.total_count : null;
  const celpipDisplayScore = isCelpip
    ? formatCelpipPracticeScore({
        skill: inferredSkill,
        score: rawScore,
        correct: rawCorrect,
        total: rawTotal,
      })
    : null;
  const hasDisplayScore =
    (rawCorrect !== null && rawTotal !== null && rawTotal > 0) ||
    (rawScore !== null && rawScore > 0);
  const scoreRatio =
    isCelpipObjectiveLR && rawCorrect !== null && rawTotal && rawTotal > 0
      ? rawCorrect / rawTotal
      : rawScore === null
      ? 0
      : isCelpipObjectiveLR
      ? rawScore / 100
      : isCelpip && rawScore > 12
      ? rawScore / 100
      : rawScore / maxScore;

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

  // حذف پیشوندهای تکراری و شناسه‌های سیستمی از عنوان برای نمایش تمیز به سبک APEUni
  const deriveDisplayTitle = (): string => {
    const raw = (question.title || "")
      .replace(
        /^(?:RA|RS|DI|RTS|ASQ|SWT|WE|SST|FIB[-_\s]*[A-Z]*|MCM[-_\s]*[A-Z]*|MCS[-_\s]*[A-Z]*|RO|ROP|SMW|HIW|WFD)\s*[—–\-:]+\s*/i,
        ""
      )
      .replace(/^#?\d+\s*[—–\-:·]?\s*/, "")
      .replace(
        /^(?:(?:Speaking|Writing|Reading|Listening)\s+)?(?:Task|Part)\s+\d+\s*[—–\-:·]+\s*/i,
        ""
      )
      .replace(
        /^(?:Giving\s+Advice|Advice|Personal\s+Experience|Describing\s+a\s+Scene|Describe\s+a\s+Scene|Making\s+Predictions|Predictions|Comparing\s*(?:&|and)\s*Persuading|Comparing|Dealing\s+with\s+a\s+Difficult\s+Situation|Difficult\s+Situation|Expressing\s+Opinions|Describe\s+an\s+Unusual\s+Situation|Unusual\s+Situation|Writing\s+an\s+Email|Email|Responding\s+to\s+Survey|Survey|Read\s+Aloud|Repeat\s+Sentence|Describe\s+Image|Respond\s+to\s+a?\s*Situation|Answer\s+Short\s+Question|Summarize\s+Written\s+Text|Write\s+Email|Summarize\s+Spoken\s+Text|Re-order\s+Paragraphs|Select\s+Missing\s+Word|Highlight\s+Incorrect\s+Words|Write\s+from\s+Dictation|Fill\s+in\s+the\s+Blanks)\s*[—–\-:·]+\s*/i,
        ""
      )
      .replace(
        /#?(?:pte-core|pte_core|pte|celpip|tcf-canada|tef-canada)[-_][a-z0-9\-_]+/gi,
        ""
      )
      .replace(/^#?\d+\s*[—–\-:·]?\s*/, "")
      .replace(/^[—–\-:·\s]+/, "")
      .trim();

    const isUglySlug =
      !raw ||
      raw.length <= 2 ||
      /^[a-f0-9\-_]{8,}$/i.test(raw) ||
      (raw.includes("-") && !raw.includes(" ") && raw.length > 12);

    if (!isUglySlug) {
      return raw;
    }

    const passage =
      question.content?.passage_text ||
      question.content?.prompt_text ||
      question.content?.audio_script ||
      "";
    if (passage) {
      const words = passage
        .replace(/[^a-zA-Z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length > 2)
        .slice(0, 4);
      if (words.length > 0) {
        return words
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
          .join(" ");
      }
    }

    return `Question ${formattedNum}`;
  };

  const cleanTitle = deriveDisplayTitle();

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

      {/* سمت راست (LTR): آخرین نمره (My Score) + دکمه Practice * N + نشانک */}
      <div className="flex items-center gap-4 sm:gap-6 shrink-0 font-en">
        {/* ستون نمره (My Score) */}
        <div className="min-w-[68px] text-right whitespace-nowrap">
          {hasDisplayScore ? (
            isCelpip && celpipDisplayScore ? (
              <span
                className={`text-xs sm:text-sm font-bold ${
                  scoreRatio >= 0.85
                    ? "text-emerald-600 dark:text-emerald-400"
                    : scoreRatio >= 0.65
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {celpipDisplayScore}
              </span>
            ) : (
              <span className="text-xs sm:text-sm font-bold text-text-muted">
                <strong
                  className={
                    scoreRatio >= 0.85
                      ? "text-emerald-600 dark:text-emerald-400"
                      : scoreRatio >= 0.65
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-rose-600 dark:text-rose-400"
                  }
                >
                  {rawScore}
                </strong>{" "}
                / {maxScore}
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

          <Bookmark className="w-4 h-4 text-text-muted/30 hover:text-amber-500 transition-colors hidden sm:block" />
        </div>
      </div>
    </div>
  );
}