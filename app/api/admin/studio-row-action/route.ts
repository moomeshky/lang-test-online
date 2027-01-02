import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { validateCelpipRowForPublish } from "@/lib/celpipPublishGate";
import {
  getNextQuestionNumber,
  isOfficialRow,
  parseNumericQuestionNumber,
  shiftAndSetQuestionNumber,
  syncCelpipS3ToS4,
} from "@/lib/celpipQuestionOrdering";
import { getAdminTaskCapability } from "@/lib/adminExamRegistry";

async function requireAdmin(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { ok: false as const, status: 500, error: "Supabase env missing" };
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return { ok: false as const, status: 401, error: "Unauthorized" };
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data?.user) return { ok: false as const, status: 401, error: "Invalid token" };
  if (data.user.app_metadata?.role !== "admin") return { ok: false as const, status: 403, error: "Forbidden" };
  return { ok: true as const, sb };
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });

  const body = await req.json();
  const id = String(body.id || "").trim();
  const action = String(body.action || "").trim();
  if (!id) return NextResponse.json({ success: false, error: "Missing id" }, { status: 400 });

  if (action === "publish") {
    const { data: existingRow, error: fetchErr } = await auth.sb
      .from("exam_questions")
      .select("id, exam_type, task_code, title, question_number, content")
      .eq("id", id)
      .single();
    if (fetchErr || !existingRow) {
      return NextResponse.json({ success: false, error: fetchErr?.message || "Row not found" }, { status: 404 });
    }
    const qa = validateCelpipRowForPublish(existingRow);
    if (!qa.ok) {
      return NextResponse.json(
        {
          success: false,
          error: `انتشار مسدود شد (${qa.errors.length} خطای QA): ${qa.errors[0]}`,
          qaErrors: qa.errors,
        },
        { status: 422 }
      );
    }

    const updatePatch: Record<string, any> = {
      status: "published",
      curation_tier: "Standard",
    };

    // Auto-append question_number = max + 1 for non-official rows without a numeric question_number
    if (
      !isOfficialRow(existingRow) &&
      parseNumericQuestionNumber(existingRow.question_number) === null &&
      existingRow.task_code
    ) {
      const nextNum = await getNextQuestionNumber(auth.sb, String(existingRow.task_code));
      updatePatch.question_number = String(nextNum);
    }

    const { error } = await auth.sb
      .from("exam_questions")
      .update(updatePatch)
      .eq("id", id);
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });

    let s4Sync = null;
    if (String(existingRow.task_code || "").toLowerCase() === "celpip_s3" && !isOfficialRow(existingRow)) {
      s4Sync = await syncCelpipS3ToS4(auth.sb, id);
    }
    try { revalidatePath("/practice", "layout"); } catch {}

    return NextResponse.json({
      success: true,
      id,
      status: "published",
      question_number: updatePatch.question_number ?? existingRow.question_number,
      s4Sync,
    });
  }

  if (action === "unpublish" || action === "quarantine") {
    const { error } = await auth.sb
      .from("exam_questions")
      .update({ status: "quarantined" })
      .eq("id", id);
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    try { revalidatePath("/practice", "layout"); } catch {}
    return NextResponse.json({ success: true, id, status: "quarantined" });
  }

  if (action === "update") {
    const { data: existingRow } = await auth.sb
      .from("exam_questions")
      .select("id, exam_type, task_code, question_number, content")
      .eq("id", id)
      .single();

    const patch: Record<string, any> = {};
    if (typeof body.title === "string" && body.title.trim()) {
      patch.title = body.title.trim();
    }
    if (typeof body.is_prediction === "boolean") {
      patch.is_prediction = body.is_prediction;
    }

    const nextTaskCode =
      typeof body.task_code === "string" && body.task_code.trim()
        ? body.task_code.trim().toLowerCase()
        : "";
    if (nextTaskCode) {
      patch.task_code = nextTaskCode;
      const cap = getAdminTaskCapability(existingRow?.exam_type || "", nextTaskCode);
      if (cap) {
        patch.skill = cap.skill;
        patch.task_title = cap.label;
      }
    }

    if (body.content && typeof body.content === "object") {
      const existingContent =
        existingRow?.content && typeof existingRow.content === "object"
          ? existingRow.content
          : {};
      const mergedContent: Record<string, any> = {
        ...existingContent,
        ...body.content,
      };
      // Preserve existing media/source_type if client payload omitted or sent undefined
      for (const keepKey of ["image_url", "audio_url", "video_url", "source_type"]) {
        if (mergedContent[keepKey] === undefined && existingContent[keepKey] !== undefined) {
          mergedContent[keepKey] = existingContent[keepKey];
        }
      }
      if (nextTaskCode) mergedContent.task_type = nextTaskCode;
      patch.content = mergedContent;
    } else if (nextTaskCode) {
      patch.content = {
        ...(existingRow?.content && typeof existingRow.content === "object" ? existingRow.content : {}),
        task_type: nextTaskCode,
      };
    }

    const requestedNum =
      body.question_number !== undefined && String(body.question_number).trim() !== ""
        ? parseNumericQuestionNumber(body.question_number)
        : null;

    if (body.question_number !== undefined && String(body.question_number).trim() !== "" && requestedNum === null) {
      return NextResponse.json({ success: false, error: "question_number must be a positive integer." }, { status: 400 });
    }

    if (Object.keys(patch).length === 0 && requestedNum === null) {
      return NextResponse.json({ success: false, error: "Nothing to update" }, { status: 400 });
    }

    if (requestedNum !== null && existingRow?.task_code) {
      const currentNum = parseNumericQuestionNumber(existingRow.question_number);
      if (currentNum !== requestedNum) {
        const shiftRes = await shiftAndSetQuestionNumber(auth.sb, {
          id,
          taskCode: String(existingRow.task_code),
          targetNum: requestedNum,
          syncPair: true,
        });
        if (!shiftRes.ok) {
          return NextResponse.json({ success: false, error: shiftRes.error || "Renumbering failed" }, { status: 400 });
        }
      }
    }

    let updated = existingRow;
    if (Object.keys(patch).length > 0) {
      const { data: uRow, error } = await auth.sb
        .from("exam_questions")
        .update(patch)
        .eq("id", id)
        .select("*")
        .single();
      if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
      updated = uRow;
    } else {
      const { data: freshRow } = await auth.sb.from("exam_questions").select("*").eq("id", id).single();
      updated = freshRow || updated;
    }

    let s4Sync = null;
    if (String(updated?.task_code || "").toLowerCase() === "celpip_s3" && !isOfficialRow(updated || { id })) {
      s4Sync = await syncCelpipS3ToS4(auth.sb, id);
    }
    try { revalidatePath("/practice", "layout"); } catch {}

    return NextResponse.json({ success: true, row: updated, s4Sync });
  }

  if (action === "delete") {
    const { error } = await auth.sb.from("exam_questions").delete().eq("id", id);
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, id, deleted: true });
  }

  return NextResponse.json({ success: false, error: "Invalid action" }, { status: 400 });
}
