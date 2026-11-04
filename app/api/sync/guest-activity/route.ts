import { NextResponse } from "next/server";
import { getSupabaseClient, getSupabaseServerClient } from "@/lib/supabase";
import { savePracticeSubmission } from "@/lib/submissionsRepo";
import type { GuestSubmission } from "@/lib/guestStore";

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get("authorization");
    let token: string | undefined;
    if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
      token = authHeader.substring(7).trim();
    }

    const body = await request.json();
    const {
      submissions = [],
      userId,
    }: {
      submissions: GuestSubmission[];
      userId?: string;
    } = body;

    // 1. Resolve user ID from token or body
    let authenticatedUserId = userId;

    if (token) {
      const serverClient = getSupabaseServerClient(token) || getSupabaseClient();
      if (serverClient) {
        const { data: { user } } = await serverClient.auth.getUser(token);
        if (user) {
          authenticatedUserId = user.id;
        }
      }
    }

    if (!authenticatedUserId) {
      return NextResponse.json(
        { error: "Authentication required to sync guest activity" },
        { status: 401 }
      );
    }

    if (!Array.isArray(submissions) || submissions.length === 0) {
      return NextResponse.json({
        syncedCount: 0,
        message: "No pending submissions to sync",
      });
    }

    // 2. Iterate and persist submissions
    let syncedCount = 0;
    const errors: string[] = [];

    for (const sub of submissions) {
      try {
        const res = await savePracticeSubmission(
          {
            user_id: authenticatedUserId,
            exam: sub.exam,
            skill: sub.skill,
            task_id: sub.taskId,
            question_id: sub.questionId || sub.taskId,
            prompt_text: sub.promptText,
            user_response_text: sub.userResponseText,
            audio_url: sub.audioUrl || null,
            overall_score: sub.overallScore,
            benchmark_level: sub.benchmarkLevel,
            sub_scores: sub.subScores,
            feedback_data: {
              ...(sub.feedbackData || {}),
              synced_from_guest_at: new Date().toISOString(),
            },
          },
          token
        );

        if (res.success) {
          syncedCount++;
        } else if (res.error) {
          errors.push(res.error);
        }
      } catch (err: any) {
        errors.push(err?.message || "Unknown persistence error");
      }
    }

    return NextResponse.json({
      success: true,
      syncedCount,
      totalReceived: submissions.length,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error: any) {
    console.error("[Guest Sync API] Error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to process guest sync" },
      { status: 500 }
    );
  }
}

