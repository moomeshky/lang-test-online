import { getSupabaseServerClient, getSupabaseClient } from "./supabase";
import type { ExamQuestion } from "./questionsRepo";
import { clearSolvedQuestions } from "./solvedQuestions";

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
  benchmark_level: string;
  sub_scores: any;
  feedback_data: Record<string, any>;
  created_at?: string;
}

export type PracticeSubmissionInsert = Omit<
  PracticeSubmissionRecord,
  "id" | "created_at"
>;

export interface QuestionAttemptStats {
  attempts_count: number;
  best_score: number | null;
  latest_score: number | null;
  correct_count?: number | null;
  total_count?: number | null;
  benchmark_level: string | null;
  status: "completed" | "new";
  needs_improvement: boolean;
  last_attempted_at?: string | null;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const LOCAL_STATS_STORAGE_KEY = "linguaprep_question_attempt_stats_v1";
const LOCAL_RESET_TIMESTAMPS_KEY = "linguaprep_question_reset_at_v1";

export function isValidUuid(id?: string | null): boolean {
  if (!id) return false;
  return UUID_REGEX.test(id.trim());
}

export function normalizeExamSlug(exam: string): string {
  const norm = (exam ? exam : "")
    .toLowerCase()
    .trim()
    .replace(/[-\s]+/g, "_");
  if (norm.includes("pte")) return "pte_core";
  if (norm.includes("celpip")) return "celpip";
  if (norm.includes("tcf")) return "tcf_canada";
  if (norm.includes("tef")) return "tef_canada";
  return norm ? norm : "celpip";
}

export function getLocalResetTimestampsMap(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_RESET_TIMESTAMPS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, string>;
  } catch {
    return {};
  }
}

/**
 * خواندن آمار تمرین‌ها (تعداد دفعات و آخرین نمره) از حافظه محلی مرورگر برای نمایش آنی
 */
export function getLocalQuestionStatsMap(): Record<
  string,
  QuestionAttemptStats
> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_STATS_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, QuestionAttemptStats>;
  } catch {
    return {};
  }
}

/**
 * ثبت فوری یک بار تمرین و نمره جدید برای یک سوال در کل وب‌سایت (به سبک APEUni)
 */
export function recordLocalQuestionAttempt(params: {
  questionId: string;
  score?: number | null;
  correctCount?: number | null;
  totalCount?: number | null;
  benchmarkLevel?: string | null;
  exam?: string;
}): QuestionAttemptStats | null {
  if (typeof window === "undefined" || !params.questionId) return null;
  try {
    const qId = params.questionId.trim();
    const map = getLocalQuestionStatsMap();
    const prev = map[qId];

    const prevCount = prev && prev.attempts_count > 0 ? prev.attempts_count : 0;
    const nextCount = prevCount + 1;

    const validTotal =
      typeof params.totalCount === "number" &&
      !isNaN(params.totalCount) &&
      params.totalCount > 0
        ? Math.round(params.totalCount)
        : null;

    const validCorrect =
      validTotal !== null &&
      typeof params.correctCount === "number" &&
      !isNaN(params.correctCount) &&
      params.correctCount >= 0
        ? Math.min(Math.round(params.correctCount), validTotal)
        : null;

    const numericScore =
      typeof params.score === "number" &&
      !isNaN(params.score) &&
      (params.score > 0 || (validTotal !== null && params.score >= 0))
        ? Math.round(params.score)
        : null;

    const latestScore =
      numericScore !== null
        ? numericScore
        : prev && prev.latest_score !== null
        ? prev.latest_score
        : null;

    const bestScore =
      numericScore !== null && prev && prev.best_score !== null
        ? Math.max(numericScore, prev.best_score)
        : numericScore !== null
        ? numericScore
        : prev
        ? prev.best_score
        : null;

    const benchmark = params.benchmarkLevel
      ? params.benchmarkLevel
      : prev
      ? prev.benchmark_level
      : null;

    const nowIso = new Date().toISOString();

    const updated: QuestionAttemptStats = {
      attempts_count: nextCount,
      best_score: bestScore,
      latest_score: latestScore,
      correct_count: validCorrect !== null ? validCorrect : prev?.correct_count ?? null,
      total_count: validTotal !== null ? validTotal : prev?.total_count ?? null,
      benchmark_level: benchmark,
      status: "completed",
      needs_improvement: isScoreNeedsImprovement(
        bestScore,
        benchmark,
        params.exam
      ),
      last_attempted_at: nowIso,
    };

    map[qId] = updated;
    window.localStorage.setItem(LOCAL_STATS_STORAGE_KEY, JSON.stringify(map));

    // پاک کردن زمان ریست قبلی برای این سوال در صورت تمرین مجدد
    const resetMap = getLocalResetTimestampsMap();
    if (resetMap[qId]) {
      delete resetMap[qId];
      window.localStorage.setItem(
        LOCAL_RESET_TIMESTAMPS_KEY,
        JSON.stringify(resetMap)
      );
    }

    window.dispatchEvent(new Event("question_stats_updated"));
    window.dispatchEvent(new Event("practice-submission-created"));
    return updated;
  } catch {
    return null;
  }
}

