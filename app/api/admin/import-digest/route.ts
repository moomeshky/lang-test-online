import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/verifyAdminServer";
import { getSupabaseServerClient } from "@/lib/supabase";
import { getCelpipTaskSpec } from "@/lib/celpipCanonicalSpec";
import { CELPIP_20_TASKS, checkDuplicateContent } from "@/lib/celpipPublishGate";
import {
  ADMIN_EXAM_REGISTRY,
  normalizeAdminExamKey,
  type AdminExamKey,
} from "@/lib/adminExamRegistry";
import type { SkillKey } from "@/lib/questionsRepo";

export const maxDuration = 60;

const STUDIO_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
];

const OFFICIAL_S4_PROMPT =
  "In this picture, what do you think will most probably happen next?";

const VALID_CELPIP_CODES = new Set(CELPIP_20_TASKS.map((t) => t.code));

async function fetchGeminiWithFallback(apiKey: string, payload: unknown): Promise<Response> {
  let lastRes: Response | null = null;
  for (const model of STUDIO_GEMINI_MODELS) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(25000),
      }
    );
    if (res.ok) return res;
    lastRes = res;
    if (![404, 429, 500, 502, 503, 504].includes(res.status)) return res;
  }
  return lastRes as Response;
}

function normalizeCelpipTaskCode(raw: unknown): string | null {
  const clean = String(raw || "")
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, "_");
  if (VALID_CELPIP_CODES.has(clean)) return clean;
  const shortMatch = clean.match(/^(?:celpip_?)?([wlsr])(\d)$/);
  if (shortMatch) {
    const candidate = `celpip_${shortMatch[1]}${shortMatch[2]}`;
    if (VALID_CELPIP_CODES.has(candidate)) return candidate;
  }
  return null;
}

function inferSkill(code: string): SkillKey {
  if (code.startsWith("celpip_w")) return "writing";
  if (code.startsWith("celpip_s")) return "speaking";
  if (code.startsWith("celpip_r")) return "reading";
  if (code.startsWith("celpip_l")) return "listening";
  return "writing";
}

function makeHash(seed: string): string {
  return crypto.createHash("sha256").update(seed.trim().toLowerCase()).digest("hex").slice(0, 12);
}

