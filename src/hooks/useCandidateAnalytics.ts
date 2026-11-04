"use client";

import { useState, useEffect, useCallback } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import type {
  AnalyticsSummaryResponse,
  MistakeBankItem,
  SkillScoreSummary,
} from "@/app/api/analytics/summary/route";
import type { PracticeSubmissionRecord } from "@/lib/submissionsRepo";
import { loadStudyPlan } from "@/lib/studyPlanStorage";

export type { AnalyticsSummaryResponse, MistakeBankItem, SkillScoreSummary };

export const EMPTY_SKILL_BREAKDOWN: Record<
  "speaking" | "writing" | "reading" | "listening",
  SkillScoreSummary
> = {
  speaking: {
    skill: "speaking",
    labelFa: "گفتار (Speaking)",
    icon: "🎙️",
    averageScore: 0,
    maxScore: 12,
    scorePercentage: 0,
    completedCount: 0,
    benchmarkLabel: "—",
    targetScore: 9,
    status: "needs_work",
  },
  writing: {
    skill: "writing",
    labelFa: "نگارش (Writing)",
    icon: "✍️",
    averageScore: 0,
    maxScore: 12,
    scorePercentage: 0,
    completedCount: 0,
    benchmarkLabel: "—",
    targetScore: 9,
    status: "needs_work",
  },
  reading: {
    skill: "reading",
    labelFa: "خواندن (Reading)",
    icon: "📖",
    averageScore: 0,
    maxScore: 12,
    scorePercentage: 0,
    completedCount: 0,
    benchmarkLabel: "—",
    targetScore: 9,
    status: "needs_work",
  },
  listening: {
    skill: "listening",
    labelFa: "شنیدار (Listening)",
    icon: "🎧",
    averageScore: 0,
    maxScore: 12,
    scorePercentage: 0,
    completedCount: 0,
    benchmarkLabel: "—",
    targetScore: 9,
    status: "needs_work",
  },
};

export function useCandidateAnalytics() {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AnalyticsSummaryResponse>(() => {
    const plan = typeof window !== "undefined" ? loadStudyPlan() : null;
    return {
      targetBenchmark: plan?.targetCLB || "CLB 8",
      targetScoreNumber: plan?.targetCLB ? parseFloat(plan.targetCLB.replace(/\D/g, "") || "8") : 8,
      currentEstimatedBenchmark: null,
      currentEstimatedScoreNumber: null,
      totalCompletedPractices: 0,
      studyStreakDays: 0,
      skillBreakdown: EMPTY_SKILL_BREAKDOWN,
      chartData: [],
      mistakeBank: [],
      recentSubmissions: [],
      isSampleData: false,
    };
  });

  const fetchAnalytics = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      let token: string | undefined;
      const supabase = getSupabaseClient();

      if (supabase) {
        try {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (session?.access_token) {
            token = session.access_token;
          }
        } catch {
          // Ignore session fetch error
        }
      }

      // Query /api/analytics/summary
      const res = await fetch("/api/analytics/summary", {
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (!res.ok) {
        throw new Error(`Analytics API returned status ${res.status}`);
      }

      const json = await res.json();
      if (json?.data) {
        setData(json.data as AnalyticsSummaryResponse);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load candidate analytics";
      console.warn("[useCandidateAnalytics] Error querying analytics summary:", msg);
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalytics();

    // Auto-refresh when auth state changes (sign in, sign out)
    const supabase = getSupabaseClient();
    if (supabase) {
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange(() => {
        fetchAnalytics();
      });

      return () => {
        subscription?.unsubscribe();
      };
    }
  }, [fetchAnalytics]);

  return {
    data,
    isLoading,
    error,
    refetch: fetchAnalytics,
  };
}
