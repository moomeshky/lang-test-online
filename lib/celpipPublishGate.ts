/**
 * Shared CELPIP Runtime QA Publish Gate & Duplicate Detector.
 * Mirrors structural & media invariants from scripts/qa_celpip_gate.mjs
 * for all 20 CELPIP tasks (L1–L6, R1–R4, W1–W2, S1–S8).
 * Safe to import in both client components and Next.js API routes.
 */

export interface CelpipPublishCheckResult {
  ok: boolean;
  errors: string[];
}

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  matchedId?: string;
  matchedTitle?: string;
  reason?: string;
  score?: number;
}

export const CELPIP_20_TASKS: Array<{ code: string; short: string; label: string; skill: string }> = [
  { code: "celpip_l1", short: "L1", label: "Listening Part 1 (Problem Solving)", skill: "listening" },
  { code: "celpip_l2", short: "L2", label: "Listening Part 2 (Daily Life)", skill: "listening" },
  { code: "celpip_l3", short: "L3", label: "Listening Part 3 (Information)", skill: "listening" },
  { code: "celpip_l4", short: "L4", label: "Listening Part 4 (News Item)", skill: "listening" },
  { code: "celpip_l5", short: "L5", label: "Listening Part 5 (Discussion Video)", skill: "listening" },
  { code: "celpip_l6", short: "L6", label: "Listening Part 6 (Viewpoints)", skill: "listening" },
  { code: "celpip_r1", short: "R1", label: "Reading Part 1 (Correspondence)", skill: "reading" },
  { code: "celpip_r2", short: "R2", label: "Reading Part 2 (Apply a Diagram)", skill: "reading" },
  { code: "celpip_r3", short: "R3", label: "Reading Part 3 (Information)", skill: "reading" },
  { code: "celpip_r4", short: "R4", label: "Reading Part 4 (Viewpoints)", skill: "reading" },
  { code: "celpip_w1", short: "W1", label: "Writing Task 1 (Email)", skill: "writing" },
  { code: "celpip_w2", short: "W2", label: "Writing Task 2 (Survey)", skill: "writing" },
  { code: "celpip_s1", short: "S1", label: "Speaking Task 1 (Advice)", skill: "speaking" },
  { code: "celpip_s2", short: "S2", label: "Speaking Task 2 (Experience)", skill: "speaking" },
  { code: "celpip_s3", short: "S3", label: "Speaking Task 3 (Scene)", skill: "speaking" },
  { code: "celpip_s4", short: "S4", label: "Speaking Task 4 (Predictions)", skill: "speaking" },
  { code: "celpip_s5", short: "S5", label: "Speaking Task 5 (Comparing)", skill: "speaking" },
  { code: "celpip_s6", short: "S6", label: "Speaking Task 6 (Difficult)", skill: "speaking" },
  { code: "celpip_s7", short: "S7", label: "Speaking Task 7 (Opinions)", skill: "speaking" },
  { code: "celpip_s8", short: "S8", label: "Speaking Task 8 (Unusual)", skill: "speaking" },
];

