/**
 * Deterministic Objective Scoring & PTE Core 10–90 Scale Aggregation
 * Reuses official Jan 2026 PTE Core CLB alignment & negative-marking rules.
 */

import type { ExamQuestion } from "@/lib/questionsRepo";
import {
  hasPteNegativeMarking,
  pteCoreScoreToClb,
  type PteCoreSkill,
} from "@/data/pteCoreOfficialSpec";
import type {
  AssembledMockSlot,
  MockItemAnswer,
  MockItemScore,
  MockScoreReport,
} from "@/lib/mockEngine";

const LETTERS = ["A", "B", "C", "D", "E", "F", "G"];

export function normalizeChoiceText(s: string): string {
  return String(s || "")
    .trim()
    .replace(/^\(?\s*[A-G]\s*[).:\-–—]\s+/i, "")
    .replace(/^\(?\s*[1-9]\s*[).:\-–—]\s+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function resolveCorrectOptionValues(
  options: string[],
  rawAnswers: string | string[] | undefined
): string[] {
  const rawList = (Array.isArray(rawAnswers) ? rawAnswers : rawAnswers ? [rawAnswers] : [])
    .map((x) => String(x || "").trim())
    .filter(Boolean);
  if (rawList.length === 0 || options.length === 0) return rawList;

  const resolved = new Set<string>();
  const normOptions = options.map((o) => normalizeChoiceText(o));

  for (const ans of rawList) {
    if (options.includes(ans)) {
      resolved.add(ans);
      continue;
    }
    const letterMatch = ans.match(/^\(?([A-G])\)?[).:\-]?$/i);
    if (letterMatch) {
      const idx = LETTERS.indexOf(letterMatch[1].toUpperCase());
      if (idx >= 0 && idx < options.length) {
        resolved.add(options[idx]);
        continue;
      }
    }
    if (/^[1-7]$/.test(ans)) {
      const idx = parseInt(ans, 10) - 1;
      if (idx >= 0 && idx < options.length) {
        resolved.add(options[idx]);
        continue;
      }
    }
    const normAns = normalizeChoiceText(ans);
    if (normAns) {
      const matchedIdx = normOptions.findIndex((no) => no === normAns);
      if (matchedIdx >= 0) {
        resolved.add(options[matchedIdx]);
        continue;
      }
    }
    resolved.add(ans);
  }
  return Array.from(resolved);
}

function normalizeWord(w: string): string {
  return String(w || "")
    .toLowerCase()
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/gi, "")
    .trim();
}

export const OBJECTIVE_PTE_TASKS = new Set([
  "asq",
  "fib_rw",
  "mcm_r",
  "ro",
  "fib_r",
  "mcs_r",
  "mcm_l",
  "fib_l",
  "mcs_l",
  "smw",
  "hiw",
  "wfd",
]);

export const AI_PTE_TASKS = new Set(["ra", "rs", "di", "rts", "swt", "we", "sst"]);

