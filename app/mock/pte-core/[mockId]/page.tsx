"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Headphones, BookOpen, ArrowRight, Loader2, Lock } from "lucide-react";
import Link from "next/link";
import { getSupabaseClient } from "@/lib/supabase";
import {
  createInitialPteTimersState,
  formatMmSs,
  type MockItemAnswer,
  type MockTestManifest,
  type MockTimersState,
} from "@/lib/mockEngine";
import type { ExamQuestion } from "@/lib/questionsRepo";
import PreTestSetupFlow from "@/components/mock/PreTestSetupFlow";
import MockExamShell from "@/components/mock/MockExamShell";
import MockItemRenderer from "@/components/mock/MockItemRenderer";

type RunnerStage = "setup" | "exam" | "transition_p2" | "transition_p3" | "submitting";

function getBlockTotalSec(blockId: string, standaloneSec?: number): number {
  if (standaloneSec && standaloneSec > 0) return standaloneSec;
  if (blockId === "p1_speaking") return 30 * 60;
  if (blockId === "p2_reading") return 30 * 60;
  if (blockId === "p3_listening") return 23 * 60;
  return 30 * 60;
}

function PteCoreMockRunnerInner() {
  const params = useParams();
  const router = useRouter();
  const mockId = decodeURIComponent(String(params?.mockId || ""));

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);

  const [manifest, setManifest] = useState<MockTestManifest | null>(null);
  const [questionsById, setQuestionsById] = useState<Record<string, ExamQuestion>>({});

  const [stage, setStage] = useState<RunnerStage>("setup");
  const [slotIdx, setSlotIdx] = useState(0);
  const [timers, setTimers] = useState<MockTimersState>(createInitialPteTimersState);
  const [answers, setAnswers] = useState<Record<string, MockItemAnswer>>({});
  const [breakCountdown, setBreakCountdown] = useState(120); // 02:00 before Part 3
  const [isSaving, setIsSaving] = useState(false);

  const storageKey = `clbtrack_mock_attempt_${mockId}`;
  const answersRef = useRef(answers);
  const timersRef = useRef(timers);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);
  useEffect(() => {
    timersRef.current = timers;
  }, [timers]);

  // Load hydrated mock + restore saved attempt (cloud or localStorage)
  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError(null);
      setLocked(false);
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
          if (data?.locked) setLocked(true);
          throw new Error(data?.error || "آزمون ماک بارگذاری نشد.");
        }

        const loadedManifest: MockTestManifest = data.manifest;
        setManifest(loadedManifest);
        setQuestionsById(data.questionsById || {});

        // Restore in-progress attempt (cloud takes precedence over localStorage)
        let saved = data.attempt?.status === "in_progress" ? data.attempt : null;
        if (!saved && typeof window !== "undefined") {
          try {
            const raw = localStorage.getItem(storageKey);
            const parsed = raw ? JSON.parse(raw) : null;
            if (parsed?.status === "in_progress") saved = parsed;
          } catch {}
        }

        if (saved) {
          const restoredIdx = Math.min(
            Math.max(0, Number(saved.current_slot_index || 0)),
            Math.max(0, loadedManifest.items.length - 1)
          );
          setSlotIdx(restoredIdx);
          if (saved.timers_state) setTimers(saved.timers_state);
          if (saved.answers) setAnswers(saved.answers);
          const restoredStage = saved.current_stage;
          if (
            restoredStage === "exam" ||
            restoredStage === "transition_p2" ||
            restoredStage === "transition_p3"
          ) {
            setStage(restoredStage);
          } else {
            setStage("exam");
          }
        }
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : "خطا در بارگذاری ماک");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [mockId, storageKey]);

  const currentSlot = useMemo(
    () => manifest?.items[slotIdx] || null,
    [manifest, slotIdx]
  );

  // Sync standalone item timer when entering a standalone slot (swt=600, we=540, sst=480)
  useEffect(() => {
    if (stage !== "exam" || !currentSlot) return;
    if (currentSlot.standaloneTimerSec) {
      setTimers((prev) => ({
        ...prev,
        item_remaining:
          prev.item_remaining !== null && prev.item_remaining > 0
            ? prev.item_remaining
            : currentSlot.standaloneTimerSec!,
      }));
    } else {
      setTimers((prev) => (prev.item_remaining !== null ? { ...prev, item_remaining: null } : prev));
    }
  }, [stage, currentSlot]);

  const persistProgress = useCallback(
    async (
      nextStage: RunnerStage,
      nextSlotIdx: number,
      nextTimers: MockTimersState,
      nextAnswers: Record<string, MockItemAnswer>
    ) => {
      const localRecord = {
        mock_id: mockId,
        exam_type: "pte",
        status: "in_progress",
        current_stage: nextStage,
        current_slot_index: nextSlotIdx,
        timers_state: nextTimers,
        answers: nextAnswers,
        updated_at: new Date().toISOString(),
      };
      try {
        localStorage.setItem(storageKey, JSON.stringify(localRecord));
      } catch {}

      try {
        const sb = getSupabaseClient();
        const token = (await sb?.auth.getSession())?.data.session?.access_token;
        await fetch(`/api/mock-tests/${encodeURIComponent(mockId)}/attempt`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            action: "save",
            examType: "pte",
            current_stage: nextStage,
            current_slot_index: nextSlotIdx,
            timers_state: nextTimers,
            answers: nextAnswers,
          }),
        });
      } catch {}
    },
    [mockId, storageKey]
  );

  const handleSubmitFullMock = useCallback(async () => {
    setStage("submitting");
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
          action: "submit",
          examType: "pte",
          timers_state: timersRef.current,
          answers: answersRef.current,
        }),
      });
      const data = await res.json();
      if (data?.ok && data?.report) {
        try {
          localStorage.setItem(
            storageKey,
            JSON.stringify({
              mock_id: mockId,
              exam_type: "pte",
              status: "completed",
              current_stage: "completed",
              answers: answersRef.current,
              scores: data.report,
              completed_at: new Date().toISOString(),
            })
          );
        } catch {}
      }
    } catch {}
    router.replace(`/mock/pte-core/${encodeURIComponent(mockId)}/result`);
  }, [mockId, router, storageKey]);

  const advanceToNextSlot = useCallback(() => {
    if (!manifest || !currentSlot) return;
    const nextIdx = slotIdx + 1;
    if (nextIdx >= manifest.items.length) {
      void handleSubmitFullMock();
      return;
    }

    const nextSlot = manifest.items[nextIdx];
    const nextTimers: MockTimersState = {
      ...timersRef.current,
      item_remaining: nextSlot.standaloneTimerSec ?? null,
    };
    setTimers(nextTimers);
    setSlotIdx(nextIdx);

    // Trigger official transition screens between Part 1 -> Part 2 and Part 2 -> Part 3
    if (currentSlot.partIndex === 1 && nextSlot.partIndex === 2) {
      setStage("transition_p2");
      void persistProgress("transition_p2", nextIdx, nextTimers, answersRef.current);
      return;
    }
    if (currentSlot.partIndex === 2 && nextSlot.partIndex === 3) {
      setBreakCountdown(120);
      setStage("transition_p3");
      void persistProgress("transition_p3", nextIdx, nextTimers, answersRef.current);
      return;
    }

    void persistProgress("exam", nextIdx, nextTimers, answersRef.current);
  }, [manifest, currentSlot, slotIdx, handleSubmitFullMock, persistProgress]);

  // Active exam countdown timer
  useEffect(() => {
    if (stage !== "exam" || !currentSlot) return;
    const interval = window.setInterval(() => {
      setTimers((prev) => {
        if (currentSlot.standaloneTimerSec) {
          const next = Math.max(0, (prev.item_remaining ?? currentSlot.standaloneTimerSec) - 1);
          if (next === 0) {
            window.setTimeout(() => advanceToNextSlot(), 0);
          }
          return { ...prev, item_remaining: next };
        }
        const key = currentSlot.blockId as "p1_speaking" | "p2_reading" | "p3_listening";
        const curVal = typeof prev[key] === "number" ? prev[key] : 0;
        const nextVal = Math.max(0, curVal - 1);
        return { ...prev, [key]: nextVal };
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [stage, currentSlot, advanceToNextSlot]);

  // 02:00 break countdown before Part 3
  useEffect(() => {
    if (stage !== "transition_p3") return;
    if (breakCountdown <= 0) {
      setStage("exam");
      return;
    }
    const t = window.setTimeout(() => setBreakCountdown((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [stage, breakCountdown]);

  const handleSaveAndExit = async () => {
    setIsSaving(true);
    await persistProgress(stage, slotIdx, timersRef.current, answersRef.current);
    setIsSaving(false);
    router.push("/mock/pte-core");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 dark:bg-slate-950 gap-2 text-sm font-bold text-slate-600 dark:text-slate-300">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
        <span>در حال آماده‌سازی آزمون کامل ماک...</span>
      </div>
    );
  }

  if (error || !manifest) {
    return (
      <div dir="rtl" className="min-h-screen flex items-center justify-center bg-slate-100 dark:bg-slate-950 p-4">
        <div className="max-w-md w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4 shadow-sm">
          {locked && (
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 mx-auto flex items-center justify-center">
              <Lock className="w-6 h-6" />
            </div>
          )}
          <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
            {error || "آزمون ماک یافت نشد."}
          </p>
          <div className="flex items-center justify-center gap-2.5">
            <Link
              href="/mock/pte-core"
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              بازگشت به لیست ماک‌ها
            </Link>
            {locked && (
              <Link
                href="/pricing"
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
              >
                مشاهده اشتراک حرفه‌ای
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (stage === "setup") {
    return (
      <PreTestSetupFlow
        mockTitle={manifest.title}
        onExit={() => router.push("/mock/pte-core")}
        onComplete={() => {
          setStage("exam");
          void persistProgress("exam", 0, timersRef.current, answersRef.current);
        }}
      />
    );
  }

  if (stage === "transition_p2") {
    return (
      <div dir="ltr" className="min-h-screen bg-slate-100 dark:bg-slate-950 flex flex-col">
        <header className="bg-[#0f2942] text-white px-6 py-3 font-bold text-sm">
          {manifest.title} — Part 2: Reading
        </header>
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-xl w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <BookOpen className="w-6 h-6" />
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              Part 2: Reading
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              You are about to begin <strong>Part 2: Reading</strong> (16 items). You will have a shared <strong>30:00</strong> timer for the entire Reading section. Manage your pace carefully across all 16 questions.
            </p>
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={handleSaveAndExit}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Save and Exit
              </button>
              <button
                type="button"
                onClick={() => setStage("exam")}
                className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-[#0073b1] hover:bg-[#005f94] text-white text-sm font-bold cursor-pointer"
              >
                <span>Begin Reading</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (stage === "transition_p3") {
    return (
      <div dir="ltr" className="min-h-screen bg-slate-100 dark:bg-slate-950 flex flex-col">
        <header className="bg-[#0f2942] text-white px-6 py-3 flex items-center justify-between font-bold text-sm">
          <span>{manifest.title} — Part 3: Listening</span>
          <span className="font-mono text-sky-200">Break: {formatMmSs(breakCountdown)}</span>
        </header>
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-xl w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Headphones className="w-6 h-6" />
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              You are about to begin Part 3 of the exam: Listening
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Remember to put your headphones on before beginning this section. Part 3 starts with <strong>Summarize Spoken Text</strong> (08:00 standalone timer), followed by 14 Listening items with a shared <strong>23:00</strong> timer.
            </p>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-700 dark:text-slate-200">
              Auto-starting in: {formatMmSs(breakCountdown)}
            </div>
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={handleSaveAndExit}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Save and Exit
              </button>
              <button
                type="button"
                onClick={() => setStage("exam")}
                className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-[#0073b1] hover:bg-[#005f94] text-white text-sm font-bold cursor-pointer"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (stage === "submitting" || !currentSlot) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-950 gap-3 text-sm font-bold text-slate-700 dark:text-slate-200">
        <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
        <span>در حال ثبت پاسخ‌ها و محاسبه کارنامه رسمی ماک...</span>
      </div>
    );
  }

  const totalBlockSec = getBlockTotalSec(currentSlot.blockId, currentSlot.standaloneTimerSec);
  const remainingSec = currentSlot.standaloneTimerSec
    ? timers.item_remaining ?? currentSlot.standaloneTimerSec
    : (timers[currentSlot.blockId as "p1_speaking" | "p2_reading" | "p3_listening"] ?? totalBlockSec);

  return (
    <MockExamShell
      mockTitle={manifest.title}
      partLabel={`${currentSlot.partTitle} • ${currentSlot.taskCode.toUpperCase()}`}
      remainingSec={remainingSec}
      totalBlockSec={totalBlockSec}
      itemIndex={currentSlot.blockItemIndex}
      itemTotal={currentSlot.blockItemTotal}
      isSaving={isSaving}
      isLastItem={slotIdx >= manifest.items.length - 1}
      onSaveAndExit={handleSaveAndExit}
      onConfirmNext={advanceToNextSlot}
    >
      <MockItemRenderer
        slot={currentSlot}
        question={questionsById[currentSlot.questionId]}
        initialAnswer={answers[String(currentSlot.slotIndex)]}
        onAnswerChange={(ans) => {
          setAnswers((prev) => ({
            ...prev,
            [String(currentSlot.slotIndex)]: ans,
          }));
        }}
      />
    </MockExamShell>
  );
}

export default function PteCoreMockRunnerPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-100 dark:bg-slate-950 gap-2 text-sm font-bold text-slate-600 dark:text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
          <span>در حال آماده‌سازی آزمون کامل ماک...</span>
        </div>
      }
    >
      <PteCoreMockRunnerInner />
    </Suspense>
  );
}
