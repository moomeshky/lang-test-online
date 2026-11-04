"use client";

/**
 * Storage helper for tracking which practice questions a candidate has solved/attempted.
 */

export function getSolvedQuestionIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem("lang_solved_questions");
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

export function isQuestionSolved(questionId: string): boolean {
  if (!questionId) return false;
  return getSolvedQuestionIds().has(questionId);
}

export function markQuestionAsSolved(questionId: string) {
  if (typeof window === "undefined" || !questionId) return;
  try {
    const solved = getSolvedQuestionIds();
    solved.add(questionId);
    localStorage.setItem("lang_solved_questions", JSON.stringify(Array.from(solved)));
  } catch {
    // Ignore storage errors
  }
}

