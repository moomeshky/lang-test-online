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

  const { data, error } = await sb
    .from("exam_questions")
    .select("*")
    .or("id.like.orig_%,status.eq.quarantined")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    const fallback = await sb.from("exam_questions").select("*").like("id", "orig_%").limit(50);
    return NextResponse.json({ rows: fallback.data || [] });
  }
  return NextResponse.json({ rows: data || [] });
}
