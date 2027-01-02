import { NextRequest, NextResponse } from "next/server";
import { resolveRequestAccessTier, resolveUserFromRequest } from "@/lib/quotaGuard";
import { isFullAccessTier } from "@/lib/accessPolicy";
import { MOCK_BLUEPRINTS_BY_EXAM, type MockExamKey } from "@/lib/mockEngine";
import { getServiceSupabase, loadPublishedMocksForExam } from "@/lib/mockServerStore";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawExam = (searchParams.get("exam") || "pte").toLowerCase();
  const examType: MockExamKey =
    rawExam.includes("celpip") ? "celpip" : rawExam.includes("tcf") ? "tcf" : "pte";

  const sb = getServiceSupabase();
  if (!sb) {
    return NextResponse.json(
      { ok: false, error: "Supabase service client unavailable", mocks: [] },
      { status: 500 }
    );
  }

  const resolvedUser = await resolveUserFromRequest(req);
  const effectiveTier = await resolveRequestAccessTier(req, resolvedUser.userId, examType);
  const hasFullAccess = isFullAccessTier(effectiveTier);
  const isSignedIn =
    Boolean(resolvedUser.userId) &&
    !resolvedUser.userId.startsWith("guest_") &&
    resolvedUser.userId !== "anonymous_guest";

  const manifests = await loadPublishedMocksForExam(sb, examType);
  const blueprint = MOCK_BLUEPRINTS_BY_EXAM[examType];

  // Fetch user's latest attempts per mock_id if signed in & table exists
  const attemptByMock = new Map<
    string,
    {
      id: string;
      status: string;
      current_slot_index: number;
      overall90?: number;
      overallClb?: string;
      updated_at?: string;
    }
  >();

  if (isSignedIn) {
    try {
      const { data: attempts } = await sb
        .from("mock_attempts")
        .select("id, mock_id, status, current_slot_index, scores, updated_at")
        .eq("user_id", resolvedUser.userId)
        .eq("exam_type", examType)
        .order("updated_at", { ascending: false })
        .limit(50);

      if (Array.isArray(attempts)) {
        for (const a of attempts as any[]) {
          if (!attemptByMock.has(a.mock_id)) {
            attemptByMock.set(a.mock_id, {
              id: a.id,
              status: a.status,
              current_slot_index: Number(a.current_slot_index || 0),
              overall90: a.scores?.overall90,
              overallClb: a.scores?.overallClb,
              updated_at: a.updated_at,
            });
          }
        }
      }
    } catch {
      // mock_attempts table may not exist yet
    }
  }

  const mocks = manifests.map((m) => {
    const isFree = m.mock_index === 1 || m.is_free;
    const isLocked = !isFree && !hasFullAccess;
    const attempt = attemptByMock.get(m.id) || null;
    return {
      id: m.id,
      exam_type: m.exam_type,
      mock_index: m.mock_index,
      title: m.title,
      difficulty: m.difficulty,
      is_free: isFree,
      is_locked: isLocked,
      duration_minutes: m.duration_minutes,
      duration_label: blueprint.durationLabel,
      total_items: m.total_items,
      skill_chips: blueprint.skillChips,
      attempt,
    };
  });

  return NextResponse.json(
    {
      ok: true,
      exam: examType,
      effectiveTier,
      isSignedIn,
      hasFullAccess,
      mocks,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