export function scoreObjectivePteItem(
  slot: AssembledMockSlot,
  question: ExamQuestion | undefined,
  answer: MockItemAnswer | undefined
): MockItemScore {
  const tc = slot.taskCode.toLowerCase();
  const c = (question?.content || {}) as Record<string, any>;

  // 1. Answer Short Question (asq) — keyword/synonym match
  if (tc === "asq") {
    const accepted = [
      ...(Array.isArray(c.acceptable_answers) ? c.acceptable_answers : []),
      ...(Array.isArray(c.correct_answer)
        ? c.correct_answer
        : c.correct_answer
        ? [c.correct_answer]
        : []),
      c.sample_answer,
    ]
      .map((s) => normalizeWord(String(s || "")))
      .filter(Boolean);

    const userRaw = String(answer?.transcript || answer?.text || "").trim();
    const userNorm = normalizeWord(userRaw);
    const ok =
      Boolean(userNorm) &&
      accepted.some((a) => userNorm === a || userNorm.includes(a) || a.includes(userNorm));

    return {
      slotIndex: slot.slotIndex,
      questionId: slot.questionId,
      taskCode: tc,
      skill: slot.skill,
      kind: "objective",
      status: "graded",
      earned: ok ? 1 : 0,
      max: 1,
      correctDisplay: accepted[0] || String(c.correct_answer || "—"),
      userDisplay: userRaw || "(بدون پاسخ)",
    };
  }

  // 2. FIB tasks (fib_rw, fib_r, fib_l)
  if (tc === "fib_rw" || tc === "fib_r" || tc === "fib_l") {
    const blanks: Array<{ index?: number; correct_answer?: string }> = Array.isArray(c.blanks)
      ? c.blanks
      : [];
    const max = Math.max(1, blanks.length);
    const userBlanks = answer?.blanks || {};
    let earned = 0;
    const correctList: string[] = [];
    const userList: string[] = [];

    blanks.forEach((b, i) => {
      const idx = typeof b.index === "number" ? b.index : i + 1;
      const want = String(b.correct_answer || "").trim();
      const got = String(userBlanks[idx] || "").trim();
      correctList.push(`${idx}. ${want}`);
      userList.push(`${idx}. ${got || "—"}`);
      if (want && normalizeWord(got) === normalizeWord(want)) {
        earned++;
      }
    });

    return {
      slotIndex: slot.slotIndex,
      questionId: slot.questionId,
      taskCode: tc,
      skill: slot.skill,
      kind: "objective",
      status: "graded",
      earned,
      max,
      correctDisplay: correctList.join(" | "),
      userDisplay: userList.join(" | "),
    };
  }

  // 3. Re-order Paragraphs (ro) — +1 per correct adjacent pair
  if (tc === "ro") {
    const rawOrder = Array.isArray(c.correct_order)
      ? c.correct_order.map((x: any) => String(x).trim())
      : Array.isArray(c.paragraphs)
      ? c.paragraphs.map((p: any, idx: number) => String(p.id || p.label || idx + 1))
      : [];
    const max = Math.max(1, rawOrder.length - 1);
    const userOrder = Array.isArray(answer?.orderedIds)
      ? answer.orderedIds.map((x) => String(x).trim())
      : [];

    const validPairs = new Set<string>();
    for (let i = 0; i < rawOrder.length - 1; i++) {
      validPairs.add(`${rawOrder[i]}->${rawOrder[i + 1]}`);
    }
    let earned = 0;
    for (let i = 0; i < userOrder.length - 1; i++) {
      if (validPairs.has(`${userOrder[i]}->${userOrder[i + 1]}`)) {
        earned++;
      }
    }

    return {
      slotIndex: slot.slotIndex,
      questionId: slot.questionId,
      taskCode: tc,
      skill: slot.skill,
      kind: "objective",
      status: "graded",
      earned,
      max,
      correctDisplay: rawOrder.join(" → "),
      userDisplay: userOrder.length ? userOrder.join(" → ") : "(بدون پاسخ)",
    };
  }

  // 4. MCQ & Select Missing Word (mcm_r, mcs_r, mcm_l, mcs_l, smw)
  if (tc === "mcm_r" || tc === "mcs_r" || tc === "mcm_l" || tc === "mcs_l" || tc === "smw") {
    const firstMcq = Array.isArray(c.mcq_items) && c.mcq_items.length > 0 ? c.mcq_items[0] : null;
    const options: string[] = Array.isArray(firstMcq?.options)
      ? firstMcq.options
      : Array.isArray(c.options)
      ? c.options
      : [];
    const rawAns =
      firstMcq?.correct_answer ?? c.correct_answers ?? c.correct_answer ?? [];
    const want = resolveCorrectOptionValues(options, rawAns);
    const sel = Array.isArray(answer?.selectedOptions) ? answer.selectedOptions : [];
    const neg = hasPteNegativeMarking(tc);
    const multi = tc === "mcm_r" || tc === "mcm_l" || want.length > 1;

    let earned = 0;
    const max = Math.max(1, want.length);
    if (!multi) {
      earned = sel.length === 1 && want.includes(sel[0]) ? 1 : 0;
    } else {
      const right = sel.filter((x) => want.includes(x)).length;
      const wrong = sel.filter((x) => !want.includes(x)).length;
      earned = neg ? Math.max(0, right - wrong) : right;
    }

    return {
      slotIndex: slot.slotIndex,
      questionId: slot.questionId,
      taskCode: tc,
      skill: slot.skill,
      kind: "objective",
      status: "graded",
      earned,
      max,
      correctDisplay: want.join(" | ") || "—",
      userDisplay: sel.length ? sel.join(" | ") : "(بدون پاسخ)",
    };
  }

  // 5. Highlight Incorrect Words (hiw) — +1 / -1 (min 0)
  if (tc === "hiw") {
    const rawWrong = Array.isArray(c.correct_answer)
      ? c.correct_answer
      : typeof c.correct_answer === "string"
      ? c.correct_answer.split(/[,;\n]+/)
      : [];
    const wantWords = rawWrong
      .map((s: any) => normalizeWord(String(s || "").split("->")[0]))
      .filter(Boolean);
    const max = Math.max(1, wantWords.length);
    const userWords = (answer?.highlightedWords || []).map(normalizeWord).filter(Boolean);
    const wantSet = new Set(wantWords);
    let right = 0;
    let wrong = 0;
    const counted = new Set<string>();
    for (const w of userWords) {
      if (wantSet.has(w) && !counted.has(w)) {
        right++;
        counted.add(w);
      } else if (!wantSet.has(w)) {
        wrong++;
      }
    }
    const earned = Math.max(0, right - wrong);

    return {
      slotIndex: slot.slotIndex,
      questionId: slot.questionId,
      taskCode: tc,
      skill: slot.skill,
      kind: "objective",
      status: "graded",
      earned,
      max,
      correctDisplay: wantWords.join(", ") || "—",
      userDisplay: userWords.length ? userWords.join(", ") : "(بدون پاسخ)",
    };
  }

  // 6. Write from Dictation (wfd) — +1 per exact matching word
  if (tc === "wfd") {
    const targetText = String(c.correct_answer || c.audio_script || c.transcript || "").trim();
    const targetWords = targetText.split(/\s+/).map(normalizeWord).filter(Boolean);
    const userText = String(answer?.text || "").trim();
    const userWords = userText.split(/\s+/).map(normalizeWord).filter(Boolean);
    const max = Math.max(1, targetWords.length);

    // Count word-bag overlap (official PTE WFD awards +1 per correct word spelled accurately)
    const userFreq = new Map<string, number>();
    for (const w of userWords) userFreq.set(w, (userFreq.get(w) || 0) + 1);
    let earned = 0;
    for (const tw of targetWords) {
      const rem = userFreq.get(tw) || 0;
      if (rem > 0) {
        earned++;
        userFreq.set(tw, rem - 1);
      }
    }

    return {
      slotIndex: slot.slotIndex,
      questionId: slot.questionId,
      taskCode: tc,
      skill: slot.skill,
      kind: "objective",
      status: "graded",
      earned,
      max,
      correctDisplay: targetText || "—",
      userDisplay: userText || "(بدون پاسخ)",
    };
  }

  return {
    slotIndex: slot.slotIndex,
    questionId: slot.questionId,
    taskCode: tc,
    skill: slot.skill,
    kind: "objective",
    status: "graded",
    earned: 0,
    max: 1,
    correctDisplay: "—",
    userDisplay: "—",
  };
}

