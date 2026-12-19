import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import {
  isVisualTaskCode,
  getDefaultVisualInstruction,
  type ExamKey,
} from "@/lib/questionsRepo";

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
  
  "anthropic/claude-3.5-haiku",
];

const QUESTION_PARSER_JSON_SCHEMA = {
  type: "json_schema" as const,
  json_schema: {
    name: "question_parser_extraction",
    strict: true,
    schema: {
      type: "object",
      additionalProperties: false,
      required: [
        "title",
        "prompt_text",
        "passage_text",
        "options",
        "correct_answer",
        "key_points",
        "sample_answer",
        "explanation_fa",
      ],
      properties: {
        title: {
          type: "string",
          description: "Short, meaningful 3-to-5 word topic title.",
        },
        prompt_text: {
          type: "string",
          description: "Full extracted question prompt or reading passage.",
        },
        passage_text: {
          type: "string",
          description: "Full extracted reading/speaking passage or visual instruction.",
        },
        options: {
          type: "array",
          items: { type: "string" },
          description: "Multiple choice options if present, otherwise empty array.",
        },
        correct_answer: {
          type: "string",
          description: "Correct answer key or accepted synonymous short answers separated by commas.",
        },
        key_points: {
          type: "array",
          items: { type: "string" },
          description: "4 to 6 key factual or visual rubric elements.",
        },
        sample_answer: {
          type: "string",
          description: "High-scoring model response.",
        },
        explanation_fa: {
          type: "string",
          description: "Concise 1-2 sentence Persian coaching explanation.",
        },
      },
    },
  },
};


