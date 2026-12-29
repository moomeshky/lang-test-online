/**
 * Single Source of Truth for CLBTrack Commercial Access Policy & Paywall Gating.
 * Pure, dependency-free helper safe for both server API routes and client UI components.
 */

export type EffectiveAccessTier = "guest" | "free" | "pro" | "beta" | "admin";

export type QuestionSourceCategory = "official" | "original" | "recall";

export interface AccessPolicyQuestionLike {
  id: string;
  is_prediction?: boolean | null;
  source_type?: string | null;
  content?: { source_type?: unknown } | Record<string, unknown> | null;
  metadata?: { source_type?: unknown } | Record<string, unknown> | null;
}

export function isFullAccessTier(tier: EffectiveAccessTier): boolean {
  return tier === "admin" || tier === "pro" || tier === "beta";
}

/**
 * Resolves the effective access tier for a user, automatically expiring `pro` / `beta`
 * back to `free` when `pro_expires_at` (ISO date string) is in the past — without mutating DB.
 */
export function resolveEffectivePlanTier(options: {
  isAuthenticated: boolean;
  isAdmin?: boolean;
  rawTier?: string | null;
  proExpiresAt?: string | null;
}): EffectiveAccessTier {
  if (options.isAdmin) return "admin";
  if (!options.isAuthenticated) return "guest";

  const norm = String(options.rawTier || "free").trim().toLowerCase();
  if (norm === "admin") return "admin";

  if (norm === "pro" || norm === "beta") {
    if (options.proExpiresAt) {
      const expiresMs = Date.parse(String(options.proExpiresAt));
      if (Number.isFinite(expiresMs) && expiresMs < Date.now()) {
        return "free";
      }
    }
    return norm === "beta" ? "beta" : "pro";
  }

  return "free";
}

/**
 * Determines whether a user tier may open a specific CELPIP Full Mock (1..28):
 * - admin / active pro / active beta: ALL mocks (1..28)
 * - free (logged in): ONLY Mock 1
 * - guest: NONE (must sign up free for Mock 1)
 */
export function canAccessCelpipMock(
  mockNumber: number,
  tier: EffectiveAccessTier
): boolean {
  if (isFullAccessTier(tier)) return true;
  if (tier === "free") return Number(mockNumber) === 1;
  return false;
}

/**
 * Classifies a question into official / original / recall consistently with `resolveSourceType`.
 */
export function classifyQuestionSourceCategory(
  q: AccessPolicyQuestionLike
): QuestionSourceCategory {
  const fromContent = (q.content as Record<string, unknown> | undefined)?.source_type;
  const fromMeta = (q.metadata as Record<string, unknown> | undefined)?.source_type;
  const explicit = fromContent ?? fromMeta ?? q.source_type;
  if (explicit === "official" || explicit === "original" || explicit === "recall") {
    return explicit;
  }
  if (q.is_prediction || /^(pair_|studio_|tg_|digest_)/i.test(String(q.id || ""))) {
    return "recall";
  }
  return "official";
}

/**
 * Returns the exact set of unlocked question IDs for a task's ordered question list:
 * - admin / active pro / active beta: ALL question IDs
 * - guest: first 2 questions only
 * - free: up to 3 official + 3 original (تالیفی) + 3 recall (تجربه) — NO cross-category backfill
 */
export function getUnlockedQuestionIdsForTask<T extends AccessPolicyQuestionLike>(
  questions: readonly T[],
  tier: EffectiveAccessTier
): Set<string> {
  const unlocked = new Set<string>();
  if (!Array.isArray(questions) || questions.length === 0) return unlocked;

  if (isFullAccessTier(tier)) {
    for (const q of questions) {
      if (q?.id) unlocked.add(q.id);
    }
    return unlocked;
  }

  if (tier === "guest") {
    for (const q of questions.slice(0, 2)) {
      if (q?.id) unlocked.add(q.id);
    }
    return unlocked;
  }

  // Free tier: strictly up to 3 per category (official / original / recall), no backfill
  const counts: Record<QuestionSourceCategory, number> = {
    official: 0,
    original: 0,
    recall: 0,
  };
  for (const q of questions) {
    if (!q?.id) continue;
    const cat = classifyQuestionSourceCategory(q);
    if (counts[cat] < 3) {
      counts[cat] += 1;
      unlocked.add(q.id);
    }
  }
  return unlocked;
}

/**
 * Strips heavy/protected prompt, passage, media, MCQ, and sample-answer payloads
 * from locked questions returned by `/api/exam-questions` while preserving safe catalog metadata.
 */
export function stripLockedQuestionPayload<T extends Record<string, any>>(row: T): T {
  const c = (row.content && typeof row.content === "object" ? row.content : {}) as Record<
    string,
    unknown
  >;
  const safeContent: Record<string, unknown> = {
    source_type: classifyQuestionSourceCategory(row as unknown as AccessPolicyQuestionLike),
  };
  if (typeof c.topic_category === "string") safeContent.topic_category = c.topic_category;
  if (typeof c.email_tone === "string") safeContent.email_tone = c.email_tone;
  if (typeof c.difficulty_tier === "string") safeContent.difficulty_tier = c.difficulty_tier;

  return {
    ...row,
    is_locked: true,
    content: safeContent,
  };
}