/**
 * ریست کردن وضعیت تمرین سوالات یک تسک خاص (دکمه Reset Prac Status در APEUni)
 */
export function resetTaskQuestionStats(questionIds: string[]): void {
  if (typeof window === "undefined") return;
  try {
    const cleanIds = questionIds.map((id) => String(id).trim()).filter(Boolean);
    const map = getLocalQuestionStatsMap();
    const resetMap = getLocalResetTimestampsMap();
    const nowIso = new Date().toISOString();

    cleanIds.forEach((id) => {
      delete map[id];
      resetMap[id] = nowIso;
    });

    window.localStorage.setItem(LOCAL_STATS_STORAGE_KEY, JSON.stringify(map));
    window.localStorage.setItem(
      LOCAL_RESET_TIMESTAMPS_KEY,
      JSON.stringify(resetMap)
    );

    // پاک کردن از هر دو کلید سوالات حل‌شده
    clearSolvedQuestions(cleanIds);

    // تلاش برای حذف رکوردهای متناظر از دیتابیس Supabase در پس‌زمینه برای کاربر لاگین‌شده
    const supabase = getSupabaseClient();
    if (supabase && cleanIds.length > 0) {
      supabase.auth
        .getSession()
        .then(async ({ data: { session } }) => {
          if (session?.user?.id) {
            try {
              await supabase
                .from("practice_submissions")
                .delete()
                .eq("user_id", session.user.id)
                .in("question_id", cleanIds);
            } catch {}
          }
        })
        .catch(() => {});
    }

    window.dispatchEvent(new Event("question_stats_updated"));
    window.dispatchEvent(new Event("practice-submission-created"));
  } catch {}
}

export async function savePracticeSubmission(
  submission: PracticeSubmissionInsert,
  authToken?: string
): Promise<{ success: boolean; id?: string; error?: string }> {
  try {
    const resolvedQuestionId = submission.question_id
      ? String(submission.question_id).trim()
      : submission.task_id
      ? String(submission.task_id).trim()
      : null;

    // اگر در محیط مرورگر هستیم، آمار محلی را هم بلافاصله آپدیت کن
    if (typeof window !== "undefined" && resolvedQuestionId) {
      recordLocalQuestionAttempt({
        questionId: resolvedQuestionId,
        score: submission.overall_score,
        correctCount:
          typeof submission.feedback_data?.correct_count === "number"
            ? submission.feedback_data.correct_count
            : null,
        totalCount:
          typeof submission.feedback_data?.total_count === "number"
            ? submission.feedback_data.total_count
            : null,
        benchmarkLevel: submission.benchmark_level,
        exam: submission.exam,
      });
    }

    if (!submission.user_id ? true : !isValidUuid(submission.user_id)) {
      return {
        success: false,
        error: "Candidate not authenticated or invalid user_id",
      };
    }

    const serverClient = getSupabaseServerClient(authToken);
    const supabase =
      typeof window !== "undefined"
        ? getSupabaseClient()
        : serverClient
        ? serverClient
        : getSupabaseClient();

    if (!supabase) {
      return { success: false, error: "Database client unavailable" };
    }

    const payload: Record<string, any> = {
      user_id: submission.user_id,
      exam: normalizeExamSlug(submission.exam),
      skill: submission.skill,
      task_id: submission.task_id ? submission.task_id : "general_task",
      question_id: resolvedQuestionId,
      prompt_text: submission.prompt_text ? submission.prompt_text : "",
      user_response_text: submission.user_response_text
        ? submission.user_response_text
        : "",
      audio_url: submission.audio_url ? submission.audio_url : null,
      overall_score: Number(submission.overall_score)
        ? Number(submission.overall_score)
        : 0,
      benchmark_level: submission.benchmark_level
        ? submission.benchmark_level
        : "",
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

    if (
      error &&
      error.message &&
      (error.message.toLowerCase().includes("question_id") ||
        error.message.toLowerCase().includes("uuid") ||
        error.code === "22P02" ||
        error.code === "42703")
    ) {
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
      console.warn("[SubmissionsRepo] Supabase insert notice:", error.message);
      return { success: false, error: error.message };
    }

    return { success: true, id: data?.id };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message ? err.message : "Unknown error",
    };
  }
}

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
    const serverClient = getSupabaseServerClient(options?.authToken);
    const supabase =
      typeof window !== "undefined"
        ? getSupabaseClient()
        : serverClient
        ? serverClient
        : getSupabaseClient();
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
    if (error) return [];

    return data ? (data as PracticeSubmissionRecord[]) : [];
  } catch {
    return [];
  }
}

