import { NextRequest, NextResponse } from "next/server";
import {
  getSpeakingRubricForExam,
  type ExamSpeakingRubricDefinition,
} from "@/lib/scoring/speakingRubrics";
import { getSupabaseServerClient } from "@/lib/supabase";
import { savePracticeSubmission } from "@/lib/submissionsRepo";
import { checkQuotaGuard } from "@/lib/quotaGuard";
import { getModelRoutingConfig, estimateTokenUsage } from "@/lib/modelRouter";

export interface EvaluateSpeakingPayload {
  exam: string; // "pte-core" | "celpip" | "tcf-canada" | "tef-canada"
  question_id?: string;
  task_id?: string;
  task_type?: string;
  prompt_text: string;
  transcript: string;
  wpm?: number;
  pause_count?: number;
  target_benchmark?: string;
  user_id?: string;
  audio_url?: string;
}

export interface SpeechErrorItem {
  phrase: string;
  correction: string;
  explanation: string;
  category: "grammar" | "mispronunciation_guess" | "filler_words";
}

export interface FluencyAnalysis {
  wpm_status: "optimal" | "too_slow" | "too_fast";
  pause_feedback: string;
  hesitation_notes: string;
}

export interface SpeakingSubScoreItem {
  criterion: string;
  score: number;
  max_score: number;
  feedback: string;
}

export interface SpeakingEvaluationResponse {
  overall_score: number;
  max_score: number;
  estimated_benchmark: string;
  fluency_analysis: FluencyAnalysis;
  sub_scores: SpeakingSubScoreItem[];
  speech_errors: SpeechErrorItem[];
  strengths: string[];
  areas_for_improvement: string[];
  model_answer_transcript: string;
  is_fallback?: boolean;
  submission_id?: string | null;
}

/**
 * Persists speaking evaluation result to practice_submissions.
 */
async function persistSpeakingResult(
  payload: EvaluateSpeakingPayload,
  result: SpeakingEvaluationResponse,
  authHeader?: string
): Promise<string | null> {
  try {
    let userId = payload.user_id;
    const token = authHeader?.replace(/^Bearer\s+/i, "");

    if (!userId && token) {
      try {
        const supabase = getSupabaseServerClient(token);
        if (supabase) {
          const { data: { user } } = await supabase.auth.getUser(token);
          if (user?.id) userId = user.id;
        }
      } catch {
        // ignore
      }
    }

    if (!userId) return null;

    const saveRes = await savePracticeSubmission(
      {
        user_id: userId,
        exam: payload.exam,
        skill: "speaking",
        task_id: payload.task_id || payload.task_type || "speaking_task",
        question_id: payload.question_id || payload.task_id || "speaking_task",
        prompt_text: payload.prompt_text,
        user_response_text: payload.transcript,
        audio_url: payload.audio_url || null,
        overall_score: result.overall_score,
        benchmark_level: result.estimated_benchmark,
        sub_scores: result.sub_scores,
        feedback_data: {
          question_id: payload.question_id,
          fluency_analysis: result.fluency_analysis,
          speech_errors: result.speech_errors,
          strengths: result.strengths,
          areas_for_improvement: result.areas_for_improvement,
          model_rewrite: result.model_answer_transcript,
          wpm: payload.wpm,
          pause_count: payload.pause_count,
          is_fallback: result.is_fallback,
        },
      },
      token
    );

    return saveRes.success ? (saveRes.id || null) : null;
  } catch (err) {
    console.warn("[Evaluate Speaking] Auto-save error:", err);
    return null;
  }
}

/**
 * Deterministic heuristic fallback evaluator when AI API is unavailable.
 */
