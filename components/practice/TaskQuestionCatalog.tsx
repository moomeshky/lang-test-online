"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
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
  Lock,
  Bookmark,
} from "lucide-react";
import type { ExamQuestion } from "@/lib/questionsRepo";
import { resolveSourceType } from "@/lib/questionsRepo";
import { cleanQuestionDisplayTitle } from "@/lib/cleanQuestionTitle";
import { getSupabaseClient } from "@/lib/supabase";
import { usePlatform } from "@/components/PlatformContext";
import {
  formatAllowedExamsRestrictionFa,
  getEffectiveTierForExam,
  getUnlockedQuestionIdsForTask,
  isExamRestrictedByPlan,
  isFullAccessTier,
  parseAllowedExams,
  type AllowedExamKey,
  type EffectiveAccessTier,
} from "@/lib/accessPolicy";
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
import PteInlineTaskSwitcher from "./PteInlineTaskSwitcher";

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
  onOrderedQuestionsChange?: (ordered: ExamQuestion[]) => void;
}

const CELPIP_SKILL_TASKS: Record<
  string,
  {
    prefix: string;
    activeClass: string;
    badgeClass: string;
    tasks: Array<{ num: string; label: string; name: string }>;
  }
> = {
  speaking: {
    prefix: "S",
    activeClass: "bg-rose-600 text-white shadow-2xs",
    badgeClass: "bg-rose-600 text-white",
    tasks: [
      { num: "1", label: "S1", name: "Giving Advice (ارائه مشاوره)" },
      { num: "2", label: "S2", name: "Personal Experience (تجربه شخصی)" },
      { num: "3", label: "S3", name: "Describing a Scene (توصیف صحنه)" },
      { num: "4", label: "S4", name: "Making Predictions (پیش‌بینی آینده)" },
      { num: "5", label: "S5", name: "Comparing & Persuading (مقایسه و متقاعدسازی)" },
      { num: "6", label: "S6", name: "Difficult Situation (موقعیت دشوار)" },
      { num: "7", label: "S7", name: "Expressing Opinions (بیان نظر)" },
      { num: "8", label: "S8", name: "Unusual Situation (موقعیت غیرعادی)" },
    ],
  },
  listening: {
    prefix: "L",
    activeClass: "bg-sky-600 text-white shadow-2xs",
    badgeClass: "bg-sky-600 text-white",
    tasks: [
      { num: "1", label: "L1", name: "Problem Solving (حل مسئله)" },
      { num: "2", label: "L2", name: "Daily Life Conversation (مکالمه روزمره)" },
      { num: "3", label: "L3", name: "Listening for Information (شنیدن برای اطلاعات)" },
      { num: "4", label: "L4", name: "News Item (گزارش خبری)" },
      { num: "5", label: "L5", name: "Discussion (بحث گروهی)" },
      { num: "6", label: "L6", name: "Viewpoints (دیدگاه‌ها)" },
    ],
  },
  reading: {
    prefix: "R",
    activeClass: "bg-emerald-600 text-white shadow-2xs",
    badgeClass: "bg-emerald-600 text-white",
    tasks: [
      { num: "1", label: "R1", name: "Correspondence (مکاتبات)" },
      { num: "2", label: "R2", name: "Apply a Diagram (کاربرد نمودار)" },
      { num: "3", label: "R3", name: "Information (درک اطلاعات)" },
      { num: "4", label: "R4", name: "Viewpoints (دیدگاه‌ها)" },
    ],
  },
  writing: {
    prefix: "W",
    activeClass: "bg-indigo-600 text-white shadow-2xs",
    badgeClass: "bg-indigo-600 text-white",
    tasks: [
      { num: "1", label: "W1", name: "Writing an Email (نوشتن ایمیل)" },
      { num: "2", label: "W2", name: "Survey Response (پاسخ به نظرسنجی)" },
    ],
  },
};

export type QuickFilterTab =
  | "all"
  | "high_frequency"
  | "unsolved"
  | "needs_improvement"
  | "bookmarked";

export type CatalogSortMode = "default" | "score" | "difficulty" | "newest";

const BOOKMARKS_STORAGE_KEY = "clbtrack_bookmarked_questions_v1";

function loadBookmarkedIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map((x) => String(x))) : new Set();
  } catch {
    return new Set();
  }
}

