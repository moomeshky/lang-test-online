import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
];

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "being", "by", "can", "could",
  "did", "do", "does", "for", "from", "had", "has", "have", "he", "her", "here",
  "him", "his", "how", "i", "if", "in", "into", "is", "it", "its", "just", "may",
  "me", "more", "most", "my", "no", "not", "of", "on", "or", "our", "out", "over",
  "she", "should", "so", "some", "such", "than", "that", "the", "their", "them",
  "then", "there", "these", "they", "this", "those", "to", "too", "under", "up",
  "us", "very", "was", "we", "were", "what", "when", "where", "which", "who",
  "will", "with", "would", "you", "your",
  // Common French stopwords for TCF Canada
  "le", "la", "les", "un", "une", "des", "du", "de", "d", "et", "en", "est",
  "pour", "dans", "sur", "avec", "par", "que", "qui", "au", "aux", "ce", "cette",
  "ces", "vous", "nous", "ils", "elles", "elle", "il", "ou", "pas", "plus", "se",
  "son", "sa", "ses", "leur", "leurs", "mais", "tout", "tous", "ne",
]);

const STATIC_BOILERPLATE_RE =
  /\b(?:look at the (?:text|chart|diagram|image|graph) below|in \d+ seconds you must|you will hear a (?:sentence|recording|short|question)|please repeat the sentence|below is a text with blanks|the text boxes in the left panel have been placed in a random order|read the (?:passage|text) below and summarize|write a summary of the text|you have \d+ minutes to finish this task)\b/gi;

export type DedupeVerdict = "EXACT_SAME" | "SIMILAR_TOPIC" | "UNIQUE";

interface RowLite {
  id: string;
  exam_type: string;
  task_code: string;
  title: string;
  status: string;
  is_prediction?: boolean | null;
  content?: Record<string, any> | null;
}

interface DedupeResultItem {
  id: string;
  verdict: DedupeVerdict;
  confidence: number;
  match_id: string | null;
  match_title: string | null;
  match_status: string | null;
  match_is_official: boolean;
  match_is_prediction: boolean;
  reason_fa: string;
  local_score: number;
}

