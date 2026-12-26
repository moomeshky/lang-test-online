import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { validateCelpipRowForPublish } from "@/lib/celpipPublishGate";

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
      .select("id, exam_type, task_code, title, content")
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
    const { error } = await auth.sb
      .from("exam_questions")
      .update({ status: "published", curation_tier: "Standard" })
      .eq("id", id);
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, id, status: "published" });
  }

  if (action === "unpublish" || action === "quarantine") {
    const { error } = await auth.sb
      .from("exam_questions")
      .update({ status: "quarantined" })
      .eq("id", id);
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, id, status: "quarantined" });
  }

  if (action === "update") {
    const patch: Record<string, any> = {};
    if (typeof body.title === "string" && body.title.trim()) {
      patch.title = body.title.trim();
    }
    if (body.content && typeof body.content === "object") {
      patch.content = body.content;
    }
    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ success: false, error: "Nothing to update" }, { status: 400 });
    }
    const { data: updated, error } = await auth.sb
      .from("exam_questions")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, row: updated });
  }

  if (action === "delete") {
    const { error } = await auth.sb.from("exam_questions").delete().eq("id", id);
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, id, deleted: true });
  }

  return NextResponse.json({ success: false, error: "Invalid action" }, { status: 400 });
}
