import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { verifyCelpipImageWithVision } from "@/lib/celpipVisionCheck";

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
  const id = String(body?.id || "").trim();
  let taskCode = String(body?.taskCode || "").trim();
  let title = String(body?.title || "").trim();
  let content = body?.content;

  if (id) {
    const { data: row, error } = await auth.sb
      .from("exam_questions")
      .select("id, task_code, title, content")
      .eq("id", id)
      .single();
    if (error || !row) {
      return NextResponse.json({ success: false, error: error?.message || "Row not found" }, { status: 404 });
    }
    taskCode = row.task_code;
    title = row.title;
    content = row.content;
  }

  if (!taskCode) {
    return NextResponse.json({ success: false, error: "Missing id or taskCode" }, { status: 400 });
  }

  const vision = await verifyCelpipImageWithVision({ taskCode, title, content });
  return NextResponse.json({ success: true, vision });
}
