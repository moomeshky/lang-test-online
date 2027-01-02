"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import {
  getEffectiveTierForExam,
  getUnlockedQuestionIdsForTask,
  isExamRestrictedByPlan,
  isFullAccessTier,
  parseAllowedExams,
  resolveEffectivePlanTier,
  type AccessPolicyQuestionLike,
  type AllowedExamKey,
  type EffectiveAccessTier,
} from "@/lib/accessPolicy";

export interface QuestionAccessGateResult {
  accessTier: EffectiveAccessTier;
  effectiveExamTier: EffectiveAccessTier;
  allowedExams: AllowedExamKey[];
  examRestrictedByPlan: boolean;
  tierLoaded: boolean;
  unlockedQuestionIds: Set<string>;
  isQuestionLocked: (q?: (AccessPolicyQuestionLike & { is_locked?: boolean }) | null) => boolean;
}

/**
 * Shared client-side question access gate backed strictly by `supabase.auth.getSession()`
 * and `lib/accessPolicy.ts` (zero extra Supabase DB queries).
 */
export function useQuestionAccessGate<T extends AccessPolicyQuestionLike & { is_locked?: boolean }>(
  questions: readonly T[],
  exam?: string | null,
  enabled: boolean = true
): QuestionAccessGateResult {
  const [accessTier, setAccessTier] = useState<EffectiveAccessTier>("guest");
  const [allowedExams, setAllowedExams] = useState<AllowedExamKey[]>([]);
  const [tierLoaded, setTierLoaded] = useState(false);

  const applySession = useCallback((user: any | null | undefined) => {
    if (!user) {
      setAccessTier("guest");
      setAllowedExams([]);
      setTierLoaded(true);
      return;
    }
    const meta = (user.app_metadata || {}) as Record<string, any>;
    const resolved = resolveEffectivePlanTier({
      isAuthenticated: true,
      isAdmin: meta.role === "admin",
      rawTier: meta.plan_tier,
      proExpiresAt: meta.pro_expires_at,
    });
    setAccessTier(resolved);
    setAllowedExams(resolved === "admin" ? [] : parseAllowedExams(meta.allowed_exams));
    setTierLoaded(true);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const sb = getSupabaseClient();
    if (!sb) {
      setAccessTier("guest");
      setAllowedExams([]);
      setTierLoaded(true);
      return;
    }

    sb.auth
      .getSession()
      .then(({ data }) => {
        if (alive) applySession(data.session?.user);
      })
      .catch(() => {
        if (alive) applySession(null);
      });

    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      if (alive) applySession(session?.user);
    });

    return () => {
      alive = false;
      sub?.subscription?.unsubscribe();
    };
  }, [enabled, exam, applySession]);

  const effectiveExamTier = useMemo(
    () => getEffectiveTierForExam({ tier: accessTier, allowedExams }, exam),
    [accessTier, allowedExams, exam]
  );

  const examRestrictedByPlan = useMemo(
    () => isExamRestrictedByPlan({ tier: accessTier, allowedExams }, exam),
    [accessTier, allowedExams, exam]
  );

  const unlockedQuestionIds = useMemo(
    () => getUnlockedQuestionIdsForTask(questions, effectiveExamTier),
    [questions, effectiveExamTier]
  );

  const isQuestionLocked = useCallback(
    (q?: (AccessPolicyQuestionLike & { is_locked?: boolean }) | null): boolean => {
      if (!q) return false;
      if (Boolean(q.is_locked)) return true;
      if (!tierLoaded) return false;
      if (isFullAccessTier(effectiveExamTier)) return false;
      return !unlockedQuestionIds.has(q.id);
    },
    [tierLoaded, effectiveExamTier, unlockedQuestionIds]
  );

  return {
    accessTier,
    effectiveExamTier,
    allowedExams,
    examRestrictedByPlan,
    tierLoaded,
    unlockedQuestionIds,
    isQuestionLocked,
  };
}
