import { NextRequest, NextResponse } from "next/server";
import { resolveRequestAccessTier, resolveUserFromRequest } from "@/lib/quotaGuard";
import { isFullAccessTier } from "@/lib/accessPolicy";
import type { MockExamKey } from "@/lib/mockEngine";
import {
  getServiceSupabase,
  hydrateQuestionsByIds,
  loadMockManifestById,
} from "@/lib/mockServerStore";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ mockId: string }> }
) {
  const { mockId } = await context.params;
  const { searchParams } = new URL(req.url);
  const rawExam = (searchParams.get("exam") || "pte").toLowerCase();
  const examType: MockExamKey =
    rawExam.includes("celpip") ? "celpip" : rawExam.includes("tcf") ? "tcf" : "pte";

  const sb = getServiceSupabase();
  if (!sb) {
    return NextResponse.json(
      { ok: false, error: "Supabase service client unavailable" },
      { status: 500 }
    );
  }

  const manifest = await loadMockManifestById(sb, examType, mockId);
  if (!manifest) {
    return NextResponse.json(
      { ok: false, error: "آزمون ماک مورد نظر یافت نشد." },
      { status: 404 }
    );
  }

  const resolvedUser = await resolveUserFromRequest(req);
  const effectiveTier = await resolveRequestAccessTier(
    req,
    resolvedUser.userId,
    manifest.exam_type
  );
  const isFree = manifest.mock_index === 1 || manifest.is_free;
  const hasFullAccess = isFullAccessTier(effectiveTier);

  if (manifest.status === "draft" && effectiveTier !== "admin") {
    return NextResponse.json(
      { ok: false, error: "این آزمون ماک هنوز منتشر نشده است." },
      { status: 403 }
    );
  }

  if (!isFree && !hasFullAccess) {
    return NextResponse.json(
      {
        ok: false,
        locked: true,
        error: "این آزمون ماک ویژه اشتراک حرفه‌ای است. آزمون اول برای همه کاربران رایگان است.",
      },
      { status: 403 }
    );
  }

  const qMap = await hydrateQuestionsByIds(
    sb,
    manifest.items.map((it) => it.questionId)
  );

  // Load saved attempt for current user if signed in
  let attempt: any = null;
  const isSignedIn =
    Boolean(resolvedUser.userId) &&
    !resolvedUser.userId.startsWith("guest_") &&
    resolvedUser.userId !== "anonymous_guest";

  if (isSignedIn) {
    try {
      const { data } = await sb
        .from("mock_attempts")
        .select("*")
        .eq("user_id", resolvedUser.userId)
        .eq("mock_id", manifest.id)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (data) attempt = data;
    } catch {
      // mock_attempts table may not exist yet
    }
  }

  return NextResponse.json(
    {
      ok: true,
      manifest,
      questionsById: qMap,
      attempt,
      isSignedIn,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
