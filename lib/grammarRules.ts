/**
 * Deterministic English grammar checks used to augment the AI evaluator and as the
 * offline fallback. Rules are intentionally narrow: ZERO false positives is the goal.
 */

export type GrammarIssueType = "grammar" | "vocab" | "spelling" | "punctuation";

export interface DetectedIssue {
  original: string;
  corrected: string;
  explanation: string;
  type: GrammarIssueType;
}

/** Phrases that are grammatically valid and must never be flagged as errors. */
export const KNOWN_VALID_PHRASES = [
  "collaborative",
  "collaborative working environment",
  "it will also be a great opportunity",
  "all there",
  "looking forward to seeing you",
  "i am looking forward",
  "i look forward",
  "great opportunity",
  "working environment",
];

/** Common ESL misspellings (word -> correction). Deliberately small & unambiguous. */
const COMMON_MISSPELLINGS: Record<string, string> = {
  recieve: "receive",
  definately: "definitely",
  seperate: "separate",
  occured: "occurred",
  untill: "until",
  wich: "which",
  adress: "address",
  begining: "beginning",
  tommorow: "tomorrow",
  tomorow: "tomorrow",
  accomodate: "accommodate",
  goverment: "government",
  enviroment: "environment",
  sucessful: "successful",
  oppurtunity: "opportunity",
  freind: "friend",
  beleive: "believe",
  thier: "their",
  becuase: "because",
  neccessary: "necessary",
  appologize: "apologize",
  apreciate: "appreciate",
  schedual: "schedule",
};

const BE_VERB_EXPLANATION =
  "خطای ساختار فعل: پس از فعل to be (مثل I am) فعل اصلی باید به صورت ing دار (I am looking forward) بیاید، یا به شکل حال ساده (I look forward) نوشته شود.";

function toIng(verb: string): string {
  const v = verb.toLowerCase();
  if (v.endsWith("e") && !v.endsWith("ee")) return v.slice(0, -1) + "ing";
  return v + "ing";
}

