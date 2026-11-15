/**
 * Single source of truth for official Writing-task specs across
 * PTE Core, CELPIP, TCF Canada and TEF Canada.
 *
 * Every writing runner (timer, word range, instruction banner) and the AI evaluator
 * must read from here via `getWritingSpec(exam, taskCode)`.
 */

export type WritingExamKey = "pte-core" | "celpip" | "tcf-canada" | "tef-canada";

export interface WritingTraitSpec {
  id: string;
  name: string;
  /** Maximum raw points for this trait */
  max: number;
}

export interface OfficialWritingSpec {
  exam: WritingExamKey;
  /** Canonical task code */
  code: string;
  title: string;
  /** Countdown timer in seconds */
  timerSeconds: number;
  minWords: number;
  maxWords: number;
  /** Recommended target range (when different from the hard range) */
  targetMinWords?: number;
  targetMaxWords?: number;
  /** Soft tolerance (amber) range around the official range */
  warnMinWords?: number;
  warnMaxWords?: number;
  /** Heavy penalty outside these limits (CELPIP) */
  penaltyBelowWords?: number;
  penaltyAboveWords?: number;
  /** Allowed sentence count (SWT) */
  minSentences?: number;
  maxSentences?: number;
  language: "en" | "fr";
  instruction: string;
  helperNote: string;
  traits: WritingTraitSpec[];
  /** Human readable scoring scale */
  scale: string;
}

const CELPIP_TRAITS: WritingTraitSpec[] = [
  { id: "content_coherence", name: "Content / Coherence", max: 12 },
  { id: "vocabulary", name: "Vocabulary", max: 12 },
  { id: "readability_grammar", name: "Readability / Grammar", max: 12 },
  { id: "task_fulfillment", name: "Task Fulfillment / Tone & Word Count", max: 12 },
];

const FR_TRAITS: WritingTraitSpec[] = [
  { id: "consignes_longueur", name: "Respect des consignes et longueur", max: 5 },
  { id: "coherence_organisation", name: "Cohérence et organisation", max: 5 },
  { id: "lexique", name: "Compétence lexicale", max: 5 },
  { id: "grammaire_orthographe", name: "Compétence grammaticale et orthographe", max: 5 },
];

