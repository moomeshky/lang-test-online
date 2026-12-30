import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseClient, getSupabaseServerClient } from "@/lib/supabase";
import {
  getEffectiveTierForExam,
  parseAllowedExams,
  resolveEffectivePlanTier,
  type AllowedExamKey,
  type EffectiveAccessTier,
  type UserAccessContext,
} from "@/lib/accessPolicy";

export const QUOTA_LIMITS = {
  guest: 2,
  free: 5,
  pro: 30,
  beta: 30,
  admin: 999999,
} as const;

export const MONTHLY_QUOTA_LIMITS = {
  guest: 2,
  free: 20,
  pro: 350,
  beta: 350,
  admin: 999999,
} as const;

export type UserTier = EffectiveAccessTier;

export interface QuotaStatus {
  allowed: boolean;
  limit: number;
  used: number;
  remaining: number;
  monthly_limit?: number;
  monthly_used?: number;
  monthly_remaining?: number;
  reset_at: string;
  is_admin?: boolean;
  tier?: UserTier;
  message?: string;
}

// Verified admin emails with unlimited quota (exact match only)
export const ADMIN_WHITELIST: readonly string[] = [
  "1siamak1@gmail.com",
  "admin@linguaprep.ai",
  "developer@linguaprep.ai",
  "admin@celpip.ir",
];

export interface QuotaGuardResult {
  allowed: boolean;
  userId: string;
  userEmail: string | null;
  tier: UserTier;
  allowedExams: AllowedExamKey[];
  effectiveExamTier: UserTier;
  limit: number;
  used: number;
  remaining: number;
  monthlyLimit: number;
  monthlyUsed: number;
  monthlyRemaining: number;
  reset_at: string;
  is_admin?: boolean;
  response?: NextResponse; // Pre-configured 429 response when allowed is false
  recordSuccess: (options?: { tokensUsed?: number }) => Promise<void>;
}

// In-memory fallback tracking for guest sessions, offline tests, or unmigrated DB
interface MemoryUsageEntry {
  evaluations: number;
  monthlyEvaluations: number;
  tokens: number;
  tier: UserTier;
  dayString: string;
  monthString: string;
}
const memoryQuotaStore = new Map<string, MemoryUsageEntry>();

/**
 * Returns a server Supabase client using Service Role Key (bypassing RLS) if available,
 * or standard server client.
 */
function getAdminSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) return null;

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Computes current UTC date string (YYYY-MM-DD), UTC month start (YYYY-MM-01),
 * and next UTC midnight timestamp.
 */
export function getUtcDateBounds(): {
  todayString: string;
  monthStartString: string;
  monthKey: string;
  nextResetUtc: string;
} {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const date = String(now.getUTCDate()).padStart(2, "0");

  const todayString = `${year}-${month}-${date}`;
  const monthStartString = `${year}-${month}-01`;
  const monthKey = `${year}-${month}`;
  const nextReset = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0)
  );

  return {
    todayString,
    monthStartString,
    monthKey,
    nextResetUtc: nextReset.toISOString(),
  };
}

/**
 * Checks whether an email is recognized as a verified administrator (exact match only).
 */
export function isWhitelistedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return ADMIN_WHITELIST.some((adm) => adm.toLowerCase() === normalized);
}

/**
 * Checks whether user has admin privileges based on server-controlled signals only:
 * - exact match against ADMIN_WHITELIST
 * - user.app_metadata?.role === 'admin' (server-controlled; NEVER client-mutable user_metadata)
 * - quotaRecord?.plan_tier === 'admin' || quotaRecord?.tier === 'admin'
 * - profile?.role === 'admin' || profile?.tier === 'admin'
 */
export function isUserAdmin(options: {
  email?: string | null;
  app_metadata?: Record<string, any> | null;
  user_metadata?: Record<string, any> | null;
  plan_tier?: string | null;
  tier?: string | null;
  role?: string | null;
}): boolean {
  // 1. Direct Email Check (exact allowlist match only)
  if (options.email && isWhitelistedAdminEmail(options.email)) {
    return true;
  }

  // 2. Server-Controlled App Metadata Role Check (never trust client-mutable user_metadata)
  if (
    options.app_metadata?.role === "admin" ||
    options.app_metadata?.is_admin === true ||
    options.app_metadata?.claims_admin === true
  ) {
    return true;
  }

  // 3. Quota Record / Profile plan_tier Check
  if (
    options.plan_tier?.toLowerCase() === "admin" ||
    options.tier?.toLowerCase() === "admin"
  ) {
    return true;
  }

  // 4. Database Profile Role Check
  if (options.role?.toLowerCase() === "admin") {
    return true;
  }

  return false;
}

/**
 * Extracts and verifies user information from the incoming API request.
 */
