import { getSupabaseServerClient } from "@/lib/supabase";

export type QaExamType = "celpip" | "pte_core" | "tcf" | (string & {});

export type QaEventSource =
  | "qa_gate"
  | "ai_eval"
  | "media_report"
  | "studio_repair"
  | (string & {});

export type QaEventSeverity = "info" | "warning" | "error" | "critical";

export type QaEventStatus = "open" | "resolved" | "ignored";

export interface QaEventInput {
  examType: QaExamType;
  source: QaEventSource;
  severity: QaEventSeverity;
  eventCode: string;
  message: string;
  taskCode?: string | null;
  questionId?: string | null;
  metadata?: Record<string, unknown>;
  status?: QaEventStatus;
}

/**
 * Safely inserts a QA/monitoring event into `public.qa_events` on the server.
 * Non-throwing and resilient: if credentials are missing or the migration has not
 * been applied yet, it logs a warning and returns `false` without disrupting callers.
 */
export async function logQaEvent(input: QaEventInput): Promise<boolean> {
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return false;
    }

    const row = {
      exam_type: String(input.examType || "unknown").trim().toLowerCase(),
      source: String(input.source || "unknown").trim(),
      severity: input.severity,
      task_code: input.taskCode ?? null,
      question_id: input.questionId ?? null,
      event_code: String(input.eventCode || "UNKNOWN").trim(),
      message: String(input.message || "").trim(),
      metadata: input.metadata ?? {},
      status: input.status ?? "open",
    };

    const { error } = await supabase.from("qa_events").insert(row);
    if (error) {
      if (process.env.NODE_ENV !== "production") {
        console.warn("[qaLogger] Failed to insert qa_event:", error.message);
      }
      return false;
    }
    return true;
  } catch (err) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(
        "[qaLogger] Unexpected error logging qa_event:",
        err instanceof Error ? err.message : String(err)
      );
    }
    return false;
  }
}
