import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  canonicalExamKey,
  type ExamKey,
  type SkillKey,
  type Difficulty,
  type QuestionStatus,
  type CurationTier,
  type ExamQuestion,
} from "@/lib/questionsRepo";
import { auditExamQuestion } from "@/lib/qaCurationEngine";
import {
  getNextQuestionNumber,
  isOfficialRow,
  parseNumericQuestionNumber,
  shiftAndSetQuestionNumber,
  syncCelpipS3ToS4,
} from "@/lib/celpipQuestionOrdering";

interface RawQuestionPayload {
  id?: string;
  exam?: string;
  exam_type?: string;
  skill?: string;
  task_id?: string | number;
  task_code?: string;
  task_title?: string;
  title?: string;
  difficulty?: Difficulty;
  frequency?: string;
  status?: QuestionStatus;
  curation_tier?: CurationTier;
  quality_score?: number;
  audit_notes?: string;
  prompt_text?: string;
  passage?: string;
  passage_text?: string;
  options?: string[];
  correct_answer?: string | string[];
  sample_answer?: string;
  explanation_fa?: string;
  metadata?: Record<string, any>;
  content?: {
    prompt_text?: string;
    passage_text?: string;
    options?: string[];
    correct_answer?: string | string[];
    sample_answer?: string;
    explanation_fa?: string;
    [key: string]: any;
  };
  prep_seconds?: number;
  duration_seconds?: number;
  min_words?: number;
  max_words?: number;
  is_prediction?: boolean;
}

async function requireAdmin(req: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "پیکربندی کلید سرور Supabase (SUPABASE_SERVICE_ROLE_KEY) یافت نشد." },
        { status: 500 }
      ),
    };
  }

  const authHeader = req.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();

  if (!token) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "احراز هویت الزامی است." },
        { status: 401 }
      ),
    };
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "توکن نامعتبر یا منقضی شده است." },
        { status: 401 }
      ),
    };
  }

  if (data.user.app_metadata?.role !== "admin") {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: "شما دسترسی مدیر برای این عملیات را ندارید." },
        { status: 403 }
      ),
    };
  }

  return { supabase, user: data.user };
}

