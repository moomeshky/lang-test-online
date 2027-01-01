import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase";
import { resolveRequestAccessTier } from "@/lib/quotaGuard";
import {
  getUnlockedQuestionIdsForTask,
  isFullAccessTier,
  stripLockedQuestionPayload,
} from "@/lib/accessPolicy";


export const CATALOG_COLS =
  "id, exam_type, skill, task_code, task_title, question_number, title, difficulty, is_prediction, status, curation_tier, quality_score, prep_seconds, duration_seconds, min_words, max_words, content, created_at";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const exam = searchParams.get("exam");
  const skill = searchParams.get("skill");
  const task = searchParams.get("task");
  const id = searchParams.get("id");
  const view = searchParams.get("view");
  const columnsParam = searchParams.get("columns");
  const includeAll = searchParams.get("includeAll") === "true";
  const limit = Math.min(Math.max(parseInt(searchParams.get("limit") || "1000", 10), 1), 5000);
  const offset = Math.max(parseInt(searchParams.get("offset") || "0", 10), 0);

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      {
        success: false,
        count: 0,
        questions: [],
        error: {
          code: "NO_SUPABASE_CONFIG",
          message: "Supabase URL or Key is not configured in environment.",
        },
      },
      { status: 200 }
    );
  }

  try {
    // 1. Single Question lookup by ID: Always return full details
    if (id) {
      const { data: single, error: singleErr } = await supabase
        .from("exam_questions")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (!singleErr && single) {
        return NextResponse.json({
          success: true,
          count: 1,
          question: single,
          questions: [single],
          error: null,
        });
      }

      // Fallback check on 'questions' table
      const { data: singleFlat } = await supabase
        .from("questions")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (singleFlat) {
        return NextResponse.json({
          success: true,
          count: 1,
          question: singleFlat,
          questions: [singleFlat],
          error: null,
        });
      }

      return NextResponse.json({
        success: false,
        count: 0,
        question: null,
        questions: [],
        error: { code: "NOT_FOUND", message: "Question not found" },
      });
    }

    // 1b. Fast aggregated task counts (paginates in 1000-row chunks past PostgREST cap)
    if (searchParams.get("countsOnly") === "true") {
      const counts: Record<string, number> = {};
      let total = 0;
      for (let chunkOffset = 0; chunkOffset < 10000; chunkOffset += 1000) {
        let cQuery = supabase.from("exam_questions").select("task_code");
        if (!includeAll) {
          cQuery = cQuery.or("status.is.null,status.eq.published");
        }
        if (exam) {
          cQuery = cQuery.eq("exam_type", exam.toLowerCase());
        }
        if (skill) {
          cQuery = cQuery.eq("skill", skill.toLowerCase());
        }
        const { data: rows, error: cErr } = await cQuery
          .order("id", { ascending: true })
          .range(chunkOffset, chunkOffset + 999);
        if (cErr) {
          return NextResponse.json(
            {
              success: false,
              counts: {},
              total: 0,
              error: {
                code: cErr.code,
                message: cErr.message,
                hint:
                  cErr.hint ||
                  (cErr.code === "42501"
                    ? "Run GRANT ALL ON TABLE public.exam_questions TO anon, authenticated; in Supabase SQL Editor"
                    : undefined),
              },
            },
            { status: 200, headers: { "Cache-Control": "no-store" } }
          );
        }
        const batch = (rows as Array<{ task_code?: string | null }>) || [];
        for (const row of batch) {
          const tc = (row.task_code || "").trim().toLowerCase().replace(/-/g, "_");
          if (!tc) continue;
          counts[tc] = (counts[tc] || 0) + 1;
          total++;
        }
        if (batch.length < 1000) break;
      }
      return NextResponse.json(
        {
          success: true,
          counts,
          total,
          error: null,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // 2. Projection: List/Catalog queries select lightweight columns
    // Avoids fetching heavy 'passage' or full test content until the candidate enters a question.
    let selectFields = "*";
    if (view === "catalog" || columnsParam === "catalog") {
      selectFields = CATALOG_COLS;
    } else if (columnsParam && columnsParam !== "full") {
      selectFields = columnsParam;
    }

    let query = supabase.from("exam_questions").select(selectFields, { count: "exact" });

    if (!includeAll) {
      query = query.or("status.is.null,status.eq.published");
    }

    if (exam) {
      query = query.eq("exam_type", exam.toLowerCase());
    }

    if (skill) {
      query = query.eq("skill", skill.toLowerCase());
    }

    if (task) {
      const alt = task.includes("_") ? task.replace(/_/g, "-") : task.replace(/-/g, "_");
      query = query.in("task_code", [task, alt, task.toLowerCase()]);
    }

    query = query.order("id", { ascending: true }).range(offset, offset + limit - 1);

    const { data, error, count } = await query;

    if (error) {
      return NextResponse.json(
        {
          success: false,
          count: 0,
          total: 0,
          questions: [],
          error: {
            code: error.code,
            message: error.message,
            hint:
              error.hint ||
              (error.code === "42501"
                ? "Run GRANT ALL ON TABLE public.exam_questions TO anon, authenticated; in Supabase SQL Editor"
                : undefined),
          },
        },
        { status: 200 }
      );
    }

    const parseNum = (v: unknown): number => {
      const s = String(v ?? "").replace(/^#+/, "").trim();
      if (!/^\d{1,6}$/.test(s)) return 999999;
      const n = Number(s);
      return Number.isFinite(n) && n > 0 ? n : 999999;
    };
    const sortedQuestions = [...(data || [])].sort((a: any, b: any) => {
      const an = parseNum(a?.question_number);
      const bn = parseNum(b?.question_number);
      if (an !== bn) return an - bn;
      return String(a?.id || "").localeCompare(String(b?.id || ""));
    });

    // Enforce server-side paywall gating on task-level fetches (strip locked payloads for guest/free)
    let outputQuestions = sortedQuestions;
    if (task && !includeAll) {
      const targetExam =
        exam ||
        (sortedQuestions[0] && typeof (sortedQuestions[0] as any).exam_type === "string"
          ? String((sortedQuestions[0] as any).exam_type)
          : null);
      const tier = await resolveRequestAccessTier(req, undefined, targetExam);
      if (!isFullAccessTier(tier)) {
        const unlockedIds = getUnlockedQuestionIdsForTask(sortedQuestions as any[], tier);
        outputQuestions = sortedQuestions.map((q: any) =>
          unlockedIds.has(String(q?.id || "")) ? q : stripLockedQuestionPayload(q)
        );
      }
    }

    return NextResponse.json(
      {
        success: true,
        count: outputQuestions.length,
        total: count ?? outputQuestions.length,
        questions: outputQuestions,
        error: null,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        count: 0,
        questions: [],
        error: {
          code: "SERVER_ERROR",
          message: err?.message || String(err),
        },
      },
      { status: 200 }
    );
  }
}