function extractCombinedText(row: RowLite): string {
  const c = (row.content || {}) as Record<string, any>;
  const parts: string[] = [];
  if (row.title) parts.push(String(row.title));
  if (c.prompt_text) parts.push(String(c.prompt_text));
  if (c.passage_text) parts.push(String(c.passage_text));
  if (c.audio_script) parts.push(String(c.audio_script));
  else if (c.transcript) parts.push(String(c.transcript));
  if (Array.isArray(c.reorder_items) && c.reorder_items.length > 0) {
    parts.push(c.reorder_items.map((x: any) => String(x || "")).join(" "));
  } else if (Array.isArray(c.paragraphs) && c.paragraphs.length > 0) {
    parts.push(
      c.paragraphs
        .map((p: any) => (typeof p === "string" ? p : String(p?.text || p?.content || "")))
        .join(" ")
    );
  }
  if (Array.isArray(c.email_bullets) && c.email_bullets.length > 0) {
    parts.push(c.email_bullets.map((x: any) => String(x || "")).join(" "));
  }
  if (Array.isArray(c.survey_options) && c.survey_options.length > 0) {
    parts.push(
      c.survey_options
        .map((x: any) => (typeof x === "string" ? x : String(x?.text || x?.label || "")))
        .join(" ")
    );
  }
  return parts
    .join(" ")
    .replace(STATIC_BOILERPLATE_RE, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\{\{\d+\}\}|\[\[BLANK:\d+\]\]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(text: string): { words: Set<string>; numbers: Set<string> } {
  const norm = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ");
  const words = new Set<string>();
  const numbers = new Set<string>();
  for (const tok of norm.split(/\s+/)) {
    if (!tok) continue;
    if (/^\d+$/.test(tok)) {
      numbers.add(tok);
      if (tok.length >= 2) words.add(tok);
    } else if (tok.length >= 3 && !STOPWORDS.has(tok)) {
      words.add(tok);
    }
  }
  return { words, numbers };
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) {
    if (b.has(x)) inter++;
  }
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
}

function computePreFilterScore(
  a: { words: Set<string>; numbers: Set<string> },
  b: { words: Set<string>; numbers: Set<string> }
): number {
  const wordJac = jaccard(a.words, b.words);
  if (a.numbers.size > 0 && b.numbers.size > 0) {
    const numJac = jaccard(a.numbers, b.numbers);
    return wordJac * 0.78 + numJac * 0.22;
  }
  return wordJac;
}

function isRowOfficial(row?: RowLite | null): boolean {
  if (!row) return false;
  return String(row.content?.source_type || "").toLowerCase() === "official";
}

function buildCompactSummary(row: RowLite): string {
  const txt = extractCombinedText(row).slice(0, 650);
  return `ID: ${row.id} | Status: ${row.status}${isRowOfficial(row) ? " (OFFICIAL)" : ""}${row.is_prediction ? " (Core P)" : ""} | Title: ${row.title}\nText: ${txt}`;
}

async function judgeWithGemini(
  target: RowLite,
  candidates: Array<{ row: RowLite; score: number }>
): Promise<{
  match_id: string | null;
  verdict: DedupeVerdict;
  confidence: number;
  reason_fa: string;
}> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const top = candidates[0];
    if (top && top.score >= 0.65) {
      return {
        match_id: top.row.id,
        verdict: "EXACT_SAME",
        confidence: Math.min(0.95, top.score),
        reason_fa: "همپوشانی بسیار بالای واژگان با سوال موجود (بدون کلید Gemini).",
      };
    }
    return {
      match_id: top?.row.id || null,
      verdict: "SIMILAR_TOPIC",
      confidence: top?.score || 0.5,
      reason_fa: "شباهت موضوعی با سوال موجود (بررسی با هوش مصنوعی در دسترس نبود).",
    };
  }

  const prompt = [
    `You are a strict semantic duplicate detector for an exam question bank (${target.exam_type.toUpperCase()} / ${target.task_code}).`,
    "Compare the TARGET draft question against the CANDIDATE existing questions below.",
    "Definitions:",
    '- "EXACT_SAME": The target is the SAME underlying exam question, scenario, chart/data, passage, or sentence as one of the candidates — even if paraphrased, slightly reworded, using different character names, or shortened/expanded.',
    '- "SIMILAR_TOPIC": The target shares a general theme/topic with a candidate, but asks a genuinely different question, different scenario, or different data set.',
    '- "UNIQUE": Clearly a distinct question with no meaningful overlap.',
    "Return ONLY valid JSON matching:",
    '{"match_id":"<best matching candidate ID or null>","verdict":"EXACT_SAME"|"SIMILAR_TOPIC"|"UNIQUE","confidence":0.0,"reason_fa":"دلیل کوتاه و شفاف به فارسی (حداکثر ۱ جمله)"}',
    "",
    "TARGET DRAFT:",
    buildCompactSummary(target),
    "",
    "EXISTING CANDIDATES:",
    candidates
      .map((c, idx) => `--- Candidate ${idx + 1} (lexical_score=${c.score.toFixed(2)}) ---\n${buildCompactSummary(c.row)}`)
      .join("\n\n"),
  ].join("\n");

  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(28000),
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.1,
              maxOutputTokens: 320,
            },
          }),
        }
      );
      if (!res.ok) continue;
      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const text = parts
        .filter((p: any) => !p?.thought && typeof p?.text === "string")
        .map((p: any) => p.text)
        .join("")
        .trim();
      if (!text) continue;
      const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      const s = cleaned.indexOf("{");
      const e = cleaned.lastIndexOf("}");
      if (s === -1 || e <= s) continue;
      const parsed = JSON.parse(cleaned.slice(s, e + 1));

      const rawVerdict = String(parsed?.verdict || "UNIQUE").toUpperCase().trim();
      const verdict: DedupeVerdict =
        rawVerdict === "EXACT_SAME" || rawVerdict === "SIMILAR_TOPIC" ? rawVerdict : "UNIQUE";
      const validIds = new Set(candidates.map((c) => c.row.id));
      const rawMatchId = typeof parsed?.match_id === "string" ? parsed.match_id.trim() : "";
      const match_id =
        verdict === "UNIQUE"
          ? null
          : validIds.has(rawMatchId)
          ? rawMatchId
          : candidates[0]?.row.id || null;
      const conf = Number(parsed?.confidence);
      const confidence = Number.isFinite(conf) ? Math.max(0, Math.min(1, conf)) : 0.75;
      const reason_fa =
        typeof parsed?.reason_fa === "string" && parsed.reason_fa.trim()
          ? parsed.reason_fa.trim()
          : verdict === "EXACT_SAME"
          ? "همان سناریو یا متن با بیان متفاوت در بانک موجود است."
          : verdict === "SIMILAR_TOPIC"
          ? "موضوع مشابهی در بانک وجود دارد اما سوال متفاوت است."
          : "سوال یکتا است.";

      return { match_id, verdict, confidence, reason_fa };
    } catch {
      continue;
    }
  }

  const top = candidates[0];
  return {
    match_id: top && top.score >= 0.55 ? top.row.id : null,
    verdict: top && top.score >= 0.65 ? "EXACT_SAME" : top && top.score >= 0.3 ? "SIMILAR_TOPIC" : "UNIQUE",
    confidence: top?.score || 0.5,
    reason_fa: "بررسی با هوش مصنوعی ناموفق بود؛ نتیجه بر اساس شباهت واژگانی محاسبه شد.",
  };
}

