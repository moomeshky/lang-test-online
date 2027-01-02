import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  assembleMockFromPool,
  MOCK_BLUEPRINTS_BY_EXAM,
  type AssembledMockSlot,
  type MockDifficulty,
  type MockExamKey,
} from "@/lib/mockEngine";
import { fetchPublishedExamPool } from "@/lib/mockServerStore";


async function requireAdmin(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { ok: false as const, status: 500, error: "Supabase env missing" };
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return { ok: false as const, status: 401, error: "Unauthorized" };
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data?.user) return { ok: false as const, status: 401, error: "Invalid token" };
  if (data.user.app_metadata?.role !== "admin") {
    return { ok: false as const, status: 403, error: "Forbidden" };
  }
  return { ok: true as const, sb };
}

function normalizeExam(raw?: string | null): MockExamKey {
  const s = String(raw || "pte").toLowerCase();
  if (s.includes("celpip")) return "celpip";
  if (s.includes("tcf")) return "tcf";
  return "pte";
}

function isMissingMockTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const code = String(error.code || "").toUpperCase();
  const msg = String(error.message || "").toLowerCase();
  if (code === "42P01" || code === "PGRST205") return true;
  return (
    msg.includes("mock_tests") &&
    (msg.includes("does not exist") || msg.includes("could not find the table"))
  );
}

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const examType = normalizeExam(searchParams.get("exam"));
  const blueprint = MOCK_BLUEPRINTS_BY_EXAM[examType];

  let mocks: any[] = [];
  let tableReady = true;
  let tableError: { code?: string; message: string; hint?: string } | null = null;
  try {
    const { data, error } = await auth.sb
      .from("mock_tests")
      .select("*")
      .eq("exam_type", examType)
      .order("mock_index", { ascending: true });

    if (error) {
      if (isMissingMockTableError(error)) {
        tableReady = false;
      } else {
        tableError = {
          code: error.code,
          message: error.message,
          hint:
            error.code === "42501"
              ? "GRANT ALL ON TABLE public.mock_tests, public.mock_attempts TO service_role; GRANT SELECT ON TABLE public.mock_tests TO anon, authenticated; GRANT ALL ON TABLE public.mock_attempts TO authenticated;"
              : error.hint || undefined,
        };
      }
    } else if (Array.isArray(data)) {
      mocks = data;
    }
  } catch (err: any) {
    tableError = {
      message: err?.message || "Failed to query public.mock_tests",
    };
  }

  return NextResponse.json(
    {
      ok: true,
      examType,
      blueprint: {
        examLabel: blueprint.examLabel,
        durationMinutes: blueprint.durationMinutes,
        totalItems: blueprint.totalItems,
        slots: blueprint.slots,
      },
      tableReady,
      tableError,
      mocks,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "").trim();
  const examType = normalizeExam(body.examType);
  const blueprint = MOCK_BLUEPRINTS_BY_EXAM[examType];

  // 1. PREVIEW: deterministically assemble slots & flag shortages/missing media
  if (action === "preview") {
    const prioritizeCoreP = body.prioritizeCoreP !== false;
    const excludeExistingMocks = body.excludeExistingMocks !== false;

    const excludeIds = new Set<string>();
    let nextIndex = 1;
    try {
      const { data: existingMocks } = await auth.sb
        .from("mock_tests")
        .select("mock_index, items")
        .eq("exam_type", examType);

      if (Array.isArray(existingMocks)) {
        for (const m of existingMocks as any[]) {
          nextIndex = Math.max(nextIndex, Number(m.mock_index || 0) + 1);
          if (excludeExistingMocks && Array.isArray(m.items)) {
            for (const slot of m.items) {
              if (slot?.questionId) excludeIds.add(String(slot.questionId));
            }
          }
        }
      }
    } catch {
      // ignore if table not migrated yet
    }

    const pool = await fetchPublishedExamPool(auth.sb, examType);
    const assembled = assembleMockFromPool({
      examType,
      pool,
      excludeIds,
      prioritizeCoreP,
      seedOffset: nextIndex - 1,
    });

    return NextResponse.json({
      ok: true,
      nextIndex,
      suggestedId: `${examType}_mock_${nextIndex}`,
      suggestedTitle: `${blueprint.examLabel} Full Mock Test ${nextIndex}`,
      durationMinutes: blueprint.durationMinutes,
      totalItems: assembled.items.length,
      expectedItems: blueprint.totalItems,
      items: assembled.items,
      warnings: assembled.warnings,
      slotSummary: assembled.slotSummary,
    });
  }

  // 2. CANDIDATES FOR SWAPPING AN INDIVIDUAL SLOT
  if (action === "slot_candidates") {
    const taskCode = String(body.taskCode || "").trim().toLowerCase();
    const excludeIds = new Set<string>(Array.isArray(body.excludeIds) ? body.excludeIds : []);
    const { data, error } = await auth.sb
      .from("exam_questions")
      .select("id, title, task_code, is_prediction, content")
      .eq("exam_type", examType)
      .eq("task_code", taskCode)
      .or("status.is.null,status.eq.published")
      .order("id", { ascending: true })
      .limit(80);

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    const candidates = (data || [])
      .filter((r: any) => !excludeIds.has(String(r.id)))
      .map((r: any) => ({
        id: String(r.id),
        title: String(r.title || r.id),
        isPrediction: Boolean(r.is_prediction),
        hasAudio: Boolean(String(r.content?.audio_url || "").startsWith("http")),
        hasImage: Boolean(String(r.content?.image_url || "").startsWith("http")),
      }));

    return NextResponse.json({ ok: true, candidates });
  }

  // 3. SAVE MOCK (draft or published)
  if (action === "save") {
    const title = String(body.title || "").trim();
    const difficulty: MockDifficulty =
      body.difficulty === "easy" || body.difficulty === "hard" || body.difficulty === "standard"
        ? body.difficulty
        : "medium";
    const isFree = Boolean(body.isFree);
    const status = body.status === "published" ? "published" : "draft";
    const items: AssembledMockSlot[] = Array.isArray(body.items) ? body.items : [];
    const mockIndex = Math.max(1, Number(body.mockIndex || 1));
    const id = String(body.id || `${examType}_mock_${mockIndex}_${Date.now().toString(36)}`).trim();

    if (!title || items.length === 0) {
      return NextResponse.json(
        { ok: false, error: "عنوان و لیست سوالات ماک الزامی است." },
        { status: 400 }
      );
    }

    const row = {
      id,
      exam_type: examType,
      mock_index: mockIndex,
      title,
      difficulty,
      is_free: isFree,
      status,
      duration_minutes: blueprint.durationMinutes,
      total_items: items.length,
      items,
      metadata: {
        prioritize_core_p: Boolean(body.prioritizeCoreP),
        warnings: Array.isArray(body.warnings) ? body.warnings : [],
      },
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await auth.sb
      .from("mock_tests")
      .upsert(row, { onConflict: "id" })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json(
        {
          ok: false,
          error: isMissingMockTableError(error)
            ? "جدول mock_tests در Supabase ایجاد نشده است. لطفاً فایل migration را در SQL Editor اجرا کنید."
            : error.code === "42501"
            ? `خطای دسترسی (42501): ${error.message} — در SQL Editor اجرا کنید: GRANT ALL ON TABLE public.mock_tests, public.mock_attempts TO service_role;`
            : error.message,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, mock: data });
  }

  // 4. UPDATE STATUS (draft <-> published) or SWAP SLOT on saved mock
  if (action === "update_status") {
    const id = String(body.id || "").trim();
    const status = body.status === "published" ? "published" : "draft";
    if (!id) return NextResponse.json({ ok: false, error: "Missing id" }, { status: 400 });

    const { data, error } = await auth.sb
      .from("mock_tests")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select("*")
      .single();

    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, mock: data });
  }

  // 5. DELETE DRAFT MOCK
  if (action === "delete") {
    const id = String(body.id || "").trim();
    if (!id) return NextResponse.json({ ok: false, error: "Missing id" }, { status: 400 });

    const { data: existing } = await auth.sb
      .from("mock_tests")
      .select("status")
      .eq("id", id)
      .maybeSingle();

    if (existing?.status === "published") {
      return NextResponse.json(
        { ok: false, error: "برای حذف ماک منتشرشده، ابتدا وضعیت آن را به پیش‌نویس (Draft) تغییر دهید." },
        { status: 400 }
      );
    }

    const { error } = await auth.sb.from("mock_tests").delete().eq("id", id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, deleted: true, id });
  }

  return NextResponse.json({ ok: false, error: "Invalid action" }, { status: 400 });
}
