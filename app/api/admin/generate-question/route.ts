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

export interface GenerateQuestionPayload {
  exam: ExamKey;
  skill: SkillKey;
  taskCode: string;
  taskTitle?: string;
  targetBenchmark?: string; // e.g. "CLB 8", "CLB 9+", "NCLC 7"
  difficulty?: Difficulty;
  topicTheme?: string; // e.g. "Workplace", "Technology", "Community", "Education"
  customInstructions?: string;
}

/**
 * Builds blueprint constraints specific to the exam and task.
 */
function getBlueprintInstructions(
  exam: ExamKey,
  skill: SkillKey,
  taskCode: string,
  targetBenchmark: string
): string {
  const isFrench = exam === "tcf" || exam === "tef";

  if (exam === "celpip") {
    if (skill === "writing") {
      if (taskCode.includes("w2") || taskCode.includes("survey")) {
        return `Official CELPIP Writing Task 2 (Responding to Survey Questions):
- Word count: 150–200 words.
- Scenario: Workplace or city council dilemma presenting Option A vs Option B.
- Prompt must clearly explain both options and instruct the candidate to choose one and support it with two strong reasons and examples.
- Time limit: 26 minutes (1560 seconds).
- Include an exemplary Band 9+ model response demonstrating varied vocabulary and complex sentence structures.`;
      }
      return `Official CELPIP Writing Task 1 (Writing an Email):
- Word count: 150–200 words.
- Context: Formal or semi-formal email (e.g. to a manager, landlord, city official, or customer service).
- Must contain a scenario statement followed by EXACTLY THREE (3) explicit bullet point instructions the candidate must address.
- Time limit: 27 minutes (1620 seconds).
- Include a high-scoring Band 9+ model email with greeting, 3 structured paragraphs addressing each bullet, and professional sign-off.`;
    }

    if (skill === "speaking") {
      return `Official CELPIP Speaking Task:
- Include realistic Canadian context (community event, housing advice, workplace proposal, difficult situation).
- Prep time: 30 seconds (or 60 seconds for Task 5/Task 8).
- Speaking duration: 60 seconds (or 90 seconds for Task 1).
- Include a high-scoring CLB 9+ model spoken response with natural discourse markers and fluent cadence.`;
    }
  }

  if (exam === "pte") {
    if (skill === "writing") {
      if (taskCode === "swt" || taskCode.includes("summarize")) {
        return `Official PTE Core Summarize Written Text (SWT):
- Passage length: 150–250 words on a scientific, environmental, or business topic.
- Instructions: Candidate has 10 minutes (600 seconds) to write ONE single sentence (between 25 and 50 words) that captures the main idea.
- Include a flawless single-sentence model summary (35–45 words) using semicolons or coordinating conjunctions.`;
      }
      return `Official PTE Core Write Email:
- Scenario: A workplace or academic situation requiring an email.
- Instructions: Must include exactly 3 bullet points with specific details to request/explain.
- Time limit: 9 minutes (540 seconds). Word count: ~100 words (80–120 words).
- Include a high-scoring model email meeting all 3 bullet requirements.`;
    }

    if (skill === "speaking") {
      if (taskCode === "ra" || taskCode.includes("read_aloud")) {
        return `Official PTE Core Read Aloud:
- Short passage: 50–65 words with natural academic/civic phrasing.
- Prep time: 35 seconds. Speaking time: 40 seconds.`;
      }
      if (taskCode === "rs" || taskCode.includes("repeat_sentence")) {
        return `Official PTE Core Repeat Sentence:
- Sentence length: 11–14 words.
- Workplace, campus, or transit announcement context.`;
      }
      if (taskCode === "di" || taskCode.includes("describe_image")) {
        return `Official PTE Core Describe Image:
- Generate a descriptive scenario with bar chart data or visual trends.
- Include chart title, axes, and 3 key trends. Prep: 25s, Speaking: 40s.`;
      }
    }
  }

  if (isFrench) {
    if (skill === "writing") {
      return `Official ${exam.toUpperCase()} Canada Expression Écrite:
- Must be written in proper, natural French.
- Formal or semi-formal French letter, blog post, or opinion article.
- Appropriate for ${targetBenchmark} level.
- Include a high-scoring model French text using varied connectors (d'ailleurs, en outre, néanmoins).`;
    }
    if (skill === "speaking") {
      return `Official ${exam.toUpperCase()} Canada Expression Orale:
- Written in French.
- Roleplay or persuasive prompt: candidate interacts with an examiner playing a shop owner, organizer, or colleague.
- Include a high-scoring model response in French with appropriate polite registers (vouvoiement).`;
    }
  }

  // Reading or Listening defaults
  return `Official ${exam.toUpperCase()} ${skill} test item:
- Reading passage (200–300 words) or Listening audio script (150–250 words).
- Include 4 distinct multiple-choice options (A, B, C, D) with exactly one unambiguously correct answer.
- Include an informative Persian explanation (explanation_fa) breaking down why the correct answer is right.`;
}

