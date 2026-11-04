import { NextRequest, NextResponse } from "next/server";
import { getSupabaseClient, type UserEssayRecord } from "@/lib/supabase";
import { checkQuotaGuard } from "@/lib/quotaGuard";
import { getModelRoutingConfig, estimateTokenUsage } from "@/lib/modelRouter";

export interface CelpipEvaluationResult {
  overall_clb_score: number;
  dimension_scores: {
    content_coherence: number;
    vocabulary: number;
    readability: number;
    task_fulfillment: number;
  };
  bullet_points_covered: {
    bullet: string;
    covered: boolean;
    comment: string;
  }[];
  corrections: {
    original: string;
    corrected: string;
    explanation: string;
    type: "grammar" | "vocabulary" | "tone";
  }[];
  strengths: string[];
  actionable_tips_for_clb_9_plus: string[];
  rewritten_clb_10_version: string;
}

export interface ParagraphCheckResult {
  estimated_clb: number;
  persian_feedback: string;
  improved_english_paragraph: string;
  key_upgrades: {
    original: string;
    upgraded: string;
    reason_fa: string;
  }[];
}

export interface WorkshopMistakeItem {
  wrong: string;
  correct: string;
  category: "Grammar" | "Spelling" | "Vocabulary" | "Punctuation";
  explanation_fa: string;
}

export interface WorkshopCheckResult {
  estimated_level: string;
  persian_summary: string;
  mistakes: WorkshopMistakeItem[];
  improved_version: string;
}

export interface SubjectScoreCriterion {
  score: number;
  maxScore: number;
  commentFa: string;
}

export interface SubjectScoreErrorItem {
  id: string;
  wrong: string;
  correct: string;
  category: "Grammaire" | "Lexique" | "Orthographe" | "Style";
  explanationFa: string;
}

export interface SubjectScoreResult {
  overallScore: number;
  maxScore: number; // 20 for TCF/TEF, 12 for CELPIP/PTE
  estimatedLevel: string; // e.g., "CLB 9" or "B2 (NCLC 8)"
  criteria: {
    pertinence: SubjectScoreCriterion;
    organisation: SubjectScoreCriterion;
    lexique: SubjectScoreCriterion;
    grammaire: SubjectScoreCriterion;
  };
  errors: SubjectScoreErrorItem[];
  generalFeedbackFa: string;
}

const SYSTEM_PROMPT = `You are an official, strict CELPIP Writing Examiner trained by Paragon Testing Enterprises. Evaluate the user's email response for Task 1 based on the provided prompt and word count.
Strict Grading Rules:
1. Word Count Penalty: Ideal range is 150–200 words. If under 135 or over 220 words, strictly deduct 1 to 2 points from Task Fulfillment.
2. Tone Analysis: Verify if the greeting, sign-off, and body match the required formal/semi-formal/informal tone.
3. Bullet Point Check: Explicitly verify if all 3 tasks in the prompt are completely addressed. Missing even one caps Content/Coherence and Task Fulfillment at CLB 7.
4. CLB 9+ Standard: Only award CLB 9+ for varied complex sentence structures, natural transitions, and near-zero mechanical errors.
5. Bilingual Output Requirement:
   - Write all "explanation" (inside corrections), "comment" (inside bullet_points_covered), "strengths", and "actionable_tips_for_clb_9_plus" in clear, natural, encouraging Persian (Farsi).
   - Keep all "original", "corrected" sentences, and "rewritten_clb_10_version" strictly in English.
Return ONLY a valid JSON object matching the exact requested schema.

Required JSON Schema:
{
  "overall_clb_score": number,
  "dimension_scores": {
    "content_coherence": number,
    "vocabulary": number,
    "readability": number,
    "task_fulfillment": number
  },
  "bullet_points_covered": [
    { "bullet": string, "covered": boolean, "comment": string }
  ],
  "corrections": [
    { "original": string, "corrected": string, "explanation": string, "type": "grammar" | "vocabulary" | "tone" }
  ],
  "strengths": [string],
  "actionable_tips_for_clb_9_plus": [string],
  "rewritten_clb_10_version": string
}`;