export const OFFICIAL_WRITING_SPECS: Record<string, OfficialWritingSpec> = {
  "pte-core:summarize_written_text": {
    exam: "pte-core",
    code: "summarize_written_text",
    title: "Summarize Written Text",
    timerSeconds: 600,
    minWords: 25,
    maxWords: 50,
    minSentences: 1,
    maxSentences: 3,
    language: "en",
    instruction:
      "Read the passage below and summarize it using between 25 and 50 words. Type your response in the box at the bottom of the screen. You have 10 minutes to finish this task. Your response will be judged on the quality of your writing and on how well your response presents the key points in the passage.",
    helperNote: "Word count target: 25–50 words (1 to 2 concise sentences recommended for PTE Core).",
    traits: [
      { id: "content", name: "Content", max: 2 },
      { id: "form", name: "Form", max: 2 },
      { id: "grammar", name: "Grammar", max: 2 },
      { id: "vocabulary", name: "Vocabulary", max: 2 },
    ],
    scale: "0–90 (CLB 4–10)",
  },
  "pte-core:write_email": {
    exam: "pte-core",
    code: "write_email",
    title: "Write Email",
    timerSeconds: 540,
    minWords: 50,
    maxWords: 120,
    targetMinWords: 100,
    targetMaxWords: 120,
    warnMinWords: 30,
    warnMaxWords: 140,
    language: "en",
    instruction:
      "Read the description of a situation. Then write an email about the situation. You will have 9 minutes. You should aim to write at least 100 words. Write using complete sentences.",
    helperNote:
      "Official word count range: 50–120 words (100–120 words recommended for maximum score). Include a proper greeting and sign-off.",
    traits: [
      { id: "content", name: "Content", max: 3 },
      { id: "email_conventions", name: "Email Conventions", max: 2 },
      { id: "form", name: "Form", max: 2 },
      { id: "organization", name: "Organization", max: 2 },
      { id: "grammar", name: "Grammar", max: 2 },
      { id: "vocabulary", name: "Vocabulary", max: 2 },
      { id: "spelling", name: "Spelling", max: 2 },
    ],
    scale: "15 raw points → 0–90 (CLB 4–10)",
  },
  "pte-core:sst": {
    exam: "pte-core",
    code: "sst",
    title: "Summarize Spoken Text",
    timerSeconds: 480,
    minWords: 20,
    maxWords: 30,
    targetMinWords: 22,
    targetMaxWords: 30,
    warnMinWords: 15,
    warnMaxWords: 35,
    language: "en",
    instruction:
      "You will hear a short audio recording. Write a summary for a fellow student or colleague who was not present. You should write 20–30 words. You have 8 minutes to finish this task.",
    helperNote:
      "Official PTE Core word count: 20–30 words (Form: 2/2 for 20–30 words, 1/2 for 15–19 or 31–35 words, 0/2 outside).",
    traits: [
      { id: "content", name: "Content", max: 2 },
      { id: "form", name: "Form", max: 2 },
      { id: "grammar", name: "Grammar", max: 2 },
      { id: "vocabulary", name: "Vocabulary", max: 2 },
      { id: "spelling", name: "Spelling", max: 2 },
    ],
    scale: "10 raw points → 0–90 (CLB 4–10)",
  },
  "celpip:celpip_w1": {
    exam: "celpip",
    code: "celpip_w1",
    title: "Task 1: Writing an Email",
    timerSeconds: 1620,
    minWords: 150,
    maxWords: 200,
    penaltyBelowWords: 135,
    penaltyAboveWords: 220,
    language: "en",
    instruction:
      "Read the following information. Write an email in about 150–200 words. Your email must address all the bullet points in the prompt.",
    helperNote: "Target length: 150–200 words (penalized below 135 or above 220 words).",
    traits: CELPIP_TRAITS,
    scale: "CLB 0–12",
  },
  "celpip:celpip_w2": {
    exam: "celpip",
    code: "celpip_w2",
    title: "Task 2: Responding to Survey Questions",
    timerSeconds: 1560,
    minWords: 150,
    maxWords: 200,
    penaltyBelowWords: 135,
    penaltyAboveWords: 220,
    language: "en",
    instruction:
      "Read the following survey information. Choose ONE option and explain your choice in about 150–200 words.",
    helperNote: "Target length: 150–200 words (penalized below 135 or above 220 words).",
    traits: CELPIP_TRAITS,
    scale: "CLB 0–12",
  },
  "tcf-canada:tcf_ee1": {
    exam: "tcf-canada",
    code: "tcf_ee1",
    title: "Tâche 1 : Message court",
    timerSeconds: 900,
    minWords: 60,
    maxWords: 120,
    language: "fr",
    instruction:
      "Rédigez un message clair en respectant la consigne de longueur (entre 60 et 120 mots). Tout texte inférieur à 60 mots sera sanctionné.",
    helperNote: "Longueur officielle : 60 à 120 mots.",
    traits: FR_TRAITS,
    scale: "0–20 → NCLC 4–12 / CEFR A1–C2",
  },
  "tcf-canada:tcf_ee2": {
    exam: "tcf-canada",
    code: "tcf_ee2",
    title: "Tâche 2 : Article / Récit d'expérience",
    timerSeconds: 1200,
    minWords: 120,
    maxWords: 150,
    language: "fr",
    instruction:
      "Racontez l'expérience demandée, décrivez vos impressions et formulez une conclusion adaptée au lecteur. Longueur requise : entre 120 et 150 mots.",
    helperNote: "Longueur officielle : 120 à 150 mots.",
    traits: FR_TRAITS,
    scale: "0–20 → NCLC 4–12 / CEFR A1–C2",
  },
  "tcf-canada:tcf_ee3": {
    exam: "tcf-canada",
    code: "tcf_ee3",
    title: "Tâche 3 : Texte comparatif / argumentatif (2 documents)",
    timerSeconds: 1500,
    minWords: 120,
    maxWords: 180,
    language: "fr",
    instruction:
      "Présentez brièvement les deux points de vue des documents puis donnez votre avis personnel argumenté. Longueur requise : entre 120 et 180 mots.",
    helperNote: "Longueur officielle : 120 à 180 mots.",
    traits: FR_TRAITS,
    scale: "0–20 → NCLC 4–12 / CEFR A1–C2",
  },
  "tef-canada:tef_ee1": {
    exam: "tef-canada",
    code: "tef_ee1",
    title: "Section A : Fait divers",
    timerSeconds: 1500,
    minWords: 80,
    maxWords: 200,
    language: "fr",
    instruction:
      "Section A : continuez l'article de presse (fait divers) à partir de la phrase d'amorce. Écrivez au minimum 80 mots.",
    helperNote: "Minimum officiel : 80 mots (maximum conseillé : 200).",
    traits: FR_TRAITS,
    scale: "0–20 (ou 0–699 TEF) → NCLC 4–12",
  },
  "tef-canada:tef_ee2": {
    exam: "tef-canada",
    code: "tef_ee2",
    title: "Section B : Lettre argumentative",
    timerSeconds: 2100,
    minWords: 200,
    maxWords: 300,
    language: "fr",
    instruction:
      "Section B : rédigez une lettre argumentative pour défendre ou réfuter le point de vue présenté. Écrivez au minimum 200 mots.",
    helperNote: "Minimum officiel : 200 mots (maximum conseillé : 300).",
    traits: FR_TRAITS,
    scale: "0–20 (ou 0–699 TEF) → NCLC 4–12",
  },
};