async function requireAdmin(req: NextRequest | Request) {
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
    auth: { persistSession: false, autoRefreshToken: false },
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

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;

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
    const isAsq =
      taskCode === "asq" || taskCode === "answer_short_question";
    const isFrench = examType === "tcf" || examType === "tef";
    const isVisualTask =
      isVisualTaskCode(taskCode) || Boolean(body.preserveImageAsQuestion);
    const defaultVisualPrompt = getDefaultVisualInstruction(
      examType as ExamKey,
      taskCode
    );

    const visualTaskInstructions = isVisualTask
      ? isFrench
        ? `VISUAL TASK MODE (FRENCH — ${examType.toUpperCase()} ${taskCode}):
- The uploaded image IS the official visual prompt (advertisement, flyer, brochure, chart, or scenario).
- "title": Generate a concise, descriptive 3-to-5 word French title for this visual document (e.g., "Cours de cirque à Ottawa").
- "prompt_text" and "passage_text": Use the official French task instruction (or extract the flyer's main heading + instruction). Default instruction if none is printed: "${defaultVisualPrompt}".
- "key_points": Extract 4 to 6 key factual/visual elements in French from the image/flyer that the candidate should ask about, mention, or use as arguments (e.g., tarifs, horaires, lieu, conditions, avantages).
- "sample_answer": Write a natural, high-scoring NCLC 9+ French model spoken response (approx. 90-130 words) using the proper register ("vous" for formal inquiry in Section A / Tâche 2, or "tu" for convincing a friend in Section B).
- "explanation_fa": Write 2 concise sentences in Persian explaining how to structure the French response and which visual details to highlight.`
        : taskCode === "di" || taskCode === "describe_image"
        ? `VISUAL TASK MODE (PTE CORE DESCRIBE IMAGE):
- The uploaded image is a chart, graph, map, table, or process diagram for PTE Core Describe Image.
- "title": Generate a concise 3-to-5 word English title summarizing the chart/image topic (e.g., "Global Renewable Energy Growth").
- "prompt_text" and "passage_text": Set to "${defaultVisualPrompt}".
- "key_points": Extract 4 to 6 concrete visual data points in English (chart type, axes/categories, highest/peak value, lowest value, and overall trend/comparison).
- "sample_answer": Write a fluent, high-scoring 40-second English spoken response (85-110 words) covering the introduction, key peak/lowest figures, trends, and a concluding summary.
- "explanation_fa": Write 2 concise sentences in Persian advising the candidate on how to describe the main trend and extreme values clearly within 40 seconds.`
        : `VISUAL TASK MODE (CELPIP VISUAL TASK — ${taskCode}):
- The uploaded image is a CELPIP visual scene, prediction scene, comparison option card, unusual object/situation, or diagram.
- "title": Generate a concise 3-to-5 word English title describing the scene/options (e.g., "Busy Community Park Scene").
- "prompt_text" and "passage_text": Extract the task prompt if visible in the image, otherwise use "${defaultVisualPrompt}".
- "key_points": Extract 4 to 6 specific visual details in English (people, actions, foreground/background locations, objects, or option features) that the evaluator should check in the candidate's response.
- "sample_answer": Write a natural, high-scoring CLB 9+ 60-second English spoken response (110-140 words) using spatial prepositions, vivid vocabulary, and smooth transitions.
- "explanation_fa": Write 2 concise sentences in Persian explaining which visual elements and spatial expressions to use for CLB 9+.`
      : "";

    const systemPrompt = `You are an expert exam content extractor and Vision AI analyzer for ${examType.toUpperCase()} (${skill} - task: ${taskCode}).
Extract or analyze the question content from the user's raw text or screenshot image and return ONLY a valid JSON object.

${visualTaskInstructions}

IMPORTANT RULES:
1. If this is a text/reading task, extract the exact ${isFrench ? "French" : "English"} passage or prompt text completely without cutting any sentence.
2. Generate a short, meaningful 3-to-5 word topic title in "title" in ${isFrench ? "French" : "English"}. NEVER put the entire paragraph in "title" and NEVER use generic titles like "Read Aloud" or "Practice Question".
3. Keep "explanation_fa" concise (maximum 2 sentences in Persian).
4. For Read Aloud (ra), put the exact reading paragraph in BOTH "passage_text" and "prompt_text", and leave "sample_answer" empty to save tokens.
5. For Answer Short Question (asq / answer_short_question), put the exact question sentence in "prompt_text", "passage_text", and "audio_script", and ALWAYS populate "correct_answer" (and "sample_answer") with 2 to 3 valid synonymous short answers separated by commas (e.g., "optometrist, ophthalmologist, optician").

Return STRICT JSON matching this exact structure:
{
  "question_number": "#102",
  "title": "Short 3-5 Word Topic Title",
  "difficulty": "Easy" | "Medium" | "Hard",
  "is_prediction": true,
  "passage_text": "Full extracted reading/speaking passage or visual instruction...",
  "prompt_text": "Full prompt or passage text...",
  "audio_script": "",
  "key_points": ["Key point 1", "Key point 2", "Key point 3", "Key point 4"],
  "options": [],
  "correct_answer": "",
  "explanation_fa": "توضیح کوتاه و کاربردی به فارسی در حداکثر ۲ جمله.",
  "sample_answer": "High-scoring sample response..."
}`;

    const userTextPrompt = isVisualTask
      ? `Analyze this visual exam image (${examType.toUpperCase()} - ${taskCode})${rawText.trim() ? ` and additional context:\n${rawText.trim()}` : ""}. Extract the title, official prompt instruction, 4-6 key visual rubric elements ("key_points"), a high-scoring model response ("sample_answer"), and Persian coaching tip ("explanation_fa").`
      : rawText.trim()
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
          let res = await fetch(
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
                response_format: QUESTION_PARSER_JSON_SCHEMA,
                provider: {
                  require_parameters: true,
                },
                messages: [
                  { role: "system", content: systemPrompt },
                  { role: "user", content: userContent },
                ],
              }),
            }
          );

          // Parameter compatibility fallback to standard json_object if a model rejects json_schema
          if (!res.ok) {
            try {
              res = await fetch(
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
            } catch (fallbackErr: unknown) {
              lastError =
                fallbackErr instanceof Error
                  ? fallbackErr.message
                  : String(fallbackErr);
            }
          }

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

      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${geminiKey}`;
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
      parsed.passage_text ||
      parsed.prompt_text ||
      rawText.trim() ||
      (isVisualTask ? defaultVisualPrompt : "");

    const extractedKeyPoints = Array.isArray(parsed.key_points)
      ? parsed.key_points
      : Array.isArray(parsed.image_key_elements)
      ? parsed.image_key_elements
      : [];

    return NextResponse.json({
      question_number: parsed.question_number || "#102",
      title: parsed.title || (isFrench ? "Sujet d'examen officiel" : "Visual Practice Item"),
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
      key_points: extractedKeyPoints,
      options: Array.isArray(parsed.options) ? parsed.options : [],
      correct_answer: Array.isArray(parsed.correct_answer)
        ? parsed.correct_answer.join(", ")
        : parsed.correct_answer || (isAsq ? parsed.sample_answer || "" : ""),
      explanation_fa:
        parsed.explanation_fa ||
        "در پاسخ به این سوال، به ادای واضح کلمات کلیدی و رعایت ساختار منسجم دقت کنید.",
      sample_answer: isReadAloud
        ? ""
        : parsed.sample_answer ||
          (isAsq && parsed.correct_answer
            ? Array.isArray(parsed.correct_answer)
              ? parsed.correct_answer.join(", ")
              : String(parsed.correct_answer)
            : ""),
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