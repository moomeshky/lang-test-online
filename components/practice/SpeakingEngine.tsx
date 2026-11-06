"use client";

import React, { useEffect, useRef, useState } from "react";
import { EXAM_LABEL, type ExamQuestion } from "@/lib/questionsRepo";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { recordLocalQuestionAttempt } from "@/lib/submissionsRepo";
import { useAIQuota } from "@/hooks/useAIQuota";
import { AIQuotaBadge } from "@/components/practice/AIQuotaBadge";
import { QuotaExceededModal } from "@/components/practice/QuotaExceededModal";
import { getPreferredCompressedAudioMimeType } from "@/components/common/ExamAudioRecorder";
import {
  CARD,
  TabBar,
  TtsButton,
  countWords,
  diffWords,
  fmtTime,
  langFor,
  useCountdown,
} from "./shared";

interface SpeechRec {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((e: {
        resultIndex: number;
        results: ArrayLike<
          ArrayLike<{ transcript: string }> & { isFinal: boolean }
        >;
      }) => void)
    | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeakingResult {
  overall_score: string;
  numeric_score: number;
  dimension_scores?: Record<
    string,
    { score: number; maxScore: number; commentFa: string }
  >;
  spoken_errors?: {
    original_spoken: string;
    natural_correction: string;
    category: string;
    explanation_fa: string;
  }[];
  persian_coaching_summary?: string;
  native_sample_transcript?: string;
}

type Stage = "idle" | "prep" | "rec" | "done";

function ChartView({ q }: { q: ExamQuestion }) {
  const d = q.content.chart_data;
  if (!d) return null;
  const max = Math.max(
    1,
    ...d.series.flatMap((s) => [s.value1, s.value2 ?? 0])
  );
  return (
    <div className="space-y-2">
      <div className="text-sm font-semibold">{d.chartTitle}</div>
      <div className="flex items-end gap-4 h-44 border-b border-slate-200 dark:border-slate-700 px-2">
        {d.series.map((s) => (
          <div
            key={s.label}
            className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
          >
            <div className="flex items-end gap-1 h-full w-full justify-center">
              <div
                className="w-5 rounded-t bg-indigo-500"
                style={{ height: `${(s.value1 / max) * 100}%` }}
                title={String(s.value1)}
              />
              {s.value2 !== undefined && (
                <div
                  className="w-5 rounded-t bg-emerald-500"
                  style={{ height: `${(s.value2 / max) * 100}%` }}
                  title={String(s.value2)}
                />
              )}
            </div>
            <span className="text-[11px] text-slate-500 text-center">
              {s.label}
            </span>
          </div>
        ))}
      </div>
      <div className="text-xs text-slate-500">
        {d.unitLabel}
        {d.series1Name && ` · ■ ${d.series1Name}`}
        {d.series2Name && ` · ■ ${d.series2Name}`}
      </div>
    </div>
  );
}

export default function SpeakingEngine({
  q,
  mode = "practice",
}: {
  q: ExamQuestion;
  mode?: "simulator" | "practice";
}) {
  const c = q.content;
  const lang = langFor(q.exam_type);
  const code = q.task_code;
  const isReadAloud = code === "ra" || code === "read_aloud";
  const isAudioPrompt = code === "rs" || code === "asq";

  const raPassage =
    c.passage_text || c.prompt_text || c.audio_script || c.sample_answer || "";

  const reference = isReadAloud
    ? raPassage
    : code === "rs"
      ? c.audio_script || c.passage_text || c.prompt_text
      : code === "asq"
        ? typeof c.correct_answer === "string"
          ? c.correct_answer
          : undefined
        : undefined;

  const prepSecs = q.prep_seconds ?? 0;
  const recSecs = q.duration_seconds ?? 60;

  const [stage, setStage] = useState<Stage>("idle");
  const [tab, setTab] = useState<"practice" | "sample">("practice");
  const [showTips, setShowTips] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [micError, setMicError] = useState("");
  const [grading, setGrading] = useState(false);
  const [result, setResult] = useState<SpeakingResult | null>(null);
  const [error, setError] = useState("");
  const [usedSeconds, setUsedSeconds] = useState(0);
  const [showQuotaModal, setShowQuotaModal] = useState(false);
  const { quota, isLoading: quotaLoading, isExceeded, refreshQuota } = useAIQuota();

  const timer = useCountdown();
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recogRef = useRef<SpeechRec | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);