/** Normalizes any exam slug used in the app to a WritingExamKey */
export function normalizeWritingExam(exam: string): WritingExamKey | null {
  const e = (exam || "").toLowerCase();
  if (e.includes("pte")) return "pte-core";
  if (e.includes("celpip")) return "celpip";
  if (e.includes("tcf")) return "tcf-canada";
  if (e.includes("tef")) return "tef-canada";
  return null;
}

/** Resolves the canonical spec key for (exam, taskCode) */
export function resolveWritingSpecKey(exam: string, taskCode: string): string | null {
  const ex = normalizeWritingExam(exam);
  if (!ex) return null;
  const t = (taskCode || "").toLowerCase();
  const digit = t.replace(/\D/g, "");

  if (ex === "pte-core") {
    if (
      t === "sst" ||
      t.includes("summarize_spoken_text") ||
      t.includes("summarize-spoken-text") ||
      t.includes("spoken")
    ) {
      return "pte-core:sst";
    }
    const isEmail = t === "we" || t.includes("email");
    return `pte-core:${isEmail ? "write_email" : "summarize_written_text"}`;
  }
  if (ex === "celpip") {
    const isSurvey = t.includes("w2") || t.includes("survey") || digit === "2";
    return `celpip:${isSurvey ? "celpip_w2" : "celpip_w1"}`;
  }
  if (ex === "tcf-canada") {
    const n = digit.slice(-1);
    return `tcf-canada:tcf_ee${n === "2" || n === "3" ? n : "1"}`;
  }
  const n = digit.slice(-1);
  return `tef-canada:tef_ee${n === "2" ? "2" : "1"}`;
}

export function getWritingSpec(exam: string, taskCode: string): OfficialWritingSpec | null {
  const key = resolveWritingSpecKey(exam, taskCode);
  return key ? OFFICIAL_WRITING_SPECS[key] || null : null;
}

/** "27:00" style label */
export function formatSpecTimer(seconds: number): string {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