function normalizeExamDate(raw: unknown): string | null {
  const s = String(raw || "").trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() + 1 !== month ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function computeIsoWeek(isoDate: string | null): string {
  const base = isoDate ? new Date(`${isoDate}T00:00:00Z`) : new Date();
  const utc = Number.isNaN(base.getTime())
    ? new Date()
    : new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

interface ExtractedDigestItem {
  task_code: string;
  title: string;
  prompt_text: string;
  exam_date: string | null;
  digest_week: string;
  source_url: string | null;
}

const CHUNK_MAX_LINES = 28;
const CHUNK_MAX_CHARS = 3000;

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fullFence = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fullFence) return fullFence[1].trim();
  return trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

function trySalvageTruncatedJsonArray(raw: string): unknown[] | null {
  const start = raw.indexOf("[");
  if (start === -1) return null;
  let candidate = raw.slice(start);
  // Walk backwards across closing braces to find the last valid complete object
  let lastBrace = candidate.lastIndexOf("}");
  while (lastBrace > 0) {
    const attempt = `${candidate.slice(0, lastBrace + 1)}]`;
    try {
      const parsed = JSON.parse(attempt);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Keep walking back to previous object boundary
    }
    lastBrace = candidate.lastIndexOf("}", lastBrace - 1);
  }
  return null;
}

function detectTaskCodeFromHeading(line: string): string | null {
  const direct = line.match(/\b(celpip_[wlsr][1-8])\b/i);
  if (direct) return normalizeCelpipTaskCode(direct[1]);

  const shortTag = line.match(/(?:^|[\s#(\[-])([WLSR])([1-8])(?=$|[\s:)\]\-—–])/);
  if (shortTag) return normalizeCelpipTaskCode(`${shortTag[1]}${shortTag[2]}`);

  const writingMatch = line.match(/\bwriting\s+(?:task|part)\s*([12])\b/i);
  if (writingMatch) return normalizeCelpipTaskCode(`w${writingMatch[1]}`);

  const speakingMatch = line.match(/\bspeaking\s+(?:task|part)\s*([1-8])\b/i);
  if (speakingMatch) return normalizeCelpipTaskCode(`s${speakingMatch[1]}`);

  const readingMatch = line.match(/\breading\s+(?:task|part)\s*([1-4])\b/i);
  if (readingMatch) return normalizeCelpipTaskCode(`r${readingMatch[1]}`);

  const listeningMatch = line.match(/\blistening\s+(?:task|part)\s*([1-6])\b/i);
  if (listeningMatch) return normalizeCelpipTaskCode(`l${listeningMatch[1]}`);

  return null;
}

function detectDateFromText(text: string): string | null {
  const m = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  return m ? normalizeExamDate(m[1]) : null;
}

function splitDigestIntoChunks(rawText: string): string[] {
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");
  const chunks: string[] = [];
  let currentLines: string[] = [];
  let currentNonEmpty = 0;
  let currentChars = 0;
  let activeSectionHeader = "";
  let activeDateHeader = "";

  const flush = () => {
    const joined = currentLines.join("\n").trim();
    if (joined) chunks.push(joined);
    currentLines = [];
    currentNonEmpty = 0;
    currentChars = 0;
  };

  const seedChunkWithContext = () => {
    if (activeDateHeader && activeDateHeader !== activeSectionHeader) {
      currentLines.push(activeDateHeader);
      currentChars += activeDateHeader.length + 1;
    }
    if (activeSectionHeader) {
      currentLines.push(activeSectionHeader);
      currentChars += activeSectionHeader.length + 1;
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const isHeading = /^#{1,4}\s+/.test(trimmed);

    if (isHeading) {
      const hasTask = Boolean(detectTaskCodeFromHeading(trimmed));
      const hasDate = Boolean(detectDateFromText(trimmed));

      // Prefer breaking cleanly right before a new section heading when chunk is already substantial
      if (currentNonEmpty >= 8 || currentChars >= CHUNK_MAX_CHARS * 0.65) {
        flush();
      }
      if (hasDate && !hasTask) {
        activeDateHeader = trimmed;
      } else if (hasTask) {
        activeSectionHeader = trimmed;
      } else if (hasDate) {
        activeDateHeader = trimmed;
      }
    }

    const lineLen = line.length + 1;
    if (
      currentNonEmpty > 0 &&
      (currentNonEmpty >= CHUNK_MAX_LINES || currentChars + lineLen > CHUNK_MAX_CHARS)
    ) {
      flush();
      if (!isHeading) {
        seedChunkWithContext();
      }
    }

    currentLines.push(line);
    currentChars += lineLen;
    if (trimmed.length > 0) currentNonEmpty++;
  }

  flush();
  return chunks;
}

function isStructuredRecallLine(trimmed: string): boolean {
  const unformatted = trimmed.replace(/[`*]/g, "");
  if (!unformatted.includes("|")) return false;
  return /\b(?:exam_date|source_url|task_code)\s*:/i.test(unformatted);
}

function isNonRecallNoiseLine(trimmed: string): boolean {
  if (!trimmed) return true;
  if (/^#{1,6}\s+/.test(trimmed)) return true;
  if (/^[-=_*]{3,}$/.test(trimmed)) return true;
  if (/^\|?[\s:-]+\|[\s|:-]*$/.test(trimmed)) return true;
  const plain = trimmed.replace(/^(?:[-*•]|\d+[.)])\s+/, "").replace(/[`*_~]/g, "").trim();
  if (!plain) return true;
  if (
    /\bno\s+(?:concrete\s+)?(?:prompt\s+|exam\s+)?recalls?\s+(?:found|reported|available)\b/i.test(plain) ||
    /\b(?:none\s+reported|no\s+reports?\s+found|no\s+items?\s+found|nothing\s+reported)\b/i.test(plain) ||
    /هیچ\s+گزارشی\s+یافت\s+نشد/.test(plain)
  ) {
    return true;
  }
  if (
    !plain.includes("|") &&
    /^(?:total|summary|coverage|gaps?|missing\s+tasks?|notes?|period|date\s+range|generated|stats?)\s*:/i.test(plain)
  ) {
    return true;
  }
  return false;
}

function parseStructuredDigestLines(rawText: string): {
  items: ExtractedDigestItem[];
  unstructuredText: string;
} {
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");
  const items: ExtractedDigestItem[] = [];
  const remainingLines: string[] = [];

  let ctxTaskCode: string | null = null;
  let ctxExamDate: string | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      remainingLines.push(line);
      continue;
    }

    if (/^#{1,6}\s+/.test(trimmed)) {
      const hTask = detectTaskCodeFromHeading(trimmed);
      const hDate = detectDateFromText(trimmed);
      if (hTask) ctxTaskCode = hTask;
      if (hDate) ctxExamDate = hDate;
      remainingLines.push(line);
      continue;
    }

    if (isNonRecallNoiseLine(trimmed)) {
      continue;
    }

    if (!isStructuredRecallLine(trimmed)) {
      remainingLines.push(line);
      continue;
    }

    const cleanedLine = trimmed.replace(/^(?:[-*•]|\d+[.)])\s+/, "");
    const parts = cleanedLine.split("|").map((p) => p.trim()).filter(Boolean);

    let taskCode: string | null = null;
    let examDate: string | null = null;
    let sourceUrl: string | null = null;
    let title = "";
    let promptText = "";
    const freeParts: string[] = [];

    for (const rawPart of parts) {
      const part = rawPart.replace(/^[`]+|[`]+$/g, "").trim();
      const kv = part.match(/^[`*_]*([a-zA-Z_]+)[`*_]*\s*:\s*(.*)$/);
      if (kv) {
        const key = kv[1].toLowerCase();
        const val = kv[2].replace(/^[`*_]+|[`*_]+$/g, "").trim();
        if (key === "exam_date" || key === "date") {
          examDate = normalizeExamDate(val) ?? detectDateFromText(val);
          continue;
        }
        if (key === "source_url" || key === "url" || key === "link") {
          const urlMatch = val.match(/https?:\/\/[^\s)<>\]"']+/i);
          sourceUrl = urlMatch ? urlMatch[0].replace(/[),.;]+$/, "") : val || null;
          continue;
        }
        if (key === "task_code" || key === "task") {
          taskCode = normalizeCelpipTaskCode(val) ?? detectTaskCodeFromHeading(val);
          continue;
        }
        if (key === "title") {
          title = val;
          continue;
        }
        if (key === "prompt" || key === "prompt_text" || key === "text" || key === "topic") {
          promptText = val;
          continue;
        }
      }

      if (!taskCode) {
        const bareCode = normalizeCelpipTaskCode(part.replace(/^[\[*_`()]+|[\]*_`()]+$/g, ""));
        if (bareCode) {
          taskCode = bareCode;
          continue;
        }
      }

      if (!sourceUrl && /^<?https?:\/\/\S+>?$/i.test(part)) {
        const urlMatch = part.match(/https?:\/\/[^\s)<>\]"']+/i);
        sourceUrl = urlMatch ? urlMatch[0].replace(/[),.;]+$/, "") : null;
        continue;
      }

      freeParts.push(part);
    }

    if (!taskCode && freeParts.length > 0) {
      const inlineMatch = freeParts[0].match(
        /^(?:[`*_\[(\s]*)(celpip_[wlsr][1-8]|[wlsr][1-8])(?:[`*_\]\)]*)[\s:\-—–]+(.+)$/i
      );
      if (inlineMatch) {
        const candidate = normalizeCelpipTaskCode(inlineMatch[1]);
        if (candidate) {
          taskCode = candidate;
          freeParts[0] = inlineMatch[2].trim();
        }
      }
    }

    if (!taskCode) taskCode = ctxTaskCode;
    if (!examDate) examDate = ctxExamDate;

    if (!promptText && freeParts.length > 0) {
      if (!title && freeParts.length >= 2) {
        title = freeParts[0].replace(/^[`*_]+|[`*_]+$/g, "").trim();
        promptText = freeParts.slice(1).join(" — ");
      } else {
        promptText = freeParts.join(" — ");
      }
    }

    if (!title && promptText) {
      title = promptText.slice(0, 88).trim();
    }

    if (!taskCode || !promptText || promptText.length < 15) {
      remainingLines.push(line);
      continue;
    }

    items.push({
      task_code: taskCode,
      title: title.slice(0, 140) || `CELPIP ${taskCode.replace("celpip_", "").toUpperCase()} Recall`,
      prompt_text: promptText,
      exam_date: examDate,
      digest_week: computeIsoWeek(examDate),
      source_url: sourceUrl,
    });
  }

  const meaningfulUnstructured = remainingLines.filter((l) => !isNonRecallNoiseLine(l.trim()));

  return {
    items,
    unstructuredText: meaningfulUnstructured.length > 0 ? remainingLines.join("\n").trim() : "",
  };
}

