"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Headphones,
  Layers,
  Mic,
  PenTool,
  Play,
  PlusCircle,
  Search,
  Sparkles,
} from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import { checkIsAdmin } from "@/lib/adminAuth";
import type { PteMockSummary } from "@/app/api/pte-mocks/route";

const PTE_MOCK_PARTS_BLUEPRINT = [
  {
    part: "Part 1",
    titleEn: "Speaking & Writing",
    titleFa: "گفتاری و نوشتاری",
    duration: "54–67 mins",
    tasks: "Read Aloud • Repeat Sentence • Describe Image • Respond to a Situation • Answer Short Question • Summarize Written Text • Write Email",
    accent: "text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/25",
  },
  {
    part: "Part 2",
    titleEn: "Reading",
    titleFa: "درک مطلب",
    duration: "29–30 mins",
    tasks: "R&W Fill in the Blanks • MC Multiple • Re-order Paragraphs • Reading Fill in the Blanks • MC Single",
    accent: "text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/25",
  },
  {
    part: "Part 3",
    titleEn: "Listening",
    titleFa: "شنیداری",
    duration: "30–43 mins",
    tasks: "Summarize Spoken Text • MC Multiple • Fill in the Blanks • MC Single • Select Missing Word • Highlight Incorrect Words • Write from Dictation",
    accent: "text-violet-600 dark:text-violet-400 bg-violet-500/10 border-violet-500/25",
  },
];

