import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import {
  canonicalExamKey,
  canonicalTaskCode,
  type ExamKey,
  type SkillKey,
  type Difficulty,
  type ExamQuestion,
} from "@/lib/questionsRepo";

export interface ParseBulkQuestionsPayload {
  rawText: string;
  defaultExam?: ExamKey;
  defaultSkill?: SkillKey;
  defaultDifficulty?: Difficulty;
}

export interface ParsedQuestionItem {
  id: string;
  exam_type: ExamKey;
  skill: SkillKey;
  task_code: string;
  task_title: string;
  title: string;
  difficulty: Difficulty;
  frequency: "High" | "Medium" | "Low";
  prompt_text: string;
  passage_text?: string;
  options?: string[];
  correct_answer?: string;
  sample_answer?: string;
  prep_seconds?: number;
  duration_seconds?: number;
  min_words?: number;
  max_words?: number;
}

/**
 * Deterministic heuristic splitter if AI keys are unavailable.
 */
function heuristicBulkSplit(
  text: string,
  defaultExam: ExamKey = "celpip",
  defaultSkill: SkillKey = "writing",
  defaultDiff: Difficulty = "Medium"
): ParsedQuestionItem[] {
  // Split on multiple newlines or common question separators
  const blocks = text
    .split(/\n\s*(?:---+|___+|===+|Question\s+\d+|Q\d+[:.]|Task\s+\d+[:.]|Item\s+\d+[:.])\s*\n/gi)
    .map((b) => b.trim())
    .filter((b) => b.length > 25);

  const fallbackBlocks = blocks.length > 0 ? blocks : [text.trim()];

  return fallbackBlocks.map((block, idx) => {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const title = lines[0]?.slice(0, 70) || `Imported Question #${idx + 1}`;
    const promptText = lines.slice(1).join("\n\n") || block;

    const detectedExam: ExamKey =
      /\b(pte|pearson|summarize written text|read aloud)\b/i.test(block)
        ? "pte"
        : /\b(tcf|tâche|expression orale|expression écrite)\b/i.test(block)
        ? "tcf"
        : /\b(tef|fait divers|section a|section b)\b/i.test(block)
        ? "tef"
        : defaultExam;

    const detectedSkill: SkillKey =
      /\b(speaking|oral|speak|record|talk)\b/i.test(block)
        ? "speaking"
        : /\b(writing|write|email|survey|essay|lettre)\b/i.test(block)
        ? "writing"
        : /\b(reading|passage|read the text)\b/i.test(block)
        ? "reading"
        : /\b(listening|listen|audio)\b/i.test(block)
        ? "listening"
        : defaultSkill;

    // Detect options if MCQ format: A) ... B) ...
    const optionMatches = block.match(/(?:^[A-D]\)|^[A-D]\.)\s+.+/gim);
    const options = optionMatches && optionMatches.length >= 2 ? optionMatches : undefined;

    return {
      id: `bulk_${detectedExam}_${detectedSkill}_${Date.now()}_${idx + 1}`,
      exam_type: detectedExam,
      skill: detectedSkill,
      task_code: canonicalTaskCode(detectedSkill === "writing" ? "w1" : "s1") || "task_1",
      task_title: detectedSkill === "writing" ? "Writing Task" : "Speaking Task",
      title,
      difficulty: defaultDiff,
      frequency: "High",
      prompt_text: promptText,
      duration_seconds: detectedSkill === "writing" ? 1620 : 60,
      prep_seconds: detectedSkill === "speaking" ? 30 : 0,
      min_words: detectedSkill === "writing" ? 150 : undefined,
      max_words: detectedSkill === "writing" ? 200 : undefined,
      options,
    };
  });
}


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
    const body: ParseBulkQuestionsPayload = await req.json();
    const rawText = (body.rawText || "").trim();

    if (!rawText) {
      return NextResponse.json(
        { error: "متن ورودی خالی است. لطفاً متن سوالات را پیست نمایید." },
        { status: 400 }
      );
    }

    const defaultExam: ExamKey = body.defaultExam || "celpip";
    const defaultSkill: SkillKey = body.defaultSkill || "writing";
    const defaultDiff: Difficulty = body.defaultDifficulty || "Medium";

    const apiKey = process.env.OPENROUTER_API_KEY || process.env.GEMINI_API_KEY;

    if (!apiKey) {
      const fallbackQuestions = heuristicBulkSplit(rawText, defaultExam, defaultSkill, defaultDiff);
      return NextResponse.json({
        success: true,
        count: fallbackQuestions.length,
        questions: fallbackQuestions,
        is_fallback: true,
      });
    }

    const systemPrompt = `You are a certified senior exam architect and bulk data parser for IRCC language tests: CELPIP General, PTE Core, TCF Canada, and TEF Canada.
Your task is to analyze the admin's unformatted, raw pasted text containing one or MULTIPLE practice questions.
You must split, extract, and clean every individual question into a standardized JSON structure.

Target Default Exam: ${defaultExam}
Target Default Skill: ${defaultSkill}

For EACH extracted question, return an object in the "questions" array with:
- "exam_type": "celpip" | "pte" | "tcf" | "tef" (auto-detected from content or fallback to default)
- "skill": "speaking" | "writing" | "reading" | "listening"
- "task_code": official task code (e.g. for CELPIP: "celpip_w1", "celpip_w2", "celpip_s1".."celpip_s8"; for PTE: "ra", "rs", "di", "rl", "asq", "swt", "we"; for TCF: "tcf_ee1".."tcf_ee3", "tcf_eo1".."tcf_eo3"; for TEF: "tef_ee1", "tef_ee2", "tef_eo1", "tef_eo2")
- "task_title": descriptive title of the task type
- "title": concise English or French title summarizing the prompt theme (e.g. "Complaint about Noise", "Employee Training Survey")
- "difficulty": "Easy" | "Medium" | "Hard"
- "frequency": "High" | "Medium" | "Low"
- "prompt_text": clean, well-formatted question prompt instructions (including bullet points if applicable). Remove irrelevant scraper garbage or website watermarks.
- "passage_text": reading passage, dialogue, or background text (or empty string if not applicable)
- "options": array of string choices if this is a multiple-choice question (or empty array)
- "correct_answer": correct option letter/text if provided (or empty string)
- "sample_answer": high-scoring model answer or Band 9 / CLB 9 / C1 answer if included in the text (or empty string)
- "duration_seconds": standard time limit in seconds (e.g. 1620 for CELPIP writing email, 600 for PTE SWT, 540 for PTE WE, 60 for CELPIP speaking)
- "prep_seconds": preparation time in seconds for speaking items (e.g. 30 or 60)
- "min_words": minimum word count for writing tasks (e.g. 150 or 25)
- "max_words": maximum word count for writing tasks (e.g. 200 or 50)

Return STRICT valid JSON only:
{
  "questions": [
    ...
  ]
}`;

    const userMessage = `Raw Pasted Text:\n"""\n${rawText}\n"""`;

    let rawJson = "";

    const isDirectGemini = !process.env.OPENROUTER_API_KEY && !!process.env.GEMINI_API_KEY;

    if (isDirectGemini) {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${process.env.GEMINI_API_KEY}`;
      const res = await fetch(geminiUrl, {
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

      if (!res.ok) throw new Error(`Gemini API error: ${res.statusText}`);
      const data = await res.json();
      rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    } else {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://linguaprep.ai",
          "X-Title": "LinguaPrep AI Bulk Question Parser",
        },
        body: JSON.stringify({
          model: "openai/gpt-4o-mini",
          response_format: { type: "json_object" },
          temperature: 0.2,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userMessage },
          ],
        }),
      });

      if (!res.ok) throw new Error(`OpenRouter API error: ${res.statusText}`);
      const data = await res.json();
      rawJson = data?.choices?.[0]?.message?.content || "";
    }

    const cleaned = rawJson.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    const parsed = JSON.parse(cleaned);

    const questionsList = Array.isArray(parsed?.questions) ? parsed.questions : [];

    if (questionsList.length === 0) {
      const fallback = heuristicBulkSplit(rawText, defaultExam, defaultSkill, defaultDiff);
      return NextResponse.json({
        success: true,
        count: fallback.length,
        questions: fallback,
        is_fallback: true,
      });
    }

    // Normalize and assign unique IDs to each parsed question
    const normalizedQuestions: ParsedQuestionItem[] = questionsList.map((q: any, i: number) => {
      const exam = canonicalExamKey(q.exam_type) || defaultExam;
      const skill: SkillKey = ["speaking", "writing", "reading", "listening"].includes(q.skill?.toLowerCase())
        ? (q.skill.toLowerCase() as SkillKey)
        : defaultSkill;

      return {
        id: `bulk_${exam}_${skill}_${Date.now()}_${i + 1}`,
        exam_type: exam,
        skill,
        task_code: q.task_code || `${exam}_${skill}_t1`,
        task_title: q.task_title || (skill === "writing" ? "Writing Task" : "Speaking Task"),
        title: q.title || `Imported Item ${i + 1}`,
        difficulty: (["Easy", "Medium", "Hard"].includes(q.difficulty) ? q.difficulty : defaultDiff) as Difficulty,
        frequency: (["High", "Medium", "Low"].includes(q.frequency) ? q.frequency : "High") as "High" | "Medium" | "Low",
        prompt_text: q.prompt_text || "",
        passage_text: q.passage_text || undefined,
        options: Array.isArray(q.options) && q.options.length > 0 ? q.options : undefined,
        correct_answer: q.correct_answer || undefined,
        sample_answer: q.sample_answer || undefined,
        duration_seconds: Number(q.duration_seconds) || (skill === "writing" ? 1620 : 60),
        prep_seconds: Number(q.prep_seconds) || (skill === "speaking" ? 30 : 0),
        min_words: q.min_words ? Number(q.min_words) : undefined,
        max_words: q.max_words ? Number(q.max_words) : undefined,
      };
    });

    return NextResponse.json({
      success: true,
      count: normalizedQuestions.length,
      questions: normalizedQuestions,
    });
  } catch (error: unknown) {
    console.error("[parse-bulk-questions] Error:", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "خطا در پردازش هوشمند دسته‌جمعی سوالات",
      },
      { status: 500 }
    );
  }
}