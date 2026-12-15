"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Circle, ArrowLeft, Flame, Search, X, RotateCw } from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import ExamTaskBar from "@/components/practice/ExamTaskBar";
import { getSolvedQuestionIds } from "@/lib/solvedQuestions";
import { useQuestionAttemptHistory } from "@/hooks/useQuestionAttemptHistory";
import { useQuestions } from "@/hooks/useQuestions";
import { buildCelpipQuestionHref, resolveCelpipTaskParam } from "@/lib/celpipRouteHelper";
import {
  EXAM_LABEL,
  SKILL_LABEL,
  getTasks,
  isExamKey,
  isSkillKey,
  canonicalExamKey,
  loadAllQuestions,
  fetchRemoteTaskCounts,
  deleteQuestion,
  examTypeFromKey,
  getSkillMeta,
  getLastSupabaseError,
  normTaskCode,
  type ExamKey,
  type ExamQuestion,
} from "@/lib/questionsRepo";

const DIFF_STYLE = {
  Easy: "bg-emerald-50 text-emerald-700 border-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
  Medium:
    "bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  Hard: "bg-rose-50 text-rose-700 border-rose-100 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
} as const;

function HubInner() {
  const params = useParams<{ exam: string; skill: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const { setActiveExam, setActiveLanguage, practiceMode } = usePlatform();

  const examParam = params?.exam ?? "";
  const skillParam = params?.skill ?? "";
  const normExam = canonicalExamKey(examParam) || examParam;
  const isPteExam = normExam === "pte";
  const valid = isExamKey(examParam) && isSkillKey(skillParam);

  const [query, setQuery] = useState("");
  const [onlyCoreP, setOnlyCoreP] = useState(false);
  const [diffFilter, setDiffFilter] = useState<"all" | "Easy" | "Medium" | "Hard">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "solved" | "unsolved">("all");
  const [solvedSet, setSolvedSet] = useState<Set<string>>(new Set());
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [liveTaskCounts, setLiveTaskCounts] = useState<Record<string, number>>({});
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!valid || !normExam) return;
    let alive = true;
    fetchRemoteTaskCounts(normExam).then((counts) => {
      if (alive && counts && Object.keys(counts).length > 0) {
        setLiveTaskCounts(counts);
      }
    });
    return () => {
      alive = false;
    };
  }, [valid, normExam]);

  useEffect(() => {
    setSolvedSet(getSolvedQuestionIds());
  }, []);

  // Pagination & Load More: batches of 20 items per requirement
  const DEFAULT_PAGE_SIZE = 20;
  const [visibleCount, setVisibleCount] = useState<number>(DEFAULT_PAGE_SIZE);
  const [copiedSql, setCopiedSql] = useState(false);

  useEffect(() => {
    if (!isMounted) return;
    if (!valid) {
      router.replace("/dashboard");
      return;
    }
    setActiveExam(examTypeFromKey(normExam as any));
    setActiveLanguage(normExam === "tcf" || normExam === "tef" ? "fr" : "en");
  }, [isMounted, valid, normExam, router, setActiveExam, setActiveLanguage]);

  const tasks = useMemo(
    () => (valid ? getTasks(normExam as any, skillParam as any) : []),
    [valid, normExam, skillParam]
  );

  const taskParam = search.get("task");
  const activeTask =
    tasks.find((t) => t.code === taskParam)?.code ?? tasks[0]?.code ?? "";

  // Client-Side Query Caching with 15-minute staleTime and lightweight column projection
  // Navigating back and forth between tasks does NOT re-query exam_questions repeatedly.
  const {
    questions: all,
    isLoading: loading,
    isFetching,
    isFromCache,
    dbError,
    refetch: fetchQuestions,
  } = useQuestions({
    exam: normExam,
    skill: skillParam,
    task: activeTask,
    pageSize: DEFAULT_PAGE_SIZE,
    staleTime: 1000 * 60 * 15, // 15 minutes
    columns: "catalog",
    enabled: valid,
  });

  // Reset pagination when task, search, or filters change
  useEffect(() => {
    setVisibleCount(DEFAULT_PAGE_SIZE);
  }, [activeTask, query, onlyCoreP, diffFilter, statusFilter]);

  // Scoped by Exam and Skill (normalized to prevent casing / hyphen mismatch)
  const scoped = useMemo(
    () =>
      valid
        ? all.filter(
          (q) =>
            normTaskCode(q.exam_type) === normTaskCode(normExam) &&
            normTaskCode(q.skill) === normTaskCode(skillParam)
        )
        : [],
    [all, valid, normExam, skillParam]
  );

  // Precomputed question counts per task code for O(1) selector pill lookups
  const taskCountsMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const t of tasks) {
      const codeNorm = normTaskCode(t.code);
      const localCount = scoped.filter(
        (q) => normTaskCode(q.task_code) === codeNorm
      ).length;
      const remoteCount =
        liveTaskCounts[t.code] ??
        liveTaskCounts[t.code.toLowerCase()] ??
        liveTaskCounts[codeNorm] ??
        0;
      map[t.code] = Math.max(localCount, remoteCount);
    }
    return map;
  }, [tasks, scoped, liveTaskCounts]);

  // Filtered by Active Task, Query, Prediction (PTE only), and Difficulty
  const list = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const isPte = isPteExam;

    return scoped.filter((q) => {
      // 0. Strictly filter: Quarantined & archived questions must NEVER be shown to candidates
      if (q.status && q.status !== "published") return false;

      // 1. Task Code match (flexible for tcf_ee1 vs tcf-ee1)
      if (normTaskCode(q.task_code) !== normTaskCode(activeTask)) return false;

      // 2. Prediction filter (ONLY for PTE Core, never hides CELPIP/TCF/TEF)
      if (isPte && onlyCoreP && !q.is_prediction) return false;

      // 3. Difficulty filter (default 'all' never hides questions)
      if (diffFilter !== "all" && q.difficulty !== diffFilter) return false;

      // 3.1. Status filter (solved vs unsolved)
      const isSolved = solvedSet.has(q.id);
      if (statusFilter === "solved" && !isSolved) return false;
      if (statusFilter === "unsolved" && isSolved) return false;

      // 4. Search Query match
      if (needle) {
        const haystack = `${q.title || ""} ${q.question_number || ""} ${q.id || ""}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }

      return true;
    });
  }, [scoped, activeTask, onlyCoreP, diffFilter, query, examParam]);

  // Slice visible questions according to pagination
  const visibleList = useMemo(() => {
    return list.slice(0, visibleCount);
  }, [list, visibleCount]);

  const { statsMap } = useQuestionAttemptHistory(
    examParam,
    skillParam,
    visibleList
  );

  const handleDelete = async (e: React.MouseEvent, id: string, title: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (
      typeof window !== "undefined" &&
      !window.confirm(`آیا از حذف دائمی سوال «${title}» مطمئن هستید؟`)
    ) {
      return;
    }
    setDeletingId(id);
    await deleteQuestion(id);
    await fetchQuestions(true);
    setDeletingId(null);
  };

  const handleCopySql = () => {
    const sql = `GRANT USAGE ON SCHEMA public TO anon, authenticated;\nGRANT ALL ON TABLE public.exam_questions TO anon, authenticated;\nGRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(sql);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 3000);
    }
  };

  if (!valid) return null;

  const basePath = `/practice/${examParam}/${skillParam}`;
  const addHref = `/admin/import?exam=${examParam}&skill=${skillParam}&task=${activeTask}`;
  const skillMeta = valid ? getSkillMeta(skillParam, normExam as ExamKey) : null;

  return (
    <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Compact Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
            <span dir="ltr" className="font-extrabold text-slate-900 dark:text-white">
              {EXAM_LABEL[normExam as ExamKey]}
            </span>
            <span className="text-slate-400">·</span>
            <span dir="ltr" className="font-extrabold text-indigo-600 dark:text-indigo-400">
              {skillMeta?.title ?? SKILL_LABEL[skillParam].en}
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {skillMeta?.subFa ?? SKILL_LABEL[skillParam].fa} — تسک مورد نظر را از برچسب‌های زیر انتخاب کنید.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={addHref}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition"
          >
            + افزودن سوال
          </Link>
        </div>
      </header>

      {/* Supabase Permissions Helper Banner (Rendered if permission denied error occurs) */}
      {dbError && dbError.code === "42501" && (
        <div
          dir="rtl"
          className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs sm:text-sm space-y-2.5 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <span>⚠️</span>
              <span>دسترسی مستقیم Supabase مسدود است (کد خطا: 42501 - Permission Denied)</span>
            </span>
            <button
              type="button"
              onClick={() => fetchQuestions(true)}
              className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer transition shadow-2xs"
            >
              🔄 تلاش مجدد برای لود ۷۷ سوال
            </button>
          </div>
          <p className="text-amber-800 dark:text-amber-300 leading-relaxed text-xs">
            برای لود شدن آنی تمامی ۷۷ سوال وارد شده در جدول <code className="font-mono font-bold bg-amber-100 dark:bg-amber-900/50 px-1 py-0.5 rounded">exam_questions</code>، دستور زیر را یک‌بار در داشبورد Supabase خود (بخش SQL Editor) اجرا کنید:
          </p>
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 font-mono text-[11px] sm:text-xs text-slate-800 dark:text-slate-200 overflow-x-auto gap-3">
            <code dir="ltr">GRANT ALL ON TABLE public.exam_questions TO anon, authenticated;</code>
            <button
              type="button"
              onClick={handleCopySql}
              className="shrink-0 px-2.5 py-1 rounded-md bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 font-sans font-bold text-xs hover:bg-amber-200 transition cursor-pointer"
            >
              {copiedSql ? "✓ کپی شد!" : "📋 کپی دستور SQL"}
            </button>
          </div>
        </div>
      )}

      {/* Single-Row Unified Centralized Task Navigation Bar */}
      <ExamTaskBar
        items={tasks}
        activeId={activeTask}
        basePath={basePath}
        counts={taskCountsMap}
        loading={loading}
      />

      {/* Search + Filter Bar */}
      <section className="space-y-4">
        <div className="flex flex-wrap md:flex-nowrap items-center justify-between gap-3">
          {/* Search Input with Integrated Icon and Clear Button */}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجو در عنوان یا شماره سوال..."
              className="w-full pr-9 pl-8 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-primary transition shadow-2xs"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded transition cursor-pointer"
                aria-label="پاک کردن جستجو"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter Controls Group */}
          <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
            {/* Difficulty Segmented Control */}
            <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs border border-slate-200/60 dark:border-slate-700/60 shrink-0">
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
                  className={`px-2.5 py-1 rounded-md text-xs transition cursor-pointer select-none ${
                    diffFilter === d.key
                      ? "bg-primary text-white shadow-xs font-semibold"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            {/* Status Segmented Control */}
            <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs border border-slate-200/60 dark:border-slate-700/60 shrink-0">
              {(
                [
                  { key: "all", label: "همه" },
                  { key: "unsolved", label: "حل‌نشده" },
                  { key: "solved", label: "حل‌شده" },
                ] as const
              ).map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setStatusFilter(s.key)}
                  className={`px-2.5 py-1 rounded-md text-xs transition cursor-pointer select-none ${
                    statusFilter === s.key
                      ? "bg-primary text-white shadow-xs font-semibold"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* Core P Filter (Strictly and Exclusively for PTE Core) */}
            {isPteExam && (
              <button
                type="button"
                onClick={() => setOnlyCoreP((p) => !p)}
                title="فقط سوالات پیش‌بینی ماه Core P"
                className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition ${
                  onlyCoreP
                    ? "bg-amber-500 border-amber-500 text-white shadow-xs"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-amber-400"
                }`}
              >
                <span>🔥 پیش‌بینی</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                    onlyCoreP
                      ? "bg-white/25 text-white"
                      : "bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300"
                  }`}
                >
                  {
                    scoped.filter(
                      (q) =>
                        normTaskCode(q.task_code) ===
                          normTaskCode(activeTask) && q.is_prediction
                    ).length
                  }
                </span>
              </button>
            )}

            {/* Refresh from Database Button */}
            <button
              type="button"
              onClick={() => fetchQuestions(true)}
              disabled={loading}
              title="به‌روزرسانی سوالات از دیتابیس Supabase"
              className="shrink-0 p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer disabled:opacity-50"
              aria-label="به‌روزرسانی سوالات"
            >
              <RotateCw
                className={`w-3.5 h-3.5 ${loading ? "animate-spin text-indigo-500" : ""}`}
              />
            </button>
          </div>
        </div>

        {/* Question Counter Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
          <div className="flex items-center gap-2">
            <span>
              {loading
                ? "در حال بارگذاری سوالات…"
                : `نمایش ${visibleList.length} از مجموع ${list.length} سوال موجود`}
            </span>
            {list.length > 0 && (
              <span className="whitespace-nowrap shrink-0 px-2 py-0.5 rounded-full bg-surface text-primary dark:text-[var(--theme-accent)] font-bold text-[11px] border border-accent/20" dir="rtl">
                {list.length} تمرین در دسترس
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {list.length > 0 && (
              <Link
                href={
                  normExam === "celpip"
                    ? `/practice/celpip/${skillParam}/${resolveCelpipTaskParam(activeTask, skillParam as any).taskNum}?mode=${practiceMode}`
                    : `${basePath}/${encodeURIComponent(activeTask)}?mode=${practiceMode}`
                }
                aria-label="Launch Practice"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary hover:opacity-90 text-white font-bold text-xs shadow-xs transition"
              >
                <span>Launch Practice • مشاهده فهرست تمرین‌ها ({list.length} سوال)</span>
                <span>←</span>
              </Link>
            )}
            {list.length > DEFAULT_PAGE_SIZE && (
              <button
                type="button"
                onClick={() =>
                  setVisibleCount((prev) =>
                    prev >= list.length ? DEFAULT_PAGE_SIZE : list.length
                  )
                }
                className="text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                {visibleCount >= list.length ? "نمایش محدود" : "نمایش تمام سوالات"}
              </button>
            )}
          </div>
        </div>

        {/* Question List */}
        {loading && all.length === 0 ? (
          <div className="ui-card dark:!bg-slate-900 dark:!border-slate-800 text-center py-12 text-sm text-slate-500">
            <span className="inline-block animate-spin text-xl mb-2">🔄</span>
            <p>در حال دریافت سوالات از دیتابیس…</p>
          </div>
        ) : list.length === 0 ? (
          <div className="ui-card dark:!bg-slate-900 dark:!border-slate-800 text-center text-sm text-slate-500 space-y-3 py-10">
            <p>سوالی برای این تسک پیدا نشد.</p>
            <Link href={addHref} className="text-indigo-600 font-semibold inline-block">
              + افزودن سوال جدید
            </Link>
          </div>
        ) : (
          <ul className="space-y-3">
            {visibleList.map((q) => {
              const isSolved = solvedSet.has(q.id);
              const isHighFreq = q.is_prediction || q.frequency === "High" || q.frequency === "high";

              return (
                <li key={q.id}>
                  <div className="ui-card dark:!bg-slate-900 dark:!border-slate-800 !p-4 flex flex-wrap items-center justify-between gap-3 hover:border-indigo-400 transition shadow-2xs">
                    <Link
                      href={
                        normExam === "celpip"
                          ? buildCelpipQuestionHref(skillParam as any, q.task_code || activeTask, q.id, practiceMode)
                          : `${basePath}/${encodeURIComponent(q.id)}?mode=${practiceMode}`
                      }
                      className="ltr-box flex items-center gap-3 min-w-0 flex-1 group"
                    >
                      <span className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-mono shrink-0">
                        {q.question_number || "#"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="font-semibold text-sm sm:text-base text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate block">
                          {q.title}
                        </span>
                        {q.content?.prompt_text && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xl">
                            {q.content.prompt_text}
                          </p>
                        )}
                      </div>
                    </Link>

                    <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
                      {/* Solved Status Badge & Attempt Count */}
                      {(() => {
                        const stats = statsMap[q.id];
                        const attemptsCount = stats ? stats.attempts_count : isSolved ? 1 : 0;
                        const bestScore = stats?.benchmark_level || stats?.best_score;

                        if (attemptsCount > 0) {
                          return (
                            <>
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold text-xs border border-emerald-200 dark:border-emerald-800">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>انجام شده ({attemptsCount} بار)</span>
                              </span>
                              {bestScore && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold text-[11px] border border-indigo-200 dark:border-indigo-800">
                                  <span>بهترین نمره:</span>
                                  <span className="font-mono">{bestScore}</span>
                                </span>
                              )}
                            </>
                          );
                        }

                        return (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-medium text-xs">
                            <Circle className="w-3 h-3 text-slate-400" />
                            <span>هنوز تمرین نشده</span>
                          </span>
                        );
                      })()}

                      {/* Core P Prediction Badge (Strictly for PTE Core) */}
                      {isPteExam && q.is_prediction && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 font-bold text-xs border border-orange-200 dark:border-orange-800">
                          <Flame className="w-3 h-3 text-orange-500 fill-orange-500" />
                          <span>Core P</span>
                        </span>
                      )}

                      {/* Difficulty Badge */}
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          DIFF_STYLE[q.difficulty] ?? DIFF_STYLE.Medium
                        }`}
                      >
                        {q.difficulty || "Medium"}
                      </span>

                      {/* Explicit Practice Launcher Button */}
                      {(() => {
                        const stats = statsMap[q.id];
                        const attemptsCount = stats ? stats.attempts_count : isSolved ? 1 : 0;

                        return (
                          <Link
                            href={
                              normExam === "celpip"
                                ? buildCelpipQuestionHref(skillParam as any, q.task_code || activeTask, q.id, practiceMode)
                                : `${basePath}/${encodeURIComponent(q.id)}?mode=${practiceMode}`
                            }
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl font-bold text-xs shadow-xs transition ${
                              attemptsCount > 0
                                ? "bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-600 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                                : "bg-indigo-600 hover:bg-indigo-700 text-white"
                            }`}
                          >
                            <span>{attemptsCount > 0 ? "تمرین مجدد" : "شروع تمرین"}</span>
                            <ArrowLeft className="w-3 h-3" />
                          </Link>
                        );
                      })()}

                      {/* Delete Button */}
                      <button
                        type="button"
                        disabled={deletingId === q.id}
                        onClick={(e) => handleDelete(e, q.id, q.title)}
                        title="حذف سوال (Delete)"
                        className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/40 hover:bg-rose-600 hover:text-white text-rose-600 dark:text-rose-300 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                      >
                        {deletingId === q.id ? "…" : "🗑"}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Clean "Load More" Pagination Bar */}
        {list.length > visibleCount && (
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + DEFAULT_PAGE_SIZE)}
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs sm:text-sm font-bold shadow-xs hover:shadow-sm transition cursor-pointer flex items-center justify-center gap-2"
            >
              <span>نمایش بیشتر (+{Math.min(DEFAULT_PAGE_SIZE, list.length - visibleCount)} سوال دیگر)</span>
              <span>↓</span>
            </button>
            <button
              type="button"
              onClick={() => setVisibleCount(list.length)}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/60 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-bold transition cursor-pointer"
            >
              نمایش همه ({list.length} سوال)
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

export default function PracticeHubPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">…</div>}>
      <HubInner />
    </Suspense>
  );
}
