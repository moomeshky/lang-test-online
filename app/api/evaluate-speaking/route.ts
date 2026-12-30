import { NextRequest, NextResponse } from "next/server";
import { getSupabaseClient, type UserEssayRecord } from "@/lib/supabase";
import { checkQuotaGuard } from "@/lib/quotaGuard";
import { getModelRoutingConfig, estimateTokenUsage } from "@/lib/modelRouter";

export interface SpeakingDimensionItem {
  score: number;
  maxScore: number;
  commentFa: string;
}

export interface ReadAloudDiffToken {
  word: string;
  status: "correct" | "omitted" | "substituted" | "inserted";
  spokenWord?: string;
}

export interface SpokenErrorItem {
  original_spoken: string;
  natural_correction: string;
  category: "Grammar" | "Vocabulary" | "Fluency" | "Pronunciation";
  explanation_fa: string;
}

export interface SpeakingEvaluationResult {
  overall_score: string;
  numeric_score: number;
  dimension_scores: {
    coherence_fluency: SpeakingDimensionItem;
    vocabulary: SpeakingDimensionItem;
    grammar_range: SpeakingDimensionItem;
    task_fulfillment: SpeakingDimensionItem;
  };
  image_elements_verified?: {
    element: string;
    mentioned: boolean;
    commentFa: string;
  }[];
  read_aloud_diff?: ReadAloudDiffToken[];
  read_aloud_accuracy_percent?: number;
  spoken_errors: SpokenErrorItem[];
  persian_coaching_summary: string;
  native_sample_transcript: string;
}

