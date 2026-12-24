"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Circle, ArrowLeft, Flame, Search, X, RotateCw, AlertTriangle } from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import ExamTaskBar from "@/components/practice/ExamTaskBar";
import { getSolvedQuestionIds } from "@/lib/solvedQuestions";
import { useQuestionAttemptHistory } from "@/hooks/useQuestionAttemptHistory";
import { useQuestions } from "@/hooks/useQuestions";
import { buildCelpipQuestionHref, resolveCelpipTaskParam } from "@/lib/celpipRouteHelper";
import { checkIsAdmin } from "@/lib/adminAuth";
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
  resolveSourceType,
  type ExamKey,
  type ExamQuestion,
} from "@/lib/questionsRepo";


const CELPIP_SPEAKING_TASK_META: Record<
  string,
  { num: number; shortLabel: string; officialName: string; faName: string; timing: string; badgeClass: string }
> = {
  celpip_s1: {
    num: 1,
    shortLabel: "Task 1",
    officialName: "Giving Advice",
    faName: "مشاوره",
    timing: "30s prep / 90s speak",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
  },
  celpip_s2: {
    num: 2,
    shortLabel: "Task 2",
    officialName: "Personal Experience",
    faName: "تجربه شخصی",
    timing: "30s prep / 60s speak",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
  },
  celpip_s3: {
    num: 3,
    shortLabel: "Task 3",
    officialName: "Describing a Scene",
    faName: "توصیف تصویر",
    timing: "30s prep / 60s speak",
    badgeClass: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800",
  },
  celpip_s4: {
    num: 4,
    shortLabel: "Task 4",
    officialName: "Making Predictions",
    faName: "پیش‌بینی",
    timing: "30s prep / 60s speak",
    badgeClass: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200 dark:bg-fuchsia-950/60 dark:text-fuchsia-300 dark:border-fuchsia-800",
  },
  celpip_s5: {
    num: 5,
    shortLabel: "Task 5",
    officialName: "Comparing & Persuading",
    faName: "مقایسه و متقاعدسازی",
    timing: "60s + 60s / 60s",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  },
  celpip_s6: {
    num: 6,
    shortLabel: "Task 6",
    officialName: "Difficult Situation",
    faName: "شرایط دشوار",
    timing: "60s prep / 60s speak",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
  },
  celpip_s7: {
    num: 7,
    shortLabel: "Task 7",
    officialName: "Expressing Opinions",
    faName: "بیان نظر",
    timing: "30s prep / 90s speak",
    badgeClass: "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800",
  },
  celpip_s8: {
    num: 8,
    shortLabel: "Task 8",
    officialName: "Unusual Situation",
    faName: "موقعیت غیرمعمول",
    timing: "30s prep / 60s speak",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
  },
};

function getCelpipSpeakingMeta(taskCode?: string) {
  if (!taskCode) return null;
  const norm = normTaskCode(taskCode);
  for (const [k, meta] of Object.entries(CELPIP_SPEAKING_TASK_META)) {
    if (normTaskCode(k) === norm) return meta;
  }
  const m = norm.match(/s([1-8])$/i);
  if (m) return CELPIP_SPEAKING_TASK_META[`celpip_s${m[1]}`] ?? null;
  return null;
}

