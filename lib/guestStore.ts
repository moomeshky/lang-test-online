import type { PracticeSubmissionRecord } from "./submissionsRepo";

export interface GuestSubmission {
  id: string;
  exam: string;
  skill: "speaking" | "writing" | "reading" | "listening";
  taskId: string;
  questionId?: string;
  promptText: string;
  userResponseText: string;
  audioUrl?: string | null;
  overallScore: number;
  benchmarkLevel: string;
  subScores: any;
  feedbackData: Record<string, any>;
  createdAt: string;
}

export interface GuestActivityState {
  submissions: GuestSubmission[];
  solvedQuestionIds: string[];
  diagnosticScores: Record<string, number>;
  activeExam: string;
  lastActiveTimestamp: number;
}

const GUEST_STORAGE_KEY = "lingua_guest_state_v1";

/**
 * Safe accessor for client localStorage
 */
function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Load raw guest state from localStorage
 */
export function loadGuestState(): GuestActivityState {
  const storage = getStorage();
  const defaultState: GuestActivityState = {
    submissions: [],
    solvedQuestionIds: [],
    diagnosticScores: {},
    activeExam: "celpip",
    lastActiveTimestamp: Date.now(),
  };

  if (!storage) return defaultState;

  try {
    const raw = storage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return defaultState;
    const parsed = JSON.parse(raw);
    return {
      submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
      solvedQuestionIds: Array.isArray(parsed.solvedQuestionIds) ? parsed.solvedQuestionIds : [],
      diagnosticScores: parsed.diagnosticScores || {},
      activeExam: parsed.activeExam || "celpip",
      lastActiveTimestamp: parsed.lastActiveTimestamp || Date.now(),
    };
  } catch (e) {
    console.warn("[GuestStore] Failed to read guest state:", e);
    return defaultState;
  }
}

/**
 * Persist guest state to localStorage and broadcast update event
 */
function saveGuestState(state: GuestActivityState): void {
  const storage = getStorage();
  if (!storage) return;

  try {
    storage.setItem(GUEST_STORAGE_KEY, JSON.stringify(state));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("guest_state_updated", { detail: state }));
    }
  } catch (e) {
    console.warn("[GuestStore] Failed to save guest state:", e);
  }
}

/**
 * Record a completed exercise/test submission in local guest storage
 */
export function recordGuestSubmission(
  submission: Omit<GuestSubmission, "id" | "createdAt"> & { id?: string }
): GuestSubmission {
  const state = loadGuestState();
  const newSubmission: GuestSubmission = {
    ...submission,
    id: submission.id || `guest_sub_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    createdAt: new Date().toISOString(),
  };

  // Add to submissions list (capped at last 25 to avoid storage overflow)
  const existingWithoutSame = state.submissions.filter(
    (s) => !(s.taskId === submission.taskId && s.questionId === submission.questionId)
  );
  const updatedSubmissions = [newSubmission, ...existingWithoutSame].slice(0, 25);

  // Mark question solved
  const questionKey = submission.questionId || submission.taskId;
  const updatedSolved = Array.from(new Set([...state.solvedQuestionIds, questionKey]));

  // Update diagnostic score map
  const updatedScores = {
    ...state.diagnosticScores,
    [submission.skill]: submission.overallScore,
  };

  const nextState: GuestActivityState = {
    ...state,
    submissions: updatedSubmissions,
    solvedQuestionIds: updatedSolved,
    diagnosticScores: updatedScores,
    activeExam: submission.exam || state.activeExam,
    lastActiveTimestamp: Date.now(),
  };

  saveGuestState(nextState);
  return newSubmission;
}

/**
 * Check if there are unsaved/unsynced guest submissions
 */
export function hasUnsyncedGuestData(): boolean {
  const state = loadGuestState();
  return state.submissions.length > 0;
}

/**
 * Retrieve count of guest submissions ready for cloud sync
 */
export function getGuestPendingCount(): number {
  const state = loadGuestState();
  return state.submissions.length;
}

/**
 * Retrieve all pending guest submissions
 */
export function getGuestSubmissions(): GuestSubmission[] {
  return loadGuestState().submissions;
}

/**
 * Check if a question is already marked as solved locally by a guest
 */
export function isQuestionSolvedByGuest(questionId: string): boolean {
  const state = loadGuestState();
  return state.solvedQuestionIds.includes(questionId);
}

/**
 * Get guest summary metrics for high-converting microcopy
 */
export function getGuestSummary(): {
  submissionCount: number;
  latestScore: number | null;
  latestBenchmark: string | null;
  latestSkill: string | null;
} {
  const state = loadGuestState();
  if (state.submissions.length === 0) {
    return {
      submissionCount: 0,
      latestScore: null,
      latestBenchmark: null,
      latestSkill: null,
    };
  }

  const latest = state.submissions[0];
  return {
    submissionCount: state.submissions.length,
    latestScore: latest.overallScore,
    latestBenchmark: latest.benchmarkLevel,
    latestSkill: latest.skill,
  };
}

/**
 * Clear guest submissions after successful hydration into authenticated account
 */
export function clearGuestSubmissions(): void {
  const state = loadGuestState();
  const nextState: GuestActivityState = {
    ...state,
    submissions: [],
  };
  saveGuestState(nextState);
}

/**
 * Completely reset guest storage
 */
export function resetAllGuestState(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(GUEST_STORAGE_KEY);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("guest_state_updated", { detail: null }));
    }
  } catch (e) {
    console.warn("[GuestStore] Reset error:", e);
  }
}