function generateHeuristicSpeakingFallback(
  payload: EvaluateSpeakingPayload,
  rubric: ExamSpeakingRubricDefinition
): SpeakingEvaluationResponse {
  const transcript = (payload.transcript || "").trim();
  const words = transcript.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const wpm = payload.wpm && payload.wpm > 0 ? payload.wpm : Math.round(wordCount * 1.8);
  const pauseCount = payload.pause_count || 0;

  const isFrench =
    payload.exam.toLowerCase().includes("tcf") ||
    payload.exam.toLowerCase().includes("tef");

  // Determine WPM status
  let wpm_status: "optimal" | "too_slow" | "too_fast" = "optimal";
  if (wpm < rubric.optimalWpmRange[0]) wpm_status = "too_slow";
  else if (wpm > rubric.optimalWpmRange[1]) wpm_status = "too_fast";

  // Pause & hesitation feedback
  let pause_feedback = "";
  if (pauseCount === 0) {
    pause_feedback = isFrench
      ? "Excellente continuité vocale, aucune pause disruptive supérieure à 2 secondes."
      : "تسلط و پیوستگی عالی در گفتار؛ بدون مکث‌های طولانی بالای ۲ ثانیه.";
  } else if (pauseCount <= 2) {
    pause_feedback = isFrench
      ? "Quelques pauses naturelles de réflexion (1 à 2 pauses) sans rupture majeure du flux verbal."
      : "۱ تا ۲ مکث برای تفکر ثبت شده که در حد استاندارد طبیعی مکالمه قرار دارد.";
  } else {
    pause_feedback = isFrench
      ? `${pauseCount} pauses longues de plus de 2 secondes ont ralenti la dynamique de l'expression orale.`
      : `تعداد ${pauseCount} مکث طولانی بالای ۲ ثانیه شناسایی شد که در نمره روانی کلام (Oral Fluency) افت ایجاد می‌کند.`;
  }

  const hesitation_notes =
    wpm_status === "optimal"
      ? isFrench
        ? "Rythme de parole bien calibré pour l'épreuve CCIP."
        : "سرعت کلام در بازه ایده‌آل آزمون قرار دارد و وضوح هجاها حفظ شده است."
      : wpm_status === "too_slow"
      ? isFrench
        ? "Débit verbal légèrement insuffisant. Essayez d'enchaîner vos idées sans hésitations prolongées."
        : "سرعت ادای کلمات کندتر از حد میانگین است؛ از الگوهای تمپلت آماده برای شروع سریع‌تر جملات استفاده کنید."
      : isFrench
      ? "Débit très rapide pouvant compromettre la clarté phonétique."
      : "سرعت ادای کلمات بسیار تند است؛ مراقب باشید وضوح صداها و انتهای کلمات فدا نشود.";

  // Extract speech errors & fillers
  const speech_errors: SpeechErrorItem[] = [];

  // 1. Detect filler words
  const fillerRegex = isFrench
    ? /\b(euh+|bah+|ben+|hum+)\b/gi
    : /\b(um+|uh+|er|like|you know)\b/gi;

  const fillerMatches = transcript.match(fillerRegex);
  if (fillerMatches && fillerMatches.length > 0) {
    const uniqueFillers = Array.from(new Set(fillerMatches.map((f) => f.toLowerCase())));
    uniqueFillers.slice(0, 3).forEach((filler) => {
      speech_errors.push({
        phrase: filler,
        correction: isFrench ? "(silence court ou connecteur)" : "(brief natural pause or discourse marker)",
        explanation: isFrench
          ? "Remplacer les tics de langage par une brève respiration silencieuse ou un mot de liaison."
          : `تکرار تکیه‌کلام صوتی «${filler}» امتیاز روانی کلام را کسر می‌کند؛ به جای آن از سکوت کوتاه یا کانکتورهای جمله‌سازی استفاده کنید.`,
        category: "filler_words",
      });
    });
  }

  // 2. Basic grammatical heuristics
  if (!isFrench && /\b(I has|he have|she do)\b/i.test(transcript)) {
    const match = transcript.match(/\b(I has|he have|she do)\b/i);
    if (match) {
      speech_errors.push({
        phrase: match[0],
        correction: match[0].toLowerCase().includes("has") ? "I have" : "he has",
        explanation: "ناهماهنگی فاعل و فعل مفرد/جمع در ادای سریع جمله.",
        category: "grammar",
      });
    }
  }

  // Calculate rubric subscores
  const subScoresMap: Record<string, number> = {};
  const subScores: SpeakingSubScoreItem[] = [];

  rubric.criteria.forEach((crit) => {
    let ratio = 0.78;
    if (wordCount < 30) ratio = 0.45;
    else if (wordCount < 60) ratio = 0.65;
    else if (wpm_status === "optimal" && pauseCount <= 1) ratio = 0.88;

    if (crit.id === "oral_fluency" || crit.id === "aisance_oral") {
      if (pauseCount > 2) ratio = Math.max(0.4, ratio - 0.2);
    }

    const assignedScore = Math.max(1, Math.round(crit.maxScore * ratio * 10) / 10);
    subScoresMap[crit.id] = assignedScore;

    subScores.push({
      criterion: crit.name,
      score: assignedScore,
      max_score: crit.maxScore,
      feedback: isFrench
        ? `Évaluation pour ${crit.name}: niveau fonctionnel satisfaisant avec maîtrise globale.`
        : `عملکرد در بخش ${crit.nameFa}: تسلط کلی مناسب و انتقال منسجم پیام به مخاطب.`,
    });
  });

  const { overallScore, estimatedBenchmark } = rubric.calculateOverall(subScoresMap);

  return {
    overall_score: overallScore,
    max_score: rubric.maxScore,
    estimated_benchmark: estimatedBenchmark,
    fluency_analysis: {
      wpm_status,
      pause_feedback,
      hesitation_notes,
    },
    sub_scores: subScores,
    speech_errors,
    strengths: isFrench
      ? [
          "Bonne spontanéité dans la prise de parole initiale.",
          "Capacité à structurer un message compréhensible du début à la fin.",
        ]
      : [
          "Natural conversational cadence addressing the core context of the prompt.",
          "Good communicative confidence with clear sentence boundaries.",
        ],
    areas_for_improvement: isFrench
      ? [
          "Enrichir les connecteurs d'argumentation pour franchir le palier NCLC 8+.",
          "Veiller à la netteté des liaisons et des terminaisons verbales.",
        ]
      : [
          "Replace hesitation filler sounds with natural pause framing.",
          "Incorporate more advanced idiomatic phrasing to secure CLB 9+.",
        ],
    model_answer_transcript: isFrench
      ? "Bonjour, je vous appelle afin de faire le point sur la situation évoquée dans votre message. À mon sens, la solution la plus efficace consisterait à planifier une rencontre de concertation dès cette semaine. Cela nous permettrait d'examiner chaque option en détail et de prendre une décision équilibrée. N'hésitez pas à me recontacter pour fixer une heure qui vous convienne."
      : "Hello, I am calling regarding the situation mentioned in your prompt. In my view, the most practical approach is to arrange a brief meeting this week so that we can walk through the key priorities together. This will ensure everyone is on the same page while resolving the matter efficiently. Please let me know what time works best for you.",
    is_fallback: true,
  };
}

