"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  X,
  Search,
  CheckCircle2,
  Bookmark,
  Flame,
  ListFilter,
  Lock,
} from "lucide-react";
import type { ExamQuestion } from "@/lib/questionsRepo";
import { cleanQuestionDisplayTitle } from "@/lib/cleanQuestionTitle";
import { getSolvedQuestionIds } from "@/lib/solvedQuestions";
import { getLocalQuestionStatsMap } from "@/lib/submissionsRepo";
import { getSupabaseClient } from "@/lib/supabase";
import { usePlatform } from "@/components/PlatformContext";
import {
  getEffectiveTierForExam,
  getUnlockedQuestionIdsForTask,
  isFullAccessTier,
  parseAllowedExams,
  type AllowedExamKey,
  type EffectiveAccessTier,
} from "@/lib/accessPolicy";

const BOOKMARKS_STORAGE_KEY = "linguaprep_bookmarked_questions_v1";

function loadBookmarkSet(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveBookmarkSet(set: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch {}
}

export interface PracticeQuestionDrawerProps {
  open: boolean;
  onClose: () => void;
  questions: ExamQuestion[];
  currentIndex: number;
  currentQuestionId?: string;
  onSelectIndex: (index: number) => void;
  exam?: string;
}

type StatusFilter = "all" | "practiced" | "not_practiced" | "bookmarked";
type SourceFilter = "all" | "special";

export default function PracticeQuestionDrawer({
  open,
  onClose,
  questions,
  currentIndex,
  currentQuestionId,
  onSelectIndex,
  exam,
}: PracticeQuestionDrawerProps) {
  const router = useRouter();
  const { openAuthModal } = usePlatform();
  const normExam = String(exam || "").toLowerCase();
  const isPte = normExam === "pte" || normExam === "pte-core";
  const isCelpip = normExam.includes("celpip");

  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [bookmarks, setBookmarks] = useState<Set<string>>(() => new Set());
  const [practicedSet, setPracticedSet] = useState<Set<string>>(() => new Set());
  const [mounted, setMounted] = useState(false);
  const [accessTier, setAccessTier] = useState<EffectiveAccessTier>("guest");
  const [allowedExams, setAllowedExams] = useState<AllowedExamKey[]>([]);
  const [tierLoaded, setTierLoaded] = useState(false);

  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Resolve guest / free / pro / beta / admin tier from current Supabase auth session (zero extra DB fetches)
  useEffect(() => {
    if (!open) return;
    let alive = true;
    (async () => {
      try {
        const sb = getSupabaseClient();
        if (!sb) {
          if (alive) {
            setAccessTier("guest");
            setAllowedExams([]);
            setTierLoaded(true);
          }
          return;
        }
        const {
          data: { session },
        } = await sb.auth.getSession();
        if (!alive) return;
        const user = session?.user;
        if (!user) {
          setAccessTier("guest");
          setAllowedExams([]);
        } else {
          const meta = (user.app_metadata || {}) as Record<string, any>;
          if (meta.role === "admin") {
            setAccessTier("admin");
            setAllowedExams([]);
          } else {
            const rawPlan = String(meta.plan_tier || "free").toLowerCase().trim();
            const tier: EffectiveAccessTier =
              rawPlan === "pro" || rawPlan === "beta" ? rawPlan : "free";
            setAccessTier(tier);
            setAllowedExams(parseAllowedExams(meta.allowed_exams));
          }
        }
      } catch {
        if (alive) {
          setAccessTier("guest");
          setAllowedExams([]);
        }
      } finally {
        if (alive) setTierLoaded(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [open, exam]);

  const effectiveExamTier = useMemo(
    () => getEffectiveTierForExam({ tier: accessTier, allowedExams }, exam),
    [accessTier, allowedExams, exam]
  );

  const unlockedQuestionIds = useMemo(
    () => getUnlockedQuestionIdsForTask(questions, effectiveExamTier),
    [questions, effectiveExamTier]
  );

  // Refresh solved + bookmarked state whenever drawer opens (zero network calls)
  useEffect(() => {
    if (!open) return;
    setBookmarks(loadBookmarkSet());
    const solved = getSolvedQuestionIds();
    const localStats = getLocalQuestionStatsMap();
    const merged = new Set<string>(solved);
    for (const [qid, stat] of Object.entries(localStats)) {
      if (stat && stat.attempts_count > 0) merged.add(qid);
    }
    setPracticedSet(merged);
  }, [open]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Auto-scroll active item into view when opened
  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      const el = listRef.current?.querySelector(
        `[data-drawer-active="true"]`
      ) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ block: "center", behavior: "instant" });
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [open, currentIndex, currentQuestionId]);

  const toggleBookmark = (qid: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setBookmarks((prev) => {
      const next = new Set(prev);
      if (next.has(qid)) next.delete(qid);
      else next.add(qid);
      saveBookmarkSet(next);
      return next;
    });
  };

  const indexedRows = useMemo(() => {
    return questions.map((q, idx) => {
      const num = Number.parseInt(
        String(q.question_number ?? "").replace(/^#+/, "").trim(),
        10
      );
      const src = String(
        q.content?.source_type ?? q.metadata?.source_type ?? q.source_type ?? ""
      )
        .trim()
        .toLowerCase();
      const isOfficialCelpip =
        isCelpip && (src === "official" || (Number.isFinite(num) && num > 0 && num <= 28));
      const isCoreP = isPte && Boolean(q.is_prediction);
      const displayTitle = cleanQuestionDisplayTitle(q, idx + 1);
      return {
        q,
        originalIndex: idx,
        displayNum: idx + 1,
        displayTitle,
        isSpecial: isPte ? isCoreP : isCelpip ? isOfficialCelpip : src === "official",
      };
    });
  }, [questions, isPte, isCelpip]);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return indexedRows.filter((row) => {
      if (sourceFilter === "special" && !row.isSpecial) return false;
      const isPracticed = practicedSet.has(row.q.id);
      const isBookmarked = bookmarks.has(row.q.id);
      if (statusFilter === "practiced" && !isPracticed) return false;
      if (statusFilter === "not_practiced" && isPracticed) return false;
      if (statusFilter === "bookmarked" && !isBookmarked) return false;

      if (query) {
        const hay = `${row.displayNum} #${row.displayNum} ${row.displayTitle} ${
          row.q.content?.prompt_text || ""
        } ${row.q.content?.passage_text || ""}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [indexedRows, sourceFilter, statusFilter, practicedSet, bookmarks, search]);

  if (!open || !mounted) return null;

  const specialLabel = isPte ? "Core P" : isCelpip ? "Official" : "Official";
  const specialCount = indexedRows.filter((r) => r.isSpecial).length;
  const accentRing = isCelpip
    ? "bg-rose-50/90 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700"
    : isPte
    ? "bg-indigo-50/90 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700"
    : "bg-blue-50/90 dark:bg-blue-950/40 border-blue-300 dark:border-blue-700";

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-[120] bg-slate-950/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-label="لیست سوالات این تسک"
        onClick={(e) => e.stopPropagation()}
        className="fixed top-0 bottom-0 left-0 h-dvh w-full sm:max-w-md z-[121] flex flex-col bg-white dark:bg-slate-900 shadow-2xl border-r border-slate-200 dark:border-slate-700 overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ListFilter className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <h2 className="text-sm font-black text-slate-900 dark:text-white truncate">
              لیست سوالات
            </h2>
            <span
              dir="ltr"
              className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono text-[11px] font-bold shrink-0"
            >
              {filteredRows.length} / {questions.length}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن لیست سوالات"
            className="p-1.5 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Quick Filter Pills */}
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0 bg-slate-50/70 dark:bg-slate-950/40">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              dir="auto"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجو بر اساس عنوان، شماره یا متن..."
              className="w-full ps-8 pe-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>

          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar text-[11px] font-bold pb-0.5">
            {/* Source Pills */}
            {specialCount > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setSourceFilter("all")}
                  className={`px-2.5 py-1 rounded-lg border transition cursor-pointer whitespace-nowrap shrink-0 ${
                    sourceFilter === "all"
                      ? "bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-950 dark:border-white"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSourceFilter((prev) => (prev === "special" ? "all" : "special"))
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border transition cursor-pointer whitespace-nowrap shrink-0 ${
                    sourceFilter === "special"
                      ? "bg-amber-500 text-slate-950 border-amber-500"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {isPte && <Flame className="w-3 h-3 shrink-0" />}
                  <span dir="ltr" className="font-en">
                    {specialLabel} ({specialCount})
                  </span>
                </button>
                <span className="text-slate-300 dark:text-slate-700 px-0.5 shrink-0">|</span>
              </>
            )}

            {/* Status Pills */}
            {(
              [
                { id: "all", label: "همه" },
                { id: "not_practiced", label: "تمرین‌نشده" },
                { id: "practiced", label: "انجام‌شده" },
                { id: "bookmarked", label: "نشان‌شده" },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className={`px-2.5 py-1 rounded-lg border transition cursor-pointer whitespace-nowrap shrink-0 ${
                  statusFilter === pill.id
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Question List */}
        <div
          ref={listRef}
          className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1.5"
        >
          {filteredRows.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              سوالی با این فیلتر یافت نشد.
            </div>
          ) : (
            filteredRows.map((row) => {
              const isActive = currentQuestionId
                ? row.q.id === currentQuestionId
                : row.originalIndex === currentIndex;
              const isLocked =
                Boolean((row.q as any).is_locked) ||
                (tierLoaded &&
                  !isFullAccessTier(effectiveExamTier) &&
                  !unlockedQuestionIds.has(row.q.id));
              const isPracticed = practicedSet.has(row.q.id);
              const isBookmarked = bookmarks.has(row.q.id);
              const diffRaw = String(row.q.difficulty || "").trim();
              const diffLower = diffRaw.toLowerCase();
              const diffCls =
                diffLower === "hard"
                  ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900"
                  : diffLower === "easy"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900"
                  : diffRaw
                  ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900"
                  : "";

              const handleRowActivate = () => {
                if (isLocked) {
                  onClose();
                  if (effectiveExamTier === "guest") {
                    openAuthModal("general_convert");
                  } else {
                    router.push("/pricing");
                  }
                  return;
                }
                onSelectIndex(row.originalIndex);
                onClose();
              };

              return (
                <div
                  key={row.q.id}
                  data-drawer-active={isActive ? "true" : undefined}
                  onClick={handleRowActivate}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleRowActivate();
                    }
                  }}
                  dir="ltr"
                  className={`w-full px-3 py-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2.5 text-left ${
                    isLocked
                      ? "bg-slate-50/80 dark:bg-slate-950/50 border-slate-200/70 dark:border-slate-800/80 opacity-75 hover:opacity-95"
                      : isActive
                      ? `${accentRing} shadow-2xs`
                      : "bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span
                      className={`px-1.5 py-0.5 rounded-md font-mono text-[11px] font-bold shrink-0 ${
                        isActive
                          ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      #{row.displayNum}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-xs font-en font-bold truncate ${
                          isLocked
                            ? "text-slate-500 dark:text-slate-400"
                            : "text-slate-900 dark:text-white"
                        }`}
                      >
                        {row.displayTitle}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isLocked ? (
                      <span
                        dir="rtl"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-800 text-[10px] font-bold shrink-0"
                      >
                        <Lock className="w-3 h-3 shrink-0" />
                        <span>
                          {effectiveExamTier === "guest" ? "ورود رایگان" : "Pro"}
                        </span>
                      </span>
                    ) : (
                      <>
                        {isPte && row.isSpecial && (
                          <span className="px-1.5 py-0.5 rounded bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800/70 text-[10px] font-extrabold">
                            P
                          </span>
                        )}
                        {diffRaw && (
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-bold capitalize ${diffCls}`}
                          >
                            {diffRaw}
                          </span>
                        )}
                        {isPracticed && (
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-emerald-500 shrink-0"
                            aria-label="Practiced"
                          />
                        )}
                        <button
                          type="button"
                          onClick={(e) => toggleBookmark(row.q.id, e)}
                          aria-label={isBookmarked ? "Remove bookmark" : "Bookmark question"}
                          className={`p-1 rounded-md transition cursor-pointer ${
                            isBookmarked
                              ? "text-amber-500"
                              : "text-slate-300 hover:text-slate-500 dark:text-slate-600 dark:hover:text-slate-400"
                          }`}
                        >
                          <Bookmark
                            className={`w-3.5 h-3.5 ${isBookmarked ? "fill-amber-400" : ""}`}
                          />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </>,
    document.body
  );
}
