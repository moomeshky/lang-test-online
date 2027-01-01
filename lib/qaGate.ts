/**
 * Single-Source-of-Truth Official-Spec QA Gate for CLBTrack.
 * Covers ALL 47 active exam tasks:
 *  - CELPIP General: 20 tasks (L1–L6, R1–R4, W1–W2, S1–S8)
 *  - PTE Core (Jan 2026): 19 tasks (ra, rs, di, rts, asq, swt, we, fib_rw, mcm_r, ro, fib_r, mcs_r, sst, mcm_l, fib_l, mcs_l, smw, hiw, wfd)
 *  - TCF Canada: 8 tasks (tcf_co, tcf_ce, tcf_ee_t1..t3, tcf_eo_t1..t3)
 *
 * Safe to import in both client components and Next.js API routes.
 */

import { normalizeAdminExamKey } from "@/lib/adminExamRegistry";
import { isValidHttpsMediaUrl, R3_NOT_GIVEN_LINE } from "@/lib/celpipPublishGate";

export interface QaGateResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export interface QaGateRowInput {
  id?: string;
  exam_type?: string;
  task_code?: string;
  title?: string;
  content?: Record<string, any>;
}

const GENERIC_TITLE_EXACT_RE =
  /^(?:read\s+aloud|repeat\s+sentence|describe\s+image|respond\s+to\s+a\s+situation|answer\s+short\s+question|summarize\s+written\s+text|write\s+email|summarize\s+spoken\s+text|write\s+from\s+dictation|re-?order\s+paragraphs?|fill\s+in\s+the\s+blanks?|select\s+missing\s+word|highlight\s+incorrect\s+words?|multiple\s+choice(?:\s*,?\s*(?:single|multiple)\s+answers?)?|untitled|question|sample\s+question)$/i;

const GENERIC_TITLE_PREFIX_RE =
  /^(?:look\s+at\s+the\s+(?:text|chart|diagram|image|graph)\s+below|you\s+will\s+hear\b|below\s+is\s+a\s+text\b|read\s+the\s+(?:text|passage|following)\b|listen\s+to\s+the\s+recording\b|(?:reading\s+)?passage\s+about\b|an?\s+(?:image|chart|diagram|graph|picture)\s+(?:showing|of|about)\b)/i;

const BARE_NUMBER_TITLE_RE = /^\s*#?\d+\s*$/;

const FORBIDDEN_PLACEHOLDER_RE = /\b(?:TODO|TBD|Lorem\s+ipsum|EdKnot)\b/i;

const DUP_OPTION_PREFIX_RE = /^(?:option\s*[a-e1-5]\s*[:\-–—]\s*){2,}/i;
const SINGLE_SURVEY_OPT_PREFIX_RE = /^(?:option\s*[ab12]\s*[:\-–—]\s*)/i;

const STATIC_PTE_INSTRUCTION_RE =
  /^(?:look\s+at\s+the\s+(?:text|chart|diagram|image)\s+below|you\s+will\s+hear\s+a\s+(?:sentence|question|recording|short)|below\s+is\s+a\s+text\s+with\s+blanks|in\s+the\s+text\s+below\s+some\s+words|read\s+the\s+(?:passage|text)\s+below\s+and\s+summarize|listen\s+to\s+(?:and\s+read\s+)?a\s+description\s+of\s+a\s+situation|the\s+text\s+boxes\s+in\s+the\s+left\s+panel)/i;

const ACADEMIC_ESSAY_RE =
  /\b(?:write\s+an?\s+(?:academic\s+)?essay|200\s*[-–—to]+\s*300\s+words|retell\s+lecture|highlight\s+correct\s+summary)\b/i;