const PARAGRAPH_TUTOR_PROMPT = `You are a bilingual CELPIP Writing Tutor (English + Persian). Analyze the user's selected paragraph for CELPIP Writing Task 1.
Provide:
- "estimated_clb": number (1-12)
- "persian_feedback": A concise, clear Persian explanation of the paragraph's tone, structure, and how to elevate it to CLB 9+.
- "improved_english_paragraph": A polished CLB 10 English version of this specific paragraph.
- "key_upgrades": Array of { "original": string (English), "upgraded": string (English), "reason_fa": string (Persian explanation) }.
Return ONLY a valid JSON object.`;

const WORKSHOP_CHECK_PROMPT = `You are an expert bilingual Writing Examiner for CELPIP/PTE (English, CLB 1-12) and TCF/TEF (French, CEFR A1-C2).
Analyze the user's writing text and return ONLY a valid JSON object with the exact schema:
{
  "estimated_level": string (e.g., "CLB 9" for English or "B2 (NCLC 8)" for French),
  "persian_summary": string (Clear, encouraging Persian analysis of strengths, tone, coherence, and structure),
  "mistakes": [
    {
      "wrong": string (exact erroneous phrase from user's text),
      "correct": string (corrected phrase in the target language),
      "category": "Grammar" | "Spelling" | "Vocabulary" | "Punctuation",
      "explanation_fa": string (clear Persian explanation of why it was wrong and the rule)
    }
  ],
  "improved_version": string (A high-scoring CLB 10 / C1 polished rewrite of the text in the same target language)
}`;