function saveBookmarkedIds(ids: Set<string>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(Array.from(ids)));
  } catch {}
}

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
  onOrderedQuestionsChange,
}: TaskQuestionCatalogProps) {
  const isPte = exam === "pte-core" ? true : exam === "pte";
  const isCelpip = exam.toLowerCase().includes("celpip");
  const { openAuthModal } = usePlatform();
  const [accessTier, setAccessTier] = useState<EffectiveAccessTier>("free");
  const [allowedExams, setAllowedExams] = useState<AllowedExamKey[]>([]);
  const [tierLoaded, setTierLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const headers: Record<string, string> = {};
        const sb = getSupabaseClient();
        if (sb) {
          const { data: { session } } = await sb.auth.getSession();
          if (session?.access_token) {
            headers.Authorization = `Bearer ${session.access_token}`;
          }
        }
        const res = await fetch(`/api/ai/quota?exam=${encodeURIComponent(exam)}`, {
          headers,
          cache: "no-store",
        });
        if (res.ok) {
          const q = await res.json();
          if (alive && q?.tier) {
            setAccessTier(q.tier as EffectiveAccessTier);
            setAllowedExams(parseAllowedExams(q?.allowed_exams));
          }
        }
      } catch {
      } finally {
        if (alive) setTierLoaded(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [exam]);

  const effectiveExamTier = useMemo(
    () => getEffectiveTierForExam({ tier: accessTier, allowedExams }, exam),
    [accessTier, allowedExams, exam]
  );
  const examRestrictedByPlan = useMemo(
    () => isExamRestrictedByPlan({ tier: accessTier, allowedExams }, exam),
    [accessTier, allowedExams, exam]
  );

  const PTE_FULL_TASK_NAMES: Record<string, string> = {
    read_aloud: "Read Aloud",
    ra: "Read Aloud",
    repeat_sentence: "Repeat Sentence",
    rs: "Repeat Sentence",
    describe_image: "Describe Image",
    di: "Describe Image",
    respond_to_a_situation: "Respond to a Situation",
    respond_situation: "Respond to a Situation",
    rts: "Respond to a Situation",
    answer_short_question: "Answer Short Question",
    asq: "Answer Short Question",
    summarize_written_text: "Summarize Written Text",
    swt: "Summarize Written Text",
    write_email: "Write Email",
    we: "Write Email",
    fib_rw: "Reading & Writing: Fill in the Blanks",
    mcm_r: "Multiple Choice, Multiple Answers",
    reorder_paragraphs: "Re-order Paragraphs",
    reorder: "Re-order Paragraphs",
    ro: "Re-order Paragraphs",
    rop: "Re-order Paragraphs",
    fib_r: "Reading: Fill in the Blanks",
    mcs_r: "Multiple Choice, Single Answer",
    sst: "Summarize Spoken Text",
    mcm_l: "Multiple Choice, Multiple Answers",
    fib_l: "Fill in the Blanks",
    mcs_l: "Multiple Choice, Single Answer",
    smw: "Select Missing Word",
    hiw: "Highlight Incorrect Words",
    wfd: "Write from Dictation",
  };

  const normalizedTaskKey = (taskId ? taskId : "")
    .toLowerCase()
    .trim()
    .replace(/-/g, "_");
  const fullPteTitleEn = isPte ? PTE_FULL_TASK_NAMES[normalizedTaskKey] : undefined;

  const resolvedTaskTitle = fullPteTitleEn
    ? fullPteTitleEn
    : taskTitle
    ? taskTitle
    : taskTitleEn
    ? taskTitleEn
    : "تمرین";
  const displayTitle = isPte
    ? resolvedTaskTitle
    : taskTitleFa
    ? taskTitleFa
    : resolvedTaskTitle;
  const displaySubtitleFa = isPte && taskTitleFa && taskTitleFa !== displayTitle ? taskTitleFa : "";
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
    mcm_r: "MCM-R",
    reorder_paragraphs: "RO",
    reorder: "RO",
    ro: "RO",
    rop: "RO",
    fib_r: "FIB-R",
    mcs_r: "MCS-R",
    sst: "SST",
    mcm_l: "MCM-L",
    fib_l: "FIB-L",
    mcs_l: "MCS-L",
    smw: "SMW",
    hiw: "HIW",
    wfd: "WFD",
  };

  const normalizedSkillKey = (skill || "").toLowerCase().trim();
  const celpipSkillMeta = isCelpip ? CELPIP_SKILL_TASKS[normalizedSkillKey] : undefined;
  const activeCelpipTaskNum = useMemo(() => {
    if (!isCelpip) return "";
    const m = String(taskId || "").match(/(\d+)/);
    return m ? m[1] : "";
  }, [isCelpip, taskId]);

  const preservedModeQuery = useMemo(() => {
    if (!backHref) return "";
    const m = backHref.match(/[?&]mode=([^&]+)/i);
    return m ? `?mode=${m[1]}` : "";
  }, [backHref]);

  const acronymTag = useMemo(() => {
    const key = (taskId ? taskId : "").toLowerCase().trim().replace(/-/g, "_");
    if (isPte && PTE_ACRONYMS[key]) {
      return PTE_ACRONYMS[key];
    }
    if (isCelpip && celpipSkillMeta && activeCelpipTaskNum) {
      return `${celpipSkillMeta.prefix}${activeCelpipTaskNum}`;
    }
    if (taskBadge && taskBadge.length <= 10 && !taskBadge.includes("•")) {
      return taskBadge;
    }
    if (taskTitleEn && taskTitleEn.length <= 10) {
      return taskTitleEn;
    }
    return "";
  }, [isPte, isCelpip, celpipSkillMeta, activeCelpipTaskNum, taskId, taskBadge, taskTitleEn]);

  const buildScrollStorageKey = () => {
    if (typeof window === "undefined") return "";
    const sp = new URLSearchParams(window.location.search);
    sp.delete("q");
    sp.delete("qid");
    const qs = sp.toString();
    return `clbtrack_catalog_scroll:${window.location.pathname}${qs ? `?${qs}` : ""}`;
  };

  const handleLaunch = (index: number, question?: ExamQuestion) => {
    if (typeof window !== "undefined") {
      try {
        const key = buildScrollStorageKey();
        if (key) sessionStorage.setItem(key, String(Math.round(window.scrollY)));
      } catch {}
    }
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

  const readInitialUrlFilters = () => {
    if (typeof window === "undefined") {
      return {
        search: "",
        tab: "all" as QuickFilterTab,
        sort: "default" as CatalogSortMode,
        source: "all" as "all" | "official" | "recall" | "original",
        page: 1,
      };
    }
    const sp = new URLSearchParams(window.location.search);
    const rawStatus = (sp.get("status") || "").toLowerCase().trim();
    const tab: QuickFilterTab =
      rawStatus === "unpracticed" || rawStatus === "unsolved"
        ? "unsolved"
        : rawStatus === "needs_work" || rawStatus === "needs_improvement"
        ? "needs_improvement"
        : rawStatus === "bookmarked"
        ? "bookmarked"
        : rawStatus === "high_frequency"
        ? "high_frequency"
        : "all";
    const rawSource = (sp.get("source") || "").toLowerCase().trim();
    const source: "all" | "official" | "recall" | "original" =
      rawSource === "corep" || rawSource === "recall"
        ? "recall"
        : rawSource === "official"
        ? "official"
        : rawSource === "original"
        ? "original"
        : "all";
    const rawSort = (sp.get("sort") || "").toLowerCase().trim();
    const sort: CatalogSortMode =
      rawSort === "score" || rawSort === "difficulty" || rawSort === "newest"
        ? rawSort
        : "default";
    const search = sp.get("search") || "";
    const parsedPage = Number.parseInt(sp.get("page") || "1", 10);
    const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
    return { search, tab, sort, source, page };
  };

  const initialFilters = readInitialUrlFilters();
  const [searchQuery, setSearchQuery] = useState(initialFilters.search);
  const [activeTab, setActiveTab] = useState<QuickFilterTab>(initialFilters.tab);
  const [sortMode, setSortMode] = useState<CatalogSortMode>(initialFilters.sort);
  const [scoreSort, setScoreSort] = useState<"default" | "high" | "low">(
    initialFilters.sort === "score" ? "high" : "default"
  );
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const [solvedSet, setSolvedSet] = useState<Set<string>>(new Set());
  const [bookmarkedSet, setBookmarkedSet] = useState<Set<string>>(() => loadBookmarkedIds());
  const [localStatsMap, setLocalStatsMap] = useState<
    Record<string, QuestionAttemptStats>
  >({});

  const PAGE_SIZE = 15;
  const [currentPage, setCurrentPage] = useState<number>(initialFilters.page);
  const scrollRestoredRef = useRef<boolean>(false);
  const [showTopicPanel, setShowTopicPanel] = useState<boolean>(false);
  const [selectedTopicId, setSelectedTopicId] = useState<string>("all");
  const isCelpipW1 = isCelpip && resolveCelpipCanonicalTask(skill, taskId) === "celpip_w1";
  const [emailToneFilter, setEmailToneFilter] = useState<"all" | "formal" | "informal">("all");
  const [sourceFilter, setSourceFilter] = useState<"all" | "official" | "recall" | "original">(
    initialFilters.source
  );

  const toggleBookmark = (questionId: string) => {
    setBookmarkedSet((prev) => {
      const next = new Set(prev);
      if (next.has(questionId)) next.delete(questionId);
      else next.add(questionId);
      saveBookmarkedIds(next);
      return next;
    });
  };

  const publishedQuestions = useMemo(() => {
    const parseNum = (v: unknown): number | null => {
      const s = String(v ?? "").replace(/^#+/, "").trim();
      if (!/^\d{1,6}$/.test(s)) return null;
      const n = Number(s);
      return Number.isFinite(n) && n > 0 ? n : null;
    };
    const isOfficialItem = (q: ExamQuestion, num: number | null): boolean => {
      const src = String(
        q.content?.source_type ?? q.metadata?.source_type ?? q.source_type ?? ""
      )
        .trim()
        .toLowerCase();
      if (src === "official") return true;
      return isCelpip && num !== null && num <= 28;
    };

    const filtered = questions.filter((q) => (!q.status ? true : q.status === "published"));
    // Deterministic ordering across all 3 exams (CELPIP, PTE Core, TCF Canada):
    // 1. Official items first (preserving canonical 1-28 slot order, numeric ASC)
    // 2. Numbered non-official items (e.g. 29, 30) next in numeric ASC (never pushed behind unnumbered rows)
    // 3. Unnumbered / #CR-xxxx items last in deterministic id ASC order (never updated_at)
    const canonicalIdx = new Map<string, number>();
    filtered.forEach((q, i) => canonicalIdx.set(q.id, i));

    return [...filtered].sort((a, b) => {
      const an = parseNum(a.question_number);
      const bn = parseNum(b.question_number);
      const aOff = isOfficialItem(a, an);
      const bOff = isOfficialItem(b, bn);

      if (aOff !== bOff) return aOff ? -1 : 1;

      if (an !== null && bn !== null) {
        if (an !== bn) return an - bn;
        return String(a.id || "").localeCompare(String(b.id || ""));
      }
      if (an !== null && bn === null) return -1;
      if (an === null && bn !== null) return 1;

      if (aOff && bOff) {
        return (canonicalIdx.get(a.id) ?? 0) - (canonicalIdx.get(b.id) ?? 0);
      }
      return String(a.id || "").localeCompare(String(b.id || ""));
    });
  }, [questions, isCelpip]);

  const unlockedQuestionIds = useMemo(
    () => getUnlockedQuestionIdsForTask(publishedQuestions, effectiveExamTier),
    [publishedQuestions, effectiveExamTier]
  );

  const resolveCatalogSource = (
    item: ExamQuestion
  ): "official" | "recall" | "original" => {
    if (isPte) {
      const explicit =
        item.content?.source_type ??
        item.metadata?.source_type ??
        item.source_type;
      if (explicit === "original") return "original";
      const isCoreP = Boolean(
        item.is_prediction ||
          item.metadata?.is_prediction ||
          item.metadata?.is_core_p ||
          explicit === "recall"
      );
      return isCoreP ? "recall" : "official";
    }
    return resolveSourceType(item);
  };

  const prevTaskKeyRef = React.useRef(`${exam}:${skill}:${taskId}`);
  useEffect(() => {
    const nextKey = `${exam}:${skill}:${taskId}`;
    if (prevTaskKeyRef.current !== nextKey) {
      prevTaskKeyRef.current = nextKey;
      setSelectedTopicId("all");
      setShowTopicPanel(false);
      setEmailToneFilter("all");
      setSourceFilter("all");
      setActiveTab("all");
      setSortMode("default");
      setScoreSort("default");
      setSearchQuery("");
    }
  }, [taskId, skill, exam]);

  // Persist active catalog filters + page into URL query params via replaceState (preserves state on Back / مشاهده تمرین‌ها)
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const sp = new URLSearchParams(window.location.search);
      if (sourceFilter === "all") sp.delete("source");
      else sp.set("source", isPte && sourceFilter === "recall" ? "corep" : sourceFilter);

      if (activeTab === "all") sp.delete("status");
      else if (activeTab === "unsolved") sp.set("status", "unpracticed");
      else if (activeTab === "needs_improvement") sp.set("status", "needs_work");
      else sp.set("status", activeTab);

      if (sortMode === "default") sp.delete("sort");
      else sp.set("sort", sortMode);

      const trimmedQ = searchQuery.trim();
      if (!trimmedQ) sp.delete("search");
      else sp.set("search", trimmedQ);

      if (currentPage <= 1) sp.delete("page");
      else sp.set("page", String(currentPage));

      const nextQs = sp.toString();
      const nextUrl = `${window.location.pathname}${nextQs ? `?${nextQs}` : ""}`;
      if (nextUrl !== `${window.location.pathname}${window.location.search}`) {
        window.history.replaceState(null, "", nextUrl);
      }
    } catch {}
  }, [sourceFilter, activeTab, sortMode, searchQuery, currentPage, isPte]);

  // Reset to page 1 ONLY when filters/search/sort/task actually change (never on initial mount!)
  const filterKey = `${taskId}|${searchQuery}|${activeTab}|${sortMode}|${scoreSort}|${selectedTopicId}|${emailToneFilter}|${sourceFilter}`;
  const prevFilterKeyRef = useRef<string>(filterKey);
  useEffect(() => {
    if (prevFilterKeyRef.current !== filterKey) {
      prevFilterKeyRef.current = filterKey;
      setCurrentPage(1);
    }
  }, [filterKey]);

  // Sync ?page=N on browser Back/Forward (popstate)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = () => {
      const sp = new URLSearchParams(window.location.search);
      const parsed = Number.parseInt(sp.get("page") || "1", 10);
      setCurrentPage(Number.isFinite(parsed) && parsed >= 1 ? parsed : 1);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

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
          correct_count: loc?.correct_count ?? rem?.correct_count ?? null,
          total_count: loc?.total_count ?? rem?.total_count ?? null,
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
    let bookmarked = 0;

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

      if (bookmarkedSet.has(q.id)) {
        bookmarked++;
      }
    });

    return {
      all,
      high_frequency: high,
      unsolved,
      needs_improvement: needsImprovement,
      bookmarked,
    };
  }, [publishedQuestions, mergedStatsMap, solvedSet, bookmarkedSet, isPte]);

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
      if (activeTab === "bookmarked" && !bookmarkedSet.has(item.id)) {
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


      if (
        (isCelpip || isPte) &&
        sourceFilter !== "all" &&
        resolveCatalogSource(item) !== sourceFilter
      ) {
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

    const getNormalizedScore = (item: ExamQuestion): number => {
      const st = mergedStatsMap[item.id];
      if (!st) return -1;
      if (typeof st.correct_count === "number" && typeof st.total_count === "number" && st.total_count > 0) {
        return st.correct_count / st.total_count;
      }
      if (typeof st.latest_score === "number") return st.latest_score / 100;
      return -1;
    };

    const getDifficultyRank = (item: ExamQuestion): number => {
      const d = String(item.difficulty || "").trim().toLowerCase();
      if (d === "easy") return 1;
      if (d === "medium") return 2;
      if (d === "hard") return 3;
      return 0;
    };

    let sortedList = list;
    if (sortMode === "score" || scoreSort !== "default") {
      const isDesc = sortMode === "score" ? sortDir === "desc" : scoreSort !== "low";
      sortedList = [...list].sort((a, b) => {
        const scoreA = getNormalizedScore(a);
        const scoreB = getNormalizedScore(b);
        if (scoreA === -1 && scoreB === -1) return 0;
        if (scoreA === -1) return 1;
        if (scoreB === -1) return -1;
        return isDesc ? scoreB - scoreA : scoreA - scoreB;
      });
    } else if (sortMode === "difficulty") {
      sortedList = [...list].sort((a, b) => {
        const ra = getDifficultyRank(a);
        const rb = getDifficultyRank(b);
        if (ra === 0 && rb === 0) return 0;
        if (ra === 0) return 1;
        if (rb === 0) return -1;
        return sortDir === "desc" ? rb - ra : ra - rb;
      });
    } else if (sortMode === "newest") {
      sortedList = [...list].sort((a, b) => {
        const ca = String((a as any).created_at || "");
        const cb = String((b as any).created_at || "");
        const cmp = ca !== cb ? ca.localeCompare(cb) : String(a.id || "").localeCompare(String(b.id || ""));
        return sortDir === "desc" ? -cmp : cmp;
      });
    }

    // Ensure unlocked rows for guests / free users ALWAYS appear at the very top before locked rows
    if (tierLoaded && !isFullAccessTier(effectiveExamTier)) {
      const isRowLocked = (item: ExamQuestion) =>
        Boolean((item as any).is_locked) || !unlockedQuestionIds.has(item.id);
      return [...sortedList].sort((a, b) => {
        const la = isRowLocked(a) ? 1 : 0;
        const lb = isRowLocked(b) ? 1 : 0;
        return la - lb;
      });
    }

    return sortedList;
  }, [
    publishedQuestions,
    searchQuery,
    activeTab,
    sortMode,
    sortDir,
    scoreSort,
    solvedSet,
    bookmarkedSet,
    mergedStatsMap,
    isPte,
    isCelpip,
    isCelpipW1,
    emailToneFilter, sourceFilter,
    selectedTopicId,
    questionTopicMap,
    tierLoaded,
    effectiveExamTier,
    unlockedQuestionIds,
  ]);

  // Scope Next / Prev sequence in parent runner to the active filtered & sorted list
  useEffect(() => {
    if (onOrderedQuestionsChange && filteredQuestions.length > 0) {
      onOrderedQuestionsChange(filteredQuestions);
    }
  }, [filteredQuestions, onOrderedQuestionsChange]);

  const filteredSolvedCount = useMemo(() => {
    return filteredQuestions.filter((item) => {
      const stats = mergedStatsMap[item.id];
      return stats && stats.attempts_count > 0 ? true : solvedSet.has(item.id);
    }).length;
  }, [filteredQuestions, mergedStatsMap, solvedSet]);

  const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / PAGE_SIZE));

  // Clamp currentPage safely if filtered results shrink below currentPage
  useEffect(() => {
    if (filteredQuestions.length > 0 && currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [filteredQuestions.length, currentPage, totalPages]);

  const paginatedQuestions = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredQuestions.slice(start, start + PAGE_SIZE);
  }, [filteredQuestions, currentPage, PAGE_SIZE]);

  // Restore saved scroll position once when returning to the catalog
  useEffect(() => {
    if (scrollRestoredRef.current || isLoading || paginatedQuestions.length === 0) return;
    if (typeof window === "undefined") return;
    scrollRestoredRef.current = true;
    try {
      const key = buildScrollStorageKey();
      if (!key) return;
      const raw = sessionStorage.getItem(key);
      if (raw !== null) {
        sessionStorage.removeItem(key);
        const y = Number.parseInt(raw, 10);
        if (Number.isFinite(y) && y > 0) {
          requestAnimationFrame(() => {
            window.scrollTo({ top: y, behavior: "instant" });
          });
        }
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, paginatedQuestions.length]);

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
    setScoreSort((prev) => {
      const next = prev === "default" ? "high" : prev === "high" ? "low" : "default";
      setSortMode(next === "default" ? "default" : "score");
      return next;
    });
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
  const skillBackLabel =
    normalizedSkillKey === "listening"
      ? "Listening"
      : normalizedSkillKey === "reading"
      ? "Reading"
      : normalizedSkillKey === "writing"
      ? "Writing"
      : normalizedSkillKey === "speaking"
      ? "Speaking"
      : "انتخاب تسک";
  const resolvedBackHref =
    backHref ||
    (isCelpip && normalizedSkillKey
      ? `/practice/celpip?skill=${normalizedSkillKey}`
      : defaultBack);

  const QUICK_TABS: {
    id: QuickFilterTab;
    labelFa: string;
    icon?: React.ReactNode;
  }[] = [
    { id: "all", labelFa: "همه سوالات (All)" },
    { id: "unsolved", labelFa: "تمرین‌نشده" },
    {
      id: "needs_improvement",
      labelFa: "نیاز به تمرین بیشتر",
      icon: <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />,
    },
    {
      id: "bookmarked",
      labelFa: "بوکمارک",
      icon: <Bookmark className="w-3.5 h-3.5 text-amber-500" />,
    },
  ];

  return (
    <div
      className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4 pb-16 space-y-4"
      dir="rtl"
    >
      {/* ۱. هدر باز و خلوت بالای تسک (بدون کادر سنگین) */}
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-1">
        {/* سمت راست (RTL): دکمه بازگشت به مهارت + عنوان + زمان */}
        <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
          <Link
            href={resolvedBackHref}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/80 dark:bg-slate-900/75 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/70 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white shadow-2xs transition shrink-0 whitespace-nowrap"
          >
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            <span>بازگشت به {skillBackLabel}</span>
          </Link>

          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              {isPte ? (
                <bdi dir="ltr" className="font-en">
                  {displayTitle}
                </bdi>
              ) : (
                <span>{displayTitle}</span>
              )}
            </h1>

            {displaySubtitleFa && (
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                ({displaySubtitleFa})
              </span>
            )}

            {resolvedDuration && (
              <span
                dir="ltr"
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/75 border border-slate-200/80 dark:border-slate-700/70 text-[11px] font-mono text-slate-600 dark:text-slate-300 shrink-0 font-en whitespace-nowrap"
              >
                <Clock className="w-3 h-3 text-slate-400" />
                <span>{resolvedDuration}</span>
              </span>
            )}
          </div>
        </div>

        {/* مرکز: نوار جابه‌جایی سریع بین تسک‌های همین مهارت (CELPIP) */}
        {celpipSkillMeta && (
          <nav
            dir="rtl"
            aria-label="تغییر تسک"
            className="flex flex-wrap items-center gap-2 max-w-full shrink-0"
          >
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
              تغییر تسک:
            </span>
            <div
              dir="ltr"
              className="inline-flex flex-wrap items-center gap-0.5 p-1 rounded-xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/70 shadow-2xs"
            >
              {celpipSkillMeta.tasks.map((t) => {
                const isActive = activeCelpipTaskNum === t.num;
                const href = `/practice/celpip/${normalizedSkillKey}/${t.num}${preservedModeQuery}`;
                return (
                  <Link
                    key={t.label}
                    href={href}
                    title={`${t.label} — ${t.name}`}
                    aria-current={isActive ? "page" : undefined}
                    className={`px-2.5 py-1 rounded-lg text-xs font-en font-extrabold transition whitespace-nowrap shrink-0 ${
                      isActive
                        ? "bg-slate-900 text-white shadow-xs dark:bg-white dark:text-slate-950"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/70"
                    }`}
                  >
                    {t.label}
                  </Link>
                );
              })}
            </div>
          </nav>
        )}

        {/* مرکز: نوار جابه‌جایی سریع بین تسک‌های همین مهارت (PTE Core) */}
        {isPte && !celpipSkillMeta && (
          <PteInlineTaskSwitcher
            skill={skill}
            activeTaskId={taskId}
            modeParam={preservedModeQuery ? preservedModeQuery.replace(/^\?mode=/, "") : undefined}
          />
        )}

        {/* سمت چپ (RTL): تنها دکمه اصلی صفحه (قرمز برای CELPIP، نیلی برای PTE Core) */}
        {filteredQuestions.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const firstQ = filteredQuestions[0];
              if (onOrderedQuestionsChange) {
                onOrderedQuestionsChange(filteredQuestions);
              }
              const idxInRaw = questions.findIndex((item) => item.id === firstQ.id);
              handleLaunch(
                onOrderedQuestionsChange ? 0 : idxInRaw >= 0 ? idxInRaw : 0,
                firstQ
              );
            }}
            className={`${
              isPte
                ? "bg-indigo-600 hover:bg-indigo-700 shadow-indigo-500/20"
                : "bg-rose-600 hover:bg-rose-700 shadow-rose-500/20"
            } text-white px-4 py-2 rounded-full text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer shadow-sm whitespace-nowrap shrink-0`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>شروع از تمرین ۱</span>
          </button>
        )}
      </header>

      {/* ۲. نوار فشرده فیلترها و جستجو */}
      <div className="p-3 sm:p-3.5 rounded-2xl glass-surface space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* 1. Status Segmented Control (single-select) */}
            <div
              role="tablist"
              aria-label="فیلتر وضعیت تمرین"
              className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-slate-100/85 dark:bg-slate-900/70 border border-slate-200/75 dark:border-slate-700/70"
            >
              {QUICK_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                const count = tabCounts[tab.id];
                const shortLabel = tab.id === "all" ? "همه" : tab.labelFa;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer select-none whitespace-nowrap ${
                      isActive
                        ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-xs"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/75 dark:hover:bg-slate-800/70"
                    }`}
                  >
                    {tab.icon && !isActive ? tab.icon : null}
                    <span>{shortLabel}</span>
                    <span
                      dir="ltr"
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold font-en ${
                        isActive
                          ? "bg-white/20 text-white dark:bg-slate-900/15 dark:text-slate-950"
                          : "bg-white/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 2. Source Checkboxes (CELPIP: رسمی / تجربه قبلی, PTE Core: معمولی / محتمل (Core P)) */}
            {(isCelpip || isPte) && (() => {
              const rawOpts = [
                {
                  id: "official" as const,
                  label: isPte ? "معمولی" : "رسمی",
                  alwaysShowForPte: true,
                },
                {
                  id: "recall" as const,
                  label: isPte ? "محتمل (Core P)" : "تجربه قبلی",
                  alwaysShowForPte: true,
                },
                { id: "original" as const, label: "تالیفی", alwaysShowForPte: false },
              ];
              const sourceOpts = rawOpts
                .map((opt) => ({
                  ...opt,
                  cnt: publishedQuestions.filter(
                    (q) => resolveCatalogSource(q) === opt.id
                  ).length,
                }))
                .filter(
                  (opt) =>
                    opt.cnt > 0 ||
                    sourceFilter === opt.id ||
                    (isPte && opt.alwaysShowForPte && publishedQuestions.length > 0)
                );
              if (sourceOpts.length <= 1) return null;
              return (
                <div
                  data-source-pills="true"
                  className="inline-flex flex-wrap items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white/75 dark:bg-slate-900/65 border border-slate-200/80 dark:border-slate-700/70"
                >
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    {isPte ? "احتمال تکرار:" : "منبع:"}
                  </span>
                  {sourceOpts.map((opt) => {
                    const checked = sourceFilter === opt.id;
                    return (
                      <label
                        key={opt.id}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer select-none whitespace-nowrap"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setSourceFilter((prev) => (prev === opt.id ? "all" : opt.id))}
                          className="w-3.5 h-3.5 rounded accent-slate-900 dark:accent-white cursor-pointer"
                        />
                        <span>{opt.label}</span>
                        <span dir="ltr" className="text-[10px] font-mono text-slate-500 dark:text-slate-400 font-en">
                          ({opt.cnt})
                        </span>
                      </label>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          {/* 3. Compact Search + Topic Drawer Trigger */}
          <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end min-w-[220px]">
            <div className="relative flex-1 sm:w-64 lg:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجو شماره (#101) یا عنوان..."
                className="w-full pr-8 pl-7 py-1.5 text-xs rounded-xl bg-white/90 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700/75 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-white/20 focus:border-slate-400 transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute left-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-800 dark:hover:text-white rounded transition cursor-pointer"
                  aria-label="پاک کردن جستجو"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {isCelpip && topicCategoryStats.length > 0 && (
              <button
                type="button"
                onClick={() => setShowTopicPanel((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer select-none border shrink-0 whitespace-nowrap ${
                  showTopicPanel || selectedTopicId !== "all"
                    ? "bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-950 dark:border-white shadow-xs"
                    : "bg-white/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-slate-700/70 hover:bg-white dark:hover:bg-slate-800"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                <span>{selectedTopicObj ? selectedTopicObj.labelFa : "موضوعات"}</span>
                <span
                  dir="ltr"
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold font-en ${
                    showTopicPanel || selectedTopicId !== "all"
                      ? "bg-white/20 text-white dark:bg-slate-900/15 dark:text-slate-950"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {topicCategoryStats.length}
                </span>
                <span className="text-[10px] leading-none">{showTopicPanel ? "▴" : "▾"}</span>
              </button>
            )}
          </div>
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
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-emerald-100 dark:border-emerald-900/50">
            <button
              type="button"
              onClick={() => setSelectedTopicId("all")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                selectedTopicId === "all"
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50"
              }`}
            >
              <span>همه موضوعات</span>
              <span dir="ltr" className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${selectedTopicId === "all" ? "bg-white/20 text-white" : "bg-emerald-50 text-emerald-700"}`}>
                {publishedQuestions.length}
              </span>
            </button>
            {topicCategoryStats.map(({ category, count }) => {
              const isSelected = selectedTopicId === category.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setSelectedTopicId((prev) => (prev === category.id ? "all" : category.id))}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                    isSelected
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50"
                  }`}
                >
                  <span>{category.labelFa}</span>
                  <span dir="ltr" className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${isSelected ? "bg-white/20 text-white" : "bg-emerald-50 text-emerald-700"}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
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
              setSourceFilter("all");
            }}
            className="text-xs font-bold text-primary hover:opacity-80 cursor-pointer"
          >
            پاک کردن فیلترها و مشاهده تمام سوالات
          </button>
        </div>
      ) : (
        <div className="rounded-2xl glass-surface overflow-hidden">
          {/* نوار هدر بالای لیست دقیقاً مشابه APEUni */}
          <div
            dir="ltr"
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-white/60 dark:bg-slate-900/50 border-b border-slate-200/75 dark:border-slate-800 text-xs font-en"
          >
            <div className="text-slate-500 dark:text-slate-400 font-semibold">
              Done <strong className="text-slate-900 dark:text-white">{filteredSolvedCount}</strong> , Found{" "}
              <strong className="text-slate-900 dark:text-white">
                {filteredQuestions.length}
              </strong>{" "}
              Questions
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <div
                dir="rtl"
                role="tablist"
                aria-label="مرتب‌سازی سوالات"
                className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-slate-100/90 dark:bg-slate-900/75 border border-slate-200/80 dark:border-slate-700/75 font-sans"
              >
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 px-2 select-none">
                  مرتب‌سازی:
                </span>
                {(
                  [
                    { id: "default", label: "پیش‌فرض", title: "ترتیب پیش‌فرض" },
                    {
                      id: "score",
                      label:
                        sortMode === "score"
                          ? sortDir === "desc"
                            ? "امتیاز ↓"
                            : "امتیاز ↑"
                          : "امتیاز",
                      title: sortDir === "desc" ? "بیشترین به کمترین امتیاز" : "کمترین به بیشترین امتیاز",
                    },
                    {
                      id: "difficulty",
                      label:
                        sortMode === "difficulty"
                          ? sortDir === "desc"
                            ? "سختی ↓"
                            : "سختی ↑"
                          : "سختی",
                      title: sortDir === "desc" ? "سخت به آسان (Hard → Easy)" : "آسان به سخت (Easy → Hard)",
                    },
                    {
                      id: "newest",
                      label:
                        sortMode === "newest"
                          ? sortDir === "desc"
                            ? "جدیدترین ↓"
                            : "جدیدترین ↑"
                          : "جدیدترین",
                      title: sortDir === "desc" ? "جدیدترین به قدیمی‌ترین" : "قدیمی‌ترین به جدیدترین",
                    },
                  ] as const
                ).map((opt) => {
                  const active = sortMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      title={opt.title}
                      onClick={() => {
                        if (opt.id === "default") {
                          setSortMode("default");
                          setSortDir("desc");
                          setScoreSort("default");
                        } else if (sortMode === opt.id) {
                          const nextDir = sortDir === "desc" ? "asc" : "desc";
                          setSortDir(nextDir);
                          if (opt.id === "score") {
                            setScoreSort(nextDir === "desc" ? "high" : "low");
                          }
                        } else {
                          setSortMode(opt.id);
                          setSortDir("desc");
                          setScoreSort(opt.id === "score" ? "high" : "default");
                        }
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                        active
                          ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-2xs"
                          : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/75 dark:hover:bg-slate-800/70"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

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
              const actualIndex = onOrderedQuestionsChange
                ? filteredQuestions.findIndex((item) => item.id === q.id)
                : questions.findIndex((item) => item.id === q.id);
              const sequentialNumber = (currentPage - 1) * PAGE_SIZE + index + 1;
              const displayNumber = sequentialNumber;
              const cleanLockedTitle = cleanQuestionDisplayTitle(q, displayNumber);
              const stats = mergedStatsMap[q.id];
              const isLocked =
                Boolean((q as any).is_locked) ||
                (tierLoaded &&
                  !isFullAccessTier(effectiveExamTier) &&
                  !unlockedQuestionIds.has(q.id));

              if (isLocked) {
                return (
                  <div
                    key={q.id ? q.id : index}
                    dir="ltr"
                    className="flex items-center justify-between gap-4 px-4 py-3.5 bg-surface/40 opacity-85"
                  >
                    {/* LEFT (LTR): Clean Title + # + Lock Badge — exact same alignment as unlocked TaskQuestionCard */}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2.5 flex-wrap font-en">
                        <span
                          className="text-sm sm:text-[15px] font-semibold text-slate-700 dark:text-slate-200 truncate"
                          title={q.title}
                        >
                          {cleanLockedTitle}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100/90 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-mono text-[11px] font-semibold border border-slate-200/80 dark:border-slate-700/70 shrink-0">
                          #{displayNumber}
                        </span>
                        <span
                          dir="rtl"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-800 text-[10px] font-bold shrink-0"
                        >
                          <Lock className="w-3 h-3" />
                          <span>
                            {effectiveExamTier === "guest"
                              ? "نیاز به ورود رایگان"
                              : examRestrictedByPlan
                              ? "خارج از آزمون‌های اشتراک شما"
                              : "ویژه نسخه Pro"}
                          </span>
                        </span>
                      </div>
                      <p dir="rtl" className="text-[11px] text-text-muted text-left">
                        {effectiveExamTier === "guest"
                          ? "۲ نمونه اول برای مهمان باز است؛ برای باز شدن نمونه‌های بیشتر رایگان وارد شوید."
                          : examRestrictedByPlan
                          ? `${formatAllowedExamsRestrictionFa(allowedExams)} نمونه‌های رایگان این بخش برای شما باز است.`
                          : "نمونه‌های رایگان این تسک باز هستند؛ برای دسترسی به کل بانک سوالات، نسخه Pro را فعال کنید."}
                      </p>
                    </div>

                    {/* RIGHT (LTR): CTA / Lock Pill — exact same side as Practice button */}
                    <div dir="rtl" className="shrink-0">
                      {effectiveExamTier === "guest" ? (
                        <button
                          type="button"
                          onClick={() => openAuthModal("general_convert")}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white text-xs font-bold transition cursor-pointer shrink-0"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>ورود رایگان</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300/80 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-bold shrink-0">
                          <Lock className="w-3.5 h-3.5" />
                          <span>{examRestrictedByPlan ? "به‌زودی" : "بانک کامل Pro"}</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              }

              return (
                <TaskQuestionCard
                  key={q.id ? q.id : index}
                  exam={exam}
                  question={q}
                  index={actualIndex >= 0 ? actualIndex : index}
                  displayNumber={displayNumber}
                  stats={stats}
                  isSolvedFallback={solvedSet.has(q.id)}
                  isBookmarked={bookmarkedSet.has(q.id)}
                  onToggleBookmark={toggleBookmark}
                  topicBadge={isCelpip ? questionTopicMap[q.id]?.labelFa : undefined}
                  topicAccentClass={isCelpip ? questionTopicMap[q.id]?.accentClass : undefined}
                  emailTone={isCelpipW1 ? resolveCelpipEmailTone(q) : undefined}
                  onLaunch={(idx, targetQ) => {
                    if (onOrderedQuestionsChange) {
                      onOrderedQuestionsChange(filteredQuestions);
                    }
                    handleLaunch(idx, targetQ);
                  }}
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
                            ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-2xs"
                            : "bg-white/80 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200/80 dark:border-slate-700/70"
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