function normalizeExtractedArray(rawItems: unknown[]): ExtractedDigestItem[] {
  const out: ExtractedDigestItem[] = [];
  for (const item of rawItems) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const task_code = normalizeCelpipTaskCode(rec.task_code);
    const title = String(rec.title || "").trim().slice(0, 140);
    const prompt_text = String(rec.prompt_text || "").trim();
    const exam_date = normalizeExamDate(rec.exam_date);
    const digest_week = computeIsoWeek(exam_date);
    const rawUrl = typeof rec.source_url === "string" ? rec.source_url.trim() : "";
    const source_url = rawUrl ? rawUrl : null;
    if (!task_code || !prompt_text || prompt_text.length < 15) continue;
    out.push({
      task_code,
      title: title || `CELPIP ${task_code.replace("celpip_", "").toUpperCase()} Recall`,
      prompt_text,
      exam_date,
      digest_week,
      source_url,
    });
  }
  return out;
}

async function extractChunkWithGemini(
  apiKey: string,
  chunkText: string,
  chunkIndex: number,
  totalChunks: number
): Promise<{ items: ExtractedDigestItem[]; error?: string }> {
  const extractionPrompt = [
    "You are an expert CELPIP General exam recall extractor.",
    "You will receive a chunk of raw copy-pasted weekly digest markdown containing student recalls organized across sections such as W1, W2, S1-S8, R1-R4, L1-L6.",
    "Task: Extract EVERY distinct real CELPIP exam recall item in this chunk into a clean JSON array.",
    "Rules:",
    "- Ignore section headers, intro/outro chatter, formatting dividers, statistics, duplicates within the chunk, and placeholder notes like 'no recalls found', 'none reported', or 'هیچ گزارشی یافت نشد'.",
    "- Map each item to its exact canonical CELPIP task_code from: celpip_w1, celpip_w2, celpip_s1, celpip_s2, celpip_s3, celpip_s4, celpip_s5, celpip_s6, celpip_s7, celpip_s8, celpip_r1, celpip_r2, celpip_r3, celpip_r4, celpip_l1, celpip_l2, celpip_l3, celpip_l4, celpip_l5, celpip_l6.",
    "- Write a concise, clear English title (max 90 chars) and a clean English prompt_text preserving all concrete details from the recall.",
    "- Capture exam_date as an ISO date string \"YYYY-MM-DD\" when a date is present in the post/section header (e.g. '## [2026-10-04]') or inline text; otherwise set exam_date to null.",
    "- Capture source_url as a direct URL string if a link (e.g. Reddit, YouTube, Telegram, forum URL) is attached to that recall item; otherwise set source_url to null.",
    "- Do NOT invent fake recalls or fake dates. If no valid recalls exist in this chunk, return [].",
    'Return ONLY a valid JSON array of objects: [{ "task_code": string, "title": string, "prompt_text": string, "exam_date": string | null, "source_url": string | null }]',
    "",
    `RAW WEEKLY DIGEST (CHUNK ${chunkIndex + 1}/${totalChunks}):`,
    chunkText,
  ].join("\n");

  const gRes = await fetchGeminiWithFallback(apiKey, {
    contents: [{ role: "user", parts: [{ text: extractionPrompt }] }],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json",
      maxOutputTokens: 8192,
    },
  });

  if (!gRes.ok) {
    const errTxt = await gRes.text().catch(() => "");
    console.error("[import-digest] Gemini HTTP error:", {
      chunkIndex,
      totalChunks,
      status: gRes.status,
      snippet: errTxt.slice(0, 240),
    });
    return {
      items: [],
      error: `Gemini extraction failed (${gRes.status}): ${errTxt.slice(0, 180)}`,
    };
  }

  const gJson = await gRes.json();
  const candidate = gJson?.candidates?.[0];
  const finishReason = String(candidate?.finishReason || "UNKNOWN");
  const rawPartText = String(candidate?.content?.parts?.[0]?.text || "[]");
  const cleaned = stripJsonCodeFences(rawPartText);

  try {
    const parsed = JSON.parse(cleaned);
    const rawItems = Array.isArray(parsed) ? parsed : [];
    return { items: normalizeExtractedArray(rawItems) };
  } catch (parseErr) {
    console.error("[import-digest] Gemini JSON parse failed:", {
      chunkIndex,
      totalChunks,
      finishReason,
      rawLength: rawPartText.length,
      cleanedLength: cleaned.length,
      head: cleaned.slice(0, 140),
      tail: cleaned.slice(-140),
      error: parseErr instanceof Error ? parseErr.message : String(parseErr),
    });

    // Attempt to salvage complete objects from a truncated JSON array
    const salvaged = trySalvageTruncatedJsonArray(cleaned);
    if (salvaged && salvaged.length > 0) {
      console.warn(
        `[import-digest] Salvaged ${salvaged.length} items from truncated chunk ${chunkIndex + 1}/${totalChunks} (finishReason=${finishReason})`
      );
      return { items: normalizeExtractedArray(salvaged) };
    }

    // Fallback to deterministic parser for structured pipe-delimited lines
    const fallback = parseStructuredDigestLines(chunkText);
    if (fallback.items.length > 0) {
      return { items: fallback.items };
    }

    return {
      items: [],
      error: `پاسخ استخراج‌شده از Gemini فرمت JSON معتبر نداشت (chunk ${chunkIndex + 1}/${totalChunks}, finishReason=${finishReason}, len=${rawPartText.length}).`,
    };
  }
}

