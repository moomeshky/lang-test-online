import { NextResponse } from "next/server";

function cleanReadAloudText(raw?: string): string {
  if (!raw) return "";
  return raw
    .replace(
      /^look at the text below\.?\s*in \d+ seconds,?\s*you must read this text aloud as naturally and clearly as possible\.?\s*you have \d+ seconds to read aloud\.?\s*/i,
      ""
    )
    .trim();
}

export async function POST(request: Request) {
  try {
    const { rawText, imageBase64, examType, skill, taskCode } =
      await request.json();

    if (!rawText && !imageBase64) {
      return NextResponse.json(
        { error: "لطفاً متن خام سوال یا تصویر آن را ارسال کنید." },
        { status: 400 }
      );
    }

    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "کلید OPENROUTER_API_KEY در فایل .env.local تنظیم نشده است." },
        { status: 500 }
      );
    }

    const isReadAloud = taskCode === "ra" || taskCode === "read_aloud";

    const systemPrompt = `You are an expert AI exam parser and OCR extractor for language tests (CELPIP, PTE Core, TCF Canada, TEF Canada).
Your goal is to parse raw unformatted text OR screenshot images (from sites like APEUni, official mock tests, or PDFs) into a strict structured JSON matching our exam question schema.

Exam Context:
- Exam: ${examType || "pte"}
- Skill: ${skill || "speaking"}
- Task Code: ${taskCode || "ra"}

CRITICAL RULES FOR READ ALOUD (taskCode = "ra" or "read_aloud"):
1. Extract the FULL English reading passage from the screenshot or text word-for-word.
2. Ignore exam UI instructions such as "Look at the text below. In 35 seconds, you must read this text aloud...", timers, or button labels.
3. Put the extracted reading passage into BOTH "passage_text" AND "prompt_text".
4. NEVER hide the reading passage inside "sample_answer" or "explanation_fa".

Extract and format the fields strictly in JSON:
{
  "question_number": string (e.g. "#338" or "#101" if found in image/text, else generate a plausible #ID),
  "title": string (concise topic title in English or French),
  "difficulty": "Easy" | "Medium" | "Hard",
  "is_prediction": boolean (true if text/image contains "Prediction", "Core P", "High Frequency", or "پرتکرار"),
  "passage_text": string (REQUIRED for Read Aloud, Reading passages, Summarize Written Text, or Cloze blanks with {{1}}, {{2}}),
  "prompt_text": string (For Read Aloud: MUST be the exact same full reading paragraph as passage_text. For other tasks: the speaking/writing prompt or question statement),
  "document_2": string (optional secondary text or table if present),
  "audio_script": string (for Repeat Sentence, Write from Dictation, or Listening transcript),
  "options": string[] (array of choices for MCQ or word-bank items),
  "correct_answer": string or string[] (the correct option, missing word, or transcript),
  "dropdown_gaps": [
    { "index": 1, "options": ["opt1", "opt2", "opt3", "opt4"], "answer": "correct_opt" }
  ],
  "explanation_fa": string (concise Persian explanation of pronunciation, key vocabulary, or grammar tips),
  "sample_answer": string (Band 9 / CLB 10 / C1 model answer for writing/speaking tasks)
}

Always return ONLY raw valid JSON, no markdown codeblocks, no extra text.`;

    const userContent: Array<{
      type: string;
      text?: string;
      image_url?: { url: string };
    }> = [];
    if (rawText) {
      userContent.push({
        type: "text",
        text: `Raw text to parse (Task: ${taskCode}):\n\n${rawText}`,
      });
    } else if (imageBase64) {
      userContent.push({
        type: "text",
        text: `Extract the complete exam question for task "${taskCode}" from this screenshot. ${
          isReadAloud
            ? 'Put the full paragraph to be read aloud into BOTH "passage_text" and "prompt_text".'
            : ""
        }`,
      });
    }
    if (imageBase64) {
      userContent.push({
        type: "image_url",
        image_url: {
          url: imageBase64.startsWith("data:")
            ? imageBase64
            : `data:image/jpeg;base64,${imageBase64}`,
        },
      });
    }

    const openRouterResponse = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "openai/gpt-4o-mini",
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userContent },
          ],
          temperature: 0.1,
        }),
      }
    );

    if (!openRouterResponse.ok) {
      const errText = await openRouterResponse.text();
      return NextResponse.json(
        { error: `OpenRouter error: ${errText}` },
        { status: openRouterResponse.status }
      );
    }

    const completion = await openRouterResponse.json();
    const rawContent = completion?.choices?.[0]?.message?.content;
    if (!rawContent) {
      return NextResponse.json(
        { error: "پاسخی از هوش مصنوعی دریافت نشد." },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawContent);

    const isPte = examType === "pte" || examType === "pte-core";
    if (!isPte) {
      parsed.is_prediction = false;
    }

    // Guarantee Read Aloud text is stored in both passage_text and prompt_text
    if (isReadAloud) {
      const candidates = [
        cleanReadAloudText(parsed.passage_text),
        cleanReadAloudText(parsed.prompt_text),
        cleanReadAloudText(parsed.audio_script),
        cleanReadAloudText(parsed.sample_answer),
      ].filter((s) => s.length > 15);

      const bestPassage =
        candidates.sort((a, b) => b.length - a.length)[0] ||
        parsed.passage_text ||
        parsed.prompt_text ||
        parsed.sample_answer ||
        "";

      parsed.passage_text = bestPassage;
      parsed.prompt_text = bestPassage;
    }

    return NextResponse.json(parsed);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "خطای ناشناخته در پردازش سوال";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
