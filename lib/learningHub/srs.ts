/**
 * Lightweight localStorage Leitner / Spaced Repetition (SRS) scheduler
 * for the CELPIP / PTE Core Active Learning Hub.
 */

export type LearningModuleId =
  | "templates"
  | "connectors"
  | "collocations"
  | "prepositions";

export type LearningExam = "celpip" | "pte_core";

export type SrsRating = "hard" | "good" | "easy";

export interface SrsCardState {
  id: string;
  module: LearningModuleId;
  dueAt: number; // epoch ms
  box: 1 | 2 | 3;
  streak: number;
  mastery: number; // 0..100
  lastReviewedAt: number;
}

export interface LearningCard {
  id: string;
  exam: LearningExam;
  module: LearningModuleId;
  category: string; // e.g. "W1 • Formal", "Contrast", "Workplace", "Verb + Prep"
  categoryFa?: string;
  promptFa: string; // Short Persian micro-instruction
  challengeEn: string; // English sentence/prompt with ___ or broken sentence
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  whyFa: string; // Concise 2-line Persian explanation ("چرا؟")
  wrongTrapEn: string; // ❌ Persian-speaker literal/common mistake
  naturalEn: string; // ✅ Natural high-scoring English
  practiceFixEn: string; // Full corrected/upgraded sentence for reinforcement
  practiceFixFa?: string; // Optional pre-written Persian translation of practiceFixEn
  optionFeedbackFa?: Record<string, string>; // Optional per-option Persian feedback keyed by option text
  clbCompare?: {
    clb7: string;
    clb10: string;
  };
}

export interface ModuleMasteryStats {
  total: number;
  reviewed: number;
  mastered: number;
  dueCount: number;
  percent: number;
}

export interface DailyStreakState {
  streak: number;
  reviewedToday: number;
  lastDate: string; // YYYY-MM-DD
}

const SRS_STORAGE_KEY = "lang_learning_hub_srs_v1";
const DAILY_STORAGE_KEY = "lang_learning_hub_daily_v1";
const DAY_MS = 24 * 60 * 60 * 1000;

function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function yesterdayIsoDate(): string {
  const d = new Date(Date.now() - DAY_MS);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function loadSrsMap(): Record<string, SrsCardState> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(SRS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveSrsMap(map: Record<string, SrsCardState>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SRS_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new Event("learning_hub_srs_updated"));
  } catch {}
}

export function getDailyStreak(): DailyStreakState {
  if (typeof window === "undefined") {
    return { streak: 0, reviewedToday: 0, lastDate: "" };
  }
  try {
    const raw = window.localStorage.getItem(DAILY_STORAGE_KEY);
    if (!raw) return { streak: 0, reviewedToday: 0, lastDate: "" };
    const parsed = JSON.parse(raw) as DailyStreakState;
    const today = todayIsoDate();
    const yest = yesterdayIsoDate();
    if (parsed.lastDate === today) return parsed;
    if (parsed.lastDate === yest) {
      return { streak: parsed.streak || 0, reviewedToday: 0, lastDate: parsed.lastDate };
    }
    return { streak: 0, reviewedToday: 0, lastDate: parsed.lastDate || "" };
  } catch {
    return { streak: 0, reviewedToday: 0, lastDate: "" };
  }
}

