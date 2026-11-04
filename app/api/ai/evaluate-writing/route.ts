import { NextRequest, NextResponse } from "next/server";
import { getRubricForExam } from "@/lib/scoring/rubrics";
import { getSupabaseServerClient } from "@/lib/supabase";
import { savePracticeSubmission } from "@/lib/submissionsRepo";
import { checkQuotaGuard } from "@/lib/quotaGuard";
import { getModelRoutingConfig, estimateTokenUsage } from "@/lib/modelRouter";

export interface EvaluateWritingPayload {
  exam: string; // "pte-core" | "celpip" | "tcf-canada" | "tef-canada"
  question_id?: string;
  task_id?: string;
  task_type?: string;
  prompt_text: string;
  user_response: string;
  time_spent?: number; // seconds
  user_id?: string;
}

export interface InLineCorrection {
  original: string;
  corrected: string;
  explanation: string;
  type: "grammar" | "vocab" | "spelling" | "punctuation";
}

export interface SubScoreItem {
  criterion: string;
  criterion_id?: string;
  score: number;
  max_score: number;
  feedback: string;
}

export interface WritingEvaluationResponse {
  overall_score: number;
  max_score: number;
  estimated_clb_or_nclb: string;
  sub_scores: SubScoreItem[];
  strengths: string[];
  weaknesses: string[];
  in_line_corrections: InLineCorrection[];
  model_rewrite_clb9: string;
  notes?: string;
  is_fallback?: boolean;
  submission_id?: string | null;
}

/**
 * Persists writing evaluation to practice_submissions.
 */
async function persistWritingResult(
  payload: EvaluateWritingPayload,
  result: WritingEvaluationResponse,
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
        skill: "writing",
        task_id: payload.task_id || payload.task_type || "writing_task",
        question_id: payload.question_id || payload.task_id || "writing_task",
        prompt_text: payload.prompt_text,
        user_response_text: payload.user_response,
        overall_score: result.overall_score,
        benchmark_level: result.estimated_clb_or_nclb,
        sub_scores: result.sub_scores,
        feedback_data: {
          question_id: payload.question_id,
          strengths: result.strengths,
          weaknesses: result.weaknesses,
          in_line_corrections: result.in_line_corrections,
          model_rewrite: result.model_rewrite_clb9,
          notes: result.notes,
          is_fallback: result.is_fallback,
        },
      },
      token
    );

    return saveRes.success ? (saveRes.id || null) : null;
  } catch (err) {
    console.warn("[Evaluate Writing] Auto-save error:", err);
    return null;
  }
}

/**
 * Deterministic heuristic evaluation fallback when API is unavailable or rate-limited.
 */
function generateHeuristicFallback(
  payload: EvaluateWritingPayload,
  rubric: ReturnType<typeof getRubricForExam>
): WritingEvaluationResponse {
  const text = payload.user_response.trim();
  const words = text.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  const isFrench = payload.exam.toLowerCase().includes("tcf") || payload.exam.toLowerCase().includes("tef");

  // Basic heuristic checks
  const inLineCorrections: InLineCorrection[] = [];

  // Check basic capitalization or punctuation
  if (text.length > 0 && !/^[A-ZÀ-ÖØ-ß]/.test(text)) {
    inLineCorrections.push({
      original: text.slice(0, 15) + "...",
      corrected: text.charAt(0).toUpperCase() + text.slice(1, 15) + "...",
      explanation: isFrench ? "جمله باید با حرف بزرگ شروع شود." : "Sentences must start with a capital letter.",
      type: "punctuation",
    });
  }

  // Check for common contractions in formal writing
  if (!isFrench && /\b(gonna|wanna|can't|don't)\b/i.test(text)) {
    const match = text.match(/\b(gonna|wanna|can't|don't)\b/i);
    if (match) {
      inLineCorrections.push({
        original: match[0],
        corrected: match[0].toLowerCase() === "can't" ? "cannot" : "do not",
        explanation: "در نگارش اداری و رسمی آزمون، استفاده از اشکال مخفف (Contractions) امتیاز کسر می‌کند.",
        type: "vocab",
      });
    }
  }

  // Calculate sub-scores based on length and structure
  const subScoresMap: Record<string, number> = {};
  const subScores: SubScoreItem[] = [];

  rubric.criteria.forEach((crit) => {
    let scoreRatio = 0.75;
    if (wordCount < 40) scoreRatio = 0.45;
    else if (wordCount < 80) scoreRatio = 0.65;
    else if (wordCount >= 100 && wordCount <= 250) scoreRatio = 0.85;

    const assignedScore = Math.max(1, Math.round(crit.maxScore * scoreRatio * 10) / 10);
    subScoresMap[crit.id] = assignedScore;

    subScores.push({
      criterion: crit.name,
      criterion_id: crit.id,
      score: assignedScore,
      max_score: crit.maxScore,
      feedback: isFrench
        ? `Évaluation pour ${crit.name}: bonne maîtrise globale avec des axes d'amélioration syntaxique.`
        : `Performance on ${crit.name}: solid functional control with minor precision improvements recommended.`,
    });
  });

  const { overallScore, estimatedBenchmark } = rubric.calculateOverall(subScoresMap);

  return {
    overall_score: overallScore,
    max_score: rubric.maxScore,
    estimated_clb_or_nclb: estimatedBenchmark,
    sub_scores: subScores,
    strengths: isFrench
      ? [
          "رعایت ساختار کلی متن و درک هدف اصلی سوال",
          "استفاده از جملات با طول مناسب و لحن قابل قبول",
        ]
      : [
          "Clear structure with an identifiable opening and concluding statement.",
          "Adequate task response addressing the primary context of the prompt.",
        ],
    weaknesses: isFrench
      ? [
          "تنوع حروف ربط (connecteurs logiques) می‌تواند برای رسیدن به سطح NCLC 9 غنی‌تر شود.",
          "نیاز به دقت بیشتر در تطابق صفت‌ها و زمان افعال گذشته.",
        ]
      : [
          "Lexical range could be expanded with more sophisticated idiomatic collocations.",
          "Transitions between supporting paragraphs can be smoothed to achieve CLB 9+ readability.",
        ],
    in_line_corrections: inLineCorrections,
    model_rewrite_clb9: isFrench
      ? `Madame, Monsieur,\n\nJe vous adresse la présente afin de solliciter votre bienveillante attention concernant la situation récemment survenue. Compte tenu des éléments exposés dans votre correspondance, il m'apparaît indispensable de prendre les mesures correctives appropriées sans délai.\n\nEn espérant une suite favorable à ma requête, je vous prie d'agréer mes salutations distinguées.\n\nCandidat TCF/TEF`
      : `Dear Sir or Madam,\n\nI am writing to bring your prompt attention to a pressing matter regarding our recent agreement. Given the operational circumstances outlined, taking constructive and immediate steps will ensure the resolution satisfies all parties involved.\n\nThank you for your timely consideration of this matter, and I look forward to hearing your plan of action.\n\nSincerely,\nCandidate`,
    notes: "ارزیابی هوشمند تکمیلی (Heuristic Rubric Evaluation)",
    is_fallback: true,
  };
}