function formatDisplayTitle(rawTitle: string, taskTitle?: string): string {
  const title = (rawTitle || "").trim();
  if (!title) return "";
  const candidates = [
    taskTitle,
    "Giving Advice",
    "Advice",
    "Personal Experience",
    "Describe a Scene",
    "Describing a Scene",
    "Predictions",
    "Making Predictions",
    "Comparing & Persuading",
    "Comparing and Persuading",
    "Comparing",
    "Dealing with a Difficult Situation",
    "Difficult Situation",
    "Expressing Opinions",
    "Describe an Unusual Situation",
    "Unusual Situation",
    "Read Aloud",
    "Repeat Sentence",
    "Describe Image",
    "Respond to a Situation",
    "Answer Short Question",
    "Summarize Written Text",
    "Write Email",
    "Writing an Email",
    "Email",
    "Responding to Survey",
    "Survey",
    "Reading Correspondence",
    "Reading to Apply a Diagram",
    "Reading for Information",
    "Reading for Viewpoints",
    "Problem Solving",
    "Daily Life Conversation",
    "Listening for Information",
    "Listening to a News Item",
    "Discussion / Video Scenario",
    "Listening to Viewpoints",
    "Summarize Spoken Text",
    "Re-order Paragraphs",
    "Select Missing Word",
    "Highlight Incorrect Words",
    "Write from Dictation",
    "Fill in the Blanks",
  ].filter(Boolean) as string[];

  // Strip optional leading "#1", "#12 -", "Task 1:", "Speaking Task 1:", etc.
  let cleaned = title
    .replace(/^#\d+\s*(?:[:\-–—·]\s*)?/i, "")
    .replace(/^(?:(?:Speaking|Writing|Reading|Listening)\s+)?(?:Task|Part)\s+\d+\s*[:\-–—·]\s*/i, "")
    .trim();

  // Strip category/task prefix (loop once more in case of stacked prefixes like "#1 Task 1: Advice: ...")
  for (let pass = 0; pass < 2; pass++) {
    let changed = false;
    for (const prefix of candidates) {
      const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`^${escaped}\\s*[:\\-–—·]\\s*`, "i");
      if (re.test(cleaned)) {
        const stripped = cleaned.replace(re, "").trim();
        if (stripped.length >= 3) {
          cleaned = stripped;
          changed = true;
          break;
        }
      }
    }
    if (!changed) break;
  }

  return cleaned || title;
}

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
  const [sourceFilter, setSourceFilter] = useState<"all" | "official" | "recall" | "original">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "unsolved" | "needs_improvement">("all");
  const [solvedSet, setSolvedSet] = useState<Set<string>>(new Set());
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [liveTaskCounts, setLiveTaskCounts] = useState<Record<string, number>>({});
  const [isMounted, setIsMounted] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    let active = true;
    checkIsAdmin().then((res) => {
      if (active) setIsAdmin(res.isAdmin);
    });
    return () => {
      active = false;
    };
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

  const isCelpipSpeaking = normExam === "celpip" && skillParam === "speaking";
  const taskParam = search.get("task");
  const activeTask = isCelpipSpeaking
    ? taskParam === "all" || !taskParam
      ? "all"
      : tasks.find((t) => normTaskCode(t.code) === normTaskCode(taskParam))?.code ?? "all"
    : tasks.find((t) => t.code === taskParam)?.code ?? tasks[0]?.code ?? "";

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
    task: activeTask === "all" ? "" : activeTask,
    pageSize: DEFAULT_PAGE_SIZE,
    staleTime: 1000 * 60 * 15, // 15 minutes
    columns: "catalog",
    enabled: valid,
  });

  // Reset pagination when task, search, or filters change
  useEffect(() => {
    setVisibleCount(DEFAULT_PAGE_SIZE);
  }, [activeTask, query, sourceFilter, statusFilter]);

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

  const resolveItemSource = useCallback(
    (q: ExamQuestion): "official" | "recall" | "original" => {
      if (isPteExam) {
        const explicit =
          q.content?.source_type ?? q.metadata?.source_type ?? q.source_type;
        if (explicit === "original") return "original";
        const isCoreP = Boolean(
          q.is_prediction ||
            q.metadata?.is_prediction ||
            q.metadata?.is_core_p ||
            explicit === "recall"
        );
        return isCoreP ? "recall" : "official";
      }
      return resolveSourceType(q);
    },
    [isPteExam]
  );

  const taskScopedItems = useMemo(() => {
    return scoped.filter((q) => {
      if (q.status && q.status !== "published") return false;
      if (activeTask !== "all" && normTaskCode(q.task_code) !== normTaskCode(activeTask)) return false;
      return true;
    });
  }, [scoped, activeTask]);

  const { statsMap } = useQuestionAttemptHistory(
    examParam,
    skillParam,
    taskScopedItems
  );

  // Filtered by Active Task (or round-robin across Tasks 1-8 when "all"), Query, Source, and Status
  const list = useMemo(() => {
    const needle = query.trim().toLowerCase();

    const filtered = taskScopedItems.filter((q) => {
      // 1. Source filter (CELPIP & PTE Core)
      if ((normExam === "celpip" || isPteExam) && sourceFilter !== "all") {
        if (resolveItemSource(q) !== sourceFilter) return false;
      }

      // 2. Status filter
      const st = statsMap[q.id];
      const isSolved = (st && st.attempts_count > 0) || solvedSet.has(q.id);
      if (statusFilter === "unsolved" && isSolved) return false;
      if (statusFilter === "needs_improvement" && !st?.needs_improvement) return false;

      // 3. Search Query match
      if (needle) {
        const meta = getCelpipSpeakingMeta(q.task_code);
        const haystack = `${q.title || ""} ${q.question_number || ""} ${q.id || ""} ${meta?.officialName || ""} ${meta?.shortLabel || ""}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }

      return true;
    });

    // When showing "همه تسک‌ها" on CELPIP Speaking, interleave round-robin across Tasks 1–8
    // so the user immediately sees all 8 official task types instead of only Task 1 ("Advice: ...")
    if (isCelpipSpeaking && activeTask === "all") {
      const buckets = new Map<string, ExamQuestion[]>();
      for (const t of tasks) {
        buckets.set(normTaskCode(t.code), []);
      }
      const extras: ExamQuestion[] = [];
      for (const q of filtered) {
        const key = normTaskCode(q.task_code);
        const bucket = buckets.get(key);
        if (bucket) bucket.push(q);
        else extras.push(q);
      }
      const interleaved: ExamQuestion[] = [];
      const bucketList = Array.from(buckets.values());
      let maxLen = 0;
      for (const b of bucketList) if (b.length > maxLen) maxLen = b.length;
      for (let i = 0; i < maxLen; i++) {
        for (const b of bucketList) {
          if (i < b.length) interleaved.push(b[i]);
        }
      }
      return [...interleaved, ...extras];
    }

    return filtered;
  }, [taskScopedItems, normExam, isPteExam, sourceFilter, resolveItemSource, statusFilter, statsMap, solvedSet, query, isCelpipSpeaking, tasks]);

  // Slice visible questions according to pagination
  const visibleList = useMemo(() => {
    return list.slice(0, visibleCount);
  }, [list, visibleCount]);

  const handleDelete = async (e: React.MouseEvent, id: string, title: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAdmin) return;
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

  if (!valid) return null;

  const basePath = `/practice/${examParam}/${skillParam}`;
  const addHref = `/admin/import?exam=${examParam}&skill=${skillParam}&task=${activeTask}`;
  const skillMeta = valid ? getSkillMeta(skillParam, normExam as ExamKey) : null;

  return (
    <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Compact Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 dir="ltr" className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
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

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={addHref}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition"
            >
              + افزودن سوال
            </Link>
          </div>
        )}
      </header>

      {/* Safe Database Permissions Error Banner (no unsafe SQL hints exposed) */}
      {isAdmin && dbError && dbError.code === "42501" && (
        <div
          dir="rtl"
          className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs sm:text-sm space-y-2 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <span>⚠️</span>
              <span>دسترسی به جدول سوالات با خطای سطح دسترسی (42501) مواجه شد</span>
            </span>
            <button
              type="button"
              onClick={() => fetchQuestions(true)}
              className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer transition shadow-2xs"
            >
              🔄 تلاش مجدد
            </button>
          </div>
          <p className="text-amber-800 dark:text-amber-300 leading-relaxed text-xs">
            لطفاً سیاست‌های RLS جدول <code className="font-mono font-bold bg-amber-100 dark:bg-amber-900/50 px-1 py-0.5 rounded">exam_questions</code> را در پنل Supabase بررسی کنید (فقط مجوز <code className="font-mono font-bold">SELECT</code> باید برای کاربران عمومی باز باشد).
          </p>
        </div>
      )}

      {/* Task Filter Bar: Uniform Pills with "همه تسک‌ها" + Task 1..8 for CELPIP Speaking */}
      {isCelpipSpeaking ? (
        <div
          dir="rtl"
          className="rounded-2xl border border-card-border bg-card/80 p-3 space-y-3 shadow-2xs"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={basePath}
              prefetch={false}
              className={`h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 border transition cursor-pointer whitespace-nowrap ${
                activeTask === "all"
                  ? "bg-primary text-white border-primary shadow-xs"
                  : "bg-surface text-text-main border-card-border hover:border-primary/40"
              }`}
            >
              <span>همه تسک‌ها</span>
              <span
                dir="ltr"
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                  activeTask === "all"
                    ? "bg-white/20 text-white"
                    : "bg-card text-text-muted border border-card-border"
                }`}
              >
                {Object.values(taskCountsMap).reduce((a, b) => a + b, 0)}
              </span>
            </Link>

            {tasks.map((t) => {
              const meta = getCelpipSpeakingMeta(t.code);
              const isActive = normTaskCode(activeTask) === normTaskCode(t.code);
              const count = taskCountsMap[t.code] ?? 0;
              return (
                <Link
                  key={t.code}
                  href={`${basePath}?task=${encodeURIComponent(t.code)}`}
                  prefetch={false}
                  title={meta ? `${meta.shortLabel}: ${meta.officialName} (${meta.timing})` : t.title}
                  className={`h-9 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-2 border transition cursor-pointer whitespace-nowrap ${
                    isActive
                      ? "bg-primary text-white border-primary shadow-xs"
                      : "bg-surface text-text-main border-card-border hover:border-primary/40"
                  }`}
                >
                  <span dir="ltr" className="font-en font-extrabold">
                    {meta ? meta.shortLabel : t.code}
                  </span>
                  {meta && (
                    <span
                      className={`text-[11px] font-medium hidden sm:inline ${
                        isActive ? "text-white/90" : "text-text-muted"
                      }`}
                    >
                      {meta.faName}
                    </span>
                  )}
                  <span
                    dir="ltr"
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-card text-text-muted border border-card-border"
                    }`}
                  >
                    {count}
                  </span>
                </Link>
              );
            })}
          </div>

          {activeTask !== "all" && (() => {
            const activeMeta = getCelpipSpeakingMeta(activeTask);
            if (!activeMeta) return null;
            return (
              <div className="pt-2.5 border-t border-card-border flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span dir="ltr" className={`px-2 py-0.5 rounded-lg border font-en font-bold text-[11px] ${activeMeta.badgeClass}`}>
                    {activeMeta.shortLabel}: {activeMeta.officialName}
                  </span>
                  <span className="text-text-muted font-medium">{activeMeta.faName}</span>
                </div>
                <span dir="ltr" className="font-mono text-[11px] font-semibold text-text-muted bg-surface px-2.5 py-1 rounded-lg border border-card-border">
                  ⏱ {activeMeta.timing}
                </span>
              </div>
            );
          })()}
        </div>
      ) : (
        <ExamTaskBar
          items={tasks}
          activeId={activeTask}
          basePath={basePath}
          counts={taskCountsMap}
          loading={loading}
        />
      )}

      {/* Search + Filter Bar */}
      <section className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          {/* Search Input with Integrated Icon and Clear Button */}
          <div className="relative w-full lg:flex-1 min-w-0">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجو در عنوان، تسک یا شماره سوال..."
              className="w-full h-10 pr-9 pl-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-primary transition shadow-2xs"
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

          {/* Filter Controls Group (Aligned across CELPIP & PTE Core) */}
          <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto lg:shrink-0" dir="rtl">
            {/* 1. Status Segmented Control */}
            <div
              role="tablist"
              aria-label="فیلتر وضعیت تمرین"
              className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-surface border border-card-border"
            >
              {(
                [
                  {
                    key: "all" as const,
                    label: "همه",
                    count: taskScopedItems.length,
                    icon: null,
                  },
                  {
                    key: "unsolved" as const,
                    label: "تمرین‌نشده",
                    count: taskScopedItems.filter((q) => {
                      const st = statsMap[q.id];
                      return !((st && st.attempts_count > 0) || solvedSet.has(q.id));
                    }).length,
                    icon: null,
                  },
                  {
                    key: "needs_improvement" as const,
                    label: "نیاز به تمرین بیشتر",
                    count: taskScopedItems.filter((q) => Boolean(statsMap[q.id]?.needs_improvement)).length,
                    icon: <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />,
                  },
                ]
              ).map((s) => {
                const isActive = statusFilter === s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setStatusFilter(s.key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer select-none whitespace-nowrap ${
                      isActive
                        ? "bg-primary text-white shadow-2xs"
                        : "text-text-muted hover:text-text-main hover:bg-card"
                    }`}
                  >
                    {s.icon && !isActive ? s.icon : null}
                    <span>{s.label}</span>
                    <span
                      dir="ltr"
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold font-en ${
                        isActive ? "bg-white/20 text-white" : "bg-background text-text-muted"
                      }`}
                    >
                      {s.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 2. Source Checkboxes (CELPIP: رسمی / تجربه قبلی, PTE Core: رسمی / پیش‌بینی Core P) */}
            {(normExam === "celpip" || isPteExam) && (() => {
              const rawOpts = [
                { id: "official" as const, label: "رسمی", alwaysShowForPte: true },
                {
                  id: "recall" as const,
                  label: isPteExam ? "پیش‌بینی Core P" : "تجربه قبلی",
                  alwaysShowForPte: true,
                },
                { id: "original" as const, label: "تالیفی", alwaysShowForPte: false },
              ];
              const sourceOpts = rawOpts
                .map((opt) => ({
                  ...opt,
                  cnt: taskScopedItems.filter((q) => resolveItemSource(q) === opt.id).length,
                }))
                .filter(
                  (opt) =>
                    opt.cnt > 0 ||
                    sourceFilter === opt.id ||
                    (isPteExam && opt.alwaysShowForPte && taskScopedItems.length > 0)
                );
              if (sourceOpts.length <= 1) return null;
              return (
                <div
                  data-source-pills="true"
                  className="inline-flex flex-wrap items-center gap-2.5 px-3 py-1.5 rounded-xl bg-surface/70 border border-card-border"
                >
                  <span className="text-[11px] font-bold text-text-muted">منبع:</span>
                  {sourceOpts.map((opt) => {
                    const checked = sourceFilter === opt.id;
                    return (
                      <label
                        key={opt.id}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-text-main cursor-pointer select-none whitespace-nowrap"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSourceFilter((prev) => (prev === opt.id ? "all" : opt.id))
                          }
                          className="w-3.5 h-3.5 rounded accent-primary cursor-pointer"
                        />
                        <span>{opt.label}</span>
                        <span dir="ltr" className="text-[10px] font-mono text-text-muted font-en">
                          ({opt.cnt})
                        </span>
                      </label>
                    );
                  })}
                </div>
              );
            })()}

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
            {list.length > 0 && activeTask !== "all" && (
              <Link
                href={
                  normExam === "celpip"
                    ? `/practice/celpip/${skillParam}/${resolveCelpipTaskParam(activeTask, skillParam as any).taskNum}?mode=${practiceMode}`
                    : `${basePath}/${encodeURIComponent(activeTask)}?mode=${practiceMode}`
                }
                aria-label="Launch Practice"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary hover:opacity-90 text-white font-bold text-xs shadow-xs transition"
              >
                <span>مشاهده فهرست تمرین‌ها ({list.length} سوال)</span>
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
            {isAdmin && (
              <Link href={addHref} className="text-indigo-600 font-semibold inline-block">
                + افزودن سوال جدید
              </Link>
            )}
          </div>
        ) : (
          <ul className="space-y-3">
            {visibleList.map((q) => {
              const isSolved = solvedSet.has(q.id);
              const speakingMeta = isCelpipSpeaking ? getCelpipSpeakingMeta(q.task_code) : null;
              const stats = statsMap[q.id];
              const attemptsCount = stats ? stats.attempts_count : isSolved ? 1 : 0;
              const bestScore = stats?.benchmark_level || stats?.best_score;
              const questionHref =
                normExam === "celpip"
                  ? buildCelpipQuestionHref(skillParam as any, q.task_code || (activeTask === "all" ? "celpip_s1" : activeTask), q.id, practiceMode)
                  : `${basePath}/${encodeURIComponent(q.id)}?mode=${practiceMode}`;

              return (
                <li key={q.id}>
                  <div
                    dir="rtl"
                    className="ui-card dark:!bg-slate-900 dark:!border-slate-800 !p-4 sm:!p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-primary/50 transition shadow-2xs"
                  >
                    {/* Right/Primary Info Block: Task Badge + Number + LTR English Title */}
                    <Link
                      href={questionHref}
                      prefetch={false}
                      className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0 flex-1 group"
                    >
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          dir="ltr"
                          className="h-7 min-w-[36px] px-2 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-mono font-bold inline-flex items-center justify-center shrink-0"
                        >
                          {q.question_number || "#"}
                        </span>

                        {speakingMeta && (
                          <span
                            dir="ltr"
                            className={`h-7 px-2.5 rounded-lg border text-[11px] font-en font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${speakingMeta.badgeClass}`}
                            title={`${speakingMeta.officialName} (${speakingMeta.timing})`}
                          >
                            <span>{speakingMeta.shortLabel}</span>
                            <span className="opacity-45">•</span>
                            <span className="font-semibold">{speakingMeta.officialName}</span>
                          </span>
                        )}
                      </div>

                      <div dir="ltr" className="min-w-0 flex-1 text-left space-y-0.5">
                        <span
                          className="font-en font-bold text-sm sm:text-[15px] text-slate-900 dark:text-slate-100 group-hover:text-primary transition truncate block"
                          title={q.title}
                        >
                          {formatDisplayTitle(q.title, speakingMeta?.officialName || tasks.find((t) => normTaskCode(t.code) === normTaskCode(q.task_code))?.title)}
                        </span>
                        {q.content?.prompt_text ? (
                          <p className="font-en text-xs text-slate-500 dark:text-slate-400 truncate max-w-xl">
                            {q.content.prompt_text}
                          </p>
                        ) : speakingMeta ? (
                          <p className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                            ⏱ {speakingMeta.timing}
                          </p>
                        ) : null}
                      </div>
                    </Link>

                    {/* Left/Metadata & Action Block */}
                    <div className="flex items-center justify-between md:justify-end gap-2.5 shrink-0 flex-wrap pt-2 md:pt-0 border-t md:border-t-0 border-card-border">
                      <div className="flex items-center gap-2 flex-wrap">
                        {attemptsCount > 0 ? (
                          <>
                            <span className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold text-[11px] border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                              <span>انجام شده ({attemptsCount} بار)</span>
                            </span>
                            {bestScore && (
                              <span className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold text-[11px] border border-indigo-200 dark:border-indigo-800 whitespace-nowrap">
                                <span>بهترین:</span>
                                <span dir="ltr" className="font-mono">{bestScore}</span>
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-medium text-[11px] whitespace-nowrap">
                            <Circle className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>هنوز تمرین نشده</span>
                          </span>
                        )}

                        {isPteExam && q.is_prediction && (
                          <span className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 font-bold text-[11px] border border-orange-200 dark:border-orange-800 whitespace-nowrap">
                            <Flame className="w-3 h-3 text-orange-500 fill-orange-500 shrink-0" />
                            <span dir="ltr">Core P</span>
                          </span>
                        )}

                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Link
                          href={questionHref}
                          prefetch={false}
                          className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-xl font-bold text-xs shadow-xs transition whitespace-nowrap ${
                            attemptsCount > 0
                              ? "bg-slate-100 hover:bg-primary/10 text-slate-700 hover:text-primary dark:bg-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                              : "bg-primary hover:opacity-90 text-white"
                          }`}
                        >
                          <span>{attemptsCount > 0 ? "تمرین مجدد" : "شروع تمرین"}</span>
                          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                        </Link>

                        {isAdmin && (
                          <button
                            type="button"
                            disabled={deletingId === q.id}
                            onClick={(e) => handleDelete(e, q.id, q.title)}
                            title="حذف سوال (Delete)"
                            className="h-9 w-9 inline-flex items-center justify-center rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/40 hover:bg-rose-600 hover:text-white text-rose-600 dark:text-rose-300 text-xs font-semibold transition cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            {deletingId === q.id ? "…" : "🗑"}
                          </button>
                        )}
                      </div>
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
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">در حال بارگذاری...</div>}>
      <HubInner />
    </Suspense>
  );
}