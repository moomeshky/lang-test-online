"use client";

import React, { useRef, useEffect } from "react";
import Link from "next/link";
import { ChevronRight, ChevronLeft, Flame, ArrowRight, ListFilter } from "lucide-react";

export interface QuestionNavigatorBarProps {
  currentIndex: number;
  totalCount: number;
  onSelectIndex: (index: number) => void;
  exam?: string;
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
  exam,
  isPrediction,
  difficulty,
  questionNumber,
  title,
  className = "",
  position = "top",
  onBackToList,
  backToListHref,
}: QuestionNavigatorBarProps) {
  const isPte = exam === "pte-core" || exam === "pte";
  const showCoreP = isPte && Boolean(isPrediction);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Bug 2 Fix: Auto-scroll the active pill horizontally inside container only (never scroll the browser window)
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const activeEl = container.querySelector(
      `[data-pill-index="${currentIndex}"]`
    ) as HTMLElement | null;
    if (activeEl) {
      const scrollLeft =
        activeEl.offsetLeft - container.offsetWidth / 2 + activeEl.offsetWidth / 2;
      container.scrollTo({
        left: scrollLeft,
        behavior: "smooth",
      });
    }
  }, [currentIndex]);

  // Bug 2 Fix: Ensure the window scroll position stays firmly at the top on mount or question switch
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [currentIndex]);

  const canPrev = currentIndex > 0;
  const canNext = currentIndex < totalCount - 1;

  const handlePrev = () => {
    if (canPrev) onSelectIndex(currentIndex - 1);
  };

  const handleNext = () => {
    if (canNext) onSelectIndex(currentIndex + 1);
  };

  const diffLabel = difficulty
    ? difficulty.toLowerCase() === "hard"
      ? "سخت (Hard)"
      : difficulty.toLowerCase() === "easy"
        ? "آسان (Easy)"
        : "متوسط (Medium)"
    : null;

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
        className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs shadow-2xs ${className}`}
      >
        <div className="flex items-center gap-2">
          {(onBackToList || backToListHref) && (
            backToListHref ? (
              <Link
                href={backToListHref}
                onClick={onBackToList}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition shadow-2xs cursor-pointer"
                title="مشاهده لیست کامل تمرین‌های این تسک"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>مشاهده تمرین‌ها</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={onBackToList}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition shadow-2xs cursor-pointer"
                title="مشاهده لیست کامل تمرین‌های این تسک"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>مشاهده تمرین‌ها</span>
              </button>
            )
          )}
          <span className="font-bold text-slate-700 dark:text-slate-200" dir="rtl">
            تمرین ۱ از ۱
          </span>
          {questionNumber && (
            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono text-[11px]">
              {questionNumber}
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
        </div>
      </div>
    );
  }

  return (
    <div
      className={`bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl ${position === "bottom" ? "p-3" : "p-3.5 space-y-3"
        } shadow-2xs ${className}`}
    >
      {/* Top Header Row: Back to List, Counter, Prev/Next buttons, and Status Badges */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Back to List & Prev/Next & Counter */}
        <div className="flex items-center gap-2 flex-wrap">
          {(onBackToList || backToListHref) && (
            backToListHref ? (
              <Link
                href={backToListHref}
                onClick={onBackToList}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition shadow-2xs cursor-pointer"
                title="مشاهده لیست کامل تمرین‌های این تسک"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>مشاهده تمرین‌ها</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={onBackToList}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition shadow-2xs cursor-pointer"
                title="مشاهده لیست کامل تمرین‌های این تسک"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>مشاهده تمرین‌ها</span>
              </button>
            )
          )}

          <button
            type="button"
            onClick={handlePrev}
            disabled={!canPrev}
            aria-label="Previous question"
            title="سوال قبلی (Previous Question)"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
          >
            <ChevronRight className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
            <span dir="rtl">سوال قبلی</span>
          </button>

          <div
            className="px-3 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-100 dark:border-teal-900 text-teal-800 dark:text-teal-300 font-bold text-xs"
            dir="rtl"
          >
            تمرین <span className="font-mono text-sm">{currentIndex + 1}</span> از{" "}
            <span className="font-mono text-sm">{totalCount}</span>
          </div>

          <button
            type="button"
            onClick={handleNext}
            disabled={!canNext}
            aria-label="Next question"
            title="سوال بعدی (Next Question)"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
          >
            <span dir="rtl">سوال بعدی</span>
            <ChevronLeft className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
          </button>
        </div>

        {/* Badges & Jump Select */}
        <div className="flex items-center gap-2 flex-wrap">
          {totalCount > 10 && (
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="hidden sm:inline" dir="rtl">
                پرش سریع:
              </span>
              <select
                value={currentIndex}
                onChange={(e) => onSelectIndex(Number(e.target.value))}
                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-teal-500 cursor-pointer"
              >
                {Array.from({ length: totalCount }, (_, i) => (
                  <option key={i} value={i}>
                    سوال #{i + 1}
                  </option>
                ))}
              </select>
            </div>
          )}

          {diffLabel && (
            <span
              className={`px-2.5 py-0.5 rounded border text-[11px] font-medium ${diffColor}`}
            >
              {diffLabel}
            </span>
          )}

          {showCoreP && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800 text-[11px] font-bold">
              <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-500 animate-pulse" />
              <span>Core P</span>
            </span>
          )}
        </div>
      </div>

      {/* Pill Track Carousel */}
      <div
        ref={scrollContainerRef}
        className={`flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-700 scroll-smooth ${position === "bottom" ? "mt-2" : ""
          }`}
      >
        {Array.from({ length: totalCount }, (_, idx) => {
          const isActive = idx === currentIndex;
          return (
            <button
              key={idx}
              data-pill-index={idx}
              onClick={() => onSelectIndex(idx)}
              className={`min-w-[34px] h-[32px] px-2 rounded-lg text-xs font-mono font-bold transition flex items-center justify-center shrink-0 cursor-pointer ${isActive
                ? "bg-[#005A70] text-white shadow-xs ring-2 ring-[#005A70]/30 scale-105"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              title={`رفتن به تمرین #${idx + 1}`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}