export async function resolveUserFromRequest(
  req: NextRequest,
  explicitUserId?: string | null
): Promise<{
  userId: string;
  userEmail: string | null;
  clientIp: string | null;
  token: string | null;
  appMetadata: Record<string, any> | null;
  userMetadata: Record<string, any> | null;
}> {
  const authHeader = req.headers.get("authorization") || undefined;
  const token = authHeader?.replace(/^Bearer\s+/i, "") || null;
  const clientIp =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    null;

  let resolvedUserId = explicitUserId || null;
  let resolvedUserEmail: string | null = null;
  let resolvedAppMetadata: Record<string, any> | null = null;
  let resolvedUserMetadata: Record<string, any> | null = null;

  if (token) {
    try {
      const supabase = getSupabaseServerClient(token) || getSupabaseClient();
      if (supabase) {
        const { data: { user } } = await supabase.auth.getUser(token);
        if (user) {
          resolvedUserId = user.id;
          resolvedUserEmail = user.email || null;
          resolvedAppMetadata = user.app_metadata || null;
          resolvedUserMetadata = user.user_metadata || null;
        }
      }
    } catch {
      // ignore token verification error
    }
  }

  // If token didn't provide email/metadata but explicitUserId was provided,
  // query user profile or auth admin
  if (
    resolvedUserId &&
    !resolvedUserEmail &&
    !resolvedUserId.startsWith("guest_") &&
    resolvedUserId !== "anonymous_guest"
  ) {
    const adminClient = getAdminSupabaseClient();
    if (adminClient) {
      try {
        const { data: { user } } = await adminClient.auth.admin.getUserById(resolvedUserId);
        if (user) {
          resolvedUserEmail = user.email || null;
          resolvedAppMetadata = user.app_metadata || null;
          resolvedUserMetadata = user.user_metadata || null;
        }
      } catch {
        // ignore
      }
    }
  }

  // Fallback to client IP if no user ID could be resolved
  const finalUserId = resolvedUserId || (clientIp ? `guest_${clientIp}` : "anonymous_guest");

  return {
    userId: finalUserId,
    userEmail: resolvedUserEmail,
    clientIp,
    token,
    appMetadata: resolvedAppMetadata,
    userMetadata: resolvedUserMetadata,
  };
}

/**
 * Resolves effective user tier ('guest' | 'free' | 'pro' | 'beta' | 'admin')
 * with automatic `app_metadata.pro_expires_at` expiration back to 'free'.
 */
