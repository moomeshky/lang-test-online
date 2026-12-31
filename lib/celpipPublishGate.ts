/**
 * Shared CELPIP Runtime QA Publish Gate & Duplicate Detector.
 * Mirrors structural & media invariants from scripts/qa_celpip_gate.mjs
 * for all 20 CELPIP tasks (L1–L6, R1–R4, W1–W2, S1–S8).
 * Safe to import in both client components and Next.js API routes.
 */

import {
  CELPIP_CANONICAL_TASK_LIST,
  getCelpipTaskSpec,
} from "@/lib/celpipCanonicalSpec";
import { runSupplementalOfficialQaChecks } from "@/lib/qaGate";

export interface CelpipPublishCheckResult {
  ok: boolean;
  errors: string[];
  warnings?: string[];
}

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  matchedId?: string;
  matchedTitle?: string;
  reason?: string;
  score?: number;
}

export const CELPIP_20_TASKS: Array<{ code: string; short: string; label: string; skill: string }> =
  CELPIP_CANONICAL_TASK_LIST.map((s) => ({
    code: s.code,
    short: s.short,
    label: s.label,
    skill: s.skill,
  }));

const PLACEHOLDER_RE =
  /(?:Statement\s+\d+\s*\(Match to Paragraph|^\s*Question\s+\d+\s*$|^\s*Blank\s*#?\d+|TBD|TODO|placeholder|crawler_|Practice prompt for|^\s*Option\s+[A-E]\s*$)/i;

const SPEAKER_LABEL_RE = /\bSpeaker\s+[A-C1-3]\b/i;

const UI_LEAK_RE =
  /(?:Show Answer|Saved Words|Click here to view|Start Recording|Stop Recording|Preparation Time\s*\d+|Recording \.\.\.|Reset Test|Answer key|Time remaining:|Word Count)/i;

const S5_LEAK_RE =
  /(?:is the better choice|your\s+[a-z'’\s]+(?:choice|suggestion)|eddie[’']s\s+choice|comparing and persuading|alternative option|choose one|option\s+[ab12]\s*:|you think|convince)/i;

const CLOZE_DUP_INTRO_RE =
  /^\s*(?:Here is a response to the message\.?|Complete the response by filling in the blanks\.?|Here is a comment from a visitor to the website\.?|Complete the comment by choosing the best option for each blank\.?|Read the following email message about the diagram on the left\.?|Complete the email by filling in the blanks\.?|Select the best choice for each blank(?:\s+from the drop-down menu)?[^.\n]*\.?)/i;

const CLOZE_INTRO_STRIP_PATTERNS = [
  /^\s*Here is a response to the message\.?\s*/i,
  /^\s*Complete the response by filling in the blanks\.?\s*/i,
  /^\s*Here is a comment from a visitor to the website\.?\s*/i,
  /^\s*Complete the comment by choosing the best option for each blank\.?\s*/i,
  /^\s*Read the following email message about the diagram on the left\.?\s*/i,
  /^\s*Complete the email by filling in the blanks\.?\s*/i,
  /^\s*Select the best choice for each blank(?:\s+from the drop-down menu)?(?:\s*\([^)]*\))?\.?\s*/i,
];

const EXPECTED_MCQ_COUNT: Record<string, number> = {
  celpip_l1: 8,
  celpip_l2: 5,
  celpip_l3: 6,
  celpip_l4: 5,
  celpip_l5: 8,
  celpip_l6: 6,
  celpip_r1: 11,
  celpip_r2: 8,
  celpip_r3: 9,
  celpip_r4: 10,
};

const CLOZE_RANGES: Record<string, [number, number]> = {
  celpip_r1: [7, 11],
  celpip_r2: [1, 5],
  celpip_r4: [6, 10],
};

const normBullet = (s: unknown) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const normDigits = (s: unknown) => String(s || "").replace(/[^0-9]/g, "");
const countCleanWords = (s: unknown): number => {
  const clean = String(s || "")
    .replace(/\[Section\s*\d+\]/gi, " ")
    .replace(/\b(?:Speaker\s+[A-C1-3]|MAN|WOMAN|REPORTER|HOST|GUEST|INTERVIEWER|NARRATOR)\s*:/gi, " ")
    .replace(/\[\[BLANK:\d+\]\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return clean ? clean.split(" ").length : 0;
};

const SEMANTIC_STOP_WORDS = new Set([
  "about", "after", "again", "against", "almost", "along", "already", "always", "among", "another",
  "answer", "around", "because", "before", "being", "below", "between", "blank", "cannot", "choose",
  "could", "during", "either", "every", "first", "following", "found", "given", "going", "great",
  "having", "however", "important", "include", "information", "instead", "later", "least", "likely",
  "little", "listen", "making", "maybe", "might", "never", "nothing", "often", "option", "other",
  "others", "people", "person", "place", "please", "point", "possible", "probably", "question",
  "really", "reason", "reasons", "right", "second", "section", "seems", "should", "since", "small",
  "something", "sometimes", "speaker", "statement", "still", "suggest", "their", "there", "these",
  "thing", "things", "think", "those", "though", "three", "through", "today", "together", "under",
  "until", "using", "wants", "where", "which", "while", "woman", "would", "wrong", "years",
]);

const SHORT_STOP_WORDS = new Set([
  "the", "and", "for", "are", "but", "not", "you", "all", "can", "had", "her", "was", "one", "our",
  "out", "has", "his", "how", "its", "may", "new", "now", "old", "see", "two", "way", "who", "did",
  "get", "let", "put", "say", "she", "too", "use", "him", "man", "day", "from", "that", "this",
  "with", "have", "will", "your", "they", "been", "were", "what", "when", "make", "like", "time",
  "just", "know", "take", "into", "year", "some", "them", "than", "then", "look", "only", "come",
  "over", "also", "back", "work", "well", "even", "want", "give", "most", "very", "much", "more",
  "here", "does", "done", "both", "each", "many", "such", "down", "good", "find", "next", "last",
  "need", "feel", "seem", "tell", "call", "keep", "help", "talk", "turn", "move", "live", "went",
  "made", "said", "told", "took", "gave", "came", "goes", "gets", "ask", "try", "own",
]);

function extractContentWords5(text: string): Set<string> {
  return new Set(
    normPlain(text)
      .split(" ")
      .filter((w) => w.length >= 5 && !SEMANTIC_STOP_WORDS.has(w) && !/^\d+$/.test(w))
  );
}

function extractAnswerTokens(text: string): Set<string> {
  return new Set(
    normPlain(text)
      .split(" ")
      .filter((w) => w.length >= 3 && !SHORT_STOP_WORDS.has(w) && !SEMANTIC_STOP_WORDS.has(w) && !/^\d+$/.test(w))
  );
}

function hasTokenMatch(token: string, targetWordSet: Set<string>, targetAllWords: Set<string>): boolean {
  if (token.length < 5) return targetAllWords.has(token);
  return hasStemMatch(token, targetWordSet);
}

function hasStemMatch(word: string, targetWords: Set<string>): boolean {
  if (targetWords.has(word)) return true;
  const prefix = word.slice(0, 5);
  for (const sw of targetWords) {
    if (sw.startsWith(prefix)) return true;
  }
  return false;
}

function countWordOverlap(words: Set<string>, targetWords: Set<string>): number {
  let matched = 0;
  for (const w of words) {
    if (hasStemMatch(w, targetWords)) matched++;
  }
  return matched;
}

function countUniqueOverlap(words: Set<string>, otherWords: Set<string>, assignedWords: Set<string>): number {
  let matched = 0;
  for (const w of words) {
    if (hasStemMatch(w, otherWords) && !hasStemMatch(w, assignedWords)) matched++;
  }
  return matched;
}

function resolveCorrectOptionText(it: any, opts: string[]): string {
  if (opts.length === 0) return "";
  if (typeof it?.correct_index === "number" && it.correct_index >= 0 && it.correct_index < opts.length) {
    return opts[it.correct_index] || "";
  }
  const raw = String(it?.correct_answer ?? "").trim();
  if (!raw) return "";
  if (/^[1-9]$/.test(raw)) {
    const idx = Number(raw) - 1;
    return idx >= 0 && idx < opts.length ? opts[idx] : "";
  }
  if (/^[A-E]$/i.test(raw)) {
    const idx = raw.toUpperCase().charCodeAt(0) - 65;
    return idx >= 0 && idx < opts.length ? opts[idx] : "";
  }
  return "";
}

function checkMcqSemanticOverlap(
  sourceText: string,
  items: any[],
  label: string,
  audioSegments?: Array<{ script?: string; transcript?: string }>
): string[] {
  const errs: string[] = [];
  if (!Array.isArray(items) || items.length < 3) return errs;

  const cleanSource = String(sourceText || "").trim();
  const segTexts = Array.isArray(audioSegments)
    ? audioSegments.map((s) => String(s?.script || s?.transcript || "").trim())
    : [];
  const effectiveSource = cleanSource || segTexts.filter(Boolean).join("\n");

  if (effectiveSource.length >= 150) {
    const srcWords = extractContentWords5(effectiveSource);
    if (srcWords.size >= 10) {
      const mcqText = items
        .map((it: any) => {
          const pr = String(it?.prompt || it?.stem || it?.question_transcript || "");
          const hasImgOpts = Array.isArray(it?.option_images) && it.option_images.filter(Boolean).length >= 3;
          const opts = hasImgOpts ? "" : Array.isArray(it?.options) ? it.options.join(" ") : "";
          return `${pr} ${opts}`;
        })
        .join(" ");
      const mcqWords = extractContentWords5(mcqText);
      if (mcqWords.size >= 8) {
        const matched = countWordOverlap(mcqWords, srcWords);
        const ratio = matched / mcqWords.size;
        if (matched < 2 || ratio < 0.08) {
          errs.push(
            `${label} vs. mcq_items semantic mismatch (${matched}/${mcqWords.size} content words matched, ${Math.round(ratio * 100)}% — MCQs appear unrelated to the ${label.toLowerCase()}).`
          );
          return errs;
        }
      }
    }
  }

  // Per-segment grounding & cross-segment leak check for CELPIP L1 (3 audio_segments)
  // Default canonical mapping: Q1–Q2 -> seg 0, Q3–Q5 -> seg 1, Q6–Q8 -> seg 2.
  if (segTexts.length === 3 && segTexts.every((t) => t.length >= 40)) {
    const segWordSets = segTexts.map((t) => extractContentWords5(t));
    const segAllWordSets = segTexts.map((t) => new Set(normPlain(t).split(" ").filter(Boolean)));
    if (segWordSets.every((s) => s.size >= 5)) {
      const defaultSegMap = [0, 0, 1, 1, 1, 2, 2, 2];
      const groupMatched = [0, 0, 0];
      const groupWords = [0, 0, 0];
      const groupHasImg = [false, false, false];
      const groupQNums: number[][] = [[], [], []];

      items.forEach((it: any, idx: number) => {
        const qNum = idx + 1;
        const assignedSeg =
          it?.segment_index === 0 || it?.segment_index === 1 || it?.segment_index === 2
            ? it.segment_index
            : defaultSegMap[idx] ?? Math.min(2, Math.floor(idx / 3));

        const stemText = String(it?.prompt || it?.stem || it?.question_transcript || "").trim();
        const hasImgOpts = Array.isArray(it?.option_images) && it.option_images.filter(Boolean).length >= 3;
        const validOpts = hasImgOpts
          ? []
          : Array.isArray(it?.options)
            ? it.options.map((o: any) => String(o || "").trim()).filter(Boolean)
            : [];

        const correctOptText = resolveCorrectOptionText(it, validOpts);
        const stemWords = extractContentWords5(stemText);
        const ansWords = extractContentWords5(correctOptText);
        const ansTokens = extractAnswerTokens(correctOptText);
        const allWords = extractContentWords5(`${stemText} ${validOpts.join(" ")}`);

        const assignedSet = segWordSets[assignedSeg];
        const assignedAllSet = segAllWordSets[assignedSeg];
        const mAssignedAll = countWordOverlap(allWords, assignedSet);
        const mAssignedAns = countWordOverlap(ansWords, assignedSet);
        const mAssignedStem = countWordOverlap(stemWords, assignedSet);
        let mAssignedAnsTok = 0;
        for (const tok of ansTokens) {
          if (hasTokenMatch(tok, assignedSet, assignedAllSet)) mAssignedAnsTok++;
        }

        groupMatched[assignedSeg] += mAssignedAll;
        groupWords[assignedSeg] += allWords.size;
        if (hasImgOpts) groupHasImg[assignedSeg] = true;
        groupQNums[assignedSeg].push(qNum);

        let bestOtherSeg = -1;
        let bestOtherAll = 0;
        let bestOtherUniqueAns = 0;
        let bestOtherUniqueStem = 0;
        let bestOtherAnsTokSeg = -1;
        let bestOtherUniqueAnsTok = 0;

        for (let otherSeg = 0; otherSeg < 3; otherSeg++) {
          if (otherSeg === assignedSeg) continue;
          const otherSet = segWordSets[otherSeg];
          const otherAllSet = segAllWordSets[otherSeg];
          const oAll = countWordOverlap(allWords, otherSet);
          const oUniqueAns = countUniqueOverlap(ansWords, otherSet, assignedSet);
          const oUniqueStem = countUniqueOverlap(stemWords, otherSet, assignedSet);
          let oUniqueAnsTok = 0;
          for (const tok of ansTokens) {
            if (hasTokenMatch(tok, otherSet, otherAllSet) && !hasTokenMatch(tok, assignedSet, assignedAllSet)) {
              oUniqueAnsTok++;
            }
          }

          if (oUniqueAnsTok > bestOtherUniqueAnsTok) {
            bestOtherUniqueAnsTok = oUniqueAnsTok;
            bestOtherAnsTokSeg = otherSeg;
          }

          if (
            oAll > bestOtherAll ||
            (oAll === bestOtherAll && oUniqueAns + oUniqueStem > bestOtherUniqueAns + bestOtherUniqueStem)
          ) {
            bestOtherSeg = otherSeg;
            bestOtherAll = oAll;
            bestOtherUniqueAns = oUniqueAns;
            bestOtherUniqueStem = oUniqueStem;
          }
        }

        const isProperEntityAnswer = /^[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?$/.test(correctOptText.trim());
        const stemTokens = extractAnswerTokens(stemText);
        let bestOtherAnsTokHasStemSupport = false;
        if (bestOtherAnsTokSeg !== -1) {
          const oSet = segWordSets[bestOtherAnsTokSeg];
          const oAllSet = segAllWordSets[bestOtherAnsTokSeg];
          for (const st of stemTokens) {
            if (hasTokenMatch(st, oSet, oAllSet) && !hasTokenMatch(st, assignedSet, assignedAllSet)) {
              bestOtherAnsTokHasStemSupport = true;
              break;
            }
          }
        }

        const isShortAnswer = correctOptText.trim().split(/\s+/).filter(Boolean).length <= 4;
        if (
          ansTokens.size >= 1 &&
          mAssignedAnsTok === 0 &&
          bestOtherAnsTokSeg !== -1 &&
          (bestOtherUniqueAnsTok >= 2 ||
            (bestOtherUniqueAnsTok === ansTokens.size &&
              isShortAnswer &&
              (isProperEntityAnswer || bestOtherAnsTokHasStemSupport)))
        ) {
          errs.push(
            `Q${qNum} correct answer "${correctOptText}" (assigned to Section ${assignedSeg + 1}) appears in Section ${bestOtherAnsTokSeg + 1} instead of audio_segments[${assignedSeg}].`
          );
        } else if (bestOtherSeg !== -1) {
          if (mAssignedAll === 0 && bestOtherAll >= 2) {
            errs.push(
              `Q${qNum} (assigned to Section ${assignedSeg + 1}) has 0 overlap with audio_segments[${assignedSeg}] but matches Section ${bestOtherSeg + 1} (${bestOtherAll} content words — cross-segment leak).`
            );
          } else if (ansWords.size >= 2 && mAssignedAns === 0 && bestOtherUniqueAns >= 2) {
            errs.push(
              `Q${qNum} correct answer (assigned to Section ${assignedSeg + 1}) matches Section ${bestOtherSeg + 1} (${bestOtherUniqueAns} unique content words) instead of audio_segments[${assignedSeg}].`
            );
          } else if (
            stemWords.size >= 2 &&
            mAssignedStem === 0 &&
            mAssignedAns === 0 &&
            mAssignedAll <= 1 &&
            bestOtherUniqueStem >= 2 &&
            bestOtherAll > mAssignedAll
          ) {
            errs.push(
              `Q${qNum} stem (assigned to Section ${assignedSeg + 1}) matches Section ${bestOtherSeg + 1} (${bestOtherUniqueStem} unique content words) instead of audio_segments[${assignedSeg}].`
            );
          }
        }
      });

      for (let s = 0; s < 3; s++) {
        const minWordsForMiss = groupHasImg[s] ? 8 : 5;
        if (groupQNums[s].length > 0 && groupWords[s] >= minWordsForMiss && groupMatched[s] === 0) {
          const qLabel = groupQNums[s].map((n) => `Q${n}`).join(", ");
          errs.push(
            `L1 Section ${s + 1} questions (${qLabel}) have 0 content-word overlap with audio_segments[${s}] script.`
          );
        }
      }
    }
  }

  return errs;
}

export function isValidHttpsMediaUrl(u: unknown): boolean {
  const s = String(u || "").trim();
  if (!s || /\s/.test(s) || !s.startsWith("https://")) return false;
  if (/\/packTcy\/.*listening\//i.test(s)) return false; // Known dead legacy R2 listening path
  try {
    const parsed = new URL(s);
    return parsed.protocol === "https:" && Boolean(parsed.hostname) && parsed.pathname.length > 1;
  } catch {
    return false;
  }
}
const normPlain = (s: unknown) =>
  String(s || "")
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const R3_NOT_GIVEN_LINE = "E. Not given in any of the above paragraphs.";

export function ensureR3NotGivenLine(text: string): string {
  const s = String(text || "").trim();
  if (!s) return s;
  const hasAD = /(?:^|\n)\s*A\.\s+/m.test(s) && /(?:^|\n)\s*D\.\s+/m.test(s);
  if (!hasAD) return s;
  if (s.includes(R3_NOT_GIVEN_LINE)) return s;
  const stripped = s.replace(/\n+\s*E\.\s*Not\s+given[^\n]*$/i, "").trim();
  return `${stripped}\n\n${R3_NOT_GIVEN_LINE}`;
}

export function stripLeadingClozeIntro(text: string): string {
  let out = String(text || "");
  let changed = true;
  while (changed) {
    changed = false;
    for (const re of CLOZE_INTRO_STRIP_PATTERNS) {
      const next = out.replace(re, "");
      if (next !== out) {
        out = next;
        changed = true;
      }
    }
  }
  return out.replace(/^\s+/, "");
}

export function validateCelpipRowForPublish(row: {
  id?: string;
  exam_type?: string;
  task_code?: string;
  title?: string;
  content?: Record<string, any>;
}): CelpipPublishCheckResult {
  const errors: string[] = [];
  const exam = String(row.exam_type || "celpip").toLowerCase().trim();
  const taskCode = String(row.task_code || "").toLowerCase().trim();
  const title = String(row.title || "").trim();
  const c = (row.content && typeof row.content === "object" ? row.content : {}) as Record<string, any>;

  const sup = runSupplementalOfficialQaChecks(row);
  errors.push(...sup.errors);
  const warnings = [...sup.warnings];

  if (!title || title.length < 3 || PLACEHOLDER_RE.test(title)) {
    errors.push("Title is missing or contains placeholder text.");
  }

  // Non-CELPIP tasks are validated by runSupplementalOfficialQaChecks (19 PTE Core + 8 TCF Canada tasks)
  const spec = getCelpipTaskSpec(taskCode);
  if (exam !== "celpip" || !spec) {
    const deduped = Array.from(new Set(errors));
    return { ok: deduped.length === 0, errors: deduped, warnings };
  }

  const promptText = String(c.prompt_text || "").trim();
  const passageText = String(c.passage_text || "").trim();

  // Global UI leak checks
  if (promptText && UI_LEAK_RE.test(promptText)) {
    errors.push("prompt_text contains leaked UI text (e.g. Show Answer / Reset Test / Time remaining).");
  }
  if (passageText && UI_LEAK_RE.test(passageText)) {
    errors.push("passage_text contains leaked UI text.");
  }

  // Non-official CELPIP R3 must include the fixed bottom E line
  const isOfficialR3 =
    String(c.source_type || "").toLowerCase() === "official" ||
    /^(?:mock_|crawler_|celpip_)/i.test(String((row as any)?.id || ""));
  if (taskCode === "celpip_r3" && !isOfficialR3 && passageText && !passageText.includes(R3_NOT_GIVEN_LINE)) {
    errors.push(`celpip_r3 passage_text missing fixed bottom line "${R3_NOT_GIVEN_LINE}".`);
  }

  // Global media URL validity checks (reject non-https / malformed / dead legacy packTcy URLs)
  if (c.image_url && !isValidHttpsMediaUrl(c.image_url)) {
    errors.push(`Invalid or non-https image_url: "${String(c.image_url).slice(0, 60)}"`);
  }
  if (c.audio_url && !isValidHttpsMediaUrl(c.audio_url)) {
    errors.push(`Invalid or non-https audio_url: "${String(c.audio_url).slice(0, 60)}"`);
  }
  if (c.video_url && !isValidHttpsMediaUrl(c.video_url)) {
    errors.push(`Invalid or non-https video_url: "${String(c.video_url).slice(0, 60)}"`);
  }
  if (Array.isArray(c.audio_segments)) {
    c.audio_segments.forEach((seg: any, sIdx: number) => {
      if (seg?.audio_url && !isValidHttpsMediaUrl(seg.audio_url)) {
        errors.push(`audio_segments[${sIdx}] has invalid/dead audio_url: "${String(seg.audio_url).slice(0, 60)}"`);
      }
      if (seg?.image_url && !isValidHttpsMediaUrl(seg.image_url)) {
        errors.push(`audio_segments[${sIdx}] has invalid/dead image_url: "${String(seg.image_url).slice(0, 60)}"`);
      }
    });
  }

  // --- READING (R1–R4) ---
  if (taskCode.startsWith("celpip_r")) {
    const expected = EXPECTED_MCQ_COUNT[taskCode];
    const items = Array.isArray(c.mcq_items) ? c.mcq_items : Array.isArray(c.items) ? c.items : [];
    if (items.length !== expected) {
      errors.push(`${taskCode.toUpperCase()} requires exactly ${expected} mcq_items (found ${items.length}).`);
    }

    if (taskCode === "celpip_r2") {
      const hasImg = isValidHttpsMediaUrl(c.image_url);
      const hasTable = Boolean(c.diagram_table && Array.isArray(c.diagram_table.rows) && c.diagram_table.rows.length > 0);
      const hasBrochureText = countCleanWords(passageText) >= 80;
      if (!hasImg && !hasTable && !hasBrochureText) {
        errors.push("R2 requires a valid https diagram image_url, diagram_table, or brochure text (>= 80 words).");
      }
    }

    const clozeRange = CLOZE_RANGES[taskCode];
    const clozeNums = new Set<number>();
    if (clozeRange) {
      const cloze = String(c.inline_cloze_text || "");
      if (!cloze.trim()) {
        errors.push(`${taskCode.toUpperCase()} requires inline_cloze_text.`);
      } else {
        if (CLOZE_DUP_INTRO_RE.test(cloze)) {
          errors.push("inline_cloze_text starts with a duplicated instruction sentence.");
        }
        if (UI_LEAK_RE.test(cloze)) {
          errors.push("inline_cloze_text contains leaked UI text.");
        }
        for (let n = clozeRange[0]; n <= clozeRange[1]; n++) {
          if (cloze.includes(`[[BLANK:${n}]]`)) {
            clozeNums.add(n);
          } else {
            errors.push(`inline_cloze_text is missing [[BLANK:${n}]].`);
          }
        }
      }
    }

    const expectedOpts = taskCode === "celpip_r3" ? 5 : 4;
    items.forEach((it: any, idx: number) => {
      const qNum = idx + 1;
      const opts = Array.isArray(it?.options) ? it.options.map((x: any) => String(x || "").trim()).filter(Boolean) : [];
      if (opts.length < expectedOpts) {
        errors.push(`Q${qNum} has ${opts.length} options (expected ${expectedOpts}).`);
      }
      if (opts.some((o: string) => /^\s*[1-4]\)\s+/.test(o))) {
        errors.push(`Q${qNum} options contain numbered backfill prefix ("1) ").`);
      }
      if (opts.some((o: string) => /^\s*Option\s+[1-4A-D]\s*$/i.test(o))) {
        errors.push(`Q${qNum} contains placeholder "Option N".`);
      }
      const ans = it?.correct_answer ?? it?.correct_index;
      if (ans === null || ans === undefined || String(ans).trim() === "") {
        errors.push(`Q${qNum} is missing correct_answer.`);
      }
      if (it?.question_audio_url && !isValidHttpsMediaUrl(it.question_audio_url)) {
        errors.push(`Q${qNum} has invalid/dead question_audio_url.`);
      }
      const pr = String(it?.prompt || it?.stem || "").trim();
      if (!clozeNums.has(qNum) && (!pr || PLACEHOLDER_RE.test(pr))) {
        errors.push(`Q${qNum} has missing or placeholder prompt.`);
      }
    });

    const readingSource = [passageText, String(c.inline_cloze_text || "")].filter(Boolean).join("\n");
    errors.push(...checkMcqSemanticOverlap(readingSource, items, "Passage"));

    // Official length floor check for non-official Reading items (< 65% of 28-mock minWords)
    const isOfficialReading = String(c.source_type || "").toLowerCase() === "official";
    if (!isOfficialReading && spec.minWords) {
      const targetText = taskCode === "celpip_r2" ? String(c.inline_cloze_text || "") : passageText;
      const wc = countCleanWords(targetText);
      const minFloor = Math.round(spec.minWords * 0.65);
      if (wc > 0 && wc < minFloor) {
        errors.push(
          `${taskCode.toUpperCase()} passage/cloze too short (${wc} words; minimum ${minFloor} words, target ${spec.minWords}–${spec.maxWords} words).`
        );
      }
    }
  }

  // --- LISTENING (L1–L6) ---
  if (spec.skill === "listening") {
    const expected = spec.questionCount;
    const items = Array.isArray(c.mcq_items) ? c.mcq_items : Array.isArray(c.items) ? c.items : [];
    if (items.length !== expected) {
      errors.push(`${taskCode.toUpperCase()} requires exactly ${expected} mcq_items (found ${items.length}).`);
    }

    if (spec.media === "video") {
      if (!isValidHttpsMediaUrl(c.video_url)) {
        errors.push("L5 requires a valid https video_url.");
      }
    } else {
      const segs = Array.isArray(c.audio_segments) ? c.audio_segments : [];
      const hasValidSegs =
        segs.length > 0 && segs.every((seg: any) => isValidHttpsMediaUrl(seg?.audio_url));
      if (!isValidHttpsMediaUrl(c.audio_url) && !hasValidSegs) {
        errors.push(`${taskCode.toUpperCase()} requires a valid https audio_url (or valid audio_segments).`);
      }
      if (spec.media === "audio_3seg" && segs.length > 0 && segs.length !== 3) {
        errors.push(`L1 audio_segments must have exactly 3 segments when present (found ${segs.length}).`);
      }
    }

    items.forEach((it: any, idx: number) => {
      const qNum = idx + 1;
      const opts = Array.isArray(it?.options) ? it.options.map((x: any) => String(x || "").trim()).filter(Boolean) : [];
      const optImgs = Array.isArray(it?.option_images) ? it.option_images.filter(Boolean) : [];
      if (opts.length < spec.optionCount && optImgs.length < spec.optionCount) {
        errors.push(`Q${qNum} requires ${spec.optionCount} options.`);
      }
      if (opts.some((o: string) => /^\s*[1-4]\)\s+/.test(o))) {
        errors.push(`Q${qNum} options contain numbered backfill prefix ("1) ").`);
      }
      if (optImgs.length < 3 && opts.some((o: string) => /^\s*Option\s+[1-4A-D]\s*$/i.test(o))) {
        errors.push(`Q${qNum} contains placeholder "Option N" without option_images.`);
      }
      const ans = it?.correct_answer ?? it?.correct_index;
      if (ans === null || ans === undefined || String(ans).trim() === "") {
        errors.push(`Q${qNum} is missing correct_answer.`);
      }
      const qAud = String(it?.question_audio_url || "").trim();
      if (qAud && !isValidHttpsMediaUrl(qAud)) {
        errors.push(`Q${qNum} has invalid/dead question_audio_url.`);
      }
      const pr = String(it?.prompt || it?.stem || it?.question_transcript || "").trim();
      const isOfficialListening = String(c.source_type || "").toLowerCase() === "official";
      if (!isOfficialListening) {
        if (pr && SPEAKER_LABEL_RE.test(pr)) {
          errors.push(`Q${qNum} stem contains literal "Speaker A/B/C" label — refer to speakers naturally by gender, role, or name.`);
        }
        if (opts.some((o: string) => SPEAKER_LABEL_RE.test(o))) {
          errors.push(`Q${qNum} options contain literal "Speaker A/B/C" label — refer to speakers naturally by gender, role, or name.`);
        }
      }
      if (spec.requiresQuestionAudioOrText) {
        const hasValidQAud = isValidHttpsMediaUrl(qAud);
        const hasValidQText = Boolean(pr) && !PLACEHOLDER_RE.test(pr);
        if (!hasValidQAud && !hasValidQText) {
          errors.push(`Q${qNum} requires either a valid question_audio_url or visible prompt/question_transcript text.`);
        }
      } else if (!pr || PLACEHOLDER_RE.test(pr)) {
        errors.push(`Q${qNum} has missing or placeholder prompt.`);
      }
    });

    const listeningSource = String(c.transcript || c.audio_script || "").trim();
    const l1Segs = taskCode === "celpip_l1" && Array.isArray(c.audio_segments) ? c.audio_segments : undefined;
    errors.push(...checkMcqSemanticOverlap(listeningSource, items, "Transcript", l1Segs));

    // Official length floor check for non-official Listening items (< 65% of 28-mock minWords)
    const isOfficialListeningRow = String(c.source_type || "").toLowerCase() === "official";
    if (!isOfficialListeningRow && spec.minWords) {
      const segsText = Array.isArray(l1Segs)
        ? l1Segs.map((s: any) => String(s?.script || s?.transcript || "")).join(" ")
        : "";
      const wc = countCleanWords(listeningSource || segsText);
      const minFloor = Math.round(spec.minWords * 0.65);
      if (wc > 0 && wc < minFloor) {
        errors.push(
          `${taskCode.toUpperCase()} script too short (${wc} words; minimum ${minFloor} words, target ${spec.minWords}–${spec.maxWords} words / ~${spec.targetAudioSeconds || 120}s).`
        );
      }
    }
  }

  // --- WRITING (W1–W2) ---
  if (taskCode === "celpip_w1") {
    if (promptText.length < 80) errors.push(`W1 prompt_text too short (${promptText.length} chars, min 80).`);
    const bullets = Array.isArray(c.email_bullets) ? c.email_bullets.map((b: any) => String(b || "").trim()).filter(Boolean) : [];
    if (bullets.length < 3 || bullets.length > 4) {
      errors.push(`W1 requires 3–4 email_bullets (found ${bullets.length}).`);
    }
    if (!String(c.email_recipient || "").trim()) {
      errors.push("W1 requires email_recipient.");
    }
    const tone = String(c.email_tone || "").trim().toLowerCase();
    if (!["formal", "semi-formal", "informal"].includes(tone)) {
      errors.push(`W1 requires valid email_tone (formal | semi-formal | informal), got "${tone || "empty"}".`);
    }
  }

  if (taskCode === "celpip_w2") {
    if (promptText.length < 80) errors.push(`W2 prompt_text too short (${promptText.length} chars, min 80).`);
    const sopts = Array.isArray(c.survey_options) ? c.survey_options : [];
    if (sopts.length !== 2) {
      errors.push(`W2 requires exactly 2 survey_options (found ${sopts.length}).`);
    } else {
      const texts = sopts.map((so: any) =>
        typeof so === "object" && so ? String(so.text || so.label || "").trim() : String(so || "").trim()
      );
      if (texts.some((t: string) => t.length < 8)) {
        errors.push("W2 survey_options must each be at least 8 characters.");
      }
      if (normPlain(texts[0]) === normPlain(texts[1])) {
        errors.push("W2 survey_options must be distinct.");
      }
    }
  }

  // --- SPEAKING (S1–S8) ---
  if (["celpip_s1", "celpip_s2", "celpip_s7"].includes(taskCode)) {
    if (promptText.length < 45) errors.push(`${taskCode.toUpperCase()} prompt_text too short (${promptText.length} chars, min 45).`);
  }

  if (["celpip_s3", "celpip_s4", "celpip_s8"].includes(taskCode)) {
    const minLen = taskCode === "celpip_s4" ? 30 : 45;
    if (promptText.length < minLen) errors.push(`${taskCode.toUpperCase()} prompt_text too short (${promptText.length} chars, min ${minLen}).`);
    if (!isValidHttpsMediaUrl(c.image_url)) {
      errors.push(`${taskCode.toUpperCase()} requires a valid https image_url.`);
    }
  }

  if (taskCode === "celpip_s6") {
    if (promptText.length < 45) errors.push(`S6 prompt_text too short (${promptText.length} chars, min 45).`);
    if (!/choose\s+one/i.test(promptText) || !/\beither\b/i.test(promptText) || !/\bor\b/i.test(promptText)) {
      errors.push('S6 requires "Choose ONE: EITHER ... OR ..." structure.');
    }
  }

  if (taskCode === "celpip_s5") {
    const opts = Array.isArray(c.compare_options) ? c.compare_options : [];
    const cnt = c.compare_counter_option;
    if (opts.length !== 2) errors.push(`S5 requires 2 compare_options (found ${opts.length}).`);
    if (!cnt || typeof cnt !== "object") errors.push("S5 requires compare_counter_option.");

    const cards: Array<[string, any]> = [
      ...opts.map((o: any, i: number) => [`Option ${i + 1}`, o] as [string, any]),
      ...(cnt ? [["Counter Option", cnt] as [string, any]] : []),
    ];
    const imgs: string[] = [];
    for (const [label, card] of cards) {
      const nm = String(card?.name || card?.title || "").trim();
      const specs: string[] = Array.isArray(card?.specs)
        ? card.specs.map((x: any) => String(x || "").trim()).filter(Boolean)
        : Array.isArray(card?.bullets)
        ? card.bullets.map((x: any) => String(x || "").trim()).filter(Boolean)
        : [];
      const img = String(card?.image_url || "").trim();

      if (!nm || nm.length > 50 || S5_LEAK_RE.test(nm) || /[•]\s?/.test(nm) || /\$\d/.test(nm)) {
        errors.push(`S5 ${label}: invalid name "${nm.slice(0, 40)}" (must be <=50 chars, no price/bullet/leak).`);
      }
      if (specs.length < 1 || specs.length > 4) {
        errors.push(`S5 ${label}: requires 1–4 specs (found ${specs.length}).`);
      }
      const seenB = new Set<string>();
      for (const sp of specs) {
        if (sp.length > 110 || S5_LEAK_RE.test(sp)) {
          errors.push(`S5 ${label}: spec overflow/leak "${sp.slice(0, 45)}".`);
        }
        const bk = normBullet(sp);
        if (bk && seenB.has(bk)) {
          errors.push(`S5 ${label}: duplicate spec bullet "${sp}".`);
        }
        if (bk) seenB.add(bk);
      }
      const pStr = String(card?.price || "").trim();
      if (pStr) {
        const pDig = normDigits(pStr);
        if (specs.some((sp) => (pDig ? normDigits(sp).includes(pDig) : normBullet(sp).includes(normBullet(pStr))))) {
          errors.push(`S5 ${label}: price "${pStr}" is repeated inside specs[].`);
        }
      }
      if (!isValidHttpsMediaUrl(img)) {
        errors.push(`S5 ${label}: missing or invalid https image_url.`);
      } else {
        imgs.push(img);
      }
    }
    if (imgs.length === 3 && new Set(imgs).size < 3) {
      errors.push("S5 requires 3 distinct image_urls.");
    }
  }

  const dedupedErrors = Array.from(new Set(errors));
  return { ok: dedupedErrors.length === 0, errors: dedupedErrors, warnings };
}

const STOP_WORDS = new Set([
  "the", "a", "an", "in", "on", "at", "of", "to", "for", "and", "or", "with", "is", "are", "was",
  "were", "be", "been", "that", "this", "it", "you", "your", "about", "from", "by", "as", "into",
  "write", "email", "words", "following", "things", "listen", "recording", "carefully", "answer",
  "questions", "describe", "picture", "below", "celpip", "task", "part",
]);

function tokenize(text: string): Set<string> {
  return new Set(
    normPlain(text)
      .split(" ")
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

function extractBodyText(content?: Record<string, any>): string {
  if (!content || typeof content !== "object") return "";
  return [
    content.prompt_text,
    content.passage_text,
    content.audio_script,
    content.transcript,
    Array.isArray(content.email_bullets) ? content.email_bullets.join(" ") : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function checkDuplicateContent(
  candidate: { title?: string; content?: Record<string, any> },
  existing: Array<{ id?: string; title?: string; content?: Record<string, any> }>,
  threshold = 0.7
): DuplicateCheckResult {
  const candTitleNorm = normPlain(candidate.title);
  const candTitleTokens = tokenize(String(candidate.title || ""));
  const candBody = extractBodyText(candidate.content);
  const candBodyNorm = normPlain(candBody);
  const candBodyTokens = tokenize(candBody);

  for (const ex of existing) {
    const exTitleNorm = normPlain(ex.title);
    if (candTitleNorm && exTitleNorm && candTitleNorm === exTitleNorm) {
      return {
        isDuplicate: true,
        matchedId: ex.id,
        matchedTitle: ex.title,
        reason: "exact normalized title match",
        score: 1,
      };
    }

    const exTitleTokens = tokenize(String(ex.title || ""));
    if (candTitleTokens.size >= 2 && exTitleTokens.size >= 2) {
      const tScore = jaccard(candTitleTokens, exTitleTokens);
      if (tScore >= threshold) {
        return {
          isDuplicate: true,
          matchedId: ex.id,
          matchedTitle: ex.title,
          reason: `title token Jaccard ${Math.round(tScore * 100)}%`,
          score: tScore,
        };
      }
    }

    const exBody = extractBodyText(ex.content);
    const exBodyNorm = normPlain(exBody);
    if (candBodyNorm.length >= 40 && exBodyNorm.length >= 40) {
      if (candBodyNorm === exBodyNorm) {
        return {
          isDuplicate: true,
          matchedId: ex.id,
          matchedTitle: ex.title,
          reason: "exact normalized prompt/passage match",
          score: 1,
        };
      }
      const exBodyTokens = tokenize(exBody);
      if (candBodyTokens.size >= 6 && exBodyTokens.size >= 6) {
        const bScore = jaccard(candBodyTokens, exBodyTokens);
        if (bScore >= threshold) {
          return {
            isDuplicate: true,
            matchedId: ex.id,
            matchedTitle: ex.title,
            reason: `prompt/passage token Jaccard ${Math.round(bScore * 100)}%`,
            score: bScore,
          };
        }
      }
    }
  }

  return { isDuplicate: false };
}
