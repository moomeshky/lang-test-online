import { NextRequest, NextResponse } from "next/server";
import { isUserAdmin, resolveUserFromRequest } from "@/lib/quotaGuard";

const STUDY_LOOKUP_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const STUDY_LOOKUP_GUEST_HOURLY_LIMIT = 30;
const STUDY_LOOKUP_AUTH_HOURLY_LIMIT = 200;
const studyLookupRateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkStudyLookupRateLimit(
  key: string,
  limit: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = studyLookupRateBuckets.get(key);
  if (!entry || now >= entry.resetAt) {
    studyLookupRateBuckets.set(key, { count: 1, resetAt: now + STUDY_LOOKUP_WINDOW_MS });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  entry.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export interface StudyLookupResponse {
  translation_fa: string;
  synonyms: string[];
  grammar_note_fa: string;
  source: "ai" | "local";
}

const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash",
];

const LOCAL_DICTIONARY: Record<
  string,
  { fa: string; synonyms: string[]; grammar: string }
> = {
  malfunctioning: {
    fa: "دچار نقص فنی / از کار افتاده",
    synonyms: ["faulty", "defective", "out of order", "inoperative"],
    grammar: "صفت فعلی (Present Participle) که معمولاً قبل از اسم دستگاه‌ها می‌آید (e.g., malfunctioning heater).",
  },
  inconvenience: {
    fa: "زحمت / سلب آسایش",
    synonyms: ["disruption", "trouble", "nuisance", "hassle"],
    grammar: "اسم غیرقابل شمارش در کاربرد عمومی؛ در ایمیل رسمی با «cause inconvenience» یا «apologize for the inconvenience» می‌آید.",
  },
  reimbursement: {
    fa: "بازپرداخت هزینه / جبران خسارت",
    synonyms: ["refund", "compensation", "repayment"],
    grammar: "اسم رسمی؛ معمولاً با حرف اضافه «for» به کار می‌رود (reimbursement for expenses).",
  },
  rectify: {
    fa: "اصلاح کردن / برطرف نمودن مشکل",
    synonyms: ["resolve", "remedy", "correct", "address"],
    grammar: "فعل رسمی و متعدی (Transitive Verb)؛ مستقیماً بدون حرف اضافه قبل از مفعول می‌آید (rectify the issue).",
  },
  apprehensive: {
    fa: "نگران / دلواپس",
    synonyms: ["anxious", "uneasy", "concerned", "hesitant"],
    grammar: "صفت؛ معمولاً با حرف اضافه «about» به کار می‌رود (apprehensive about moving).",
  },
  "over the moon": {
    fa: "فوق‌العاده خوشحال / سر از پا نشناختن",
    synonyms: ["thrilled", "ecstatic", "delighted", "elated"],
    grammar: "اصطلاح محاوره‌ای (Idiom) مناسب مکالمه و ایمیل‌های غیررسمی؛ معمولاً با فعل «be» می‌آید.",
  },
  coherence: {
    fa: "انسجام و پیوستگی منطقی",
    synonyms: ["unity", "logical flow", "consistency"],
    grammar: "اسم غیرقابل شمارش؛ از معیارهای اصلی نمره‌دهی CELPIP و TCF/TEF.",
  },
  cependant: {
    fa: "با این حال / اما",
    synonyms: ["toutefois", "néanmoins", "pourtant"],
    grammar: "قید ربط رسمی فرانسوی (Connecteur d'opposition)؛ بسیار کاربردی برای سطح B2/C1 در TCF و TEF.",
  },
  néanmoins: {
    fa: "با وجود این / مع‌ذلک",
    synonyms: ["cependant", "toutefois", "malgré tout"],
    grammar: "رابط متنی رسمی فرانسوی برای بیان تقابل بین دو جمله.",
  },
};

function lookupLocalDictionary(text: string): StudyLookupResponse | null {
  const norm = text.trim().toLowerCase();
  if (LOCAL_DICTIONARY[norm]) {
    const hit = LOCAL_DICTIONARY[norm];
    return {
      translation_fa: hit.fa,
      synonyms: hit.synonyms,
      grammar_note_fa: hit.grammar,
      source: "local",
    };
  }
  return null;
}

function stripJsonFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

async function callGeminiJson(
  systemPrompt: string,
  userPrompt: string,
  maxTokens = 360
): Promise<Record<string, unknown> | null> {
  const geminiKey =
    process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  if (!geminiKey) return null;

  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            generationConfig: {
              temperature: 0.15,
              maxOutputTokens: maxTokens,
              responseMimeType: "application/json",
            },
          }),
        }
      );

      if (!res.ok) continue;
      const data = await res.json();
      const rawText =
        data?.candidates?.[0]?.content?.parts
          ?.map((p: { text?: string }) => p?.text || "")
          .join("") || "";
      if (!rawText.trim()) continue;
      const parsed = JSON.parse(stripJsonFences(rawText));
      if (parsed && typeof parsed === "object") {
        return parsed as Record<string, unknown>;
      }
    } catch {
      continue;
    }
  }
  return null;
}

