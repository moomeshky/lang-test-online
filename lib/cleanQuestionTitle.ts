import type { ExamQuestion } from "@/lib/questionsRepo";

const ALL_TASK_CODE_PREFIX_RE =
  /^(?:RA|RS|DI|RTS|ASQ|SWT|WE|FIB[-_\s]*RW|MCM[-_\s]*R|RO|ROP|FIB[-_\s]*R|MCS[-_\s]*R|SST|MCM[-_\s]*L|FIB[-_\s]*L|MCS[-_\s]*L|SMW|HIW|WFD|CELPIP[-_\s]*[LRSW]\d+|TCF[-_\s]*(?:CO|CE|EE[-_\s]*T?\d+|EO[-_\s]*T?\d+))\s*[—–\-:·]+\s*/i;

const BARE_TASK_CODE_RE =
  /^(?:RA|RS|DI|RTS|ASQ|SWT|WE|FIB[-_\s]*RW|MCM[-_\s]*R|RO|ROP|FIB[-_\s]*R|MCS[-_\s]*R|SST|MCM[-_\s]*L|FIB[-_\s]*L|MCS[-_\s]*L|SMW|HIW|WFD|CELPIP[-_\s]*[LRSW]\d+)$/i;

const FULL_TASK_NAME_PREFIX_RE =
  /^(?:(?:Speaking|Writing|Reading|Listening)\s+)?(?:Task|Part)\s+\d+\s*[—–\-:·]+\s*|^(?:Giving\s+Advice|Advice|Personal\s+Experience|Describing\s+a\s+Scene|Describe\s+a\s+Scene|Making\s+Predictions|Predictions|Comparing\s*(?:&|and)\s*Persuading|Comparing|Dealing\s+with\s+a\s+Difficult\s+Situation|Difficult\s+Situation|Expressing\s+Opinions|Describe\s+an\s+Unusual\s+Situation|Unusual\s+Situation|Writing\s+an\s+Email|Email|Responding\s+to\s+Survey|Survey|Read\s+Aloud|Repeat\s+Sentence|Describe\s+Image|Respond\s+to\s+a?\s*Situation|Answer\s+Short\s+Question|Summarize\s+Written\s+Text|Write\s+Email|Summarize\s+Spoken\s+Text|Re-?order\s+Paragraphs|Select\s+Missing\s+Word|Highlight\s+Incorrect\s+Words|Write\s+from\s+Dictation|Fill\s+in\s+the\s+Blanks|Multiple\s+Choice(?:\s*,?\s*(?:Single|Multiple)\s+Answers?)?)\s*[—–\-:·]+\s*/i;

const STATIC_INSTRUCTION_STRIP_RE =
  /^(?:Read\s+the\s+(?:text|passage|following)[^.\n]*\.\s*|Listen\s+to\s+the\s+recording[^.\n]*\.\s*|Below\s+is\s+a\s+text[^.\n]*\.\s*|In\s+the\s+text\s+below[^.\n]*\.\s*|Look\s+at\s+the\s+(?:text|chart|diagram|image)[^.\n]*\.\s*|You\s+will\s+hear[^.\n]*\.\s*)+/i;

/**
 * Strips ALL leading task-code prefixes (including repeated ones like "MCM_R — MCM_R — Fuller"
 * or empty-after-strip like "MCM_R — MCM-R") and falls back to topic words from passage/prompt
 * or "Question #<N>".
 */
export function cleanQuestionDisplayTitle(
  question: Pick<ExamQuestion, "title" | "content" | "question_number">,
  fallbackNumber?: string | number
): string {
  let raw = String(question.title || "").trim();

  // Iteratively strip stacked prefixes (e.g., "MCM_R — MCM_R — Fuller", "#12 — RA: ...")
  for (let pass = 0; pass < 5; pass++) {
    const before = raw;
    raw = raw
      .replace(ALL_TASK_CODE_PREFIX_RE, "")
      .replace(/^#?\d+\s*[—–\-:·]+\s*/, "")
      .replace(FULL_TASK_NAME_PREFIX_RE, "")
      .replace(
        /#?(?:pte-core|pte_core|pte|celpip|tcf-canada|tef-canada)[-_][a-z0-9\-_]+/gi,
        ""
      )
      .replace(/^[—–\-:·\s]+/, "")
      .replace(/[—–\-:·\s]+$/, "")
      .trim();
    if (raw === before) break;
  }

  const isUglyOrEmpty =
    !raw ||
    raw.length <= 2 ||
    BARE_TASK_CODE_RE.test(raw) ||
    /^\d+$/.test(raw) ||
    /^[a-f0-9\-_]{8,}$/i.test(raw) ||
    (raw.includes("-") && !raw.includes(" ") && raw.length > 12);

  if (!isUglyOrEmpty) {
    return raw;
  }

  // Fallback to first 4–6 meaningful topic words from passage/prompt/audio_script
  const source = String(
    question.content?.passage_text ||
      question.content?.prompt_text ||
      question.content?.audio_script ||
      ""
  )
    .replace(STATIC_INSTRUCTION_STRIP_RE, "")
    .replace(/\{\{\d+\}\}|\[\[BLANK:\d+\]\]/g, " ")
    .trim();

  if (source) {
    const words = source
      .replace(/[^a-zA-Z0-9\s']/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2)
      .slice(0, 5);
    if (words.length >= 2) {
      return words
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(" ");
    }
  }

  const numStr = String(fallbackNumber ?? question.question_number ?? "")
    .replace(/^#+/, "")
    .trim();
  return numStr ? `Question #${numStr}` : "Question";
}

/**
 * Formats a CELPIP header like "Speaking Task 1: Giving Advice" without ever
 * duplicating the task prefix (e.g. prevents "Speaking Task 1: Speaking Task 1 (Advice)").
 */
export function formatCelpipTaskHeaderTitle(
  prefix: string,
  rawTaskTitle: string | null | undefined,
  fallbackSubtitle: string
): string {
  let sub = String(rawTaskTitle || "").trim();
  for (let pass = 0; pass < 3; pass++) {
    const before = sub;
    sub = sub
      .replace(
        /^(?:CELPIP\s+)?(?:(?:Speaking|Writing|Reading|Listening)\s+)?(?:Task|Part)\s*\d+\s*(?:[:\-–—·]+\s*)?/i,
        ""
      )
      .trim();
    if (sub === before) break;
  }
  // Unwrap bare outer parentheses left after stripping prefix, e.g. "(Advice)" -> "Advice"
  if (/^\([^()]{2,60}\)$/.test(sub)) {
    sub = sub.slice(1, -1).trim();
  }
  const finalSub = sub || fallbackSubtitle;
  return finalSub ? `${prefix}: ${finalSub}` : prefix;
}
