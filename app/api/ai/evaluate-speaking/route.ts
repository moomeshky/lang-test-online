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
  exam: string;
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
          const {
            data: { user },
          } = await supabase.auth.getUser(token);
          if (user?.id) userId = user.id;
        }
      } catch {}
    }

    if (!userId) return null;

    const saveRes = await savePracticeSubmission(
      {
        user_id: userId,
        exam: payload.exam,
        skill: "speaking",
        task_id: payload.task_id ? payload.task_id : "speaking_task",
        question_id: payload.question_id ? payload.question_id : "speaking_task",
        prompt_text: payload.prompt_text,
        user_response_text: payload.transcript,
        audio_url: payload.audio_url ? payload.audio_url : null,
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

    return saveRes.success ? (saveRes.id ? saveRes.id : null) : null;
  } catch (err) {
    console.warn("[Evaluate Speaking] Auto-save error:", err);
    return null;
  }
}

const NUMBER_PATTERNS: Record<string, string[][]> = {
  "1%": [["1%"], ["1", "percent"], ["one", "percent"], ["onepercent"]],
  "2%": [["2%"], ["2", "percent"], ["two", "percent"]],
  "5%": [["5%"], ["5", "percent"], ["five", "percent"]],
  "10%": [["10%"], ["10", "percent"], ["ten", "percent"]],
  "50%": [["50%"], ["50", "percent"], ["fifty", "percent"]],
  "100%": [["100%"], ["100", "percent"], ["one", "hundred", "percent"]],
  "1": [["1"], ["one"]],
  "2": [["2"], ["two"]],
  "3": [["3"], ["three"]],
  "4": [["4"], ["four"]],
  "5": [["5"], ["five"]],
  "10": [["10"], ["ten"]],
};

