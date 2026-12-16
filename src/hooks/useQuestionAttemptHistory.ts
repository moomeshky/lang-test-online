"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import { getSolvedQuestionIds } from "@/lib/solvedQuestions";
import type { ExamQuestion } from "@/lib/questionsRepo";
import {
  type QuestionAttemptStats,
  getTaskQuestionsAttemptStats,
  getLocalQuestionStatsMap,
} from "@/lib/submissionsRepo";

export function useQuestionAttemptHistory(
  exam: string,
  skill: string,
  questions: ExamQuestion[]
) {
  const [statsMap, setStatsMap] = useState<Record<string, QuestionAttemptStats>>({});
  const [isLoading, setIsLoading] = useState(true);

  // Stabilize question IDs dependency
  const questionsRef = useRef(questions);
  questionsRef.current = questions;
  const questionIdsKey = useMemo(
    () => questions.map((q) => q.id).join(","),
    [questions]
  );

  const fetchHistory = useCallback(async () => {
    const currentQuestions = questionsRef.current;
    if (!currentQuestions || currentQuestions.length === 0) {
      setStatsMap({});
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      let userId: string | null = null;
      let token: string | undefined;

      const supabase = getSupabaseClient();
      if (supabase) {
        try {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (session?.user) {
            userId = session.user.id;
            token = session.access_token;
          }
        } catch {
          // ignore session read errors
        }
      }

      // Fallback: check localStorage for cached user
      if (!userId && typeof window !== "undefined") {
        try {
          const stored = localStorage.getItem("lang_auth_user");
          if (stored) {
            const parsed = JSON.parse(stored);
            if (parsed?.id) userId = parsed.id;
          }
        } catch {
          // ignore
        }
      }

      const solvedSet = getSolvedQuestionIds();

      const result = await getTaskQuestionsAttemptStats({
        userId,
        exam,
        skill,
        questions: currentQuestions,
        solvedSet,
        authToken: token,
      });

      setStatsMap(result);
    } catch (err) {
      console.warn("[useQuestionAttemptHistory] Failed to load history:", err);
      // Fallback: build stats from local stats map + solved set
      const solvedSet = getSolvedQuestionIds();
      const localMap = getLocalQuestionStatsMap();
      const fallbackMap: Record<string, QuestionAttemptStats> = {};
      currentQuestions.forEach((q) => {
        const localStat = localMap[q.id];
        const isSolved = solvedSet.has(q.id);
        if (localStat && localStat.attempts_count > 0) {
          fallbackMap[q.id] = { ...localStat };
        } else {
          fallbackMap[q.id] = {
            attempts_count: isSolved ? 1 : 0,
            best_score: null,
            latest_score: null,
            benchmark_level: null,
            status: isSolved ? "completed" : "new",
            needs_improvement: false,
            last_attempted_at: null,
          };
        }
      });
      setStatsMap(fallbackMap);
    } finally {
      setIsLoading(false);
    }
  }, [exam, skill, questionIdsKey]);

  const resetStatsMap = useCallback(
    (questionIds?: string[]) => {
      if (!questionIds || questionIds.length === 0) {
        setStatsMap({});
        return;
      }
      const idSet = new Set(questionIds);
      setStatsMap((prev) => {
        const next = { ...prev };
        idSet.forEach((id) => {
          next[id] = {
            attempts_count: 0,
            best_score: null,
            latest_score: null,
            benchmark_level: null,
            status: "new",
            needs_improvement: false,
            last_attempted_at: null,
          };
        });
        return next;
      });
    },
    []
  );

  useEffect(() => {
    fetchHistory();

    const handleUpdate = () => {
      fetchHistory();
    };

    if (typeof window !== "undefined") {
      window.addEventListener("question_stats_updated", handleUpdate);
      window.addEventListener("practice-submission-created", handleUpdate);
      window.addEventListener("storage", handleUpdate);
    }

    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("question_stats_updated", handleUpdate);
        window.removeEventListener("practice-submission-created", handleUpdate);
        window.removeEventListener("storage", handleUpdate);
      }
    };
  }, [fetchHistory]);

  return {
    statsMap,
    setStatsMap,
    resetStatsMap,
    isLoading,
    refreshHistory: fetchHistory,
  };
}

