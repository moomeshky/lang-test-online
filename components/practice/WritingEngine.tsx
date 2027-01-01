"use client";

import React, { useEffect, useRef, useState } from "react";
import { EXAM_LABEL, type ExamQuestion } from "@/lib/questionsRepo";
import WritingFeedbackCard from "@/components/practice/WritingFeedbackCard";
import type { WritingEvaluationResponse } from "@/app/api/ai/evaluate-writing/route";
import { getSupabaseClient } from "@/lib/supabase";
import { useAIQuota } from "@/hooks/useAIQuota";
import { AIQuotaBadge } from "@/components/practice/AIQuotaBadge";
import { QuotaExceededModal } from "@/components/practice/QuotaExceededModal";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { recordLocalQuestionAttempt } from "@/lib/submissionsRepo";
import GhostWritingEditor from "@/components/practice/GhostWritingEditor";
import PteCoreMediaPlayer from "@/components/practice/PteCoreMediaPlayer";
import {
  CARD,
  TabBar,
  TtsButton,
  fmtTime,
  langFor,
  useCountdown,
} from "./shared";

export default function WritingEngine({
  q,
  mode = "practice",
}: {
  q: ExamQuestion;
  mode?: "simulator" | "practice";
}) {
  const c = q.content;
  const lang = langFor(q.exam_type);
  const total = q.duration_seconds ?? 1200;
  const timer = useCountdown();
  const [tab, setTab] = useState<"write" | "sample">("write");
  const [text, setText] = useState("");
  const [grading, setGrading] = useState(false);
  const [evaluation, setEvaluation] = useState<WritingEvaluationResponse | null>(null);
  const [error, setError] = useState("");
  const [showQuotaModal, setShowQuotaModal] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const editorContainerRef = useRef<HTMLDivElement | null>(null);
  const clipboardFallbackRef = useRef<string>("");

  const isPteWritingSummary =
    q.exam_type === "pte" &&
    ["swt", "we", "sst", "summarize_written_text", "write_email", "summarize_spoken_text"].includes(
      q.task_code
    );
  const isPteSst =
    q.exam_type === "pte" &&
    (q.task_code === "sst" || q.task_code === "summarize_spoken_text");
  const liveWordCount = text.trim() ? text.trim().split(/\s+/).filter(Boolean).length : 0;

  const getEditorTextarea = (): HTMLTextAreaElement | null =>
    editorContainerRef.current?.querySelector("textarea") ?? null;

  const handlePteCut = async () => {
    const ta = getEditorTextarea();
    if (!ta) return;
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    if (start === end) return;
    const selected = text.slice(start, end);
    clipboardFallbackRef.current = selected;
    try {
      await navigator.clipboard?.writeText(selected);
    } catch {}
    const next = text.slice(0, start) + text.slice(end);
    setText(next);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(start, start);
    });
  };

  const handlePteCopy = async () => {
    const ta = getEditorTextarea();
    if (!ta) return;
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    if (start === end) return;
    const selected = text.slice(start, end);
    clipboardFallbackRef.current = selected;
    try {
      await navigator.clipboard?.writeText(selected);
    } catch {}
    ta.focus();
  };

  const handlePtePaste = async () => {
    const ta = getEditorTextarea();
    let clip = clipboardFallbackRef.current;
    try {
      const fromNav = await navigator.clipboard?.readText();
      if (typeof fromNav === "string" && fromNav.length > 0) clip = fromNav;
    } catch {}
    if (!clip) return;
    if (!ta) {
      setText((prev) => prev + clip);
      return;
    }
    const start = ta.selectionStart ?? text.length;
    const end = ta.selectionEnd ?? text.length;
    const next = text.slice(0, start) + clip + text.slice(end);
    setText(next);
    const caret = start + clip.length;
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(caret, caret);
    });
  };

  const { quota, isLoading: quotaLoading, isExceeded, refreshQuota } = useAIQuota();

  const isSimulator = mode === "simulator";

  useEffect(() => {
    if (isSimulator) {
      timer.start(total, () => {
        alert("زمان استاندارد آزمون به پایان رسید! لطفاً پاسخ خود را ثبت کنید.");
      });
    } else {
      timer.reset(total);
    }
    setText("");
    setEvaluation(null);
    setError("");
    setTab("write");
    setShowTranscript(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.id, mode]);

  const min = q.min_words;
  const max = q.max_words;

  const normPrompt = String(c.prompt_text || "").toLowerCase().replace(/\s+/g, " ");
  const visibleEmailBullets = Array.isArray(c.email_bullets)
    ? c.email_bullets
        .map((b) => String(b || "").trim())
        .filter((b) => {
          const normB = b.toLowerCase().replace(/^[-•*]\s*/, "").replace(/\s+/g, " ").trim();
          return normB.length > 0 && !normPrompt.includes(normB);
        })
    : [];

  const taskPrompt = [
    c.passage_text,
    c.prompt_text,
    visibleEmailBullets.length > 0
      ? `Cover these points:\n- ${visibleEmailBullets.join("\n- ")}`
      : "",
    c.document_2 ? `Document 2:\n${c.document_2}` : "",
    c.audio_script && !c.prompt_text && !c.passage_text
      ? `Audio transcript:\n${c.audio_script}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const grade = async () => {
    if (isExceeded) {
      setShowQuotaModal(true);
      return;
    }
    if (!text.trim()) {
      setError("ابتدا متن خود را بنویسید.");
      return;
    }
    setGrading(true);
    setError("");
    try {
      let userId: string | undefined;
      let token: string | undefined;

      const supabase = getSupabaseClient();
      if (supabase) {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.user) {
            userId = session.user.id;
            token = session.access_token;
          }
        } catch {
          // ignore session check error
        }
      }

      const retryDelaysMs = [1500, 3000];
      let res: Response | null = null;
      let data: any = null;
      for (let attempt = 0; attempt <= retryDelaysMs.length; attempt++) {
        try {
          res = await fetch("/api/ai/evaluate-writing", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              exam: q.exam_type,
              question_id: q.id,
              task_id: q.task_code,
              task_type: `${q.task_title} — ${q.title}`,
              prompt_text: taskPrompt,
              user_response: text,
              time_spent: total - (timer.seconds || 0),
              user_id: userId,
            }),
          });
          data = await res.json().catch(() => ({}));
          const isRealQuota =
            data?.error === "QUOTA_EXCEEDED" || data?.error === "quota_exceeded";
          if (res.ok || isRealQuota) break;
          const isTransient = res.status === 503 || res.status === 429;
          if (!isTransient || attempt === retryDelaysMs.length) break;
          await new Promise((r) => setTimeout(r, retryDelaysMs[attempt]));
        } catch (netErr) {
          if (attempt === retryDelaysMs.length) throw netErr;
          await new Promise((r) => setTimeout(r, retryDelaysMs[attempt]));
        }
      }
      if (!res || !res.ok) {
        if (res?.status === 429 || data?.error === "QUOTA_EXCEEDED" || data?.error === "quota_exceeded") {
          setShowQuotaModal(true);
        }
        throw new Error(data?.message || data?.error || "خطا در ارزیابی نگارش");
      }
      setEvaluation(data as WritingEvaluationResponse);
      if (q?.id) {
        markQuestionAsSolved(q.id);
        recordLocalQuestionAttempt({
          questionId: q.id,
          score: (data as any)?.overall_score ?? null,
          benchmarkLevel:
            (data as any)?.estimated_benchmark ??
            (data as any)?.benchmark_level ??
            null,
          exam: q.exam_type === "pte" ? "pte-core" : q.exam_type || "pte-core",
        });
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("practice-submission-created", {
              detail: { questionId: q.id, exam: q.exam_type, skill: "writing" },
            })
          );
        }
      }
      refreshQuota();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در ارزیابی نگارش");
    } finally {
      setGrading(false);
    }
  };

  return (
    <div className="space-y-5">
      <TabBar
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "write", label: "✍️ نوشتن" },
          { id: "sample", label: "⭐ نمونه پاسخ (Band 9 / C1)" },
        ]}
      />

      {/* Official Pearson PTE Core SST Top 2-Line Instruction */}
      {isPteSst && (
        <div
          dir="ltr"
          className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed space-y-1"
        >
          <p className="font-semibold">
            You will hear a short report. Write a summary for a fellow student who was not present. You should write 20–30 words.
          </p>
          <p className="text-slate-600 dark:text-slate-300">
            You have 8 minutes to finish this task. Your response will be judged on the quality of your writing and on how well your response presents the key points presented in the report.
          </p>
        </div>
      )}

      {/* Source material */}
      <div className={`${isSimulator ? "rounded-sm border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs" : `${CARD} p-6`} ltr-box space-y-4`}>
        {(() => {
          const sstAudioScript = String(c.audio_script || (isPteSst ? c.passage_text : "") || "").trim();
          if (isPteSst && (sstAudioScript || c.audio_url)) {
            return (
              <div className="space-y-3">
                <PteCoreMediaPlayer
                  text={sstAudioScript}
                  audioUrl={c.audio_url}
                  lang={lang}
                  singlePlay={isSimulator}
                  countdownSeconds={5}
                  centered
                  resetKey={`${q.id}-${mode}`}
                />
                {sstAudioScript && (!isSimulator || Boolean(evaluation)) && (
                  <div dir="rtl" className="text-center">
                    <button
                      type="button"
                      onClick={() => setShowTranscript((p) => !p)}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      {showTranscript
                        ? "👁️ پنهان کردن متن صوتی (Transcript)"
                        : "👁️ نمایش متن فایل صوتی (Transcript)"}
                    </button>
                  </div>
                )}
                {sstAudioScript && showTranscript && (!isSimulator || Boolean(evaluation)) && (
                  <div
                    dir="ltr"
                    className="ltr-box p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line"
                  >
                    {sstAudioScript}
                  </div>
                )}
              </div>
            );
          }
          return c.audio_script ? (
            <div className="rtl-fa space-y-3" dir="rtl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <TtsButton
                  text={c.audio_script}
                  lang={lang}
                  singlePlay={isSimulator}
                  hideSpeed={isSimulator}
                  label={
                    isSimulator
                      ? lang.startsWith("fr")
                        ? "🔊 Écouter l'enregistrement (1 écoute)"
                        : "🔊 Play Official Audio (Plays Once)"
                      : "🔊 پخش متن شنیداری"
                  }
                />
                {(!isSimulator || Boolean(evaluation)) && (
                  <button
                    type="button"
                    onClick={() => setShowTranscript((p) => !p)}
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    {showTranscript
                      ? "👁️ پنهان کردن متن صوتی (Transcript)"
                      : "👁️ نمایش متن فایل صوتی (Transcript)"}
                  </button>
                )}
              </div>
              {showTranscript && (!isSimulator || Boolean(evaluation)) && (
                <div
                  dir="ltr"
                  className="ltr-box p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line"
                >
                  {c.audio_script}
                </div>
              )}
            </div>
          ) : null;
        })()}
        {c.passage_text && !isPteSst && (
          <p className="text-lg leading-relaxed whitespace-pre-line">
            {c.passage_text}
          </p>
        )}
        {c.prompt_text && !isPteSst && (
          <p className="text-lg leading-relaxed whitespace-pre-line">
            {c.prompt_text}
          </p>
        )}
        {visibleEmailBullets.length > 0 && (
          <ul className="list-disc ps-6 space-y-1 text-slate-700 dark:text-slate-300">
            {visibleEmailBullets.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        )}
        {c.document_2 && (
          <blockquote className="border-s-4 border-indigo-300 ps-4 text-slate-600 dark:text-slate-300 whitespace-pre-line">
            {c.document_2}
          </blockquote>
        )}
        {c.fa_translation && !isSimulator && (
          <p
            dir="rtl"
            className="text-sm text-slate-500 border-t border-slate-100 dark:border-slate-800 pt-3"
            style={{ textAlign: "start" }}
          >
            {c.fa_translation}
          </p>
        )}
      </div>

      {tab === "sample" ? (
        isSimulator && !evaluation ? (
          <div className={`${CARD} space-y-3 text-center py-8`}>
            <div className="text-3xl">🔒</div>
            <h3 className="font-bold text-slate-800 dark:text-slate-100">
              پاسخ نمونه در حالت شبیه‌ساز قفل است
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              جهت حفظ شرایط استاندارد آزمون، پاسخ نمونه و تحلیل هوش مصنوعی پس از
              نگارش و کلیک روی دکمه «ثبت نهایی و دریافت کارنامه» در دسترس قرار
              می‌گیرد.
            </p>
          </div>
        ) : (
          <div className={`${CARD} space-y-3`}>
            {c.sample_answer ? (
              <p className="ltr-box text-base leading-relaxed whitespace-pre-line">
                {c.sample_answer}
              </p>
            ) : (
              <p className="text-sm text-slate-500">
                نمونه پاسخی برای این سوال ثبت نشده است. می‌توانید آن را در بخش
                «مدیریت سوالات» اضافه کنید.
              </p>
            )}
            {c.explanation_fa && (
              <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line border-t border-slate-100 dark:border-slate-800 pt-3">
                {c.explanation_fa}
              </p>
            )}
          </div>
        )
      ) : (
        <>
          <div className={`${isSimulator ? "rounded-sm border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs" : `${CARD} p-6`} space-y-4`}>
            {/* Timer Banner: Strict unpauseable simulation timer (turns red < 60s) vs. pauseable practice controls */}
            {isSimulator ? (
              <div
                className={`p-3 rounded-sm border flex items-center justify-between text-xs transition-colors duration-200 select-none ${
                  timer.seconds <= 60 && timer.seconds > 0
                    ? "bg-rose-600 text-white border-rose-700 animate-pulse"
                    : "bg-[var(--theme-primary)] text-white border-[var(--theme-accent)]"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                  <span className="font-bold uppercase tracking-wider">
                    {timer.seconds <= 60 && timer.seconds > 0
                      ? "⚠️ Critical Time: Less than 60s remaining!"
                      : "Official Exam Lockdown • Timer Non-Pausable"}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] opacity-75">Time:</span>
                  <span className="font-mono font-black text-lg tracking-wider">
                    {fmtTime(timer.seconds)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                <div className="ltr-box flex items-center gap-2">
                  <span className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-mono font-bold">
                    {fmtTime(timer.seconds)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      timer.running ? timer.stop() : timer.start(timer.seconds || total)
                    }
                    className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium cursor-pointer hover:bg-slate-100"
                  >
                    {timer.running ? "⏸ Pause" : "▶ Start"}
                  </button>
                  <button
                    type="button"
                    onClick={() => timer.reset(total)}
                    className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium cursor-pointer hover:bg-slate-100"
                  >
                    ↺ Reset
                  </button>
                </div>
                <span className="text-xs text-indigo-700 dark:text-indigo-300 font-medium">
                  💡 Self-Paced Practice Mode
                </span>
              </div>
            )}

            <div ref={editorContainerRef} className="space-y-2.5">
              <GhostWritingEditor
                value={text}
                onChange={setText}
                exam={q.exam_type}
                taskId={q.task_code}
                taskTitle={q.title || `${EXAM_LABEL[q.exam_type]} Writing`}
                question={q}
                sampleAnswer={isPteSst ? String(c.sample_answer || "").trim() || undefined : c.sample_answer}
                goldenRewrite={evaluation?.model_rewrite_clb9}
                minWords={min ?? 150}
                maxWords={max ?? 250}
                isSimulation={isSimulator}
                disableGhost={isPteSst && !String(c.sample_answer || "").trim()}
                placeholder={
                  isSimulator
                    ? "Type your response here..."
                    : isPteSst && !String(c.sample_answer || "").trim()
                    ? "خلاصه ۲۰ تا ۳۰ کلمه‌ای خود را در این بخش تایپ کنید..."
                    : "پاسخ خود را در این بخش تایپ نمایید یا با فعال‌سازی سایه‌نویسی، ساختار استاندارد را تمرین کنید..."
                }
              />

              {isPteWritingSummary && (
                <div dir="ltr" className="space-y-2">
                  {/* Official Pearson Cut (left) / Copy (center) / Paste (right) */}
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs">
                    <button
                      type="button"
                      onClick={handlePteCut}
                      className="px-4 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                      Cut
                    </button>
                    <button
                      type="button"
                      onClick={handlePteCopy}
                      className="px-4 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={handlePtePaste}
                      className="px-4 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                      Paste
                    </button>
                  </div>
                  <div className="text-left text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums px-1">
                    Total Word Count: <span className="font-extrabold text-indigo-600 dark:text-indigo-400">{liveWordCount}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-3">
                <AIQuotaBadge
                  quota={quota}
                  isLoading={quotaLoading}
                  onClick={() => setShowQuotaModal(true)}
                />
                <span className="text-sm text-rose-600">{error}</span>
              </div>
              <button
                type="button"
                disabled={grading || isExceeded}
                onClick={() => {
                  if (isExceeded) {
                    setShowQuotaModal(true);
                    return;
                  }
                  grade();
                }}
                className={`px-5 py-2.5 text-white text-sm font-bold shadow-sm disabled:opacity-60 cursor-pointer transition ${
                  isExceeded
                    ? "bg-slate-400 dark:bg-slate-700 cursor-not-allowed"
                    : "bg-[var(--theme-primary)] hover:opacity-90 rounded-xl"
                }`}
              >
                {grading
                  ? "⏳ در حال تصحیح…"
                  : isExceeded
                  ? "🚫 پایان سهمیه امروز"
                  : isSimulator
                  ? "Submit Official Response"
                  : "ثبت و بررسی با هوش مصنوعی"}
              </button>
            </div>
          </div>

          {/* AI Rubric Feedback & Detailed Evaluation Card */}
          {(grading || evaluation) && (
            <WritingFeedbackCard
              evaluation={evaluation}
              isLoading={grading}
              userText={text}
              onRetry={grade}
            />
          )}

          {/* Quota Exceeded Modal */}
          <QuotaExceededModal
            isOpen={showQuotaModal}
            onClose={() => setShowQuotaModal(false)}
            quota={quota}
          />
        </>
      )}
    </div>
  );
}

