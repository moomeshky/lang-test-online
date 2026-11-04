import { NextResponse } from "next/server";
import { getSupabaseClient, type UserEssayRecord } from "@/lib/supabase";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      skill = "reading",
      examType = "CELPIP",
      taskTitle = "Comprehension Quiz",
      correctCount = 0,
      totalCount = 1,
      percentage = 0,
      wrongQuestions = [],
      userId = "default_candidate",
    } = body as {
      skill?: string;
      examType?: string;
      taskTitle?: string;
      correctCount?: number;
      totalCount?: number;
      percentage?: number;
      wrongQuestions?: {
        prompt: string;
        chosenAnswer: string;
        correctAnswer: string;
        explanationFa: string;
      }[];
      userId?: string;
    };

    const supabase = getSupabaseClient();
    if (!supabase) {
      return NextResponse.json({
        saved: false,
        reason: "Supabase client not configured; saved locally.",
      });
    }

    const clbOrNclcEstimate =
      percentage >= 90
        ? 10
        : percentage >= 75
          ? 9
          : percentage >= 60
            ? 7
            : 5;

    const record: UserEssayRecord = {
      user_id: userId,
      exam_type: examType,
      task_title: `[${skill.toUpperCase()}] ${taskTitle} (${correctCount}/${totalCount} — ${percentage}%)`,
      user_response: `Completed ${skill} exam set: ${correctCount} out of ${totalCount} correct (${percentage}%).`,
      word_count: totalCount,
      score: clbOrNclcEstimate,
      dimension_scores: {
        accuracy_percent: percentage,
        correct_count: correctCount,
        total_questions: totalCount,
      },
      corrections: wrongQuestions.map((w) => ({
        original: w.chosenAnswer,
        corrected: w.correctAnswer,
        explanation: `${w.prompt} — ${w.explanationFa}`,
        type: skill,
      })),
    };

    const { error } = await supabase.from("user_essays").insert([record]);
    if (error) {
      return NextResponse.json({ saved: false, error: error.message });
    }

    return NextResponse.json({ saved: true, score: clbOrNclcEstimate });
  } catch (err) {
    return NextResponse.json(
      {
        saved: false,
        error: err instanceof Error ? err.message : "Unexpected error",
      },
      { status: 500 }
    );
  }
}

