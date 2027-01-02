"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Award,
  ExternalLink,
  Loader2,
  RefreshCw,
  ArrowRight,
  BarChart3,
  X,
} from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import type {
  MockItemAnswer,
  MockItemScore,
  MockScoreReport,
  MockSkill,
  MockTestManifest,
} from "@/lib/mockEngine";
import type { ExamQuestion } from "@/lib/questionsRepo";
import { buildAdminQuestionPracticeHref } from "@/lib/adminExamRegistry";

const SKILL_TABS: Array<{ key: MockSkill; label: string; color: string }> = [
  { key: "speaking", label: "Speaking", color: "bg-rose-500" },
  { key: "writing", label: "Writing", color: "bg-indigo-500" },
  { key: "reading", label: "Reading", color: "bg-teal-500" },
  { key: "listening", label: "Listening", color: "bg-amber-500" },
];

function PteCoreMockResultInner() {
  const params = useParams();
  const mockId = decodeURIComponent(String(params?.mockId || ""));
  const storageKey = `clbtrack_mock_attempt_${mockId}`;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [manifest, setManifest] = useState<MockTestManifest | null>(null);
  const [questionsById, setQuestionsById] = useState<Record<string, ExamQuestion>>({});
  const [answers, setAnswers] = useState<Record<string, MockItemAnswer>>({});
  const [report, setReport] = useState<MockScoreReport | null>(null);

  const [activeTab, setActiveTab] = useState<MockSkill>("speaking");
  const [gradingSlot, setGradingSlot] = useState<number | null>(null);
  const [modalScore, setModalScore] = useState<MockItemScore | null>(null);
  const autoGradingStartedRef = useRef(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const sb = getSupabaseClient();
        const token = (await sb?.auth.getSession())?.data.session?.access_token;
        const res = await fetch(`/api/mock-tests/${encodeURIComponent(mockId)}?exam=pte`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: "no-store",
        });
        const data = await res.json();
        if (!alive) return;
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || "کارنامه آزمون یافت نشد.");
        }
        setManifest(data.manifest);
        setQuestionsById(data.questionsById || {});

        let loadedAnswers = data.attempt?.answers || {};
        let loadedScores: MockScoreReport | null = data.attempt?.scores || null;

        if (!loadedScores && typeof window !== "undefined") {
          try {
            const raw = localStorage.getItem(storageKey);
            const parsed = raw ? JSON.parse(raw) : null;
            if (parsed?.scores) {
              loadedScores = parsed.scores;
              loadedAnswers = parsed.answers || loadedAnswers;
            }
          } catch {}
        }

        setAnswers(loadedAnswers);
        setReport(loadedScores);
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : "خطا در بارگذاری کارنامه");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [mockId, storageKey]);

  const gradeSingleAiSlot = useCallback(
    async (slotIndex: number, currentReport: MockScoreReport) => {
      setGradingSlot(slotIndex);
      try {
        const sb = getSupabaseClient();
        const token = (await sb?.auth.getSession())?.data.session?.access_token;
        const res = await fetch(`/api/mock-tests/${encodeURIComponent(mockId)}/attempt`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            action: "grade_ai_item",
            examType: "pte",
            slotIndex,
            answer: answers[String(slotIndex)],
            existingItemScores: currentReport.items,
          }),
        });
        const data = await res.json();
        if (res.ok && data?.ok && data?.report) {
          setReport(data.report);
          try {
            const raw = localStorage.getItem(storageKey);
            const parsed = raw ? JSON.parse(raw) : {};
            localStorage.setItem(
              storageKey,
              JSON.stringify({ ...parsed, scores: data.report })
            );
          } catch {}
          return data.report as MockScoreReport;
        }
      } catch {}
      finally {
        setGradingSlot(null);
      }
      return currentReport;
    },
    [answers, mockId, storageKey]
  );

  // Progressively grade pending Speaking/Writing AI slots automatically on first open
  useEffect(() => {
    if (!report || autoGradingStartedRef.current) return;
    if (!report.pendingAiSlots || report.pendingAiSlots.length === 0) return;
    autoGradingStartedRef.current = true;

    let alive = true;
    (async () => {
      let cur = report;
      for (const sIdx of report.pendingAiSlots) {
        if (!alive) break;
        cur = await gradeSingleAiSlot(sIdx, cur);
      }
    })();

    return () => {
      alive = false;
    };
  }, [report, gradeSingleAiSlot]);

  const tabSlots = useMemo(() => {
    if (!manifest) return [];
    return manifest.items.filter((it) => it.skill === activeTab);
  }, [manifest, activeTab]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center gap-2 text-sm font-bold text-slate-600 dark:text-slate-300">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
        <span>در حال بارگذاری کارنامه...</span>
      </div>
    );
  }

  if (error || !manifest || !report) {
    return (
      <main dir="rtl" className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
          {error || "هنوز کارنامه‌ای برای این آزمون ماک ثبت نشده است."}
        </p>
        <Link
          href={`/mock/pte-core/${encodeURIComponent(mockId)}`}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold"
        >
          شروع آزمون ماک
        </Link>
      </main>
    );
  }

  const skillOrder: Array<{ key: MockSkill; label: string; bar: string }> = [
    { key: "listening", label: "Listening", bar: "bg-amber-500" },
    { key: "reading", label: "Reading", bar: "bg-teal-500" },
    { key: "speaking", label: "Speaking", bar: "bg-rose-500" },
    { key: "writing", label: "Writing", bar: "bg-indigo-500" },
  ];

  return (
    <main dir="rtl" className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-7">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Award className="w-6 h-6 text-indigo-600" />
            <span>کارنامه رسمی — <bdi dir="ltr" className="font-en">{manifest.title}</bdi></span>
          </h1>
          {report.pendingAiSlots.length > 0 && (
            <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 mt-1 flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>
                در حال ارزیابی هوشمند {report.pendingAiSlots.length} آیتم Speaking/Writing باقیمانده...
              </span>
            </p>
          )}
        </div>

        <Link
          href="/mock/pte-core"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>لیست آزمون‌های ماک</span>
        </Link>
      </div>

      {/* Top Summary: Overall /90 + 4 Horizontal Skill Bars */}
      <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-xs grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        <div className="md:col-span-4 flex flex-col items-center justify-center text-center p-5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/70 space-y-1.5">
          <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider">
            Overall Score
          </span>
          <div dir="ltr" className="font-en text-5xl font-black text-indigo-700 dark:text-indigo-300">
            {report.overall90}
            <span className="text-lg font-bold text-slate-400"> / 90</span>
          </div>
          <span dir="ltr" className="px-3 py-0.5 rounded-full bg-indigo-600 text-white text-xs font-bold">
            {report.overallClb}
          </span>
        </div>

        <div className="md:col-span-8 space-y-4" dir="ltr">
          {skillOrder.map((s) => {
            const sk = report.skills[s.key];
            const pct = Math.min(100, Math.max(10, Math.round((sk.score90 / 90) * 100)));
            return (
              <div key={s.key} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm font-bold">
                  <span className="text-slate-800 dark:text-slate-100">{s.label}</span>
                  <span className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                      {sk.clb}
                    </span>
                    <span className="font-mono text-slate-900 dark:text-white">
                      {sk.score90} / 90
                    </span>
                  </span>
                </div>
                <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${s.bar} transition-all duration-500`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom Tabs: Speaking, Writing, Reading, Listening */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          {SKILL_TABS.map((t) => {
            const active = activeTab === t.key;
            const count = manifest.items.filter((i) => i.skill === t.key).length;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                dir="ltr"
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                  active
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                {t.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="space-y-4">
          {tabSlots.map((slot) => {
            const sc = report.items[String(slot.slotIndex)];
            const ans = answers[String(slot.slotIndex)];
            const q = questionsById[slot.questionId];
            const c = (q?.content || {}) as Record<string, any>;
            const promptSnippet = String(
              c.passage_text || c.prompt_text || c.audio_script || q?.title || ""
            ).slice(0, 320);
            const practiceHref = buildAdminQuestionPracticeHref(
              "pte",
              slot.skill,
              slot.taskCode,
              slot.questionId
            );
            const isBusy = gradingSlot === slot.slotIndex;

            return (
              <div
                key={slot.slotIndex}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-2xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <div className="flex flex-wrap items-center gap-2" dir="ltr">
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-mono text-xs font-bold uppercase">
                      {slot.taskCode}
                    </span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      #{slot.slotIndex + 1} — {q?.title || slot.title || slot.questionId}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {sc?.status === "pending" || isBusy ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 text-xs font-bold">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>در حال ارزیابی...</span>
                      </span>
                    ) : sc?.kind === "objective" ? (
                      <span
                        dir="ltr"
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-mono text-xs font-bold"
                      >
                        Score: {sc.earned} / {sc.max}
                      </span>
                    ) : (
                      <span
                        dir="ltr"
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-mono text-xs font-bold"
                      >
                        {sc?.score90 ?? 10} / 90
                      </span>
                    )}

                    {sc?.kind === "ai" && (
                      <>
                        {sc.components && sc.components.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setModalScore(sc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-50 dark:hover:bg-indigo-950/50 cursor-pointer"
                          >
                            <BarChart3 className="w-3.5 h-3.5" />
                            <span>تحلیل معیارها</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void gradeSingleAiSlot(slot.slotIndex, report)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3 h-3 ${isBusy ? "animate-spin" : ""}`} />
                          <span>ارزیابی مجدد</span>
                        </button>
                      </>
                    )}

                    <Link
                      href={practiceHref}
                      target="_blank"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold hover:text-indigo-600"
                    >
                      <span>تمرین مجزا</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </div>

                {promptSnippet && (
                  <p dir="ltr" className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {promptSnippet}
                    {promptSnippet.length >= 320 ? "..." : ""}
                  </p>
                )}

                {ans?.audioUrl && (
                  <div className="pt-1">
                    <audio controls src={ans.audioUrl} className="w-full max-w-md h-9" />
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-1">
                    <div className="font-bold text-slate-500">پاسخ شما:</div>
                    <div dir="ltr" className="text-slate-800 dark:text-slate-100 whitespace-pre-line">
                      {sc?.userDisplay || ans?.text || ans?.transcript || "(بدون پاسخ)"}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/50 space-y-1">
                    <div className="font-bold text-emerald-700 dark:text-emerald-300">
                      پاسخ صحیح / نمونه:
                    </div>
                    <div dir="ltr" className="text-slate-800 dark:text-slate-100 whitespace-pre-line">
                      {sc?.correctDisplay || String(c.sample_answer || "—")}
                    </div>
                  </div>
                </div>

                {sc?.feedbackFa && (
                  <div className="p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/50 text-xs text-slate-700 dark:text-slate-200">
                    {sc.feedbackFa}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* AI Component Breakdown Modal */}
      {modalScore && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                تحلیل معیارهای نمره‌دهی (<bdi dir="ltr" className="font-en uppercase">{modalScore.taskCode}</bdi>)
              </h3>
              <button
                type="button"
                onClick={() => setModalScore(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3" dir="ltr">
              {(modalScore.components || []).map((comp) => (
                <div key={comp.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-800 dark:text-slate-100">{comp.label}</span>
                    <span className="font-mono text-indigo-600 dark:text-indigo-400">
                      {comp.score} / {comp.max}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-indigo-500 rounded-full"
                      style={{ width: `${Math.min(100, Math.round((comp.score / Math.max(1, comp.max)) * 100))}%` }}
                    />
                  </div>
                  {comp.note && <p className="text-[11px] text-slate-500">{comp.note}</p>}
                </div>
              ))}
            </div>

            {modalScore.feedbackFa && (
              <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl">
                {modalScore.feedbackFa}
              </p>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

export default function PteCoreMockResultPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center gap-2 text-sm font-bold text-slate-600 dark:text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
          <span>در حال بارگذاری کارنامه...</span>
        </div>
      }
    >
      <PteCoreMockResultInner />
    </Suspense>
  );
}
