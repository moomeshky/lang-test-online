import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseClient, getSupabaseServerClient } from "@/lib/supabase";

export const QUOTA_LIMITS = {
  free: 5,
  pro: 30,
  admin: 999,
} as const;

export type UserTier = "free" | "pro" | "admin";

export interface QuotaStatus {
  allowed: boolean;
  limit: number;
  used: number;
  remaining: number;
  reset_at: string;
  is_admin?: boolean;
  tier?: UserTier;
  message?: string;
}

// Admin emails with unlimited quota
export const ADMIN_WHITELIST: readonly string[] = [
  "1siamak1@gmail.com",
  "admin@linguaprep.ai",
  "developer@linguaprep.ai",
  "admin@celpip.ir",
  "admin@example.com",
];

export interface QuotaGuardResult {
  allowed: boolean;
  userId: string;
  userEmail: string | null;
  tier: UserTier;
  limit: number;
  used: number;
  remaining: number;
  reset_at: string;
  is_admin?: boolean;
  response?: NextResponse; // Pre-configured 429 response when allowed is false
  recordSuccess: (options?: { tokensUsed?: number }) => Promise<void>;
}

// In-memory fallback tracking for guest sessions, offline tests, or unmigrated DB
interface MemoryUsageEntry {
  evaluations: number;
  tokens: number;
  tier: UserTier;
  dayString: string;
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
 * Computes current UTC date string (YYYY-MM-DD) and next UTC midnight timestamp.
 */
export function getUtcDateBounds(): {
  todayString: string;
  nextResetUtc: string;
} {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const date = String(now.getUTCDate()).padStart(2, "0");

  const todayString = `${year}-${month}-${date}`;
  const nextReset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0));

  return {
    todayString,
    nextResetUtc: nextReset.toISOString(),
  };
}

/**
 * Checks whether an email is recognized as an administrator.
 */
export function isWhitelistedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return (
    normalized === "1siamak1@gmail.com" ||
    ADMIN_WHITELIST.some((adm) => adm.toLowerCase() === normalized) ||
    normalized.startsWith("admin@") ||
    normalized.includes("+admin@")
  );
}

/**
 * Checks whether user has admin privileges based on:
 * - user.email === '1siamak1@gmail.com'
 * - user.app_metadata?.role === 'admin'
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
  // 1. Direct Email Check
  if (options.email) {
    const norm = options.email.trim().toLowerCase();
    if (norm === "1siamak1@gmail.com" || isWhitelistedAdminEmail(norm)) {
      return true;
    }
  }

  // 2. App Metadata Role Check
  if (
    options.app_metadata?.role === "admin" ||
    options.app_metadata?.is_admin === true ||
    options.app_metadata?.claims_admin === true
  ) {
    return true;
  }

  // 3. User Metadata Check
  if (
    options.user_metadata?.role === "admin" ||
    options.user_metadata?.is_admin === true
  ) {
    return true;
  }

  // 4. Quota Record / Profile plan_tier Check
  if (
    options.plan_tier?.toLowerCase() === "admin" ||
    options.tier?.toLowerCase() === "admin"
  ) {
    return true;
  }

  // 5. Database Profile Role Check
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
 * Resolves user tier ('free' | 'pro' | 'admin').
 */
async function resolveUserTier(
  userId: string,
  userEmail: string | null,
  token: string | null,
  appMetadata?: Record<string, any> | null,
  userMetadata?: Record<string, any> | null
): Promise<UserTier> {
  // 1. Direct admin check (email whitelist, app_metadata, user_metadata)
  if (
    isUserAdmin({
      email: userEmail,
      app_metadata: appMetadata,
      user_metadata: userMetadata,
    })
  ) {
    return "admin";
  }

  // 2. Query user profile & quota record from database
  const supabase =
    getAdminSupabaseClient() ||
    (token ? getSupabaseServerClient(token) : null) ||
    getSupabaseClient();

  if (supabase && userId && !userId.startsWith("guest_") && userId !== "anonymous_guest") {
    try {
      // Check profiles table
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
        if (profile.tier === "pro" || (profile as any).is_pro === true) {
          return "pro";
        }
      }

      // Check user_usage_quotas table: quotaRecord?.plan_tier === 'admin'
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
        if (quotaRecord.tier === "pro" || (quotaRecord as any).plan_tier === "pro") {
          return "pro";
        }
      }
    } catch {
      // ignore DB read error
    }
  }

  return "free";
}

