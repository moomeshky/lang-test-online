"use client";

import { useCallback, useState } from "react";
import type { WritingEvaluationResponse } from "@/app/api/ai/evaluate-writing/route";
import type { ExamQuestion } from "@/lib/questionsRepo";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { recordLocalQuestionAttempt } from "@/lib/submissionsRepo";
import { getSupabaseClient } from "@/lib/supabase";

export interface UseWritingEvaluationParams {
  /** Exam slug sent to the API and used for history (e.g. "tcf-canada", "tef-canada") */
  exam: string;
  /** Exam value expected by the evaluator (e.g. "tcf", "tef", "celpip", "pte-core") */
  apiExam: string;
  taskCode: string;
  currentQ?: ExamQuestion | null;
  promptText: string;
  text: string;
  wordCount: number;
}

/**
 * Shared "Submit → AI evaluation → history" flow for all writing runners.
 * Persists history via markQuestionAsSolved + recordLocalQuestionAttempt.
 */
export function useWritingEvaluation(params: UseWritingEvaluationParams) {
  const { exam, apiExam, taskCode, currentQ, promptText, text, wordCount } = params;
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evaluation, setEvaluation] = useState<WritingEvaluationResponse | null>(null);
  const [error, setError] = useState("");
  const [timerResetKey, setTimerResetKey] = useState(0);

  const reset = useCallback(() => {
    setEvaluation(null);
    setError("");
    setTimerResetKey((k) => k + 1);
  }, []);

  const evaluate = useCallback(async () => {
    if (!currentQ || isEvaluating) return;
    if (!text.trim()) {
      setError("ابتدا پاسخ خود را بنویسید.");
      return;
    }
    setIsEvaluating(true);
    setError("");
    setEvaluation(null);
    try {
      let userId: string | undefined;
      let token: string | undefined;
      try {
        const supabase = getSupabaseClient();
        if (supabase) {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (session?.user) {
            userId = session.user.id;
            token = session.access_token;
          }
        }
      } catch {}

      const res = await fetch("/api/ai/evaluate-writing", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          exam: apiExam,
          question_id: currentQ.id,
          task_id: taskCode,
          prompt_text: promptText,
          user_response: text,
          user_text: text,
          word_count: wordCount,
          sample_answer: currentQ.content?.sample_answer,
          user_id: userId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || data?.error || "خطا در ارزیابی نگارش");

      const result = data as WritingEvaluationResponse;
      if (!result.strengths?.length) {
        result.strengths = ["پاسخ شما بر اساس معیارهای رسمی آزمون بررسی شد.", "تلاش شما برای پوشش موضوع اصلی قابل قبول است."];
      }
      if (!result.weaknesses?.length) {
        result.weaknesses = [
          "برای نمره بالاتر، از ساختارهای مرکب و حروف ربط متنوع استفاده کنید.",
          "واژگان دقیق‌تر و بازنویسی مفاهیم با کلمات خودتان را تمرین کنید.",
        ];
      }
      if (!result.model_rewrite_clb9 && currentQ.content?.sample_answer) {
        result.model_rewrite_clb9 = currentQ.content.sample_answer;
      }
      setEvaluation(result);

      markQuestionAsSolved(currentQ.id);
      recordLocalQuestionAttempt({
        questionId: currentQ.id,
        score: result.overall_score,
        benchmarkLevel: result.estimated_clb_or_nclb,
        exam,
      });
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("practice-submission-created", {
            detail: { questionId: currentQ.id, exam, skill: "writing" },
          })
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "خطا در ارزیابی نگارش");
    } finally {
      setIsEvaluating(false);
    }
  }, [apiExam, currentQ, exam, isEvaluating, promptText, taskCode, text, wordCount]);

  return { isEvaluating, evaluation, error, setError, evaluate, reset, timerResetKey };
}

