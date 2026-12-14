"use client";

import React, { useEffect, useMemo, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Headphones,
  Mic,
  PenTool,
  Play,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import { useIsOfficialSimulator } from "@/hooks/useIsOfficialSimulator";
import {
  getCelpipMockProgressMap,
  type CelpipMockSummary,
  type MockAttemptRecord,
} from "@/lib/celpipMockTypes";

function CelpipMocksHubContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const isSimulation = useIsOfficialSimulator();
  const { setActiveExam, setPracticeMode, setExamMode } = usePlatform();
  const lastSyncedUrlModeRef = useRef<string | null>(null);

  const [mocks, setMocks] = useState<CelpipMockSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [progressMap, setProgressMap] = useState<Record<string, MockAttemptRecord>>({});
  const [filterTab, setFilterTab] = useState<"all" | "todo" | "completed">("all");
  const [searchQuery, setSearchQuery] = useState("");

  const modeParam: "practice" | "simulator" = isSimulation ? "simulator" : "practice";

  useEffect(() => {
    setActiveExam("CELPIP");
    const queryMode = searchParams?.get("mode");
    if (queryMode && queryMode !== lastSyncedUrlModeRef.current) {
      lastSyncedUrlModeRef.current = queryMode;
      if (queryMode === "simulator" || queryMode === "simulation") {
        setPracticeMode("simulator");
        setExamMode("simulation");
      } else if (queryMode === "practice") {
        setPracticeMode("practice");
        setExamMode("practice");
      }
    }
  }, [searchParams, setActiveExam, setPracticeMode, setExamMode]);

  useEffect(() => {
    let alive = true;
    setIsLoading(true);
    fetch("/api/celpip-mocks")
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

    setProgressMap(getCelpipMockProgressMap());
    const syncProgress = () => setProgressMap(getCelpipMockProgressMap());
    window.addEventListener("celpip_mock_updated", syncProgress);
    window.addEventListener("focus", syncProgress);
    return () => {
      alive = false;
      window.removeEventListener("celpip_mock_updated", syncProgress);
      window.removeEventListener("focus", syncProgress);
    };
  }, []);

  const handleModeSwitch = (nextMode: "practice" | "simulator") => {
    setPracticeMode(nextMode);
    setExamMode(nextMode === "simulator" ? "simulation" : "practice");
    try {
      localStorage.setItem("celpip_platform_mode", nextMode);
    } catch {}
    if (pathname) {
      const next = new URLSearchParams(searchParams?.toString() || "");
      next.set("mode", nextMode);
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    }
  };

  // Group into 14 paired Set objects (Set 1..14, each containing Test A & Test B)
  const pairedSets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const map = new Map<number, { setNumber: number; testA?: CelpipMockSummary; testB?: CelpipMockSummary }>();

    for (const m of mocks) {
      const completed = Boolean(progressMap[m.slug]);
      if (filterTab === "todo" && completed) continue;
      if (filterTab === "completed" && !completed) continue;
      if (q) {
        const hay = `${m.title} set ${m.set_number} test ${m.variant} ${m.slug}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      if (!map.has(m.set_number)) {
        map.set(m.set_number, { setNumber: m.set_number });
      }
      const entry = map.get(m.set_number)!;
      if (m.variant === "A") entry.testA = m;
      else entry.testB = m;
    }

    return [...map.values()].sort((a, b) => a.setNumber - b.setNumber);
  }, [mocks, progressMap, filterTab, searchQuery]);

  const completedCount = useMemo(() => {
    return mocks.filter((m) => Boolean(progressMap[m.slug])).length;
  }, [mocks, progressMap]);

  const averageClb = useMemo(() => {
    const records = mocks.map((m) => progressMap[m.slug]).filter(Boolean);
    if (records.length === 0) return null;
    const sum = records.reduce((acc, r) => acc + (r.average_objective_clb || 0), 0);
    return (sum / records.length).toFixed(1);
  }, [mocks, progressMap]);

  const renderMockTestCard = (mock?: CelpipMockSummary) => {
    if (!mock) {
      return (
        <div className="p-4 rounded-xl border border-dashed border-card-border bg-surface/40 flex items-center justify-center text-xs text-text-muted">
          موجود نیست
        </div>
      );
    }

    const attempt = progressMap[mock.slug];
    const startHref = `/practice/celpip/mocks/${mock.slug}?mode=${modeParam}`;

    return (
      <div className="p-4 rounded-xl border border-card-border bg-surface/60 hover:border-[var(--theme-accent)] transition flex flex-col justify-between gap-3">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2" dir="rtl">
            <div className="flex items-center gap-2">
              <span
                className={`px-2.5 py-0.5 rounded-lg text-xs font-black font-en ${
                  mock.variant === "A"
                    ? "bg-indigo-600 text-white"
                    : "bg-teal-600 text-white"
                }`}
              >
                Test {mock.variant}
              </span>
              <span className="text-xs font-extrabold text-text-main">
                سری {mock.set_number} — نسخه {mock.variant}
              </span>
            </div>

            {attempt ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold">
                <CheckCircle2 className="w-3 h-3" />
                <span>CLB {attempt.average_objective_clb}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-text-muted" dir="ltr">
                <Clock className="w-3 h-3" />
                <span>~{mock.duration_minutes}m</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]" dir="ltr">
            <div className="px-2 py-1.5 rounded-lg bg-card border border-card-border flex items-center gap-1.5 text-text-main">
              <Headphones className="w-3.5 h-3.5 text-violet-500 shrink-0" />
              <span className="font-bold">L:</span>
              <span className="font-mono text-text-muted">{mock.counts.listening_parts} parts</span>
            </div>
            <div className="px-2 py-1.5 rounded-lg bg-card border border-card-border flex items-center gap-1.5 text-text-main">
              <BookOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="font-bold">R:</span>
              <span className="font-mono text-text-muted">{mock.counts.reading_parts} parts</span>
            </div>
            <div className="px-2 py-1.5 rounded-lg bg-card border border-card-border flex items-center gap-1.5 text-text-main">
              <PenTool className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span className="font-bold">W:</span>
              <span className="font-mono text-text-muted">{mock.counts.writing_tasks} tasks</span>
            </div>
            <div className="px-2 py-1.5 rounded-lg bg-card border border-card-border flex items-center gap-1.5 text-text-main">
              <Mic className="w-3.5 h-3.5 text-blue-500 shrink-0" />
              <span className="font-bold">S:</span>
              <span className="font-mono text-text-muted">{mock.counts.speaking_tasks} tasks</span>
            </div>
          </div>

          {attempt && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-muted bg-card px-2.5 py-1.5 rounded-lg border border-card-border" dir="ltr">
              <span>L: {attempt.listening_correct}/{attempt.listening_total} (CLB {attempt.listening_clb})</span>
              <span>•</span>
              <span>R: {attempt.reading_correct}/{attempt.reading_total} (CLB {attempt.reading_clb})</span>
              <span>•</span>
              <span>S: {attempt.speaking_recorded}/{attempt.speaking_total} rec</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-card-border">
          {!isSimulation ? (
            <div className="flex items-center gap-1 text-[10px] font-bold" dir="ltr">
              <span className="text-text-muted mr-0.5" dir="rtl">شروع از:</span>
              {(["listening", "reading", "writing", "speaking"] as const).map((mod) => (
                <Link
                  key={mod}
                  href={`${startHref}&start=${mod}`}
                  className="px-1.5 py-0.5 rounded bg-card border border-card-border hover:border-[var(--theme-accent)] text-text-main uppercase transition"
                  title={`شروع از بخش ${mod}`}
                >
                  {mod.charAt(0)}
                </Link>
              ))}
            </div>
          ) : (
            <span className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold">
              🔒 آزمون کامل متوالی
            </span>
          )}

          <Link
            href={startHref}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--theme-primary)] hover:opacity-90 text-white text-xs font-bold shadow-xs transition"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{attempt ? "اجرای مجدد ماک" : "شروع آزمون کامل ماک"}</span>
          </Link>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 pb-20" dir="rtl">
      {/* Header */}
      <div className="p-5 rounded-2xl ui-card border border-card-border shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href={`/practice/celpip?mode=${modeParam}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-card-border bg-surface hover:bg-surface/80 text-xs font-bold text-text-main transition"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>بازگشت به هاب CELPIP</span>
            </Link>
            <div>
              <h1 className="text-base sm:text-xl font-black text-text-main flex items-center gap-2">
                <span>🎯 آزمون‌های کامل ماک CELPIP (۲۸ سری — ۱۴ مجموعه A و B)</span>
              </h1>
              <p className="text-xs text-text-muted mt-0.5">
                شبیه‌سازی یکپارچه و پیوسته ۴ مهارت (Listening → Reading → Writing → Speaking) عیناً مطابق ساختار منبع CELPIP Golden با کارنامه کامل در پایان آزمون
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <div className="px-3 py-1.5 rounded-xl bg-surface border border-card-border font-bold text-text-main">
              کل آزمون‌ها: <span className="font-mono text-[var(--theme-primary)]">{mocks.length || 28}</span>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-surface border border-card-border font-bold text-text-main">
              تکمیل‌شده: <span className="font-mono text-emerald-600">{completedCount}/{mocks.length || 28}</span>
            </div>
            {averageClb && (
              <div className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                <Award className="w-3.5 h-3.5" />
                <span>میانگین CLB {averageClb}</span>
              </div>
            )}
          </div>
        </div>

        {/* Mode Banner */}
        <div
          className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 transition-colors ${
            isSimulation
              ? "bg-rose-950/90 text-rose-100 border-rose-800"
              : "bg-emerald-50/85 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-800 text-slate-800 dark:text-emerald-100"
          }`}
        >
          <div className="flex items-center gap-2.5 text-xs">
            {isSimulation ? <ShieldCheck className="w-5 h-5 text-rose-300 shrink-0" /> : <Sparkles className="w-5 h-5 text-emerald-600 shrink-0" />}
            <div>
              <span className="font-extrabold">
                {isSimulation
                  ? "حالت شبیه‌ساز رسمی آزمون ماک (Strict Simulator)"
                  : "حالت تمرین آزاد آزمون ماک (Flexible Mock Practice)"}
              </span>
              <p className="text-[11px] opacity-85 mt-0.5">
                {isSimulation
                  ? "ترتیب اجباری ۴ مهارت (فقط رو به جلو) • تک‌پخش صوت و ویدیوی Part 5 • سوالات شنیداری تماماً صوتی • تایمر غیرقابل توقف تا پایان ماک"
                  : "امکان جابه‌جایی آزاد بین بخش‌ها، توقف تایمر، پخش چندباره صوت/ویدیو، بررسی فوری پاسخ‌ها و مشاهده متن مکالمات"}
              </p>
            </div>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 gap-1">
            <button
              type="button"
              onClick={() => handleModeSwitch("practice")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                !isSimulation
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
              }`}
            >
              🌱 تمرین آزاد
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch("simulator")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                isSimulation
                  ? "bg-rose-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
              }`}
            >
              🔒 شبیه‌ساز آزمون
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2 flex-wrap">
            {(
              [
                { id: "all", label: `همه ۲۸ آزمون (${mocks.length || 28})` },
                { id: "todo", label: `انجام‌نشده (${Math.max(0, (mocks.length || 28) - completedCount)})` },
                { id: "completed", label: `تکمیل‌شده (${completedCount})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterTab(t.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  filterTab === t.id
                    ? "bg-[var(--theme-primary)] text-white border-[var(--theme-primary)] shadow-2xs"
                    : "bg-surface text-text-muted hover:text-text-main border-card-border"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو (مثلاً Set 5 یا 12)..."
              className="w-full pr-9 pl-3 py-2 text-xs rounded-xl border border-card-border bg-surface text-text-main placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>
      </div>

      {/* 14 Paired Sets Grid */}
      {isLoading ? (
        <div className="p-12 text-center ui-card rounded-2xl border border-card-border space-y-3">
          <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-text-muted">در حال بارگذاری ۲۸ سری آزمون ماک CELPIP...</p>
        </div>
      ) : pairedSets.length === 0 ? (
        <div className="p-12 text-center ui-card rounded-2xl border border-card-border space-y-3">
          <p className="text-sm font-bold text-text-main">هیچ آزمون ماکی با این فیلتر یافت نشد.</p>
          <button
            type="button"
            onClick={() => {
              setFilterTab("all");
              setSearchQuery("");
            }}
            className="text-xs font-bold text-[var(--theme-primary)] cursor-pointer hover:underline"
          >
            نمایش همه ۲۸ آزمون ماک
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {pairedSets.map(({ setNumber, testA, testB }) => (
            <div
              key={setNumber}
              className="p-4 sm:p-5 rounded-2xl ui-card border border-card-border shadow-2xs space-y-3"
            >
              <div className="flex items-center justify-between border-b border-card-border pb-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-[var(--theme-primary)] text-white font-black text-xs flex items-center justify-center font-en">
                    #{setNumber}
                  </span>
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold text-text-main font-en" dir="ltr">
                      CELPIP Practice Pack • Set {setNumber} (Tests A & B)
                    </h2>
                    <p className="text-[11px] text-text-muted">
                      مجموعه {setNumber} از ۱۴ — شامل دو آزمون کامل و مستقل A و B
                    </p>
                  </div>
                </div>
                <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-surface border border-card-border text-[11px] font-bold text-text-muted">
                  ۲ آزمون کامل
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {renderMockTestCard(testA)}
                {renderMockTestCard(testB)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CelpipMocksHubPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-400">Loading CELPIP Full Mocks...</div>}>
      <CelpipMocksHubContent />
    </Suspense>
  );
}