/**
 * Core Quota Guard:
 * Checks daily evaluations limit for the user in `user_usage_quotas` table.
 * - Free: max 5 evaluations / day
 * - Pro: max 30 evaluations / day
 * - Admin: unlimited (never returns 429)
 *
 * If exceeded, returns HTTP 429 response with exact JSON requirement:
 * `{ error: "QUOTA_EXCEEDED", message: "سهمیه ارزیابی هوش مصنوعی شما برای امروز به پایان رسیده است. فردا مجدداً تلاش کنید." }`
 */
export async function checkQuotaGuard(
  req: NextRequest,
  options?: {
    explicitUserId?: string | null;
    skill?: "writing" | "speaking";
  }
): Promise<QuotaGuardResult> {
  const { userId, userEmail, clientIp, token, appMetadata, userMetadata } = await resolveUserFromRequest(
    req,
    options?.explicitUserId
  );
  const { todayString, nextResetUtc } = getUtcDateBounds();
  const tier = await resolveUserTier(userId, userEmail, token, appMetadata, userMetadata);
  const limit = QUOTA_LIMITS[tier];

  // 1. Admin gets instant bypass: Never return 429, unlimited test attempts, speech recordings, and AI reviews
  if (
    tier === "admin" ||
    isUserAdmin({
      email: userEmail,
      app_metadata: appMetadata,
      user_metadata: userMetadata,
    })
  ) {
    return {
      allowed: true,
      userId,
      userEmail,
      tier: "admin",
      limit: 999999, // unlimited
      used: 0,
      remaining: 999999, // unlimited
      reset_at: nextResetUtc,
      is_admin: true,
      recordSuccess: async () => {},
    };
  }

  let usedEvaluations = 0;
  let tokensUsed = 0;
  let dbRecordFound = false;

  const supabase = getAdminSupabaseClient() || (token ? getSupabaseServerClient(token) : null) || getSupabaseClient();

  // 2. Query user_usage_quotas in Supabase for current_date
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("user_usage_quotas")
        .select("ai_evaluations_count, tokens_used, tier")
        .eq("user_id", userId)
        .eq("current_date", todayString)
        .maybeSingle();

      if (!error && data) {
        dbRecordFound = true;
        usedEvaluations = Number(data.ai_evaluations_count) || 0;
        tokensUsed = Number(data.tokens_used) || 0;
      }
    } catch (err) {
      console.warn("[quotaGuard] Database read warning:", err);
    }
  }

  // Fallback to in-memory store if DB record wasn't found
  if (!dbRecordFound) {
    const memKey = `${userId}_${todayString}`;
    const mem = memoryQuotaStore.get(memKey);
    if (mem && mem.dayString === todayString) {
      usedEvaluations = mem.evaluations;
      tokensUsed = mem.tokens;
    }
  }

  const remaining = Math.max(0, limit - usedEvaluations);
  const allowed = usedEvaluations < limit;

  // Callback to increment evaluations & tokens on successful LLM completion
  const recordSuccess = async (successOptions?: { tokensUsed?: number }) => {
    const addedTokens = successOptions?.tokensUsed || 650;
    const nextEvaluations = usedEvaluations + 1;
    const nextTokens = tokensUsed + addedTokens;

    // Update in-memory fallback
    const memKey = `${userId}_${todayString}`;
    memoryQuotaStore.set(memKey, {
      evaluations: nextEvaluations,
      tokens: nextTokens,
      tier,
      dayString: todayString,
    });

    // Upsert into Supabase user_usage_quotas
    if (supabase) {
      try {
        await supabase
          .from("user_usage_quotas")
          .upsert(
            {
              user_id: userId,
              current_date: todayString,
              tier,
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

  // If quota is exhausted, prepare standard HTTP 429 response
  if (!allowed) {
    const response = NextResponse.json(
      {
        error: "QUOTA_EXCEEDED",
        message:
          "سهمیه ارزیابی هوش مصنوعی شما برای امروز به پایان رسیده است. فردا مجدداً تلاش کنید.",
        limit,
        used: usedEvaluations,
        remaining: 0,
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
      limit,
      used: usedEvaluations,
      remaining: 0,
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
    limit,
    used: usedEvaluations,
    remaining,
    reset_at: nextResetUtc,
    recordSuccess,
  };
}
