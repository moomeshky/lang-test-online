"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Flame,
  Search,
  Play,
  Clock,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Sparkles,
} from "lucide-react";
import type { ExamQuestion } from "@/lib/questionsRepo";
import { getSolvedQuestionIds } from "@/lib/solvedQuestions";
import { useQuestionAttemptHistory } from "@/hooks/useQuestionAttemptHistory";
import TaskQuestionCard from "./TaskQuestionCard";

export interface TaskQuestionCatalogProps {
  exam: string; // "celpip" | "pte-core" | "tcf-canada" | "tef-canada" | string
  skill: string; // "speaking" | "writing" | "reading" | "listening"
  taskId: string;
  taskTitle?: string;
  taskTitleEn?: string;
  taskTitleFa?: string;
  taskBadge?: string;
  taskBadgeFa?: string;
  taskDuration?: string;
  officialTiming?: string;
  taskDescription?: string;
  taskDescriptionFa?: string;
  questions: ExamQuestion[];
  isLoading?: boolean;
  backHref?: string;
  onSelectQuestion?: (index: number, question: ExamQuestion) => void;
  onStartPractice: (index: number, question: ExamQuestion) => void;
}

export type QuickFilterTab =
  | "all"
  | "high_frequency"
  | "unsolved"
  | "needs_improvement";

