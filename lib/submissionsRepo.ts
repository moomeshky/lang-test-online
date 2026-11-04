import { getSupabaseServerClient, getSupabaseClient } from "./supabase";
import type { ExamQuestion } from "./questionsRepo";

export interface PracticeSubmissionRecord {
  id?: string;
  user_id: string;
  exam: "pte_core" | "celpip" | "tcf_canada" | "tef_canada" | string;
  skill: "speaking" | "writing" | "reading" | "listening";
  task_id: string;
  question_id?: string | null;
  prompt_text: string;
  user_response_text: string;
  audio_url?: string | null;
  overall_score: number;
  benchmark_level: string; // e.g., 'CLB 8', 'B2', 'NCLC 7'
  sub_scores: any;
  feedback_data: Record<string, any>;
  created_at?: string;
}

export type PracticeSubmissionInsert = Omit<PracticeSubmissionRecord, "id" | "created_at">;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Validates whether a given string is a standard UUID.
 */
export function isValidUuid(id?: string | null): boolean {
  if (!id) return false;
  return UUID_REGEX.test(id.trim());
}

/**
 * Normalizes exam identifiers into the canonical database format:
 * 'pte_core' | 'celpip' | 'tcf_canada' | 'tef_canada'
 */
export function normalizeExamSlug(exam: string): string {
  const norm = (exam || "").toLowerCase().trim().replace(/[-\s]+/g, "_");
  if (norm.includes("pte")) return "pte_core";
  if (norm.includes("celpip")) return "celpip";
  if (norm.includes("tcf")) return "tcf_canada";
  if (norm.includes("tef")) return "tef_canada";
  return norm || "celpip";
}

/**
 * Persists an AI scoring result (Writing or Speaking) to Supabase table `practice_submissions`.
 * Handles both server-side execution (with optional candidate JWT or service role)
 * and guest fallbacks gracefully without interrupting practice runners.
 */
export async function savePracticeSubmission(
  submission: PracticeSubmissionInsert,
  authToken?: string
): Promise<{ success: boolean; id?: string; error?: string }> {
  try {
    if (!submission.user_id || !isValidUuid(submission.user_id)) {
      console.warn(
        `[SubmissionsRepo] Candidate not logged in or invalid user_id ('${submission.user_id}'). Skipping DB persistence.`
      );
      return { success: false, error: "Candidate not authenticated or invalid user_id" };
    }

    const supabase = typeof window !== "undefined"
      ? getSupabaseClient()
      : (getSupabaseServerClient(authToken) || getSupabaseClient());
    if (!supabase) {
      console.warn("[SubmissionsRepo] Supabase client unavailable. Submission was not persisted.");
      return { success: false, error: "Database client unavailable" };
    }

    const resolvedQuestionId = submission.question_id
      ? String(submission.question_id).trim()
      : (submission.task_id ? String(submission.task_id).trim() : null);

    const payload: Record<string, any> = {
      user_id: submission.user_id,
      exam: normalizeExamSlug(submission.exam),
      skill: submission.skill,
      task_id: submission.task_id || "general_task",
      question_id: resolvedQuestionId,
      prompt_text: submission.prompt_text || "",
      user_response_text: submission.user_response_text || "",
      audio_url: submission.audio_url || null,
      overall_score: Number(submission.overall_score) || 0,
      benchmark_level: submission.benchmark_level || "",
      sub_scores: submission.sub_scores ?? [],
      feedback_data: {
        ...(submission.feedback_data ?? {}),
        question_id: resolvedQuestionId,
      },
    };

    let { data, error } = await supabase
      .from("practice_submissions")
      .insert(payload)
      .select("id")
      .single();

    // If remote table doesn't have question_id column yet, retry without top-level question_id
    if (error && error.message && error.message.toLowerCase().includes("question_id")) {
      const fallbackPayload = { ...payload };
      delete fallbackPayload.question_id;
      const retry = await supabase
        .from("practice_submissions")
        .insert(fallbackPayload)
        .select("id")
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      console.error("[SubmissionsRepo] Supabase insert error:", error.message, error.details);
      return { success: false, error: error.message };
    }

    return { success: true, id: data?.id };
  } catch (err: any) {
    console.error("[SubmissionsRepo] Unexpected error during savePracticeSubmission:", err);
    return { success: false, error: err?.message || "Unknown error" };
  }
}

