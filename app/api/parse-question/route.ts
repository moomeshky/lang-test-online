import { NextRequest, NextResponse } from "next/server";

/**
 * تابع ضدضربه برای تمیزکاری و ترمیم JSONهای ناقص یا دارای کاراکترهای کنترل‌نشده
 */
function safeParseAndRepairJson(rawText: string): Record<string, any> {
  let cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const firstBrace = cleaned.indexOf("{");
  if (firstBrace > 0) {
    cleaned = cleaned.slice(firstBrace);
  }

  try {
    return JSON.parse(cleaned);
  } catch {
    // ادامه برای ترمیم خودکار
  }

  let sanitized = "";
  let inString = false;
  let isEscaped = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (isEscaped) {
      sanitized += ch;
      isEscaped = false;
      continue;
    }
    if (ch === "\\") {
      sanitized += ch;
      isEscaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      sanitized += ch;
      continue;
    }
    if (inString && (ch === "\n" || ch === "\r")) {
      sanitized += "\\n";
      continue;
    }
    sanitized += ch;
  }

  try {
    return JSON.parse(sanitized);
  } catch {
    let repaired = sanitized;
    if (inString) {
      repaired += '"';
    }
    repaired = repaired.replace(/,\s*$/, "");
    const openBraces = (repaired.match(/\{/g) || []).length;
    const closeBraces = (repaired.match(/\}/g) || []).length;
    for (let b = 0; b < openBraces - closeBraces; b++) {
      repaired += "}";
    }

    try {
      return JSON.parse(repaired);
    } catch {
      const extractField = (key: string): string => {
        const regex = new RegExp(`"${key}"\\s*:\\s*"([^"]*)"`, "i");
        const match = sanitized.match(regex);
        return match ? match[1].replace(/\\n/g, "\n") : "";
      };

      return {
        question_number: extractField("question_number") || "#101",
        title: extractField("title") || "Extracted Practice Question",
        difficulty: extractField("difficulty") || "Medium",
        passage_text:
          extractField("passage_text") || extractField("prompt_text"),
        prompt_text:
          extractField("prompt_text") || extractField("passage_text"),
        audio_script: extractField("audio_script"),
        explanation_fa: extractField("explanation_fa"),
        sample_answer: extractField("sample_answer"),
      };
    }
  }
}

