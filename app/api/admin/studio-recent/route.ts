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

  const { searchParams } = new URL(req.url);
  const mode = (searchParams.get("mode") || "").trim().toLowerCase();

  // Mode: fetch a single question by id (for /admin/studio?edit=<id>)
  if (mode === "single") {
    const id = (searchParams.get("id") || "").trim();
    if (!id) return NextResponse.json({ row: null }, { status: 400 });
    const { data, error } = await sb
      .from("exam_questions")
      .select("*")
      .eq("id", id)
      .single();
    if (error || !data) {
      return NextResponse.json({ row: null }, { status: 404 });
    }
    return NextResponse.json({ row: data });
  }

  // Mode: server-side paginated & searchable question bank for "بانک سوالات موجود در این تسک"
  if (mode === "bank") {
    const rawExam = (searchParams.get("exam") || "celpip").trim().toLowerCase();
    const examType =
      rawExam === "pte-core" || rawExam === "pte_core"
        ? "pte"
        : rawExam === "tcf-canada" || rawExam === "tcf_canada"
        ? "tcf"
        : rawExam;
    const taskCode = (searchParams.get("task") || "").trim().toLowerCase();
    const rawQ = (searchParams.get("q") || "").trim();
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const pageSize = Math.max(5, Math.min(50, Number(searchParams.get("pageSize")) || 20));
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = sb
      .from("exam_questions")
      .select("id, exam_type, skill, task_code, title, status, is_prediction, question_number, content, created_at", {
        count: "exact",
      })
      .eq("exam_type", examType);

    if (taskCode && taskCode !== "all" && taskCode !== "auto") {
      query = query.eq("task_code", taskCode);
    }

    if (rawQ) {
      // Escape PostgREST filter delimiters so user input cannot break `.or(...)`
      const safeQ = rawQ.replace(/[,()*%]/g, " ").replace(/\s+/g, " ").trim();
      if (safeQ) {
        const pattern = `%${safeQ}%`;
        query = query.or(
          [
            `title.ilike.${pattern}`,
            `id.ilike.${pattern}`,
            `task_code.ilike.${pattern}`,
            `question_number.ilike.${pattern}`,
            `content->>prompt_text.ilike.${pattern}`,
            `content->>passage_text.ilike.${pattern}`,
            `content->>audio_script.ilike.${pattern}`,
          ].join(",")
        );
      }
    }

    let { data, count, error } = await query
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) {
      // Fallback if ordering column differs
      let fbQuery = sb
        .from("exam_questions")
        .select("id, exam_type, skill, task_code, title, status, is_prediction, question_number, content", {
          count: "exact",
        })
        .eq("exam_type", examType);
      if (taskCode && taskCode !== "all" && taskCode !== "auto") {
        fbQuery = fbQuery.eq("task_code", taskCode);
      }
      if (rawQ) {
        const safeQ = rawQ.replace(/[,()*%]/g, " ").replace(/\s+/g, " ").trim();
        if (safeQ) {
          const pattern = `%${safeQ}%`;
          fbQuery = fbQuery.or(`title.ilike.${pattern},id.ilike.${pattern},task_code.ilike.${pattern}`);
        }
      }
      const fb = await fbQuery.range(from, to);
      data = fb.data as any;
      count = fb.count;
    }

    const total = Number(count || 0);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    return NextResponse.json({
      rows: Array.isArray(data) ? data : [],
      total,
      page: Math.min(page, totalPages),
      pageSize,
      totalPages,
    });
  }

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
