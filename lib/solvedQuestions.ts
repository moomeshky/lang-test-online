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

export function clearSolvedQuestions(questionIds?: string[]) {
  if (typeof window === "undefined") return;
  try {
    if (!questionIds || questionIds.length === 0) {
      localStorage.removeItem("lang_solved_questions");
      localStorage.removeItem("linguaprep_solved_questions");
      return;
    }
    const removeSet = new Set(questionIds.map((id) => String(id).trim()));
    const solved = getSolvedQuestionIds();
    for (const qid of removeSet) {
      solved.delete(qid);
    }
    localStorage.setItem(
      "lang_solved_questions",
      JSON.stringify(Array.from(solved))
    );

    const legacyRaw = localStorage.getItem("linguaprep_solved_questions");
    if (legacyRaw) {
      const arr = JSON.parse(legacyRaw);
      if (Array.isArray(arr)) {
        const filtered = arr.filter(
          (item) => !removeSet.has(String(item).trim())
        );
        localStorage.setItem(
          "linguaprep_solved_questions",
          JSON.stringify(filtered)
        );
      }
    }
  } catch {
    // Ignore storage errors
  }
}

