"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Clock,
  Gauge,
  PauseCircle,
  Award,
  ChevronDown,
  ChevronUp,
  X,
  ArrowRight,
  Loader2,
  FileText,
} from "lucide-react";
import NaturalAudioPlayer from "@/components/common/NaturalAudioPlayer";
import { recordGuestSubmission } from "@/lib/guestStore";
import type { SpeakingEvaluationResponse } from "@/app/api/ai/evaluate-speaking/route";

export interface SpeakingFeedbackCardProps {
  evaluation?: SpeakingEvaluationResponse | null;
  isLoadingEvaluation?: boolean;
  transcript: string;
  targetText?: string;
  recordedAudioUrl?: string | null;
  wpm: number;
  pauseCount: number;
  durationSeconds: number;
  exam: string;
  taskTitle?: string;
  onRetry?: () => void;
  onClose?: () => void;
  className?: string;
}

type WordStatus = "good" | "average" | "bad";

interface AlignedToken {
  word: string;
  status: WordStatus;
  spokenInstead?: string;
  pauseAfter?: boolean;
}

const NUMBER_EQUIVALENTS: Record<string, string[][]> = {
  "1%": [["1%"], ["1", "percent"], ["one", "percent"], ["onepercent"]],
  "2%": [["2%"], ["2", "percent"], ["two", "percent"]],
  "5%": [["5%"], ["5", "percent"], ["five", "percent"]],
  "10%": [["10%"], ["10", "percent"], ["ten", "percent"]],
  "50%": [["50%"], ["50", "percent"], ["fifty", "percent"]],
  "100%": [["100%"], ["100", "percent"], ["one", "hundred", "percent"]],
  "1": [["1"], ["one"]],
  "2": [["2"], ["two"]],
  "3": [["3"], ["three"]],
  "4": [["4"], ["four"]],
  "5": [["5"], ["five"]],
  "10": [["10"], ["ten"]],
};

