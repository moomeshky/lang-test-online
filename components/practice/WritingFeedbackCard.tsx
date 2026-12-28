"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  Award,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Info,
  BookOpen,
  HelpCircle,
  Flame,
  ArrowRight,
  RotateCcw,
  Cloud,
} from "lucide-react";
import type { WritingEvaluationResponse, InLineCorrection } from "@/app/api/ai/evaluate-writing/route";
import { recordGuestSubmission } from "@/lib/guestStore";
import { getSupabaseClient } from "@/lib/supabase";
import { usePlatform } from "@/components/PlatformContext";

interface WritingFeedbackCardProps {
  evaluation: WritingEvaluationResponse | null;
  isLoading?: boolean;
  userText: string;
  onRetry?: () => void;
  className?: string;
  taskId?: string;
  promptText?: string;
  /** Optional explicit auth/persistence overrides from parent */
  isAuthenticated?: boolean;
  savedToHistory?: boolean;
  /** Footer actions: clear/redo the current question and jump to the next one */
  onRedo?: () => void;
  onNext?: () => void;
}

export default function WritingFeedbackCard({
  evaluation,
  isLoading = false,
  userText,
  onRetry,
  className = "",
  taskId,
  promptText,
  isAuthenticated: isAuthenticatedProp,
  savedToHistory = false,
  onRedo,
  onNext,
}: WritingFeedbackCardProps) {
  const [selectedCorrection, setSelectedCorrection] = useState<InLineCorrection | null>(null);
  const [modelAnswerOpen, setModelAnswerOpen] = useState(true);
  const [copied, setCopied] = useState(false);
  const { openAuthModal, activeExam } = usePlatform();
  const isCleanBenchmarkExam = /pte|celpip/i.test(String(activeExam || ""));
  const [isPersistedToCloud, setIsPersistedToCloud] = useState(
    Boolean(evaluation?.submission_id) || savedToHistory
  );
  const [authChecked, setAuthChecked] = useState(Boolean(isAuthenticatedProp));
  const [hasAuthSession, setHasAuthSession] = useState(Boolean(isAuthenticatedProp));

  useEffect(() => {
    if (isAuthenticatedProp) {
      setHasAuthSession(true);
      setAuthChecked(true);
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) {
      setAuthChecked(true);
      return;
    }
    let alive = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!alive) return;
        setHasAuthSession(Boolean(data.session?.user));
        setAuthChecked(true);
      })
      .catch(() => {
        if (alive) setAuthChecked(true);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!alive) return;
      setHasAuthSession(Boolean(session?.user));
      setAuthChecked(true);
    });

    return () => {
      alive = false;
      listener?.subscription?.unsubscribe();
    };
  }, [isAuthenticatedProp]);

  const isAuthenticated = Boolean(isAuthenticatedProp) || hasAuthSession;

  useEffect(() => {
    if (evaluation?.submission_id || savedToHistory) {
      setIsPersistedToCloud(true);
    }
  }, [evaluation?.submission_id, savedToHistory]);

  useEffect(() => {
    const handleSynced = () => {
      setIsPersistedToCloud(true);
    };
    if (typeof window !== "undefined") {
      window.addEventListener("guest_data_synced", handleSynced);
      return () => window.removeEventListener("guest_data_synced", handleSynced);
    }
  }, []);

  // Save guest submission locally only for confirmed unauthenticated guests
  useEffect(() => {
    if (authChecked && !isAuthenticated && evaluation && !evaluation.submission_id && !savedToHistory) {
      recordGuestSubmission({
        exam: activeExam,
        skill: "writing",
        taskId: taskId || "writing_task",
        questionId: taskId || "writing_task",
        promptText: promptText || "Writing Prompt",
        userResponseText: userText,
        overallScore: evaluation.overall_score,
        benchmarkLevel: evaluation.estimated_clb_or_nclb || "CLB 7",
        subScores: evaluation.sub_scores,
        feedbackData: {
          strengths: evaluation.strengths,
          weaknesses: evaluation.weaknesses,
          in_line_corrections: evaluation.in_line_corrections,
          model_rewrite_clb9: evaluation.model_rewrite_clb9,
          notes: evaluation.notes,
          word_count: userText.trim().split(/\s+/).filter(Boolean).length,
        },
      });
    }
  }, [authChecked, isAuthenticated, evaluation, savedToHistory, activeExam, userText, taskId, promptText]);

  const handleCopyModel = () => {
    if (!evaluation?.model_rewrite_clb9) return;
    navigator.clipboard.writeText(evaluation.model_rewrite_clb9);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Build annotated text highlighting original errors
  const annotatedTextSegments = useMemo(() => {
    if (!userText || !evaluation?.in_line_corrections?.length) {
      return [{ text: userText, correction: null }];
    }

    const corrections = evaluation.in_line_corrections;
    const segments: { text: string; correction: InLineCorrection | null }[] = [];
    let remaining = userText;

    // Find first occurrence of any correction phrase
    while (remaining.length > 0) {
      let earliestMatch: { index: number; correction: InLineCorrection } | null = null;

      for (const corr of corrections) {
        if (!corr.original) continue;
        const idx = remaining.toLowerCase().indexOf(corr.original.toLowerCase());
        if (idx !== -1 && (earliestMatch === null || idx < earliestMatch.index)) {
          earliestMatch = { index: idx, correction: corr };
        }
      }

      if (earliestMatch) {
        if (earliestMatch.index > 0) {
          segments.push({
            text: remaining.slice(0, earliestMatch.index),
            correction: null,
          });
        }
        const matchLength = earliestMatch.correction.original.length;
        segments.push({
          text: remaining.slice(earliestMatch.index, earliestMatch.index + matchLength),
          correction: earliestMatch.correction,
        });
        remaining = remaining.slice(earliestMatch.index + matchLength);
      } else {
        segments.push({ text: remaining, correction: null });
        break;
      }
    }

    return segments;
  }, [userText, evaluation]);

  // Loading state with animated rubric scanner
  if (isLoading) {
    return (
      <div
        className={`w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-8 text-center space-y-6 ${className}`}
        dir="rtl"
      >
        <div className="relative w-16 h-16 mx-auto">
          <div className="w-16 h-16 rounded-2xl bg-indigo-50 dark:bg-indigo-950/80 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <Sparkles className="w-8 h-8 animate-pulse" />
          </div>
          <div className="absolute inset-0 rounded-2xl border-2 border-indigo-500 border-t-transparent animate-spin" />
        </div>

        <div className="space-y-2">
          <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
            موتور هوش مصنوعی در حال ارزیابی پاسخ شماست...
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            تطبیق خط‌به‌خط با سنجه‌های رسمی آزمون، بررسی دامنه لغات، صحت دستوری و محاسبه معیار زبانی CLB 9+
          </p>
        </div>

        {/* Step-by-step scanner indicator pulses */}
        <div className="max-w-xs mx-auto space-y-2 pt-2 text-start text-xs font-semibold text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>شمارش و تحلیل طول کلمات و قالب تسک</span>
          </div>
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 animate-pulse">
            <div className="w-4 h-4 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin shrink-0" />
            <span>اسکن خطاهای گرامری، ساختار جملات و املای واژگان</span>
          </div>
          <div className="flex items-center gap-2 text-slate-400">
            <div className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-700 shrink-0" />
            <span>تدوین بازنویسی نمونه پاسخ سطح طلایی (Band 9 Rewrite)</span>
          </div>
        </div>
      </div>
    );
  }

  if (!evaluation) return null;

  const scorePercentage = Math.round((evaluation.overall_score / evaluation.max_score) * 100);

  return (
    <div
      className={`w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden p-6 sm:p-8 space-y-8 animate-in fade-in duration-200 ${className}`}
      dir="rtl"
    >
      {/* 1. Header & Score Summary Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 p-6 rounded-2xl bg-gradient-to-r from-indigo-50/80 via-purple-50/40 to-white dark:from-indigo-950/40 dark:via-purple-950/20 dark:to-slate-900 border border-indigo-100 dark:border-indigo-900/50">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-600 text-white">
              کارنامه تحلیلی هوش مصنوعی
            </span>
            {evaluation.submission_id && (
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                <span>ذخیره در تاریخچه</span>
              </span>
            )}
            {evaluation.is_fallback && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                ارزیابی سنجه‌ای پایه
              </span>
            )}
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
            نتیجه ارزیابی رسمی نگارش
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            نمره و برآورد سطح مهاجرتی کانادا بر اساس سنجه‌های آزمون
          </p>
        </div>

        {/* Circular Progress & Level Capsule */}
        <div className="flex items-center gap-4 self-start sm:self-auto">
          {/* Circular Score Ring */}
          <div className="relative w-20 h-20 flex items-center justify-center shrink-0">
            <svg className="w-20 h-20 -rotate-90" viewBox="0 0 36 36">
              <path
                className="text-slate-200 dark:text-slate-800"
                strokeWidth="3.5"
                stroke="currentColor"
                fill="none"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
              <path
                className="text-indigo-600 transition-all duration-1000 ease-out"
                strokeDasharray={`${scorePercentage}, 100`}
                strokeWidth="3.5"
                strokeLinecap="round"
                stroke="currentColor"
                fill="none"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
            </svg>
            <div className="absolute flex flex-col items-center">
              <span className="text-base font-black text-slate-900 dark:text-white" dir="ltr">
                {evaluation.overall_score}
              </span>
              <span className="text-[9px] text-slate-400">از {evaluation.max_score}</span>
            </div>
          </div>

          {/* Benchmark Badge */}
          <div className="flex flex-col gap-1">
            <div className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white font-black text-sm shadow-sm" dir="ltr">
              {evaluation.estimated_clb_or_nclb}
            </div>
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
              {scorePercentage >= 75 ? "✅ واجد شرایط اکسپرس انتری" : "⚠️ نیازمند تمرین و ارتقا"}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Sub-Scores Breakdown Table */}
      {evaluation.sub_scores?.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <span>📊</span>
              <span>تفکیک نمرات بر پایه معیارهای رسمی (Sub-Scores):</span>
            </h3>
            <span className="text-xs text-slate-400">
              {evaluation.sub_scores.length} سنجه ارزیابی
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {evaluation.sub_scores.map((item, idx) => {
              const ratio = item.max_score > 0 ? item.score / item.max_score : 0;
              const barColor =
                ratio >= 0.8 ? "bg-emerald-500" : ratio >= 0.4 ? "bg-amber-500" : "bg-rose-500";

              return (
                <div
                  key={idx}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-2.5"
                >
                  <div dir="ltr" className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-900 dark:text-white">
                      {item.criterion}
                    </span>
                    <span className="font-mono text-xs">
                      {item.score} / {item.max_score}
                    </span>
                  </div>

                  {/* Score Bar (always fills left → right) */}
                  <div dir="ltr" className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                      style={{ width: `${Math.round(ratio * 100)}%` }}
                    />
                  </div>

                  {item.feedback && (
                    <p dir="rtl" className="text-right text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.feedback}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Interactive Text Inspector (Error Highlighter) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <span>🔍</span>
            <span>تحلیل تعاملی متن شما (Text Inspector):</span>
          </h3>
          <span className="text-xs text-slate-400">
            {evaluation.in_line_corrections?.length || 0} خطا یا پیشنهاد ویرایشی
          </span>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          روی عبارت‌های هایلایت‌شده کلیک کنید تا علت خطا و شکل صحیح آن را در جعبه راهنما مشاهده کنید.
        </p>

        {/* Text Container with Clickable Highlights */}
        <div
          className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-sans text-sm leading-8 text-slate-800 dark:text-slate-100 select-text whitespace-pre-wrap"
          dir="ltr"
        >
          {annotatedTextSegments.map((seg, idx) => {
            if (!seg.correction) {
              return <span key={idx}>{seg.text}</span>;
            }

            const corr = seg.correction;
            const isSelected = selectedCorrection === corr;

            const badgeStyles: Record<string, string> = {
              grammar: "bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-200 border-b-2 border-rose-500",
              vocab: "bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-200 border-b-2 border-amber-500",
              spelling: "bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-200 border-b-2 border-purple-500",
              punctuation: "bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-200 border-b-2 border-blue-500",
            };

            const styleClass = badgeStyles[corr.type] || badgeStyles.grammar;

            return (
              <mark
                key={idx}
                onClick={() => setSelectedCorrection(isSelected ? null : corr)}
                className={`cursor-pointer px-1 py-0.5 rounded transition mx-0.5 font-medium ${styleClass} ${
                  isSelected ? "ring-2 ring-indigo-500 shadow-sm" : "hover:opacity-80"
                }`}
                title="کلیک برای مشاهده توضیح خطا"
              >
                {seg.text}
              </mark>
            );
          })}
        </div>

        {/* Selected Correction Tooltip / Card */}
        {selectedCorrection && (
          <div
            className="p-4 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-xs space-y-2 animate-in fade-in slide-in-from-top-1 duration-150"
            dir="rtl"
          >
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                <Info className="w-4 h-4" />
                <span>تحلیل خطای انتخاب‌شده ({selectedCorrection.type}):</span>
              </span>
              <button
                type="button"
                onClick={() => setSelectedCorrection(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
              >
                <XCircle className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-3 font-mono text-xs" dir="ltr">
              <span className="line-through text-rose-600 bg-rose-50 dark:bg-rose-950/50 px-2 py-0.5 rounded border border-rose-200 dark:border-rose-900">
                {selectedCorrection.original}
              </span>
              <span className="text-slate-400">→</span>
              <span className="text-emerald-700 dark:text-emerald-300 font-bold bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-900">
                {selectedCorrection.corrected}
              </span>
            </div>

            <p className="text-slate-700 dark:text-slate-200 leading-relaxed font-sans pt-1">
              {selectedCorrection.explanation}
            </p>
          </div>
        )}
      </div>

      {/* 4. Strengths & Areas for Improvement */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Strengths */}
        {evaluation.strengths?.length > 0 && (
          <div className="p-5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/40 space-y-2.5">
            <h4 className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>نقاط قوت برجسته (Strengths):</span>
            </h4>
            <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc ps-4 leading-relaxed">
              {evaluation.strengths.map((str, idx) => (
                <li key={idx}>{str}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Weaknesses */}
        {evaluation.weaknesses?.length > 0 && (
          <div className="p-5 rounded-2xl bg-amber-50/50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 space-y-2.5">
            <h4 className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>محورهای نیازمند تقویت (Areas for Improvement):</span>
            </h4>
            <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc ps-4 leading-relaxed">
              {evaluation.weaknesses.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* 5. AI Model Answer (Band 9 / C1 Rewrite) */}
      {evaluation.model_rewrite_clb9 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 overflow-hidden">
          <button
            type="button"
            onClick={() => setModelAnswerOpen(!modelAnswerOpen)}
            className="w-full p-4 flex items-center justify-between text-start cursor-pointer hover:bg-slate-100/60 dark:hover:bg-slate-800/80 transition"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                {isCleanBenchmarkExam
                  ? "پاسخ نمونه طلایی سطح CLB 9–10 (PTE 84+)"
                  : "پاسخ نمونه طلایی سطح ۹+ (AI Model Rewrite - CLB 9–10 / B2–C1)"}
              </span>
              {isCleanBenchmarkExam && (
                <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-black" dir="ltr">
                  CLB 9+ / PTE 90
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-slate-400 font-medium hidden sm:inline">
                {modelAnswerOpen ? "بستن کادر" : "نمایش متن کامل"}
              </span>
              {modelAnswerOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </div>
          </button>

          {modelAnswerOpen && (
            <div className="p-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                  پاسخ کامل و حرفه‌ای متناسب با دقیقاً همان صورت سوال:
                </span>
                <button
                  type="button"
                  onClick={handleCopyModel}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:text-indigo-600 transition cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? "کپی شد" : "کپی متن"}</span>
                </button>
              </div>

              <div
                data-selectable-study-text="true"
                data-study-unlocked="true"
                className="p-4 rounded-xl bg-white dark:bg-slate-950 font-sans text-sm leading-7 text-slate-900 dark:text-slate-100 select-text whitespace-pre-wrap border border-slate-200 dark:border-slate-800"
                dir="ltr"
              >
                {evaluation.model_rewrite_clb9}
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                💡 این پاسخ نمونه از واژگان پیشرفته، افعال چندکلمه‌ای استاندارد، حروف ربط طبیعی و پاراگراف‌بندی هدفمند جهت کسب حداکثر نمره نگارش استفاده نموده است.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Lazy Registration & Cloud Sync Banner (confirmed guests only) */}
      {authChecked && !isAuthenticated && !isPersistedToCloud && !savedToHistory && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-indigo-500/40 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3 text-right">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/25 border border-indigo-400/40 flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5 text-indigo-300" />
            </div>
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-xs font-bold text-white">
                  این کارنامه در حافظه موقت مرورگر نگهداری می‌شود
                </p>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 border border-amber-300/40 font-semibold">
                  موقت (مهمان)
                </span>
              </div>
              <p className="text-[11px] text-slate-200 leading-relaxed">
                برای ثبت دائمی در پرونده تحلیلی، حفظ بازنویسی طلایی و دسترسی در تمام دستگاه‌ها، با ۱ کلیک وارد شوید.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openAuthModal("save_report")}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white text-xs font-bold shadow-md shadow-indigo-950/40 flex items-center justify-center gap-1.5 shrink-0 transition cursor-pointer"
          >
            <span>ذخیره دائمی در کارنامه ابری</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 6. Footer Action Bar */}
      {evaluation && !isLoading && (
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
            ✅ در تاریخچه تمرین‌های شما ثبت شد
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {onRedo && (
              <button
                type="button"
                onClick={onRedo}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
              >
                <span>🔄 تمرین مجدد (Re-do / Clear)</span>
              </button>
            )}
            {onNext && (
              <button
                type="button"
                onClick={onNext}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm transition cursor-pointer"
              >
                <span>سوال بعدی (Next Question) ←</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

