"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Target, Calendar, Flame, X, ArrowLeft } from "lucide-react";
import { PTE_CORE_CLB_ALIGNMENT } from "@/data/pteCoreOfficialSpec";
import { getLocalQuestionStatsMap, normalizeExamSlug } from "@/lib/submissionsRepo";
import { getSupabaseClient } from "@/lib/supabase";
import type { AdminExamKey } from "@/lib/adminExamRegistry";

export interface ExamDashboardStripProps {
  examKey: AdminExamKey;
}

interface SavedGoalState {
  targetClb: number;
  examDate: string; // YYYY-MM-DD or ""
}

const CLB_OPTIONS = [5, 6, 7, 8, 9, 10] as const;

const EXAM_THEMES: Record<
  AdminExamKey,
  {
    accentText: string;
    accentIconBg: string;
    accentBorder: string;
    pillActive: string;
    mockHref: string | null;
    mockLabel: string;
  }
> = {
  celpip: {
    accentText: "text-rose-600 dark:text-rose-400",
    accentIconBg: "bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400",
    accentBorder: "border-rose-200/70 dark:border-rose-900/50",
    pillActive: "bg-rose-600 text-white border-rose-600",
    mockHref: "/practice/celpip/mocks",
    mockLabel: "آزمون کامل ماک",
  },
  pte: {
    accentText: "text-indigo-600 dark:text-indigo-400",
    accentIconBg: "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400",
    accentBorder: "border-indigo-200/70 dark:border-indigo-900/50",
    pillActive: "bg-indigo-600 text-white border-indigo-600",
    mockHref: "/mock/pte-core",
    mockLabel: "آزمون کامل ماک",
  },
  tcf: {
    accentText: "text-blue-600 dark:text-blue-400",
    accentIconBg: "bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400",
    accentBorder: "border-blue-200/70 dark:border-blue-900/50",
    pillActive: "bg-blue-600 text-white border-blue-600",
    mockHref: null,
    mockLabel: "",
  },
};

function countLocalPracticedToday(examKey: AdminExamKey): number {
  if (typeof window === "undefined") return 0;
  try {
    const statsMap = getLocalQuestionStatsMap();
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const localToday = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD local
    let count = 0;

    for (const [qid, stat] of Object.entries(statsMap)) {
      const ts = stat?.last_attempted_at;
      if (!ts) continue;
      const d = new Date(ts);
      if (Number.isNaN(d.getTime())) continue;
      const isoDay = d.toISOString().slice(0, 10);
      const localDay = d.toLocaleDateString("en-CA");
      if (isoDay !== todayPrefix && localDay !== localToday) continue;

      const lowerId = qid.toLowerCase();
      if (examKey === "celpip" && (lowerId.includes("pte") || lowerId.includes("tcf"))) continue;
      if (examKey === "pte" && (lowerId.includes("celpip") || lowerId.includes("tcf"))) continue;
      if (examKey === "tcf" && (lowerId.includes("celpip") || lowerId.includes("pte"))) continue;
      count++;
    }
    return count;
  } catch {
    return 0;
  }
}

