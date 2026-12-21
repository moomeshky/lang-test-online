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
  ArrowUpDown,
  RotateCcw,
  LayoutGrid,
  Check,
} from "lucide-react";
import type { ExamQuestion } from "@/lib/questionsRepo";
import { resolveSourceType } from "@/lib/questionsRepo";
import {
  classifyCelpipQuestion,
  getCelpipCategoriesForTask,
  resolveCelpipCanonicalTask,
  resolveCelpipEmailTone,
  type CelpipTopicCategory,
} from "@/lib/celpipTopicCategories";
import { getSolvedQuestionIds } from "@/lib/solvedQuestions";
import {
  getLocalQuestionStatsMap,
  resetTaskQuestionStats,
  type QuestionAttemptStats,
} from "@/lib/submissionsRepo";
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
  const isPte = exam === "pte-core" ? true : exam === "pte";
  const isCelpip = exam.toLowerCase().includes("celpip");
  const resolvedTaskTitle = taskTitle
    ? taskTitle
    : taskTitleEn
    ? taskTitleEn
    : "تمرین";
  const displayTitle = taskTitleFa ? taskTitleFa : resolvedTaskTitle;
  const resolvedDuration = taskDuration
    ? taskDuration
    : officialTiming
    ? officialTiming
    : "";

  const PTE_ACRONYMS: Record<string, string> = {
    read_aloud: "RA",
    ra: "RA",
    repeat_sentence: "RS",
    rs: "RS",
    describe_image: "DI",
    di: "DI",
    respond_to_a_situation: "RTS",
    respond_situation: "RTS",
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
    const key = (taskId ? taskId : "").toLowerCase().trim();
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
    const targetQ = question
      ? question
      : questions[index]
      ? questions[index]
      : questions[0];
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
  const [scoreSort, setScoreSort] = useState<"default" | "high" | "low">(
    "default"
  );
  const [solvedSet, setSolvedSet] = useState<Set<string>>(new Set());
  const [localStatsMap, setLocalStatsMap] = useState<
    Record<string, QuestionAttemptStats>
  >({});

  const PAGE_SIZE = 15;
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [showTopicPanel, setShowTopicPanel] = useState<boolean>(false);
  const [selectedTopicId, setSelectedTopicId] = useState<string>("all");
  const isCelpipW1 = isCelpip && resolveCelpipCanonicalTask(skill, taskId) === "celpip_w1";
  const [emailToneFilter, sourceFilter, setEmailToneFilter] = useState<"all" | "formal" | "informal">("all");
  const [sourceFilter, setSourceFilter] = useState<"all" | "official" | "recall" | "original">("all");

  const publishedQuestions = useMemo(() => {
    return questions.filter((q) => (!q.status ? true : q.status === "published"));
  }, [questions]);

  useEffect(() => {
    setSelectedTopicId("all");
    setShowTopicPanel(false);
    setEmailToneFilter("all");
  }, [taskId, skill]);

  useEffect(() => {
    setCurrentPage(1);
  }, [taskId, searchQuery, activeTab, scoreSort, selectedTopicId, emailToneFilter, sourceFilter]);

  const { statsMap: remoteStatsMap, resetStatsMap } = useQuestionAttemptHistory(
    exam,
    skill,
    publishedQuestions
  );

  const syncLocalState = () => {
    setSolvedSet(getSolvedQuestionIds());
    setLocalStatsMap(getLocalQuestionStatsMap());
  };

  useEffect(() => {
    syncLocalState();
    if (typeof window !== "undefined") {
      window.addEventListener("question_stats_updated", syncLocalState);
      window.addEventListener("practice-submission-created", syncLocalState);
      window.addEventListener("focus", syncLocalState);
      return () => {
        window.removeEventListener("question_stats_updated", syncLocalState);
        window.removeEventListener("practice-submission-created", syncLocalState);
        window.removeEventListener("focus", syncLocalState);
      };
    }
  }, []);

  // ادغام هوشمند آمار دیتابیس و آمار فوری LocalStorage
  const mergedStatsMap = useMemo(() => {
    const combined: Record<string, QuestionAttemptStats> = {};
    publishedQuestions.forEach((q) => {
      const rem = remoteStatsMap[q.id];
      const loc = localStatsMap[q.id];
      if (loc || rem) {
        const attemptsCount = Math.max(
          loc?.attempts_count || 0,
          rem?.attempts_count || 0
        );
        const latestScore = loc?.latest_score ?? rem?.latest_score ?? null;
        const bestScore =
          loc?.best_score !== null &&
          loc?.best_score !== undefined &&
          rem?.best_score !== null &&
          rem?.best_score !== undefined
            ? Math.max(loc.best_score, rem.best_score)
            : loc?.best_score ?? rem?.best_score ?? latestScore ?? null;

        combined[q.id] = {
          ...(rem || {}),
          ...(loc || {}),
          attempts_count: attemptsCount,
          latest_score: latestScore,
          best_score: bestScore,
          benchmark_level: loc?.benchmark_level ?? rem?.benchmark_level ?? null,
          status: attemptsCount > 0 ? "completed" : "new",
          needs_improvement: Boolean(
            loc?.needs_improvement ?? rem?.needs_improvement
          ),
          last_attempted_at:
            loc?.last_attempted_at ?? rem?.last_attempted_at ?? null,
        };
      }
    });
    return combined;
  }, [remoteStatsMap, localStatsMap, publishedQuestions]);

  const tabCounts = useMemo(() => {
    const all = publishedQuestions.length;
    let high = 0;
    let unsolved = 0;
    let needsImprovement = 0;

    publishedQuestions.forEach((q) => {
      const isCoreP =
        isPte &&
        Boolean(
          q.is_prediction
            ? true
            : q.metadata?.is_prediction
            ? true
            : q.metadata?.is_core_p
        );
      if (isCoreP) high++;

      const stats = mergedStatsMap[q.id];
      const isAttempted =
        (stats && stats.attempts_count > 0) ? true : solvedSet.has(q.id);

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
  }, [publishedQuestions, mergedStatsMap, solvedSet, isPte]);

  const solvedCount = useMemo(() => {
    return publishedQuestions.filter((item) => {
      const stats = mergedStatsMap[item.id];
      return (stats && stats.attempts_count > 0) ? true : solvedSet.has(item.id);
    }).length;
  }, [publishedQuestions, mergedStatsMap, solvedSet]);

  const questionTopicMap = useMemo(() => {
    const map: Record<string, CelpipTopicCategory> = {};
    if (!isCelpip) return map;
    publishedQuestions.forEach((item) => {
      map[item.id] = classifyCelpipQuestion(item, skill, taskId);
    });
    return map;
  }, [isCelpip, publishedQuestions, skill, taskId]);

  const topicCategoryStats = useMemo(() => {
    if (!isCelpip) return [];
    const cats = getCelpipCategoriesForTask(skill, taskId);
    return cats
      .map((category) => {
        const items = publishedQuestions.filter(
          (item) => questionTopicMap[item.id]?.id === category.id
        );
        const solvedInCat = items.filter((item) => {
          const stats = mergedStatsMap[item.id];
          return (stats && stats.attempts_count > 0) ? true : solvedSet.has(item.id);
        }).length;
        return { category, count: items.length, solvedCount: solvedInCat };
      })
      .filter((entry) => entry.count > 0);
  }, [isCelpip, skill, taskId, publishedQuestions, questionTopicMap, mergedStatsMap, solvedSet]);

  const selectedTopicObj = useMemo(() => {
    if (!isCelpip || selectedTopicId === "all") return null;
    return topicCategoryStats.find((e) => e.category.id === selectedTopicId)?.category || null;
  }, [isCelpip, selectedTopicId, topicCategoryStats]);

  const emailToneCounts = useMemo(() => {
    if (!isCelpipW1) return { all: 0, formal: 0, informal: 0 };
    let formal = 0;
    let informal = 0;
    publishedQuestions.forEach((item) => {
      if (resolveCelpipEmailTone(item) === "informal") informal++;
      else formal++;
    });
    return { all: publishedQuestions.length, formal, informal };
  }, [isCelpipW1, publishedQuestions]);

  const filteredQuestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = publishedQuestions.filter((item) => {
      const stats = mergedStatsMap[item.id];
      const isSolved =
        (stats && stats.attempts_count > 0) ? true : solvedSet.has(item.id);
      const isCoreP =
        isPte &&
        Boolean(
          item.is_prediction
            ? true
            : item.metadata?.is_prediction
            ? true
            : item.metadata?.is_core_p
        );

      if (activeTab === "high_frequency") {
        if (!isPte ? true : !isCoreP) return false;
      }
      if (activeTab === "unsolved" && isSolved) {
        return false;
      }
      if (activeTab === "needs_improvement" && !stats?.needs_improvement) {
        return false;
      }

      if (
        isCelpip &&
        selectedTopicId !== "all" &&
        questionTopicMap[item.id]?.id !== selectedTopicId
      ) {
        return false;
      }

      if (
        isCelpipW1 &&
        emailToneFilter !== "all" &&
        resolveCelpipEmailTone(item) !== emailToneFilter
      ) {
        return false;
      }


      if (isCelpip && sourceFilter !== "all" && resolveSourceType(item) !== sourceFilter) {
        return false;
      }

      if (q) {
        const text = `${item.title ? item.title : ""} ${
          item.question_number ? item.question_number : ""
        } ${item.content?.prompt_text ? item.content.prompt_text : ""} ${
          item.content?.passage_text ? item.content.passage_text : ""
        }`.toLowerCase();
        if (!text.includes(q)) return false;
      }

      return true;
    });

    if (scoreSort !== "default") {
      return [...list].sort((a, b) => {
        const scoreA = mergedStatsMap[a.id]?.latest_score ?? -1;
        const scoreB = mergedStatsMap[b.id]?.latest_score ?? -1;
        return scoreSort === "high" ? scoreB - scoreA : scoreA - scoreB;
      });
    }

    return list;
  }, [
    publishedQuestions,
    searchQuery,
    activeTab,
    scoreSort,
    solvedSet,
    mergedStatsMap,
    isPte,
    isCelpip,
    isCelpipW1,
    emailToneFilter, sourceFilter,
    selectedTopicId,
    questionTopicMap,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / PAGE_SIZE));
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

  const handleResetPracStatus = () => {
    const ids = publishedQuestions.map((q) => q.id);
    resetTaskQuestionStats(ids);
    resetStatsMap(ids);
    setSolvedSet(getSolvedQuestionIds());
    setLocalStatsMap(getLocalQuestionStatsMap());
  };

  const toggleScoreSort = () => {
    setScoreSort((prev) =>
      prev === "default" ? "high" : prev === "high" ? "low" : "default"
    );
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
    { id: "all", labelFa: "همه سوالات (All)" },
    ...(isPte
      ? [
          {
            id: "high_frequency" as QuickFilterTab,
            labelFa: "پیش‌بینی Core P",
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
      className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5 pb-20"
      dir="rtl"
    >
      {/* ۱. هدر بالای تسک */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 p-4 rounded-xl border border-card-border bg-card shadow-2xs">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <Link
            href={backHref ? backHref : defaultBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-card-border bg-surface hover:bg-surface/80 text-text-main font-bold text-xs transition shrink-0"
            title="بازگشت به فهرست مهارت‌ها"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>بازگشت</span>
          </Link>

          <div className="h-4 w-px bg-card-border shrink-0 hidden sm:block" />

          <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
            {acronymTag && (
              <span
                dir="ltr"
                className="px-2.5 py-1 rounded-lg bg-primary text-white font-en font-extrabold text-xs shadow-2xs shrink-0"
              >
                {acronymTag}
              </span>
            )}
            <h1 className="text-sm sm:text-base font-extrabold text-text-main truncate">
              {displayTitle}
            </h1>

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
            className="bg-primary text-white px-4 py-2 rounded-lg text-xs sm:text-sm font-bold hover:opacity-95 flex items-center justify-center gap-2 transition cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>شروع از تمرین ۱</span>
          </button>
        )}
      </div>

      {/* ۲. نوار فیلترها و جستجو */}
      <div className="p-4 rounded-2xl ui-card shadow-2xs space-y-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {QUICK_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const count = tabCounts[tab.id];

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer select-none max-w-full ${
                  isActive
                    ? "bg-primary text-white shadow-2xs border border-primary"
                    : "bg-surface text-text-muted hover:text-text-main border border-card-border"
                }`}
              >
                {tab.icon}
                <span className="truncate">{tab.labelFa}</span>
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

          {isCelpip && topicCategoryStats.length > 0 && (
            <button
              type="button"
              onClick={() => setShowTopicPanel((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer select-none max-w-full border ${
                showTopicPanel || selectedTopicId !== "all"
                  ? "bg-indigo-600 text-white border-indigo-600 shadow-2xs"
                  : "bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-950/70"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {selectedTopicObj
                  ? `موضوع: ${selectedTopicObj.labelFa}`
                  : "دسته‌بندی موضوعی"}
              </span>
              <span
                dir="ltr"
                className={`px-1.5 py-0.5 rounded-full text-[11px] font-mono font-bold shrink-0 font-en ${
                  showTopicPanel || selectedTopicId !== "all"
                    ? "bg-white/20 text-white"
                    : "bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300"
                }`}
              >
                {topicCategoryStats.length}
              </span>
            </button>
          )}

          {isCelpip && (
            <div data-source-pills="true" className="inline-flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "official", label: "رسمی" },
                  { id: "recall", label: "تجربه قبلی" },
                  { id: "original", label: "تالیفی" },
                ] as const
              ).map((opt) => {
                const cnt = publishedQuestions.filter((q) => resolveSourceType(q) === opt.id).length;
                const active = sourceFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSourceFilter((prev) => (prev === opt.id ? "all" : opt.id))}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      active
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-2xs"
                        : "bg-emerald-50/70 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span
                      dir="ltr"
                      className={`px-1.5 py-0.5 rounded-full text-[11px] font-mono font-bold ${
                        active ? "bg-white/20 text-white" : "bg-white text-emerald-700"
                      }`}
                    >
                      {cnt}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

        </div>

        {isCelpipW1 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-bold text-text-muted">نوع ایمیل:</span>
            {(
              [
                { key: "all", label: "همه ایمیل‌ها", count: emailToneCounts.all },
                { key: "formal", label: "🏛️ ایمیل رسمی (Formal)", count: emailToneCounts.formal },
                { key: "informal", label: "💬 ایمیل غیررسمی (Informal)", count: emailToneCounts.informal },
              ] as const
            ).map((opt) => {
              const active = emailToneFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setEmailToneFilter(opt.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    active
                      ? opt.key === "informal"
                        ? "bg-fuchsia-600 text-white border-fuchsia-600 shadow-2xs"
                        : opt.key === "formal"
                        ? "bg-sky-600 text-white border-sky-600 shadow-2xs"
                        : "bg-primary text-white border-primary shadow-2xs"
                      : "bg-surface text-text-muted hover:text-text-main border-card-border"
                  }`}
                >
                  <span>{opt.label}</span>
                  <span
                    dir="ltr"
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      active ? "bg-white/20 text-white" : "bg-background text-text-main"
                    }`}
                  >
                    {opt.count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {isCelpip && showTopicPanel && topicCategoryStats.length > 0 && (
          <div className="p-3.5 rounded-xl bg-surface/80 border border-indigo-200/80 dark:border-indigo-900/70 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-text-main">
                <LayoutGrid className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>انتخاب دسته‌بندی موضوعی تمرین‌ها</span>
                <span className="text-[11px] font-normal text-text-muted hidden sm:inline">
                  — موضوع مورد نظر خود را انتخاب کنید تا فقط تمرین‌های مرتبط نمایش داده شوند
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowTopicPanel(false)}
                className="p-1 rounded-lg text-text-muted hover:text-text-main hover:bg-card transition cursor-pointer"
                aria-label="بستن پنل دسته‌بندی موضوعی"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedTopicId("all");
                }}
                className={`flex items-center justify-between gap-2 p-3 rounded-xl border text-right transition cursor-pointer ${
                  selectedTopicId === "all"
                    ? "border-indigo-600 bg-indigo-50/80 dark:bg-indigo-950/50 shadow-2xs"
                    : "border-card-border bg-card hover:border-indigo-300 dark:hover:border-indigo-700"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-text-main">
                    <span>📚</span>
                    <span className="truncate">همه موضوعات</span>
                  </div>
                  <div className="text-[11px] text-text-muted font-en mt-0.5 truncate" dir="ltr">
                    All Topics
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-surface text-text-main border border-card-border">
                    {publishedQuestions.length} تمرین
                  </span>
                  {selectedTopicId === "all" && (
                    <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  )}
                </div>
              </button>

              {topicCategoryStats.map(({ category, count, solvedCount: catSolved }) => {
                const isSelected = selectedTopicId === category.id;
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => {
                      setSelectedTopicId(category.id);
                    }}
                    className={`flex items-center justify-between gap-2 p-3 rounded-xl border text-right transition cursor-pointer ${
                      isSelected
                        ? "border-indigo-600 bg-indigo-50/80 dark:bg-indigo-950/50 shadow-2xs"
                        : "border-card-border bg-card hover:border-indigo-300 dark:hover:border-indigo-700"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-text-main">
                        <span>{category.emoji}</span>
                        <span className="truncate">{category.labelFa}</span>
                      </div>
                      <div className="text-[11px] text-text-muted font-en mt-0.5 truncate" dir="ltr">
                        {category.labelEn}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${category.accentClass}`}
                      >
                        {count} تمرین
                      </span>
                      {catSolved > 0 && (
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                          {catSolved} انجام‌شده
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2.5 border-t border-card-border">
          <div className="flex-1 min-w-[200px] relative">
            <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو بر اساس شماره (#101)، عنوان یا متن سوال..."
              className="w-full pr-9 pl-8 py-2 text-xs sm:text-sm rounded-xl border border-card-border bg-surface text-text-main placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition"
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

        </div>
      </div>

      {/* بنر نمایش دسته موضوعی انتخاب‌شده */}
      {isCelpip && selectedTopicObj && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs">
          <div className="flex items-center gap-2 font-bold text-indigo-900 dark:text-indigo-200">
            <span>{selectedTopicObj.emoji}</span>
            <span>دسته انتخاب‌شده: {selectedTopicObj.labelFa}</span>
            <span className="font-normal opacity-75 font-en" dir="ltr">
              ({selectedTopicObj.labelEn})
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSelectedTopicId("all")}
            className="text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
          >
            نمایش همه موضوعات ✕
          </button>
        </div>
      )}

      {/* ۳. جدول سوالات به سبک APEUni (با هدر Done X, Found Y Questions | My Score | Reset Prac Status) */}
      {isLoading ? (
        <div className="p-12 text-center rounded-2xl ui-card border border-card-border space-y-3">
          <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs sm:text-sm text-text-muted">
            در حال بارگذاری سوالات و تاریخچه تمرین…
          </p>
        </div>
      ) : filteredQuestions.length === 0 ? (
        <div className="p-12 text-center rounded-2xl ui-card border border-card-border space-y-3">
          <p className="text-sm font-bold text-text-main">
            {activeTab === "needs_improvement"
              ? "هیچ سوالی با نیاز به بهبود پیدا نشد."
              : activeTab === "unsolved"
              ? "آفرین! شما تمام سوالات این تسک را حداقل یک‌بار تمرین کرده‌اید."
              : "هیچ سوالی با این فیلترها پیدا نشد."}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setActiveTab("all");
              setSelectedTopicId("all");
              setEmailToneFilter("all");
            }}
            className="text-xs font-bold text-primary hover:opacity-80 cursor-pointer"
          >
            پاک کردن فیلترها و مشاهده تمام سوالات
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-card-border bg-card overflow-hidden shadow-2xs">
          {/* نوار هدر بالای لیست دقیقاً مشابه APEUni */}
          <div
            dir="ltr"
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-surface/60 border-b border-card-border text-xs font-en"
          >
            <div className="text-text-muted font-semibold">
              Done <strong className="text-primary">{solvedCount}</strong> , Found{" "}
              <strong className="text-text-main">
                {filteredQuestions.length}
              </strong>{" "}
              Questions
            </div>

            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={toggleScoreSort}
                className={`inline-flex items-center gap-1 font-bold transition cursor-pointer ${
                  scoreSort !== "default"
                    ? "text-primary"
                    : "text-text-muted hover:text-text-main"
                }`}
                title="مرتب‌سازی بر اساس نمره (My Score)"
              >
                <span>
                  My Score{" "}
                  {scoreSort === "high"
                    ? "↓"
                    : scoreSort === "low"
                    ? "↑"
                    : ""}
                </span>
                <ArrowUpDown className="w-3.5 h-3.5" />
              </button>

              {solvedCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetPracStatus}
                  className="inline-flex items-center gap-1 text-rose-500 hover:text-rose-600 font-semibold transition cursor-pointer"
                  title="ریست کردن شمارنده تمرین‌های این بخش"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Prac Status</span>
                </button>
              )}
            </div>
          </div>

          {/* ردیف‌های سوالات */}
          <div className="divide-y divide-card-border">
            {paginatedQuestions.map((q, index) => {
              const actualIndex = questions.findIndex(
                (item) => item.id === q.id
              );
              const rawQNum = q.question_number
                ? String(q.question_number).replace(/^#+/, "").trim()
                : "";
              const isCleanQNum = /^\d{1,6}$/.test(rawQNum);
              const displayNumber = isCleanQNum
                ? rawQNum
                : actualIndex >= 0
                ? actualIndex + 1
                : (currentPage - 1) * PAGE_SIZE + index + 1;
              const stats = mergedStatsMap[q.id];

              return (
                <TaskQuestionCard
                  key={q.id ? q.id : index}
                  exam={exam}
                  question={q}
                  index={actualIndex >= 0 ? actualIndex : index}
                  displayNumber={displayNumber}
                  stats={stats}
                  isSolvedFallback={solvedSet.has(q.id)}
                  topicBadge={isCelpip ? questionTopicMap[q.id]?.labelFa : undefined}
                  topicAccentClass={isCelpip ? questionTopicMap[q.id]?.accentClass : undefined}
                  emailTone={isCelpipW1 ? resolveCelpipEmailTone(q) : undefined}
                  onLaunch={(idx, targetQ) => handleLaunch(idx, targetQ)}
                />
              );
            })}
          </div>

          {/* صفحه‌بندی (Pagination) */}
          {totalPages > 1 && (
            <div className="p-4 bg-surface/30 border-t border-card-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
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
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-card-border bg-card text-text-main font-bold text-xs disabled:opacity-40 cursor-pointer"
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
                            : "bg-card text-text-muted hover:text-text-main border border-card-border"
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
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-card-border bg-card text-text-main font-bold text-xs disabled:opacity-40 cursor-pointer"
                >
                  <span>بعدی</span>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}