/**
 * Deterministic template generator if AI keys are unavailable.
 */
function generateTemplateFallback(payload: GenerateQuestionPayload): ExamQuestion {
  const { exam, skill, taskCode, targetBenchmark = "CLB 8", difficulty = "Medium", topicTheme = "Workplace" } = payload;
  const isFrench = exam === "tcf" || exam === "tef";
  const timestamp = Date.now();

  if (skill === "writing") {
    if (exam === "celpip") {
      return {
        id: `gen_celpip_w1_${timestamp}`,
        exam_type: "celpip",
        skill: "writing",
        task_code: taskCode || "celpip_w1",
        task_title: "CELPIP Task 1: Writing an Email",
        title: `Workplace Communication: ${topicTheme}`,
        difficulty,
        frequency: "High",
        duration_seconds: 1620,
        min_words: 150,
        max_words: 200,
        content: {
          prompt_text: `You recently noticed that your company's current policy regarding ${topicTheme.toLowerCase()} is causing delays and confusion among team members. Write an email to your department manager to address this issue.\n\nIn your email:\n• Explain the specific problems employees are currently experiencing.\n• Propose a practical and modern solution to update the policy.\n• Suggest an appropriate time for a brief follow-up meeting this week.`,
          sample_answer: `Dear Ms. Henderson,\n\nI am writing to bring your attention to several operational challenges our department is facing regarding our current ${topicTheme.toLowerCase()} guidelines. Over the past three weeks, several team members have encountered noticeable delays that have directly impacted project milestones.\n\nFirstly, the lack of centralized digital documentation has resulted in duplicate efforts across teams. To resolve this, I recommend adopting an automated workflow system, which would streamline approvals and improve overall transparency. Furthermore, implementing a bi-weekly briefing would keep everyone aligned.\n\nCould we arrange a brief fifteen-minute discussion this Thursday morning to review this proposal in detail? Thank you for your leadership and support.\n\nSincerely,\nAlex Morgan`,
          explanation_fa: `این سوال طبق استانداردهای رسمی تسک ۱ نگارش سلپیپ طراحی شده و شامل هر ۳ بند الزامی (مشکلات، راهکار، و درخواست جلسه) است.`,
        },
      };
    }
  }

  // General fallback
  return {
    id: `gen_${exam}_${skill}_${timestamp}`,
    exam_type: exam,
    skill,
    task_code: taskCode || "general_task",
    task_title: payload.taskTitle || `${exam.toUpperCase()} ${skill.toUpperCase()} Task`,
    title: `${topicTheme} Practice Prompt`,
    difficulty,
    frequency: "High",
    duration_seconds: skill === "writing" ? 1620 : 60,
    prep_seconds: skill === "speaking" ? 30 : 0,
    content: {
      prompt_text: isFrench
        ? `Dans le cadre de votre projet d'immigration, vous souhaitez exprimer votre point de vue sur le thème suivant : « ${topicTheme} ». Présentez vos arguments de façon structurée et nuancée.`
        : `Consider the impact of ${topicTheme.toLowerCase()} on modern Canadian society. Explain your viewpoint with specific examples and well-developed supporting arguments.`,
      sample_answer: isFrench
        ? `Il ne fait aucun doute que ce sujet revêt une importance primordiale dans notre société contemporaine. D'une part, cela favorise l'intégration et l'efficacité collective. D'autre part, cela exige une vigilance constante afin d'éviter tout déséquilibre.`
        : `It is evident that this topic plays a critical role in today's society. On the one hand, proactive measures encourage collaboration and productivity. On the other hand, careful balance is required to ensure long-term sustainability.`,
      explanation_fa: `صورت سوال استاندارد مطابق با سنجه‌های رسمی سطح ${targetBenchmark} تنظیم شده است.`,
    },
  };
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
    const payload: GenerateQuestionPayload = await req.json();
    const {
      exam,
      skill,
      taskCode,
      taskTitle = "Practice Task",
      targetBenchmark = "CLB 8",
      difficulty = "Medium",
      topicTheme = "Workplace",
      customInstructions,
    } = payload;

    if (!exam || !skill || !taskCode) {
      return NextResponse.json(
        { error: "پارامترهای exam, skill و taskCode الزامی هستند." },
        { status: 400 }
      );
    }

    const apiKey = process.env.OPENROUTER_API_KEY || process.env.GEMINI_API_KEY;

    if (!apiKey) {
      const fallback = generateTemplateFallback(payload);
      return NextResponse.json({
        success: true,
        question: fallback,
        is_fallback: true,
      });
    }

    const isFrench = exam === "tcf" || exam === "tef";
    const blueprintNotes = getBlueprintInstructions(exam, skill, taskCode, targetBenchmark);

    const systemPrompt = `You are a certified senior test designer and official item writer for Canadian immigration language exams: CELPIP General, PTE Core, TCF Canada, and TEF Canada.
Your goal is to generate a pristine, official-grade, 100% blueprint-compliant practice question.

Exam: ${exam.toUpperCase()}
Skill: ${skill.toUpperCase()}
Task Code: ${taskCode}
Task Title: ${taskTitle}
Target Benchmark / Score: ${targetBenchmark}
Difficulty Level: ${difficulty}
Topic Theme: ${topicTheme}
${customInstructions ? `Custom Admin Instructions: ${customInstructions}` : ""}

Blueprint Constraints:
${blueprintNotes}

Rules:
1. For CELPIP/PTE English tests, prompts and sample answers MUST be in English.
2. For TCF/TEF Canada tests, prompts and sample answers MUST be in natural, formal French.
3. Include an insightful Persian explanation (explanation_fa) analyzing key strategies to score high on this prompt.
4. If this is a multiple choice question (e.g. reading/listening), include 4 distinct options in "options" and the correct one in "correct_answer".
5. For writing tasks, provide an authentic, flawless CLB 9+ / NCLC 8+ model response in "sample_answer".
6. Return a STRICT valid JSON object matching this schema without any markdown backticks:

{
  "title": string, // Concise English/French title summarizing the question topic
  "difficulty": "Easy" | "Medium" | "Hard",
  "frequency": "High" | "Medium" | "Low",
  "prompt_text": string, // Clear, well-formatted prompt instructions with bullet points if applicable
  "passage_text": string, // Reading/listening passage if applicable (otherwise omit or empty string)
  "options": string[], // 4 choices if MCQ (otherwise empty array)
  "correct_answer": string, // Correct answer if MCQ/FIB (otherwise empty string)
  "sample_answer": string, // Exemplary Band 9+ / C1 model response
  "explanation_fa": string, // Strategic scoring advice in Persian
  "duration_seconds": number, // Standard official exam timer in seconds
  "prep_seconds": number, // Speaking prep time in seconds (or 0)
  "min_words": number, // Minimum word count (or 0)
  "max_words": number // Maximum word count (or 0)
}`;

    const userMessage = `Please generate an official-quality ${exam.toUpperCase()} ${skill} question for task "${taskTitle}" (${taskCode}) focused on the theme of "${topicTheme}".`;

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
            temperature: 0.3,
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
          "X-Title": "LinguaPrep AI Question Generator",
        },
        body: JSON.stringify({
          model: "openai/gpt-4o-mini",
          response_format: { type: "json_object" },
          temperature: 0.3,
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

    const timestamp = Date.now();
    const generatedQuestion: ExamQuestion = {
      id: `gen_${exam}_${taskCode}_${timestamp}`,
      exam_type: exam,
      skill,
      task_code: taskCode,
      task_title: taskTitle,
      title: parsed.title || `${topicTheme} Prompt`,
      difficulty: (["Easy", "Medium", "Hard"].includes(parsed.difficulty) ? parsed.difficulty : difficulty) as Difficulty,
      frequency: (["High", "Medium", "Low"].includes(parsed.frequency) ? parsed.frequency : "High") as "High" | "Medium" | "Low",
      duration_seconds: Number(parsed.duration_seconds) || (skill === "writing" ? 1620 : 60),
      prep_seconds: Number(parsed.prep_seconds) || (skill === "speaking" ? 30 : undefined),
      min_words: parsed.min_words ? Number(parsed.min_words) : undefined,
      max_words: parsed.max_words ? Number(parsed.max_words) : undefined,
      content: {
        prompt_text: parsed.prompt_text || "",
        passage_text: parsed.passage_text || undefined,
        options: Array.isArray(parsed.options) && parsed.options.length > 0 ? parsed.options : undefined,
        correct_answer: parsed.correct_answer || undefined,
        sample_answer: parsed.sample_answer || undefined,
        explanation_fa: parsed.explanation_fa || undefined,
      },
    };

    return NextResponse.json({
      success: true,
      question: generatedQuestion,
    });
  } catch (error: unknown) {
    console.error("[generate-question API] Error:", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "خطا در تولید هوشمند سوال با هوش مصنوعی",
      },
      { status: 500 }
    );
  }
}