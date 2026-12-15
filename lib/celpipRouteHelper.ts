import type { SkillKey } from "@/lib/questionsRepo";

export interface ResolvedCelpipRoute {
  /** Single-digit CELPIP part/task number ("1".."8") */
  taskNum: string;
  /** Canonical task_code e.g. "celpip_l4", "celpip_r1", "celpip_w2", "celpip_s5" */
  canonicalTaskCode: string;
  /** If rawTaskId was actually a question ID (e.g. "crawler_l_4_s01_b"), capture it here */
  directQuestionId: string | null;
}

const SKILL_PREFIX: Record<SkillKey, string> = {
  listening: "l",
  reading: "r",
  writing: "w",
  speaking: "s",
};

const SKILL_MAX_TASK: Record<SkillKey, number> = {
  listening: 6,
  reading: 4,
  writing: 2,
  speaking: 8,
};

/**
 * Safely resolves a CELPIP URL `[taskId]` segment which may be:
 *  - a plain part number: "4", "part4", "task-4"
 *  - a canonical task code: "celpip_l4", "celpip-l4", "l4"
 *  - a full question ID passed from a skill list: "crawler_l_4_s01_b", "celpip-r1-..."
 */
export function resolveCelpipTaskParam(
  rawTaskId: string | undefined | null,
  skill: SkillKey
): ResolvedCelpipRoute {
  const prefix = SKILL_PREFIX[skill];
  const maxNum = SKILL_MAX_TASK[skill];
  const raw = decodeURIComponent(String(rawTaskId || "1")).trim();
  const lower = raw.toLowerCase();

  let num: number | null = null;
  let isDirectId = false;

  // 1. Plain digit ("1".."8")
  if (/^\d+$/.test(lower)) {
    num = parseInt(lower, 10);
  }
  // 2. Canonical task code: "celpip_l4", "celpip-l4", "l4", "part4", "task_4"
  else if (
    new RegExp(`^(?:celpip[_-])?(?:${prefix}|part|task)[_-]?(\\d+)$`, "i").test(lower)
  ) {
    const m = lower.match(/(\d+)$/);
    if (m) num = parseInt(m[1], 10);
  }
  // 3. Question ID containing crawler_<prefix>_<num>_... or celpip[_-]<prefix><num>[_-]...
  else {
    isDirectId = true;
    const crawlerMatch = lower.match(new RegExp(`(?:^|[_-])${prefix}[_-]?(\\d+)(?:[_-]|$)`));
    const celpipMatch = lower.match(new RegExp(`celpip[_-]?${prefix}[_-]?(\\d+)`));
    const partMatch = lower.match(/(?:part|task)[_-]?(\d+)/);
    const chosen = crawlerMatch?.[1] || celpipMatch?.[1] || partMatch?.[1];
    if (chosen) {
      num = parseInt(chosen, 10);
    }
  }

  const clamped =
    num !== null && Number.isFinite(num) && num >= 1 && num <= maxNum ? num : 1;
  const taskNum = String(clamped);

  return {
    taskNum,
    canonicalTaskCode: `celpip_${prefix}${taskNum}`,
    directQuestionId: isDirectId ? raw : null,
  };
}

/**
 * Builds the canonical CELPIP practice link for a question from a skill hub.
 */
export function buildCelpipQuestionHref(
  skill: SkillKey,
  taskCode: string,
  questionId: string,
  mode: string
): string {
  const resolved = resolveCelpipTaskParam(taskCode || questionId, skill);
  const qs = new URLSearchParams();
  if (questionId) qs.set("qid", questionId);
  if (mode) qs.set("mode", mode);
  return `/practice/celpip/${skill}/${resolved.taskNum}?${qs.toString()}`;
}
