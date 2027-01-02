import { NextRequest, NextResponse } from "next/server";
import { resolveUserFromRequest } from "@/lib/quotaGuard";
import type {
  MockExamKey,
  MockItemAnswer,
  MockItemScore,
  MockTimersState,
} from "@/lib/mockEngine";
import {
  AI_PTE_TASKS,
  buildPteMockScoreReport,
  OBJECTIVE_PTE_TASKS,
  scoreObjectivePteItem,
} from "@/lib/mockScoring";
import {
  getServiceSupabase,
  hydrateQuestionsByIds,
  loadMockManifestById,
} from "@/lib/mockServerStore";
import { pteCoreScoreToClb, type PteCoreSkill } from "@/data/pteCoreOfficialSpec";

export const dynamic = "force-dynamic";

const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
];

async function evaluateOpenPteItemWithGemini(params: {
  taskCode: string;
  skill: "speaking" | "writing" | "listening";
  promptText: string;
  referenceText: string;
  userText: string;
}): Promise<{
  score90: number;
  earned: number;
  max: number;
  components: Array<{ label: string; score: number; max: number; note?: string }>;
  feedbackFa: string;
}> {
  const { taskCode, skill, promptText, referenceText, userText } = params;
  const cleanedUser = String(userText || "").trim();

  if (!cleanedUser) {
    return {
      score90: 10,
      earned: 0,
      max: 10,
      components: [
        { label: "Content", score: 0, max: 5, note: "پاسخی ثبت نشد" },
        { label: "Form & Language", score: 0, max: 5, note: "پاسخی ثبت نشد" },
      ],
      feedbackFa: "برای این آیتم پاسخی ثبت نشده است.",
    };
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  const isSpeaking = skill === "speaking";
  const wc = cleanedUser.split(/\s+/).filter(Boolean).length;

  const rubricSchema = isSpeaking
    ? `{"score90":68,"components":[{"label":"Content","score":4,"max":5,"note":"short note"},{"label":"Pronunciation","score":4,"max":5,"note":"short note"},{"label":"Oral Fluency","score":4,"max":5,"note":"short note"},{"label":"Appropriacy","score":4,"max":5,"note":"short note"}],"feedback_fa":"۲ جمله بازخورد دقیق فارسی"}`
    : `{"score90":70,"components":[{"label":"Content","score":3,"max":4,"note":"short note"},{"label":"Form","score":2,"max":2,"note":"word count check"},{"label":"Grammar","score":2,"max":2,"note":"short note"},{"label":"Vocabulary","score":2,"max":2,"note":"short note"}],"feedback_fa":"۲ جمله بازخورد دقیق فارسی"}`;

  const evalPrompt = [
    `You are an official Pearson PTE Core examiner grading task "${taskCode.toUpperCase()}" (${skill}).`,
    `Be realistic, fair, and strict according to January 2026 PTE Core standards (score90 range: 10..90).`,
    taskCode === "swt" ? `Official target: 25-50 words (candidate wrote ${wc} words).` : "",
    taskCode === "we" ? `Official target: 80-120 words, 3 bullets (candidate wrote ${wc} words).` : "",
    taskCode === "sst" ? `Official target: 20-30 words (candidate wrote ${wc} words).` : "",
    `\nPROMPT / SOURCE:\n${promptText.slice(0, 1200)}`,
    referenceText ? `\nREFERENCE / SAMPLE:\n${referenceText.slice(0, 800)}` : "",
    `\nCANDIDATE RESPONSE:\n${cleanedUser.slice(0, 1800)}`,
    `\nReturn ONLY valid JSON matching:\n${rubricSchema}`,
  ]
    .filter(Boolean)
    .join("\n");

  if (apiKey) {
    for (const model of GEMINI_MODELS) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
            apiKey
          )}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(25000),
            body: JSON.stringify({
              contents: [{ parts: [{ text: evalPrompt }] }],
              generationConfig: {
                responseMimeType: "application/json",
                temperature: 0.2,
                maxOutputTokens: 512,
              },
            }),
          }
        );
        if (!res.ok) continue;
        const data = await res.json();
        const txt =
          data?.candidates?.[0]?.content?.parts
            ?.map((p: any) => p?.text || "")
            .join("") || "";
        const parsed = JSON.parse(txt.replace(/```json|```/gi, "").trim());
        const s90 = Math.max(10, Math.min(90, Math.round(Number(parsed?.score90) || 55)));
        const comps = Array.isArray(parsed?.components)
          ? parsed.components.map((c: any) => ({
              label: String(c?.label || "Criterion"),
              score: Number(c?.score || 0),
              max: Math.max(1, Number(c?.max || 5)),
              note: c?.note ? String(c.note) : undefined,
            }))
          : [];
        const earned = Math.round(((s90 - 10) / 80) * 10 * 10) / 10;
        return {
          score90: s90,
          earned,
          max: 10,
          components: comps,
          feedbackFa: String(parsed?.feedback_fa || "ارزیابی هوشمند تکمیل شد."),
        };
      } catch {
        continue;
      }
    }
  }

  // Deterministic heuristic fallback if Gemini is transiently unavailable
  const fallback90 = Math.max(25, Math.min(78, 35 + Math.min(40, wc)));
  return {
    score90: fallback90,
    earned: Math.round(((fallback90 - 10) / 80) * 10 * 10) / 10,
    max: 10,
    components: [
      { label: "Content", score: 3, max: 5, note: "Estimated from response length/coverage" },
      { label: "Language & Form", score: 3, max: 5, note: `${wc} words recorded` },
    ],
    feedbackFa:
      "ارزیابی اولیه ثبت شد؛ برای تحلیل دقیق‌تر هوش مصنوعی می‌توانید دکمه «ارزیابی مجدد AI» را بزنید.",
  };
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ mockId: string }> }
) {
  const { mockId } = await context.params;
  const sb = getServiceSupabase();
  if (!sb) {
    return NextResponse.json({ ok: false, error: "Supabase unavailable" }, { status: 500 });
  }

  const resolvedUser = await resolveUserFromRequest(req);
  const isSignedIn =
    Boolean(resolvedUser.userId) &&
    !resolvedUser.userId.startsWith("guest_") &&
    resolvedUser.userId !== "anonymous_guest";

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "save");
  const examType: MockExamKey =
    body.examType === "celpip" ? "celpip" : body.examType === "tcf" ? "tcf" : "pte";

  const manifest = await loadMockManifestById(sb, examType, mockId);
  if (!manifest) {
    return NextResponse.json({ ok: false, error: "Mock not found" }, { status: 404 });
  }

  const currentStage = String(body.current_stage || "exam");
  const currentSlotIndex = Math.max(0, Number(body.current_slot_index || 0));
  const timersState: MockTimersState = body.timers_state || {
    p1_speaking: 1800,
    p2_reading: 1800,
    p3_listening: 1380,
    item_remaining: null,
  };
  const answers: Record<string, MockItemAnswer> = body.answers || {};

  // 1. SAVE PROGRESS (Save and Exit / per-item auto-save)
  if (action === "save") {
    let savedId: string | null = null;
    if (isSignedIn) {
      try {
        const { data: existing } = await sb
          .from("mock_attempts")
          .select("id")
          .eq("user_id", resolvedUser.userId)
          .eq("mock_id", manifest.id)
          .eq("status", "in_progress")
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        const payload = {
          mock_id: manifest.id,
          exam_type: manifest.exam_type,
          user_id: resolvedUser.userId,
          status: "in_progress",
          current_stage: currentStage,
          current_slot_index: currentSlotIndex,
          timers_state: timersState,
          answers,
          updated_at: new Date().toISOString(),
        };

        if (existing?.id) {
          await sb.from("mock_attempts").update(payload).eq("id", existing.id);
          savedId = existing.id;
        } else {
          const { data: inserted } = await sb
            .from("mock_attempts")
            .insert(payload)
            .select("id")
            .single();
          savedId = inserted?.id || null;
        }
      } catch {
        // Table may not exist yet — client also persists in localStorage
      }
    }

    return NextResponse.json({
      ok: true,
      attemptId: savedId,
      persistedToCloud: Boolean(savedId),
    });
  }

  // 2. SUBMIT FULL MOCK (Immediate deterministic objective scoring + mark AI items pending)
  if (action === "submit") {
    const qMap = await hydrateQuestionsByIds(
      sb,
      manifest.items.map((it) => it.questionId)
    );

    const itemScores: Record<string, MockItemScore> = {};
    for (const slot of manifest.items) {
      const ans = answers[String(slot.slotIndex)];
      const q = qMap[slot.questionId];

      if (OBJECTIVE_PTE_TASKS.has(slot.taskCode)) {
        itemScores[String(slot.slotIndex)] = scoreObjectivePteItem(slot, q, ans);
      } else if (AI_PTE_TASKS.has(slot.taskCode)) {
        const userText = String(ans?.text || ans?.transcript || "").trim();
        const hasResponse = Boolean(userText || ans?.audioUrl);
        itemScores[String(slot.slotIndex)] = {
          slotIndex: slot.slotIndex,
          questionId: slot.questionId,
          taskCode: slot.taskCode,
          skill: slot.skill,
          kind: "ai",
          status: hasResponse ? "pending" : "graded",
          earned: 0,
          max: 10,
          score90: hasResponse ? undefined : 10,
          userDisplay: userText || (ans?.audioUrl ? "(فایل صوتی ضبط‌شده)" : "(بدون پاسخ)"),
          correctDisplay: String(q?.content?.sample_answer || "—"),
          feedbackFa: hasResponse
            ? "در صف ارزیابی هوش مصنوعی..."
            : "پاسخی برای این سوال ثبت نشد.",
        };
      }
    }

    const report = buildPteMockScoreReport(manifest.items, itemScores);
    const nowIso = new Date().toISOString();
    let attemptId: string | null = null;

    if (isSignedIn) {
      try {
        const { data: existing } = await sb
          .from("mock_attempts")
          .select("id")
          .eq("user_id", resolvedUser.userId)
          .eq("mock_id", manifest.id)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        const payload = {
          mock_id: manifest.id,
          exam_type: manifest.exam_type,
          user_id: resolvedUser.userId,
          status: "completed",
          current_stage: "completed",
          current_slot_index: manifest.items.length - 1,
          timers_state: timersState,
          answers,
          scores: report,
          completed_at: nowIso,
          updated_at: nowIso,
        };

        if (existing?.id) {
          await sb.from("mock_attempts").update(payload).eq("id", existing.id);
          attemptId = existing.id;
        } else {
          const { data: inserted } = await sb
            .from("mock_attempts")
            .insert(payload)
            .select("id")
            .single();
          attemptId = inserted?.id || null;
        }
      } catch {
        // Fallback: client keeps report in localStorage too
      }
    }

    return NextResponse.json({
      ok: true,
      attemptId,
      report,
    });
  }

  // 3. GRADE SINGLE AI ITEM (Called progressively from Result page with retry support)
  if (action === "grade_ai_item") {
    const slotIndex = Number(body.slotIndex);
    const slot = manifest.items.find((it) => it.slotIndex === slotIndex);
    if (!slot) {
      return NextResponse.json({ ok: false, error: "Slot not found" }, { status: 404 });
    }

    const qMap = await hydrateQuestionsByIds(sb, [slot.questionId]);
    const q = qMap[slot.questionId];
    const c = (q?.content || {}) as Record<string, any>;
    const ans: MockItemAnswer | undefined = body.answer || answers[String(slotIndex)];
    const userText = String(ans?.text || ans?.transcript || "").trim();

    const promptText = String(
      c.passage_text || c.audio_script || c.prompt_text || q?.title || ""
    );
    const referenceText = String(c.sample_answer || "");

    const evalRes = await evaluateOpenPteItemWithGemini({
      taskCode: slot.taskCode,
      skill: slot.skill === "writing" ? "writing" : slot.skill === "listening" ? "listening" : "speaking",
      promptText,
      referenceText,
      userText,
    });

    const clbNum = pteCoreScoreToClb(slot.skill as PteCoreSkill, evalRes.score90);
    const itemScore: MockItemScore = {
      slotIndex: slot.slotIndex,
      questionId: slot.questionId,
      taskCode: slot.taskCode,
      skill: slot.skill,
      kind: "ai",
      status: "graded",
      earned: evalRes.earned,
      max: evalRes.max,
      score90: evalRes.score90,
      clb: clbNum === null ? "Below CLB 3" : `CLB ${clbNum}`,
      userDisplay: userText || "(بدون پاسخ)",
      correctDisplay: referenceText || "—",
      components: evalRes.components,
      feedbackFa: evalRes.feedbackFa,
    };

    const existingItems: Record<string, MockItemScore> = {
      ...(body.existingItemScores || {}),
      [String(slotIndex)]: itemScore,
    };
    const updatedReport = buildPteMockScoreReport(manifest.items, existingItems);

    if (isSignedIn) {
      try {
        const { data: existing } = await sb
          .from("mock_attempts")
          .select("id")
          .eq("user_id", resolvedUser.userId)
          .eq("mock_id", manifest.id)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (existing?.id) {
          await sb
            .from("mock_attempts")
            .update({ scores: updatedReport, updated_at: new Date().toISOString() })
            .eq("id", existing.id);
        }
      } catch {}
    }

    return NextResponse.json({
      ok: true,
      itemScore,
      report: updatedReport,
    });
  }

  return NextResponse.json({ ok: false, error: "Invalid action" }, { status: 400 });
}
