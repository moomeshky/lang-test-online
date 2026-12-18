import { NextRequest, NextResponse } from "next/server";

export interface StudyLookupResponse {
  translation_fa: string;
  synonyms: string[];
  grammar_note_fa: string;
  source: "ai" | "local";
}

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

function buildLocalFallback(
  text: string,
  language: "en" | "fr"
): StudyLookupResponse {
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
  for (const [k, hit] of Object.entries(LOCAL_DICTIONARY)) {
    if (norm.includes(k)) {
      return {
        translation_fa: `${hit.fa} (مرتبط با «${k}»)`,
        synonyms: hit.synonyms,
        grammar_note_fa: hit.grammar,
        source: "local",
      };
    }
  }
  const wordCount = norm.split(/\s+/).filter(Boolean).length;
  return {
    translation_fa:
      wordCount === 1
        ? `واژه «${text.trim()}» (${language === "fr" ? "فرانسوی" : "انگلیسی"}) — برای ترجمه دقیق‌تر با هوش مصنوعی، اتصال کلید OpenRouter را بررسی کنید.`
        : `عبارت «${text.trim()}» — عبارت متنی در بافت جمله آزمون.`,
    synonyms: [],
    grammar_note_fa:
      wordCount === 1
        ? "برای تثبیت این واژه، نقش آن در جمله (اسم، فعل یا صفت) و حرف اضافه همراه آن را بررسی کنید."
        : "به ساختار ترکیب کلمات، زمان فعل و نقش این عبارت در جمله توجه کنید.",
    source: "local",
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = String(body?.text || "").trim();
    const contextSentence = String(body?.contextSentence || "").trim().slice(0, 450);
    const exam = String(body?.exam || "CELPIP").trim();
    const language: "en" | "fr" = body?.language === "fr" ? "fr" : "en";

    if (text.length < 2 || text.length > 140) {
      return NextResponse.json(
        { error: "Selected text must be between 2 and 140 characters." },
        { status: 400 }
      );
    }

    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(buildLocalFallback(text, language));
    }

    const langName = language === "fr" ? "French" : "English";
    const systemPrompt = `You are an expert ${exam} (${langName}) exam tutor for Persian-speaking candidates.
Given a selected ${langName} word or short phrase and its surrounding sentence, return ONLY valid JSON with:
- "translation_fa": accurate, concise Persian translation (1 line) of ONLY the exact selected text itself. Use the context sentence strictly to pick the right sense/meaning for polysemous words — NEVER include neighboring adjectives, nouns, verbs, articles, prepositions, or modifiers from the context sentence that are NOT inside the selected text (for example, if context has "new culture" and selected text is "culture", return "فرهنگ", NOT "فرهنگ جدید").
- "synonyms": array of 3-4 useful ${langName} exam synonyms or paraphrases suitable for CLB 8-12 / NCLC 8-12 matching ONLY the selected text.
- "grammar_note_fa": concise Persian explanation (1-2 short sentences) of grammar, prepositions, verb tense/structure, register (formal/informal), or idiomatic usage of the selected text in context.`;

    const userPrompt = `Selected text: "${text}"
Context sentence: "${contextSentence || text}"
Exam: ${exam}`;

    const model =
      process.env.OPENROUTER_FAST_MODEL || "openai/gpt-4o-mini";

    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.NEXT_PUBLIC_SITE_URL || "https://linguaprep.ai",
        "X-Title": "LinguaPrep AI Study Lookup",
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        max_tokens: 320,
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "study_lookup",
            strict: true,
            schema: {
              type: "object",
              properties: {
                translation_fa: { type: "string" },
                synonyms: { type: "array", items: { type: "string" } },
                grammar_note_fa: { type: "string" },
              },
              required: ["translation_fa", "synonyms", "grammar_note_fa"],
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

    if (!res.ok) {
      return NextResponse.json(buildLocalFallback(text, language));
    }

    const data = await res.json();
    const rawContent = data?.choices?.[0]?.message?.content;
    if (!rawContent || typeof rawContent !== "string") {
      return NextResponse.json(buildLocalFallback(text, language));
    }

    const parsed = JSON.parse(rawContent);
    return NextResponse.json({
      translation_fa: String(parsed.translation_fa || "").trim() || buildLocalFallback(text, language).translation_fa,
      synonyms: Array.isArray(parsed.synonyms)
        ? parsed.synonyms.map((s: unknown) => String(s).trim()).filter(Boolean).slice(0, 5)
        : [],
      grammar_note_fa:
        String(parsed.grammar_note_fa || "").trim() ||
        buildLocalFallback(text, language).grammar_note_fa,
      source: "ai",
    } satisfies StudyLookupResponse);
  } catch {
    return NextResponse.json(
      {
        translation_fa: "خطا در دریافت ترجمه — لطفاً دوباره تلاش کنید.",
        synonyms: [],
        grammar_note_fa: "",
        source: "local",
      } satisfies StudyLookupResponse,
      { status: 200 }
    );
  }
}