function computeDaysRemaining(dateStr: string): number | null {
  if (!dateStr) return null;
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export default function ExamDashboardStrip({ examKey }: ExamDashboardStripProps) {
  const storageKey = `clbtrack_goal_${examKey}`;
  const theme = EXAM_THEMES[examKey];

  const [goal, setGoal] = useState<SavedGoalState>({
    targetClb: 9,
    examDate: "",
  });
  const [editingDate, setEditingDate] = useState(false);
  const [todayCount, setTodayCount] = useState<number>(0);

  // Load persisted goal from localStorage
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        const clb = Number(parsed?.targetClb);
        setGoal({
          targetClb: CLB_OPTIONS.includes(clb as any) ? clb : 9,
          examDate: typeof parsed?.examDate === "string" ? parsed.examDate : "",
        });
      }
    } catch {}
  }, [storageKey]);

  const updateGoal = (patch: Partial<SavedGoalState>) => {
    setGoal((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Non-blocking read of today's practice count (local stats + optional signed-in Supabase count)
  useEffect(() => {
    let alive = true;
    const localCount = countLocalPracticedToday(examKey);
    setTodayCount(localCount);

    const sb = getSupabaseClient();
    if (!sb) return;

    (async () => {
      try {
        const { data: sessionData } = await sb.auth.getSession();
        const uid = sessionData?.session?.user?.id;
        if (!uid || !alive) return;

        const now = new Date();
        const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
        const examSlug = normalizeExamSlug(examKey);

        const { count } = await sb
          .from("practice_submissions")
          .select("id", { count: "exact", head: true })
          .eq("user_id", uid)
          .eq("exam", examSlug)
          .gte("created_at", startOfDay);

        if (alive && typeof count === "number") {
          setTodayCount((prev) => Math.max(prev, count));
        }
      } catch {
        // Never surface errors for guests or missing tables
      }
    })();

    return () => {
      alive = false;
    };
  }, [examKey]);

  const pteBandSummary = useMemo(() => {
    if (examKey !== "pte") return null;
    const row = PTE_CORE_CLB_ALIGNMENT.find((r) => r.clb === goal.targetClb);
    if (!row) return null;
    return `L ${row.listening.min} · R ${row.reading.min} · S ${row.speaking.min} · W ${row.writing.min}`;
  }, [examKey, goal.targetClb]);

  const daysRemaining = useMemo(
    () => computeDaysRemaining(goal.examDate),
    [goal.examDate]
  );

  const levelPrefix = examKey === "tcf" ? "NCLC" : "CLB";

  return (
    <section
      dir="rtl"
      aria-label="خلاصه هدف و عملکرد امروز"
      className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full"
    >
      {/* Card 1: Target Goal */}
      <div
        className={`rounded-2xl border ${theme.accentBorder} bg-white/80 dark:bg-slate-900/75 backdrop-blur-md px-3.5 py-2.5 flex flex-col justify-between gap-1.5 shadow-2xs min-w-0`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${theme.accentIconBg}`}
            >
              <Target className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 truncate">
              هدف من
            </span>
          </div>

          <select
            aria-label="انتخاب سطح هدف"
            dir="ltr"
            value={goal.targetClb}
            onChange={(e) => updateGoal({ targetClb: Number(e.target.value) })}
            className="px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-en font-extrabold text-slate-900 dark:text-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          >
            {CLB_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {levelPrefix} {n}
              </option>
            ))}
          </select>
        </div>

        <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
          {examKey === "pte" && pteBandSummary ? (
            <span dir="ltr" className="font-en font-semibold text-slate-700 dark:text-slate-200 block truncate">
              Min PTE: {pteBandSummary}
            </span>
          ) : examKey === "celpip" ? (
            <span>
              سطح معادل:{" "}
              <bdi dir="ltr" className="font-en font-bold text-slate-700 dark:text-slate-200">
                CELPIP Level {goal.targetClb}
              </bdi>
            </span>
          ) : (
            <span>
              سطح معادل:{" "}
              <bdi dir="ltr" className="font-en font-bold text-slate-700 dark:text-slate-200">
                NCLC {goal.targetClb}
              </bdi>
            </span>
          )}
        </div>
      </div>

      {/* Card 2: Exam Countdown */}
      <div
        className={`rounded-2xl border ${theme.accentBorder} bg-white/80 dark:bg-slate-900/75 backdrop-blur-md px-3.5 py-2.5 flex flex-col justify-between gap-1.5 shadow-2xs min-w-0`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${theme.accentIconBg}`}
            >
              <Calendar className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 truncate">
              شمارش معکوس آزمون
            </span>
          </div>

          {goal.examDate && !editingDate && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setEditingDate(true)}
                className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer px-1"
              >
                ویرایش
              </button>
              <button
                type="button"
                onClick={() => updateGoal({ examDate: "" })}
                aria-label="پاک کردن تاریخ آزمون"
                className="p-0.5 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {editingDate || !goal.examDate ? (
          <div className="flex items-center gap-2">
            {editingDate ? (
              <>
                <input
                  type="date"
                  dir="ltr"
                  value={goal.examDate}
                  onChange={(e) => {
                    updateGoal({ examDate: e.target.value });
                    setEditingDate(false);
                  }}
                  className="flex-1 min-w-0 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-800 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setEditingDate(false)}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer shrink-0"
                >
                  بستن
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setEditingDate(true)}
                className={`text-xs font-bold ${theme.accentText} hover:underline cursor-pointer`}
              >
                + تعیین تاریخ آزمون
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-black text-slate-900 dark:text-white">
              {daysRemaining !== null && daysRemaining > 0
                ? `${daysRemaining.toLocaleString("fa-IR")} روز باقی‌مانده`
                : daysRemaining === 0
                ? "امروز روز آزمون است!"
                : "تاریخ آزمون گذشته است"}
            </span>
            <span dir="ltr" className="text-[11px] font-mono text-slate-400 shrink-0">
              {goal.examDate}
            </span>
          </div>
        )}
      </div>

      {/* Card 3: Today's Progress */}
      <div
        className={`rounded-2xl border ${theme.accentBorder} bg-white/80 dark:bg-slate-900/75 backdrop-blur-md px-3.5 py-2.5 flex flex-col justify-between gap-1.5 shadow-2xs min-w-0`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${theme.accentIconBg}`}
            >
              <Flame className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 truncate">
              عملکرد امروز
            </span>
          </div>

          <span className="text-sm font-black text-slate-900 dark:text-white shrink-0">
            {todayCount.toLocaleString("fa-IR")}{" "}
            <span className="text-[11px] font-semibold text-slate-400">تمرین</span>
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="text-slate-500 dark:text-slate-400 truncate">
            {todayCount > 0 ? "آفرین! ادامه بده" : "اولین تمرین امروز را شروع کن"}
          </span>
          {theme.mockHref && (
            <Link
              href={theme.mockHref}
              className={`inline-flex items-center gap-1 font-bold ${theme.accentText} hover:underline shrink-0`}
            >
              <span>{theme.mockLabel}</span>
              <ArrowLeft className="w-3 h-3" />
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