async function resolveUserTier(
  userId: string,
  userEmail: string | null,
  token: string | null,
  appMetadata?: Record<string, any> | null
): Promise<UserTier> {
  const isGuest =
    !userId || userId.startsWith("guest_") || userId === "anonymous_guest";

  // 1. Direct admin check (exact email allowlist or server-controlled app_metadata.role)
  if (
    isUserAdmin({
      email: userEmail,
      app_metadata: appMetadata,
    })
  ) {
    return "admin";
  }

  if (isGuest) {
    return "guest";
  }

  const proExpiresAt =
    typeof appMetadata?.pro_expires_at === "string"
      ? appMetadata.pro_expires_at
      : null;

  let rawTier: string | null =
    typeof appMetadata?.plan_tier === "string"
      ? appMetadata.plan_tier
      : typeof appMetadata?.tier === "string"
      ? appMetadata.tier
      : null;

  // 2. Query user profile & quota record from database
  const supabase =
    getAdminSupabaseClient() ||
    (token ? getSupabaseServerClient(token) : null) ||
    getSupabaseClient();

  if (supabase) {
    try {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role, tier, email")
        .eq("id", userId)
        .maybeSingle();

      if (profile) {
        if (
          isUserAdmin({
            email: profile.email,
            role: profile.role,
            tier: profile.tier,
          })
        ) {
          return "admin";
        }
        if (profile.tier === "pro" || profile.tier === "beta" || (profile as any).is_pro === true) {
          rawTier = rawTier || (profile.tier === "beta" ? "beta" : "pro");
        }
      }

      const { data: quotaRecord } = await supabase
        .from("user_usage_quotas")
        .select("tier, plan_tier")
        .eq("user_id", userId)
        .order("current_date", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (quotaRecord) {
        if (
          isUserAdmin({
            plan_tier: (quotaRecord as any).plan_tier,
            tier: quotaRecord.tier,
          })
        ) {
          return "admin";
        }
        const qt = String((quotaRecord as any).plan_tier || quotaRecord.tier || "").toLowerCase();
        if (qt === "pro" || qt === "beta") {
          rawTier = rawTier || qt;
        }
      }
    } catch {
      // ignore DB read error
    }
  }

  return resolveEffectivePlanTier({
    isAuthenticated: true,
    isAdmin: false,
    rawTier,
    proExpiresAt,
  });
}

/**
 * Lightweight server helper to resolve a request's access context
 * (`tier` + optional `allowedExams` from `app_metadata.allowed_exams`).
 */
export async function resolveRequestAccessContext(
  req: NextRequest,
  explicitUserId?: string | null
): Promise<UserAccessContext & { allowedExams: AllowedExamKey[] }> {
  const { userId, userEmail, token, appMetadata } = await resolveUserFromRequest(
    req,
    explicitUserId
  );
  const tier = await resolveUserTier(userId, userEmail, token, appMetadata);
  const allowedExams =
    tier === "admin" ? [] : parseAllowedExams(appMetadata?.allowed_exams);
  return { tier, allowedExams };
}

/**
 * Lightweight server helper to resolve a request's effective access tier
 * (`guest` | `free` | `pro` | `beta` | `admin`) for paywall/API gating.
 * When `exam` is supplied, respects `app_metadata.allowed_exams` scoping.
 */
export async function resolveRequestAccessTier(
  req: NextRequest,
  explicitUserId?: string | null,
  exam?: string | null
): Promise<EffectiveAccessTier> {
  const ctx = await resolveRequestAccessContext(req, explicitUserId);
  return getEffectiveTierForExam(ctx, exam);
}

function buildFairUseLimitMessage(
  tier: UserTier,
  reason: "daily" | "monthly" | "guest_total"
): string {
  if (tier === "guest" || reason === "guest_total") {
    return "سهمیه استفاده منصفانه مهمان (۲ ارزیابی رایگان) به پایان رسید. برای دریافت سهمیه روزانه و ماهانه رایگان، وارد حساب کاربری خود شوید.";
  }
  if (tier === "free") {
    return reason === "monthly"
      ? "سهمیه استفاده منصفانه ماهانه طرح رایگان (۲۰ ارزیابی) تکمیل شده است. برای ادامه تمرین گسترده‌تر، حساب خود را به نسخه Pro ارتقا دهید."
      : "سهمیه استفاده منصفانه روزانه شما (۵ ارزیابی) برای امروز تکمیل شد. فردا مجدداً تلاش کنید یا حساب خود را به نسخه Pro ارتقا دهید.";
  }
  return reason === "monthly"
    ? "سهمیه استفاده منصفانه ماهانه طرح Pro (۳۵۰ ارزیابی) برای این ماه تکمیل شده است. سهمیه شما در ابتدای ماه آینده تجدید می‌شود."
    : "سهمیه استفاده منصفانه روزانه شما (۳۰ ارزیابی) برای امروز تکمیل شده است. فردا پس از ریست روزانه مجدداً در دسترس خواهد بود.";
}

/**
 * Core Fair-Use Quota Guard:
 * - guest: 2 evaluations total (per IP/window)
 * - free: 5/day AND 20/month
 * - pro / active beta: 30/day AND 350/month (auto-downgrades to free if `pro_expires_at` passed)
 * - admin: unlimited
 */
export async function checkQuotaGuard(
  req: NextRequest,
  options?: {
    explicitUserId?: string | null;
    skill?: "writing" | "speaking";
    exam?: string | null;
  }
): Promise<QuotaGuardResult> {
  const { userId, userEmail, token, appMetadata } = await resolveUserFromRequest(
    req,
    options?.explicitUserId
  );
  const { todayString, monthStartString, monthKey, nextResetUtc } = getUtcDateBounds();
  const tier = await resolveUserTier(userId, userEmail, token, appMetadata);
  const allowedExams =
    tier === "admin" ? [] : parseAllowedExams(appMetadata?.allowed_exams);
  const effectiveExamTier = getEffectiveTierForExam(
    { tier, allowedExams },
    options?.exam
  );
  // Daily/monthly fair-use quota remains unified across the account
  const limit = QUOTA_LIMITS[tier];
  const monthlyLimit = MONTHLY_QUOTA_LIMITS[tier];

  // 1. Admin gets instant bypass: Never returns 429
  if (
    tier === "admin" ||
    isUserAdmin({
      email: userEmail,
      app_metadata: appMetadata,
    })
  ) {
    return {
      allowed: true,
      userId,
      userEmail,
      tier: "admin",
      allowedExams: [],
      effectiveExamTier: "admin",
      limit: 999999,
      used: 0,
      remaining: 999999,
      monthlyLimit: 999999,
      monthlyUsed: 0,
      monthlyRemaining: 999999,
      reset_at: nextResetUtc,
      is_admin: true,
      recordSuccess: async () => {},
    };
  }

  let usedEvaluations = 0;
  let monthlyUsed = 0;
  let tokensUsed = 0;
  let dbRecordFound = false;

  const supabase =
    getAdminSupabaseClient() ||
    (token ? getSupabaseServerClient(token) : null) ||
    getSupabaseClient();

  // 2. Query user_usage_quotas in Supabase for current UTC month (and all-time total for guests)
  if (supabase) {
    try {
      let query = supabase
        .from("user_usage_quotas")
        .select("current_date, ai_evaluations_count, tokens_used")
        .eq("user_id", userId);

      if (tier !== "guest") {
        query = query.gte("current_date", monthStartString);
      }

      const { data, error } = await query;

      if (!error && Array.isArray(data) && data.length > 0) {
        dbRecordFound = true;
        for (const row of data) {
          const rowCount = Number((row as any).ai_evaluations_count) || 0;
          monthlyUsed += rowCount;
          if (String((row as any).current_date || "").slice(0, 10) === todayString) {
            usedEvaluations = rowCount;
            tokensUsed = Number((row as any).tokens_used) || 0;
          }
        }
        if (tier === "guest") {
          usedEvaluations = monthlyUsed;
        }
      }
    } catch (err) {
      console.warn("[quotaGuard] Database read warning:", err);
    }
  }

  // Fallback to in-memory store if DB record wasn't found
  if (!dbRecordFound) {
    const memKey = tier === "guest" ? `${userId}_total` : `${userId}_${monthKey}`;
    const mem = memoryQuotaStore.get(memKey);
    if (mem) {
      if (tier === "guest") {
        usedEvaluations = mem.monthlyEvaluations;
        monthlyUsed = mem.monthlyEvaluations;
      } else if (mem.monthString === monthKey) {
        monthlyUsed = mem.monthlyEvaluations;
        usedEvaluations = mem.dayString === todayString ? mem.evaluations : 0;
        tokensUsed = mem.dayString === todayString ? mem.tokens : 0;
      }
    }
  }

  const remaining = Math.max(0, limit - usedEvaluations);
  const monthlyRemaining = Math.max(0, monthlyLimit - monthlyUsed);
  const dailyExceeded = usedEvaluations >= limit;
  const monthlyExceeded = monthlyUsed >= monthlyLimit;
  const allowed = !dailyExceeded && !monthlyExceeded;

  // Callback to increment evaluations on successful LLM completion
  const recordSuccess = async (successOptions?: { tokensUsed?: number }) => {
    const addedTokens = successOptions?.tokensUsed || 650;
    const nextEvaluations = usedEvaluations + 1;
    const nextMonthlyEvaluations = monthlyUsed + 1;
    const nextTokens = tokensUsed + addedTokens;

    const memKey = tier === "guest" ? `${userId}_total` : `${userId}_${monthKey}`;
    memoryQuotaStore.set(memKey, {
      evaluations: nextEvaluations,
      monthlyEvaluations: nextMonthlyEvaluations,
      tokens: nextTokens,
      tier,
      dayString: todayString,
      monthString: monthKey,
    });

    if (supabase) {
      try {
        const dbTier = tier === "beta" ? "pro" : tier === "guest" ? "free" : tier;
        await supabase
          .from("user_usage_quotas")
          .upsert(
            {
              user_id: userId,
              current_date: todayString,
              tier: dbTier,
              ai_evaluations_count: nextEvaluations,
              tokens_used: nextTokens,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id,current_date" }
          );
      } catch (err) {
        console.warn("[quotaGuard] Failed to persist quota usage to DB:", err);
      }
    }
  };

  if (!allowed) {
    const reason =
      tier === "guest" ? "guest_total" : monthlyExceeded ? "monthly" : "daily";
    const message = buildFairUseLimitMessage(tier, reason);
    const response = NextResponse.json(
      {
        error: "QUOTA_EXCEEDED",
        message,
        limit,
        used: usedEvaluations,
        remaining,
        monthly_limit: monthlyLimit,
        monthly_used: monthlyUsed,
        monthly_remaining: monthlyRemaining,
        tier,
        reset_at: nextResetUtc,
      },
      { status: 429 }
    );

    return {
      allowed: false,
      userId,
      userEmail,
      tier,
      allowedExams,
      effectiveExamTier,
      limit,
      used: usedEvaluations,
      remaining,
      monthlyLimit,
      monthlyUsed,
      monthlyRemaining,
      reset_at: nextResetUtc,
      response,
      recordSuccess,
    };
  }

  return {
    allowed: true,
    userId,
    userEmail,
    tier,
    allowedExams,
    effectiveExamTier,
    limit,
    used: usedEvaluations,
    remaining,
    monthlyLimit,
    monthlyUsed,
    monthlyRemaining,
    reset_at: nextResetUtc,
    recordSuccess,
  };
}