async function callOpenRouterJson(
  systemPrompt: string,
  userPrompt: string,
  schemaName: string,
  properties: Record<string, unknown>,
  required: string[],
  maxTokens = 360
): Promise<Record<string, unknown> | null> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return null;

  const model = process.env.OPENROUTER_FAST_MODEL || "openai/gpt-4o-mini";
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer":
          process.env.NEXT_PUBLIC_SITE_URL || "https://www.clbtrack.com",
        "X-Title": "CLBTrack Study Lookup",
      },
      body: JSON.stringify({
        model,
        temperature: 0.15,
        max_tokens: maxTokens,
        response_format: {
          type: "json_schema",
          json_schema: {
            name: schemaName,
            strict: true,
            schema: {
              type: "object",
              properties,
              required,
              additionalProperties: false,
            },
          },
        },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (!res.ok) return null;
    const data = await res.json();
    const rawContent = data?.choices?.[0]?.message?.content;
    if (!rawContent || typeof rawContent !== "string") return null;
    const parsed = JSON.parse(stripJsonFences(rawContent));
    if (parsed && typeof parsed === "object") {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return null;
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveUserFromRequest(req);
    const isAdmin = isUserAdmin({
      email: resolved.userEmail,
      app_metadata: resolved.appMetadata,
    });

    if (!isAdmin) {
      const isAuthenticated =
        Boolean(resolved.token) &&
        Boolean(resolved.userId) &&
        !resolved.userId.startsWith("guest_") &&
        resolved.userId !== "anonymous_guest";
      const rateKey = isAuthenticated
        ? `user:${resolved.userId}`
        : `guest:${resolved.clientIp || "anon"}`;
      const hourlyLimit = isAuthenticated
        ? STUDY_LOOKUP_AUTH_HOURLY_LIMIT
        : STUDY_LOOKUP_GUEST_HOURLY_LIMIT;

      const rl = checkStudyLookupRateLimit(rateKey, hourlyLimit);
      if (!rl.allowed) {
        return NextResponse.json(
          {
            error: "RATE_LIMIT_EXCEEDED",
            message: isAuthenticated
              ? "تعداد درخواست‌های ترجمه و واژه‌نامه شما در این ساعت به سقف مجاز رسیده است. لطفاً کمی بعد دوباره تلاش کنید."
              : "سقف استفاده مهمان از ابزار ترجمه (۳۰ بار در ساعت) تکمیل شد. برای دسترسی تا ۲۰۰ بار در ساعت وارد حساب کاربری شوید.",
            retry_after_seconds: rl.retryAfterSec,
          },
          { status: 429 }
        );
      }
    }

    const body = await req.json();
    const mode = String(body?.mode || "lookup").trim();

    if (mode === "distractor_explain") {
      const challengeEn = String(body?.challengeEn || "").trim().slice(0, 450);
      const selectedOption = String(body?.selectedOption || "").trim().slice(0, 260);
      const correctOption = String(body?.correctOption || "").trim().slice(0, 260);
      const whyFa = String(body?.whyFa || "").trim().slice(0, 450);
      const category = String(body?.category || "").trim().slice(0, 120);
      const exam = String(body?.exam || "CELPIP").trim();

      if (!selectedOption || !correctOption) {
        return NextResponse.json(
          { error: "selectedOption and correctOption are required." },
          { status: 400 }
        );
      }

      const systemPrompt = `You are an expert ${exam} English tutor for Persian-speaking candidates.
Explain in 1-2 concise, concrete Persian sentences why the candidate's chosen distractor option is WRONG in this specific question.
Focus on the exact defect of the chosen option: tone/register mismatch, grammar or punctuation error, wrong preposition, unnatural Persian-to-English collocation, vagueness, or logical contradiction.
NEVER write a generic filler sentence. Return ONLY valid JSON: { "explanation_fa": "..." }`;

      const userPrompt = `Category: ${category || exam}
Question / Challenge: "${challengeEn}"
Candidate's WRONG choice: "${selectedOption}"
Correct answer: "${correctOption}"
Why the correct answer works (Persian): "${whyFa}"`;

      const parsed =
        (await callGeminiJson(systemPrompt, userPrompt, 260)) ||
        (await callOpenRouterJson(
          systemPrompt,
          userPrompt,
          "distractor_explain",
          { explanation_fa: { type: "string" } },
          ["explanation_fa"],
          260
        ));

      const explanationFa = String(parsed?.explanation_fa || "").trim();
      if (!explanationFa) {
        return NextResponse.json(
          { explanation_fa: "", source: "local", error: "unavailable" },
          { status: 503 }
        );
      }

      return NextResponse.json({
        explanation_fa: explanationFa,
        source: "ai",
      });
    }

    const text = String(body?.text || "").trim();
    const contextSentence = String(body?.contextSentence || "")
      .trim()
      .slice(0, 450);
    const exam = String(body?.exam || "CELPIP").trim();
    const language: "en" | "fr" = body?.language === "fr" ? "fr" : "en";

    if (text.length < 2 || text.length > 320) {
      return NextResponse.json(
        { error: "Selected text must be between 2 and 320 characters." },
        { status: 400 }
      );
    }

    const langName = language === "fr" ? "French" : "English";
    const isFullSentence = text.split(/\s+/).filter(Boolean).length >= 5;

    const systemPrompt = isFullSentence
      ? `You are an expert ${exam} (${langName}) exam tutor and professional translator for Persian-speaking candidates.
Translate the given ${langName} sentence into natural, fluent, accurate Persian (not literal word-for-word).
Return ONLY valid JSON with:
- "translation_fa": natural, fluent Persian translation of the full sentence.
- "synonyms": array of 0-2 key ${langName} exam phrases/expressions from the sentence with brief alternatives (or empty array).
- "grammar_note_fa": 1 concise Persian note about the key grammar/tone feature of the sentence.`
      : `You are an expert ${exam} (${langName}) exam tutor for Persian-speaking candidates.
Given a selected ${langName} word or short phrase and its surrounding sentence, return ONLY valid JSON with:
- "translation_fa": accurate, concise Persian translation (1 line) of ONLY the exact selected text itself. Use the context sentence strictly to pick the right sense/meaning for polysemous words — NEVER include neighboring adjectives, nouns, verbs, articles, prepositions, or modifiers from the context sentence that are NOT inside the selected text (for example, if context has "new culture" and selected text is "culture", return "فرهنگ", NOT "فرهنگ جدید").
- "synonyms": array of 3-4 useful ${langName} exam synonyms or paraphrases suitable for CLB 8-12 / NCLC 8-12 matching ONLY the selected text.
- "grammar_note_fa": concise Persian explanation (1-2 short sentences) of grammar, prepositions, verb tense/structure, register (formal/informal), or idiomatic usage of the selected text in context.`;

    const userPrompt = `Selected text: "${text}"
Context sentence: "${contextSentence || text}"
Exam: ${exam}`;

    const parsed =
      (await callGeminiJson(systemPrompt, userPrompt, 360)) ||
      (await callOpenRouterJson(
        systemPrompt,
        userPrompt,
        "study_lookup",
        {
          translation_fa: { type: "string" },
          synonyms: { type: "array", items: { type: "string" } },
          grammar_note_fa: { type: "string" },
        },
        ["translation_fa", "synonyms", "grammar_note_fa"],
        360
      ));

    if (parsed) {
      const trFa = String(parsed.translation_fa || "").trim();
      if (trFa) {
        return NextResponse.json({
          translation_fa: trFa,
          synonyms: Array.isArray(parsed.synonyms)
            ? parsed.synonyms
                .map((s: unknown) => String(s).trim())
                .filter(Boolean)
                .slice(0, 5)
            : [],
          grammar_note_fa: String(parsed.grammar_note_fa || "").trim(),
          source: "ai",
        } satisfies StudyLookupResponse);
      }
    }

    const dictHit = lookupLocalDictionary(text);
    if (dictHit) {
      return NextResponse.json(dictHit);
    }

    return NextResponse.json(
      {
        translation_fa: "",
        synonyms: [],
        grammar_note_fa: "",
        source: "local",
        error: "SERVICE_UNAVAILABLE",
        message: "سرویس ترجمه هوشمند موقتاً پاسخ نداد. لطفاً چند لحظه بعد دوباره تلاش کنید.",
      },
      { status: 503 }
    );
  } catch {
    return NextResponse.json(
      {
        translation_fa: "",
        synonyms: [],
        grammar_note_fa: "",
        source: "local",
        error: "INTERNAL_ERROR",
        message: "خطا در پردازش درخواست ترجمه. لطفاً دوباره تلاش کنید.",
      },
      { status: 500 }
    );
  }
}