  const cleanup = () => {
    timer.stop();
    try {
      recogRef.current?.stop();
    } catch {}
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {}
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    setStage("idle");
    setTranscript("");
    setAudioUrl("");
    setResult(null);
    setError("");
    setMicError("");
    setTab("practice");
    timer.reset(0);
    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.id]);

  const finishRecording = () => {
    setUsedSeconds(Math.round((Date.now() - startedAtRef.current) / 1000));
    cleanup();
    setStage("done");
  };

  const beginRecording = async () => {
    setMicError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1, // Mono channel to ensure 32 kbps produces minimal file size
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = getPreferredCompressedAudioMimeType();
      const recorderOptions: MediaRecorderOptions = {
        audioBitsPerSecond: 32000, // High-efficiency 32 kbps compression (<300KB/min)
      };
      if (mimeType) {
        recorderOptions.mimeType = mimeType;
      }

      const rec = new MediaRecorder(stream, recorderOptions);
      rec.ondataavailable = (e) =>
        e.data.size && chunksRef.current.push(e.data);
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType || "audio/webm" });
        setAudioUrl(URL.createObjectURL(blob));
      };
      rec.start(250);
      recorderRef.current = rec;

      const w = window as unknown as {
        SpeechRecognition?: new () => SpeechRec;
        webkitSpeechRecognition?: new () => SpeechRec;
      };
      const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (Ctor) {
        const sr = new Ctor();
        sr.lang = lang;
        sr.continuous = true;
        sr.interimResults = false;
        sr.onresult = (e) => {
          let add = "";
          for (let i = e.resultIndex; i < e.results.length; i++) {
            if (e.results[i].isFinal) add += e.results[i][0].transcript + " ";
          }
          if (add) setTranscript((t) => (t + " " + add).trim());
        };
        sr.onerror = () => {};
        sr.start();
        recogRef.current = sr;
      } else {
        setMicError(
          "تبدیل گفتار به متن در این مرورگر پشتیبانی نمی‌شود؛ متن را دستی تایپ کنید."
        );
      }

      startedAtRef.current = Date.now();
      setStage("rec");
      timer.start(recSecs, finishRecording);
    } catch {
      setMicError("دسترسی به میکروفون ممکن نشد. اجازه دسترسی را بررسی کنید.");
      setStage("idle");
    }
  };

  const start = () => {
    setResult(null);
    setTranscript("");
    setAudioUrl("");
    if (prepSecs > 0) {
      setStage("prep");
      timer.start(prepSecs, beginRecording);
    } else {
      void beginRecording();
    }
  };

  const grade = async () => {
    if (isExceeded) {
      setShowQuotaModal(true);
      return;
    }
    if (!transcript.trim()) {
      setError("متن گفتار خالی است؛ ضبط کنید یا متن را تایپ کنید.");
      return;
    }
    setGrading(true);
    setError("");
    const words = countWords(transcript);
    const secs = usedSeconds || recSecs;
    try {
      const res = await fetch("/api/evaluate-speaking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exam: q.exam_type === "pte" ? "pte-core" : q.exam_type || "pte-core",
          examType: EXAM_LABEL[q.exam_type] || "PTE Core",
          taskType: isReadAloud ? "read-aloud" : `${q.task_title} — ${q.title}`,
          promptText:
            c.passage_text || c.prompt_text || c.audio_script || "",
          targetText:
            c.passage_text || c.prompt_text || c.audio_script || "",
          readAloudText: isReadAloud || code === "rs" ? reference : undefined,
          imageKeyElements: c.image_key_elements,
          transcript,
          durationSeconds: secs,
          audioDuration: secs,
          targetSeconds: recSecs,
          wpm: secs > 0 ? Math.round((words / secs) * 60) : 0,
          fillerCount: (transcript.match(/\b(um+|uh+|euh+|er)\b/gi) || [])
            .length,
          timeUtilizationPercent: Math.min(
            100,
            Math.round((secs / recSecs) * 100)
          ),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429 || data?.error === "QUOTA_EXCEEDED" || data?.error === "quota_exceeded") {
          setShowQuotaModal(true);
        }
        throw new Error(data?.message || data?.error || "خطا در ارزیابی");
      }
      setResult(data as SpeakingResult);
      if (q?.id) {
        markQuestionAsSolved(q.id);
        recordLocalQuestionAttempt({
          questionId: q.id,
          score: (data as any)?.overall_score ?? (data as any)?.overallScore ?? null,
          benchmarkLevel: (data as any)?.estimated_benchmark ?? (data as any)?.clb_level ?? null,
          exam: q.exam_type === "pte" ? "pte-core" : q.exam_type || "pte-core",
        });
      }
      refreshQuota();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در ارزیابی");
    } finally {
      setGrading(false);
    }
  };

  const diff =
    (stage === "done" || Boolean(transcript.trim())) &&
    reference &&
    transcript.trim()
      ? diffWords(reference, transcript)
      : null;

  const sample = c.sample_answer || result?.native_sample_transcript;

  return (
    <div className="space-y-5">
      {!isReadAloud && (
        <TabBar
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "practice", label: "🎙️ تمرین" },
            { id: "sample", label: "⭐ نمونه پاسخ" },
          ]}
        />
      )}

      {/* Prominent Read Aloud Passage Card (Always visible in center with clean English typography) */}
      {isReadAloud ? (
        <div className={`${CARD} ltr-box space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {q.title}
            </span>
            <div className="flex items-center gap-3">
              {raPassage && (
                <span className="text-xs font-medium text-slate-400">
                  Word Count: {countWords(raPassage)}
                </span>
              )}
            </div>
          </div>

          {raPassage ? (
            <p className="text-lg sm:text-xl text-slate-900 dark:text-slate-100 font-normal leading-relaxed whitespace-pre-line">
              {raPassage}
            </p>
          ) : (
            <p className="text-sm text-slate-500">
              متنی برای این سوال ثبت نشده است.
            </p>
          )}

          {raPassage && (
            <div
              dir="rtl"
              className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
            >
              <TtsButton
                text={raPassage}
                lang={lang}
                label="🔊 شنیدن تلفظ صحیح متن"
              />
              {c.explanation_fa && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  💡 {c.explanation_fa}
                </span>
              )}
            </div>
          )}
        </div>
      ) : (
        /* Non-RA Prompt Box */
        <div className={`${CARD} ltr-box space-y-4`}>
          {isAudioPrompt && c.audio_script && (
            <div dir="rtl">
              <TtsButton
                text={c.audio_script}
                lang={lang}
                label={code === "rs" ? "🔊 پخش جمله" : "🔊 پخش سوال"}
              />
            </div>
          )}
          {!isAudioPrompt && c.passage_text && (
            <p className="text-lg leading-relaxed whitespace-pre-line">
              {c.passage_text}
            </p>
          )}
          {!isAudioPrompt &&
            c.prompt_text &&
            c.prompt_text !== c.passage_text && (
              <p className="text-lg leading-relaxed whitespace-pre-line">
                {c.prompt_text}
              </p>
            )}
          {code === "di" && <ChartView q={q} />}
          {c.image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={c.image_url}
              alt=""
              className="max-h-72 rounded-xl border border-slate-200 dark:border-slate-800"
            />
          )}
          {c.fa_translation && (
            <p
              dir="rtl"
              style={{ textAlign: "start" }}
              className="text-sm text-slate-500 border-t border-slate-100 dark:border-slate-800 pt-3"
            >
              {c.fa_translation}
            </p>
          )}
        </div>
      )}

      {!isReadAloud && tab === "sample" ? (
        mode === "simulator" && stage !== "done" ? (
          <div className={`${CARD} space-y-3 text-center py-8`}>
            <div className="text-3xl">🔒</div>
            <h3 className="font-bold text-slate-800 dark:text-slate-100">
              پاسخ نمونه در حالت شبیه‌ساز قفل است
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              جهت سنجش واقعی مهارت مکالمه، پاسخ نمونه و تحلیل هوش مصنوعی پس از
              انجام ضبط صدا در دسترس قرار می‌گیرد.
            </p>
          </div>
        ) : (
          <div className={`${CARD} space-y-3`}>
            {sample ? (
              <p className="ltr-box text-base leading-relaxed whitespace-pre-line">
                {sample}
              </p>
            ) : (
              <p className="text-sm text-slate-500">نمونه پاسخی ثبت نشده است.</p>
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
          {c.key_points && c.key_points.length > 0 && (mode === "practice" || stage === "done") && (
            <div className={`${CARD} !p-4 space-y-2`}>
              <button
                type="button"
                onClick={() => setShowTips((p) => !p)}
                className="text-sm font-medium text-indigo-600 cursor-pointer"
              >
                📋 {showTips ? "پنهان کردن" : "نمایش"} نکات کلیدی
              </button>
              {showTips && (
                <ul className="list-disc ps-6 text-sm space-y-1 text-slate-700 dark:text-slate-300">
                  {c.key_points.map((k) => (
                    <li key={k}>{k}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Recorder */}
          <div className={`${CARD} bg-slate-50/50 dark:bg-slate-900/60 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span
                  className={`w-3 h-3 rounded-full ${
                    stage === "rec"
                      ? "bg-rose-500 animate-pulse"
                      : stage === "prep"
                        ? "bg-amber-400 animate-pulse"
                        : "bg-slate-300"
                  }`}
                />
                <span className="text-sm font-medium">
                  {stage === "idle" && "آماده برای ضبط میکروفون"}
                  {stage === "prep" && "زمان آماده‌سازی…"}
                  {stage === "rec" && "در حال ضبط صدا…"}
                  {stage === "done" && "ضبط پایان یافت"}
                </span>
                {(stage === "prep" || stage === "rec") && (
                  <span className="ltr-box px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-mono">
                    {fmtTime(timer.seconds)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                {stage === "prep" && (
                  <button
                    type="button"
                    onClick={() => {
                      timer.stop();
                      void beginRecording();
                    }}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium cursor-pointer"
                  >
                    رد کردن آماده‌سازی
                  </button>
                )}
                {stage === "rec" ? (
                  <button
                    type="button"
                    onClick={finishRecording}
                    className="px-5 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-medium cursor-pointer"
                  >
                    ⏹ پایان ضبط
                  </button>
                ) : (
                  stage !== "prep" && (
                    <button
                      type="button"
                      onClick={start}
                      className="px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:opacity-90 text-white text-sm font-medium shadow-sm cursor-pointer"
                    >
                      {stage === "done" ? "تلاش مجدد" : "🎙️ شروع ضبط"}
                    </button>
                  )
                )}
              </div>
            </div>
            {micError && <p className="text-xs text-amber-600">{micError}</p>}
            {audioUrl && (
              <audio controls src={audioUrl} className="w-full h-10" />
            )}
          </div>

          <div className={`${CARD} space-y-3`}>
            <label className="text-xs font-semibold text-slate-500">
              متن گفتار شما (تبدیل زنده گفتار به متن یا تایپ مستقیم برای بررسی):
            </label>
            <textarea
              dir="ltr"
              rows={4}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Speak into your microphone or type/paste your spoken text here..."
              className="ltr-box w-full p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-base"
            />

            {diff && (
              <div className="space-y-2 pt-1">
                <div className="ltr-box text-sm font-semibold">
                  Accuracy Match: {diff.accuracy}%
                </div>
                <p className="ltr-box text-base leading-relaxed">
                  {diff.tokens.map((t, i) => (
                    <span
                      key={i}
                      className={
                        t.ok
                          ? "text-emerald-600 font-medium"
                          : "text-rose-600 line-through"
                      }
                    >
                      {t.word}{" "}
                    </span>
                  ))}
                </p>
              </div>
            )}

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
                disabled={grading}
                onClick={() => {
                  if (isExceeded) {
                    setShowQuotaModal(true);
                    return;
                  }
                  grade();
                }}
                className="px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:opacity-90 text-white text-sm font-medium shadow-sm disabled:opacity-60 cursor-pointer"
              >
                {grading ? "⏳ در حال ارزیابی…" : "ثبت و بررسی با هوش مصنوعی"}
              </button>
            </div>
          </div>

          {result && (
            <div className={`${CARD} space-y-4`}>
              <div className="flex flex-wrap items-center gap-3">
                <span className="ltr-box text-2xl font-bold text-[var(--theme-primary)]">
                  {result.overall_score}
                </span>
              </div>
              {result.dimension_scores && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {Object.entries(result.dimension_scores).map(([k, v]) => (
                    <div
                      key={k}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1"
                    >
                      <div className="ltr-box flex justify-between text-sm font-semibold">
                        <span>{k.replace(/_/g, " ")}</span>
                        <span>
                          {v.score}/{v.maxScore}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {v.commentFa}
                      </p>
                    </div>
                  ))}
                </div>
              )}
              {result.spoken_errors && result.spoken_errors.length > 0 && (
                <ul className="space-y-2">
                  {result.spoken_errors.map((e, i) => (
                    <li
                      key={i}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-sm space-y-1"
                    >
                      <div className="ltr-box">
                        <span className="line-through text-rose-600">
                          {e.original_spoken}
                        </span>{" "}
                        →{" "}
                        <span className="text-emerald-600">
                          {e.natural_correction}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {e.explanation_fa}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              {result.persian_coaching_summary && (
                <p className="text-sm whitespace-pre-line">
                  {result.persian_coaching_summary}
                </p>
              )}
            </div>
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
