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

  // Paginate ALL quarantined rows across all exams (no premature 500-row slice hiding PTE/TCF behind CELPIP)
  const quarantinedRows: any[] = [];
  for (let offset = 0; offset < 10000; offset += 1000) {
    let { data, error } = await sb
      .from("exam_questions")
      .select("*")
      .eq("status", "quarantined")
      .order("updated_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .range(offset, offset + 999);

    if (error) {
      const fb = await sb
        .from("exam_questions")
        .select("*")
        .eq("status", "quarantined")
        .order("created_at", { ascending: false })
        .range(offset, offset + 999);
      data = fb.data;
      error = fb.error;
    }
    if (error) {
      const bare = await sb
        .from("exam_questions")
        .select("*")
        .eq("status", "quarantined")
        .range(offset, offset + 999);
      data = bare.data;
    }
    const batch = Array.isArray(data) ? data : [];
    quarantinedRows.push(...batch);
    if (batch.length < 1000) break;
  }

  // Paginate published counts across active exams
  const publishedCounts: Record<string, number> = {};
  for (let offset = 0; offset < 10000; offset += 1000) {
    const { data: pubRows } = await sb
      .from("exam_questions")
      .select("exam_type, task_code")
      .in("exam_type", ["celpip", "pte", "tcf"])
      .or("status.is.null,status.eq.published")
      .range(offset, offset + 999);
    const batch = Array.isArray(pubRows) ? pubRows : [];
    for (const r of batch) {
      const tc = String((r as any).task_code || "").toLowerCase();
      if (tc) publishedCounts[tc] = (publishedCounts[tc] || 0) + 1;
    }
    if (batch.length < 1000) break;
  }

  return NextResponse.json({ rows: quarantinedRows, publishedCounts });
}