const SUBJECT_SCORE_PROMPT = `You are an official CELPIP/PTE and TCF/TEF Writing Examiner.
Evaluate the candidate's response against the provided subject prompt.
If the prompt/response is French (TCF/TEF), grade out of maxScore = 20 (each criterion out of 5) and provide CEFR/NCLC level (e.g. "B2 (NCLC 8)").
If the prompt/response is English (CELPIP/PTE), grade out of maxScore = 12 (each criterion out of 12) and provide CLB level (e.g. "CLB 9").
Write all commentary and explanations in natural Persian (Farsi).
Return ONLY a valid JSON object matching this exact schema:
{
  "overallScore": number,
  "maxScore": number,
  "estimatedLevel": string,
  "criteria": {
    "pertinence": { "score": number, "maxScore": number, "commentFa": string },
    "organisation": { "score": number, "maxScore": number, "commentFa": string },
    "lexique": { "score": number, "maxScore": number, "commentFa": string },
    "grammaire": { "score": number, "maxScore": number, "commentFa": string }
  },
  "errors": [
    {
      "id": string,
      "wrong": string,
      "correct": string,
      "category": "Grammaire" | "Lexique" | "Orthographe" | "Style",
      "explanationFa": string
    }
  ],
  "generalFeedbackFa": string
}`;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      taskPrompt,
      userResponse,
      wordCount,
      mode,
      modelId,
      userId = "default_candidate",
      examType = "CELPIP",
      taskTitle = "CELPIP Writing Task 1: Writing an Email",
    } = body as {
      taskPrompt?: string;
      userResponse?: string;
      wordCount?: number;
      mode?: "full" | "paragraph_check" | "workshop_check" | "subject_score";
      modelId?: string;
      userId?: string;
      examType?: string;
      taskTitle?: string;
    };

    if (!taskPrompt || !userResponse || typeof wordCount !== "number") {
      return NextResponse.json(
        {
          error:
            "Missing required fields: taskPrompt, userResponse, and wordCount are required.",
        },
        { status: 400 }
      );
    }

    // 1. Quota Tracking & Rate Limiting Guard
    const guard = await checkQuotaGuard(request, {
      explicitUserId: userId !== "default_candidate" ? userId : undefined,
      skill: "writing",
    });

    if (!guard.allowed && guard.response) {
      return guard.response;
    }

    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "OPENROUTER_API_KEY is not configured in environment variables (.env.local).",
        },
        { status: 500 }
      );
    }

    const isParagraphCheck = mode === "paragraph_check";
    const isWorkshopCheck = mode === "workshop_check";
    const isSubjectScore = mode === "subject_score";

    const systemPromptToUse = isSubjectScore
      ? SUBJECT_SCORE_PROMPT
      : isWorkshopCheck
        ? WORKSHOP_CHECK_PROMPT
        : isParagraphCheck
          ? PARAGRAPH_TUTOR_PROMPT
          : SYSTEM_PROMPT;

    const userMessage = isSubjectScore
      ? `Subject Prompt:\n${taskPrompt}\n\nWord Count: ${wordCount}\n\nCandidate Response:\n${userResponse}`
      : isWorkshopCheck
        ? `Target Exam Context: ${taskPrompt}\nWord Count: ${wordCount}\n\nCandidate's Text:\n${userResponse}`
        : isParagraphCheck
          ? `Task Context:\n${taskPrompt}\n\nParagraph to Check (${wordCount} words):\n${userResponse}`
          : `Task Prompt:\n${taskPrompt}\n\nCandidate's Word Count: ${wordCount} words\n\nCandidate's Email Response:\n${userResponse}`;

    // 2. Smart Model Routing
    const taskCategory = isParagraphCheck || isWorkshopCheck ? "lightweight" : "comprehensive";
    const modelConfig = getModelRoutingConfig(taskCategory);

    const openRouterResponse = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: modelId || modelConfig.model,
          max_tokens: modelConfig.max_tokens, // Strict 1200 for comprehensive evaluation
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: systemPromptToUse,
            },
            { role: "user", content: userMessage },
          ],
          temperature: modelConfig.temperature,
        }),
      }
    );

    if (!openRouterResponse.ok) {
      const errorData = await openRouterResponse.text();
      return NextResponse.json(
        {
          error: `OpenRouter API error (${openRouterResponse.status}): ${errorData}`,
        },
        { status: openRouterResponse.status }
      );
    }

    const completion = await openRouterResponse.json();
    const rawContent = completion?.choices?.[0]?.message?.content;

    if (!rawContent) {
      return NextResponse.json(
        { error: "Received an empty response from the AI examiner." },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawContent);

    // Automatically save exam submission to Supabase `user_essays` table
    const supabase = getSupabaseClient();
    if (supabase && !isParagraphCheck) {
      try {
        let numericScore = 0;
        let dimensionScores: Record<string, number> = {};
        let normalizedCorrections: UserEssayRecord["corrections"] = [];

        if (isSubjectScore) {
          const s = parsed as SubjectScoreResult;
          numericScore = s.overallScore || 0;
          dimensionScores = {
            pertinence: s.criteria?.pertinence?.score || 0,
            organisation: s.criteria?.organisation?.score || 0,
            lexique: s.criteria?.lexique?.score || 0,
            grammaire: s.criteria?.grammaire?.score || 0,
          };
          normalizedCorrections = (s.errors || []).map((e) => ({
            original: e.wrong,
            corrected: e.correct,
            explanation: e.explanationFa,
            type: e.category,
          }));
        } else if (isWorkshopCheck) {
          const w = parsed as WorkshopCheckResult;
          const matchNum = w.estimated_level?.match(/\d+/);
          numericScore = matchNum ? Number(matchNum[0]) : 8;
          dimensionScores = { overall: numericScore };
          normalizedCorrections = (w.mistakes || []).map((m) => ({
            original: m.wrong,
            corrected: m.correct,
            explanation: m.explanation_fa,
            type: m.category,
          }));
        } else {
          const full = parsed as CelpipEvaluationResult;
          numericScore = full.overall_clb_score || 0;
          dimensionScores = full.dimension_scores || {};
          normalizedCorrections = full.corrections || [];
        }

        const essayRow: UserEssayRecord = {
          user_id: userId,
          exam_type: examType,
          task_title:
            taskTitle || taskPrompt.split("\n")[0].slice(0, 90) || "Writing Task",
          user_response: userResponse,
          word_count: wordCount,
          score: numericScore,
          dimension_scores: dimensionScores,
          corrections: normalizedCorrections,
        };

        await supabase.from("user_essays").insert([essayRow]);
      } catch (dbErr) {
        console.warn("Supabase user_essays insert warning:", dbErr);
      }
    }

    // Increment evaluations and record tokens in user_usage_quotas
    const tokensUsed = completion?.usage?.total_tokens || estimateTokenUsage(systemPromptToUse + userMessage, rawContent);
    await guard.recordSuccess({ tokensUsed });

    return NextResponse.json(parsed);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unexpected server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