function normalizeApostrophes(s: string): string {
  return s.replace(/[’‘`´]/g, "'");
}

function cleanWord(w: string): string {
  return normalizeApostrophes(w)
    .toLowerCase()
    .replace(/[^a-z0-9%']/gi, "");
}

/**
 * بررسی تطابق یک کلمه هدف (شامل کلمات خط‌تیره‌دار مثل first-class یا نمادهایی مثل 1%)
 * با ۱ یا چند کلمه متوالی در متن شنیده‌شده از میکروفون
 * خروجی: تعداد کلمات مصرف‌شده در آرایه spoken (۰ یعنی عدم تطابق)
 */
function matchTargetAgainstSpokenSlice(
  rawTargetWord: string,
  spokenCleanSlice: string[]
): number {
  if (spokenCleanSlice.length === 0) return 0;

  const cleanT = cleanWord(rawTargetWord);
  const firstSpoken = spokenCleanSlice[0];

  // ۱. تطابق مستقیم تک‌کلمه‌ای
  if (cleanT === firstSpoken) return 1;

  // ۲. بررسی معادل‌های عددی و درصدی (مثلاً "1%" در برابر ["one", "percent"] یا ["1%"])
  const numPatterns = NUMBER_EQUIVALENTS[cleanT];
  if (numPatterns) {
    for (const pattern of numPatterns) {
      if (spokenCleanSlice.length >= pattern.length) {
        const allMatch = pattern.every(
          (p, idx) => spokenCleanSlice[idx] === p
        );
        if (allMatch) return pattern.length;
      }
    }
  }

  // ۳. بررسی کلمات مرکب خط‌تیره‌دار (مثلاً "first-class" در متن -> ["first", "class"] در STT)
  if (rawTargetWord.includes("-") || rawTargetWord.includes("–")) {
    const parts = rawTargetWord
      .split(/[-–]+/)
      .map(cleanWord)
      .filter(Boolean);

    if (parts.length > 1 && spokenCleanSlice.length >= parts.length) {
      const allPartsMatch = parts.every(
        (part, idx) => spokenCleanSlice[idx] === part
      );
      if (allPartsMatch) return parts.length;
    }

    // یا اگر STT هر دو بخش را چسبیده برگردانده باشد
    const joinedParts = parts.join("");
    if (joinedParts && joinedParts === firstSpoken) return 1;
  }

  // ۴. اگر در متن دو کلمه چسبیده باشد یا برعکس (مثلاً twenty-five)
  if (
    spokenCleanSlice.length >= 2 &&
    cleanT === spokenCleanSlice[0] + spokenCleanSlice[1]
  ) {
    return 2;
  }

  return 0;
}

function isPartialOrSuffixMatch(
  targetClean: string,
  spokenClean: string
): boolean {
  if (!targetClean || !spokenClean) return false;
  if (targetClean === spokenClean) return false; // تطابق کامل نباید اینجا بیاید

  const baseT = targetClean.replace(/'s$|s$|ed$|ing$/i, "");
  const baseS = spokenClean.replace(/'s$|s$|ed$|ing$/i, "");
  if (baseT.length >= 3 && baseT === baseS) return true;

  if (targetClean.length >= 5 && spokenClean.length >= 5) {
    if (
      targetClean.slice(0, 4) === spokenClean.slice(0, 4) &&
      Math.abs(targetClean.length - spokenClean.length) <= 2
    ) {
      return true;
    }
  }
  return false;
}

function alignTargetWithTranscript(
  targetText: string,
  spokenTranscript: string,
  pauseCount: number
): AlignedToken[] {
  const targetWords = targetText.trim().split(/\s+/).filter(Boolean);
  const spokenRawWords = spokenTranscript.trim().split(/\s+/).filter(Boolean);
  const spokenCleanWords = spokenRawWords.map(cleanWord);

  if (targetWords.length === 0) return [];
  if (spokenRawWords.length === 0) {
    return targetWords.map((w) => ({ word: w, status: "bad" }));
  }

  const aligned: AlignedToken[] = [];
  let sIdx = 0;
  let pausesPlaced = 0;
  const pauseInterval =
    pauseCount > 0
      ? Math.max(5, Math.floor(targetWords.length / (pauseCount + 1)))
      : 999;

  for (let tIdx = 0; tIdx < targetWords.length; tIdx++) {
    const rawTarget = targetWords[tIdx];
    const cleanT = cleanWord(rawTarget);

    if (!cleanT) {
      aligned.push({ word: rawTarget, status: "good" });
      continue;
    }

    let matchedStatus: WordStatus = "bad";
    let spokenNote: string | undefined = undefined;

    for (
      let offset = 0;
      offset <= 3 && sIdx + offset < spokenRawWords.length;
      offset++
    ) {
      const sliceClean = spokenCleanWords.slice(sIdx + offset);
      const consumedCount = matchTargetAgainstSpokenSlice(
        rawTarget,
        sliceClean
      );

      if (consumedCount > 0) {
        matchedStatus = "good";
        sIdx = sIdx + offset + consumedCount;
        break;
      }

      const candidateRaw = spokenRawWords[sIdx + offset];
      const candidateClean = spokenCleanWords[sIdx + offset];

      if (isPartialOrSuffixMatch(cleanT, candidateClean)) {
        matchedStatus = "average";
        spokenNote = candidateRaw.replace(/[.,;!?]/g, "");
        sIdx = sIdx + offset + 1;
        break;
      }
    }

    // بررسی جایگزینی کلمه اشتباه (مثلاً "first" به جای "1%")
    if (matchedStatus === "bad" && sIdx < spokenRawWords.length) {
      const nextRawTarget =
        tIdx + 1 < targetWords.length ? targetWords[tIdx + 1] : "";
      const currentSpokenRaw = spokenRawWords[sIdx];

      if (nextRawTarget && sIdx + 1 < spokenCleanWords.length) {
        const nextSlice = spokenCleanWords.slice(sIdx + 1);
        const nextMatches =
          matchTargetAgainstSpokenSlice(nextRawTarget, nextSlice) > 0;
        if (nextMatches) {
          spokenNote = currentSpokenRaw.replace(/[.,;!?]/g, "");
          sIdx++;
        }
      }
    }

    const shouldShowPause =
      pausesPlaced < pauseCount &&
      tIdx > 0 &&
      tIdx < targetWords.length - 1 &&
      tIdx % pauseInterval === 0;

    if (shouldShowPause) {
      pausesPlaced++;
    }

    aligned.push({
      word: rawTarget,
      status: matchedStatus,
      spokenInstead: spokenNote,
      pauseAfter: shouldShowPause,
    });
  }

  return aligned;
}

export default function SpeakingFeedbackCard({
  evaluation,
  isLoadingEvaluation = false,
  transcript,
  targetText,
  recordedAudioUrl,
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
  const [isPersistedToCloud, setIsPersistedToCloud] = useState(
    Boolean(evaluation?.submission_id)
  );

  useEffect(() => {
    if (evaluation?.submission_id) {
      setIsPersistedToCloud(true);
    }
  }, [evaluation?.submission_id]);

  useEffect(() => {
    const handleSynced = () => setIsPersistedToCloud(true);
    if (typeof window !== "undefined") {
      window.addEventListener("guest_data_synced", handleSynced);
      return () =>
        window.removeEventListener("guest_data_synced", handleSynced);
    }
  }, []);

  useEffect(() => {
    if (evaluation && !evaluation.submission_id) {
      const fallbackTask = taskTitle ? taskTitle : "speaking_task";
      const fallbackPrompt = targetText ? targetText : fallbackTask;
      recordGuestSubmission({
        exam,
        skill: "speaking",
        taskId: fallbackTask,
        questionId: fallbackTask,
        promptText: fallbackPrompt,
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
  }, [
    evaluation,
    exam,
    taskTitle,
    targetText,
    transcript,
    wpm,
    pauseCount,
    durationSeconds,
  ]);

  const lowerExam = exam.toLowerCase();
  const isPte = lowerExam.includes("pte");
  const isFrench = [
    lowerExam.includes("tcf"),
    lowerExam.includes("tef"),
  ].some(Boolean);

  const lowerTitle = (taskTitle ? taskTitle : "").toLowerCase();
  const isReadAloudOrRepeat = [
    lowerTitle.includes("read_aloud"),
    lowerTitle.includes("read aloud"),
    lowerTitle.includes("repeat_sentence"),
    lowerTitle.includes("repeat sentence"),
    lowerTitle.includes("روخوانی"),
  ].some(Boolean);

  const filteredSubScores = useMemo(() => {
    const rawList = evaluation?.sub_scores ? evaluation.sub_scores : [];
    const filtered = rawList.filter((sub) => {
      if (!isReadAloudOrRepeat) return true;
      const crit = sub.criterion.toLowerCase();
      return (
        !crit.includes("grammar") &&
        !crit.includes("vocab") &&
        !sub.criterion.includes("دستور زبان")
      );
    });

    return filtered.map((sub) => {
      if (isPte && sub.max_score <= 10) {
        const scaledScore = Math.round((sub.score / sub.max_score) * 90);
        return {
          ...sub,
          score: scaledScore,
          max_score: 90,
        };
      }
      return sub;
    });
  }, [evaluation?.sub_scores, isReadAloudOrRepeat, isPte]);

  const alignedWords = useMemo(() => {
    if (!targetText) return [];
    return alignTargetWithTranscript(targetText, transcript, pauseCount);
  }, [targetText, transcript, pauseCount]);

  const wordStats = useMemo(() => {
    let good = 0;
    let avg = 0;
    let bad = 0;
    alignedWords.forEach((w) => {
      if (w.status === "good") good++;
      else if (w.status === "average") avg++;
      else bad++;
    });
    return { good, avg, bad };
  }, [alignedWords]);

  const detectedMistakes = useMemo(() => {
    return alignedWords.filter(
      (w) => w.status === "bad" || (w.status === "average" && w.spokenInstead)
    );
  }, [alignedWords]);

  const isWpmOptimal = wpm >= 110 && wpm <= 150;
  const wpmPillClass = isWpmOptimal
    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25"
    : wpm >= 90 && wpm <= 165
    ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25"
    : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25";

  const pausePillClass =
    pauseCount === 0
      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25"
      : pauseCount <= 2
      ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25"
      : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25";

  const wordCount = transcript.trim().split(/\s+/).filter(Boolean).length;
  const displayMaxScore =
    evaluation && evaluation.max_score ? evaluation.max_score : 90;
  const nativeVoice = isFrench ? "fr-CA-SylvieNeural" : "en-CA-LiamNeural";
  const checkIconClass = isPersistedToCloud
    ? "w-4 h-4 text-emerald-500"
    : "w-4 h-4 text-text-muted";

  return (
    <div
      className={`rounded-2xl border border-card-border bg-card shadow-md overflow-hidden transition-all space-y-5 ${className}`}
      dir="rtl"
    >
      {/* 1. Header & Telemetry */}
      <div className="p-5 bg-surface/60 border-b border-card-border text-text-main relative">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 left-4 p-1.5 rounded-lg border border-card-border bg-card hover:bg-surface text-text-muted hover:text-text-main transition cursor-pointer"
            title="بستن کارنامه"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-md bg-primary/10 border border-primary/20 text-primary text-xs font-en font-bold uppercase">
                {exam.toUpperCase()} • AI Score Report
              </span>
              {taskTitle && (
                <span className="text-xs text-text-muted font-en font-semibold">
                  {taskTitle}
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-text-main flex items-center gap-2">
              <span>کارنامه تحلیلی و تشخیص کلمه‌به‌کلمه گفتار</span>
              <Sparkles className="w-4 h-4 text-primary" />
            </h2>
          </div>

          {evaluation && (
            <div className="flex items-center gap-3 bg-card px-4 py-2.5 rounded-xl border border-card-border shadow-2xs">
              <div className="text-right">
                <div className="text-[10px] font-bold text-text-muted">
                  نمره کل (Overall)
                </div>
                <div className="text-2xl font-black text-primary font-en flex items-baseline gap-1">
                  <span>{evaluation.overall_score}</span>
                  <span className="text-xs text-text-muted">
                    / {displayMaxScore}
                  </span>
                </div>
              </div>
              <div className="h-8 w-px bg-card-border" />
              <div className="px-2.5 py-1 rounded-lg bg-surface border border-primary/25 text-primary font-extrabold text-xs font-en flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" />
                <span>{evaluation.estimated_benchmark}</span>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-3.5 pt-3 border-t border-card-border">
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${wpmPillClass}`}
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>سرعت گفتار: {wpm} کلمه/دقیقه</span>
            <span className="text-[10px] opacity-85 font-normal">
              ({isWpmOptimal ? "استاندارد ۱۱۰-۱۵۰" : wpm < 110 ? "کند" : "سریع"})
            </span>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${pausePillClass}`}
          >
            <PauseCircle className="w-3.5 h-3.5" />
            <span>مکث‌های طولانی: {pauseCount} مورد</span>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-card border border-card-border text-xs text-text-muted font-en">
            <Clock className="w-3 h-3 text-primary" />
            <span>{Math.round(durationSeconds)}s</span>
          </div>
        </div>
      </div>

      <div className="p-5 pt-0 space-y-5">
        {/* 2. Component Score Table */}
        {evaluation && filteredSubScores.length > 0 && (
          <div className="rounded-xl border border-card-border overflow-hidden bg-card">
            <div
              dir="ltr"
              className="grid grid-cols-12 bg-surface/70 border-b border-card-border px-4 py-2.5 text-xs font-extrabold text-text-muted font-en"
            >
              <div className="col-span-4 sm:col-span-3">Component</div>
              <div className="col-span-3 sm:col-span-2 text-center">Score</div>
              <div className="col-span-5 sm:col-span-7 text-right" dir="rtl">
                تحلیل و پیشنهاد بهبود (Diagnostic Suggestion)
              </div>
            </div>

            <div className="divide-y divide-card-border">
              {filteredSubScores.map((sub, i) => {
                const pct =
                  sub.max_score > 0 ? (sub.score / sub.max_score) * 100 : 75;
                return (
                  <div
                    key={i}
                    dir="ltr"
                    className="grid grid-cols-12 items-start sm:items-center px-4 py-3.5 gap-3 text-xs sm:text-sm"
                  >
                    <div className="col-span-4 sm:col-span-3 font-bold text-text-main font-en">
                      {sub.criterion}
                    </div>

                    <div className="col-span-3 sm:col-span-2 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-md font-en font-extrabold text-xs border ${
                          pct >= 80
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25"
                            : pct >= 60
                            ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25"
                            : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25"
                        }`}
                      >
                        {sub.score}/{sub.max_score}
                      </span>
                    </div>

                    <div
                      dir="rtl"
                      className="col-span-12 sm:col-span-7 text-xs text-text-main leading-relaxed text-right whitespace-normal break-words"
                      style={{ unicodeBidi: "plaintext" }}
                    >
                      {sub.feedback}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. Recorded Audio Player & Word-by-Word Colored Recognition */}
        <div className="space-y-3 rounded-xl border border-card-border bg-surface/30 p-4">
          {recordedAudioUrl && (
            <div
              dir="ltr"
              className="pb-3 border-b border-card-border flex flex-col sm:flex-row items-center justify-between gap-3"
            >
              <span className="text-xs font-bold text-text-muted font-en">
                🔊 Your Recorded Voice:
              </span>
              <audio
                controls
                src={recordedAudioUrl}
                className="h-9 w-full sm:w-80 rounded-lg"
              />
            </div>
          )}

          <div
            dir="ltr"
            className="flex flex-wrap items-center justify-between gap-2 text-xs font-en"
          >
            <span className="font-bold text-text-main">
              AI Speech Recognition:
            </span>

            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                Good ({wordStats.good})
              </span>
              <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                Average ({wordStats.avg})
              </span>
              <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                Bad / Replaced ({wordStats.bad})
              </span>
              {pauseCount > 0 && (
                <span className="inline-flex items-center gap-1 text-text-muted font-mono">
                  <strong className="text-primary">/</strong> Pause
                </span>
              )}
            </div>
          </div>

          <div
            dir="ltr"
            className="p-4 rounded-xl bg-card border border-card-border text-sm sm:text-base leading-loose font-en select-text"
          >
            {alignedWords.length > 0 ? (
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-2">
                {alignedWords.map((item, idx) => (
                  <React.Fragment key={idx}>
                    <span className="inline-flex items-baseline gap-1">
                      <span
                        className={`font-semibold transition-colors px-1 py-0.5 rounded ${
                          item.status === "good"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : item.status === "average"
                            ? "text-amber-600 dark:text-amber-400 bg-amber-500/10 border-b-2 border-amber-500"
                            : "text-rose-600 dark:text-rose-400 bg-rose-500/15 line-through decoration-rose-500 font-bold"
                        }`}
                        title={
                          item.status === "good"
                            ? "Good: تلفظ واضح و دقیق"
                            : item.status === "average"
                            ? `Average: تلفظ ناقص (شنیده شده: ${
                                item.spokenInstead
                                  ? item.spokenInstead
                                  : "ناواضح"
                              })`
                            : item.spokenInstead
                            ? `خطای جایگزینی: به جای "${item.word}" کلمه "${item.spokenInstead}" شنیده شد!`
                            : "Bad / Omitted: جاافتاده یا اشتباه خوانده شده"
                        }
                      >
                        {item.word}
                      </span>
                      {item.status === "bad" && item.spokenInstead && (
                        <span className="text-[11px] px-1.5 py-0.2 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 font-mono font-bold">
                          (گفتید: {item.spokenInstead})
                        </span>
                      )}
                    </span>
                    {item.pauseAfter && (
                      <span
                        className="text-primary font-black font-mono mx-1 select-none"
                        title="Pause detected (مکث طولانی)"
                      >
                        /
                      </span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            ) : (
              <p className="text-text-main">{transcript}</p>
            )}
          </div>

          {detectedMistakes.length > 0 && (
            <div
              dir="rtl"
              className="p-3 rounded-xl bg-rose-500/5 border border-rose-500/20 space-y-2"
            >
              <div className="text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  کلمات جاافتاده یا اشتباه تلفظ‌شده در صدای شما (تفاوت متن با صوت):
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {detectedMistakes.map((m, idx) => (
                  <div
                    key={idx}
                    dir="ltr"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-card border border-card-border text-xs font-en"
                  >
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {m.word.replace(/[.,;!?]/g, "")}
                    </span>
                    <span className="text-text-muted">←</span>
                    <span className="text-rose-600 dark:text-rose-400 font-mono font-semibold">
                      {m.spokenInstead
                        ? `شنیده‌شده: "${m.spokenInstead}"`
                        : "حذف‌شده / نامفهوم"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-1 flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px] text-text-muted">
              <span className="font-bold flex items-center gap-1">
                <FileText className="w-3 h-3 text-primary" />
                <span>
                  کلمات خام شنیده‌شده از میکروفون شما ({wordCount} کلمه):
                </span>
              </span>
              <span className="font-en text-[10px] px-1.5 py-0.5 rounded bg-surface border border-card-border">
                STT Transcript
              </span>
            </div>
            <p
              dir="ltr"
              className="text-xs text-text-muted font-en bg-background/60 px-3 py-2 rounded-lg border border-card-border leading-relaxed"
            >
              {transcript ? transcript : "No speech detected."}
            </p>
          </div>
        </div>

        {isLoadingEvaluation && !evaluation && (
          <div className="p-6 rounded-xl bg-surface/60 border border-card-border flex flex-col items-center justify-center gap-2 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <p className="text-xs sm:text-sm font-bold text-text-main">
              در حال محاسبه نمرات Content، Pronunciation و Oral Fluency...
            </p>
          </div>
        )}

        {/* 4. Strengths & Areas for Improvement */}
        {evaluation && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20 space-y-2">
              <h4 className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>نقاط قوت عملکرد شما</span>
              </h4>
              <ul className="text-xs text-text-main leading-relaxed space-y-1.5 list-disc list-inside">
                {evaluation.strengths.map((str, i) => (
                  <li key={i} style={{ unicodeBidi: "plaintext" }}>
                    {str}
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/20 space-y-2">
              <h4 className="text-xs font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>نکات کلیدی برای افزایش نمره</span>
              </h4>
              <ul className="text-xs text-text-main leading-relaxed space-y-1.5 list-disc list-inside">
                {evaluation.areas_for_improvement.map((area, i) => (
                  <li key={i} style={{ unicodeBidi: "plaintext" }}>
                    {area}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* 5. Native Pronunciation Reference */}
        {targetText && isReadAloudOrRepeat ? (
          <div className="p-3.5 rounded-xl border border-card-border bg-surface/40 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-bold text-text-main">
              🎧 گوش دادن به تلفظ و ریتم استاندارد این متن با صدای گوینده نیتیو:
            </div>
            <NaturalAudioPlayer
              text={targetText}
              voice={nativeVoice}
              label="پخش تلفظ معیار (Native Model)"
            />
          </div>
        ) : (
          evaluation?.model_answer_transcript && (
            <div className="rounded-xl border border-card-border bg-surface/30 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowModelAnswer((prev) => !prev)}
                className="w-full p-3.5 flex items-center justify-between text-right cursor-pointer hover:bg-surface/60 transition"
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <span className="font-bold text-xs sm:text-sm text-text-main">
                    مشاهده پاسخ نمونه سطح بالا (Sample Response)
                  </span>
                </div>
                {showModelAnswer ? (
                  <ChevronUp className="w-4 h-4 text-text-main" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-text-main" />
                )}
              </button>

              {showModelAnswer && (
                <div className="p-4 pt-2 space-y-3 border-t border-card-border">
                  <div
                    className="p-3.5 rounded-xl bg-card border border-card-border text-xs sm:text-sm text-text-main leading-relaxed font-en"
                    dir="ltr"
                  >
                    {evaluation.model_answer_transcript}
                  </div>
                  <NaturalAudioPlayer
                    text={evaluation.model_answer_transcript}
                    voice={nativeVoice}
                    label="گوش دادن به تلفظ مدل نیتیو"
                  />
                </div>
              )}
            </div>
          )
        )}

        {/* 6. Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-card-border">
          <div className="flex items-center gap-2 text-xs text-text-muted">
            <CheckCircle2 className={checkIconClass} />
            <span>
              {isPersistedToCloud
                ? "در تاریخچه تمرین‌های شما ثبت شد."
                : "تحلیل گفتار آماده است."}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface hover:bg-surface/80 text-text-main text-xs font-bold transition cursor-pointer border border-card-border"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>تمرین مجدد (Re-do)</span>
              </button>
            )}

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-primary hover:opacity-95 text-white text-xs font-bold shadow-2xs transition cursor-pointer"
              >
                <span>بستن (Close)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}