/**
 * Retrieves past practice submissions for a given candidate, with optional filters.
 */
export async function getCandidateSubmissions(
  userId: string,
  options?: {
    exam?: string;
    skill?: string;
    limit?: number;
    authToken?: string;
  }
): Promise<PracticeSubmissionRecord[]> {
  if (!isValidUuid(userId)) return [];

  try {
    const supabase = typeof window !== "undefined"
      ? getSupabaseClient()
      : (getSupabaseServerClient(options?.authToken) || getSupabaseClient());
    if (!supabase) return [];

    let query = supabase
      .from("practice_submissions")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (options?.exam) {
      query = query.eq("exam", normalizeExamSlug(options.exam));
    }
    if (options?.skill) {
      query = query.eq("skill", options.skill);
    }
    if (options?.limit) {
      query = query.limit(options.limit);
    }

    const { data, error } = await query;
    if (error) {
      console.error("[SubmissionsRepo] Query error:", error.message);
      return [];
    }

    return (data as PracticeSubmissionRecord[]) || [];
  } catch (err) {
    console.error("[SubmissionsRepo] Error fetching submissions:", err);
    return [];
  }
}

export interface QuestionAttemptStats {
  attempts_count: number;
  best_score: number | null;
  latest_score: number | null;
  benchmark_level: string | null;
  status: "completed" | "new";
  needs_improvement: boolean;
  last_attempted_at?: string | null;
}

/**
 * Determines whether a candidate's score needs improvement (e.g. Score < CLB 7).
 */
export function isScoreNeedsImprovement(
  bestScore: number | null,
  benchmarkLevel: string | null,
  exam?: string
): boolean {
  if (benchmarkLevel) {
    const raw = benchmarkLevel.trim().toUpperCase();

    // Check CLB / NCLC numeric levels, e.g. "CLB 5", "CLB 6", "NCLC 6.5"
    const clbMatch = raw.match(/(?:CLB|NCLC)\s*([0-9]+(?:\.[0-9]+)?)/i);
    if (clbMatch && clbMatch[1]) {
      const num = parseFloat(clbMatch[1]);
      if (!isNaN(num)) {
        return num < 7;
      }
    }

    // Check CEFR levels: A1, A2, B1 are below CLB 7 (B2 is CLB 7+)
    if (raw.includes("A1") || raw.includes("A2") || raw.includes("B1")) {
      return true;
    }
    if (raw.includes("B2") || raw.includes("C1") || raw.includes("C2")) {
      return false;
    }
  }

  if (bestScore !== null) {
    const normExam = (exam || "").toLowerCase();
    // PTE Core is on a 10-90 scale; CLB 7 is typically 59-60+
    if (normExam.includes("pte")) {
      return bestScore < 60;
    }
    // CELPIP is on 1-12 scale; CLB 7 is 7+
    if (normExam.includes("celpip")) {
      return bestScore < 7;
    }
    // Generic fallback: if score < 7 (or normalized percentage < 70%)
    if (bestScore <= 12) {
      return bestScore < 7;
    }
    if (bestScore <= 100) {
      return bestScore < 70;
    }
  }

  return false;
}

/**
 * Cross-references a list of task questions with the candidate's `practice_submissions`
 * to calculate attempt count, highest/latest scores, benchmark level, and improvement status.
 */