const PLACEHOLDER_RE =
  /(?:Statement\s+\d+\s*\(Match to Paragraph|^\s*Question\s+\d+\s*$|^\s*Blank\s*#?\d+|TBD|TODO|placeholder|crawler_|Practice prompt for|^\s*Option\s+[A-E]\s*$)/i;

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

function extractContentWords5(text: string): Set<string> {
  return new Set(
    normPlain(text)
      .split(" ")
      .filter((w) => w.length >= 5 && !SEMANTIC_STOP_WORDS.has(w) && !/^\d+$/.test(w))
  );
}

function checkMcqSemanticOverlap(sourceText: string, items: any[], label: string): string | null {
  const cleanSource = String(sourceText || "").trim();
  if (cleanSource.length < 150 || !Array.isArray(items) || items.length < 3) return null;
  const srcWords = extractContentWords5(cleanSource);
  if (srcWords.size < 10) return null;

  const mcqText = items
    .map((it: any) => {
      const pr = String(it?.prompt || it?.stem || "");
      const opts = Array.isArray(it?.options) ? it.options.join(" ") : "";
      return `${pr} ${opts}`;
    })
    .join(" ");
  const mcqWords = extractContentWords5(mcqText);
  if (mcqWords.size < 8) return null;

  let matched = 0;
  for (const w of mcqWords) {
    if (srcWords.has(w)) {
      matched++;
    } else {
      // Allow simple stem match (first 5 chars, e.g. volunteer/volunteers/volunteering)
      const prefix = w.slice(0, 5);
      for (const sw of srcWords) {
        if (sw.startsWith(prefix)) {
          matched++;
          break;
        }
      }
    }
  }
  const ratio = matched / mcqWords.size;
  if (matched < 2 || ratio < 0.08) {
    return `${label} vs. mcq_items semantic mismatch (${matched}/${mcqWords.size} content words matched, ${Math.round(ratio * 100)}% — MCQs appear unrelated to the ${label.toLowerCase()}).`;
  }
  return null;
}

export function isValidHttpsMediaUrl(u: unknown): boolean {
  const s = String(u || "").trim();
  if (!s || /\s/.test(s) || !s.startsWith("https://")) return false;
  if (/\/packTcy\//i.test(s)) return false; // Known dead legacy R2 path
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

  if (!title || title.length < 3 || PLACEHOLDER_RE.test(title)) {
    errors.push("Title is missing or contains placeholder text.");
  }

  // Non-CELPIP tasks only enforce basic title + prompt presence
  if (exam !== "celpip" || !taskCode.startsWith("celpip_")) {
    return { ok: errors.length === 0, errors };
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

    if (taskCode === "celpip_r2" && !isValidHttpsMediaUrl(c.image_url)) {
      errors.push("R2 requires a valid https diagram image_url.");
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
    const rSemErr = checkMcqSemanticOverlap(readingSource, items, "Passage");
    if (rSemErr) errors.push(rSemErr);
  }

  // --- LISTENING (L1–L6) ---
  if (taskCode.startsWith("celpip_l")) {
    const expected = EXPECTED_MCQ_COUNT[taskCode];
    const items = Array.isArray(c.mcq_items) ? c.mcq_items : Array.isArray(c.items) ? c.items : [];
    if (items.length !== expected) {
      errors.push(`${taskCode.toUpperCase()} requires exactly ${expected} mcq_items (found ${items.length}).`);
    }

    if (taskCode === "celpip_l5") {
      if (!isValidHttpsMediaUrl(c.video_url)) {
        errors.push("L5 requires a valid https video_url.");
      }
    } else if (!isValidHttpsMediaUrl(c.audio_url)) {
      errors.push(`${taskCode.toUpperCase()} requires a valid https audio_url.`);
    }

    items.forEach((it: any, idx: number) => {
      const qNum = idx + 1;
      const opts = Array.isArray(it?.options) ? it.options.map((x: any) => String(x || "").trim()).filter(Boolean) : [];
      const optImgs = Array.isArray(it?.option_images) ? it.option_images.filter(Boolean) : [];
      if (opts.length < 4 && optImgs.length < 4) {
        errors.push(`Q${qNum} requires 4 options.`);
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
      if (it?.question_audio_url && !isValidHttpsMediaUrl(it.question_audio_url)) {
        errors.push(`Q${qNum} has invalid/dead question_audio_url.`);
      }
      const pr = String(it?.prompt || it?.stem || "").trim();
      if (["celpip_l4", "celpip_l5", "celpip_l6"].includes(taskCode) && (!pr || PLACEHOLDER_RE.test(pr))) {
        errors.push(`Q${qNum} has missing or placeholder prompt.`);
      }
    });

    const listeningSource = String(c.transcript || c.audio_script || "").trim();
    const lSemErr = checkMcqSemanticOverlap(listeningSource, items, "Transcript");
    if (lSemErr) errors.push(lSemErr);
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

  return { ok: errors.length === 0, errors };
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
