import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
];

async function callGeminiExplain(apiKey: string, prompt: string): Promise<string | null> {
  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(30000),
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.25,
              maxOutputTokens: 700,
            },
          }),
        }
      );
      if (!res.ok) continue;
      const data = await res.json();
      const text = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
      if (text.length >= 20) return text;
    } catch {}
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const sbServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const apiKey = process.env.GEMINI_API_KEY;
    if (!sbUrl || !sbServiceKey) {
      return NextResponse.json({ ok: false, error: "Server configuration missing" }, { status: 500 });
    }

    // Require authenticated user
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return NextResponse.json(
        { ok: false, error: "برای مشاهده توضیح فارسی پاسخ لطفاً وارد حساب کاربری شوید." },
        { status: 401 }
      );
    }

    const sb = createClient(sbUrl, sbServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userErr } = await sb.auth.getUser(token);
    if (userErr || !userData?.user) {
      return NextResponse.json(
        { ok: false, error: "نشست کاربری معتبر نیست. لطفاً دوباره وارد شوید." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const questionId = String(body?.questionId || "").trim();
    const itemIndex = Math.max(0, Number(body?.itemIndex) || 0);
    if (!questionId) {
      return NextResponse.json({ ok: false, error: "Missing questionId" }, { status: 400 });
    }

    const { data: row, error: fetchErr } = await sb
      .from("exam_questions")
      .select("id, exam_type, skill, task_code, title, content")
      .eq("id", questionId)
      .single();

    if (fetchErr || !row) {
      return NextResponse.json({ ok: false, error: "سوال یافت نشد." }, { status: 404 });
    }

    const content: Record<string, any> =
      row.content && typeof row.content === "object" ? structuredClone(row.content) : {};
    const hasMcqItems = Array.isArray(content.mcq_items) && content.mcq_items.length > 0;
    const targetItem = hasMcqItems ? content.mcq_items[itemIndex] : null;

    // 1. Cache hit check ($0 cost)
    const cachedExplanation = hasMcqItems
      ? String(targetItem?.explanation_fa || "").trim()
      : String(content.explanation_fa || "").trim();

    if (cachedExplanation) {
      return NextResponse.json({
        ok: true,
        explanation_fa: cachedExplanation,
        cached: true,
      });
    }

    if (!apiKey) {
      return NextResponse.json({ ok: false, error: "GEMINI_API_KEY missing" }, { status: 500 });
    }

    // 2. Build concise explanation prompt grounded in the exact question (supports MCQ, RO, FIB, HIW)
    const sourceText = String(
      content.passage_text || content.audio_script || content.transcript || content.document_2 || ""
    ).trim();
    const questionPrompt = hasMcqItems
      ? String(targetItem?.prompt || content.prompt_text || "").trim()
      : String(content.prompt_text || "").trim();
    const options: string[] = hasMcqItems
      ? (Array.isArray(targetItem?.options) ? targetItem.options : [])
      : (Array.isArray(content.options) ? content.options : []);
    const rawCorrect = hasMcqItems
      ? targetItem?.correct_answer ?? targetItem?.correct_answers
      : content.correct_answer ?? content.correct_answers;
    const correctList = Array.isArray(rawCorrect) ? rawCorrect : rawCorrect ? [rawCorrect] : [];

    const roParts: string[] = [];
    if (Array.isArray(content.reorder_items) && content.reorder_items.length > 0) {
      roParts.push(
        `CORRECT PARAGRAPH ORDER:\n${content.reorder_items
          .map((t: any, i: number) => `${i + 1}. ${String(t || "").trim()}`)
          .join("\n")}`
      );
    } else if (Array.isArray(content.paragraphs) && content.paragraphs.length > 0) {
      roParts.push(
        `PARAGRAPHS:\n${content.paragraphs
          .map((p: any, i: number) =>
            typeof p === "string"
              ? `${i + 1}. ${p}`
              : `[${p?.label || p?.id || i + 1}] ${String(p?.text || p?.content || "").trim()}`
          )
          .join("\n")}`
      );
      if (Array.isArray(content.correct_order) && content.correct_order.length > 0) {
        roParts.push(`CORRECT ORDER: ${content.correct_order.join(" → ")}`);
      }
    }

    const fibList = Array.isArray(content.blanks) && content.blanks.length > 0
      ? content.blanks
      : Array.isArray(content.dropdown_gaps) && content.dropdown_gaps.length > 0
      ? content.dropdown_gaps
      : [];
    const fibBlock =
      fibList.length > 0
        ? `BLANKS & ANSWERS:\n${fibList
            .map(
              (b: any, i: number) =>
                `Blank ${b?.index ?? i + 1}: answer="${b?.correct_answer ?? b?.answer ?? ""}"${
                  Array.isArray(b?.options) && b.options.length > 0
                    ? ` | options=${JSON.stringify(b.options)}`
                    : ""
                }`
            )
            .join("\n")}`
        : "";

    const tc = String(row.task_code || "").toLowerCase();
    const taskSpecificGuidance =
      tc === "ro" || tc === "rop" || tc === "reorder_paragraphs"
        ? `- Explain in Persian (3–5 short bullets, 70–130 words) WHY this exact paragraph order is logically correct (topic sentence intro, pronoun/connector links between each adjacent pair).`
        : tc.startsWith("fib")
        ? `- Explain in Persian concisely for each blank why the correct word fits grammatically/semantically and why key distractors fail.`
        : `- Explain clearly in Persian (3–6 short bullet points, total 70–140 words):\n  1) چرا گزینه(های) صحیح درست هستند (با ارجاع مستقیم به جمله یا دلیل داخل متن).\n  2) چرا گزینه‌های نادرست غلط هستند (اشاره کوتاه به تله یا تناقض هر گزینه اشتباه).`;

    const prompt = [
      `You are an expert ${String(row.exam_type || "PTE Core").toUpperCase()} (${row.task_code}) instructor explaining an exam answer in clear, natural, concise Persian (فارسی).`,
      sourceText ? `PASSAGE / TRANSCRIPT:\n${sourceText.slice(0, 3000)}` : "",
      questionPrompt ? `QUESTION:\n${questionPrompt}` : "",
      ...roParts,
      fibBlock,
      options.length > 0
        ? `OPTIONS:\n${options.map((o, i) => `${i + 1}. ${o}`).join("\n")}`
        : "",
      correctList.length > 0 ? `CORRECT ANSWER(S): ${JSON.stringify(correctList)}` : "",
      `INSTRUCTIONS:`,
      taskSpecificGuidance,
      `- Return plain Persian text only (no markdown code fences, no English intro).`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const generated = await callGeminiExplain(apiKey, prompt);
    if (!generated) {
      return NextResponse.json(
        { ok: false, error: "تولید توضیح فارسی با خطا مواجه شد. لطفاً چند لحظه بعد دوباره تلاش کنید." },
        { status: 502 }
      );
    }

    // 3. Persist back to Supabase so future users get it instantly at $0 cost
    if (hasMcqItems && targetItem) {
      content.mcq_items[itemIndex] = {
        ...targetItem,
        explanation_fa: generated,
      };
    } else {
      content.explanation_fa = generated;
    }

    await sb
      .from("exam_questions")
      .update({ content })
      .eq("id", questionId);

    return NextResponse.json({
      ok: true,
      explanation_fa: generated,
      cached: false,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