export async function POST(req: NextRequest) {
  let payload: EvaluateSpeakingPayload;

  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const authHeader = req.headers.get("authorization") || undefined;
  const token = authHeader?.replace(/^Bearer\s+/i, "");

  // Safe normalization of payload fields across different caller conventions
  const rawExam = payload.exam || (payload as any).examType || (payload as any).exam_type || "pte-core";
  const normExam = String(rawExam).toLowerCase().replace(/[\s_]/g, "-");
  const exam = normExam.includes("pte")
    ? "pte-core"
    : normExam.includes("celpip")
    ? "celpip"
    : normExam.includes("tcf")
    ? "tcf-canada"
    : normExam.includes("tef")
    ? "tef-canada"
    : rawExam || "pte-core";

  const transcript = (payload.transcript || (payload as any).transcribedText || "").trim();
  const prompt_text = (
    payload.prompt_text ||
    (payload as any).targetText ||
    (payload as any).promptText ||
    (payload as any).passage ||
    (payload as any).readAloudText ||
    ""
  ).trim();

  // Normalize back onto payload
  payload.exam = exam;
  payload.transcript = transcript;
  payload.prompt_text = prompt_text;
  if ((payload as any).taskType && !payload.task_type) {
    payload.task_type = (payload as any).taskType;
  }

  if (!exam || !transcript) {
    return NextResponse.json(
      { error: "Missing required fields: exam and transcript are required." },
      { status: 400 }
    );
  }

  // 1. Resolve Candidate Identity and Client IP
  let userId = payload.user_id;
  let userEmail: string | null = null;
  // 1. Quota Tracking & Rate Limiting Middleware
  const guard = await checkQuotaGuard(req, {
    explicitUserId: payload.user_id,
    skill: "speaking",
  });

  if (!guard.allowed && guard.response) {
    return guard.response;
  }

  const taskId =
    payload.task_id ||
    payload.task_type ||
    (payload as any).taskId ||
    (payload as any).taskCode ||
    "";
  const rubric = getSpeakingRubricForExam(exam, taskId);
  const isFrench =
    exam.toLowerCase().includes("tcf") || exam.toLowerCase().includes("tef");

  const openRouterKey = process.env.OPENROUTER_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;

  if (!openRouterKey && !geminiKey) {
    const fallback = generateHeuristicSpeakingFallback(payload, rubric);
    fallback.submission_id = await persistSpeakingResult(payload, fallback, authHeader);
    return NextResponse.json(fallback);
  }

  const criteriaSchema = rubric.criteria.map((c) => ({
    criterion: c.name,
    max_score: c.maxScore,
    description: c.description,
  }));

  const systemPrompt = `You are a certified senior official examiner for ${rubric.examName} Speaking tests used for Canadian immigration (IRCC).
Evaluate the candidate's spoken response transcript rigorously according to official ${rubric.examName} assessment guidelines.

Exam: ${rubric.examName}
Scale: ${rubric.scoreScale} (Max score: ${rubric.maxScore})
Optimal Speaking Speed: ${rubric.optimalWpmRange[0]} - ${rubric.optimalWpmRange[1]} WPM
Candidate Speed: ${payload.wpm || 0} WPM
Long Pauses (>2s): ${payload.pause_count || 0}

Official Assessment Criteria:
${JSON.stringify(criteriaSchema, null, 2)}

You must return a STRICT JSON object with this EXACT structure (NO MARKDOWN WRAPPERS):
{
  "overall_score": number, // out of ${rubric.maxScore}
  "estimated_benchmark": string, // e.g. "${isFrench ? "NCLC 8 (B2+)" : "CLB 8.5"}"
  "fluency_analysis": {
    "wpm_status": "optimal" | "too_slow" | "too_fast",
    "pause_feedback": string, // Persian or target language assessment of rhythm & pauses
    "hesitation_notes": string // Actionable tip on hesitation reduction
  },
  "sub_scores": [
    {
      "criterion": string, // Must match one of the official criteria
      "score": number, // Cannot exceed max_score
      "max_score": number,
      "feedback": string // Clear Persian or target language assessment
    }
  ],
  "speech_errors": [
    {
      "phrase": string, // Exact phrase spoken by candidate
      "correction": string, // Natural high-scoring correction
      "explanation": string, // Constructive Persian explanation
      "category": "grammar" | "mispronunciation_guess" | "filler_words"
    }
  ],
  "strengths": [
    string // 2-3 specific positives
  ],
  "areas_for_improvement": [
    string // 2-3 specific high-impact recommendations
  ],
  "model_answer_transcript": string // Flawless Band 9 / NCLC 9+ spoken model response directly answering the prompt
}`;

  const userPrompt = `Task Prompt:\n${prompt_text}\n\nCandidate's Spoken Transcript (${payload.transcript.trim().split(/\s+/).length} words):\n"${transcript}"\n\nAcoustic Metrics:\n- Words Per Minute (WPM): ${payload.wpm || 0}\n- Pauses > 2.0s: ${payload.pause_count || 0}\n- Target Benchmark: ${payload.target_benchmark || "High"}`;

  try {
    let rawText = "";

    let tokensUsed = 650;

    if (openRouterKey) {
      // Use OpenRouter with Smart Model Routing (Comprehensive Evaluation)
      const modelConfig = getModelRoutingConfig("comprehensive");
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openRouterKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://lang-test-app.local",
          "X-Title": "LangTestApp Speaking Evaluator",
        },
        body: JSON.stringify({
          model: modelConfig.model,
          max_tokens: modelConfig.max_tokens, // Strict 1200 max_tokens to prevent runaway costs
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          temperature: modelConfig.temperature,
          response_format: { type: "json_object" },
        }),
      });

      if (!res.ok) {
        throw new Error(`OpenRouter error status: ${res.status}`);
      }

      const data = await res.json();
      rawText = data?.choices?.[0]?.message?.content || "";
      tokensUsed = data?.usage?.total_tokens || estimateTokenUsage(systemPrompt + userPrompt, rawText);
    } else if (geminiKey) {
      // Direct Gemini endpoint
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`;
      const res = await fetch(geminiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
          },
        }),
      });

      if (!res.ok) {
        throw new Error(`Gemini error status: ${res.status}`);
      }

      const data = await res.json();
      rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    }

    // Clean JSON text
    let cleaned = rawText.trim();
    if (cleaned.startsWith("```json")) {
      cleaned = cleaned.replace(/^```json\s*/, "").replace(/```$/, "").trim();
    } else if (cleaned.startsWith("```")) {
      cleaned = cleaned.replace(/^```\s*/, "").replace(/```$/, "").trim();
    }

    const parsed = JSON.parse(cleaned);

    const isReadAloud =
      taskId.toLowerCase().includes("read-aloud") ||
      taskId.toLowerCase().includes("read_aloud") ||
      taskId.toLowerCase() === "ra";

    let sanitizedSubScores = Array.isArray(parsed.sub_scores) ? parsed.sub_scores : [];
    if (isReadAloud) {
      sanitizedSubScores = sanitizedSubScores.filter(
        (s: any) =>
          !s.criterion?.toLowerCase().includes("grammar") &&
          !s.criterion?.toLowerCase().includes("vocab")
      );
    }

    const result: SpeakingEvaluationResponse = {
      overall_score: Number(parsed.overall_score) || 0,
      max_score: rubric.maxScore,
      estimated_benchmark: parsed.estimated_benchmark || "CLB 7",
      fluency_analysis: parsed.fluency_analysis || {
        wpm_status: (payload.wpm || 0) < rubric.optimalWpmRange[0] ? "too_slow" : "optimal",
        pause_feedback: "تحلیل تسلط صوتی محاسبه شد.",
        hesitation_notes: "از مکث‌های طولانی پرهیز کنید.",
      },
      sub_scores: sanitizedSubScores,
      speech_errors: Array.isArray(parsed.speech_errors) ? parsed.speech_errors : [],
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
      areas_for_improvement: Array.isArray(parsed.areas_for_improvement)
        ? parsed.areas_for_improvement
        : [],
      model_answer_transcript: parsed.model_answer_transcript || "",
      is_fallback: false,
    };

    result.submission_id = await persistSpeakingResult(payload, result, authHeader);

    // Record quota consumption and tokens in user_usage_quotas
    await guard.recordSuccess({ tokensUsed });

    return NextResponse.json(result);
  } catch (error: any) {
    console.warn("[evaluate-speaking] AI scoring error, using deterministic fallback:", error);
    const fallback = generateHeuristicSpeakingFallback(payload, rubric);
    fallback.submission_id = await persistSpeakingResult(payload, fallback, authHeader);

    // Record fallback usage in quotas
    await guard.recordSuccess({ tokensUsed: 150 });

    return NextResponse.json(fallback);
  }
}

