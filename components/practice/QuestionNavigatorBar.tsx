"use client";

import React, { useRef, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, ChevronLeft, ChevronDown, Flame, ArrowRight, CornerDownLeft } from "lucide-react";
import CelpipInlineTaskSwitcher from "./CelpipInlineTaskSwitcher";
import PteInlineTaskSwitcher from "./PteInlineTaskSwitcher";
import AdminInlineQuestionToolbar from "@/components/admin/AdminInlineQuestionToolbar";

export interface QuestionNavigatorBarProps {
  currentIndex: number;
  totalCount: number;
  onSelectIndex: (index: number) => void;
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
  const isPte = exam === "pte-core" || exam === "pte";
  const isCelpip = String(exam || "").toLowerCase().includes("celpip");
  const showCoreP = isPte && Boolean(isPrediction);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const barContainerRef = useRef<HTMLDivElement>(null);
  const [jumpInput, setJumpInput] = useState<string>("");
  const [showNumberDrawer, setShowNumberDrawer] = useState<boolean>(false);

  useEffect(() => {
    if (!showNumberDrawer) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (barContainerRef.current && !barContainerRef.current.contains(event.target as Node)) {
        setShowNumberDrawer(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowNumberDrawer(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showNumberDrawer]);

  const handleJumpCommit = () => {
    const trimmed = jumpInput.trim();
    if (!trimmed) return;
    const parsed = parseInt(trimmed, 10);
    if (!Number.isFinite(parsed)) {
      setJumpInput("");
      return;
    }
    const clamped = Math.max(1, Math.min(totalCount, parsed));
    setJumpInput("");
    if (clamped - 1 !== currentIndex) {
      onSelectIndex(clamped - 1);
    }
  };

  // Bug 2 Fix: Auto-scroll the active pill horizontally inside container only (never scroll the browser window)
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const activeEl = container.querySelector(
      `[data-pill-index="${currentIndex}"]`
    ) as HTMLElement | null;
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [currentIndex]);

  // Bug 2 Fix: Ensure the window scroll position stays firmly at the top on mount or question switch
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [currentIndex]);

  if ((position as string) === "bottom") return null;

  const canPrev = currentIndex > 0;
  const canNext = currentIndex < totalCount - 1;

  const handlePrev = () => {
    if (canPrev) onSelectIndex(currentIndex - 1);
  };

  const handleNext = () => {
    if (canNext) onSelectIndex(currentIndex + 1);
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
                <span>مشاهده تمرین‌ها</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={onBackToList}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--theme-surface)] hover:bg-[var(--card-border)]/50 text-[var(--text-main)] hover:text-[var(--theme-primary)] text-xs font-bold transition shadow-2xs cursor-pointer"
                title="مشاهده لیست کامل تمرین‌های این تسک"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>مشاهده تمرین‌ها</span>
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
        {isCelpip && skill && taskId !== undefined && (
          <CelpipInlineTaskSwitcher
            skill={skill}
            activeTaskId={taskId}
            modeParam={modeParam}
          />
        )}
        {isPte && skill && taskId !== undefined && (
          <PteInlineTaskSwitcher
            skill={skill}
            activeTaskId={taskId}
            modeParam={modeParam}
          />
        )}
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
    <div className="flex items-center gap-2 shrink-0 flex-wrap">
      {(onBackToList || backToListHref) && (
        backToListHref ? (
          <Link
            href={backToListHref}
            onClick={onBackToList}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--theme-surface)] hover:bg-[var(--card-border)]/50 text-[var(--text-main)] hover:text-[var(--theme-primary)] text-xs font-bold transition shadow-2xs cursor-pointer shrink-0"
            title="مشاهده لیست کامل تمرین‌های این تسک"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>مشاهده تمرین‌ها</span>
          </Link>
        ) : (
          <button
            type="button"
            onClick={onBackToList}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--theme-surface)] hover:bg-[var(--card-border)]/50 text-[var(--text-main)] hover:text-[var(--theme-primary)] text-xs font-bold transition shadow-2xs cursor-pointer shrink-0"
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
        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--theme-surface)] hover:bg-[var(--card-border)]/50 text-[var(--text-main)] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer shrink-0"
      >
        <ChevronRight className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
        <span dir="rtl">سوال قبلی</span>
      </button>

      <button
        type="button"
        onClick={() => setShowNumberDrawer((prev) => !prev)}
        aria-expanded={showNumberDrawer}
        title="باز کردن فهرست شماره‌های تمرین"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/5 dark:bg-white/10 hover:bg-slate-900/10 dark:hover:bg-white/15 border border-slate-200/80 dark:border-slate-700/70 text-slate-900 dark:text-white font-bold text-xs whitespace-nowrap shrink-0 transition cursor-pointer"
        dir="rtl"
      >
        <span>
          تمرین <span className="font-mono text-[13px]">{currentIndex + 1}</span> از{" "}
          <span className="font-mono text-[13px]">{totalCount}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 transition-transform duration-150 ${
            showNumberDrawer ? "rotate-180" : ""
          }`}
        />
      </button>

      <button
        type="button"
        onClick={handleNext}
        disabled={!canNext}
        aria-label="Next question"
        title="سوال بعدی (Next Question)"
        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--theme-surface)] hover:bg-[var(--card-border)]/50 text-[var(--text-main)] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer shrink-0"
      >
        <span dir="rtl">سوال بعدی</span>
        <ChevronLeft className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
      </button>
    </div>
  );

  const trailingControls = (
    <div className="flex items-center gap-2 shrink-0 flex-wrap">
      {totalCount > 1 && (
        <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] shrink-0">
          <span className="text-[11px] font-bold whitespace-nowrap" dir="rtl">
            برو به:
          </span>
          <div className="inline-flex items-center rounded-lg border border-[var(--card-border)] bg-[var(--theme-surface)] overflow-hidden focus-within:ring-2 focus-within:ring-[var(--theme-primary)]/30">
            <input
              type="number"
              min={1}
              max={totalCount}
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleJumpCommit();
                }
              }}
              onBlur={handleJumpCommit}
              placeholder="#"
              aria-label={`برو به شماره تمرین (۱ تا ${totalCount})`}
              dir="ltr"
              className="w-16 bg-transparent px-2 py-1 text-xs font-mono font-bold text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                handleJumpCommit();
              }}
              aria-label="رفتن به تمرین"
              title="رفتن به شماره تمرین"
              className="px-1.5 py-1 text-[var(--text-muted)] hover:text-[var(--theme-primary)] hover:bg-[var(--card-border)]/40 transition cursor-pointer"
            >
              <CornerDownLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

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

  const numberGridDrawer = showNumberDrawer ? (
    <div
      dir="rtl"
      className="mt-2 pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80"
    >
      <div className="flex items-center justify-between gap-2 mb-2 px-0.5">
        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
          فهرست شماره‌ها ({totalCount} تمرین)
        </span>
        <button
          type="button"
          onClick={() => setShowNumberDrawer(false)}
          className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
        >
          بستن
        </button>
      </div>
      <div
        ref={scrollContainerRef}
        className="grid grid-cols-8 sm:grid-cols-12 md:grid-cols-16 gap-1.5 max-h-44 overflow-y-auto pe-1"
      >
        {Array.from({ length: totalCount }, (_, idx) => {
          const isActive = idx === currentIndex;
          return (
            <button
              key={idx}
              type="button"
              data-pill-index={idx}
              onClick={() => {
                onSelectIndex(idx);
                setShowNumberDrawer(false);
              }}
              className={`h-8 px-1.5 rounded-lg text-xs font-mono font-bold transition flex items-center justify-center cursor-pointer ${
                isActive
                  ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-xs"
                  : "bg-slate-100/90 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/80 dark:hover:bg-slate-700"
              }`}
              title={`رفتن به تمرین #${idx + 1}`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  if (isCustomRow) {
    return (
      <div ref={barContainerRef} className={className}>
        {leadingControls}
        {trailingControls}
        {numberGridDrawer}
      </div>
    );
  }

  return (
    <div
      ref={barContainerRef}
      className={`rounded-xl border border-slate-200/75 dark:border-slate-800/80 bg-white/75 dark:bg-slate-900/70 backdrop-blur-md shadow-2xs px-3 py-2 ${className}`}
    >
      {/* Sleek Single Main Row: Back to List, Prev/Count(toggle)/Next, Inline Task Switcher (center), and Numeric Jump */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {leadingControls}
        {isCelpip && skill && taskId !== undefined && (
          <CelpipInlineTaskSwitcher
            skill={skill}
            activeTaskId={taskId}
            modeParam={modeParam}
          />
        )}
        {isPte && skill && taskId !== undefined && (
          <PteInlineTaskSwitcher
            skill={skill}
            activeTaskId={taskId}
            modeParam={modeParam}
          />
        )}
        {trailingControls}
      </div>

      {/* Collapsible Wrapped Grid Drawer (hidden by default) */}
      {numberGridDrawer}
    </div>
  );
}