/** Returns real, high-confidence English grammar / punctuation / spelling issues. */
export function detectEnglishIssues(rawText: string): DetectedIssue[] {
  const text = rawText || "";
  const issues: DetectedIssue[] = [];
  const seen = new Set<string>();
  const push = (i: DetectedIssue) => {
    const key = `${i.original}=>${i.corrected}`;
    if (seen.has(key) || !text.includes(i.original) || i.original === i.corrected) return;
    seen.add(key);
    issues.push(i);
  };

  // 1) "I am look forward", "we are wait", ...  (be + base verb)
  const beBase =
    /\b(I\s+am|we\s+are|he\s+is|she\s+is|they\s+are|you\s+are|it\s+is)\s+(look(?:\s+forward)?|wait|hope|plan|write|send|ask|work|try)\b(?!ing)/gi;
  for (const m of text.matchAll(beBase)) {
    const subj = m[1];
    const verbFull = m[2];
    const isLookForward = /^look\s+forward$/i.test(verbFull);
    const verb = isLookForward ? "look" : verbFull;
    const original = m[0];
    const subjFirst = subj.split(/\s+/)[0];
    const isFirstOrPlural = /^(I|we|they|you)$/i.test(subjFirst);
    const simpleVerb = isLookForward
      ? (isFirstOrPlural ? "look forward" : "looks forward")
      : (isFirstOrPlural ? verb.toLowerCase() : verb.toLowerCase() + "s");
    const ingForm = isLookForward
      ? `${subj} looking forward`
      : `${subj} ${toIng(verb)}`;

    push({
      original,
      corrected: `${subjFirst} ${simpleVerb} / ${ingForm}`.replace(/\s+/g, " "),
      explanation: BE_VERB_EXPLANATION,
      type: "grammar",
    });
  }

  // 2) "look forward to see/hear/meet..." (missing gerund)
  const lookForward = /\blook(?:s|ing)?\s+forward\s+to\s+(see|hear|meet|receive|work|attend)\b/gi;
  for (const m of text.matchAll(lookForward)) {
    const verb = m[1];
    push({
      original: m[0],
      corrected: m[0].replace(new RegExp(`${verb}$`, "i"), toIng(verb)),
      explanation:
        "پس از عبارت look forward to باید اسم یا فعل ing دار بیاید (look forward to seeing)، چون to در اینجا حرف اضافه است.",
      type: "grammar",
    });
  }

  // 3) lowercase pronoun "i"
  for (const m of text.matchAll(/(^|[\s(])i(?=[\s,.!?;'])/g)) {
    const start = (m.index ?? 0) + m[1].length;
    const ctx = text.slice(Math.max(0, start - 8), start + 12);
    const original = ctx.trim();
    if (!original) continue;
    push({
      original,
      corrected: original.replace(/\bi\b/, "I"),
      explanation: "ضمیر اول‌شخص مفرد در انگلیسی همیشه با حرف بزرگ (I) نوشته می‌شود.",
      type: "grammar",
    });
    break; // one flag is enough
  }

  // 4) double spaces
  const dbl = text.match(/\S+ {2,}\S+/);
  if (dbl) {
    push({
      original: dbl[0],
      corrected: dbl[0].replace(/ {2,}/g, " "),
      explanation: "بین کلمات فقط یک فاصله (space) بگذارید.",
      type: "punctuation",
    });
  }

  // 5) missing end punctuation (final line)
  const trimmed = text.trim();
  if (trimmed.length > 20 && !/[.!?:,;)"”]$/.test(trimmed)) {
    const lastLine = trimmed.split(/\n/).filter(Boolean).pop() || "";
    // Sign-off names ("Best regards, Alex") are not sentences; only flag longer final lines.
    if (lastLine.split(/\s+/).length >= 6) {
      push({
        original: lastLine.slice(-25),
        corrected: lastLine.slice(-25) + ".",
        explanation: "جمله پایانی باید با نقطه (.) یا علامت مناسب تمام شود.",
        type: "punctuation",
      });
    }
  }

  // 6) subject-verb disagreement (very narrow & safe)
  const sva = /\b(I)\s+(is|has|does)\b|\b(he|she|it)\s+(have|do|are)\b|\b(they|we|you)\s+(is|has|was)\b/gi;
  for (const m of text.matchAll(sva)) {
    const w = m[0];
    const parts = w.split(/\s+/);
    const subj = parts[0].toLowerCase();
    const v = parts[1].toLowerCase();
    const map: Record<string, Record<string, string>> = {
      i: { is: "am", has: "have", does: "do" },
      he: { have: "has", do: "does", are: "is" },
      she: { have: "has", do: "does", are: "is" },
      it: { have: "has", do: "does", are: "is" },
      they: { is: "are", has: "have", was: "were" },
      we: { is: "are", has: "have", was: "were" },
      you: { is: "are", has: "have", was: "were" },
    };
    const fix = map[subj]?.[v];
    if (fix) {
      push({
        original: w,
        corrected: `${parts[0]} ${fix}`,
        explanation: "عدم تطابق فاعل و فعل (Subject–Verb Agreement): شکل فعل باید با فاعل جمله هماهنگ باشد.",
        type: "grammar",
      });
    }
  }

  // 7) common misspellings
  for (const m of text.matchAll(/\b[A-Za-z]{4,}\b/g)) {
    const fix = COMMON_MISSPELLINGS[m[0].toLowerCase()];
    if (fix) {
      push({
        original: m[0],
        corrected: m[0][0] === m[0][0].toUpperCase() ? fix[0].toUpperCase() + fix.slice(1) : fix,
        explanation: `املای نادرست: شکل صحیح کلمه «${fix}» است.`,
        type: "spelling",
      });
    }
  }

  return issues;
}

/** True when a correction targets a phrase known to be valid (false positive). */
export function isKnownValidPhrase(original: string): boolean {
  const o = (original || "").trim().toLowerCase().replace(/[.,;!?]+$/g, "");
  if (!o) return true;
  return KNOWN_VALID_PHRASES.some((p) => o === p || o.includes(p) || (p.length > 5 && p.includes(o)));
}

/** Paragraph structure helper for Organization scoring. */
export function analyzeEmailStructure(text: string) {
  const t = text.trim();
  const paragraphs = t.split(/\n\s*\n|\n/).map((p) => p.trim()).filter(Boolean);
  const hasGreeting = /^(dear|hello|hi|good (morning|afternoon|evening)|to whom)\b/i.test(t);
  const hasSignOff = /(best regards|kind regards|regards|sincerely|yours (truly|faithfully|sincerely)|best wishes|thank you|thanks|warm regards|cheers)\b/i.test(
    t.slice(-120)
  );
  const connectors = (
    t.match(
      /\b(firstly|secondly|finally|moreover|furthermore|in addition|also|however|therefore|additionally|besides|first|second|lastly|because|as a result|in conclusion|for example)\b/gi
    ) || []
  ).length;
  return { paragraphs: paragraphs.length, hasGreeting, hasSignOff, connectors };
}

