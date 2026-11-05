"use client";

import React, { useState, useEffect } from "react";
import {
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Volume2,
  Clock,
  Gauge,
  PauseCircle,
  Award,
  ChevronDown,
  ChevronUp,
  X,
  BookOpen,
  ArrowRight,
  Loader2,
  FileText,
  Cloud,
} from "lucide-react";
import NaturalAudioPlayer from "@/components/common/NaturalAudioPlayer";
import { recordGuestSubmission } from "@/lib/guestStore";
import { usePlatform } from "@/components/PlatformContext";
import type { SpeakingEvaluationResponse, SpeechErrorItem } from "@/app/api/ai/evaluate-speaking/route";

export interface SpeakingFeedbackCardProps {
  evaluation?: SpeakingEvaluationResponse | null;
  isLoadingEvaluation?: boolean;
  transcript: string;
  wpm: number;
  pauseCount: number;
  durationSeconds: number;
  exam: string;
  taskTitle?: string;
  onRetry?: () => void;
  onClose?: () => void;
  className?: string;
}

export default function SpeakingFeedbackCard({
  evaluation,
  isLoadingEvaluation = false,
  transcript,
  wpm,
  pauseCount,
  durationSeconds,
  exam,
  taskTitle,
  onRetry,
  onClose,
  className = "",
}: SpeakingFeedbackCardProps) {
  const [showModelAnswer, setShowModelAnswer] = useState(false);
  const [selectedError, setSelectedError] = useState<SpeechErrorItem | null>(null);
  const { openAuthModal } = usePlatform();
  const [isPersistedToCloud, setIsPersistedToCloud] = useState(Boolean(evaluation?.submission_id));

  // Sync state if evaluation updates or if cloud sync completes
  useEffect(() => {
    if (evaluation?.submission_id) {
      setIsPersistedToCloud(true);
    }
  }, [evaluation?.submission_id]);

  useEffect(() => {
    const handleSynced = () => {
      setIsPersistedToCloud(true);
    };
    if (typeof window !== "undefined") {
      window.addEventListener("guest_data_synced", handleSynced);
      return () => window.removeEventListener("guest_data_synced", handleSynced);
    }
  }, []);

  // Save guest submission locally if not already stored on the server
  useEffect(() => {
    if (evaluation && !evaluation.submission_id) {
      recordGuestSubmission({
        exam,
        skill: "speaking",
        taskId: taskTitle || "speaking_task",
        questionId: taskTitle || "speaking_task",
        promptText: taskTitle || "Speaking Exercise",
        userResponseText: transcript,
        overallScore: evaluation.overall_score,
        benchmarkLevel: evaluation.estimated_benchmark,
        subScores: evaluation.sub_scores,
        feedbackData: {
          fluency_analysis: evaluation.fluency_analysis,
          speech_errors: evaluation.speech_errors,
          strengths: evaluation.strengths,
          areas_for_improvement: evaluation.areas_for_improvement,
          model_answer_transcript: evaluation.model_answer_transcript,
          wpm,
          pauseCount,
          durationSeconds,
        },
      });
    }
  }, [evaluation, exam, taskTitle, transcript, wpm, pauseCount, durationSeconds]);

  const isFrench = exam.toLowerCase().includes("tcf") || exam.toLowerCase().includes("tef");

  const isReadAloud =
    (taskTitle || "").toLowerCase().includes("read_aloud") ||
    (taskTitle || "").toLowerCase().includes("read aloud") ||
    (taskTitle || "").toLowerCase().includes("روخوانی");

  const filteredSubScores = (evaluation?.sub_scores || []).filter((sub) => {
    if (!isReadAloud) return true;
    const crit = sub.criterion.toLowerCase();
    return !crit.includes("grammar") && !crit.includes("vocab") && !sub.criterion.includes("دستور زبان");
  });

  // Speed telemetry criteria: 110-150 is optimal (Green), outside is Amber/Red
  const isWpmOptimal = wpm >= 110 && wpm <= 150;

  const wpmPillClass = isWpmOptimal
    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
    : wpm >= 90 && wpm <= 165
    ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
    : "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30";

  const pausePillClass =
    pauseCount === 0
      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
      : pauseCount <= 2
      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
      : "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30";

  const wordCount = transcript.trim().split(/\s+/).filter(Boolean).length;

  /**
   * Highlight filler words (um, uh, er, euh, like, you know) and repetitions directly in the speech transcript.
   */
  const renderHighlightedTranscript = (rawText: string) => {
    if (!rawText) return <span className="italic text-[var(--text-muted)]">متنی برای تحلیل یافت نشد.</span>;

    const fillerRegex = /\b(um+|uh+|er|euh|ben|bah|like|you know|ah+|eh+)\b/gi;
    const parts = rawText.split(fillerRegex);

    return (
      <span className="font-sans leading-relaxed">
        {parts.map((part, index) => {
          const isFiller = fillerRegex.test(part);
          fillerRegex.lastIndex = 0;
          if (isFiller) {
            return (
              <mark
                key={index}
                className="mx-1 px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 font-mono font-bold text-xs inline-flex items-center gap-1 border border-amber-300 dark:border-amber-700 shadow-2xs"
                title="تکیه‌کلام صوتی (Filler word) - از مکث و تکرار پرهیز کنید"
              >
                <span>{part}</span>
                <span className="text-[9px] px-1 py-0.2 rounded bg-amber-200 dark:bg-amber-800 text-amber-950 dark:text-amber-100 font-sans">
                  تکیه‌کلام
                </span>
              </mark>
            );
          }
          return <span key={index}>{part}</span>;
        })}
      </span>
    );
  };

  return (
    <div
      className={`rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-md overflow-hidden transition-all space-y-6 ${className}`}
      dir="rtl"
    >
      {/* 1. Header Banner with Telemetry Pills */}
      <div className="p-5 sm:p-6 bg-[var(--theme-surface)]/60 border-b border-[var(--card-border)] text-[var(--text-main)] relative">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 left-4 p-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] hover:bg-[var(--card-border)]/50 text-[var(--text-muted)] hover:text-[var(--text-main)] transition cursor-pointer"
            title="بستن کارنامه"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-md bg-primary/10 border border-primary/20 text-primary text-xs font-mono font-bold uppercase tracking-wider">
                {exam.toUpperCase()} • کارنامه گفتار هوشمند
              </span>
              {evaluation?.submission_id && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  <span>ذخیره در پرونده</span>
                </span>
              )}
              {taskTitle && (
                <span className="text-xs text-[var(--text-muted)] font-medium">
                  {taskTitle}
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-black text-[var(--text-main)] flex items-center gap-2">
              <span>تحلیل و نمره‌دهی مهارت گفتاری (Speaking)</span>
              <Sparkles className="w-4 h-4 text-amber-500 fill-amber-500" />
            </h2>
          </div>

          {/* Overall Score Badge */}
          {evaluation && (
            <div className="flex items-center gap-3 bg-[var(--card-bg)] p-3 rounded-xl border border-[var(--card-border)] shadow-2xs">
              <div className="text-right">
                <div className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">
                  تخمین نمره رسمی
                </div>
                <div className="text-2xl sm:text-3xl font-black text-primary font-mono flex items-baseline gap-1">
                  <span>{evaluation.overall_score}</span>
                  <span className="text-xs text-[var(--text-muted)] font-sans">
                    / {evaluation.max_score}
                  </span>
                </div>
              </div>
              <div className="h-9 w-px bg-[var(--card-border)]" />
              <div className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-400 font-black text-xs sm:text-sm flex items-center gap-1.5 whitespace-nowrap">
                <Award className="w-4 h-4 text-amber-500" />
                <span>{evaluation.estimated_benchmark}</span>
              </div>
            </div>
          )}
        </div>

        {/* Top Visual Telemetry Pills */}
        <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-[var(--card-border)]">
          {/* Telemetry Pill 1: Speaking Speed (Green 110-150, Amber/Red outside) */}
          <div
            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-bold transition shadow-2xs ${wpmPillClass}`}
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>سرعت گفتار: {wpm} کلمه در دقیقه</span>
            <span className="text-[10px] opacity-85 font-normal">
              ({isWpmOptimal ? "مطلوب ۱۱۰-۱۵۰" : wpm < 110 ? "کند" : "تند"})
            </span>
          </div>

          {/* Telemetry Pill 2: Long Pauses */}
          <div
            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-bold transition shadow-2xs ${pausePillClass}`}
          >
            <PauseCircle className="w-3.5 h-3.5" />
            <span>مکث‌های طولانی: {pauseCount} مورد</span>
            <span className="text-[10px] opacity-85 font-normal">
              ({pauseCount === 0 ? "بدون توقف بالای ۲ ثانیه" : `${pauseCount} وقفه >2s`})
            </span>
          </div>

          {/* Pill 3: Duration */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--card-bg)] border border-[var(--card-border)] text-xs text-[var(--text-muted)] font-mono">
            <Clock className="w-3 h-3 text-primary" />
            <span>{Math.round(durationSeconds)} ثانیه ضبط</span>
          </div>
        </div>
      </div>

      <div className="p-6 pt-0 space-y-6">
        {/* 2. Immediate Transcribed Speech Box with Highlighted Fillers */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[var(--text-main)] flex items-center gap-2">
              <FileText className="w-4 h-4 text-primary" />
              <span>متن پیاده‌شده صدای شما (Transcribed Speech)</span>
            </h3>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[var(--text-muted)]">{wordCount} کلمه شناخته‌شده</span>
              <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-800 text-[11px]">
                Whisper STT
              </span>
            </div>
          </div>

          <div
            className="p-4 rounded-xl bg-[var(--theme-surface)]/50 border border-[var(--card-border)] text-sm leading-relaxed text-[var(--text-main)] ltr-box select-text"
            dir="ltr"
          >
            {renderHighlightedTranscript(transcript)}
          </div>

          {/* Fillers & Grammatical Errors Summary */}
          {evaluation && evaluation.speech_errors.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-[var(--text-muted)]">
                روی هر تکیه‌کلام یا خطای زبانی کلیک کنید تا اصلاحیه رسمی آن را ببینید:
              </div>
              <div className="flex flex-wrap gap-2">
                {evaluation.speech_errors.map((err, idx) => {
                  const isSelected = selectedError?.phrase === err.phrase;
                  const isFiller = err.category === "filler_words";
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedError(isSelected ? null : err)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                        isSelected
                          ? "bg-primary text-white border-primary shadow-xs"
                          : isFiller
                          ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800 hover:bg-amber-100"
                          : "bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800 hover:bg-rose-100"
                      }`}
                    >
                      <span className="font-mono">{err.phrase}</span>
                      <span className="text-[10px] opacity-75">
                        {isFiller ? "• تکیه‌کلام" : "• اصلاح گرامر"}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Selected Error Popover */}
              {selectedError && (
                <div className="p-3.5 rounded-xl bg-[var(--theme-surface)] border border-[var(--card-border)] text-xs space-y-1.5 transition-all">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[var(--text-main)]">
                      اصلاحیه پیشنهادی سنجش‌گر آزمون:
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedError(null)}
                      className="text-[var(--text-muted)] hover:text-[var(--text-main)] text-xs cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-xs">
                    <span className="line-through text-rose-600 dark:text-rose-400">
                      {selectedError.phrase}
                    </span>
                    <span>→</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-300 bg-[var(--card-bg)] px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                      {selectedError.correction}
                    </span>
                  </div>
                  <p className="text-[var(--text-main)] leading-relaxed font-sans">
                    {selectedError.explanation}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Loading Indicator for AI Rubric Evaluation */}
        {isLoadingEvaluation && !evaluation && (
          <div className="p-6 rounded-2xl bg-[var(--theme-surface)]/60 border border-[var(--card-border)] flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-[var(--text-main)]">
                در حال تحلیل چندبعدی گفتار با معیارهای رسمی آزمون…
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                {isReadAloud
                  ? "سنجش Content (انطباق متن)، Pronunciation (تلفظ) و Oral Fluency (روانی کلام پیرسون)"
                  : "سنجش Content، Pronunciation/Fluency بر اساس WPM و مکث‌ها"}
              </p>
            </div>
          </div>
        )}

        {/* 3. Sub-Scores Grid: Content, Pronunciation, Oral Fluency */}
        {evaluation && (
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-[var(--text-main)] flex items-center gap-2">
              <span>
                {isReadAloud
                  ? "تفکیک معیارهای سه‌گانه رسمی (PTE Core Read Aloud)"
                  : "تفکیک معیارهای رسمی (Rubrics Breakdown)"}
              </span>
            </h3>
            <div
              className={`grid grid-cols-1 ${
                filteredSubScores.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"
              } gap-3.5`}
            >
              {filteredSubScores.map((sub, i) => {
                const pct = sub.max_score > 0 ? (sub.score / sub.max_score) * 100 : 70;
                return (
                  <div
                    key={i}
                    className="p-4 rounded-xl bg-[var(--card-bg)] border border-[var(--card-border)] space-y-2 shadow-2xs flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[var(--text-main)]">
                          {sub.criterion}
                        </span>
                        <span className="font-mono font-bold text-primary">
                          {sub.score} / {sub.max_score}
                        </span>
                      </div>

                      {/* Progress Bar with my-3 proper vertical margins */}
                      <div className="w-full h-2.5 my-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden border border-[var(--card-border)]">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            pct >= 80 ? "bg-emerald-500" : pct >= 60 ? "bg-primary" : "bg-amber-500"
                          }`}
                          style={{ width: `${Math.min(100, Math.max(10, pct))}%` }}
                        />
                      </div>
                    </div>

                    <p
                      dir="rtl"
                      className="text-right text-xs sm:text-sm leading-relaxed text-[var(--text-main)]"
                    >
                      {sub.feedback}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 4. Actionable Feedback & Fluency Tips */}
        {evaluation && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-2.5">
              <h4 className="text-xs font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>نقاط قوت عملکرد شما (Strengths)</span>
              </h4>
              <ul
                dir="rtl"
                className="text-right text-xs sm:text-sm leading-relaxed text-[var(--text-main)] space-y-2 list-disc list-inside"
              >
                {evaluation.strengths.map((str, i) => (
                  <li key={i}>{str}</li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-2.5">
              <h4 className="text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>فرصت‌های رشد و بهبود (Areas for Improvement)</span>
              </h4>
              <ul
                dir="rtl"
                className="text-right text-xs sm:text-sm leading-relaxed text-[var(--text-main)] space-y-2 list-disc list-inside"
              >
                {evaluation.areas_for_improvement.map((area, i) => (
                  <li key={i}>{area}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* 5. Model Answer Transcript (AI Rewrite Band 9 visible at bottom) */}
        {evaluation?.model_answer_transcript && (
          <div className="rounded-xl border border-[var(--card-border)] bg-[var(--theme-surface)]/30 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowModelAnswer((prev) => !prev)}
              className="w-full p-4 flex items-center justify-between text-left cursor-pointer hover:bg-[var(--theme-surface)]/60 transition"
            >
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span className="font-bold text-xs sm:text-sm text-[var(--text-main)]">
                  ⭐ پاسخ نمونه مدل تراز اول (AI Rewrite Band 9 / NCLC 9+ Sample Response)
                </span>
              </div>
              {showModelAnswer ? (
                <ChevronUp className="w-4 h-4 text-[var(--text-main)]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[var(--text-main)]" />
              )}
            </button>

            {showModelAnswer && (
              <div className="p-4 pt-0 space-y-3 border-t border-[var(--card-border)]">
                <div
                  className="p-4 rounded-xl bg-[var(--card-bg)] border border-[var(--card-border)] text-xs sm:text-sm text-[var(--text-main)] leading-relaxed ltr-box"
                  dir="ltr"
                >
                  <p className="whitespace-pre-line font-sans">
                    {evaluation.model_answer_transcript}
                  </p>
                </div>
                <div className="flex items-center justify-between">
                  <NaturalAudioPlayer
                    text={evaluation.model_answer_transcript}
                    voice={isFrench ? "fr-CA-SylvieNeural" : "en-CA-LiamNeural"}
                    label="گوش دادن به تلفظ و لحن مدل نیتیو"
                  />
                  <span className="text-xs text-[var(--text-muted)]">
                    {evaluation.model_answer_transcript.split(/\s+/).length} کلمه
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Lazy Registration & Cloud Sync Banner */}
        {!isPersistedToCloud && (
          <div className="p-4 rounded-2xl bg-[var(--theme-surface)] border border-[var(--card-border)] flex flex-col sm:flex-row items-center justify-between gap-3 text-right">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                <Cloud className="w-5 h-5 text-primary" />
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-bold text-[var(--text-main)]">
                    این کارنامه در حافظه موقت مرورگر نگهداری می‌شود
                  </p>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-semibold">
                    موقت (مهمان)
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  برای ثبت دائمی در پرونده، دسترسی از سایر دستگاه‌ها و ذخیره در بانک اشتباهات، با ۱ کلیک وارد شوید.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openAuthModal("save_report")}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-primary hover:opacity-90 text-white text-xs font-bold shadow-xs flex items-center justify-center gap-1.5 shrink-0 transition cursor-pointer"
            >
              <span>ذخیره دائمی در کارنامه ابری</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 6. Bottom Action Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--card-border)]">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <CheckCircle2 className={`w-4 h-4 ${isPersistedToCloud ? "text-emerald-500" : "text-slate-400"}`} />
            <span>
              {isPersistedToCloud
                ? "کارنامه در حساب ابری داوطلب ثبت گردید."
                : "تحلیل آکوستیک گفتار در حافظه موقت ثبت شد."}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--theme-surface)] hover:bg-[var(--card-border)]/50 text-[var(--text-main)] text-xs font-bold transition cursor-pointer border border-[var(--card-border)]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>تمرین مجدد این سوال</span>
              </button>
            )}

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-primary hover:opacity-90 text-white text-xs font-bold shadow-xs transition cursor-pointer"
              >
                <span>ادامه تمرین‌ها</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
