"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Clock,
  FileText,
  Lock,
  Play,
  RotateCcw,
  Award,
  Sparkles,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import { usePlatform } from "@/components/PlatformContext";

interface MockCatalogCard {
  id: string;
  exam_type: string;
  mock_index: number;
  title: string;
  difficulty: "easy" | "medium" | "hard" | "standard";
  is_free: boolean;
  is_locked: boolean;
  duration_minutes: number;
  duration_label: string;
  total_items: number;
  skill_chips: string[];
  attempt?: {
    id: string;
    status: string;
    current_slot_index: number;
    overall90?: number;
    overallClb?: string;
    updated_at?: string;
  } | null;
}

const DIFF_BADGES: Record<string, { label: string; cls: string }> = {
  easy: {
    label: "Easy",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  },
  medium: {
    label: "Standard",
    cls: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800",
  },
  standard: {
    label: "Standard",
    cls: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800",
  },
  hard: {
    label: "Hard",
    cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
  },
};

export default function PteCoreMockCatalogPage() {
  const { setActiveExam, openAuthModal } = usePlatform();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mocks, setMocks] = useState<MockCatalogCard[]>([]);
  const [isSignedIn, setIsSignedIn] = useState(false);

  useEffect(() => {
    setActiveExam("PTE Core");
  }, [setActiveExam]);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const sb = getSupabaseClient();
        const token = (await sb?.auth.getSession())?.data.session?.access_token;
        const res = await fetch("/api/mock-tests?exam=pte", {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: "no-store",
        });
        const data = await res.json();
        if (!alive) return;
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || "خطا در دریافت لیست آزمون‌های ماک");
        }
        setIsSignedIn(Boolean(data.isSignedIn));
        setMocks(Array.isArray(data.mocks) ? data.mocks : []);
      } catch (err) {
        if (alive) {
          setError(err instanceof Error ? err.message : "خطا در بارگذاری ماک‌ها");
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <main dir="rtl" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      {/* Header */}
      <section className="rounded-3xl border border-indigo-200/70 dark:border-indigo-900/60 bg-white/85 dark:bg-slate-900/80 backdrop-blur-md p-6 sm:p-8 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/80 dark:border-indigo-800/70 text-indigo-700 dark:text-indigo-300 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>شبیه‌ساز رسمی ۳ بخشی <bdi dir="ltr" className="font-en">PTE Core</bdi></span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              آزمون‌های کامل ماک{" "}
              <bdi dir="ltr" className="font-en text-indigo-600 dark:text-indigo-400">
                PTE Core
              </bdi>
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              ساختار دقیق ۶۵ سوالی (~۱ ساعت و ۴۰ دقیقه) شامل بخش‌های{" "}
              <bdi dir="ltr" className="font-en font-semibold">Speaking &amp; Writing</bdi>،{" "}
              <bdi dir="ltr" className="font-en font-semibold">Reading</bdi> و{" "}
              <bdi dir="ltr" className="font-en font-semibold">Listening</bdi> با تایمر واقعی، ذخیره و ادامه (Save &amp; Exit) و کارنامه دقیق از ۹۰.
            </p>
          </div>

          <Link
            href="/practice/pte-core"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>بازگشت به هاب PTE Core</span>
          </Link>
        </div>

        {mocks.some((m) => m.is_free) && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 pt-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/70 font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>آزمون ماک رایگان برای کاربران ثبت‌نام‌شده در دسترس است</span>
            </span>
          </div>
        )}
      </section>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm font-semibold">
          {error}
        </div>
      )}

      {/* Mock Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((k) => (
            <div
              key={k}
              className="h-64 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 animate-pulse"
            />
          ))}
        </div>
      ) : mocks.length === 0 ? (
        <div className="p-10 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-sm text-slate-500">
          هنوز آزمون ماکی برای PTE Core منتشر نشده است.
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {mocks.map((m) => {
            const diff = DIFF_BADGES[m.difficulty] || DIFF_BADGES.medium;
            const localSaved =
              typeof window !== "undefined"
                ? (() => {
                    try {
                      const raw = localStorage.getItem(`clbtrack_mock_attempt_${m.id}`);
                      return raw ? JSON.parse(raw) : null;
                    } catch {
                      return null;
                    }
                  })()
                : null;

            const attemptStatus = m.attempt?.status || localSaved?.status || null;
            const attemptScore = m.attempt?.overall90 ?? localSaved?.scores?.overall90 ?? null;
            const isInProgress = attemptStatus === "in_progress";
            const isCompleted = attemptStatus === "completed";

            return (
              <div
                key={m.id}
                className="rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-slate-900/85 backdrop-blur-md p-6 flex flex-col justify-between gap-5 shadow-2xs hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-700 transition"
              >
                <div className="space-y-4">
                  {/* Top Badges */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      dir="ltr"
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${diff.cls}`}
                    >
                      {diff.label}
                    </span>

                    {m.is_free ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
                        رایگان
                      </span>
                    ) : m.is_locked ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
                        <Lock className="w-3 h-3" />
                        <span>اشتراک Pro</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800">
                        باز شده
                      </span>
                    )}
                  </div>

                  {/* Title */}
                  <div>
                    <h2 dir="ltr" className="font-en text-lg font-black text-slate-900 dark:text-white text-start">
                      {m.title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1" dir="ltr">
                        <Clock className="w-3.5 h-3.5 text-indigo-500" />
                        {m.duration_label || "~1h 40m"}
                      </span>
                      <span className="inline-flex items-center gap-1" dir="ltr">
                        <FileText className="w-3.5 h-3.5 text-indigo-500" />
                        {m.total_items} Questions
                      </span>
                    </div>
                  </div>

                  {/* Skill Chips */}
                  <div className="flex flex-wrap gap-1.5" dir="ltr">
                    {m.skill_chips.map((chip) => (
                      <span
                        key={chip}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-semibold"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>

                  {/* Completed score badge */}
                  {isCompleted && attemptScore !== null && (
                    <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/70 text-xs">
                      <span className="font-bold text-emerald-800 dark:text-emerald-200">
                        آخرین نتیجه ثبت‌شده:
                      </span>
                      <span dir="ltr" className="font-en font-black text-emerald-700 dark:text-emerald-300">
                        {attemptScore} / 90
                      </span>
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="pt-2 space-y-2">
                  {m.is_locked ? (
                    <Link
                      href="/pricing"
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-bold transition"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>ارتقا به اشتراک حرفه‌ای</span>
                    </Link>
                  ) : !isSignedIn && m.is_free ? (
                    <button
                      type="button"
                      onClick={() => openAuthModal?.()}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>ورود رایگان و شروع آزمون</span>
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/mock/pte-core/${encodeURIComponent(m.id)}`}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition"
                      >
                        {isInProgress ? (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>ادامه آزمون</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5" />
                            <span>{isCompleted ? "شروع مجدد" : "شروع آزمون ماک"}</span>
                          </>
                        )}
                      </Link>

                      {isCompleted && (
                        <Link
                          href={`/mock/pte-core/${encodeURIComponent(m.id)}/result`}
                          className="inline-flex items-center justify-center gap-1 px-3.5 py-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition"
                        >
                          <Award className="w-3.5 h-3.5" />
                          <span>کارنامه</span>
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}
    </main>
  );
}
