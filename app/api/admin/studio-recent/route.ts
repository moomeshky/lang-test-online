import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function GET(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ rows: [] }, { status: 500 });
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return NextResponse.json({ rows: [] }, { status: 401 });
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data: userData } = await sb.auth.getUser(token);
  if (userData?.user?.app_metadata?.role !== "admin") return NextResponse.json({ rows: [] }, { status: 403 });

  const [{ data, error }, { data: pubRows }] = await Promise.all([
    sb
      .from("exam_questions")
      .select("*")
      .eq("status", "quarantined")
      .order("updated_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(500),
    sb
      .from("exam_questions")
      .select("task_code")
      .eq("exam_type", "celpip")
      .or("status.is.null,status.eq.published")
      .limit(2000),
  ]);

  const publishedCounts: Record<string, number> = {};
  for (const r of pubRows || []) {
    const tc = String((r as any).task_code || "").toLowerCase();
    if (tc) publishedCounts[tc] = (publishedCounts[tc] || 0) + 1;
  }

  if (error) {
    const fallback = await sb
      .from("exam_questions")
      .select("*")
      .eq("status", "quarantined")
      .order("created_at", { ascending: false })
      .limit(500);
    if (!fallback.error) {
      return NextResponse.json({ rows: fallback.data || [], publishedCounts });
    }
    const bareFallback = await sb.from("exam_questions").select("*").eq("status", "quarantined").limit(500);
    return NextResponse.json({ rows: bareFallback.data || [], publishedCounts });
  }
  return NextResponse.json({ rows: data || [], publishedCounts });
}
