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
  Lock,
  Mic,
  PenTool,
  Play,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import { useIsOfficialSimulator } from "@/hooks/useIsOfficialSimulator";
import { getSupabaseClient } from "@/lib/supabase";
import {
  canAccessCelpipMock,
  formatAllowedExamsRestrictionFa,
  getEffectiveTierForExam,
  isExamRestrictedByPlan,
  parseAllowedExams,
  type AllowedExamKey,
  type EffectiveAccessTier,
} from "@/lib/accessPolicy";
import {
  fetchCelpipMockHistoryFromSupabase,
  getCelpipMockProgressMap,
  getCelpipMockCheckpointMap,
  normalizeCelpipMockSlug,
  pickBetterMockAttempt,
  resolveCelpipMockNumberFromSlug,
  type CelpipMockSummary,
  type MockAttemptRecord,
  type MockInProgressCheckpoint,
} from "@/lib/celpipMockTypes";
import { computeCelpipOverallClb } from "@/lib/celpipScoring";

function CelpipMocksHubContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const isSimulation = useIsOfficialSimulator();
  const { setActiveExam, setPracticeMode, setExamMode, openAuthModal } = usePlatform();
  const lastSyncedUrlModeRef = useRef<string | null>(null);

  const [mocks, setMocks] = useState<CelpipMockSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [accessTier, setAccessTier] = useState<EffectiveAccessTier>("free");
  const [allowedExams, setAllowedExams] = useState<AllowedExamKey[]>([]);
  const [tierLoaded, setTierLoaded] = useState(false);
  const [progressMap, setProgressMap] = useState<Record<string, MockAttemptRecord>>({});
  const [remoteHistory, setRemoteHistory] = useState<
    Array<MockAttemptRecord & { mock_title?: string; source: "supabase" }>
  >([]);
  const [checkpointMap, setCheckpointMap] = useState<Record<string, MockInProgressCheckpoint>>({});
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
    setCheckpointMap(getCelpipMockCheckpointMap());

    // Resolve user's effective access tier (guest / free / pro / beta / admin)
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
        const res = await fetch("/api/ai/quota?exam=celpip", { headers, cache: "no-store" });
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
    fetchCelpipMockHistoryFromSupabase().then((rows) => {
      if (!alive || rows.length === 0) return;
      setRemoteHistory(rows);
      setProgressMap((prev) => {
        const merged = { ...prev };
        for (const r of rows) {
          const canonical = normalizeCelpipMockSlug(r.slug);
          const existing = merged[canonical] || merged[r.slug];
          merged[canonical] = existing ? pickBetterMockAttempt(existing, r) : r;
        }
        return merged;
      });
    });
    const syncProgress = () => {
      const localMap = getCelpipMockProgressMap();
      setProgressMap((prev) => {
        const merged = { ...prev };
        for (const [k, loc] of Object.entries(localMap)) {
          const canonical = normalizeCelpipMockSlug(loc.slug || k);
          const existing = merged[canonical];
          merged[canonical] = existing ? pickBetterMockAttempt(existing, loc) : loc;
        }
        return merged;
      });
      setCheckpointMap(getCelpipMockCheckpointMap());
    };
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

  // Flat ordered list of Mock Tests 1..28 (no A/B letters)
  const filteredMocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mocks
      .map((m, i) => ({
        ...m,
        displayNumber: m.mock_number ?? (Number(String(m.slug).replace(/^mock-0?/, "")) || 0),
        fallbackOrder: i + 1,
      }))
      .filter((m) => {
        const completed = Boolean(progressMap[m.slug]);
        if (filterTab === "todo" && completed) return false;
        if (filterTab === "completed" && !completed) return false;
        if (q) {
          const hay = `mock test ${m.displayNumber} آزمون ماک ${m.displayNumber} ${m.title}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.displayNumber - b.displayNumber);
  }, [mocks, progressMap, filterTab, searchQuery]);

  const completedCount = useMemo(() => {
    return mocks.filter((m) => Boolean(progressMap[m.slug])).length;
  }, [mocks, progressMap]);

  const averageClb = useMemo(() => {
    const records = mocks.map((m) => progressMap[m.slug]).filter(Boolean);
    if (records.length === 0) return null;
    const sum = records.reduce(
      (acc, r) => acc + (r.overall_clb ?? r.average_objective_clb ?? 0),
      0
    );
    return (sum / records.length).toFixed(1);
  }, [mocks, progressMap]);

  const mockHistoryList = useMemo(() => {
    const bySlug = new Map<string, MockAttemptRecord & { mock_title?: string }>();

    // Merge Supabase records, picking the richest/newest record per mock slug
    for (const r of remoteHistory) {
      const canonicalSlug = normalizeCelpipMockSlug(r.slug);
      const normalized = { ...r, slug: canonicalSlug };
      const existing = bySlug.get(canonicalSlug);
      bySlug.set(
        canonicalSlug,
        existing ? pickBetterMockAttempt(existing, normalized) : normalized
      );
    }

    // Merge localStorage records so richer/newer local attempts NEVER get shadowed by empty 0/38 remote rows
    for (const loc of Object.values(progressMap)) {
      if (!loc?.slug) continue;
      const canonicalSlug = normalizeCelpipMockSlug(loc.slug);
      const normalized = { ...loc, slug: canonicalSlug };
      const existing = bySlug.get(canonicalSlug);
      bySlug.set(
        canonicalSlug,
        existing ? pickBetterMockAttempt(existing, normalized) : normalized
      );
    }

    return Array.from(bySlug.values()).sort(
      (a, b) => Date.parse(b.completed_at || "") - Date.parse(a.completed_at || "")
    );
  }, [remoteHistory, progressMap]);

  const effectiveCelpipTier = useMemo(
    () => getEffectiveTierForExam({ tier: accessTier, allowedExams }, "celpip"),
    [accessTier, allowedExams]
  );
  const celpipRestrictedByPlan = useMemo(
    () => isExamRestrictedByPlan({ tier: accessTier, allowedExams }, "celpip"),
    [accessTier, allowedExams]
  );

  const renderMockTestCard = (mock: CelpipMockSummary & { displayNumber: number }) => {
    const attempt = progressMap[mock.slug];
    const checkpoint = checkpointMap[mock.slug];
    const startHref = `/practice/celpip/mocks/${mock.slug}`;
    const isLocked = tierLoaded && !canAccessCelpipMock(mock.displayNumber, effectiveCelpipTier);
    const isGuestFreeMock1 = isLocked && effectiveCelpipTier === "guest" && mock.displayNumber === 1;

    return (
      <div
        key={mock.slug}
        className={`p-4 rounded-2xl glass-card flex flex-col justify-between gap-3 ${
          isLocked
            ? "opacity-90"
            : "hover:border-rose-400/80 dark:hover:border-rose-600/80 hover:-translate-y-0.5"
        }`}
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2" dir="rtl">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-rose-900 text-white text-xs font-black font-en flex items-center justify-center shrink-0 shadow-2xs">
                #{mock.displayNumber}
              </span>
              <div>
                <div className="text-sm font-extrabold text-text-main">
                  آزمون ماک شماره {mock.displayNumber}
                </div>
                <div className="text-[11px] font-en text-text-muted" dir="ltr">
                  CELPIP Mock Test {mock.displayNumber}
                </div>
              </div>
            </div>

            {attempt ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold">
                <CheckCircle2 className="w-3 h-3" />
                <span>CLB {attempt.overall_clb ?? attempt.average_objective_clb}</span>
              </span>
            ) : checkpoint ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 text-[11px] font-bold">
                <span>⏸ ناتمام</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-text-muted" dir="ltr">
                <Clock className="w-3 h-3" />
                <span>~{mock.duration_minutes || 160}m</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]" dir="ltr">
            <div className="px-2.5 py-1 rounded-lg bg-card border border-card-border inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-text-main">
              <Headphones className="w-3.5 h-3.5 text-violet-500 shrink-0" />
              <span className="font-bold">L:</span>
              <span className="font-mono text-text-muted">{mock.counts.listening_parts} parts</span>
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-card border border-card-border inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-text-main">
              <BookOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="font-bold">R:</span>
              <span className="font-mono text-text-muted">{mock.counts.reading_parts} parts</span>
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-card border border-card-border inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-text-main">
              <PenTool className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span className="font-bold">W:</span>
              <span className="font-mono text-text-muted">{mock.counts.writing_tasks} tasks</span>
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-card border border-card-border inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-text-main">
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

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-card-border min-w-0">
          {isLocked ? (
            <>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300 whitespace-nowrap">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isGuestFreeMock1
                    ? "رایگان با ساخت حساب کاربری"
                    : celpipRestrictedByPlan
                    ? formatAllowedExamsRestrictionFa(allowedExams)
                    : "ویژه نسخه Pro (آزمون‌های ۲ تا ۲۸)"}
                </span>
              </span>
              {isGuestFreeMock1 ? (
                <button
                  type="button"
                  onClick={() => openAuthModal("general_convert")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-900 hover:bg-rose-800 text-white text-xs font-bold shadow-xs transition whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>ورود رایگان و شروع ماک ۱</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300/80 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-bold whitespace-nowrap shrink-0">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>ارتقا به Pro</span>
                </span>
              )}
            </>
          ) : (
            <>
              {checkpoint ? (
                <span className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold truncate max-w-[210px]" title={checkpoint.stepLabel}>
                  💾 ادامه از: {checkpoint.stepLabel}
                </span>
              ) : (
                <span className="text-[11px] text-rose-800 dark:text-rose-300 font-semibold whitespace-nowrap">
                  🏁 ۴ مهارت متوالی • ~{mock.duration_minutes || 160} دقیقه
                </span>
              )}

              <Link
                href={startHref}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-900 hover:bg-rose-800 text-white text-xs font-bold shadow-xs transition whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                <span>
                  {checkpoint
                    ? "ادامه نشست ماک"
                    : attempt
                    ? "تکرار نشست ماک"
                    : "شروع نشست کامل ماک"}
                </span>
              </Link>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 pb-20" dir="rtl">
      {/* Slim Mock Banner (Same compact height as Practice/Simulator banners) */}
      <div className="p-3.5 rounded-2xl border border-rose-800/80 bg-gradient-to-l from-rose-950 via-rose-900 to-red-950 text-white shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm">
          <span className="text-lg">🎯</span>
          <div>
            <h1 className="font-extrabold text-white">
              آزمون‌های کامل ماک CELPIP (شماره ۱ تا ۲۸)
            </h1>
            <p className="text-[11px] text-rose-200/90 mt-0.5">
              اجرای متوالی ۴ مهارت (~۱۶۰ دقیقه) همراه با دستورالعمل رسمی، سوال دستگرمی و ذخیره خودکار محل توقف
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-xl bg-rose-950/70 border border-rose-700/70 font-bold text-rose-100">
            تکمیل‌شده: <span className="font-mono text-emerald-300">{completedCount}/{mocks.length || 28}</span>
          </span>
          {averageClb && (
            <span className="px-2.5 py-1 rounded-xl bg-emerald-950/70 border border-emerald-700/70 font-bold text-emerald-200 inline-flex items-center gap-1">
              <Award className="w-3.5 h-3.5" />
              <span>CLB {averageClb}</span>
            </span>
          )}
        </div>
      </div>

      {/* Compact "تاریخچه ماک‌های من" (My Mock History) */}
      {mockHistoryList.length > 0 && (
        <section className="p-4 rounded-2xl ui-card border border-card-border shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-text-main flex items-center gap-2">
              <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>تاریخچه ماک‌های من</span>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-surface border border-card-border text-text-muted">
                {mockHistoryList.length} آزمون
              </span>
            </h2>
            <span className="text-[11px] text-text-muted">
              بر اساس آخرین نمرات ثبت‌شده (L / R / W / S)
            </span>
          </div>

          <div className="space-y-2">
            {mockHistoryList.slice(0, 6).map((item, idx) => {
              const ov = computeCelpipOverallClb({
                listening: item.listening_clb,
                reading: item.reading_clb,
                writing: item.writing_clb ?? null,
                speaking: item.speaking_clb ?? null,
              });
              const overallScore = item.overall_clb ?? ov.overallClb ?? item.average_objective_clb;
              const lowestScore = item.lowest_clb ?? ov.lowestClb;
              const lowestSkill = item.lowest_skill ?? ov.lowestSkill;
              const mockNum = resolveCelpipMockNumberFromSlug(item.slug);
              const canonicalSlug = normalizeCelpipMockSlug(item.slug);
              const label = mockNum ? `آزمون ماک شماره ${mockNum}` : "آزمون ماک CELPIP";
              const dateStr = item.completed_at
                ? new Date(item.completed_at).toLocaleDateString("fa-IR", {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                  })
                : "—";

              return (
                <div
                  key={`${canonicalSlug}-${item.completed_at}-${idx}`}
                  className="p-3 rounded-xl bg-surface/70 border border-card-border flex flex-col lg:flex-row lg:items-center justify-between gap-2.5"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <Link
                      href={`/practice/celpip/mocks/${canonicalSlug}`}
                      className="text-xs sm:text-sm font-extrabold text-text-main hover:text-primary transition"
                    >
                      {label}
                    </Link>
                    <span className="text-[11px] text-text-muted">{dateStr}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span dir="ltr" className="px-2 py-0.5 rounded-md bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/20 font-en font-bold">
                      L: CLB {item.listening_clb}
                    </span>
                    <span dir="ltr" className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 font-en font-bold">
                      R: CLB {item.reading_clb}
                    </span>
                    <span dir="ltr" className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 font-en font-bold">
                      W: {typeof item.writing_clb === "number" ? `CLB ${item.writing_clb}` : "—"}
                    </span>
                    <span dir="ltr" className="px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20 font-en font-bold">
                      S: {typeof item.speaking_clb === "number" ? `CLB ${item.speaking_clb}` : "—"}
                    </span>

                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white font-bold inline-flex items-center gap-1">
                      <bdi dir="ltr" className="font-en">Overall: CLB {overallScore}</bdi>
                      {ov.isPartial && (
                        <span className="text-[10px] opacity-90">(موقتی {ov.scoredCount}/۴)</span>
                      )}
                    </span>

                    {lowestScore !== null && lowestSkill && (
                      <span
                        className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 font-bold"
                        title="کمترین مهارت (معیار Express Entry)"
                      >
                        کمترین:{" "}
                        <bdi dir="ltr" className="font-en">
                          {lowestSkill.toUpperCase()} CLB {lowestScore}
                        </bdi>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Compact Filters & Search Row */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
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
                  ? "bg-rose-900 text-white border-rose-900 shadow-2xs"
                  : "bg-card text-text-muted hover:text-text-main border-card-border"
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
            placeholder="جستجو (مثلاً 5 یا 18)..."
            className="w-full pr-9 pl-3 py-2 text-xs rounded-xl border border-card-border bg-card text-text-main placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-rose-800/20"
          />
        </div>
      </div>

      {/* 28 Mock Tests Grid (Mock Test 1..28) */}
      {isLoading ? (
        <div className="p-12 text-center ui-card rounded-2xl border border-card-border space-y-3">
          <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-text-muted">در حال بارگذاری ۲۸ آزمون ماک CELPIP...</p>
        </div>
      ) : filteredMocks.length === 0 ? (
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredMocks.map((mock) => renderMockTestCard(mock))}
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