function cleanToken(w: string): string {
  return w
    .replace(/[’‘`´]/g, "'")
    .toLowerCase()
    .replace(/[^a-z0-9%']/gi, "");
}

function matchTargetSliceServer(
  rawTargetWord: string,
  spokenCleanSlice: string[]
): number {
  if (spokenCleanSlice.length === 0) return 0;
  const cleanT = cleanToken(rawTargetWord);
  const firstSpoken = spokenCleanSlice[0];

  if (cleanT === firstSpoken) return 1;

  const numPatterns = NUMBER_PATTERNS[cleanT];
  if (numPatterns) {
    for (const pattern of numPatterns) {
      if (spokenCleanSlice.length >= pattern.length) {
        if (pattern.every((p, idx) => spokenCleanSlice[idx] === p)) {
          return pattern.length;
        }
      }
    }
  }

  const hasHyphen = [
    rawTargetWord.includes("-"),
    rawTargetWord.includes("–"),
  ].some(Boolean);

  if (hasHyphen) {
    const parts = rawTargetWord
      .split(/[-–]+/)
      .map(cleanToken)
      .filter(Boolean);
    if (parts.length > 1 && spokenCleanSlice.length >= parts.length) {
      if (parts.every((part, idx) => spokenCleanSlice[idx] === part)) {
        return parts.length;
      }
    }
    const joined = parts.join("");
    if (joined && joined === firstSpoken) return 1;
  }

  if (
    spokenCleanSlice.length >= 2 &&
    cleanT === spokenCleanSlice[0] + spokenCleanSlice[1]
  ) {
    return 2;
  }

  return 0;
}

export interface DiscrepancyReport {
  matchRatio: number;
  substitutions: { expected: string; actual: string }[];
  omittedWords: string[];
  impreciseWords: { expected: string; actual: string }[];
}

function analyzeSpeechDiscrepancies(
  targetText: string,
  spokenText: string
): DiscrepancyReport {
  const targetRaw = targetText.trim().split(/\s+/).filter(Boolean);
  const spokenRaw = spokenText.trim().split(/\s+/).filter(Boolean);
  const spokenClean = spokenRaw.map(cleanToken);

  if (targetRaw.length === 0) {
    return {
      matchRatio: 1,
      substitutions: [],
      omittedWords: [],
      impreciseWords: [],
    };
  }

  let matchedCount = 0;
  const substitutions: { expected: string; actual: string }[] = [];
  const omittedWords: string[] = [];
  const impreciseWords: { expected: string; actual: string }[] = [];

  let sIdx = 0;

  for (let tIdx = 0; tIdx < targetRaw.length; tIdx++) {
    const rawT = targetRaw[tIdx];
    const cleanT = cleanToken(rawT);

    if (!cleanT) {
      matchedCount++;
      continue;
    }

    let foundExact = false;
    let foundImprecise = false;

    for (
      let offset = 0;
      offset <= 3 && sIdx + offset < spokenRaw.length;
      offset++
    ) {
      const consumed = matchTargetSliceServer(
        rawT,
        spokenClean.slice(sIdx + offset)
      );
      if (consumed > 0) {
        matchedCount++;
        sIdx = sIdx + offset + consumed;
        foundExact = true;
        break;
      }

      const rawS = spokenRaw[sIdx + offset];
      const cleanS = spokenClean[sIdx + offset];

      const stripPossessiveT = cleanT.replace(/'s$\vert{}s$|ed$\vert{}ing$/i, "");
      const stripPossessiveS = cleanS.replace(/'s$\vert{}s$|ed$\vert{}ing$/i, "");
      if (
        stripPossessiveT.length >= 3 &&
        stripPossessiveT === stripPossessiveS &&
        cleanT !== cleanS
      ) {
        matchedCount += 0.5;
        impreciseWords.push({
          expected: rawT.replace(/[.,;!?]/g, ""),
          actual: rawS.replace(/[.,;!?]/g, ""),
        });
        sIdx = sIdx + offset + 1;
        foundImprecise = true;
        break;
      }
    }

    if (!foundExact && !foundImprecise) {
      const nextRawTarget =
        tIdx + 1 < targetRaw.length ? targetRaw[tIdx + 1] : "";
      const currentSpokenRaw = sIdx < spokenRaw.length ? spokenRaw[sIdx] : "";

      if (
        currentSpokenRaw &&
        nextRawTarget &&
        sIdx + 1 < spokenClean.length &&
        matchTargetSliceServer(nextRawTarget, spokenClean.slice(sIdx + 1)) > 0
      ) {
        substitutions.push({
          expected: rawT.replace(/[.,;!?]/g, ""),
          actual: currentSpokenRaw.replace(/[.,;!?]/g, ""),
        });
        sIdx++;
      } else {
        omittedWords.push(rawT.replace(/[.,;!?]/g, ""));
      }
    }
  }

  return {
    matchRatio: Math.max(0, Math.min(1, matchedCount / targetRaw.length)),
    substitutions,
    omittedWords,
    impreciseWords,
  };
}

function generateHeuristicSpeakingFallback(
  payload: EvaluateSpeakingPayload,
  rubric: ExamSpeakingRubricDefinition,
  isReadAloudOrRepeat: boolean
): SpeakingEvaluationResponse {
  const transcript = (payload.transcript ? payload.transcript : "").trim();
  const words = transcript.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const wpm =
    payload.wpm && payload.wpm > 0 ? payload.wpm : Math.round(wordCount * 1.8);
  const pauseCount = payload.pause_count ? payload.pause_count : 0;
  const isPte = payload.exam.toLowerCase().includes("pte");

  const report = isReadAloudOrRepeat
    ? analyzeSpeechDiscrepancies(payload.prompt_text, transcript)
    : {
        matchRatio: Math.min(1, wordCount / 40),
        substitutions: [],
        omittedWords: [],
        impreciseWords: [],
      };

  let wpm_status: "optimal" | "too_slow" | "too_fast" = "optimal";
  if (wpm < rubric.optimalWpmRange[0]) wpm_status = "too_slow";
  else if (wpm > rubric.optimalWpmRange[1]) wpm_status = "too_fast";

  const speech_errors: SpeechErrorItem[] = [
    ...report.substitutions.map((sub) => ({
      phrase: sub.actual,
      correction: sub.expected,
      explanation: `خطای جایگزینی کلمه: در متن اصلی عبارت «${sub.expected}» وجود دارد اما در صدای شما «${sub.actual}» تلفظ و شنیده شده است.`,
      category: "mispronunciation_guess" as const,
    })),
    ...report.impreciseWords.map((imp) => ({
      phrase: imp.actual,
      correction: imp.expected,
      explanation: `تلفظ ناقص پسوند: واژه «${imp.expected}» بدون ادای کامل صدای انتهایی به صورت «${imp.actual}» ادا شده است.`,
      category: "mispronunciation_guess" as const,
    })),
    ...report.omittedWords.slice(0, 4).map((om) => ({
      phrase: om,
      correction: om,
      explanation: `واژه «${om}» در روخوانی شما جا افتاده یا غیرقابل تشخیص ادا شده است.`,
      category: "mispronunciation_guess" as const,
    })),
  ];

  const errorPenalty =
    report.substitutions.length * 6 +
    report.omittedWords.length * 5 +
    report.impreciseWords.length * 3;

  const contentScore90 = Math.max(
    10,
    Math.min(90, Math.round(report.matchRatio * 90) - errorPenalty)
  );
  const fluencyScore90 = Math.max(
    10,
    Math.min(
      90,
      Math.round(
        (wpm_status === "optimal" ? 84 : 74) - Math.min(30, pauseCount * 8)
      )
    )
  );
  const pronScore90 = Math.max(
    10,
    Math.min(
      90,
      Math.round(
        contentScore90 * 0.6 +
          fluencyScore90 * 0.4 -
          report.substitutions.length * 4
      )
    )
  );

  if (isPte) {
    const overall90 = Math.round(
      contentScore90 * 0.4 + pronScore90 * 0.3 + fluencyScore90 * 0.3
    );
    const clb =
      overall90 >= 84
        ? "CLB 9 (PTE 84+)"
        : overall90 >= 76
        ? "CLB 8 (PTE 76+)"
        : overall90 >= 65
        ? "CLB 7 (PTE 65+)"
        : "CLB 6";

    const subDetailsFa =
      report.substitutions.length > 0
        ? `خطای جایگزینی در ادای ${report.substitutions
            .map((s) => `«${s.expected}» (شنیده‌شده: "${s.actual}")`)
            .join("، ")} باعث کسر امتیاز محتوا و تلفظ شد.`
        : report.omittedWords.length > 0
        ? `جا افتادن یا عدم وضوح کلمات ${report.omittedWords
            .slice(0, 3)
            .join(", ")} باعث کسر نمره شد.`
        : "تمام کلمات متن اصلی با دقت بالا خوانده شده‌اند.";

    const hasPronIssues = [
      report.substitutions.length > 0,
      report.impreciseWords.length > 0,
    ].some(Boolean);

    return {
      overall_score: overall90,
      max_score: 90,
      estimated_benchmark: clb,
      fluency_analysis: {
        wpm_status,
        pause_feedback:
          pauseCount === 0
            ? "پیوستگی عالی بدون مکث غیرطبیعی."
            : `${pauseCount} مکث بیش از حد مجاز ثبت شد.`,
        hesitation_notes:
          wpm_status === "optimal"
            ? "سرعت گفتار در محدوده استاندارد پیرسون قرار دارد."
            : "سرعت روخوانی را به بازه ۱۱۰ تا ۱۴۰ کلمه در دقیقه نزدیک کنید.",
      },
      sub_scores: [
        {
          criterion: "Content",
          score: contentScore90,
          max_score: 90,
          feedback: subDetailsFa,
        },
        {
          criterion: "Pronunciation",
          score: pronScore90,
          max_score: 90,
          feedback: hasPronIssues
            ? `نیاز به اصلاح تلفظ در موارد مشخص‌شده: ${[
                ...report.substitutions.map(
                  (s) => `${s.expected} به جای ${s.actual}` ), ...report.impreciseWords.map( (i) => `ادای کامل پسوند در ${i.expected}`
                ),
              ].join(" ، ")}`
            : "تلفظ و استرس کلمات واضح و قابل فهم است.",
        },
        {
          criterion: "Oral Fluency",
          score: fluencyScore90,
          max_score: 90,
          feedback:
            fluencyScore90 >= 75
              ? `ریتم کلام روان و پیوسته است (سرعت: ${wpm} کلمه/دقیقه، بدون مکث طولانی).`
              : `سرعت ${wpm} کلمه بر دقیقه و ${pauseCount} مکث باعث افت نمره روانی کلام شده است.`,
        },
      ],
      speech_errors,
      strengths: [
        pauseCount === 0
          ? "حفظ پیوستگی کلام از ابتدا تا انتهای پاراگراف بدون مکث‌های بالای ۲ ثانیه."
          : "تلاش خوب برای حفظ ریتم جمله.",
        report.matchRatio >= 0.85
          ? "تلفظ صحیح و واضح اکثر واژگان آکادمیک متن."
          : "پوشش بخش اصلی متن سوال در زمان مقرر.",
      ],
      areas_for_improvement: [
        ...(report.substitutions.length > 0
          ? report.substitutions.map(
              (s) =>
                `دقت در خواندن اعداد و نمادها: شما به جای «${s.expected}» کلمه «${s.actual}» را ادا کرده‌اید (مثلاً 1% باید "one percent" خوانده شود نه "first").`
            )
          : []),
        ...(report.impreciseWords.length > 0
          ? report.impreciseWords.map(
              (i) =>
                `ادای واضح صدای انتهایی و مالکیت ('s): واژه «${i.expected}» در صدای شما «${i.actual}» شنیده شده است.`
            )
          : []),
        wpm < 110
          ? `سرعت گفتار شما (${wpm} کلمه/دقیقه) کمی پایین‌تر از بازه طلایی ۱۱۰ تا ۱۵۰ کلمه در دقیقه است.`
          : "حفظ تکیه صوتی (Word Stress) روی کلمات کلیدی چندسیلابی.",
      ].slice(0, 3),
      model_answer_transcript: payload.prompt_text,
      is_fallback: true,
    };
  }

  const subScoresMap: Record<string, number> = {};
  const subScores: SpeakingSubScoreItem[] = rubric.criteria.map((crit) => {
    const score = Math.round(crit.maxScore * 0.75);
    subScoresMap[crit.id] = score;
    return {
      criterion: crit.name,
      score,
      max_score: crit.maxScore,
      feedback: `عملکرد قابل قبول در بخش ${crit.nameFa}.`,
    };
  });
  const { overallScore, estimatedBenchmark } =
    rubric.calculateOverall(subScoresMap);

  return {
    overall_score: overallScore,
    max_score: rubric.maxScore,
    estimated_benchmark: estimatedBenchmark,
    fluency_analysis: {
      wpm_status,
      pause_feedback: "بررسی سرعت و مکث‌ها انجام شد.",
      hesitation_notes: "ریتم کلام خود را یکنواخت نگه دارید.",
    },
    sub_scores: subScores,
    speech_errors,
    strengths: ["پوشش موضوع اصلی سوال."],
    areas_for_improvement: ["کاهش مکث‌ها و افزایش دقت تلفظ."],
    model_answer_transcript: payload.prompt_text,
    is_fallback: true,
  };
}