const SMW_BEEP_LEAK_RE = /(?:###|\[\s*beep\s*\]|-{3,}|_{3,})\s*$/i;

const S7_PERSONAL_EXP_WARNING_RE =
  /\b(?:describe\s+a\s+(?:time|memorable|personal)|talk\s+about\s+a\s+(?:time|personal\s+experience)|share\s+a\s+personal\s+experience)\b/i;

export function countQaWords(s: unknown): number {
  const clean = String(s || "")
    .replace(/\[Section\s*\d+\]/gi, " ")
    .replace(/\b(?:Speaker\s+[A-C1-3]|MAN|WOMAN|REPORTER|HOST|GUEST|INTERVIEWER|NARRATOR)\s*:/gi, " ")
    .replace(/\[\[BLANK:\d+\]\]|\{\{\d+\}\}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return clean ? clean.split(" ").length : 0;
}

export function isGenericOrInvalidTitle(title: string): string | null {
  const t = String(title || "").trim();
  if (!t || t.length < 3) return "Title is missing or too short.";
  if (BARE_NUMBER_TITLE_RE.test(t)) return `Title cannot be a bare number ("${t}").`;
  if (GENERIC_TITLE_EXACT_RE.test(t)) return `Title is a generic task name ("${t}").`;
  if (GENERIC_TITLE_PREFIX_RE.test(t)) return `Title is a generic stub/instruction ("${t.slice(0, 60)}").`;
  if (FORBIDDEN_PLACEHOLDER_RE.test(t)) return `Title contains forbidden placeholder/third-party text ("${t.slice(0, 60)}").`;
  return null;
}

function countBlankTokens(text: string): number {
  const matches = String(text || "").match(/\[\[BLANK:\d+\]\]|\{\{\d+\}\}/g);
  return matches ? matches.length : 0;
}

function hasValidCorrectAnswer(item: any): boolean {
  if (!item || typeof item !== "object") return false;
  if (typeof item.correct_index === "number" && Number.isFinite(item.correct_index)) return true;
  if (Array.isArray(item.correct_answers) && item.correct_answers.filter((x: any) => String(x || "").trim()).length > 0) {
    return true;
  }
  if (Array.isArray(item.correct_answer) && item.correct_answer.filter((x: any) => String(x || "").trim()).length > 0) {
    return true;
  }
  if (item.correct_answer !== null && item.correct_answer !== undefined && String(item.correct_answer).trim() !== "") {
    return true;
  }
  return false;
}

function validateUniversalMcqItems(items: any[], taskCode: string): string[] {
  const errs: string[] = [];
  if (!Array.isArray(items) || items.length === 0) return errs;
  const isClozeTask = ["celpip_r1", "celpip_r2", "celpip_r4"].includes(taskCode);

  items.forEach((it: any, idx: number) => {
    const qNum = idx + 1;
    const prompt = String(it?.prompt || it?.stem || it?.question_transcript || "").trim();
    const hasQAudio = isValidHttpsMediaUrl(it?.question_audio_url);
    if (!prompt && !hasQAudio && !isClozeTask) {
      errs.push(`MCQ Q${qNum} is missing prompt text.`);
    }
    if (prompt && FORBIDDEN_PLACEHOLDER_RE.test(prompt)) {
      errs.push(`MCQ Q${qNum} prompt contains forbidden placeholder text.`);
    }

    const opts = Array.isArray(it?.options)
      ? it.options.map((o: any) => String(o || "").trim()).filter(Boolean)
      : [];
    const optImgs = Array.isArray(it?.option_images) ? it.option_images.filter(Boolean) : [];
    if (opts.length < 2 && optImgs.length < 2) {
      errs.push(`MCQ Q${qNum} requires at least 2 valid options.`);
    }
    if (opts.some((o: string) => DUP_OPTION_PREFIX_RE.test(o))) {
      errs.push(`MCQ Q${qNum} contains duplicate "Option A: Option A:" prefix.`);
    }
    if (opts.some((o: string) => FORBIDDEN_PLACEHOLDER_RE.test(o))) {
      errs.push(`MCQ Q${qNum} option contains forbidden placeholder text.`);
    }
    if (!hasValidCorrectAnswer(it)) {
      errs.push(`MCQ Q${qNum} is missing a valid correct_answer.`);
    }
  });
  return errs;
}

function validatePteCoreTask(
  taskCode: string,
  title: string,
  c: Record<string, any>,
  errors: string[],
  warnings: string[]
) {
  const promptText = String(c.prompt_text || "").trim();
  const passageText = String(c.passage_text || "").trim();
  const audioScript = String(c.audio_script || c.transcript || "").trim();
  const options = Array.isArray(c.options)
    ? c.options.map((o: any) => String(o || "").trim()).filter(Boolean)
    : [];

  if (options.some((o: string) => DUP_OPTION_PREFIX_RE.test(o))) {
    errors.push(`PTE ${taskCode.toUpperCase()} options contain duplicate "Option A: Option A:" prefix.`);
  }

  switch (taskCode) {
    case "ra": {
      const wc = countQaWords(passageText);
      if (!passageText || STATIC_PTE_INSTRUCTION_RE.test(passageText)) {
        errors.push("PTE RA requires clean passage_text (not static Pearson instruction).");
      } else if (wc < 15 || wc > 80) {
        errors.push(`PTE RA passage_text must be 15–80 words (found ${wc}w).`);
      }
      break;
    }

    case "rs": {
      const sentence =
        audioScript && !STATIC_PTE_INSTRUCTION_RE.test(audioScript)
          ? audioScript
          : passageText && !STATIC_PTE_INSTRUCTION_RE.test(passageText)
          ? passageText
          : "";
      const wc = countQaWords(sentence);
      if (!sentence) {
        errors.push("PTE RS requires a clean spoken sentence in audio_script or passage_text.");
      } else if (wc < 4 || wc > 25) {
        errors.push(`PTE RS sentence must be 4–25 words (found ${wc}w).`);
      }
      break;
    }

    case "di": {
      if (!isValidHttpsMediaUrl(c.image_url)) {
        errors.push("PTE DI requires a valid https image_url.");
      }
      if (!title || /^(?:describe\s+image|chart|graph|diagram|image)\b/i.test(title)) {
        errors.push("PTE DI requires a specific, non-generic chart title.");
      }
      break;
    }

    case "rts": {
      const scenario =
        audioScript && !STATIC_PTE_INSTRUCTION_RE.test(audioScript)
          ? audioScript
          : promptText && !STATIC_PTE_INSTRUCTION_RE.test(promptText)
          ? promptText
          : "";
      const wc = countQaWords(scenario);
      if (!scenario) {
        errors.push("PTE RTS requires an everyday scenario in prompt_text or audio_script.");
      } else if (wc < 10 || wc > 140) {
        errors.push(`PTE RTS scenario must be 10–140 words (found ${wc}w).`);
      } else if (wc > 80) {
        warnings.push(`PTE RTS scenario is slightly long (${wc}w; typical 10–80w, allowed up to 140w).`);
      }
      break;
    }

    case "asq": {
      const qText =
        audioScript && !STATIC_PTE_INSTRUCTION_RE.test(audioScript)
          ? audioScript
          : promptText && !STATIC_PTE_INSTRUCTION_RE.test(promptText)
          ? promptText
          : "";
      if (countQaWords(qText) < 3) {
        errors.push("PTE ASQ requires valid question text in audio_script or prompt_text.");
      }
      const hasAns =
        Boolean(String(c.correct_answer || "").trim()) ||
        (Array.isArray(c.acceptable_answers) && c.acceptable_answers.some((a: any) => String(a || "").trim()));
      if (!hasAns) {
        errors.push("PTE ASQ requires a non-empty correct_answer.");
      }
      break;
    }

    case "swt": {
      const wc = countQaWords(passageText);
      if (wc < 80 || wc > 400) {
        errors.push(`PTE SWT passage_text must be 80–400 words (found ${wc}w).`);
      } else if (wc > 250) {
        warnings.push(`PTE SWT passage_text exceeds typical 250w (${wc}w; allowed up to 400w for verbatim recalls).`);
      }
      break;
    }

    case "we": {
      const wc = countQaWords(promptText);
      if (wc < 20 || wc > 220) {
        errors.push(`PTE WE email prompt_text must be 20–220 words (found ${wc}w).`);
      } else if (wc > 130) {
        warnings.push(`PTE WE email prompt_text exceeds typical 130w (${wc}w; allowed up to 220w for verbatim recalls).`);
      }
      if (ACADEMIC_ESSAY_RE.test(`${title} ${promptText}`)) {
        errors.push("PTE WE contains Academic Essay wording (PTE Core uses Write Email only).");
      }
      break;
    }

    case "fib_rw": {
      const blankCount = countBlankTokens(passageText);
      const blanks = Array.isArray(c.blanks)
        ? c.blanks
        : Array.isArray(c.dropdowns)
        ? c.dropdowns
        : [];
      if (blankCount === 0) {
        errors.push("PTE FIB-RW passage_text must contain {{N}} or [[BLANK:N]] blank markers.");
      }
      if (blanks.length === 0 || (blankCount > 0 && blanks.length !== blankCount)) {
        errors.push(`PTE FIB-RW blanks array (${blanks.length}) must match passage blank count (${blankCount}).`);
      }
      blanks.forEach((b: any, i: number) => {
        const bOpts = Array.isArray(b?.options)
          ? b.options.map((x: any) => String(x || "").trim()).filter(Boolean)
          : [];
        if (bOpts.length < 3) {
          errors.push(`PTE FIB-RW blank #${i + 1} requires at least 3 options (found ${bOpts.length}).`);
        }
        if (!String(b?.correct_answer || b?.answer || "").trim()) {
          errors.push(`PTE FIB-RW blank #${i + 1} is missing correct_answer.`);
        }
      });
      break;
    }

    case "mcm_r":
    case "mcs_r": {
      const wc = countQaWords(passageText);
      if (wc < 50) {
        errors.push(`PTE ${taskCode.toUpperCase()} passage_text too short (${wc}w, min 50w).`);
      }
      if (options.length < 4) {
        errors.push(`PTE ${taskCode.toUpperCase()} requires at least 4 options (found ${options.length}).`);
      }
      if (!hasValidCorrectAnswer(c)) {
        errors.push(`PTE ${taskCode.toUpperCase()} is missing valid correct_answer(s).`);
      }
      break;
    }

    case "ro": {
      const reorderItems = Array.isArray(c.reorder_items)
        ? c.reorder_items.map((x: any) => String(x || "").trim()).filter(Boolean)
        : [];
      if (reorderItems.length >= 4) {
        break;
      }
      const paras = Array.isArray(c.paragraphs)
        ? c.paragraphs
        : Array.isArray(c.items)
        ? c.items
        : Array.isArray(c.sentences)
        ? c.sentences
        : [];
      const nonEmptyParas = paras.filter((p: any) =>
        typeof p === "string" ? p.trim().length > 0 : String(p?.text || p?.content || "").trim().length > 0
      );
      if (nonEmptyParas.length < 4) {
        errors.push(`PTE RO requires at least 4 distinct paragraphs (found ${nonEmptyParas.length}).`);
      }
      const order = Array.isArray(c.correct_order)
        ? c.correct_order
        : Array.isArray(c.correct_answer)
        ? c.correct_answer
        : [];
      if (order.length < 4) {
        errors.push("PTE RO requires a valid target order (correct_order with >= 4 items).");
      }
      break;
    }

    case "fib_r": {
      const blankCount = countBlankTokens(passageText);
      const bank = Array.isArray(c.word_bank)
        ? c.word_bank.map((x: any) => String(x || "").trim()).filter(Boolean)
        : options;
      const blanks = Array.isArray(c.blanks) ? c.blanks : [];
      const answers =
        blanks.length > 0
          ? blanks.map((b: any) => String(b?.correct_answer || b?.answer || "").trim()).filter(Boolean)
          : Array.isArray(c.correct_answers)
          ? c.correct_answers.map((x: any) => String(x || "").trim()).filter(Boolean)
          : Array.isArray(c.correct_answer)
          ? c.correct_answer.map((x: any) => String(x || "").trim()).filter(Boolean)
          : [];
      if (blankCount === 0) {
        errors.push("PTE FIB-R passage_text must contain {{N}} or [[BLANK:N]] blank markers.");
      }
      if (bank.length < Math.max(1, blankCount)) {
        errors.push(`PTE FIB-R word_bank (${bank.length}) must have at least as many words as blanks (${blankCount}).`);
      }
      if (answers.length < Math.max(1, blankCount)) {
        errors.push(`PTE FIB-R requires valid answers for all ${blankCount} blanks (found ${answers.length}).`);
      }
      break;
    }

    case "sst": {
      const wc = countQaWords(audioScript);
      if (wc < 80) {
        errors.push(`PTE SST audio_script too short (${wc}w, min 80w).`);
      }
      break;
    }

    case "mcm_l":
    case "mcs_l": {
      const wc = countQaWords(audioScript);
      if (wc < 50) {
        errors.push(`PTE ${taskCode.toUpperCase()} audio_script too short (${wc}w, min 50w).`);
      }
      if (options.length < 4) {
        errors.push(`PTE ${taskCode.toUpperCase()} requires at least 4 options (found ${options.length}).`);
      }
      if (!hasValidCorrectAnswer(c)) {
        errors.push(`PTE ${taskCode.toUpperCase()} is missing valid correct_answer(s).`);
      }
      break;
    }

    case "fib_l": {
      const blankCount = countBlankTokens(passageText);
      const blanks = Array.isArray(c.blanks) ? c.blanks : [];
      const answers =
        blanks.length > 0
          ? blanks.map((b: any) => String(b?.correct_answer || b?.answer || "").trim()).filter(Boolean)
          : Array.isArray(c.correct_answers)
          ? c.correct_answers.map((x: any) => String(x || "").trim()).filter(Boolean)
          : Array.isArray(c.correct_answer)
          ? c.correct_answer.map((x: any) => String(x || "").trim()).filter(Boolean)
          : [];
      if (blankCount === 0) {
        errors.push("PTE FIB-L passage_text must contain {{N}} or [[BLANK:N]] blank markers.");
      }
      if (countQaWords(audioScript) < 25) {
        errors.push("PTE FIB-L requires a filled audio_script/transcript.");
      }
      if (answers.length < Math.max(1, blankCount)) {
        errors.push(`PTE FIB-L requires matching answers for all ${blankCount} blanks (found ${answers.length}).`);
      }
      break;
    }

    case "smw": {
      const wc = countQaWords(audioScript);
      if (wc < 40) {
        errors.push(`PTE SMW audio_script too short (${wc}w, min 40w).`);
      }
      if (SMW_BEEP_LEAK_RE.test(audioScript)) {
        errors.push("PTE SMW audio_script ends with a trailing ### / [BEEP] / ___ marker.");
      }
      if (options.length < 3) {
        errors.push(`PTE SMW requires at least 3 options (found ${options.length}).`);
      }
      if (!hasValidCorrectAnswer(c)) {
        errors.push("PTE SMW is missing a valid correct_answer.");
      }
      break;
    }

    case "hiw": {
      if (countQaWords(audioScript) < 25) {
        errors.push("PTE HIW requires a spoken audio_script.");
      }
      if (countQaWords(passageText) < 25) {
        errors.push("PTE HIW requires an altered display passage_text.");
      }
      if (audioScript && passageText && audioScript.trim().toLowerCase() === passageText.trim().toLowerCase()) {
        errors.push("PTE HIW audio_script and passage_text are identical (must differ on incorrect words).");
      }
      const wrongWords = Array.isArray(c.correct_answer)
        ? c.correct_answer
        : Array.isArray(c.correct_answers)
        ? c.correct_answers
        : Array.isArray(c.incorrect_words)
        ? c.incorrect_words
        : [];
      if (wrongWords.filter((w: any) => String(w || "").trim()).length === 0) {
        errors.push("PTE HIW requires a non-empty incorrect-word list.");
      }
      break;
    }

    case "wfd": {
      const sentence = audioScript || String(c.correct_answer || "").trim();
      const wc = countQaWords(sentence);
      if (!sentence || STATIC_PTE_INSTRUCTION_RE.test(sentence)) {
        errors.push("PTE WFD requires a clean spoken sentence in audio_script.");
      } else if (wc < 4 || wc > 20) {
        errors.push(`PTE WFD sentence must be 4–20 words (found ${wc}w).`);
      }
      break;
    }

    default:
      warnings.push(`Unrecognized PTE Core task_code "${taskCode}".`);
      break;
  }
}

function validateTcfCanadaTask(
  taskCode: string,
  c: Record<string, any>,
  errors: string[]
) {
  const promptText = String(c.prompt_text || "").trim();
  const passageText = String(c.passage_text || "").trim();
  const audioScript = String(c.audio_script || c.transcript || "").trim();
  const mcqItems = Array.isArray(c.mcq_items) ? c.mcq_items : [];
  const options = Array.isArray(c.options)
    ? c.options.map((o: any) => String(o || "").trim()).filter(Boolean)
    : [];

  if (taskCode === "tcf_co") {
    if (countQaWords(audioScript) < 25) {
      errors.push(`TCF CO requires a non-stub audio_script/transcript (found ${countQaWords(audioScript)}w, min 25w).`);
    }
    if (mcqItems.length === 0 && (options.length < 3 || !hasValidCorrectAnswer(c))) {
      errors.push("TCF CO requires mcq_items or valid options + correct_answer.");
    }
    return;
  }

  if (taskCode === "tcf_ce") {
    if (countQaWords(passageText) < 40) {
      errors.push(`TCF CE requires a non-stub passage_text (found ${countQaWords(passageText)}w, min 40w).`);
    }
    if (mcqItems.length === 0 && (options.length < 3 || !hasValidCorrectAnswer(c))) {
      errors.push("TCF CE requires mcq_items or valid options + correct_answer.");
    }
    return;
  }

  if (taskCode.startsWith("tcf_ee")) {
    if (countQaWords(promptText) < 20) {
      errors.push(`TCF ${taskCode.toUpperCase()} requires a non-stub prompt_text (found ${countQaWords(promptText)}w, min 20w).`);
    }
    if (taskCode === "tcf_ee_t3") {
      if (countQaWords(c.doc1) < 20 || countQaWords(c.doc2) < 20) {
        errors.push("TCF EE T3 requires non-stub doc1 and doc2 source documents (>= 20w each).");
      }
    }
    return;
  }

  if (taskCode.startsWith("tcf_eo")) {
    if (countQaWords(promptText) < 15) {
      errors.push(`TCF ${taskCode.toUpperCase()} requires a non-stub prompt_text (found ${countQaWords(promptText)}w, min 15w).`);
    }
  }
}

/**
 * Runs additional official-spec checks for CELPIP (R1-R4 passage presence/length/paragraphs,
 * L1-L6 transcript floor, W1/W2 word count & prefix-free survey_options, S1/S2/S6/S7 word count + S7 soft warning)
 * and full PTE Core (19 tasks) & TCF Canada (8 tasks) checks.
 */
export function runSupplementalOfficialQaChecks(row: QaGateRowInput): QaGateResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const examKey = normalizeAdminExamKey(row.exam_type);
  const taskCode = String(row.task_code || "").toLowerCase().trim().replace(/-/g, "_");
  const title = String(row.title || "").trim();
  const c = (row.content && typeof row.content === "object" ? row.content : {}) as Record<string, any>;

  // 1. Universal title & placeholder checks
  const titleErr = isGenericOrInvalidTitle(title);
  if (titleErr) errors.push(titleErr);

  const textFieldsToScan: Array<[string, string]> = [
    ["prompt_text", String(c.prompt_text || "")],
    ["passage_text", String(c.passage_text || "")],
    ["audio_script", String(c.audio_script || "")],
    ["transcript", String(c.transcript || "")],
    ["inline_cloze_text", String(c.inline_cloze_text || "")],
  ];
  for (const [field, val] of textFieldsToScan) {
    if (val && FORBIDDEN_PLACEHOLDER_RE.test(val)) {
      errors.push(`${field} contains forbidden placeholder/third-party text (TODO/TBD/Lorem ipsum/EdKnot).`);
    }
  }

  // Universal mcq_items checks
  if (Array.isArray(c.mcq_items) && c.mcq_items.length > 0) {
    errors.push(...validateUniversalMcqItems(c.mcq_items, taskCode));
  }

  // 2. CELPIP supplemental official-spec rules (fixes empty-passage bypass, R3 A-D paragraphs, W1/W2/S1-S7 word floors, prefix-free survey_options)
  if (examKey === "celpip") {
    const promptText = String(c.prompt_text || "").trim();
    const passageText = String(c.passage_text || "").trim();
    const isOfficial = String(c.source_type || "").toLowerCase() === "official";

    if (taskCode.startsWith("celpip_l")) {
      const segsText = Array.isArray(c.audio_segments)
        ? c.audio_segments.map((s: any) => String(s?.script || s?.transcript || "")).join(" ")
        : "";
      const scriptWords = countQaWords(String(c.transcript || c.audio_script || "").trim() || segsText);
      if (scriptWords < 60) {
        errors.push(`${taskCode.toUpperCase()} requires a non-stub audio_script/transcript (>= 60w, found ${scriptWords}w).`);
      }
    }

    if (taskCode === "celpip_r1") {
      const wc = countQaWords(passageText);
      if (wc < 120) {
        errors.push(`CELPIP R1 requires a non-stub correspondence passage_text (>= 120w, found ${wc}w).`);
      }
    }

    if (taskCode === "celpip_r2") {
      const hasImg = isValidHttpsMediaUrl(c.image_url);
      const hasTable = Boolean(c.diagram_table && Array.isArray(c.diagram_table.rows) && c.diagram_table.rows.length > 0);
      const wc = countQaWords(passageText);
      if (!hasImg && !hasTable && wc < 80) {
        errors.push(`CELPIP R2 requires a diagram image_url, diagram_table, or brochure passage_text (>= 80w, found ${wc}w).`);
      }
    }

    if (taskCode === "celpip_r3") {
      const wc = countQaWords(passageText);
      if (wc < 200) {
        errors.push(`CELPIP R3 requires a 4-paragraph passage_text (>= 200w, found ${wc}w).`);
      }
      const missingParas = (["A", "B", "C", "D"] as const).filter(
        (letter) => !new RegExp(`(?:^|\\n)\\s*${letter}\\.\\s+\\S`, "m").test(passageText)
      );
      if (missingParas.length > 0) {
        errors.push(`CELPIP R3 passage_text is missing labeled paragraph(s): ${missingParas.join(", ")}.`);
      }
      if (!isOfficial && passageText && !passageText.includes(R3_NOT_GIVEN_LINE)) {
        errors.push(`CELPIP R3 passage_text missing fixed bottom line "${R3_NOT_GIVEN_LINE}".`);
      }
    }

    if (taskCode === "celpip_r4") {
      const wc = countQaWords(passageText);
      if (wc < 200) {
        errors.push(`CELPIP R4 requires an article passage_text (>= 200w, found ${wc}w).`);
      }
      const paraCount = passageText.split(/\n{2,}/).filter((p) => countQaWords(p) >= 20).length;
      const hasComment = countQaWords(c.inline_cloze_text || c.document_2) >= 25;
      if (paraCount < 2 && !hasComment) {
        errors.push("CELPIP R4 requires 2 distinct viewpoint/comment sections.");
      }
    }

    if (taskCode === "celpip_w1") {
      const wc = countQaWords(promptText);
      if (wc < 35) {
        errors.push(`CELPIP W1 scenario prompt_text too short (${wc}w, min 35w).`);
      }
    }

    if (taskCode === "celpip_w2") {
      const wc = countQaWords(promptText);
      if (wc < 35) {
        errors.push(`CELPIP W2 scenario prompt_text too short (${wc}w, min 35w).`);
      }
      const sopts = Array.isArray(c.survey_options) ? c.survey_options : [];
      if (
        sopts.some((so: any) => {
          const txt = typeof so === "object" && so ? String(so.text || so.label || "") : String(so || "");
          return SINGLE_SURVEY_OPT_PREFIX_RE.test(txt.trim());
        })
      ) {
        errors.push('CELPIP W2 survey_options must be prefix-free (remove leading "Option A:" / "Option B:").');
      }
    }

    if (["celpip_s1", "celpip_s2", "celpip_s6", "celpip_s7"].includes(taskCode)) {
      const wc = countQaWords(promptText);
      if (wc < 25) {
        errors.push(`${taskCode.toUpperCase()} scenario prompt_text too short (${wc}w, min 25w).`);
      }
      if (taskCode === "celpip_s7" && S7_PERSONAL_EXP_WARNING_RE.test(promptText)) {
        warnings.push('Soft warning: S7 prompt reads like a personal-experience prompt ("describe a ... experience") rather than an opinion question.');
      }
    }
  }

  // 3. PTE Core (19 official tasks)
  if (examKey === "pte") {
    validatePteCoreTask(taskCode, title, c, errors, warnings);
  }

  // 4. TCF Canada (8 active tasks)
  if (examKey === "tcf") {
    validateTcfCanadaTask(taskCode, c, errors);
  }

  return {
    ok: errors.length === 0,
    errors: Array.from(new Set(errors)),
    warnings: Array.from(new Set(warnings)),
  };
}
