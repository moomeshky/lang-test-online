"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePlatform } from "@/components/PlatformContext";
import { examKeyFromType } from "@/lib/questionsRepo";
import {
  getDailyStreak,
  getDueCount,
  getMasteryStats,
  type LearningExam,
} from "@/lib/learningHub/srs";
import {
  ALL_CELPIP_LEARNING_CARDS,
  LEARNING_MODULES,
} from "@/data/learning";
import ActiveCardRunner from "@/components/learning/ActiveCardRunner";
import PteCoreLearningGuide from "@/components/learning/PteCoreLearningGuide";

export default function LearningHubPage() {
  const { activeExam } = usePlatform();
  const examKey = examKeyFromType(activeExam);
  const learningExam: LearningExam = examKey === "pte" ? "pte_core" : "celpip";

  const [mounted, setMounted] = useState(false);
  const [srsTick, setSrsTick] = useState(0);
  const [reviewingToday, setReviewingToday] = useState(false);

  useEffect(() => {
    setMounted(true);
    const onUpdate = () => setSrsTick((t) => t + 1);
    window.addEventListener("learning_hub_srs_updated", onUpdate);
    return () => window.removeEventListener("learning_hub_srs_updated", onUpdate);
  }, []);

  const totalDue = useMemo(
    () => (mounted ? getDueCount(undefined, ALL_CELPIP_LEARNING_CARDS) : ALL_CELPIP_LEARNING_CARDS.length),
    [mounted, srsTick]
  );

  const daily = useMemo(
    () => (mounted ? getDailyStreak() : { streak: 0, reviewedToday: 0, lastDate: "" }),
    [mounted, srsTick]
  );

  const moduleStats = useMemo(() => {
    return LEARNING_MODULES.map((mod) => ({
      mod,
      stats: mounted
        ? getMasteryStats(mod.id, ALL_CELPIP_LEARNING_CARDS)
        : {
            total: ALL_CELPIP_LEARNING_CARDS.filter((c) => c.module === mod.id).length,
            reviewed: 0,
            mastered: 0,
            dueCount: ALL_CELPIP_LEARNING_CARDS.filter((c) => c.module === mod.id).length,
            percent: 0,
          },
    }));
  }, [mounted, srsTick]);

  if (reviewingToday && learningExam === "celpip") {
    return (
      <ActiveCardRunner
        titleFa="مرور هوشمند امروز (همه ماژول‌ها)"
        subtitleFa="کارت‌های سررسیدشده و جدید از ۴ ماژول کلیدی CELPIP با سیستم تکرار فاصله‌دار"
        icon="⚡"
        exam="celpip"
        cards={ALL_CELPIP_LEARNING_CARDS}
        initialMode="srs"
        onCompleteSession={() => setReviewingToday(false)}
      />
    );
  }

  return (
    <div dir="rtl" className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6 min-w-0">
      {/* Hero Banner */}
      <div className="rounded-2xl border border-card-border bg-card p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div className="space-y-1.5 min-w-0">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-[11px] font-extrabold">
            <span>🎓</span>
            <span>
              مرکز کمک آموزشی {learningExam === "pte_core" ? "PTE Core" : "CELPIP General"}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-text-main">
            یادگیری فعال و تکرار فاصله‌دار (۴۵ ثانیه در هر کارت)
          </h1>
          <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
            اول خودت جواب بده، بعد دلیل فارسی و تله رایج فارسی‌زبانان را ببین؛ کارت‌های سخت فردا و کارت‌های آسان ۷ روز دیگر تکرار می‌شوند.
          </p>
        </div>

        {learningExam === "celpip" && (
          <div className="flex flex-col items-stretch sm:items-end gap-2 shrink-0">
            <div className="flex items-center justify-between sm:justify-end gap-2">
              <span className="px-3 py-1 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-extrabold border border-amber-500/30">
                مرور امروز: {totalDue} مورد
              </span>
              <span className="px-3 py-1 rounded-xl bg-surface text-text-main text-xs font-bold border border-card-border">
                🔥 استریک: {daily.streak} روز
              </span>
            </div>
            <button
              type="button"
              onClick={() => setReviewingToday(true)}
              className="px-5 py-2.5 rounded-xl bg-primary hover:opacity-95 text-white text-sm font-extrabold transition cursor-pointer shadow-sm whitespace-nowrap"
            >
              ⚡ شروع مرور امروز
            </button>
          </div>
        )}
      </div>

      {/* PTE Core Full Official Exam Guide & Learning Hub */}
      {learningExam === "pte_core" ? (
        <div className="space-y-6">
          <PteCoreLearningGuide />

          <div className="rounded-2xl border border-indigo-200/75 dark:border-indigo-500/25 bg-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-3xl">📚</span>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-text-main">
                  بانک لغات و فلش‌کارت شخصی (<bdi dir="ltr">PTE Core</bdi>)
                </h2>
                <p className="text-xs text-text-muted mt-0.5">
                  لغات ذخیره‌شده از تمرین‌های <bdi dir="ltr">PTE Core</bdi> و مرور روزانه فلش‌کارت‌ها
                </p>
              </div>
            </div>
            <Link
              href="/vocabulary"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition"
            >
              <span>باز کردن بانک لغات</span>
              <span>←</span>
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* 4 CELPIP Active Learning Module Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {moduleStats.map(({ mod, stats }) => (
              <Link
                key={mod.id}
                href={mod.href}
                className="group rounded-2xl border border-card-border bg-card hover:border-primary/50 p-5 flex flex-col justify-between gap-4 transition shadow-xs hover:shadow-md min-w-0"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-surface border border-card-border flex items-center justify-center text-xl shrink-0">
                        {mod.icon}
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-sm sm:text-base font-extrabold text-text-main group-hover:text-primary transition truncate">
                          {mod.titleFa}
                        </h2>
                        <div className="text-[11px] font-bold text-text-muted">
                          {stats.total} کارت • {stats.dueCount} آماده مرور
                        </div>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-surface border border-card-border text-xs font-extrabold text-emerald-600 dark:text-emerald-400 shrink-0">
                      {stats.percent}%
                    </span>
                  </div>
                  <p className="text-xs text-text-muted leading-relaxed">
                    {mod.subtitleFa}
                  </p>
                </div>

                {/* Mastery Bar */}
                <div className="space-y-1.5">
                  <div className="h-2 w-full rounded-full bg-surface overflow-hidden">
                    <div
                      className={`h-full bg-gradient-to-l ${mod.accentClass} transition-all duration-300`}
                      style={{ width: `${stats.percent}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-bold text-text-muted">
                    <span>تسلط: {stats.mastered} از {stats.total}</span>
                    <span className="text-primary group-hover:translate-x-[-2px] transition">
                      شروع تمرین ←
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {/* Vocabulary Bank Card */}
          <Link
            href="/vocabulary"
            className="rounded-2xl border border-amber-300/60 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/20 hover:border-amber-500 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 transition"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-xl shrink-0">
                📚
              </span>
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-extrabold text-text-main">
                  بانک لغات و فلش‌کارت شخصی
                </div>
                <div className="text-xs text-text-muted">
                  مرور لغات و عبارت‌هایی که حین تمرین ریدینگ و لیسنینگ ذخیره کرده‌ای
                </div>
              </div>
            </div>
            <span className="px-3.5 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-extrabold shrink-0">
              باز کردن بانک لغات ←
            </span>
          </Link>
        </>
      )}
    </div>
  );
}
