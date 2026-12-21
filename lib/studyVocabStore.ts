export type StudyExamMode = "practice" | "simulator" | "mock";

export interface SavedStudyVocabItem {
  id: string;
  text: string;
  translation: string;
  synonyms?: string[];
  grammarNote?: string;
  contextSentence: string;
  exam: string;
  taskCode: string;
  mode: StudyExamMode;
  timestamp: string;
}

const STORAGE_KEY = "linguaprep_saved_study_vocab_v1";

export function loadSavedStudyVocab(): SavedStudyVocabItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStudyVocabItem(
  item: Omit<SavedStudyVocabItem, "id" | "timestamp">
): SavedStudyVocabItem {
  const existing = loadSavedStudyVocab();
  const normalized = item.text.trim().toLowerCase();
  const now = new Date().toISOString();

  const existingIdx = existing.findIndex(
    (entry) =>
      entry.text.trim().toLowerCase() === normalized &&
      entry.exam.toLowerCase() === item.exam.toLowerCase()
  );

  const saved: SavedStudyVocabItem = {
    ...item,
    id:
      existingIdx >= 0
        ? existing[existingIdx].id
        : `sv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    text: item.text.trim(),
    timestamp: now,
  };

  let next: SavedStudyVocabItem[];
  if (existingIdx >= 0) {
    next = [...existing];
    next[existingIdx] = saved;
  } else {
    next = [saved, ...existing].slice(0, 500);
  }

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(
        new CustomEvent("study-vocab-updated", { detail: saved })
      );
    } catch {
      // ignore storage quota errors
    }
  }

  return saved;
}

export function isStudyVocabSaved(text: string, exam?: string): boolean {
  const norm = text.trim().toLowerCase();
  if (!norm) return false;
  return loadSavedStudyVocab().some(
    (item) =>
      item.text.trim().toLowerCase() === norm &&
      (!exam || item.exam.toLowerCase() === exam.toLowerCase())
  );
}

export function removeStudyVocabItem(idOrText: string): void {
  if (typeof window === "undefined") return;
  const target = idOrText.trim().toLowerCase();
  if (!target) return;
  const existing = loadSavedStudyVocab();
  const next = existing.filter(
    (item) =>
      item.id.toLowerCase() !== target &&
      item.text.trim().toLowerCase() !== target
  );
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent("study-vocab-updated"));
  } catch {
    // ignore storage errors
  }
}