function bumpDailyStreak(): DailyStreakState {
  if (typeof window === "undefined") {
    return { streak: 0, reviewedToday: 0, lastDate: "" };
  }
  const today = todayIsoDate();
  const yest = yesterdayIsoDate();
  let current: DailyStreakState = { streak: 0, reviewedToday: 0, lastDate: "" };
  try {
    const raw = window.localStorage.getItem(DAILY_STORAGE_KEY);
    if (raw) current = JSON.parse(raw);
  } catch {}

  let next: DailyStreakState;
  if (current.lastDate === today) {
    next = {
      streak: Math.max(1, current.streak || 1),
      reviewedToday: (current.reviewedToday || 0) + 1,
      lastDate: today,
    };
  } else if (current.lastDate === yest) {
    next = {
      streak: (current.streak || 0) + 1,
      reviewedToday: 1,
      lastDate: today,
    };
  } else {
    next = {
      streak: 1,
      reviewedToday: 1,
      lastDate: today,
    };
  }

  try {
    window.localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function recordReview(
  id: string,
  module: LearningModuleId,
  rating: SrsRating
): SrsCardState {
  const now = Date.now();
  const map = loadSrsMap();
  const prev = map[id];

  let box: 1 | 2 | 3 = 1;
  let days = 1;
  let streak = 0;
  let mastery = 25;

  if (rating === "hard") {
    box = 1;
    days = 1;
    streak = 0;
    mastery = prev ? Math.max(20, prev.mastery - 15) : 25;
  } else if (rating === "good") {
    box = 2;
    days = 3;
    streak = (prev?.streak || 0) + 1;
    mastery = prev ? Math.min(85, Math.max(60, prev.mastery + 25)) : 65;
  } else {
    box = 3;
    days = 7;
    streak = (prev?.streak || 0) + 1;
    mastery = 100;
  }

  const nextState: SrsCardState = {
    id,
    module,
    dueAt: now + days * DAY_MS,
    box,
    streak,
    mastery,
    lastReviewedAt: now,
  };

  map[id] = nextState;
  bumpDailyStreak();
  saveSrsMap(map);
  return nextState;
}

/**
 * Returns number of cards currently due for review.
 * - When `cards` is passed, counts both overdue reviewed cards AND unseen cards (so Day 1 is actionable).
 * - When `cards` is omitted, counts stored reviewed cards whose `dueAt <= now`.
 */
export function getDueCount(
  module?: LearningModuleId,
  cards?: LearningCard[]
): number {
  const map = loadSrsMap();
  const now = Date.now();

  if (cards) {
    return cards.filter((c) => {
      if (module && c.module !== module) return false;
      const st = map[c.id];
      return !st || st.dueAt <= now;
    }).length;
  }

  return Object.values(map).filter(
    (st) => (!module || st.module === module) && st.dueAt <= now
  ).length;
}

export function getDueCards(
  cards: LearningCard[],
  module?: LearningModuleId
): LearningCard[] {
  const map = loadSrsMap();
  const now = Date.now();
  const filtered = module ? cards.filter((c) => c.module === module) : cards;

  const overdue: LearningCard[] = [];
  const unseen: LearningCard[] = [];

  for (const c of filtered) {
    const st = map[c.id];
    if (!st) unseen.push(c);
    else if (st.dueAt <= now) overdue.push(c);
  }

  // Sort overdue oldest-due first, then unseen
  overdue.sort((a, b) => (map[a.id]?.dueAt || 0) - (map[b.id]?.dueAt || 0));
  return [...overdue, ...unseen];
}

export function getMasteryStats(
  module: LearningModuleId,
  cards: LearningCard[]
): ModuleMasteryStats {
  const map = loadSrsMap();
  const now = Date.now();
  const modCards = cards.filter((c) => c.module === module);
  const total = modCards.length;
  if (total === 0) {
    return { total: 0, reviewed: 0, mastered: 0, dueCount: 0, percent: 0 };
  }

  let reviewed = 0;
  let mastered = 0;
  let dueCount = 0;
  let masterySum = 0;

  for (const c of modCards) {
    const st = map[c.id];
    if (!st) {
      dueCount++;
      continue;
    }
    reviewed++;
    masterySum += st.mastery;
    if (st.box === 3 || st.mastery >= 85) mastered++;
    if (st.dueAt <= now) dueCount++;
  }

  return {
    total,
    reviewed,
    mastered,
    dueCount,
    percent: Math.round(masterySum / total),
  };
}