export async function POST(req: NextRequest) {
  let payload: EvaluateSpeakingPayload;

  try {
    payload = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const authHeader = req.headers.get("authorization")
    ? (req.headers.get("authorization") as string)
    : undefined;

  const rawPayload = payload as unknown as Record<string, unknown>;
  const rawExam = payload.exam
    ? payload.exam
    : rawPayload.examType
    ? String(rawPayload.examType)
    : "pte-core";
  const normExam = String(rawExam).toLowerCase().replace(/[\s_]/g, "-");
  const exam = normExam.includes("pte")
    ? "pte-core"
    : normExam.includes("celpip")
    ? "celpip"
    : normExam.includes("tcf")
    ? "tcf-canada"
    : normExam.includes("tef")
    ? "tef-canada"
    : "pte-core";

  const transcript = (
    payload.transcript
      ? payload.transcript
      : (rawPayload.transcribedText as string)
      ? (rawPayload.transcribedText as string)
      : ""
  ).trim();

  const prompt_text = (
    payload.prompt_text
      ? payload.prompt_text
      : (rawPayload.targetText as string)
      ? (rawPayload.targetText as string)
      : ""
  ).trim();

  payload.exam = exam;
  payload.transcript = transcript;
  payload.prompt_text = prompt_text;

  if (!exam ? true : !transcript) {
    return NextResponse.json(
      { error: "متن صدای ضبط‌شده یافت نشد. لطفاً مجدداً صدای خود را ضبط کنید." },
      { status: 400 }
    );
  }

  const guard = await checkQuotaGuard(req, {
    explicitUserId: payload.user_id,
    skill: "speaking",
  });

  if (!guard.allowed && guard.response) {
    return guard.response;
  }

  const taskId = payload.task_id
    ? payload.task_id
    : payload.task_type
    ? payload.task_type
    : "";
  const lowerTask = taskId.toLowerCase();
  const isReadAloudOrRepeat = [
    lowerTask.includes("read"),
    lowerTask.includes("repeat"),
    lowerTask === "ra",
    lowerTask === "rs",
  ].some(Boolean);

  const rubric = getSpeakingRubricForExam(exam, taskId);
  const isPte = exam === "pte-core";

  const openRouterKey = process.env.OPENROUTER_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;

  if (!openRouterKey && !geminiKey) {
    const fallback = generateHeuristicSpeakingFallback(
      payload,
      rubric,
      isReadAloudOrRepeat
    );
    fallback.submission_id = await persistSpeakingResult(
      payload,
      fallback,
      authHeader
    );
    return NextResponse.json(fallback);
  }

  const report = isReadAloudOrRepeat
    ? analyzeSpeechDiscrepancies(prompt_text, transcript)
    : {
        matchRatio: 1,
        substitutions: [],
        omittedWords: [],
        impreciseWords: [],
      };

  const substitutionsSummary =
    report.substitutions.length > 0
      ? report.substitutions
          .map((s) => `Expected "${s.expected}" but candidate said "${s.actual}"`)
          .join("; ")
      : "None";

  const impreciseSummary =
    report.impreciseWords.length > 0
      ? report.impreciseWords
          .map((i) => `Expected "${i.expected}" but heard "${i.actual}"`)
          .join("; ")
      : "None";

  const omittedSummary =
    report.omittedWords.length > 0 ? report.omittedWords.join(", ") : "None";

  const systemPrompt = isPte
    ? `You are a strict official Pearson PTE Core automated scoring engine (APEUni V2e algorithm).
Compare the Target Passage against the Candidate Spoken Transcript word-by-word and score on the 0-90 scale.

Task Type: ${taskId}
Target Passage: "${prompt_text}"
Candidate Spoken Transcript: "${transcript}"

AUTOMATIC ACOUSTIC DIFF ANALYSIS (CRITICAL EVIDENCE):
- Exact Word Match Ratio: ${Math.round(report.matchRatio * 100)}%
- Word Substitutions / Misread Words: ${substitutionsSummary}
- Imprecise Suffix / Stress Words: ${impreciseSummary}
- Omitted / Skipped Words: ${omittedSummary}
- Speaking Speed: ${payload.wpm ? payload.wpm : 0} WPM (Optimal range: 110-150 WPM)
- Long Pauses (>2s): ${payload.pause_count ? payload.pause_count : 0}

STRICT SCORING & FEEDBACK RULES:
1. NEVER give 90/90 for Content if there are ANY Word Substitutions, Omitted Words, or Imprecise Words! Deduct 5 to 8 points from Content and Pronunciation for EVERY substitution (for example, if the text says "1%" and the user said "first", you MUST deduct points and explicitly mention in Persian that "1%" must be read as "one percent", not "first"!).
2. Do NOT penalize hyphenated compound words like "first-class" if they appear as "first class" in the transcript, and do NOT penalize "Liverpool's" if it is present. Only penalize items explicitly listed in Word Substitutions, Imprecise Words, or Omitted Words above.
3. In "sub_scores" (Content, Pronunciation, Oral Fluency) and "areas_for_improvement", explicitly quote the exact misread/substituted words from the AUTOMATIC ACOUSTIC DIFF ANALYSIS above.
4. Write all feedback strings in clear, natural, professional PERSIAN (فارسی).

Return ONLY a valid JSON object matching this exact schema:
{
  "overall_score": number,
  "estimated_benchmark": string,
  "fluency_analysis": {
    "wpm_status": "optimal" | "too_slow" | "too_fast",
    "pause_feedback": string,
    "hesitation_notes": string
  },
  "sub_scores": [
    { "criterion": "Content", "score": number, "max_score": 90, "feedback": string },
    { "criterion": "Pronunciation", "score": number, "max_score": 90, "feedback": string },
    { "criterion": "Oral Fluency", "score": number, "max_score": 90, "feedback": string }
  ],
  "speech_errors": [
    {
      "phrase": string,
      "correction": string,
      "explanation": string,
      "category": "mispronunciation_guess" | "filler_words" | "grammar"
    }
  ],
  "strengths": [string, string],
  "areas_for_improvement": [string, string],
  "model_answer_transcript": string
}`
    : `You are an official examiner for ${rubric.examName}. Return strict JSON with overall_score (max ${rubric.maxScore}), estimated_benchmark, fluency_analysis, sub_scores, speech_errors, strengths, areas_for_improvement, and model_answer_transcript. Write feedback in Persian.`;

  const userPrompt = `Target Prompt:\n"${prompt_text}"\n\nCandidate Spoken Transcript:\n"${transcript}"\n\nDetected Substitutions: ${substitutionsSummary}\nImprecise Words: ${impreciseSummary}\nOmitted Words: ${omittedSummary}\nWPM: ${
    payload.wpm ? payload.wpm : 0
  }, Pauses: ${payload.pause_count ? payload.pause_count : 0}`;

  try {
    let rawText = "";
    let tokensUsed = 650;

    if (openRouterKey) {
      const modelConfig = getModelRoutingConfig("comprehensive");
      const activeModel =
        modelConfig.model && !modelConfig.model.includes("2.0-flash-001")
          ? modelConfig.model
          : "openai/gpt-4o-mini";

      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openRouterKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://lang-test-app.local",
          "X-Title": "LangTestApp Speaking Evaluator",
        },
        body: JSON.stringify({
          model: activeModel,
          max_tokens: 1500,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          temperature: 0.1,
          response_format: { type: "json_object" },
        }),
      });

      if (!res.ok) {
        throw new Error(`OpenRouter error: ${res.status}`);
      }

      const data = await res.json();
      rawText = data?.choices?.[0]?.message?.content
        ? data.choices[0].message.content
        : "";
      tokensUsed = data?.usage?.total_tokens
        ? data.usage.total_tokens
        : estimateTokenUsage(systemPrompt + userPrompt, rawText);
    } else if (geminiKey) {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`;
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
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      });

      if (!res.ok) {
        throw new Error(`Gemini error: ${res.status}`);
      }

      const data = await res.json();
      rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text
        ? data.candidates[0].content.parts[0].text
        : "";
    }

    const cleaned = rawText
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/, "")
      .trim();

    const parsed = JSON.parse(cleaned);

    const aiErrors: SpeechErrorItem[] = Array.isArray(parsed.speech_errors)
      ? parsed.speech_errors
      : [];

    report.substitutions.forEach((sub) => {
      const matchesExpected = aiErrors.some((e) =>
        e.correction?.toLowerCase().includes(sub.expected.toLowerCase())
      );
      const matchesActual = aiErrors.some((e) =>
        e.phrase?.toLowerCase().includes(sub.actual.toLowerCase())
      );
      if (!matchesExpected && !matchesActual) {
        aiErrors.unshift({
          phrase: sub.actual,
          correction: sub.expected,
          explanation: `در متن اصلی «${sub.expected}» بوده اما در صدای شما «${sub.actual}» ادا شده است.`,
          category: "mispronunciation_guess",
        });
      }
    });

    const result: SpeakingEvaluationResponse = {
      overall_score: Number(parsed.overall_score)
        ? Number(parsed.overall_score)
        : 65,
      max_score: isPte ? 90 : rubric.maxScore,
      estimated_benchmark: parsed.estimated_benchmark
        ? parsed.estimated_benchmark
        : "CLB 7",
      fluency_analysis: parsed.fluency_analysis
        ? parsed.fluency_analysis
        : {
            wpm_status: "optimal",
            pause_feedback: "تحلیل روانی کلام انجام شد.",
            hesitation_notes: "از مکث‌های طولانی پرهیز کنید.",
          },
      sub_scores: Array.isArray(parsed.sub_scores) ? parsed.sub_scores : [],
      speech_errors: aiErrors,
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
      areas_for_improvement: Array.isArray(parsed.areas_for_improvement)
        ? parsed.areas_for_improvement
        : [],
      model_answer_transcript: parsed.model_answer_transcript
        ? parsed.model_answer_transcript
        : prompt_text,
      is_fallback: false,
    };

    result.submission_id = await persistSpeakingResult(
      payload,
      result,
      authHeader
    );
    await guard.recordSuccess({ tokensUsed });

    return NextResponse.json(result);
  } catch (error: unknown) {
    console.warn("[evaluate-speaking] Using fallback evaluator:", error);
    const fallback = generateHeuristicSpeakingFallback(
      payload,
      rubric,
      isReadAloudOrRepeat
    );
    fallback.submission_id = await persistSpeakingResult(
      payload,
      fallback,
      authHeader
    );
    await guard.recordSuccess({ tokensUsed: 150 });
    return NextResponse.json(fallback);
  }
}