export async function getTaskQuestionsAttemptStats(params: {
  userId?: string | null;
  exam: string;
  skill: string;
  questions: ExamQuestion[];
  solvedSet?: Set<string>;
  authToken?: string;
}): Promise<Record<string, QuestionAttemptStats>> {
  const { userId, exam, skill, questions, solvedSet = new Set(), authToken } = params;
  const result: Record<string, QuestionAttemptStats> = {};

  // Default empty stats for all questions
  questions.forEach((q) => {
    const isSolved = solvedSet.has(q.id);
    result[q.id] = {
      attempts_count: isSolved ? 1 : 0,
      best_score: null,
      latest_score: null,
      benchmark_level: null,
      status: isSolved ? "completed" : "new",
      needs_improvement: false,
      last_attempted_at: null,
    };
  });

  if (!userId || !isValidUuid(userId)) {
    return result;
  }

  try {
    const supabase = typeof window !== "undefined"
      ? getSupabaseClient()
      : (getSupabaseServerClient(authToken) || getSupabaseClient());
    if (!supabase) return result;

    const normExam = normalizeExamSlug(exam);
    let query = supabase
      .from("practice_submissions")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (normExam) {
      query = query.eq("exam", normExam);
    }
    if (skill) {
      query = query.eq("skill", skill);
    }

    const { data, error } = await query;
    if (error || !data) {
      return result;
    }

    const submissions = data as Array<{
      id: string;
      task_id: string;
      question_id?: string | null;
      feedback_data?: Record<string, any>;
      prompt_text?: string;
      overall_score: number;
      benchmark_level?: string;
      created_at: string;
    }>;

    const cleanPrompt = (text?: string) =>
      (text || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 50);

    questions.forEach((q) => {
      const qId = String(q.id || "").toLowerCase().trim();
      const qNum = String(q.question_number || "").toLowerCase().trim();
      const qTask = String(q.task_code || "").toLowerCase().trim();
      const qPromptClean = cleanPrompt(q.content?.prompt_text || q.content?.passage_text);

      const matching = submissions.filter((sub) => {
        const subQId = String(sub.question_id || sub.feedback_data?.question_id || "").toLowerCase().trim();
        const subTaskId = String(sub.task_id || "").toLowerCase().trim();

        // 1. Exact Question ID match (casted to string, normalized)
        if (subQId && subQId === qId) return true;

        // 2. Direct task_id match to q.id (e.g. if question ID was stored in task_id)
        if (subTaskId && subTaskId === qId) return true;

        // 3. Normalized ID match (e.g. celpip-t1-s1 vs celpip_t1_s1)
        if (subQId && subQId.replace(/[-_]/g, "") === qId.replace(/[-_]/g, "")) return true;
        if (subTaskId && subTaskId.replace(/[-_]/g, "") === qId.replace(/[-_]/g, "")) return true;

        // 4. Question number match (e.g. "1" matches question_number "1")
        if (qNum && (subTaskId === qNum || subQId === qNum)) return true;

        // 5. Prompt text similarity match
        if (qPromptClean && sub.prompt_text) {
          const subClean = cleanPrompt(sub.prompt_text);
          if (subClean && (subClean.includes(qPromptClean) || qPromptClean.includes(subClean))) {
            return true;
          }
        }

        // 6. Task code match if questions list has only 1 question for that task
        if (qTask && subTaskId === qTask && questions.length === 1) {
          return true;
        }

        return false;
      });

      if (matching.length > 0) {
        const attempts_count = matching.length;
        const scores = matching
          .map((m) => Number(m.overall_score))
          .filter((s) => !isNaN(s));
        const best_score = scores.length > 0 ? Math.max(...scores) : null;
        const latest_score = matching[0] ? Number(matching[0].overall_score) : null;

        const bestSub = matching.find((m) => Number(m.overall_score) === best_score) || matching[0];
        const benchmark_level = bestSub?.benchmark_level || null;
        const needs_improvement = isScoreNeedsImprovement(best_score, benchmark_level, exam);

        result[qId] = {
          attempts_count,
          best_score,
          latest_score,
          benchmark_level,
          status: "completed",
          needs_improvement,
          last_attempted_at: matching[0]?.created_at || null,
        };
      }
    });

    return result;
  } catch (err) {
    console.warn("[getTaskQuestionsAttemptStats] Error querying submissions:", err);
    return result;
  }
}