function normalizeInputItem(item: RawQuestionPayload) {
  const normExam = (canonicalExamKey(item.exam || item.exam_type) || item.exam || item.exam_type || "celpip").toLowerCase() as ExamKey;
  const normSkill = (item.skill || "writing").toLowerCase().trim() as SkillKey;
  const taskId = String(item.task_id || item.task_code || `${normExam}_${normSkill}_1`).trim();
  const title = (item.title || `${normExam.toUpperCase()} ${normSkill} Question`).trim();
  const promptText = item.prompt_text || item.content?.prompt_text || "";
  const passageText = item.passage || item.passage_text || item.content?.passage_text || null;
  const options = Array.isArray(item.options)
    ? item.options
    : Array.isArray(item.content?.options)
    ? item.content.options
    : null;
  const sampleAnswer = item.sample_answer || item.content?.sample_answer || null;
  const explanationFa = item.explanation_fa || item.content?.explanation_fa || null;
  const correctAnswer = item.correct_answer || item.content?.correct_answer || null;
  const difficulty = (["Easy", "Medium", "Hard"].includes(item.difficulty || "") ? item.difficulty : "Medium") as Difficulty;
  const frequency = item.frequency || "High";
  const durationSeconds = item.duration_seconds !== undefined ? Number(item.duration_seconds) : undefined;
  const prepSeconds = item.prep_seconds !== undefined ? Number(item.prep_seconds) : undefined;
  const minWords = item.min_words !== undefined ? Number(item.min_words) : undefined;
  const maxWords = item.max_words !== undefined ? Number(item.max_words) : undefined;
  const taskTitle = item.task_title || title;

  const qId =
    item.id && String(item.id).trim().length > 0
      ? String(item.id).trim()
      : `gen_${normExam}_${taskId}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  const isPte = normExam === "pte" || (normExam as string) === "pte-core";
  const isPrediction = Boolean(item.is_prediction || item.metadata?.is_prediction || item.metadata?.is_core_p);

  const rawMetadata = (item.metadata && typeof item.metadata === "object" ? { ...item.metadata } : {}) as Record<string, any>;
  if (!isPte) {
    delete rawMetadata.is_prediction;
    delete rawMetadata.is_core_p;
  }

  const tempContent = {
    prompt_text: promptText,
    passage_text: passageText || undefined,
    options: options || undefined,
    correct_answer: correctAnswer || undefined,
    sample_answer: sampleAnswer || undefined,
    explanation_fa: explanationFa || undefined,
    ...(item.content && typeof item.content === "object" ? item.content : {}),
  };

  const tempQ: ExamQuestion = {
    id: qId,
    exam_type: normExam,
    skill: normSkill,
    task_code: String(taskId),
    task_title: taskTitle,
    title,
    difficulty,
    is_prediction: isPrediction,
    content: tempContent,
    prep_seconds: prepSeconds,
    duration_seconds: durationSeconds,
    min_words: minWords,
    max_words: maxWords,
    status: item.status,
    curation_tier: item.curation_tier,
    quality_score: item.quality_score,
    audit_notes: item.audit_notes,
  };

  const audit = auditExamQuestion(tempQ);
  const status: QuestionStatus = item.status || audit.status;
  const curationTier: CurationTier = item.curation_tier || audit.curation_tier;
  const qualityScore =
    typeof item.quality_score === "number" ? item.quality_score : audit.quality_score;
  const auditNotes = item.audit_notes || audit.audit_notes;

  // Payload for "questions" table schema (as legacy fallback)
  const flatQuestionsPayload = {
    id: qId,
    exam: normExam,
    skill: normSkill,
    task_id: String(taskId),
    title,
    prompt_text: promptText,
    passage: passageText,
    options,
    metadata: {
      difficulty,
      frequency,
      status,
      curation_tier: curationTier,
      quality_score: qualityScore,
      audit_notes: auditNotes,
      duration_seconds: durationSeconds,
      prep_seconds: prepSeconds,
      min_words: minWords,
      max_words: maxWords,
      sample_answer: sampleAnswer,
      explanation_fa: explanationFa,
      correct_answer: correctAnswer,
      task_title: taskTitle,
      is_prediction: Boolean(isPrediction ),
      ...rawMetadata,
    },
  };

  // Payload for "exam_questions" table schema (primary canonical schema)
  const examQuestionsPayload = {
    id: qId,
    exam_type: normExam,
    skill: normSkill,
    task_code: String(taskId),
    task_title: taskTitle,
    title,
    difficulty,
    is_prediction: isPrediction,
      ...(String((item as Record<string, unknown>).question_number ?? "").trim() !== "" ? { question_number: String((item as Record<string, unknown>).question_number).trim() } : {}),
    status,
    curation_tier: curationTier,
    quality_score: qualityScore,
    audit_notes: auditNotes,
    content: tempContent,
    prep_seconds: prepSeconds,
    duration_seconds: durationSeconds,
    min_words: minWords,
    max_words: maxWords,
  };

  return {
    qId,
    flatQuestionsPayload,
    examQuestionsPayload,
  };
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if ("errorResponse" in auth) return auth.errorResponse;
    const { supabase } = auth;

    const body = await req.json();

    if (!body) {
      return NextResponse.json(
        { success: false, error: "محتوای درخواست نامعتبر است." },
        { status: 400 }
      );
    }

    const rawItems: RawQuestionPayload[] = Array.isArray(body)
      ? body
      : Array.isArray(body?.questions)
      ? body.questions
      : [body];

    if (rawItems.length === 0) {
      return NextResponse.json(
        { success: false, error: "هیچ سوالی برای ذخیره ارسال نشده است." },
        { status: 400 }
      );
    }

    const normalized = rawItems.map(normalizeInputItem);
    const examQuestionsRecords = normalized.map((n) => n.examQuestionsPayload);
    const flatQuestionsRecords = normalized.map((n) => n.flatQuestionsPayload);

    // Rule 2: auto-append max+1 for unnumbered non-official rows, and shift >= N by +1 on manual renumbering
    for (const rec of examQuestionsRecords) {
      if (isOfficialRow(rec)) continue;
      const taskCode = String(rec.task_code || "").trim();
      if (!taskCode) continue;

      const { data: existing } = await supabase
        .from("exam_questions")
        .select("id, question_number, content")
        .eq("id", rec.id)
        .maybeSingle();

      const explicitNum = parseNumericQuestionNumber((rec as any).question_number);
      const existingNum = parseNumericQuestionNumber(existing?.question_number);

      if (explicitNum !== null) {
        if (existingNum !== explicitNum) {
          const shiftRes = await shiftAndSetQuestionNumber(supabase, {
            id: rec.id,
            taskCode,
            targetNum: explicitNum,
            syncPair: true,
          });
          if (!shiftRes.ok) {
            return NextResponse.json(
              { success: false, error: shiftRes.error || "Invalid question_number" },
              { status: 400 }
            );
          }
        }
        (rec as any).question_number = String(explicitNum);
      } else if (!existing || existingNum === null) {
        const nextNum = await getNextQuestionNumber(supabase, taskCode);
        (rec as any).question_number = String(nextNum);
      }
    }

    let savedToAny = false;
    let lastError: string | null = null;
    const savedIds: string[] = [];

    // 1. Attempt upsert into 'exam_questions' (core repo table)
    const { data: dataExam, error: errExam } = await supabase
      .from("exam_questions")
      .upsert(examQuestionsRecords, { onConflict: "id" })
      .select("id");

    if (!errExam) {
      savedToAny = true;
      if (Array.isArray(dataExam)) {
        dataExam.forEach((r) => r.id && savedIds.push(r.id));
      }
    } else {
      if (errExam.code !== "42P01" && errExam.code !== "PGRST205") {
        lastError = errExam.message;
        console.warn("[save-question] exam_questions upsert error:", errExam.message);
      }
    }

    // 2. Dual-support: Also attempt upsert into 'questions' table (matches questions schema)
    const { data: dataFlat, error: errFlat } = await supabase
      .from("questions")
      .upsert(flatQuestionsRecords, { onConflict: "id" })
      .select("id");

    if (!errFlat) {
      savedToAny = true;
      if (Array.isArray(dataFlat)) {
        dataFlat.forEach((r) => r.id && !savedIds.includes(r.id) && savedIds.push(r.id));
      }
    } else {
      if (errFlat.code !== "42P01" && errFlat.code !== "PGRST205") {
        if (!savedToAny) {
          lastError = errFlat.message;
        }
        console.warn("[save-question] questions upsert notice:", errFlat.message);
      }
    }

    if (!savedToAny && lastError) {
      return NextResponse.json(
        { success: false, error: `خطا در ذخیره در Supabase: ${lastError}` },
        { status: 500 }
      );
    }

    // 3. Rule 3: Auto-sync paired celpip_s3 -> celpip_s4 (create or update) and shared image_url
    for (const savedRow of examQuestionsRecords) {
      if (
        String(savedRow.task_code || "").toLowerCase() === "celpip_s3" &&
        !isOfficialRow(savedRow)
      ) {
        await syncCelpipS3ToS4(supabase, savedRow.id);
        continue;
      }
      const contentObj = savedRow.content as Record<string, unknown> | undefined;
      const pairId = contentObj?.pair_id || contentObj?.shared_pair_id;
      if (!pairId) continue;
      const newImg = contentObj?.image_url ?? null;
      const { data: siblings } = await supabase
        .from("exam_questions")
        .select("id, content")
        .eq("content->>shared_pair_id", String(pairId))
        .neq("id", savedRow.id);
      for (const sib of siblings || []) {
        await supabase
          .from("exam_questions")
          .update({ content: { ...(sib.content || {}), image_url: newImg } })
          .eq("id", sib.id);
      }
    }

    const firstId = savedIds[0] || normalized[0]?.qId;

    return NextResponse.json({
      success: true,
      questionId: firstId,
      question: normalized[0]?.examQuestionsPayload,
      count: normalized.length,
    });
  } catch (err: unknown) {
    console.error("[save-question API] Exception:", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "خطای ناشناخته در سرور هنگام ذخیره سوال",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if ("errorResponse" in auth) return auth.errorResponse;
    const { supabase } = auth;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ success: false, error: "شناسه سوال الزامی است." }, { status: 400 });
    }

    const { error: errExam } = await supabase.from("exam_questions").delete().eq("id", id);
    if (errExam && errExam.code !== "42P01" && errExam.code !== "PGRST205") {
      return NextResponse.json(
        { success: false, error: `خطا در حذف از Supabase: ${errExam.message}` },
        { status: 500 }
      );
    }

    const { error: errFlat } = await supabase.from("questions").delete().eq("id", id);
    if (errFlat && errFlat.code !== "42P01" && errFlat.code !== "PGRST205") {
      console.warn("[save-question] legacy questions delete notice:", errFlat.message);
    }

    return NextResponse.json({ success: true, message: "سوال با موفقیت حذف گردید." });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "خطا در حذف سوال" },
      { status: 500 }
    );
  }
}
