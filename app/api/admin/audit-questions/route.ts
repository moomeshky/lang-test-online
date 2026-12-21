import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { auditExamQuestion } from "@/lib/qaCurationEngine";
import { normalizeExamQuestion, type ExamQuestion, type QuestionStatus, type CurationTier } from "@/lib/questionsRepo";
import { verifyAdminRequest } from "@/lib/verifyAdminServer";

function getAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) return null;

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * GET: Fetch questions by status (e.g. status=quarantined) with stats
 */
export async function GET(req: NextRequest) {
  const authCheck = await verifyAdminRequest(req);
  if (authCheck.errorResponse) return authCheck.errorResponse;

  try {
    const supabase = getAdminClient();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "کلید ارتباط با سرور Supabase تنظیم نشده است." },
        { status: 500 }
      );
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || "quarantined";
    const exam = searchParams.get("exam");
    const skill = searchParams.get("skill");

    let query = supabase.from("exam_questions").select("*");

    if (status !== "all") {
      query = query.eq("status", status);
    }

    if (exam && exam !== "all") {
      query = query.eq("exam_type", exam.toLowerCase());
    }

    if (skill && skill !== "all") {
      query = query.eq("skill", skill.toLowerCase());
    }

    query = query.order("created_at", { ascending: false }).limit(500);

    const { data, error } = await query;
    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }

    // Also get overall counts for the dashboard
    const { count: totalPublished } = await supabase
      .from("exam_questions")
      .select("id", { count: "exact", head: true })
      .eq("status", "published");

    const { count: totalQuarantined } = await supabase
      .from("exam_questions")
      .select("id", { count: "exact", head: true })
      .eq("status", "quarantined");

    const { count: totalArchived } = await supabase
      .from("exam_questions")
      .select("id", { count: "exact", head: true })
      .eq("status", "archived");

    const questions: ExamQuestion[] = (data || []).map(normalizeExamQuestion);

    return NextResponse.json({
      success: true,
      stats: {
        published: totalPublished || 0,
        quarantined: totalQuarantined || 0,
        archived: totalArchived || 0,
        total: (totalPublished || 0) + (totalQuarantined || 0) + (totalArchived || 0),
      },
      count: questions.length,
      questions,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "خطا در واکشی سوالات قرنطینه";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

/**
 * POST:
 * 1. Run audit & curation engine across bank: { runAll: true, dryRun?: boolean, exam?: string }
 * 2. Or execute quick status transition: { questionId: string, action: 'publish' | 'quarantine' | 'archive' }
 */
export async function POST(req: NextRequest) {
  const authCheck = await verifyAdminRequest(req);
  if (authCheck.errorResponse) return authCheck.errorResponse;

  try {
    const supabase = getAdminClient();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "کلید ارتباط با سرور Supabase تنظیم نشده است." },
        { status: 500 }
      );
    }

    const body = await req.json();

    // 1. Quick Action: Change status for a single question
    if (body.action && body.questionId) {
      const qId = String(body.questionId).trim();
      let targetStatus: QuestionStatus = "published";
      let auditNotes = "";

      if (body.action === "publish") {
        targetStatus = "published";
        auditNotes = body.audit_notes || "✅ تایید و انتشار دستی توسط ادمین سامانه";
      } else if (body.action === "quarantine") {
        targetStatus = "quarantined";
        auditNotes = body.audit_notes || "❌ انتقال دستی به صندوق قرنطینه توسط ادمین";
      } else if (body.action === "archive") {
        targetStatus = "archived";
        auditNotes = body.audit_notes || "🗑 بایگانی / انتقال به زباله‌دان توسط ادمین";
      }

      const updatePayload: Record<string, any> = {
        status: targetStatus,
        audit_notes: auditNotes,
      };

      if (body.curation_tier) {
        updatePayload.curation_tier = body.curation_tier;
      }
      if (typeof body.quality_score === "number") {
        updatePayload.quality_score = body.quality_score;
      }

      const { data, error } = await supabase
        .from("exam_questions")
        .update(updatePayload)
        .eq("id", qId)
        .select("*")
        .single();

      if (error) {
        return NextResponse.json(
          { success: false, error: error.message },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        message: `وضعیت سوال به ${targetStatus} تغییر یافت.`,
        question: normalizeExamQuestion(data as ExamQuestion),
      });
    }

    // 2. Batch / Full Question Bank Audit
    if (body.runAll || body.exam) {
      const dryRun = Boolean(body.dryRun);
      let query = supabase.from("exam_questions").select("*");

      if (body.exam && body.exam !== "all") {
        query = query.eq("exam_type", body.exam.toLowerCase());
      }

      const { data, error } = await query.limit(2000);
      if (error) {
        return NextResponse.json(
          { success: false, error: error.message },
          { status: 500 }
        );
      }

      const records: ExamQuestion[] = (data || []).map(normalizeExamQuestion);
      let quarantinedCount = 0;
      let publishedCount = 0;
      let replicasCount = 0;
      let predictedCount = 0;

      const updates: {
        id: string;
        status: QuestionStatus;
        curation_tier: CurationTier;
        quality_score: number;
        audit_notes: string;
      }[] = [];

      for (const q of records) {
        const audit = auditExamQuestion(q);
        if (audit.status === "quarantined") quarantinedCount++;
        if (audit.status === "published") publishedCount++;
        if (audit.curation_tier === "Official Replica") replicasCount++;
        if (audit.curation_tier === "Predicted") predictedCount++;

        updates.push({
          id: q.id,
          status: audit.status,
          curation_tier: audit.curation_tier,
          quality_score: audit.quality_score,
          audit_notes: audit.audit_notes,
        });
      }

      if (!dryRun && updates.length > 0) {
        // Run updates in batches of 50
        for (let i = 0; i < updates.length; i += 50) {
          const chunk = updates.slice(i, i + 50);
          for (const item of chunk) {
            await supabase
              .from("exam_questions")
              .update({
                status: item.status,
                curation_tier: item.curation_tier,
                quality_score: item.quality_score,
                audit_notes: item.audit_notes,
              })
              .eq("id", item.id);
          }
        }
      }

      return NextResponse.json({
        success: true,
        dryRun,
        audited_count: records.length,
        summary: {
          published: publishedCount,
          quarantined: quarantinedCount,
          official_replicas: replicasCount,
          predicted_core_p: predictedCount,
        },
      });
    }

    return NextResponse.json(
      { success: false, error: "پارامترهای درخواست نامعتبر است." },
      { status: 400 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "خطا در ارزیابی و بازبینی سوالات";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