const VALID_PTE_CODES = new Set(ADMIN_EXAM_REGISTRY.pte.tasks.map((t) => t.code));
const VALID_TCF_CODES = new Set(ADMIN_EXAM_REGISTRY.tcf.tasks.map((t) => t.code));
const PTE_ACADEMIC_EXCLUDED_RE = /\b(write\s+essay|academic\s+essay|retell\s+lecture|re-?tell\s+lecture|highlight\s+correct\s+summary|\bhcs\b|\brl\b|\bwe_essay\b)\b/i;

function normalizePteTaskCode(raw: unknown): string | null {
  const s = String(raw || "").trim().toLowerCase();
  if (!s || PTE_ACADEMIC_EXCLUDED_RE.test(s)) return null;
  const clean = s.replace(/[\s-]+/g, "_");
  const aliases: Record<string, string> = {
    read_aloud: "ra",
    repeat_sentence: "rs",
    describe_image: "di",
    respond_to_a_situation: "rts",
    respond_situation: "rts",
    answer_short_question: "asq",
    summarize_written_text: "swt",
    write_email: "we",
    rw_fill_in_blanks: "fib_rw",
    rw_fib: "fib_rw",
    r_fill_in_blanks: "fib_r",
    r_fib: "fib_r",
    l_fill_in_blanks: "fib_l",
    l_fib: "fib_l",
    reorder_paragraphs: "ro",
    re_order_paragraphs: "ro",
    reorder: "ro",
    r_mc_multiple: "mcm_r",
    r_mc_single: "mcs_r",
    l_mc_multiple: "mcm_l",
    l_mc_single: "mcs_l",
    summarize_spoken_text: "sst",
    select_missing_word: "smw",
    highlight_incorrect_words: "hiw",
    write_from_dictation: "wfd",
  };
  const mapped = aliases[clean] || clean;
  return VALID_PTE_CODES.has(mapped) ? mapped : null;
}