function PteCoreMocksHubContent() {
  const { setActiveExam, setPracticeMode, setExamMode } = usePlatform();
  const [mocks, setMocks] = useState<PteMockSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTab, setFilterTab] = useState<"all" | "todo" | "completed">("all");
  const [progressMap, setProgressMap] = useState<Record<string, { score: number; clb: number }>>({});

  useEffect(() => {
    setActiveExam("PTE Core");
    setPracticeMode("simulator");
    setExamMode("simulation");

    let alive = true;
    checkIsAdmin().then((res) => {
      if (alive) setIsAdmin(res.isAdmin);
    });

    fetch("/api/pte-mocks")
      .then((res) => res.json())
      .then((data) => {
        if (alive && Array.isArray(data?.mocks)) {
          setMocks(data.mocks);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setIsLoading(false);
      });

    try {
      const raw = localStorage.getItem("pte_core_mock_progress_v1");
      if (raw) setProgressMap(JSON.parse(raw));
    } catch {}

    return () => {
      alive = false;
    };
  }, [setActiveExam, setPracticeMode, setExamMode]);

  const completedCount = useMemo(
    () => mocks.filter((m) => Boolean(progressMap[m.slug])).length,
    [mocks, progressMap]
  );

  const filteredMocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mocks.filter((m) => {
      const done = Boolean(progressMap[m.slug]);
      if (filterTab === "todo" && done) return false;
      if (filterTab === "completed" && !done) return false;
      if (q) {
        const hay = `${m.title} آزمون ماک ${m.mock_number}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [mocks, progressMap, filterTab, searchQuery]);

  return (
    <div
      data-exam="pte-core"
      dir="rtl"
      className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 pb-20"
    >
      {/* 1. Compact Full Mock Header Banner */}
      <div className="p-4 rounded-2xl border border-rose-800/80 bg-gradient-to-l from-rose-950 via-rose-900 to-slate-900 text-white shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs sm:text-sm min-w-0">
          <span className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-lg shrink-0">
            🏁
          </span>
          <div className="min-w-0">
            <h1 className="font-extrabold text-white text-sm sm:text-base">
              آزمون‌های کامل ماک PTE Core (نشست ۱۲۰ دقیقه‌ای پیرسون)
            </h1>
            <p className="text-[11px] text-rose-200/90 mt-0.5">
              اجرای متوالی هر ۳ بخش رسمی آزمون (Speaking &amp; Writing → Reading → Listening) با مقیاس ۱۰ تا ۹۰ و معادل CLB
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
          <span className="px-2.5 py-1 rounded-xl bg-rose-950/70 border border-rose-700/70 font-bold text-rose-100 whitespace-nowrap">
            آزمون‌های فعال:{" "}
            <span className="font-mono text-emerald-300">
              {completedCount}/{mocks.length}
            </span>
          </span>
          {isAdmin && (
            <Link
              href="/admin/import"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold transition whitespace-nowrap"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>افزودن / مدیریت ماک</span>
            </Link>
          )}
        </div>
      </div>

      {/* 2. Official Pearson 3-Part Exam Blueprint */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {PTE_MOCK_PARTS_BLUEPRINT.map((bp) => (
          <div
            key={bp.part}
            className="ui-card p-4 rounded-2xl border border-card-border flex flex-col justify-between gap-2.5 min-w-0"
          >
            <div className="flex items-center justify-between gap-2">
              <span
                dir="ltr"
                className={`px-2.5 py-0.5 rounded-lg text-[11px] font-black font-en border ${bp.accent}`}
              >
                {bp.part} • {bp.titleEn}
              </span>
              <span
                dir="ltr"
                className="inline-flex items-center gap-1 text-[11px] font-mono text-text-muted whitespace-nowrap"
              >
                <Clock className="w-3 h-3" />
                <span>{bp.duration}</span>
              </span>
            </div>
            <div className="text-xs font-extrabold text-text-main">
              بخش {bp.titleFa}
            </div>
            <p
              dir="ltr"
              className="text-[11px] text-text-muted font-en leading-relaxed text-end"
            >
              {bp.tasks}
            </p>
          </div>
        ))}
      </section>

      {/* 3. Mocks List or Clean Ready-for-Sets Empty State */}
      {isLoading ? (
        <div className="ui-card p-10 rounded-2xl text-center text-xs text-text-muted">
          در حال بررسی فهرست آزمون‌های ماک PTE Core...
        </div>
      ) : mocks.length === 0 ? (
        <section className="ui-card p-8 sm:p-10 rounded-3xl border border-dashed border-card-border text-center space-y-5 max-w-2xl mx-auto">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/25 text-primary mx-auto flex items-center justify-center">
            <Layers className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h2 className="text-base sm:text-lg font-extrabold text-text-main">
              بخش آزمون‌های کامل ماک PTE Core آماده است
            </h2>
            <p className="text-xs sm:text-sm text-text-muted leading-relaxed max-w-lg mx-auto">
              زیرساخت اجرای ماک ۱۲۰ دقیقه‌ای PTE Core فعال شده و به‌زودی سری‌های کامل آزمون ماک به این صفحه اضافه می‌شوند. تا آن زمان می‌توانید هر یک از ۱۹ تسک رسمی را در <strong>حالت شبیه‌ساز تک‌تسک زمان‌دار</strong> تمرین کنید.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              href="/practice/pte-core?mode=simulator"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:opacity-95 text-white text-xs font-bold shadow-xs transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>ورود به شبیه‌ساز تک‌تسک PTE Core</span>
            </Link>
            <Link
              href="/practice/celpip/mocks"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-surface hover:bg-surface/80 border border-card-border text-text-main text-xs font-bold transition"
            >
              <Award className="w-3.5 h-3.5 text-rose-700 dark:text-rose-400" />
              <span>مشاهده ۲۸ آزمون ماک CELPIP</span>
            </Link>
            {isAdmin && (
              <Link
                href="/admin/questions"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold transition"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>بانک سوالات و ساخت ماک (پنل مدیر)</span>
              </Link>
            )}
          </div>
        </section>
      ) : (
        <>
          {/* Filters & Search */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              {(
                [
                  { id: "all", label: `همه آزمون‌ها (${mocks.length})` },
                  { id: "todo", label: `انجام‌نشده (${Math.max(0, mocks.length - completedCount)})` },
                  { id: "completed", label: `تکمیل‌شده (${completedCount})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilterTab(t.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    filterTab === t.id
                      ? "bg-rose-900 text-white border-rose-900 shadow-2xs"
                      : "bg-card text-text-muted hover:text-text-main border-card-border"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative sm:w-64">
              <Search className="w-3.5 h-3.5 text-text-muted absolute end-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجوی شماره ماک..."
                className="w-full ps-3 pe-8 py-1.5 rounded-xl bg-card border border-card-border text-xs text-text-main"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredMocks.map((mock) => {
              const attempt = progressMap[mock.slug];
              return (
                <div
                  key={mock.slug}
                  className="p-4 rounded-2xl ui-card border border-rose-200/80 dark:border-rose-900/70 hover:border-rose-700 transition flex flex-col justify-between gap-3 shadow-2xs min-w-0"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-xl bg-rose-900 text-white text-xs font-black font-en flex items-center justify-center shrink-0">
                          #{mock.mock_number}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-text-main truncate">
                            آزمون ماک PTE Core شماره {mock.mock_number}
                          </div>
                          <div dir="ltr" className="text-[11px] font-en text-text-muted text-end truncate">
                            {mock.title}
                          </div>
                        </div>
                      </div>

                      {attempt ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold shrink-0">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>CLB {attempt.clb} ({attempt.score}/90)</span>
                        </span>
                      ) : (
                        <span dir="ltr" className="inline-flex items-center gap-1 text-[11px] font-mono text-text-muted shrink-0">
                          <Clock className="w-3 h-3" />
                          <span>~{mock.duration_minutes || 120}m</span>
                        </span>
                      )}
                    </div>

                    <div dir="ltr" className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="px-2.5 py-1 rounded-lg bg-card border border-card-border inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-text-main">
                        <Mic className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                        <PenTool className="w-3 h-3 text-emerald-500 shrink-0" />
                        <span className="font-bold">S&amp;W:</span>
                        <span className="font-mono text-text-muted">{mock.counts.speaking_writing_items}</span>
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-card border border-card-border inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-text-main">
                        <BookOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span className="font-bold">R:</span>
                        <span className="font-mono text-text-muted">{mock.counts.reading_items}</span>
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-card border border-card-border inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-text-main">
                        <Headphones className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                        <span className="font-bold">L:</span>
                        <span className="font-mono text-text-muted">{mock.counts.listening_items}</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-card-border min-w-0">
                    <span className="text-[11px] text-rose-800 dark:text-rose-300 font-semibold whitespace-nowrap">
                      🏁 ۳ بخش متوالی • ~{mock.duration_minutes || 120} دقیقه
                    </span>
                    <Link
                      href={`/practice/pte-core?mode=simulator&mock=${mock.slug}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-900 hover:bg-rose-800 text-white text-xs font-bold shadow-xs transition whitespace-nowrap shrink-0"
                    >
                      <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                      <span>{attempt ? "تکرار نشست ماک" : "شروع نشست کامل ماک"}</span>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export default function PteCoreMocksPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-text-muted">
          در حال بارگذاری آزمون‌های ماک PTE Core...
        </div>
      }
    >
      <PteCoreMocksHubContent />
    </Suspense>
  );
}
