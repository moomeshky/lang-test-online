import { NextRequest, NextResponse } from "next/server";
import { checkQuotaGuard } from "@/lib/quotaGuard";

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const explicitUserId = url.searchParams.get("userId") || undefined;

    const guard = await checkQuotaGuard(req, { explicitUserId });
    const isAdmin = guard.tier === "admin" || guard.is_admin === true;

    return NextResponse.json({
      allowed: true,
      limit: isAdmin ? 999999 : guard.limit,
      used: isAdmin ? 0 : guard.used,
      remaining: isAdmin ? 999999 : guard.remaining,
      tier: guard.tier,
      reset_at: guard.reset_at,
      is_admin: isAdmin,
      message: isAdmin
        ? "دسترسی مدیریت (نامحدود)"
        : guard.allowed
        ? undefined
        : "سهمیه ارزیابی هوش مصنوعی شما برای امروز به پایان رسیده است. فردا مجدداً تلاش کنید.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error querying quota";
    return NextResponse.json(
      { error: "failed_quota_check", message },
      { status: 500 }
    );
  }
}