export async function POST(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return NextResponse.json({ ok: false, error: "Supabase env missing" }, { status: 500 });
  }

  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data: userData } = await sb.auth.getUser(token);
  if (userData?.user?.app_metadata?.role !== "admin") {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const rawIds: string[] = Array.isArray(body?.ids)
      ? body.ids.map((x: unknown) => String(x || "").trim()).filter(Boolean)
      : body?.id
      ? [String(body.id).trim()].filter(Boolean)
      : [];

    const uniqueIds = Array.from(new Set(rawIds)).slice(0, 25);
    if (uniqueIds.length === 0) {
      return NextResponse.json({ ok: false, error: "Missing id or ids" }, { status: 400 });
    }

    // Fetch target rows strictly read-only
    const { data: targetRows, error: tErr } = await sb
      .from("exam_questions")
      .select("id, exam_type, task_code, title, status, is_prediction, content")
      .in("id", uniqueIds);

    if (tErr || !targetRows || targetRows.length === 0) {
      return NextResponse.json(
        { ok: false, error: tErr?.message || "Target row(s) not found" },
        { status: 404 }
      );
    }

    // Group targets by (exam_type, task_code) to minimize Supabase pool queries
    const poolCache = new Map<string, { rows: RowLite[]; tokens: Map<string, { words: Set<string>; numbers: Set<string> }> }>();

    const results: DedupeResultItem[] = [];

    for (const target of targetRows as RowLite[]) {
      const poolKey = `${target.exam_type}::${target.task_code}`;
      let pool = poolCache.get(poolKey);
      if (!pool) {
        const { data: peers } = await sb
          .from("exam_questions")
          .select("id, exam_type, task_code, title, status, is_prediction, content")
          .eq("exam_type", target.exam_type)
          .eq("task_code", target.task_code)
          .limit(1000);
        const peerRows = (peers || []) as RowLite[];
        const tokMap = new Map<string, { words: Set<string>; numbers: Set<string> }>();
        for (const p of peerRows) {
          tokMap.set(p.id, tokenize(extractCombinedText(p)));
        }
        pool = { rows: peerRows, tokens: tokMap };
        poolCache.set(poolKey, pool);
      }

      const targetTok = pool.tokens.get(target.id) || tokenize(extractCombinedText(target));

      // Stage 1: Fast local pre-filter (top 3 candidates with score >= 0.18)
      const scored: Array<{ row: RowLite; score: number }> = [];
      for (const peer of pool.rows) {
        if (peer.id === target.id) continue;
        const peerTok = pool.tokens.get(peer.id);
        if (!peerTok) continue;
        const score = computePreFilterScore(targetTok, peerTok);
        if (score >= 0.18) {
          scored.push({ row: peer, score });
        }
      }

      scored.sort((a, b) => {
        if (Math.abs(b.score - a.score) > 0.02) return b.score - a.score;
        // Prefer published / official rows on close ties
        const aRank = (isRowOfficial(a.row) ? 2 : 0) + (a.row.status === "published" ? 1 : 0);
        const bRank = (isRowOfficial(b.row) ? 2 : 0) + (b.row.status === "published" ? 1 : 0);
        return bRank - aRank;
      });

      const topCandidates = scored.slice(0, 3);
      if (topCandidates.length === 0) {
        results.push({
          id: target.id,
          verdict: "UNIQUE",
          confidence: 0.95,
          match_id: null,
          match_title: null,
          match_status: null,
          match_is_official: false,
          match_is_prediction: false,
          reason_fa: "هیچ سوال مشابهی در بانک این تسک یافت نشد.",
          local_score: 0,
        });
        continue;
      }

      // Stage 2: Gemini semantic judge on top 1-3 candidates
      const judged = await judgeWithGemini(target, topCandidates);
      const matched = judged.match_id
        ? topCandidates.find((c) => c.row.id === judged.match_id) || topCandidates[0]
        : null;

      results.push({
        id: target.id,
        verdict: judged.verdict,
        confidence: judged.confidence,
        match_id: matched ? matched.row.id : null,
        match_title: matched ? matched.row.title : null,
        match_status: matched ? matched.row.status : null,
        match_is_official: isRowOfficial(matched?.row),
        match_is_prediction: Boolean(matched?.row?.is_prediction),
        reason_fa: judged.reason_fa,
        local_score: matched ? Number(matched.score.toFixed(3)) : Number((topCandidates[0]?.score || 0).toFixed(3)),
      });
    }

    return NextResponse.json({
      ok: true,
      result: results.length === 1 ? results[0] : undefined,
      results,
    });
  } catch (err) {
    console.error("[studio-dedupe] Error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Semantic dedupe failed" },
      { status: 500 }
    );
  }
}