export function isScoreNeedsImprovement(
  bestScore: number | null,
  benchmarkLevel: string | null,
  exam?: string
): boolean {
  if (benchmarkLevel) {
    const raw = benchmarkLevel.trim().toUpperCase();
    const clbMatch = raw.match(/(?:CLB|NCLC)\s*([0-9]+(?:\.[0-9]+)?)/i);
    if (clbMatch && clbMatch[1]) {
      const num = parseFloat(clbMatch[1]);
      if (!isNaN(num)) {
        return num < 7;
      }
    }
    if (
      [raw.includes("A1"), raw.includes("A2"), raw.includes("B1")].some(Boolean)
    ) {
      return true;
    }
    if (
      [raw.includes("B2"), raw.includes("C1"), raw.includes("C2")].some(Boolean)
    ) {
      return false;
    }
  }

  if (bestScore !== null) {
    const normExam = (exam ? exam : "").toLowerCase();
    if (normExam.includes("pte")) {
      return bestScore < 60;
    }
    if (normExam.includes("celpip")) {
      return bestScore < 7;
    }
    if (bestScore <= 12) {
      return bestScore < 7;
    }
    if (bestScore <= 100) {
      return bestScore < 70;
    }
  }

  return false;
}

export async function getTaskQuestionsAttemptStats(params: {
  userId?: string | null;
  exam: string;
  skill: string;
  questions: ExamQuestion[];
  solvedSet?: Set<string>;
  authToken?: string;
}): Promise<Record<string, QuestionAttemptStats>> {
  const {
    userId,
    exam,
    skill,
    questions,
    solvedSet = new Set(),
    authToken,
  } = params;
  const result: Record<string, QuestionAttemptStats> = {};
  const localMap = getLocalQuestionStatsMap();
  const resetMap = getLocalResetTimestampsMap();

  // ۱. مقداردهی اولیه با ترکیب LocalStorage و solvedSet
  questions.forEach((q) => {
    const localStat = localMap[q.id];
    const isSolved = solvedSet.has(q.id);

    if (localStat && localStat.attempts_count > 0) {
      result[q.id] = { ...localStat };
    } else {
      result[q.id] = {
        attempts_count: isSolved ? 1 : 0,
        best_score: null,
        latest_score: null,
        benchmark_level: null,
        status: isSolved ? "completed" : "new",
        needs_improvement: false,
        last_attempted_at: null,
      };
    }
  });

  if (!userId ? true : !isValidUuid(userId)) {
    return result;
  }

  try {
    const serverClient = getSupabaseServerClient(authToken);
    const supabase =
      typeof window !== "undefined"
        ? getSupabaseClient()
        : serverClient
        ? serverClient
        : getSupabaseClient();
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
    if (error ? true : !data) {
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

    const GENERIC_TASK_IDS = new Set([
      "speaking_task",
      "writing_task",
      "reading_task",
      "listening_task",
      "general_task",
      "read_aloud",
      "read-aloud",
      "repeat_sentence",
      "describe_image",
      "respond_situation",
      "respond_to_a_situation",
      "answer_short_question",
      "summarize_written_text",
      "write_email",
    ]);

    const cleanPrompt = (text?: string) =>
      (text ? text : "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "")
        .slice(0, 45);

    questions.forEach((q) => {
      const exactKey = q.id;
      const qIdLower = String(q.id ? q.id : "")
        .toLowerCase()
        .trim();
      const qPromptClean = cleanPrompt(
        q.content?.prompt_text
          ? q.content.prompt_text
          : q.content?.passage_text
      );
      const resetAtIso = resetMap[exactKey];
      const resetAtTime = resetAtIso ? new Date(resetAtIso).getTime() : 0;

      const matching = submissions.filter((sub) => {
        if (resetAtTime > 0 && sub.created_at) {
          const subTime = new Date(sub.created_at).getTime();
          if (!isNaN(subTime) && subTime <= resetAtTime) {
            return false;
          }
        }

        // Check feedback_data.question_id first so each submission maps strictly to its own q.id
        const fbQId = String(
          sub.feedback_data?.question_id ? sub.feedback_data.question_id : ""
        )
          .toLowerCase()
          .trim();

        if (fbQId && !GENERIC_TASK_IDS.has(fbQId)) {
          if (fbQId === qIdLower) return true;
          if (fbQId.replace(/[-_]/g, "") === qIdLower.replace(/[-_]/g, "")) {
            return true;
          }
          // Explicitly belongs to a different question ID — never bleed into this question
          return false;
        }

        const topQId = String(sub.question_id ? sub.question_id : "")
          .toLowerCase()
          .trim();

        if (topQId && !GENERIC_TASK_IDS.has(topQId)) {
          if (topQId === qIdLower) return true;
          if (topQId.replace(/[-_]/g, "") === qIdLower.replace(/[-_]/g, "")) {
            return true;
          }
          // Explicitly belongs to a different question ID
          return false;
        }

        const subTaskId = String(sub.task_id ? sub.task_id : "")
          .toLowerCase()
          .trim();

        if (subTaskId && !GENERIC_TASK_IDS.has(subTaskId) && subTaskId === qIdLower) {
          return true;
        }

        if (qPromptClean && qPromptClean.length >= 20 && sub.prompt_text) {
          const subClean = cleanPrompt(sub.prompt_text);
          if (
            subClean &&
            subClean.length >= 20 &&
            (subClean.includes(qPromptClean)
              ? true
              : qPromptClean.includes(subClean))
          ) {
            return true;
          }
        }

        return false;
      });

      if (matching.length > 0) {
        const localStat = localMap[exactKey];
        const dbMatchingCount = matching.length;
        const attempts_count = Math.max(
          localStat?.attempts_count || 0,
          dbMatchingCount
        );

        const scores = matching
          .map((m) => Number(m.overall_score))
          .filter((s) => !isNaN(s) && s > 0);

        const dbBest = scores.length > 0 ? Math.max(...scores) : null;
        const dbLatestScore =
          matching[0] && Number(matching[0].overall_score) > 0
            ? Number(matching[0].overall_score)
            : scores.length > 0
            ? scores[0]
            : null;

        const latest_score = localStat?.latest_score ?? dbLatestScore ?? null;

        const best_score =
          dbBest !== null &&
          localStat?.best_score !== null &&
          localStat?.best_score !== undefined
            ? Math.max(dbBest, localStat.best_score)
            : localStat?.best_score ?? dbBest ?? latest_score ?? null;

        const bestSub = matching[0];
        const benchmark_level =
          localStat?.benchmark_level ??
          (bestSub?.benchmark_level ? bestSub.benchmark_level : null);

        const needs_improvement = isScoreNeedsImprovement(
          best_score,
          benchmark_level,
          exam
        );

        const dbCorrect =
          typeof bestSub?.feedback_data?.correct_count === "number"
            ? bestSub.feedback_data.correct_count
            : null;
        const dbTotal =
          typeof bestSub?.feedback_data?.total_count === "number"
            ? bestSub.feedback_data.total_count
            : null;

        result[exactKey] = {
          attempts_count,
          best_score,
          latest_score,
          correct_count: localStat?.correct_count ?? dbCorrect ?? null,
          total_count: localStat?.total_count ?? dbTotal ?? null,
          benchmark_level,
          status: "completed",
          needs_improvement,
          last_attempted_at:
            localStat?.last_attempted_at ??
            (matching[0]?.created_at ? matching[0].created_at : null),
        };
      }
    });

    return result;
  } catch (err) {
    console.warn("[getTaskQuestionsAttemptStats] Notice:", err);
    return result;
  }
}