function computeReadAloudDiff(
  referenceText: string,
  spokenTranscript: string
): { tokens: ReadAloudDiffToken[]; accuracyPercent: number } {
  const cleanWord = (w: string) =>
    w
      .toLowerCase()
      .replace(/[.,!?;:"'()[\]{}—–-]/g, "")
      .trim();

  const refWords = referenceText.trim().split(/\s+/).filter(Boolean);
  const spokenWords = spokenTranscript.trim().split(/\s+/).filter(Boolean);

  const refClean = refWords.map(cleanWord);
  const spkClean = spokenWords.map(cleanWord);

  // LCS matrix for word alignment
  const m = refClean.length;
  const n = spkClean.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array(n + 1).fill(0)
  );

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (refClean[i] && refClean[i] === spkClean[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const tokens: ReadAloudDiffToken[] = [];
  let i = 0;
  let j = 0;
  let matchedCount = 0;

  while (i < m && j < n) {
    if (refClean[i] === spkClean[j]) {
      tokens.push({ word: refWords[i], status: "correct" });
      matchedCount++;
      i++;
      j++;
    } else if (
      i + 1 < m &&
      j + 1 < n &&
      refClean[i + 1] === spkClean[j + 1]
    ) {
      tokens.push({
        word: refWords[i],
        status: "substituted",
        spokenWord: spokenWords[j],
      });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      tokens.push({ word: refWords[i], status: "omitted" });
      i++;
    } else {
      tokens.push({
        word: spokenWords[j],
        status: "inserted",
      });
      j++;
    }
  }

  while (i < m) {
    tokens.push({ word: refWords[i], status: "omitted" });
    i++;
  }
  while (j < n) {
    tokens.push({ word: spokenWords[j], status: "inserted" });
    j++;
  }

  const accuracyPercent =
    m > 0 ? Math.min(100, Math.round((matchedCount / m) * 100)) : 0;

  return { tokens, accuracyPercent };
}

const SPEAKING_SYSTEM_PROMPT = `You are an official, certified Speaking Examiner for CELPIP (CLB 1–12), PTE Core (10–90 Pearson scale), TCF Canada (NCLC /20), and TEF Canada (NCLC /20).
Evaluate the candidate's spoken transcript, speaking telemetry (WPM, duration, filler count), and visual/image key elements if provided.

Grading Rules:
1. Exam-Specific Scale:
   - CELPIP: "overall_score" like "CLB 9", "numeric_score" from 1 to 12, each dimension maxScore = 12.
   - PTE Core: "overall_score" like "84 / 90 (CLB 9)" using official Jan 2026 Speaking CLB thresholds (CLB 10: 89-90, CLB 9: 84-88, CLB 8: 76-83, CLB 7: 68-75, CLB 6: 59-67, CLB 5: 51-58, CLB 4: 42-50, CLB 3: 34-41), "numeric_score" from 10 to 90, each dimension maxScore = 90.
   - TCF / TEF: "overall_score" like "16 / 20 (NCLC 9 - C1)", "numeric_score" from 1 to 20, each dimension maxScore = 20.
2. Telemetry Check:
   - Natural speaking rate is 115–155 WPM. Penalize coherence_fluency if WPM < 75 or if filler words are excessive.
   - Penalize task_fulfillment if durationSeconds is less than 50% of targetSeconds.
3. Image Verification:
   - If imageKeyElements are provided, check which visual elements the candidate described in their transcript and populate "image_elements_verified".
4. Bilingual Output:
   - All "commentFa", "explanation_fa", and "persian_coaching_summary" MUST be written in clear, encouraging, accurate Persian (Farsi).
   - Keep "original_spoken", "natural_correction", and "native_sample_transcript" in the target language (English for CELPIP/PTE, French for TCF/TEF).

Return ONLY a valid JSON object matching this exact schema:
{
  "overall_score": string,
  "numeric_score": number,
  "dimension_scores": {
    "coherence_fluency": { "score": number, "maxScore": number, "commentFa": string },
    "vocabulary": { "score": number, "maxScore": number, "commentFa": string },
    "grammar_range": { "score": number, "maxScore": number, "commentFa": string },
    "task_fulfillment": { "score": number, "maxScore": number, "commentFa": string }
  },
  "image_elements_verified": [
    { "element": string, "mentioned": boolean, "commentFa": string }
  ],
  "spoken_errors": [
    {
      "original_spoken": string,
      "natural_correction": string,
      "category": "Grammar" | "Vocabulary" | "Fluency" | "Pronunciation",
      "explanation_fa": string
    }
  ],
  "persian_coaching_summary": string,
  "native_sample_transcript": string
}`;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      examType = "CELPIP",
      taskType = "Speaking Task",
      promptText = "",
      readAloudText,
      imageKeyElements,
      transcript = "",
      durationSeconds = 0,
      targetSeconds = 60,
      wpm = 0,
      fillerCount = 0,
      timeUtilizationPercent = 0,
      userId = "default_candidate",
    } = body as {
      examType?: string;
      taskType?: string;
      promptText?: string;
      readAloudText?: string;
      imageKeyElements?: string[];
      transcript?: string;
      durationSeconds?: number;
      targetSeconds?: number;
      wpm?: number;
      fillerCount?: number;
      timeUtilizationPercent?: number;
      userId?: string;
    };

    if (!transcript.trim()) {
      return NextResponse.json(
        {
          error:
            "Transcript is empty. Please record your voice or type your spoken response before requesting AI evaluation.",
        },
        { status: 400 }
      );
    }

    // 1. Quota Tracking & Rate Limiting Guard
    const guard = await checkQuotaGuard(request, {
      explicitUserId: userId !== "default_candidate" ? userId : undefined,
      skill: "speaking",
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

    const userPrompt = `Exam: ${examType}
Task Type: ${taskType}
Prompt: ${promptText}
${readAloudText ? `Original Read Aloud Text: ${readAloudText}\n` : ""}${
      imageKeyElements && imageKeyElements.length > 0
        ? `Image Key Elements to Verify:\n- ${imageKeyElements.join("\n- ")}\n`
        : ""
    }
Speech Telemetry:
- Recording Duration: ${durationSeconds}s / Target: ${targetSeconds}s (${timeUtilizationPercent}% utilization)
- Speaking Rate: ${wpm} WPM
- Detected Filler/Hesitation Count: ${fillerCount}

Candidate's Spoken Transcript:
${transcript}`;

    // 2. Smart Model Routing (Comprehensive Evaluation)
    const modelConfig = getModelRoutingConfig("comprehensive");

    const openRouterResponse = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: modelConfig.model,
          max_tokens: modelConfig.max_tokens, // Strict 1200 max_tokens to prevent runaway costs
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: SPEAKING_SYSTEM_PROMPT },
            { role: "user", content: userPrompt },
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
        { error: "Received an empty response from the AI speaking examiner." },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawContent) as SpeakingEvaluationResult;

    // Attach deterministic word-by-word diff if PTE Read Aloud
    if (readAloudText) {
      const diff = computeReadAloudDiff(readAloudText, transcript);
      parsed.read_aloud_diff = diff.tokens;
      parsed.read_aloud_accuracy_percent = diff.accuracyPercent;
    }

    // Save speaking submission to Supabase `user_essays` table
    const supabase = getSupabaseClient();
    if (supabase) {
      try {
        const wordCount = transcript.trim().split(/\s+/).filter(Boolean).length;
        const essayRow: UserEssayRecord = {
          user_id: userId,
          exam_type: examType,
          task_title: `[Speaking] ${taskType}`,
          user_response: transcript,
          word_count: wordCount,
          score: parsed.numeric_score || 0,
          dimension_scores: {
            coherence_fluency:
              parsed.dimension_scores?.coherence_fluency?.score || 0,
            vocabulary: parsed.dimension_scores?.vocabulary?.score || 0,
            grammar_range: parsed.dimension_scores?.grammar_range?.score || 0,
            task_fulfillment:
              parsed.dimension_scores?.task_fulfillment?.score || 0,
            wpm,
            duration_seconds: durationSeconds,
          },
          corrections: (parsed.spoken_errors || []).map((err) => ({
            original: err.original_spoken,
            corrected: err.natural_correction,
            explanation: err.explanation_fa,
            type: err.category,
          })),
        };

        await supabase.from("user_essays").insert([essayRow]);
      } catch (dbErr) {
        console.warn("Supabase speaking submission save warning:", dbErr);
      }
    }

    // Record quota and tokens in user_usage_quotas
    const tokensUsed = completion?.usage?.total_tokens || estimateTokenUsage(SPEAKING_SYSTEM_PROMPT + userPrompt, rawContent);
    await guard.recordSuccess({ tokensUsed });

    return NextResponse.json(parsed);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unexpected server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