export default function TaskQuestionCatalog({
  exam,
  skill,
  taskId,
  taskTitle,
  taskTitleEn,
  taskTitleFa,
  taskBadge,
  taskBadgeFa,
  taskDuration,
  officialTiming,
  taskDescription,
  taskDescriptionFa,
  questions,
  isLoading = false,
  backHref,
  onSelectQuestion,
  onStartPractice,
}: TaskQuestionCatalogProps) {
  const resolvedTaskTitle = taskTitle || taskTitleEn || "تمرین";
  const resolvedDuration = taskDuration || officialTiming || "";

  const handleLaunch = (index: number, question?: ExamQuestion) => {
    const targetQ = question || questions[index] || questions[0];
    if (targetQ) {
      if (onSelectQuestion) {
        onSelectQuestion(index, targetQ);
      } else {
        onStartPractice(index, targetQ);
      }
    }
  };

  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<QuickFilterTab>("all");
  const [diffFilter, setDiffFilter] = useState<"all" | "Easy" | "Medium" | "Hard">("all");
  const [solvedSet, setSolvedSet] = useState<Set<string>>(new Set());

  // Batched pagination: load 20 items at a time
  const PAGE_SIZE = 20;
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  const isPte = exam === "pte-core" || exam === "pte";

  // Strictly filter questions: candidates must NEVER see quarantined or archived items
  const publishedQuestions = useMemo(() => {
    return questions.filter((q) => !q.status || q.status === "published");
  }, [questions]);

  // Reset pagination when task, search, or filters change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [taskId, searchQuery, activeTab, diffFilter]);

  // Cross-reference with candidate's actual practice_submissions in Supabase
  const { statsMap, isLoading: isHistoryLoading } = useQuestionAttemptHistory(
    exam,
    skill,
    publishedQuestions
  );

  // Load solved question IDs from localStorage as fast fallback
  useEffect(() => {
    setSolvedSet(getSolvedQuestionIds());
  }, []);

  // Compute counts for the Quick Filter Tabs based strictly on published questions
  const tabCounts = useMemo(() => {
    let all = publishedQuestions.length;
    let high = 0;
    let unsolved = 0;
    let needsImprovement = 0;

    publishedQuestions.forEach((q) => {
      const isCoreP =
        isPte &&
        Boolean(
          q.is_prediction ||
          q.metadata?.is_prediction ||
          q.metadata?.is_core_p
        );
      if (isCoreP) high++;

      const stats = statsMap[q.id];
      const isAttempted =
        (stats && stats.attempts_count > 0) || solvedSet.has(q.id);

      if (!isAttempted) {
        unsolved++;
      }

      if (stats?.needs_improvement) {
        needsImprovement++;
      }
    });

    return {
      all,
      high_frequency: high,
      unsolved,
      needs_improvement: needsImprovement,
    };
  }, [publishedQuestions, statsMap, solvedSet, isPte]);

  const solvedCount = useMemo(() => {
    return publishedQuestions.filter((item) => {
      const stats = statsMap[item.id];
      return (stats && stats.attempts_count > 0) || solvedSet.has(item.id);
    }).length;
  }, [publishedQuestions, statsMap, solvedSet]);

  // Filter questions based on curation tier, active tab, difficulty, and search query
  const filteredQuestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return publishedQuestions.filter((item) => {
      const stats = statsMap[item.id];
      const isSolved =
        (stats && stats.attempts_count > 0) || solvedSet.has(item.id);
      const isCoreP =
        isPte &&
        Boolean(
          item.is_prediction ||
          item.metadata?.is_prediction ||
          item.metadata?.is_core_p
        );

      // 1. Quick Filter Tabs (Core P strictly for PTE)
      if (activeTab === "high_frequency") {
        if (!isPte || !isCoreP) return false;
      }
      if (activeTab === "unsolved" && isSolved) {
        return false;
      }
      if (activeTab === "needs_improvement" && !stats?.needs_improvement) {
        return false;
      }

      // 2. Difficulty Filter
      if (
        diffFilter !== "all" &&
        item.difficulty?.toLowerCase() !== diffFilter.toLowerCase()
      ) {
        return false;
      }

      // 3. Search Query
      if (q) {
        const text = `${item.title || ""} ${item.question_number || ""} ${
          item.content?.prompt_text || ""
        } ${item.content?.passage_text || ""}`.toLowerCase();
        if (!text.includes(q)) return false;
      }

      return true;
    });
  }, [publishedQuestions, searchQuery, activeTab, diffFilter, solvedSet, statsMap, isPte]);

  // Paginated visible items in batches of 20
  const visibleQuestions = useMemo(() => {
    return filteredQuestions.slice(0, visibleCount);
  }, [filteredQuestions, visibleCount]);

  const defaultBack = `/practice/${exam}`;

  // Clean consolidated Persian filter bar without redundant English or duplicate counts
  const QUICK_TABS: {
    id: QuickFilterTab;
    labelFa: string;
    icon?: React.ReactNode;
  }[] = [
    { id: "all", labelFa: "همه سوالات" },
    ...(isPte
      ? [
          {
            id: "high_frequency" as QuickFilterTab,
            labelFa: "پیش‌بینی‌های Core P",
            icon: <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-500" />,
          },
        ]
      : []),
    { id: "unsolved", labelFa: "حل‌نشده" },
    {
      id: "needs_improvement",
      labelFa: "نیاز به تمرین بیشتر",
      icon: <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />,
    },
  ];

  return (
    <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6" dir="rtl">
      {/* Top Breadcrumb & Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <Link
          href={backHref || defaultBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 font-bold transition shadow-2xs"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>بازگشت به فهرست مهارت‌ها ({exam.toUpperCase()})</span>
        </Link>

        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-100 dark:border-indigo-900">
            {filteredQuestions.length > PAGE_SIZE
              ? `نمایش ${visibleQuestions.length} از ${filteredQuestions.length} سوال (دسته‌های ۲۰تایی)`
              : `${questions.length} سوال موجود`}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-100 dark:border-emerald-900">
            {solvedCount} حل شده
          </span>
          {tabCounts.needs_improvement > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold border border-rose-100 dark:border-rose-900">
              {tabCounts.needs_improvement} نیاز به بهبود
            </span>
          )}
        </div>
      </div>

      {/* Task Header Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shadow-md border border-indigo-900/40 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-lg bg-indigo-500/25 border border-indigo-400/30 text-indigo-200 font-black text-xs uppercase tracking-wider">
              {taskBadge || taskBadgeFa || `${skill.toUpperCase()} • TASK ${taskId}`}
            </span>
            {resolvedDuration && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800/80 text-slate-300 text-xs font-mono">
                <Clock className="w-3 h-3 text-amber-400" />
                <span>{resolvedDuration}</span>
              </span>
            )}
          </div>

          {questions.length > 0 && (
            <button
              type="button"
              onClick={() => handleLaunch(0, questions[0])}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs sm:text-sm shadow-md transition cursor-pointer"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>شروع از تمرین ۱ (سریع)</span>
            </button>
          )}
        </div>

        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-black flex flex-wrap items-center gap-2">
            <span>{taskTitleFa || resolvedTaskTitle}</span>
            <span
              className="text-xs sm:text-sm font-normal text-indigo-300 font-mono"
              dir="ltr"
            >
              ({resolvedTaskTitle})
            </span>
          </h1>
          {(taskDescriptionFa || taskDescription) && (
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-3xl">
              {taskDescriptionFa || taskDescription}
            </p>
          )}
        </div>
      </div>

      {/* Quick Filter Tabs & Search Toolbar */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        {/* Single Consolidated Filter Bar */}
        <div className="flex flex-wrap items-center gap-2">
          {QUICK_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const count = tabCounts[tab.id];

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer select-none ${
                  isActive
                    ? "bg-indigo-600 text-white shadow-2xs border border-indigo-600"
                    : "bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700"
                }`}
              >
                {tab.icon}
                <span className="whitespace-nowrap">{tab.labelFa}</span>
                <span
                  dir="ltr"
                  className={`px-2 py-0.5 rounded-full text-xs font-mono font-bold shrink-0 inline-flex items-center justify-center ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Row 3: Search Input & Difficulty Filter */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          {/* Search Input */}
          <div className="flex-1 min-w-[220px] relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو در عنوان یا متن سوالات این تسک…"
              className="w-full pl-3 pr-9 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Difficulty Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-400 font-medium ml-1">سطح:</span>
            {(["all", "Easy", "Medium", "Hard"] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDiffFilter(d)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer text-xs ${
                  diffFilter === d
                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-2xs"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {d === "all"
                  ? "همه"
                  : d === "Easy"
                  ? "آسان (Easy)"
                  : d === "Medium"
                  ? "متوسط (Medium)"
                  : "سخت (Hard)"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Question Cards List */}
      {isLoading ? (
        <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs sm:text-sm text-slate-500">
            در حال بارگذاری سوالات و تمارین تسک…
          </p>
        </div>
      ) : filteredQuestions.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
            {activeTab === "needs_improvement"
              ? "هیچ سوالی با نیاز به بهبود پیدا نشد. تمام تمارین حل شده نمره مطلوب (CLB 7+) دارند یا هنوز تلاشی ثبت نشده است."
              : activeTab === "unsolved"
              ? "آفرین! شما تمام سوالات این تسک را حداقل یک‌بار تمرین کرده‌اید."
              : "هیچ سوالی با این فیلترها پیدا نشد."}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setActiveTab("all");
              setDiffFilter("all");
            }}
            className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
          >
            پاک کردن فیلترها و مشاهده تمام سوالات
          </button>
        </div>
      ) : (
        <>
          <div className="space-y-3.5">
            {visibleQuestions.map((q, index) => {
              const actualIndex = questions.findIndex((item) => item.id === q.id);
              const displayNumber = actualIndex >= 0 ? actualIndex + 1 : index + 1;
              const stats = statsMap[q.id];

              return (
                <TaskQuestionCard
                  key={q.id || index}
                  exam={exam}
                  question={q}
                  index={actualIndex >= 0 ? actualIndex : index}
                  displayNumber={displayNumber}
                  stats={stats}
                  isSolvedFallback={solvedSet.has(q.id)}
                  onLaunch={(idx, targetQ) => handleLaunch(idx, targetQ)}
                />
              );
            })}
          </div>

          {/* Lazy Batch Pagination Controls (20 items per batch) */}
          {filteredQuestions.length > visibleCount && (
            <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs sm:text-sm font-bold shadow-xs hover:shadow-sm transition cursor-pointer flex items-center justify-center gap-2"
              >
                <span>بارگذاری بیشتر (+{Math.min(PAGE_SIZE, filteredQuestions.length - visibleCount)} سوال دیگر)</span>
                <span>↓</span>
              </button>
              <button
                type="button"
                onClick={() => setVisibleCount(filteredQuestions.length)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/60 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-bold transition cursor-pointer"
              >
                نمایش همه ({filteredQuestions.length} سوال)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
