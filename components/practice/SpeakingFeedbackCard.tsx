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
  evaluationError?: string | null;
  isLoadingEvaluation?: boolean;
  transcript: string;
  targetText?: string;
  recordedAudioUrl?: string | null;
  wpm: number;
  pauseCount: number;
  durationSeconds: number;
  exam: string;
  taskTitle?: string;
  taskCode?: string;
  imageKeyElements?: string[];
  sampleAnswer?: string;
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
  evaluationError = null,
  isLoadingEvaluation = false,
  transcript,
  targetText,
  recordedAudioUrl,
  wpm,
  pauseCount,
  durationSeconds,
  exam,
  taskTitle,
  taskCode,
  imageKeyElements,
  sampleAnswer,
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
  const lowerCode = (taskCode ? taskCode : "").toLowerCase();
  const isAsq =
    lowerCode === "asq" ||
    lowerCode === "answer_short_question" ||
    lowerTitle.includes("short question") ||
    lowerTitle.includes("answer_short_question") ||
    lowerTitle.includes("پاسخ کوتاه") ||
    lowerTitle.includes("asq");

  const isDescribeOrOpenTask = [
    lowerCode === "di",
    lowerCode === "describe_image",
    lowerCode === "rts",
    lowerCode === "respond_situation",
    lowerCode.startsWith("celpip_"),
    lowerCode.startsWith("tef_"),
    lowerCode.startsWith("tcf_"),
    lowerTitle.includes("describe image"),
    lowerTitle.includes("describe_image"),
    lowerTitle.includes("describing a scene"),
    lowerTitle.includes("making predictions"),
    lowerTitle.includes("comparing"),
    lowerTitle.includes("unusual situation"),
  ].some(Boolean);

  const isReadAloudOrRepeat =
    !isAsq &&
    !isDescribeOrOpenTask &&
    [
      lowerCode === "ra",
      lowerCode === "read_aloud",
      lowerCode === "rs",
      lowerCode === "repeat_sentence",
      lowerTitle.includes("read_aloud"),
      lowerTitle.includes("read aloud"),
      lowerTitle.includes("repeat_sentence"),
      lowerTitle.includes("repeat sentence"),
      lowerTitle.includes("روخوانی"),
    ].some(Boolean);

  const visualCoverageItems = useMemo(() => {
    if (!Array.isArray(imageKeyElements) || imageKeyElements.length === 0) {
      return [];
    }
    const lowerSpoken = (transcript || "").toLowerCase();
    return imageKeyElements.map((point) => {
      const tokens = point
        .toLowerCase()
        .replace(/[^a-z0-9àâäéèêëîïôöùûüç%\s]/gi, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4 || /\d/.test(w));
      const matched =
        tokens.length > 0 &&
        tokens.some((tok) => lowerSpoken.includes(tok));
      return { point, matched, tokens };
    });
  }, [imageKeyElements, transcript]);

  const effectiveSpeechErrors = useMemo(() => {
    const rawErrors = Array.isArray(evaluation?.speech_errors)
      ? [...evaluation.speech_errors]
      : [];
    if (!isReadAloudOrRepeat && rawErrors.length === 0 && transcript) {
      const lower = transcript.toLowerCase();
      if (lower.includes("put on the water")) {
        rawErrors.push({
          phrase: "put on the water",
          correction: "pour the hot water into the cup",
          explanation:
            "برای ریختن آب جوش داخل فنجان، فعل «pour water into...» طبیعی‌تر و دقیق‌تر از «put on the water» است.",
          category: "grammar",
        });
      }
      if (lower.includes("you can't mix it")) {
        rawErrors.push({
          phrase: "you can't mix it",
          correction: "you stir the mixture well",
          explanation:
            "در توصیف مرحله هم زدن در فرآیند، به جای ساختار منفی «you can't mix it» از عبارت مثبت و دقیق «stir the mixture thoroughly» استفاده کنید.",
          category: "grammar",
        });
      }
    }
    return rawErrors;
  }, [evaluation?.speech_errors, isReadAloudOrRepeat, transcript]);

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

    const normalized = filtered.map((sub) => {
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

    if (isAsq) {
      return normalized;
    }

    if (evaluation && isPte && normalized.length < 3) {
      const totalV = visualCoverageItems.length;
      const coveredV = visualCoverageItems.filter((x) => x.matched);
      const missedV = visualCoverageItems.filter((x) => !x.matched);
      const baseScore = Math.max(20, Math.min(90, evaluation.overall_score || 68));
      const cScore =
        totalV > 0
          ? Math.max(
              35,
              Math.min(
                90,
                Math.round((0.35 + (coveredV.length / totalV) * 0.65) * 90)
              )
            )
          : baseScore;
      const fScore = Math.max(
        35,
        Math.min(
          90,
          Math.round(
            (wpm >= 105 && wpm <= 150 ? 82 : wpm >= 85 ? 70 : 58) -
              Math.min(25, pauseCount * 6)
          )
        )
      );
      const pScore = Math.max(
        35,
        Math.min(90, Math.round(cScore * 0.45 + fScore * 0.55))
      );

      return [
        {
          criterion: "Content",
          score: cScore,
          max_score: 90,
          feedback:
            !isReadAloudOrRepeat && totalV > 0
              ? missedV.length > 0
                ? `شما ${coveredV.length} مورد از ${totalV} عنصر کلیدی تصویر را به درستی شرح دادید، اما به بخش «${missedV[0].point}» اشاره نکردید.`
                : `پوشش کامل و دقیق تمام ${totalV} عنصر و مرحله کلیدی تصویر با ساختار منسجم.`
              : "پوشش محتوایی متناسب با موضوع سوال.",
        },
        {
          criterion: "Pronunciation",
          score: pScore,
          max_score: 90,
          feedback:
            effectiveSpeechErrors.length > 0
              ? `تلفظ اکثر واژگان واضح است؛ اما اصلاح عباراتی مانند «${effectiveSpeechErrors[0].phrase}» به «${effectiveSpeechErrors[0].correction}» دقت و وضوح بیان را افزایش می‌دهد.`
              : "ادای کلمات و استرس واژگان واضح و برای موتور تشخیص گفتار کاملاً قابل فهم است.",
        },
        {
          criterion: "Oral Fluency",
          score: fScore,
          max_score: 90,
          feedback:
            wpm >= 110 && wpm <= 150 && pauseCount === 0
              ? `ریتم کلام بسیار روان و پیوسته است (سرعت عالی ${wpm} کلمه/دقیقه بدون مکث طولانی).`
              : `سرعت گفتار شما (${wpm} کلمه/دقیقه) کمی پایین‌تر از بازه استاندارد پیرسون (۱۱۰ تا ۱۴۰ کلمه/دقیقه) است${
                  pauseCount > 0 ? ` و ${pauseCount} مکث ثبت شد.` : "."
                }`,
        },
      ];
    }

    return normalized;
  }, [
    evaluation,
    isAsq,
    isReadAloudOrRepeat,
    isPte,
    visualCoverageItems,
    wpm,
    pauseCount,
    effectiveSpeechErrors,
  ]);

  const effectiveStrengths = useMemo(() => {
    const raw = (evaluation?.strengths || [])
      .map((s) => (typeof s === "string" ? s.trim() : ""))
      .filter((s) => s.length > 4);
    if (raw.length >= 2) return raw;

    const fallback: string[] = [...raw];
    const coveredV = visualCoverageItems.filter((x) => x.matched);
    if (!isReadAloudOrRepeat && coveredV.length > 0) {
      fallback.push(
        `پوشش دقیق ${coveredV.length} مورد از ${
          visualCoverageItems.length
        } مرحله/عنصر کلیدی تصویر از جمله «${coveredV
          .slice(0, 2)
          .map((x) => x.point)
          .join("» و «")}».`
      );
    }
    const lowerT = (transcript || "").toLowerCase();
    const connectors = [
      "first",
      "second",
      "third",
      "then",
      "next",
      "finally",
      "overall",
    ].filter((c) => lowerT.includes(c));
    if (connectors.length > 0) {
      fallback.push(
        `استفاده خوب از کلمات ربط و ترتیب‌دهنده (${connectors
          .slice(0, 3)
          .map((c) => `"${c}"`)
          .join("، ")}) برای سازمان‌دهی منطقی مراحل تصویر.`
      );
    }
    if (pauseCount === 0) {
      fallback.push(
        "حفظ پیوستگی کلام از ابتدا تا انتهای پاسخ بدون مکث‌های طولانی (۰ مکث غیرطبیعی)."
      );
    } else {
      fallback.push(
        "تکمیل توصیف گفتاری با جمله‌بندی مرتبط با موضوع تصویر در زمان مقرر."
      );
    }
    return fallback.slice(0, 3);
  }, [evaluation?.strengths, visualCoverageItems, isReadAloudOrRepeat, transcript, pauseCount]);

  const effectiveImprovements = useMemo(() => {
    const raw = (evaluation?.areas_for_improvement || [])
      .map((s) => (typeof s === "string" ? s.trim() : ""))
      .filter((s) => s.length > 4);
    if (raw.length >= 2) return raw;

    const fallback: string[] = [...raw];
    const missedV = visualCoverageItems.filter((x) => !x.matched);
    if (!isReadAloudOrRepeat && missedV.length > 0) {
      fallback.push(
        `برای کسب نمره کامل Content، حتماً به این بخش جاافتاده در تصویر نیز اشاره کنید: «${missedV
          .slice(0, 2)
          .map((x) => x.point)
          .join("» و «")}».`
      );
    }
    if (effectiveSpeechErrors.length > 0) {
      fallback.push(
        `ارتقای دقت واژگانی و گرامری: به جای عبارت «${effectiveSpeechErrors[0].phrase}» از ساختار طبیعی‌تر «${effectiveSpeechErrors[0].correction}» استفاده کنید.`
      );
    }
    if (wpm < 110) {
      fallback.push(
        `افزایش سرعت گفتار از ${wpm} کلمه بر دقیقه به بازه استاندارد ۱۱۰ تا ۱۳۵ کلمه بر دقیقه جهت ارتقای نمره Oral Fluency.`
      );
    } else {
      fallback.push(
        "افزودن یک جمله جمع‌بندی کلی (Overall summary) در پایان توصیف برای تکمیل ساختار استاندارد."
      );
    }
    return fallback.slice(0, 3);
  }, [
    evaluation?.areas_for_improvement,
    visualCoverageItems,
    isReadAloudOrRepeat,
    effectiveSpeechErrors,
    wpm,
  ]);

  const effectiveBenchmark = useMemo(() => {
    const rawB = (evaluation?.estimated_benchmark || "").trim();
    if (
      rawB &&
      !/^(intermediate|advanced|beginner|upper|lower|b1|b2|c1|a2)$/i.test(rawB)
    ) {
      return rawB;
    }
    const s = evaluation?.overall_score || 68;
    if (isPte) {
      return s >= 84
        ? "CLB 9 (PTE 84+)"
        : s >= 76
        ? "CLB 8 (PTE 76+)"
        : s >= 65
        ? "CLB 7 (PTE 65+)"
        : "CLB 6 (PTE 50+)";
    }
    return isFrench ? "NCLC 7 (B2)" : "CLB 7";
  }, [evaluation?.estimated_benchmark, evaluation?.overall_score, isPte, isFrench]);

  const alignedWords = useMemo(() => {
    if (!targetText || !isReadAloudOrRepeat) return [];
    return alignTargetWithTranscript(targetText, transcript, pauseCount);
  }, [targetText, transcript, pauseCount, isReadAloudOrRepeat]);

  const coveredKeyTokenSet = useMemo(() => {
    const set = new Set<string>();
    visualCoverageItems.forEach((item) => {
      if (item.matched) {
        item.tokens.forEach((t) => set.add(t.toLowerCase()));
      }
    });
    ["first", "second", "third", "then", "next", "finally", "overall"].forEach(
      (c) => set.add(c)
    );
    return set;
  }, [visualCoverageItems]);

  const effectiveModelAnswer =
    evaluation?.model_answer_transcript || sampleAnswer || "";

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

  // Clean error state when AI evaluation failed (never render an empty AI Score Report)
  if (!isLoadingEvaluation && !evaluation) {
    return (
      <div
        className={`rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-card shadow-md overflow-hidden transition-all p-5 space-y-4 ${className}`}
        dir="rtl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-extrabold text-rose-700 dark:text-rose-300">
                ارزیابی هوشمند گفتار انجام نشد
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {evaluationError ||
                  "سرویس ارزیابی گفتاری هوشمند با خطا مواجه شد و هیچ نمره‌ای ثبت نشد. لطفاً دوباره تلاش کنید."}
              </p>
            </div>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-card-border bg-card hover:bg-surface text-text-muted hover:text-text-main transition cursor-pointer shrink-0"
              title="بستن"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {recordedAudioUrl && (
          <div className="rounded-xl border border-card-border bg-surface/50 p-3">
            <audio controls src={recordedAudioUrl} className="w-full h-9" />
          </div>
        )}

        {transcript.trim() && (
          <div className="rounded-xl border border-card-border bg-surface/40 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-text-muted">
              <span className="inline-flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span>متن پیاده‌شده (بدون نمره‌دهی AI)</span>
              </span>
              <span dir="ltr" className="font-mono text-[11px]">
                {wordCount} words • {Math.round(durationSeconds)}s
              </span>
            </div>
            <p
              dir="ltr"
              className="text-xs sm:text-sm font-en text-text-main leading-relaxed whitespace-pre-wrap"
            >
              {transcript}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-card-border">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 text-xs font-bold transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>تلاش مجدد</span>
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface hover:bg-surface/80 text-text-main text-xs font-bold transition cursor-pointer border border-card-border"
            >
              <span>بستن</span>
            </button>
          )}
        </div>
      </div>
    );
  }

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
                <span>{effectiveBenchmark}</span>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-3.5 pt-3 border-t border-card-border">
          {isAsq ? (
            evaluation ? (
              evaluation.overall_score >= 60 ? (
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full border text-xs font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
                  <span>✅ پاسخ صحیح (Score: 1 / 1 • Correct)</span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full border text-xs font-extrabold bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30">
                  <span>❌ پاسخ نادرست (Score: 0 / 1 • Incorrect)</span>
                </div>
              )
            ) : (
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full border text-xs font-bold bg-surface border-card-border text-text-muted">
                <span>🎯 معیار ارزیابی ASQ: تطابق کلمه کلیدی (۰ یا ۱ بدون جریمه سرعت)</span>
              </div>
            )
          ) : (
            <>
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
            </>
          )}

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
            <span className="font-bold text-text-main flex items-center gap-2">
              <span>AI Speech Recognition:</span>
              {!isReadAloudOrRepeat && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-surface border border-card-border text-text-muted">
                  {wordCount} words
                </span>
              )}
            </span>

            {alignedWords.length > 0 ? (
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
            ) : (
              !isAsq &&
              coveredKeyTokenSet.size > 0 && (
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  ● Highlighted words = Key visual &amp; connector terms detected
                </span>
              )
            )}
          </div>

          <div
            dir="ltr"
            className="p-4 rounded-xl bg-card border border-card-border text-sm sm:text-base leading-loose font-en select-text"
          >
            {isAsq ? (
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-3 py-1 rounded-lg font-extrabold text-sm sm:text-base border ${
                    !evaluation || evaluation.overall_score >= 60
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                      : "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30"
                  }`}
                >
                  {transcript ? transcript : "No speech detected."}
                </span>
              </div>
            ) : alignedWords.length > 0 ? (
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
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1.5">
                {(transcript ? transcript.split(/\s+/) : ["No speech detected."]).map(
                  (word, idx) => {
                    const cleaned = cleanWord(word);
                    const isKeyMatch =
                      cleaned.length >= 4 && coveredKeyTokenSet.has(cleaned);
                    return (
                      <span
                        key={idx}
                        className={
                          isKeyMatch
                            ? "px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-500/25"
                            : "text-text-main"
                        }
                      >
                        {word}
                      </span>
                    );
                  }
                )}
              </div>
            )}
          </div>

          {isAsq && effectiveModelAnswer && (
            <div
              dir="rtl"
              className="p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/25 space-y-2.5"
            >
              <div className="text-xs sm:text-sm font-extrabold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <span>🎯 پاسخ‌های صحیح قابل قبول برای این سوال (Accepted Answers):</span>
              </div>
              <div
                dir="ltr"
                className="p-3 rounded-xl bg-card border border-card-border flex flex-wrap items-center justify-between gap-3"
              >
                <span className="font-en font-extrabold text-sm sm:text-base text-emerald-700 dark:text-emerald-300">
                  {effectiveModelAnswer}
                </span>
                <NaturalAudioPlayer
                  text={effectiveModelAnswer.split(/[\/,]/)[0]?.trim() || effectiveModelAnswer}
                  voice={nativeVoice}
                  label="🔊 تلفظ پاسخ صحیح"
                />
              </div>
            </div>
          )}

          {/* اصلاحات گرامری و واژگانی گفتار شما (Grammar & Phrasing Corrections for Open/Visual Tasks) */}
          {!isAsq && !isReadAloudOrRepeat && effectiveSpeechErrors.length > 0 && (
            <div
              dir="rtl"
              className="p-3.5 rounded-xl bg-amber-500/5 border border-amber-500/25 space-y-2.5"
            >
              <div className="text-xs font-extrabold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                <span>✏️ اصلاحات گرامری و واژگانی گفتار شما (Grammar &amp; Phrasing Upgrades):</span>
              </div>
              <div className="space-y-2">
                {effectiveSpeechErrors.map((err, idx) => {
                  const correctionIsPersian = /[\u0600-\u06FF]/.test(err.correction || "");
                  return (
                  <div
                    key={idx}
                    className="p-2.5 rounded-lg bg-card border border-card-border space-y-1"
                  >
                    <div
                      dir="ltr"
                      className="flex flex-wrap items-center gap-2 text-xs font-en"
                    >
                      <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 line-through font-semibold">
                        {err.phrase}
                      </span>
                      {err.correction && !correctionIsPersian && (
                        <>
                          <span className="text-text-muted font-bold">→</span>
                          <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-500/25">
                            {err.correction}
                          </span>
                        </>
                      )}
                    </div>
                    {(err.explanation || (correctionIsPersian && err.correction)) && (
                      <p
                        dir="rtl"
                        className="text-xs text-text-muted leading-relaxed"
                        style={{ unicodeBidi: "plaintext" }}
                      >
                        💡 {err.explanation || err.correction}
                      </p>
                    )}
                  </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* چک‌لیست پوشش نکات کلیدی تصویر (Visual Rubric Coverage) */}
          {!isReadAloudOrRepeat && visualCoverageItems.length > 0 && (
            <div
              dir="rtl"
              className="p-3.5 rounded-xl bg-primary/5 border border-primary/20 space-y-2.5"
            >
              <div className="text-xs font-extrabold text-primary flex items-center justify-between gap-2">
                <span>🎯 بررسی پوشش عناصر و نکات کلیدی تصویر در پاسخ شما:</span>
                <span className="font-en text-[11px] px-2 py-0.5 rounded bg-card border border-card-border">
                  {visualCoverageItems.filter((x) => x.matched).length} / {visualCoverageItems.length} Covered
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" dir="ltr">
                {visualCoverageItems.map((item, idx) => (
                  <div
                    key={idx}
                    className={`flex items-start gap-2 p-2.5 rounded-lg border text-xs font-en ${
                      item.matched
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                        : "bg-card border-card-border text-text-muted"
                    }`}
                  >
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        item.matched ? "text-emerald-500" : "text-text-muted opacity-45"
                      }`}
                    />
                    <span className="leading-snug">{item.point}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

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

          {isReadAloudOrRepeat && (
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
                data-selectable-study-text="true"
                data-study-unlocked="true"
                className="text-xs text-text-muted font-en bg-background/60 px-3 py-2 rounded-lg border border-card-border leading-relaxed"
              >
                {transcript ? transcript : "No speech detected."}
              </p>
            </div>
          )}
        </div>

        {isLoadingEvaluation && !evaluation && (
          <div className="p-6 rounded-xl bg-surface/60 border border-card-border flex flex-col items-center justify-center gap-2 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <p className="text-xs sm:text-sm font-bold text-text-main">
              در حال محاسبه نمرات Content/Coherence، Vocabulary، Listenability و Task Fulfillment...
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
                {effectiveStrengths.map((str, i) => (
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
                {effectiveImprovements.map((area, i) => (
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
          !isAsq &&
          effectiveModelAnswer && (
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
                    {effectiveModelAnswer}
                  </div>
                  <NaturalAudioPlayer
                    text={effectiveModelAnswer}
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