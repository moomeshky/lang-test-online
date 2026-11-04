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

  // Speed telemetry criteria: 110-150 is optimal (Green), outside is Amber/Red
  const isWpmOptimal = wpm >= 110 && wpm <= 150;

  const wpmPillClass = isWpmOptimal
    ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/40"
    : wpm >= 90 && wpm <= 165
    ? "bg-amber-500/20 text-amber-200 border-amber-400/40"
    : "bg-rose-500/25 text-rose-200 border-rose-400/40";

  const pausePillClass =
    pauseCount === 0
      ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/40"
      : pauseCount <= 2
      ? "bg-amber-500/20 text-amber-200 border-amber-400/40"
      : "bg-rose-500/25 text-rose-200 border-rose-400/40";

  const wordCount = transcript.trim().split(/\s+/).filter(Boolean).length;

  /**
   * Highlight filler words (um, uh, er, euh, like, you know) and repetitions directly in the speech transcript.
   */
  const renderHighlightedTranscript = (rawText: string) => {
    if (!rawText) return <span className="italic text-slate-400">متنی برای تحلیل یافت نشد.</span>;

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
      className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden transition-all space-y-6 ${className}`}
    >
      {/* 1. Header Banner with Telemetry Pills */}
      <div className="p-6 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white relative">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 left-4 p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition cursor-pointer"
            title="بستن کارنامه"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="px-2.5 py-0.5 rounded-md bg-indigo-500/25 border border-indigo-400/30 text-indigo-200 text-xs font-mono font-bold uppercase tracking-wider">
                {exam.toUpperCase()} • کارنامه گفتار هوشمند
              </span>
              {evaluation?.submission_id && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/25 border border-emerald-400/30 text-emerald-200 text-xs font-bold inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                  <span>ذخیره در پرونده</span>
                </span>
              )}
              {taskTitle && (
                <span className="text-xs text-slate-300 font-medium">
                  {taskTitle}
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-black flex items-center gap-2">
              <span>تحلیل و نمره‌دهی مهارت گفتاری (Speaking)</span>
              <Sparkles className="w-5 h-5 text-amber-400" />
            </h2>
          </div>

          {/* Overall Score Badge */}
          {evaluation && (
            <div className="flex items-center gap-3 bg-white/10 backdrop-blur-xs p-3.5 rounded-2xl border border-white/15">
              <div className="text-right">
                <div className="text-[11px] font-bold text-indigo-200 uppercase tracking-wider">
                  تخمین نمره رسمی
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono flex items-baseline gap-1">
                  <span>{evaluation.overall_score}</span>
                  <span className="text-xs text-indigo-300 font-sans">
                    / {evaluation.max_score}
                  </span>
                </div>
              </div>
              <div className="h-10 w-px bg-white/20" />
              <div className="px-3 py-1 rounded-xl bg-amber-400/20 border border-amber-300/40 text-amber-200 font-black text-sm sm:text-base flex items-center gap-1.5">
                <Award className="w-4 h-4 text-amber-300" />
                <span>{evaluation.estimated_benchmark}</span>
              </div>
            </div>
          )}
        </div>

        {/* Top Visual Telemetry Pills */}
        <div className="flex flex-wrap items-center gap-2.5 mt-4 pt-3 border-t border-white/10">
          {/* Telemetry Pill 1: Speaking Speed (Green 110-150, Amber/Red outside) */}
          <div
            className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full border text-xs font-bold transition shadow-2xs ${wpmPillClass}`}
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>سرعت گفتار: {wpm} کلمه در دقیقه</span>
            <span className="text-[10px] opacity-85 font-normal">
              ({isWpmOptimal ? "مطلوب ۱۱۰-۱۵۰" : wpm < 110 ? "کند" : "تند"})
            </span>
          </div>

          {/* Telemetry Pill 2: Long Pauses */}
          <div
            className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full border text-xs font-bold transition shadow-2xs ${pausePillClass}`}
          >
            <PauseCircle className="w-3.5 h-3.5" />
            <span>مکث‌های طولانی: {pauseCount} مورد</span>
            <span className="text-[10px] opacity-85 font-normal">
              ({pauseCount === 0 ? "بدون توقف بالای ۲ ثانیه" : `${pauseCount} وقفه >2s`})
            </span>
          </div>

          {/* Pill 3: Duration */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs text-slate-300 font-mono">
            <Clock className="w-3 h-3 text-teal-400" />
            <span>{Math.round(durationSeconds)} ثانیه ضبط</span>
          </div>
        </div>
      </div>

      <div className="p-6 pt-0 space-y-6">
        {/* 2. Immediate Transcribed Speech Box with Highlighted Fillers */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-600" />
              <span>متن پیاده‌شده صدای شما (Transcribed Speech)</span>
            </h3>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400">{wordCount} کلمه شناخته‌شده</span>
              <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-800 text-[11px]">
                Whisper STT
              </span>
            </div>
          </div>

          <div
            className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-sm leading-relaxed text-slate-800 dark:text-slate-100 ltr-box select-text"
            dir="ltr"
          >
            {renderHighlightedTranscript(transcript)}
          </div>

          {/* Fillers & Grammatical Errors Summary */}
          {evaluation && evaluation.speech_errors.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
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
                          ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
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
                <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-xs space-y-1.5 transition-all">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-indigo-950 dark:text-indigo-200">
                      اصلاحیه پیشنهادی سنجش‌گر آزمون:
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedError(null)}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-xs">
                    <span className="line-through text-rose-600 dark:text-rose-400">
                      {selectedError.phrase}
                    </span>
                    <span>→</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-300 bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                      {selectedError.correction}
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed font-sans">
                    {selectedError.explanation}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Loading Indicator for AI Rubric Evaluation */}
        {isLoadingEvaluation && !evaluation && (
          <div className="p-6 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/60 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-600 dark:text-indigo-400" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-indigo-950 dark:text-indigo-200">
                در حال تحلیل چندبعدی گفتار با معیارهای رسمی آزمون…
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                سنجش Content، Pronunciation/Fluency بر اساس WPM و مکث‌ها، Grammar و Vocabulary
              </p>
            </div>
          </div>
        )}

        {/* 3. Sub-Scores Grid: Content, Pronunciation/Fluency, Grammar, Vocabulary */}
        {evaluation && (
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>تفکیک معیارهای چهارگانه رسمی (Rubrics Breakdown)</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {evaluation.sub_scores.map((sub, i) => {
                const pct = sub.max_score > 0 ? (sub.score / sub.max_score) * 100 : 70;
                return (
                  <div
                    key={i}
                    className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 shadow-2xs"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {sub.criterion}
                      </span>
                      <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        {sub.score} / {sub.max_score}
                      </span>
                    </div>
                    {/* Progress Bar */}
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          pct >= 80 ? "bg-emerald-500" : pct >= 60 ? "bg-indigo-500" : "bg-amber-500"
                        }`}
                        style={{ width: `${Math.min(100, Math.max(10, pct))}%` }}
                      />
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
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
            <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 space-y-2">
              <h4 className="text-xs font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>نقاط قوت عملکرد شما (Strengths)</span>
              </h4>
              <ul className="space-y-1.5 text-xs text-emerald-950 dark:text-emerald-200 list-disc list-inside leading-relaxed">
                {evaluation.strengths.map((str, i) => (
                  <li key={i}>{str}</li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 space-y-2">
              <h4 className="text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>فرصت‌های رشد و بهبود (Fluency & Precision)</span>
              </h4>
              <ul className="space-y-1.5 text-xs text-amber-950 dark:text-amber-200 list-disc list-inside leading-relaxed">
                {evaluation.areas_for_improvement.map((area, i) => (
                  <li key={i}>{area}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* 5. Model Answer Transcript (AI Rewrite Band 9 visible at bottom) */}
        {evaluation?.model_answer_transcript && (
          <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/30 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowModelAnswer((prev) => !prev)}
              className="w-full p-4 flex items-center justify-between text-left cursor-pointer hover:bg-indigo-50/80 dark:hover:bg-indigo-950/60 transition"
            >
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span className="font-bold text-xs sm:text-sm text-indigo-950 dark:text-indigo-200">
                  ⭐ پاسخ نمونه مدل تراز اول (AI Rewrite Band 9 / NCLC 9+ Sample Response)
                </span>
              </div>
              {showModelAnswer ? (
                <ChevronUp className="w-4 h-4 text-indigo-700 dark:text-indigo-300" />
              ) : (
                <ChevronDown className="w-4 h-4 text-indigo-700 dark:text-indigo-300" />
              )}
            </button>

            {showModelAnswer && (
              <div className="p-4 pt-0 space-y-3 border-t border-indigo-100 dark:border-indigo-900/50">
                <div
                  className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-900 text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed ltr-box"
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
                  <span className="text-xs text-slate-400">
                    {evaluation.model_answer_transcript.split(/\s+/).length} کلمه
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Lazy Registration & Cloud Sync Banner */}
        {!isPersistedToCloud && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-950/40 via-sky-950/30 to-indigo-950/40 border border-indigo-500/30 flex flex-col sm:flex-row items-center justify-between gap-3 text-right">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0">
                <Cloud className="w-5 h-5 text-indigo-400" />
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-bold text-white">
                    این کارنامه در حافظه موقت مرورگر نگهداری می‌شود
                  </p>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30 font-semibold">
                    موقت (مهمان)
                  </span>
                </div>
                <p className="text-[11px] text-indigo-200/80 leading-relaxed">
                  برای ثبت دائمی در پرونده، دسترسی از سایر دستگاه‌ها و ذخیره در بانک اشتباهات، با ۱ کلیک وارد شوید.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openAuthModal("save_report")}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white text-xs font-bold shadow-md shadow-indigo-600/30 flex items-center justify-center gap-1.5 shrink-0 transition cursor-pointer"
            >
              <span>ذخیره دائمی در کارنامه ابری</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 6. Bottom Action Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-slate-500">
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
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>تمرین مجدد این سوال</span>
              </button>
            )}

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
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