export async function POST(req: NextRequest) {
  let payload: EvaluateWritingPayload;

  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
  }

  const authHeader = req.headers.get("authorization") || undefined;
  const token = authHeader?.replace(/^Bearer\s+/i, "");
  const { exam, prompt_text, user_response } = payload;

  if (!exam || !prompt_text || !user_response?.trim()) {
    return NextResponse.json(
      { error: "Missing required fields: exam, prompt_text, and user_response are required." },
      { status: 400 }
    );
  }

  // 1. Quota Tracking & Rate Limiting Middleware
  const guard = await checkQuotaGuard(req, {
    explicitUserId: payload.user_id,
    skill: "writing",
  });

  if (!guard.allowed && guard.response) {
    return guard.response;
  }

  const rubric = getRubricForExam(exam);
  const isFrench = exam.toLowerCase().includes("tcf") || exam.toLowerCase().includes("tef");

  const apiKey = process.env.OPENROUTER_API_KEY || process.env.GEMINI_API_KEY;

  if (!apiKey) {
    // Graceful deterministic fallback
    const fallback = generateHeuristicFallback(payload, rubric);
    fallback.submission_id = await persistWritingResult(payload, fallback, authHeader);
    return NextResponse.json(fallback);
  }

  // Construct rigorous senior examiner system prompt
  const criteriaJsonSchema = rubric.criteria.map((c) => ({
    criterion: c.name,
    max_score: c.maxScore,
    description: c.description,
  }));

  const systemPrompt = `You are a certified, senior official examiner for ${rubric.examName} writing exams for Canadian Immigration (IRCC).
Evaluate the candidate's writing response with absolute accuracy according to official ${rubric.examName} scoring rubrics.

Exam: ${rubric.examName}
Scoring Scale: ${rubric.scoreScale} (Max score: ${rubric.maxScore})
Target Benchmark: ${isFrench ? "NCLC 4 to NCLC 10+" : "CLB 4 to CLB 10+"}

Official Rubric Criteria:
${JSON.stringify(criteriaJsonSchema, null, 2)}

You must return a STRICT JSON object with this EXACT schema:
{
  "overall_score": number, // out of ${rubric.maxScore}
  "estimated_clb_or_nclb": string, // e.g. "${isFrench ? "NCLC 7" : "CLB 8.5"}"
  "sub_scores": [
    {
      "criterion": string, // Exact name matching one of the official criteria
      "score": number, // Cannot exceed criterion max_score
      "max_score": number,
      "feedback": string // Clear Persian or target language assessment of this criterion
    }
  ],
  "strengths": [
    string // 2-3 specific positives in the candidate's writing
  ],
  "weaknesses": [
    string // 2-3 specific areas needing improvement to reach top tier
  ],
  "in_line_corrections": [
    {
      "original": string, // EXACT substring from candidate's text containing the error
      "corrected": string, // Corrected version
      "explanation": string, // Concise Persian explanation of the grammatical/lexical rule
      "type": "grammar" | "vocab" | "spelling" | "punctuation"
    }
  ],
  "model_rewrite_clb9": string // A natural, flawless, high-scoring CLB 9+ / NCLC 8+ model response answering the EXACT same prompt
}

Guidelines:
1. Be rigorous: high scores (CLB 9+ / NCLC 8+) require complex sentences, natural collocations, zero major grammar breakdowns, and appropriate register.
2. In 'in_line_corrections', ensure 'original' is an exact verbatim phrase from the candidate text.
3. Write explanations and feedback in clear, constructive Persian (Farsi).
4. Return ONLY valid JSON without markdown fences.`;

  const userMessage = `Task Prompt:\n${prompt_text}\n\nCandidate's Response (${payload.user_response.trim().split(/\s+/).length} words):\n${user_response}\n\nTime Spent: ${payload.time_spent || 0} seconds.`;

  try {
    const isDirectGemini = !process.env.OPENROUTER_API_KEY && !!process.env.GEMINI_API_KEY;

    let rawJsonText = "";

    if (isDirectGemini) {
      // Direct Gemini API endpoint
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GEMINI_API_KEY}`;
      const geminiRes = await fetch(geminiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: `${systemPrompt}\n\n${userMessage}` }],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.2,
          },
        }),
      });

      if (!geminiRes.ok) {
        throw new Error(`Gemini API error: ${geminiRes.statusText}`);
      }

      const geminiData = await geminiRes.json();
      rawJsonText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    } else {
      // OpenRouter API endpoint with Smart Model Routing (Comprehensive Evaluation)
      const modelConfig = getModelRoutingConfig("comprehensive");
      const openRouterRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://linguaprep.ai",
          "X-Title": "LinguaPrep AI Writing Evaluator",
        },
        body: JSON.stringify({
          model: modelConfig.model,
          max_tokens: modelConfig.max_tokens, // Strict 1200 max_tokens to prevent runaway costs
          response_format: { type: "json_object" },
          temperature: modelConfig.temperature,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userMessage },
          ],
        }),
      });

      if (!openRouterRes.ok) {
        throw new Error(`OpenRouter API error: ${openRouterRes.statusText}`);
      }

      const orData = await openRouterRes.json();
      rawJsonText = orData?.choices?.[0]?.message?.content || "";
      const tokensReported = orData?.usage?.total_tokens;
      const tokensUsed = tokensReported || estimateTokenUsage(systemPrompt + userMessage, rawJsonText);

      // Increment evaluations count and add tokens used in user_usage_quotas
      await guard.recordSuccess({ tokensUsed });
    }

    // Clean JSON response string
    let parsed: any;
    try {
      const cleaned = rawJsonText.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
      parsed = JSON.parse(cleaned);
    } catch {
      throw new Error("Failed to parse LLM structured output as valid JSON.");
    }

    // Validate and normalize fields
    const result: WritingEvaluationResponse = {
      overall_score: Number(parsed.overall_score) || 7,
      max_score: rubric.maxScore,
      estimated_clb_or_nclb: parsed.estimated_clb_or_nclb || (isFrench ? "NCLC 7" : "CLB 8"),
      sub_scores: Array.isArray(parsed.sub_scores) ? parsed.sub_scores : [],
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
      weaknesses: Array.isArray(parsed.weaknesses) ? parsed.weaknesses : [],
      in_line_corrections: Array.isArray(parsed.in_line_corrections) ? parsed.in_line_corrections : [],
      model_rewrite_clb9: parsed.model_rewrite_clb9 || "",
      is_fallback: false,
    };

    // Save to practice_submissions for history and analytics
    result.submission_id = await persistWritingResult(payload, result, authHeader);

    // Also save to Supabase legacy user_essays asynchronously if server client available
    try {
      const supabase = getSupabaseServerClient();
      if (supabase) {
        const words = user_response.trim().split(/\s+/).filter(Boolean).length;
        await supabase.from("user_essays").insert({
          user_id: payload.user_id || "candidate",
          exam_type: exam,
          task_title: payload.task_type || payload.task_id || "Writing Task",
          user_response,
          word_count: words,
          score: result.overall_score,
          dimension_scores: result.sub_scores.reduce((acc: any, s) => {
            acc[s.criterion] = s.score;
            return acc;
          }, {}),
          corrections: result.in_line_corrections,
        });
      }
    } catch {
      // Ignore background legacy DB logging error
    }

    return NextResponse.json(result);
  } catch (err: unknown) {
    console.warn("[Evaluate Writing API] Falling back to heuristic engine due to:", err);
    const fallback = generateHeuristicFallback(payload, rubric);
    fallback.submission_id = await persistWritingResult(payload, fallback, authHeader);

    // Record fallback usage in quotas
    await guard.recordSuccess({ tokensUsed: 150 });

    return NextResponse.json(fallback);
  }
}

