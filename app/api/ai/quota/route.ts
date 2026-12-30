import { NextRequest, NextResponse } from "next/server";
import { checkQuotaGuard } from "@/lib/quotaGuard";

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const explicitUserId = url.searchParams.get("userId") || undefined;
    const exam = url.searchParams.get("exam") || undefined;

    const guard = await checkQuotaGuard(req, { explicitUserId, exam });
    const isAdmin = guard.tier === "admin" || guard.is_admin === true;

    return NextResponse.json({
      allowed: isAdmin ? true : guard.allowed,
      limit: isAdmin ? 999999 : guard.limit,
      used: isAdmin ? 0 : guard.used,
      remaining: isAdmin ? 999999 : guard.remaining,
      monthly_limit: isAdmin ? 999999 : guard.monthlyLimit,
      monthly_used: isAdmin ? 0 : guard.monthlyUsed,
      monthly_remaining: isAdmin ? 999999 : guard.monthlyRemaining,
      tier: guard.tier,
      allowed_exams: isAdmin ? [] : guard.allowedExams,
      effective_exam_tier: isAdmin ? "admin" : guard.effectiveExamTier,
      reset_at: guard.reset_at,
      is_admin: isAdmin,
      message: isAdmin
        ? "دسترسی مدیریت (نامحدود)"
        : guard.allowed
        ? undefined
        : "سهمیه استفاده منصفانه شما برای این بازه تکمیل شده است.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error querying quota";
    return NextResponse.json(
      { error: "failed_quota_check", message },
      { status: 500 }
    );
  }
}
