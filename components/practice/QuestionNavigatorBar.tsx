"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, ChevronLeft, Flame, ArrowRight, List, Lock, X } from "lucide-react";
import type { ExamQuestion } from "@/lib/questionsRepo";
import PracticeQuestionDrawer from "./PracticeQuestionDrawer";
import AdminInlineQuestionToolbar from "@/components/admin/AdminInlineQuestionToolbar";
import { usePlatform } from "@/components/PlatformContext";
import { formatAllowedExamsRestrictionFa } from "@/lib/accessPolicy";
import { useQuestionAccessGate } from "./useQuestionAccessGate";

export interface QuestionNavigatorBarProps {
  currentIndex: number;
  totalCount: number;
  onSelectIndex: (index: number) => void;
  questions?: ExamQuestion[];
  exam?: string;
  skill?: string;
  taskId?: string | number;
  questionId?: string;
  modeParam?: string;
  isPrediction?: boolean;
  difficulty?: "Easy" | "Medium" | "Hard" | "easy" | "medium" | "hard" | string;
  questionNumber?: string;
  title?: string;
  className?: string;
  position?: "top" | "bottom";
  onBackToList?: () => void;
  backToListHref?: string;
}

export default function QuestionNavigatorBar({
  currentIndex,
  totalCount,
  onSelectIndex,
  questions,
  exam,
  skill,
  taskId,
  questionId,
  modeParam,
  isPrediction,
  difficulty,
  questionNumber,
  title,
  className = "",
  position = "top",
  onBackToList,
  backToListHref,
}: QuestionNavigatorBarProps) {
  const { openAuthModal } = usePlatform();
  const isPte = exam === "pte-core" || exam === "pte";
  const isCelpip = String(exam || "").toLowerCase().includes("celpip");
  const showCoreP = isPte && Boolean(isPrediction);
  const [showSlideDrawer, setShowSlideDrawer] = useState<boolean>(false);
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);

  const {
    effectiveExamTier,
    allowedExams,
    examRestrictedByPlan,
    isQuestionLocked,
  } = useQuestionAccessGate(questions || [], exam);

  // Bug 2 Fix: Ensure the window scroll position stays firmly at the top on mount or question switch
  useEffect(() => {
    setLockedNotice(null);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [currentIndex]);

  if ((position as string) === "bottom") return null;

  const canPrev = currentIndex > 0;
  const canNext = currentIndex < totalCount - 1;
  const nextQuestion = canNext && questions ? questions[currentIndex + 1] : null;
  const isNextLocked = isQuestionLocked(nextQuestion as any);

  const triggerLockedFeedback = () => {
    if (effectiveExamTier === "guest") {
      openAuthModal("general_convert");
    } else {
      setLockedNotice(
        examRestrictedByPlan
          ? `${formatAllowedExamsRestrictionFa(allowedExams)} نمونه‌های رایگان این بخش برای شما باز است.`
          : "نمونه‌های رایگان این تسک باز هستند؛ برای دسترسی به کل بانک سوالات، نسخه Pro را فعال کنید."
      );
    }
  };

  const guardedSelectIndex = (index: number) => {
    const targetQ =
      questions && index >= 0 && index < questions.length ? questions[index] : null;
    if (isQuestionLocked(targetQ as any)) {
      triggerLockedFeedback();
      return;
    }
    setLockedNotice(null);
    onSelectIndex(index);
  };

  const handlePrev = () => {
    if (canPrev) guardedSelectIndex(currentIndex - 1);
  };

  const handleNext = () => {
    if (canNext) guardedSelectIndex(currentIndex + 1);
  };

  const diffLabel: string | null = null;

  const diffColor = difficulty
    ? difficulty.toLowerCase() === "hard"
      ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900"
      : difficulty.toLowerCase() === "easy"
        ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900"
        : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900"
    : null;

  if (totalCount <= 1) {
    if (position === "bottom") return null;
    return (
      <div
        className={`rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 flex flex-wrap items-center justify-between gap-3 text-xs shadow-2xs ${className}`}
      >
        <div className="flex items-center gap-2">
          {(onBackToList || backToListHref) && (
            backToListHref ? (
              <Link
                href={backToListHref}
                onClick={onBackToList}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--theme-surface)] hover:bg-[var(--card-border)]/50 text-[var(--text-main)] hover:text-[var(--theme-primary)] text-xs font-bold transition shadow-2xs cursor-pointer"
                title="مشاهده لیست کامل تمرین‌های این تسک"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>کاتالوگ کامل</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={onBackToList}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--theme-surface)] hover:bg-[var(--card-border)]/50 text-[var(--text-main)] hover:text-[var(--theme-primary)] text-xs font-bold transition shadow-2xs cursor-pointer"
                title="مشاهده لیست کامل تمرین‌های این تسک"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>کاتالوگ کامل</span>
              </button>
            )
          )}
          <span className="font-bold text-[var(--text-main)]" dir="rtl">
            تمرین ۱ از ۱
          </span>
          {questionNumber &&
            /^\d{1,6}$/.test(String(questionNumber).replace(/^#+/, "").trim()) && (
              <span className="px-2 py-0.5 rounded bg-[var(--theme-surface)] text-[var(--text-muted)] border border-[var(--card-border)] font-mono text-[11px]">
                #{String(questionNumber).replace(/^#+/, "").trim()}
              </span>
            )}
        </div>
        <div className="flex items-center gap-2">
          {diffLabel && (
            <span
              className={`px-2.5 py-0.5 rounded border text-[11px] font-medium ${diffColor}`}
            >
              {diffLabel}
            </span>
          )}
          {showCoreP && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800 text-[11px] font-bold">
              <Flame className="w-3 h-3 text-orange-500 fill-orange-500" />
              <span>پیش‌بینی ماه (Core P)</span>
            </span>
          )}
          <AdminInlineQuestionToolbar questionId={questionId} exam={exam} />
        </div>
      </div>
    );
  }

  const isCustomRow = className.includes("flex-row") || (className.includes("flex") && !className.includes("flex-col"));

  const leadingControls = (
    <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2 w-full sm:w-auto min-w-0">
      {((onBackToList || backToListHref) || (questions && questions.length > 0)) && (
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          {(onBackToList || backToListHref) && (
            backToListHref ? (
              <Link
                href={backToListHref}
                onClick={onBackToList}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--theme-surface)] hover:bg-[var(--card-border)]/50 text-[var(--text-main)] hover:text-[var(--theme-primary)] text-xs font-bold transition shadow-2xs cursor-pointer shrink-0 whitespace-nowrap"
                title="مشاهده لیست کامل تمرین‌های این تسک"
              >
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                <span>کاتالوگ کامل</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={onBackToList}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--theme-surface)] hover:bg-[var(--card-border)]/50 text-[var(--text-main)] hover:text-[var(--theme-primary)] text-xs font-bold transition shadow-2xs cursor-pointer shrink-0 whitespace-nowrap"
                title="مشاهده لیست کامل تمرین‌های این تسک"
              >
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                <span>کاتالوگ کامل</span>
              </button>
            )
          )}

          {questions && questions.length > 0 && (
            <button
              type="button"
              aria-expanded={showSlideDrawer}
              onClick={() => setShowSlideDrawer((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-bold transition shadow-2xs cursor-pointer shrink-0 whitespace-nowrap ${
                showSlideDrawer
                  ? isCelpip
                    ? "bg-rose-600 text-white border-rose-600"
                    : isPte
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-blue-600 text-white border-blue-600"
                  : isCelpip
                  ? "border-rose-200/90 dark:border-rose-800/70 bg-rose-50/80 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300"
                  : isPte
                  ? "border-indigo-200/90 dark:border-indigo-800/70 bg-indigo-50/80 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300"
                  : "border-blue-200/90 dark:border-blue-800/70 bg-blue-50/80 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300"
              }`}
              title="باز کردن لیست سریع سوالات این تسک"
            >
              <List className="w-3.5 h-3.5 shrink-0" />
              <span dir="rtl">لیست سوالات</span>
            </button>
          )}
        </div>
      )}

      <div className="flex items-center justify-between sm:justify-start gap-1.5 sm:gap-2 w-full sm:w-auto min-w-0">
        <button
          type="button"
          onClick={handlePrev}
          disabled={!canPrev}
          aria-label="Previous question"
          title="سوال قبلی (Previous Question)"
          className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--theme-surface)] hover:bg-[var(--card-border)]/50 text-[var(--text-main)] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer shrink-0 whitespace-nowrap"
        >
          <ChevronRight className="w-4 h-4 rtl:rotate-0 ltr:rotate-180 shrink-0" />
          <span dir="rtl">سوال قبلی</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (questions && questions.length > 0) {
              setShowSlideDrawer((prev) => !prev);
            }
          }}
          disabled={!questions || questions.length === 0}
          aria-expanded={questions && questions.length > 0 ? showSlideDrawer : undefined}
          title="باز کردن لیست سوالات این تسک"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-900/5 dark:bg-white/10 hover:bg-slate-900/10 dark:hover:bg-white/15 border border-slate-200/80 dark:border-slate-700/70 text-slate-900 dark:text-white font-bold text-xs whitespace-nowrap shrink-0 transition cursor-pointer disabled:cursor-default"
          dir="rtl"
        >
          <span>
            تمرین <span className="font-mono text-[13px]">{currentIndex + 1}</span> از{" "}
            <span className="font-mono text-[13px]">{totalCount}</span>
          </span>
        </button>

        <button
          type="button"
          onClick={handleNext}
          disabled={!canNext}
          aria-label="Next question"
          title={
            isNextLocked
              ? effectiveExamTier === "guest"
                ? "برای باز شدن سوال بعدی رایگان وارد شوید"
                : "این تمرین ویژه نسخه Pro است"
              : "سوال بعدی (Next Question)"
          }
          className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer shrink-0 whitespace-nowrap ${
            isNextLocked
              ? "border-amber-300/80 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/80 dark:hover:bg-amber-950/50 text-amber-900 dark:text-amber-200"
              : "border-[var(--card-border)] bg-[var(--theme-surface)] hover:bg-[var(--card-border)]/50 text-[var(--text-main)]"
          }`}
        >
          {isNextLocked && (
            <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
          )}
          <span dir="rtl">سوال بعدی</span>
          <ChevronLeft className="w-4 h-4 rtl:rotate-0 ltr:rotate-180 shrink-0" />
        </button>
      </div>
    </div>
  );

  const trailingControls = (
    <div className="flex items-center gap-2 flex-wrap min-w-0">
      {diffLabel && (
        <span
          className={`px-2.5 py-0.5 rounded border text-[11px] font-medium whitespace-nowrap shrink-0 ${diffColor}`}
        >
          {diffLabel}
        </span>
      )}

      {showCoreP && (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800 text-[11px] font-bold whitespace-nowrap shrink-0">
          <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-500 animate-pulse" />
          <span>Core P</span>
        </span>
      )}

      <AdminInlineQuestionToolbar questionId={questionId} exam={exam} />
    </div>
  );

  const slideDrawer =
    questions && questions.length > 0 ? (
      <PracticeQuestionDrawer
        open={showSlideDrawer}
        onClose={() => setShowSlideDrawer(false)}
        questions={questions}
        currentIndex={currentIndex}
        currentQuestionId={questionId}
        onSelectIndex={guardedSelectIndex}
        exam={exam}
      />
    ) : null;

  const lockedNoticeBanner = lockedNotice ? (
    <div
      dir="rtl"
      className="mt-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300/80 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-semibold flex items-center justify-between gap-2"
    >
      <div className="flex items-center gap-1.5">
        <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
        <span>{lockedNotice}</span>
      </div>
      <button
        type="button"
        onClick={() => setLockedNotice(null)}
        aria-label="بستن اعلان"
        className="p-0.5 rounded text-amber-700 dark:text-amber-300 hover:bg-amber-200/50 dark:hover:bg-amber-900/50 cursor-pointer shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  ) : null;

  if (isCustomRow) {
    return (
      <>
        <div className={className}>
          {leadingControls}
          {trailingControls}
          {slideDrawer}
        </div>
        {lockedNoticeBanner}
      </>
    );
  }

  return (
    <div
      className={`rounded-xl border border-slate-200/75 dark:border-slate-800/80 bg-white/75 dark:bg-slate-900/70 backdrop-blur-md shadow-2xs px-3 py-2 ${className}`}
    >
      {/* Clean, Airy Single Toolbar Row: Catalog, Question Drawer, Prev/Count/Next, and Admin */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {leadingControls}
        {trailingControls}
      </div>

      {lockedNoticeBanner}
      {slideDrawer}
    </div>
  );
}