const ACTIVE_VISION_MODELS = [
  "openai/gpt-4o-mini",
  "google/gemini-2.5-flash",
  "anthropic/claude-3.5-haiku",
];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      rawText = "",
      imageBase64 = "",
      examType = "pte",
      skill = "speaking",
      taskCode = "ra",
    } = body;

    if (!rawText.trim() && !imageBase64) {
      return NextResponse.json(
        { error: "لطفاً متن سوال یا تصویر اسکرین‌شات را وارد کنید." },
        { status: 400 }
      );
    }

    const openRouterKey = process.env.OPENROUTER_API_KEY;
    const geminiKey = process.env.GEMINI_API_KEY;

    if (!openRouterKey && !geminiKey) {
      return NextResponse.json(
        {
          error:
            "کلید API هوش مصنوعی (OPENROUTER_API_KEY) در فایل .env تنظیم نشده است.",
        },
        { status: 500 }
      );
    }

    const isReadAloud = taskCode === "ra" || taskCode === "read_aloud";

    const systemPrompt = `You are an expert exam content extractor for ${examType.toUpperCase()} (${skill} - task: ${taskCode}).
Extract the question content from the user's raw text or screenshot image and return ONLY a valid JSON object.

IMPORTANT RULES:
1. Extract the exact English/French passage or prompt text completely without cutting any sentence.
2. Generate a short, meaningful 3-to-5 word topic title in "title" (e.g., "Fast Food Consumption Habits"). NEVER put the entire paragraph in "title" and NEVER use generic titles like "Read Aloud" or "Practice Question".
3. Keep "explanation_fa" concise (maximum 2 sentences in Persian).
4. For Read Aloud (ra), put the exact reading paragraph in BOTH "passage_text" and "prompt_text", and leave "sample_answer" empty to save tokens.

Return STRICT JSON matching this exact structure:
{
  "question_number": "#102",
  "title": "Short 3-5 Word Topic Title",
  "difficulty": "Easy" | "Medium" | "Hard",
  "is_prediction": true,
  "passage_text": "Full extracted reading/speaking passage...",
  "prompt_text": "Full prompt or passage text...",
  "audio_script": "",
  "options": [],
  "correct_answer": "",
  "explanation_fa": "توضیح کوتاه و کاربردی به فارسی در حداکثر ۲ جمله.",
  "sample_answer": ""
}`;

    const userTextPrompt = rawText.trim()
      ? `Extract the exam question from this raw text:\n\n${rawText.trim()}`
      : `Extract the exact text of the exam question shown in this screenshot image. (Task: ${taskCode}, ReadAloud: ${isReadAloud})`;

    let rawAiOutput = "";
    let lastError = "";

    if (openRouterKey) {
      const userContent: any[] = [{ type: "text", text: userTextPrompt }];

      if (imageBase64) {
        userContent.push({
          type: "image_url",
          image_url: {
            url: imageBase64,
          },
        });
      }

      // چرخش خودکار روی مدل‌های فعال در صورت در دسترس نبودن یک مدل
      for (const modelName of ACTIVE_VISION_MODELS) {
        try {
          const res = await fetch(
            "https://openrouter.ai/api/v1/chat/completions",
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${openRouterKey}`,
                "Content-Type": "application/json",
                "HTTP-Referer": "https://lang-test-app.local",
                "X-Title": "LangTestApp Admin Importer",
              },
              body: JSON.stringify({
                model: modelName,
                max_tokens: 2500,
                temperature: 0.1,
                response_format: { type: "json_object" },
                messages: [
                  { role: "system", content: systemPrompt },
                  { role: "user", content: userContent },
                ],
              }),
            }
          );

          if (res.ok) {
            const data = await res.json();
            const content = data?.choices?.[0]?.message?.content || "";
            if (content.trim()) {
              rawAiOutput = content;
              break;
            }
          } else {
            const errText = await res.text();
            lastError = `(${modelName} -> ${res.status}): ${errText.slice(0, 100)}`;
          }
        } catch (e: unknown) {
          lastError = e instanceof Error ? e.message : String(e);
        }
      }
    }

    if (!rawAiOutput && geminiKey) {
      const parts: any[] = [{ text: `${systemPrompt}\n\n${userTextPrompt}` }];

      if (imageBase64 && imageBase64.includes("base64,")) {
        const [meta, b64Data] = imageBase64.split("base64,");
        const mimeType =
          meta.replace("data:", "").replace(";", "").trim() || "image/png";
        parts.push({
          inlineData: {
            mimeType,
            data: b64Data,
          },
        });
      }

      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`;
      const res = await fetch(geminiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 2500,
            responseMimeType: "application/json",
          },
        }),
      });

      if (res.ok) {
        const data = await res.json();
        rawAiOutput = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      }
    }

    if (!rawAiOutput) {
      throw new Error(
        `پاسخی از هوش مصنوعی دریافت نشد. جزئیات: ${lastError}`
      );
    }

    const parsed = safeParseAndRepairJson(rawAiOutput);

    const finalPassage =
      parsed.passage_text || parsed.prompt_text || rawText.trim() || "";

    return NextResponse.json({
      question_number: parsed.question_number || "#102",
      title: parsed.title || "Fast Food Consumption",
      difficulty: ["Easy", "Medium", "Hard"].includes(parsed.difficulty)
        ? parsed.difficulty
        : "Medium",
      is_prediction:
        typeof parsed.is_prediction === "boolean" ? parsed.is_prediction : true,
      passage_text: finalPassage,
      prompt_text: isReadAloud
        ? finalPassage
        : parsed.prompt_text || finalPassage,
      audio_script: parsed.audio_script || "",
      options: Array.isArray(parsed.options) ? parsed.options : [],
      correct_answer: parsed.correct_answer || "",
      explanation_fa:
        parsed.explanation_fa ||
        "در روخوانی این متن، به ادای واضح کلمات چندسیلابی و رعایت مکث‌های کوتاه در ویرگول‌ها دقت کنید.",
      sample_answer: isReadAloud ? "" : parsed.sample_answer || "",
    });
  } catch (err: unknown) {
    console.error("[/api/parse-question] Error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "خطا در استخراج هوشمند سوال از تصویر یا متن",
      },
      { status: 500 }
    );
  }
}