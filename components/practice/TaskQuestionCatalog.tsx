"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Flame,
  Search,
  Play,
  Clock,
  AlertTriangle,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import type { ExamQuestion } from "@/lib/questionsRepo";
import { getSolvedQuestionIds } from "@/lib/solvedQuestions";
import { useQuestionAttemptHistory } from "@/hooks/useQuestionAttemptHistory";
import TaskQuestionCard from "./TaskQuestionCard";

export interface TaskQuestionCatalogProps {
  exam: string;
  skill: string;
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
  taskDuration,
  officialTiming,
  questions,
  isLoading = false,
  backHref,
  onSelectQuestion,
  onStartPractice,
}: TaskQuestionCatalogProps) {
  const isPte = exam === "pte-core" || exam === "pte";
  const resolvedTaskTitle = taskTitle || taskTitleEn || "تمرین";
  const displayTitle = taskTitleFa || resolvedTaskTitle;
  const resolvedDuration = taskDuration || officialTiming || "";

  const PTE_ACRONYMS: Record<string, string> = {
    read_aloud: "RA",
    ra: "RA",
    repeat_sentence: "RS",
    rs: "RS",
    describe_image: "DI",
    di: "DI",
    respond_to_a_situation: "RTS",
    rts: "RTS",
    answer_short_question: "ASQ",
    asq: "ASQ",
    summarize_written_text: "SWT",
    swt: "SWT",
    write_email: "WE",
    we: "WE",
    fib_rw: "FIB-RW",
    reorder_paragraphs: "ROP",
    ro: "ROP",
    rop: "ROP",
    fib_r: "FIB-R",
    sst: "SST",
    fib_l: "FIB-L",
    hiw: "HIW",
    wfd: "WFD",
  };

  const acronymTag = useMemo(() => {
    const key = (taskId || "").toLowerCase().trim();
    if (isPte && PTE_ACRONYMS[key]) {
      return PTE_ACRONYMS[key];
    }
    if (taskBadge && taskBadge.length <= 10 && !taskBadge.includes("•")) {
      return taskBadge;
    }
    if (taskTitleEn && taskTitleEn.length <= 10) {
      return taskTitleEn;
    }
    return "";
  }, [isPte, taskId, taskBadge, taskTitleEn]);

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

  const PAGE_SIZE = 10;
  const [currentPage, setCurrentPage] = useState<number>(1);

  const publishedQuestions = useMemo(() => {
    return questions.filter((q) => !q.status || q.status === "published");
  }, [questions]);

  useEffect(() => {
    setCurrentPage(1);
  }, [taskId, searchQuery, activeTab, diffFilter]);

  const { statsMap } = useQuestionAttemptHistory(exam, skill, publishedQuestions);

  useEffect(() => {
    setSolvedSet(getSolvedQuestionIds());
  }, []);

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

      if (activeTab === "high_frequency") {
        if (!isPte || !isCoreP) return false;
      }
      if (activeTab === "unsolved" && isSolved) {
        return false;
      }
      if (activeTab === "needs_improvement" && !stats?.needs_improvement) {
        return false;
      }

      if (
        diffFilter !== "all" &&
        item.difficulty?.toLowerCase() !== diffFilter.toLowerCase()
      ) {
        return false;
      }

      if (q) {
        const text = `${item.title || ""} ${item.question_number || ""} ${
          item.content?.prompt_text || ""
        } ${item.content?.passage_text || ""}`.toLowerCase();
        if (!text.includes(q)) return false;
      }

      return true;
    });
  }, [
    publishedQuestions,
    searchQuery,
    activeTab,
    diffFilter,
    solvedSet,
    statsMap,
    isPte,
  ]);

  const totalPages = Math.ceil(filteredQuestions.length / PAGE_SIZE) || 1;
  const paginatedQuestions = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredQuestions.slice(start, start + PAGE_SIZE);
  }, [filteredQuestions, currentPage, PAGE_SIZE]);

  const handlePageChange = (p: number) => {
    setCurrentPage(p);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 160, behavior: "smooth" });
    }
  };

  const pageNumbers = useMemo(() => {
    const pages: (number | string)[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (currentPage > 3) pages.push("...");
      const start = Math.max(2, currentPage - 1);
      const end = Math.min(totalPages - 1, currentPage + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (currentPage < totalPages - 2) pages.push("...");
      pages.push(totalPages);
    }
    return pages;
  }, [totalPages, currentPage]);

  const defaultBack = `/practice/${exam}`;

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
            icon: (
              <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-500" />
            ),
          },
        ]
      : []),
    { id: "unsolved", labelFa: "تمرین‌نشده" },
    {
      id: "needs_improvement",
      labelFa: "نیاز به تمرین بیشتر",
      icon: <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />,
    },
  ];

  return (
    <div
      className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 pb-20"
      dir="rtl"
    >
      {/* Slim Single-Row Task Header Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-xl border border-card-border bg-card shadow-2xs">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <Link
            href={backHref || defaultBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-card-border bg-surface hover:bg-surface/80 text-text-main font-bold text-xs transition shrink-0"
            title="بازگشت به فهرست مهارت‌ها"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>بازگشت</span>
          </Link>

          <div className="h-4 w-px bg-card-border shrink-0 hidden sm:block" />

          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <h1 className="text-sm sm:text-base font-bold text-text-main flex items-center gap-1.5 truncate">
              <span>{displayTitle}</span>
              {acronymTag &&
                !displayTitle.toLowerCase().includes(acronymTag.toLowerCase()) && (
                  <span
                    className="text-xs sm:text-sm font-mono text-text-muted font-normal font-en"
                    dir="ltr"
                  >
                    ({acronymTag})
                  </span>
                )}
            </h1>

            <span className="px-2 py-0.5 rounded-md bg-surface text-primary font-bold text-xs border border-card-border whitespace-nowrap shrink-0">
              {filteredQuestions.length} تمرین
            </span>

            {solvedCount > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-xs border border-emerald-500/25 whitespace-nowrap shrink-0 hidden md:inline-flex">
                {solvedCount} حل شده
              </span>
            )}

            {resolvedDuration && (
              <span
                dir="ltr"
                className="inline-flex items-center gap-1 text-[11px] font-mono text-text-muted shrink-0 hidden lg:inline-flex font-en"
              >
                <Clock className="w-3 h-3 text-text-muted" />
                <span>{resolvedDuration}</span>
              </span>
            )}
          </div>
        </div>

        {questions.length > 0 && (
          <button
            type="button"
            onClick={() => handleLaunch(0, questions[0])}
            className="bg-primary text-white px-4 py-2 rounded-lg text-sm font-medium hover:opacity-95 flex items-center justify-center gap-2 transition cursor-pointer shadow-2xs whitespace-nowrap shrink-0 self-stretch sm:self-auto"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>شروع از تمرین ۱</span>
          </button>
        )}
      </div>

      {/* Quick Filter Tabs & Search Toolbar */}
      <div className="p-3.5 sm:p-4 rounded-2xl ui-card shadow-2xs space-y-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {QUICK_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const count = tabCounts[tab.id];

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer select-none shrink-0 ${
                  isActive
                    ? "bg-primary text-white shadow-2xs border border-primary"
                    : "bg-surface text-text-muted hover:text-text-main border border-card-border"
                }`}
              >
                {tab.icon}
                <span className="whitespace-nowrap">{tab.labelFa}</span>
                <span
                  dir="ltr"
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-mono font-bold shrink-0 font-en ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-background text-text-main"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2.5 border-t border-card-border">
          <div className="flex-1 min-w-[200px] relative">
            <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو در متن یا عنوان سوال..."
              className="w-full pr-9 pl-8 py-2 text-xs sm:text-sm rounded-xl border border-card-border bg-surface text-text-main placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition shadow-2xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 p-0.5 text-text-muted hover:text-text-main rounded transition cursor-pointer"
                aria-label="پاک کردن جستجو"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="inline-flex p-1 bg-surface rounded-xl text-xs border border-card-border shrink-0 self-center sm:self-auto">
            {(
              [
                { key: "all", label: "همه سطوح" },
                { key: "Easy", label: "ساده" },
                { key: "Medium", label: "متوسط" },
                { key: "Hard", label: "سخت" },
              ] as const
            ).map((d) => (
              <button
                key={d.key}
                type="button"
                onClick={() => setDiffFilter(d.key)}
                className={`px-3 py-1.5 rounded-lg text-xs transition cursor-pointer select-none whitespace-nowrap ${
                  diffFilter === d.key
                    ? "bg-card shadow-2xs font-bold text-text-main"
                    : "text-text-muted hover:text-text-main"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Question Cards List */}
      {isLoading ? (
        <div className="p-12 text-center rounded-2xl ui-card border border-card-border space-y-3">
          <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs sm:text-sm text-text-muted">
            در حال بارگذاری سوالات و تمارین تسک…
          </p>
        </div>
      ) : filteredQuestions.length === 0 ? (
        <div className="p-12 text-center rounded-2xl ui-card border border-card-border space-y-3">
          <p className="text-sm font-bold text-text-main">
            {activeTab === "needs_improvement"
              ? "هیچ سوالی با نیاز به بهبود پیدا نشد. تمام تمارین حل شده نمره مطلوب دارند یا هنوز تلاشی ثبت نشده است."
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
            className="text-xs font-bold text-primary hover:opacity-80 cursor-pointer"
          >
            پاک کردن فیلترها و مشاهده تمام سوالات
          </button>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {paginatedQuestions.map((q, index) => {
              const actualIndex = questions.findIndex(
                (item) => item.id === q.id
              );
              const displayNumber =
                actualIndex >= 0
                  ? actualIndex + 1
                  : (currentPage - 1) * PAGE_SIZE + index + 1;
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

          {/* Dynamic Pagination Controller */}
          {totalPages > 1 && (
            <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <span className="text-text-muted">
                نمایش {(currentPage - 1) * PAGE_SIZE + 1} تا{" "}
                {Math.min(currentPage * PAGE_SIZE, filteredQuestions.length)} از{" "}
                {filteredQuestions.length} سوال
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => handlePageChange(currentPage - 1)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-card-border ui-card text-text-main font-bold text-xs disabled:opacity-40 disabled:cursor-not-allowed hover:bg-surface transition cursor-pointer shadow-2xs"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                  <span>قبلی</span>
                </button>

                <div className="flex items-center gap-1">
                  {pageNumbers.map((p, idx) =>
                    typeof p === "number" ? (
                      <button
                        key={p}
                        type="button"
                        onClick={() => handlePageChange(p)}
                        className={`w-8 h-8 rounded-lg text-xs font-mono font-bold transition flex items-center justify-center cursor-pointer font-en ${
                          currentPage === p
                            ? "bg-primary text-white shadow-2xs"
                            : "ui-card text-text-muted hover:text-text-main border border-card-border hover:bg-surface"
                        }`}
                      >
                        {p}
                      </button>
                    ) : (
                      <span
                        key={`ellipsis-${idx}`}
                        className="w-6 text-center text-text-muted"
                      >
                        …
                      </span>
                    )
                  )}
                </div>

                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() => handlePageChange(currentPage + 1)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-card-border ui-card text-text-main font-bold text-xs disabled:opacity-40 disabled:cursor-not-allowed hover:bg-surface transition cursor-pointer shadow-2xs"
                >
                  <span>بعدی</span>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}