/**
 * Aggregates item-level objective & AI scores into Official PTE Core 10–90 skill & overall scores.
 */
export function buildPteMockScoreReport(
  slots: AssembledMockSlot[],
  itemScores: Record<string, MockItemScore>
): MockScoreReport {
  const buckets: Record<PteCoreSkill, { earned: number; max: number }> = {
    speaking: { earned: 0, max: 0 },
    writing: { earned: 0, max: 0 },
    reading: { earned: 0, max: 0 },
    listening: { earned: 0, max: 0 },
  };
  const pendingAiSlots: number[] = [];

  for (const slot of slots) {
    const sc = itemScores[String(slot.slotIndex)];
    if (!sc) continue;
    if (sc.status === "pending") {
      pendingAiSlots.push(slot.slotIndex);
    }
    const skill = slot.skill as PteCoreSkill;
    if (buckets[skill]) {
      buckets[skill].earned += sc.earned;
      buckets[skill].max += Math.max(1, sc.max);
    }
    // Cross-skill contribution (official PTE Core integrated scoring):
    // fib_rw contributes to Reading + Writing; wfd & sst contribute to Listening + Writing
    if (slot.taskCode === "fib_rw" || slot.taskCode === "wfd" || slot.taskCode === "sst") {
      buckets.writing.earned += sc.earned;
      buckets.writing.max += Math.max(1, sc.max);
    }
  }

  const toSkillSummary = (skill: PteCoreSkill) => {
    const { earned, max } = buckets[skill];
    const ratio = max > 0 ? Math.max(0, Math.min(1, earned / max)) : 0;
    const score90 = Math.round(10 + ratio * 80);
    const clbNum = pteCoreScoreToClb(skill, score90);
    return {
      score90,
      clb: clbNum === null ? "Below CLB 3" : `CLB ${clbNum}`,
      earned: Math.round(earned * 10) / 10,
      max: Math.round(max * 10) / 10,
    };
  };

  const speaking = toSkillSummary("speaking");
  const writing = toSkillSummary("writing");
  const reading = toSkillSummary("reading");
  const listening = toSkillSummary("listening");
  const overall90 = Math.round(
    (speaking.score90 + writing.score90 + reading.score90 + listening.score90) / 4
  );
  const overallClbNum = pteCoreScoreToClb("reading", overall90);

  return {
    overall90,
    overallClb: overallClbNum === null ? "Below CLB 3" : `CLB ${overallClbNum}`,
    skills: { speaking, writing, reading, listening },
    items: itemScores,
    pendingAiSlots,
    gradedAt: new Date().toISOString(),
  };
}