function normalizeTcfTaskCode(raw: unknown): string | null {
  const clean = String(raw || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (VALID_TCF_CODES.has(clean)) return clean;
  const aliases: Record<string, string> = {
    co: "tcf_co",
    ce: "tcf_ce",
    ee1: "tcf_ee_t1",
    ee_t1: "tcf_ee_t1",
    ee2: "tcf_ee_t2",
    ee_t2: "tcf_ee_t2",
    ee3: "tcf_ee_t3",
    ee_t3: "tcf_ee_t3",
    eo1: "tcf_eo_t1",
    eo_t1: "tcf_eo_t1",
    eo2: "tcf_eo_t2",
    eo_t2: "tcf_eo_t2",
    eo3: "tcf_eo_t3",
    eo_t3: "tcf_eo_t3",
  };
  const mapped = aliases[clean] || clean;
  return VALID_TCF_CODES.has(mapped) ? mapped : null;
}

const GENERIC_PTE_TITLES = new Set([
  "read aloud", "repeat sentence", "describe image", "respond to a situation",
  "answer short question", "summarize written text", "write email",
  "re order paragraphs", "reorder paragraphs", "fill in the blanks",
  "summarize spoken text", "select missing word", "highlight incorrect words",
  "write from dictation", "ra", "rs", "di", "rts", "asq", "swt", "we", "ro",
  "sst", "smw", "hiw", "wfd",
]);

function normBodyForDedup(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .replace(/look at the (?:text|image) below[^.\n]*\.?/gi, " ")
    .replace(/in \d+ seconds,?\s*(?:you must|please)[^.\n]*\.?/gi, " ")
    .replace(/[^a-z0-9àâäéèêëîïôöùûüç\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function bodyTokens(norm: string): Set<string> {
  const stop = new Set(["the", "and", "for", "with", "from", "that", "this", "into", "your", "you", "are", "have", "will"]);
  return new Set(norm.split(" ").filter((w) => w.length >= 3 && !stop.has(w)));
}

function tokenJaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
}

function extractUniquePteBody(taskCode: string, c: Record<string, any>): string {
  const passageTasks = new Set(["ra", "rs", "swt", "fib_rw", "fib_r", "ro", "sst", "fib_l", "hiw", "wfd", "mcm_r", "mcs_r", "mcm_l", "mcs_l", "smw"]);
  if (passageTasks.has(taskCode)) {
    const unique = [c?.passage_text, c?.passage_with_blanks, c?.audio_script, c?.transcript]
      .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
      .join(" ");
    if (unique.trim()) return normBodyForDedup(unique);
  }
  return normBodyForDedup(String(c?.prompt_text || c?.passage_text || c?.audio_script || ""));
}

async function extractMultiExamChunkWithGemini(
  apiKey: string,
  examType: "pte" | "tcf",
  chunkText: string
): Promise<{ items: ExtractedDigestItem[]; error?: string }> {
  const validList =
    examType === "pte"
      ? ADMIN_EXAM_REGISTRY.pte.tasks.map((t) => `${t.code} (${t.label})`).join(", ")
      : ADMIN_EXAM_REGISTRY.tcf.tasks.map((t) => `${t.code} (${t.label})`).join(", ");

  const extraRules =
    examType === "pte"
      ? "- STRICTLY EXCLUDE PTE Academic-only tasks (Academic Essay / Write Essay, Retell Lecture, Highlight Correct Summary / HCS). Only output PTE Core tasks.\n- Set 'title' to a short, specific 3-6 word topic title (NEVER generic names like 'Read Aloud' or 'Repeat Sentence')."
      : "- Only output valid TCF Canada tasks.";

  const prompt = [
    `You are a strict ${examType === "pte" ? "PTE Core" : "TCF Canada"} exam recall extractor.`,
    "Extract ALL distinct real exam recall items from the raw digest chunk below.",
    "RULES:",
    "- Ignore headers, noise, duplicates, and 'no recalls found' notes.",
    `- Use ONLY valid task_code values: ${validList}.`,
    extraRules,
    "- Capture exam_date as ISO YYYY-MM-DD when present, else null.",
    "- Capture source_url when a direct URL is present, else null.",
    'Return ONLY a valid JSON array: [{ "task_code": string, "title": string, "prompt_text": string, "exam_date": "YYYY-MM-DD"|null, "source_url": string|null }]',
    "",
    "DIGEST CHUNK:",
    chunkText,
  ].join("\n");

  const res = await fetchGeminiWithFallback(apiKey, {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json",
      maxOutputTokens: 8192,
    },
  });
  if (!res.ok) {
    return { items: [], error: `Gemini HTTP ${res.status}` };
  }
  const json = await res.json();
  const raw = stripJsonCodeFences(String(json?.candidates?.[0]?.content?.parts?.[0]?.text || "[]"));
  let parsed: unknown[] | null = null;
  try {
    const p = JSON.parse(raw);
    if (Array.isArray(p)) parsed = p;
  } catch {
    parsed = trySalvageTruncatedJsonArray(raw);
  }
  if (!parsed) return { items: [], error: "Invalid JSON from Gemini" };

  const items: ExtractedDigestItem[] = [];
  for (const rawItem of parsed) {
    if (!rawItem || typeof rawItem !== "object") continue;
    const obj = rawItem as Record<string, unknown>;
    const rawCode = String(obj.task_code || "");
    const tc = examType === "pte" ? normalizePteTaskCode(rawCode) : normalizeTcfTaskCode(rawCode);
    if (!tc) continue;
    const promptText = String(obj.prompt_text || "").trim();
    if (promptText.length < 12) continue;
    let title = String(obj.title || "").trim().slice(0, 120);
    if (!title || GENERIC_PTE_TITLES.has(title.toLowerCase())) {
      title = promptText.split(/[.;:\n?!]/)[0].trim().split(/\s+/).slice(0, 7).join(" ").slice(0, 120) || tc.toUpperCase();
    }
    const examDate = normalizeExamDate(obj.exam_date);
    const srcUrl = typeof obj.source_url === "string" && /^https?:\/\//i.test(obj.source_url.trim()) ? obj.source_url.trim() : null;
    items.push({
      task_code: tc,
      title,
      prompt_text: promptText,
      exam_date: examDate,
      digest_week: computeIsoWeek(examDate),
      source_url: srcUrl,
    });
  }
  return { items };
}

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAdminRequest(req);
    if (auth.errorResponse) return auth.errorResponse;

    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json(
        { ok: false, error: "Supabase server client is not configured." },
        { status: 500 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawText = String(body?.text || "").trim();
    const sourceLabel = String(body?.source || "weekly_digest").trim() || "weekly_digest";
    const examType: AdminExamKey = normalizeAdminExamKey(body?.examType || body?.exam_type) || "celpip";
    const isPredictionFlag = examType === "pte" ? Boolean(body?.isPrediction ?? body?.is_prediction ?? false) : true;

    if (rawText.length < 10) {
      return NextResponse.json(
        { ok: false, error: "متن دایجست هفتگی الزامی است." },
        { status: 400 }
      );
    }

    // --- PTE Core & TCF Canada branch (exam-aware parsing & body-only deduplication) ---
    if (examType === "pte" || examType === "tcf") {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return NextResponse.json({ ok: false, error: "GEMINI_API_KEY is missing on the server." }, { status: 500 });
      }
      const chunks = splitDigestIntoChunks(rawText);
      const extracted: ExtractedDigestItem[] = [];
      const chunkErrors: string[] = [];
      for (let i = 0; i < chunks.length; i += 2) {
        const batch = chunks.slice(i, i + 2);
        const results = await Promise.all(
          batch.map((ch) => extractMultiExamChunkWithGemini(apiKey, examType, ch))
        );
        for (const r of results) {
          if (r.items.length > 0) extracted.push(...r.items);
          if (r.error) chunkErrors.push(r.error);
        }
      }

      if (extracted.length === 0 && chunkErrors.length > 0) {
        return NextResponse.json({ ok: false, error: chunkErrors[0] }, { status: 502 });
      }
      if (extracted.length === 0) {
        return NextResponse.json({ ok: true, total_found: 0, inserted: 0, skipped_duplicates: 0, items: [] });
      }

      const neededCodes = Array.from(new Set(extracted.map((x) => x.task_code)));
      const { data: existingRows, error: exErr } = await supabase
        .from("exam_questions")
        .select("id, task_code, title, content")
        .eq("exam_type", examType)
        .in("task_code", neededCodes)
        .in("status", ["published", "quarantined"])
        .limit(2000);
      if (exErr) {
        return NextResponse.json({ ok: false, error: `Supabase lookup error: ${exErr.message}` }, { status: 500 });
      }

      const bodiesByTask = new Map<string, Array<{ norm: string; toks: Set<string> }>>();
      for (const r of existingRows || []) {
        const tc = String((r as any).task_code || "");
        const bNorm = extractUniquePteBody(tc, ((r as any).content || {}) as Record<string, any>);
        if (!bNorm) continue;
        if (!bodiesByTask.has(tc)) bodiesByTask.set(tc, []);
        bodiesByTask.get(tc)!.push({ norm: bNorm, toks: bodyTokens(bNorm) });
      }

      const taskSpecMap = new Map(ADMIN_EXAM_REGISTRY[examType].tasks.map((t) => [t.code, t]));
      const rowsToInsert: Array<Record<string, any>> = [];
      let skippedDuplicates = 0;

      for (const item of extracted) {
        const candNorm = normBodyForDedup(item.prompt_text);
        const candToks = bodyTokens(candNorm);
        const pool = bodiesByTask.get(item.task_code) || [];
        const isDup = pool.some((ex) => {
          if (candNorm.length >= 25 && ex.norm === candNorm) return true;
          if (candToks.size >= 5 && ex.toks.size >= 5 && tokenJaccard(candToks, ex.toks) >= 0.7) return true;
          return false;
        });
        if (isDup) {
          skippedDuplicates++;
          continue;
        }

        const cap = taskSpecMap.get(item.task_code);
        const seed = `${examType}|${item.task_code}|${candNorm.slice(0, 220)}`;
        const rowId = `digest_${examType}_${item.task_code}_${makeHash(seed)}`;
        const contentObj: Record<string, any> = {
          prompt_text: item.prompt_text,
          source: sourceLabel,
          source_type: "recall",
          exam_date: item.exam_date,
          digest_week: item.digest_week,
          source_url: item.source_url,
        };
        if (examType === "pte") {
          if (["ra", "swt", "fib_rw", "fib_r", "mcm_r", "mcs_r"].includes(item.task_code)) {
            contentObj.passage_text = item.prompt_text;
          }
          if (cap?.needsAudio) {
            contentObj.audio_script = item.prompt_text;
          }
        }

        rowsToInsert.push({
          id: rowId,
          exam_type: examType,
          skill: cap?.skill || "writing",
          task_code: item.task_code,
          task_title: (cap?.label || item.title).slice(0, 140),
          title: item.title,
          difficulty: "Medium",
          is_prediction: isPredictionFlag,
          status: "quarantined",
          curation_tier: "Needs Review",
          quality_score: 0,
          audit_notes: `Imported from weekly digest (${examType.toUpperCase()} / ${sourceLabel}).`,
          content: contentObj,
        });
        pool.push({ norm: candNorm, toks: candToks });
        bodiesByTask.set(item.task_code, pool);
      }

      if (rowsToInsert.length > 0) {
        for (let i = 0; i < rowsToInsert.length; i += 100) {
          const { error: upsertErr } = await supabase
            .from("exam_questions")
            .upsert(rowsToInsert.slice(i, i + 100), { onConflict: "id" });
          if (upsertErr) {
            return NextResponse.json({ ok: false, error: `Supabase insert error: ${upsertErr.message}` }, { status: 500 });
          }
        }
      }

      return NextResponse.json({
        ok: true,
        exam_type: examType,
        total_found: extracted.length,
        inserted: rowsToInsert.length,
        skipped_duplicates: skippedDuplicates,
        items: rowsToInsert.map((r) => ({
          id: r.id,
          task_code: r.task_code,
          title: r.title,
          prompt_text: r.content.prompt_text,
          exam_date: r.content.exam_date ?? null,
          digest_week: r.content.digest_week,
          source_url: r.content.source_url ?? null,
          status: r.status,
        })),
      });
    }

    // 1. Fast deterministic parse for structured pipe-delimited lines (zero token truncation)
    const structuredPass = parseStructuredDigestLines(rawText);
    const extracted: ExtractedDigestItem[] = [...structuredPass.items];
    const chunkErrors: string[] = [];

    // 2. For any remaining unstructured markdown/free-text lines, split into safe chunks & call Gemini
    if (structuredPass.unstructuredText.length >= 15) {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        if (extracted.length === 0) {
          return NextResponse.json(
            { ok: false, error: "GEMINI_API_KEY is missing on the server." },
            { status: 500 }
          );
        }
      } else {
        const chunks = splitDigestIntoChunks(structuredPass.unstructuredText);
        const CONCURRENCY = 2;
        for (let i = 0; i < chunks.length; i += CONCURRENCY) {
          const batch = chunks.slice(i, i + CONCURRENCY);
          const results = await Promise.all(
            batch.map((chunk, offset) =>
              extractChunkWithGemini(apiKey, chunk, i + offset, chunks.length)
            )
          );
          for (const res of results) {
            if (res.items.length > 0) extracted.push(...res.items);
            if (res.error) chunkErrors.push(res.error);
          }
        }
      }
    }

    if (extracted.length === 0 && chunkErrors.length > 0) {
      return NextResponse.json(
        { ok: false, error: chunkErrors[0] },
        { status: 502 }
      );
    }

    if (extracted.length === 0) {
      return NextResponse.json({
        ok: true,
        total_found: 0,
        inserted: 0,
        skipped_duplicates: 0,
        items: [],
      });
    }

    // Load existing CELPIP rows per task_code for deduplication
    const neededCodes = new Set<string>(extracted.map((x) => x.task_code));
    if (neededCodes.has("celpip_s3")) neededCodes.add("celpip_s4");

    const { data: existingRows, error: exErr } = await supabase
      .from("exam_questions")
      .select("id, task_code, title, content")
      .eq("exam_type", "celpip")
      .in("task_code", Array.from(neededCodes))
      .in("status", ["published", "quarantined"])
      .limit(2000);

    if (exErr) {
      return NextResponse.json(
        { ok: false, error: `Supabase lookup error: ${exErr.message}` },
        { status: 500 }
      );
    }

    const poolByTask = new Map<
      string,
      Array<{ id?: string; title?: string; content?: Record<string, any> }>
    >();
    for (const r of existingRows || []) {
      const tc = String((r as any).task_code || "");
      if (!poolByTask.has(tc)) poolByTask.set(tc, []);
      poolByTask.get(tc)!.push({
        id: (r as any).id,
        title: (r as any).title,
        content: (r as any).content,
      });
    }

    const rowsToInsert: Array<Record<string, any>> = [];
    let skippedDuplicates = 0;

    for (const item of extracted) {
      const pool = poolByTask.get(item.task_code) || [];
      const dup = checkDuplicateContent(
        { title: item.title, content: { prompt_text: item.prompt_text } },
        pool,
        0.7
      );
      if (dup.isDuplicate) {
        skippedDuplicates++;
        continue;
      }

      const spec = getCelpipTaskSpec(item.task_code);
      const skill = (spec?.skill as SkillKey) || inferSkill(item.task_code);
      const seed = `${item.task_code}|${item.title}|${item.prompt_text.slice(0, 200)}`;
      const isS3 = item.task_code === "celpip_s3";
      const pairId = isS3 ? makeHash(`s3s4|${seed}`) : null;
      const rowId = isS3 ? `pair_s3_${pairId}` : `digest_${makeHash(seed)}`;

      const row = {
        id: rowId,
        exam_type: "celpip" as const,
        skill,
        task_code: item.task_code,
        task_title: (spec?.label || item.title).slice(0, 140),
        title: item.title,
        difficulty: "Medium" as const,
        ...(spec ? { prep_seconds: spec.prepSeconds, duration_seconds: spec.durationSeconds } : {}),
        is_prediction: true,
        status: "quarantined" as const,
        curation_tier: "Needs Review" as const,
        quality_score: 0,
        audit_notes: `Imported from weekly digest (${sourceLabel}).`,
        content: {
          prompt_text: item.prompt_text,
          source: sourceLabel,
          source_type: "recall",
          exam_date: item.exam_date,
          digest_week: item.digest_week,
          source_url: item.source_url,
          ...(pairId ? { pair_id: pairId, shared_pair_id: pairId } : {}),
        },
      };

      rowsToInsert.push(row);
      pool.push({ id: row.id, title: row.title, content: row.content });
      poolByTask.set(item.task_code, pool);

      // Automatically pair celpip_s3 with celpip_s4 sharing pair_id + official S4 prompt
      if (isS3 && pairId) {
        const s4Spec = getCelpipTaskSpec("celpip_s4");
        const s4Title = `${item.title.replace(/\s*\(describing a scene\)\s*/i, "").trim()} (Predictions)`.slice(0, 140);
        const s4Row = {
          id: `pair_s4_${pairId}`,
          exam_type: "celpip" as const,
          skill: "speaking" as const,
          task_code: "celpip_s4",
          task_title: s4Spec?.label || "Speaking Task 4: Making Predictions",
          title: s4Title,
          difficulty: "Medium" as const,
          ...(s4Spec ? { prep_seconds: s4Spec.prepSeconds, duration_seconds: s4Spec.durationSeconds } : {}),
          is_prediction: true,
          status: "quarantined" as const,
          curation_tier: "Needs Review" as const,
          quality_score: 0,
          audit_notes: `Auto-paired with ${rowId} from weekly digest (${sourceLabel}).`,
          content: {
            prompt_text: OFFICIAL_S4_PROMPT,
            source: sourceLabel,
            source_type: "recall",
            exam_date: item.exam_date,
            digest_week: item.digest_week,
            source_url: item.source_url,
            pair_id: pairId,
            shared_pair_id: pairId,
            paired_scene_description: item.prompt_text,
          },
        };
        rowsToInsert.push(s4Row);
        const s4Pool = poolByTask.get("celpip_s4") || [];
        s4Pool.push({ id: s4Row.id, title: s4Row.title, content: s4Row.content });
        poolByTask.set("celpip_s4", s4Pool);
      }
    }

    if (rowsToInsert.length > 0) {
      const BATCH_SIZE = 100;
      for (let i = 0; i < rowsToInsert.length; i += BATCH_SIZE) {
        const batch = rowsToInsert.slice(i, i + BATCH_SIZE);
        const { error: upsertErr } = await supabase
          .from("exam_questions")
          .upsert(batch, { onConflict: "id" });
        if (upsertErr) {
          return NextResponse.json(
            { ok: false, error: `Supabase insert error: ${upsertErr.message}` },
            { status: 500 }
          );
        }
      }
    }

    return NextResponse.json({
      ok: true,
      total_found: extracted.length,
      inserted: rowsToInsert.length,
      skipped_duplicates: skippedDuplicates,
      items: rowsToInsert.map((r) => ({
        id: r.id,
        task_code: r.task_code,
        title: r.title,
        prompt_text: r.content.prompt_text,
        exam_date: r.content.exam_date ?? null,
        digest_week: r.content.digest_week,
        source_url: r.content.source_url ?? null,
        status: r.status,
      })),
    });
  } catch (e: unknown) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Unknown error" },
      { status: 500 }
    );
  }
}
