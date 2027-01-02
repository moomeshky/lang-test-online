import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  ensureR3NotGivenLine,
  R3_NOT_GIVEN_LINE,
  stripLeadingClozeIntro,
  validateCelpipRowForPublish,
} from "@/lib/celpipPublishGate";
import { getCelpipTaskSpec } from "@/lib/celpipCanonicalSpec";
import { normalizeAdminExamKey, type AdminExamKey } from "@/lib/adminExamRegistry";
import { isGenericOrInvalidTitle } from "@/lib/qaGate";
import { formatGoldCalibrationBlock } from "@/lib/officialGoldExamples";

const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
];

const BROKEN_TITLE_RE =
  /(?:\(Section\)|:\s*\(|crawler_|TBD|TODO|placeholder|^\s*$|:\s*$)/i;

const S5_LEAK_RE =
  /(?:is the better choice|your\s+[a-z'’\s]+(?:choice|suggestion)|eddie[’']s\s+choice|comparing and persuading|alternative option|choose one|option\s+[ab12]\s*:|you think|convince)/i;

const normBullet = (s: unknown) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const normDigits = (s: unknown) => String(s || "").replace(/[^0-9]/g, "");

const OPTION_PREFIX_RE = /^(?:option\s*[a-e1-5]|choice\s*[a-e1-5]|[a-e]\s*[).:])\s*[:\-–—]?\s*/i;

function stripDuplicateOptionPrefix(raw: unknown): string {
  let s = String(raw || "").trim();
  // Strip up to 2 stacked prefixes (e.g. "Option A: Option A: ...")
  for (let i = 0; i < 2; i++) {
    const next = s.replace(OPTION_PREFIX_RE, "").trim();
    if (next === s) break;
    s = next;
  }
  return s;
}

const PROMPT_STUB_TASKS_BY_EXAM: Record<AdminExamKey, Set<string>> = {
  celpip: new Set([
    "celpip_w1",
    "celpip_w2",
    "celpip_s1",
    "celpip_s2",
    "celpip_s5",
    "celpip_s6",
    "celpip_s7",
    "celpip_s8",
  ]),
  pte: new Set(["we", "rts", "swt", "sst"]),
  tcf: new Set([
    "tcf_ee_t1",
    "tcf_ee_t2",
    "tcf_ee_t3",
    "tcf_eo_t1",
    "tcf_eo_t2",
    "tcf_eo_t3",
  ]),
};

function detectBarePromptStub(
  examKey: AdminExamKey | null,
  taskCode: string,
  content: Record<string, any>
): { isStub: boolean; targetField: "prompt_text" | "passage_text" | "audio_script"; currentText: string; wordCount: number } {
  if (!examKey || !PROMPT_STUB_TASKS_BY_EXAM[examKey]?.has(taskCode)) {
    return { isStub: false, targetField: "prompt_text", currentText: "", wordCount: 0 };
  }
  if (content.source_type === "official") {
    return { isStub: false, targetField: "prompt_text", currentText: "", wordCount: 0 };
  }

  if (examKey === "pte" && taskCode === "swt") {
    const txt = String(content.passage_text || content.prompt_text || "").trim();
    const wc = countWords(txt);
    return { isStub: wc > 0 && wc < 85, targetField: "passage_text", currentText: txt, wordCount: wc };
  }

  if (examKey === "pte" && taskCode === "sst") {
    const txt = String(content.audio_script || content.transcript || content.prompt_text || "").trim();
    const wc = countWords(txt);
    return { isStub: wc > 0 && wc < 70, targetField: "audio_script", currentText: txt, wordCount: wc };
  }

  if (examKey === "pte" && taskCode === "rts") {
    const txt = String(content.audio_script || content.transcript || content.prompt_text || "").trim();
    const wc = countWords(txt);
    const sentences = txt.split(/[.!?]+/).filter((s) => s.trim().length > 4).length;
    const isStub = wc > 0 && (wc < 35 || (wc < 45 && sentences <= 1));
    return { isStub, targetField: "audio_script", currentText: txt, wordCount: wc };
  }

  const txt = String(content.prompt_text || "").trim();
  const wc = countWords(txt);
  if (wc === 0) {
    return { isStub: true, targetField: "prompt_text", currentText: "", wordCount: 0 };
  }
  const sentences = txt.split(/[.!?؟]+/).filter((s) => s.trim().length > 6).length;
  const hasScenarioFraming =
    /\b(you|your|you're|you've|vous|votre|vos|tu|ton|ta|write an email|write a response|choose one|in your email)\b/i.test(
      txt
    );
  // Bare digest stubs are typically < 35 words, or < 46 words with <= 1 sentence / no sender-context framing
  const isStub = wc < 35 || (wc < 46 && (!hasScenarioFraming || sentences <= 1));
  return { isStub, targetField: "prompt_text", currentText: txt, wordCount: wc };
}

async function expandBarePromptStub(
  examKey: AdminExamKey,
  taskCode: string,
  title: string,
  content: Record<string, any>,
  stubInfo: { targetField: "prompt_text" | "passage_text" | "audio_script"; currentText: string; wordCount: number }
): Promise<{ expanded: boolean; fields: string[] }> {
  const fields: string[] = [];
  const rawContext = [
    title ? `TITLE: ${title}` : "",
    content.prompt_text ? `CURRENT PROMPT: ${content.prompt_text}` : "",
    content.passage_text ? `CURRENT PASSAGE: ${content.passage_text}` : "",
    content.audio_script || content.transcript
      ? `CURRENT SCRIPT: ${content.audio_script || content.transcript}`
      : "",
    Array.isArray(content.survey_options) && content.survey_options.length
      ? `CURRENT SURVEY OPTIONS: ${JSON.stringify(content.survey_options)}`
      : "",
    Array.isArray(content.email_bullets) && content.email_bullets.length
      ? `CURRENT EMAIL BULLETS: ${JSON.stringify(content.email_bullets)}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  let taskGuidance = "";
  let jsonSchema = "";

  if (examKey === "celpip" && taskCode === "celpip_w2") {
    taskGuidance = [
      `Expand this bare CELPIP Writing Task 2 (Survey Response) digest stub into a concise, realistic official CELPIP survey scenario (3–4 sentences, ~45–75 words).`,
      `Specify who is sending the survey and the concrete reason/context, then ask the candidate to choose Option A or Option B and explain their reasons in 150–200 words — strictly preserving the EXACT original topic and both options.`,
      `Also return "survey_options" with EXACTLY 2 concise 1-sentence option descriptions WITHOUT any leading "Option A:" or "Option B:" prefix.`,
    ].join("\n");
    jsonSchema = `{"prompt_text":"Concise 3-4 sentence (45-75w) official survey scenario...","survey_options":["Clean description of option A without prefix","Clean description of option B without prefix"]}`;
  } else if (examKey === "celpip" && taskCode === "celpip_w1") {
    taskGuidance = [
      `Expand this bare CELPIP Writing Task 1 (Writing an Email) digest stub into a concise, realistic official CELPIP email scenario (3–4 sentences, ~40–65 words).`,
      `State the situation, who you are writing to, and ask for 150–200 words, plus 3 concise action bullets — strictly preserving the original recall topic.`,
      `Also return "email_recipient", "email_tone" ("formal"|"semi-formal"|"informal"), and "email_bullets" (3 concise strings).`,
    ].join("\n");
    jsonSchema = `{"prompt_text":"Concise 3-4 sentence (40-65w) official email scenario","email_recipient":"e.g. Store Manager","email_tone":"formal","email_bullets":["Bullet 1","Bullet 2","Bullet 3"]}`;
  } else if (examKey === "celpip" && taskCode === "celpip_s1") {
    taskGuidance = [
      `Expand this bare CELPIP Speaking Task 1 (Giving Advice) digest stub into a concise 2–3 sentence (~25–40 words) official CELPIP prompt.`,
      `Strictly preserve the original recall topic. NEVER pre-list advice criteria, hints, or bullet points — the test-taker must invent their own advice.`,
    ].join("\n");
    jsonSchema = `{"prompt_text":"Concise 2-3 sentence (25-40w) official CELPIP S1 prompt..."}`;
  } else if (examKey === "celpip" && taskCode === "celpip_s2") {
    taskGuidance = [
      `Expand this bare CELPIP Speaking Task 2 (Personal Experience) digest stub into a concise 2–3 sentence (~20–35 words) official CELPIP prompt asking about a past personal experience.`,
      `Strictly preserve the original recall topic and keep it open-ended.`,
    ].join("\n");
    jsonSchema = `{"prompt_text":"Concise 2-3 sentence (20-35w) official CELPIP S2 prompt..."}`;
  } else if (examKey === "celpip" && taskCode === "celpip_s6") {
    taskGuidance = [
      `Expand this bare CELPIP Speaking Task 6 (Difficult Situation) digest stub into a concise 3–4 sentence (~35–55 words) official CELPIP dilemma ending strictly with:`,
      `Choose ONE:\nEITHER\n...\nOR\n...`,
      `Strictly preserve the original recall topic and choices. Do NOT bloat with extra backstory.`,
    ].join("\n");
    jsonSchema = `{"prompt_text":"Concise 3-4 sentence scenario...\\n\\nChoose ONE:\\nEITHER\\n...\\nOR\\n..."}`;
  } else if (examKey === "celpip" && taskCode === "celpip_s7") {
    taskGuidance = [
      `Expand this bare CELPIP Speaking Task 7 (Expressing Opinions) digest stub into a crisp 1–2 sentence (~15–30 words) debatable "Do you think...?" question ending with "Explain your reasons."`,
      `Strictly preserve the original recall topic.`,
    ].join("\n");
    jsonSchema = `{"prompt_text":"Do you think ...? Explain your reasons."}`;
  } else if (examKey === "celpip") {
    taskGuidance = [
      `Expand this bare CELPIP ${taskCode.toUpperCase()} speaking digest stub into a concise 2–4 sentence official CELPIP speaking prompt.`,
      `Match exact official CELPIP brevity — do NOT over-explain or pre-list hints the candidate should invent. Strictly preserve the original recall topic.`,
    ].join("\n");
    jsonSchema = `{"prompt_text":"Concise official CELPIP speaking prompt..."}`;
  } else if (examKey === "pte" && taskCode === "we") {
    taskGuidance = [
      `Expand this bare PTE Core Write Email (we) digest stub into a concise, realistic official Pearson PTE Core email prompt (45–85 words specifying sender/recipient context, reason for writing, and 3 clear bullet points to address in 80–120 words, 9 minutes).`,
      `Strictly preserve the original recall topic. Do NOT turn it into an academic essay.`,
      `Also return:`,
      `- "email_bullets": array of 3 concise bullet strings`,
      `- "prompt_fa": fluent Persian translation of the full prompt + all 3 bullets`,
      `- "explanation_fa": 1-2 concise Persian scoring tips for this email`,
      `- "sample_answer": realistic official-target PTE Core email response strictly 80–120 words with greeting, body covering all 3 bullets, and sign-off.`,
    ].join("\n");
    jsonSchema = `{"prompt_text":"Concise 45-85w official PTE Core Write Email prompt","email_bullets":["Point 1","Point 2","Point 3"],"prompt_fa":"ترجمه روان فارسی صورت سوال و هر ۳ مورد","explanation_fa":"نکته کوتاه فارسی","sample_answer":"Official 80-120 word sample email..."}`;
  } else if (examKey === "pte" && taskCode === "rts") {
    taskGuidance = [
      `Expand this bare PTE Core Respond to a Situation (rts) stub into a crisp 40–60 word (strictly <= 60 words) everyday/workplace situation (2–3 natural sentences) clearly stating the setting, who you are speaking to, and what you need to say.`,
      `Strictly preserve the original recall topic.`,
    ].join("\n");
    jsonSchema = `{"audio_script":"Crisp 2-3 sentence everyday/workplace situation (40-60 words)"}`;
  } else if (examKey === "pte" && taskCode === "swt") {
    taskGuidance = [
      `Expand this bare PTE Core Summarize Written Text (swt) stub into a coherent, realistic 130–195 word (strictly <= 200 words) informational passage (2–3 short paragraphs separated by \\n\\n) strictly on the exact same topic.`,
      `Also return concise "prompt_fa" (Persian summary/translation), "explanation_fa" (1-2 Persian tips), and "sample_answer" (25–50 words).`,
    ].join("\n");
    jsonSchema = `{"passage_text":"Full 130-195 word informational passage separated by \\n\\n","prompt_fa":"ترجمه کوتاه فارسی","explanation_fa":"نکته کوتاه فارسی","sample_answer":"Official 25-50 word summary..."}`;
  } else if (examKey === "pte" && taskCode === "sst") {
    taskGuidance = [
      `Expand this bare PTE Core Summarize Spoken Text (sst) stub into a natural 110–160 word spoken workplace/community briefing or talk strictly on the exact same topic.`,
    ].join("\n");
    jsonSchema = `{"audio_script":"Full 110-160 word natural spoken briefing"}`;
  } else {
    // TCF Canada writing & speaking tasks (French)
    const isT3 = taskCode === "tcf_ee_t3";
    taskGuidance = [
      `Expand this bare TCF Canada (${taskCode.toUpperCase()}) stub into a concise, realistic official FEI/TCF Canada prompt in authentic French matching the official brevity and structure below.`,
      `Strictly preserve the original recall topic.`,
      isT3
        ? `Also provide two short contrasting French opinion extracts ("doc1" and "doc2", ~65-85 words each) if missing or bare.`
        : "",
      `Also provide a concise Persian translation in "fa_translation" if not already present.`,
    ]
      .filter(Boolean)
      .join("\n");
    jsonSchema = isT3
      ? `{"prompt_text":"Consigne officielle concise en français...","doc1":"Document 1...","doc2":"Document 2...","fa_translation":"ترجمه روان فارسی"}`
      : `{"prompt_text":"Consigne officielle concise en français...","fa_translation":"ترجمه روان فارسی"}`;
  }

  const goldBlock = formatGoldCalibrationBlock(examKey, taskCode);
  const llmPrompt = [
    `You are an official exam item editor for ${examKey.toUpperCase()} (${taskCode}).`,
    taskGuidance,
    goldBlock,
    `\nRAW RECALL STUB (preserve topic & choices faithfully):\n${rawContext}`,
    `\nReturn ONLY valid JSON matching:\n${jsonSchema}`,
  ]
    .filter(Boolean)
    .join("\n");

  const res = await callRepairLLM(llmPrompt);
  if (!res) return { expanded: false, fields };

  if (stubInfo.targetField === "passage_text") {
    const next = String(res.passage_text || "").trim();
    if (countWords(next) >= Math.max(90, stubInfo.wordCount + 25)) {
      content.passage_text = next;
      fields.push(`passage_text (expanded stub -> ${countWords(next)}w)`);
    }
  } else if (stubInfo.targetField === "audio_script") {
    const next = String(res.audio_script || res.transcript || "").trim();
    const minNeeded = taskCode === "sst" ? 90 : 35;
    if (countWords(next) >= Math.max(minNeeded, stubInfo.wordCount + 10)) {
      content.audio_script = next;
      content.transcript = next;
      if (taskCode === "rts" && (!content.prompt_text || countWords(String(content.prompt_text)) < 35)) {
        content.prompt_text = next;
      }
      fields.push(`audio_script (expanded stub -> ${countWords(next)}w)`);
    }
  } else {
    const next = String(res.prompt_text || "").trim();
    const minPromptWords =
      taskCode === "celpip_s7" || taskCode === "tcf_eo_t1" || taskCode === "tcf_eo_t3"
        ? 15
        : taskCode === "celpip_s2" || taskCode === "celpip_s1"
        ? 20
        : 32;
    if (countWords(next) >= Math.max(minPromptWords, stubInfo.wordCount + 8)) {
      content.prompt_text = next;
      fields.push(`prompt_text (expanded stub -> ${countWords(next)}w)`);
    }
  }

  if (taskCode === "celpip_w2" && Array.isArray(res.survey_options) && res.survey_options.length === 2) {
    const cleaned = res.survey_options.map(stripDuplicateOptionPrefix).filter(Boolean);
    if (cleaned.length === 2) {
      content.survey_options = cleaned;
      fields.push("survey_options (cleaned)");
    }
  }
  if ((taskCode === "celpip_w1" || taskCode === "we") && Array.isArray(res.email_bullets) && res.email_bullets.length >= 3) {
    content.email_bullets = res.email_bullets.map((b: any) => String(b || "").trim()).filter(Boolean).slice(0, 4);
    fields.push("email_bullets");
  }
  if (examKey === "pte" && (taskCode === "we" || taskCode === "swt")) {
    const pFa = String(res.prompt_fa || res.fa_translation || "").trim();
    if (pFa && !content.fa_translation) {
      content.fa_translation = pFa;
      content.prompt_fa = pFa;
      fields.push("prompt_fa");
    }
    const expFa = String(res.explanation_fa || "").trim();
    if (expFa && !content.explanation_fa) {
      content.explanation_fa = expFa;
      fields.push("explanation_fa");
    }
    const sample = String(res.sample_answer || "").trim();
    if (sample && !content.sample_answer) {
      content.sample_answer = sample;
      fields.push("sample_answer");
    }
  }
  if (taskCode === "celpip_w1") {
    if (typeof res.email_recipient === "string" && res.email_recipient.trim()) {
      content.email_recipient = res.email_recipient.trim();
      fields.push("email_recipient");
    }
    const tone = String(res.email_tone || "").trim().toLowerCase();
    if (["formal", "semi-formal", "informal"].includes(tone)) {
      content.email_tone = tone;
      fields.push("email_tone");
    }
  }
  if (taskCode === "tcf_ee_t3") {
    if (typeof res.doc1 === "string" && res.doc1.trim().length >= 40 && !content.doc1) {
      content.doc1 = res.doc1.trim();
      fields.push("doc1");
    }
    if (typeof res.doc2 === "string" && res.doc2.trim().length >= 40 && !content.doc2) {
      content.doc2 = res.doc2.trim();
      fields.push("doc2");
    }
  }
  if (examKey === "tcf" && typeof res.fa_translation === "string" && res.fa_translation.trim() && !content.fa_translation) {
    content.fa_translation = res.fa_translation.trim();
    fields.push("fa_translation");
  }

  return { expanded: fields.length > 0, fields };
}

async function requireAdmin(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { ok: false as const, status: 500, error: "Supabase env missing" };
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return { ok: false as const, status: 401, error: "Unauthorized" };
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data?.user) return { ok: false as const, status: 401, error: "Invalid token" };
  if (data.user.app_metadata?.role !== "admin") return { ok: false as const, status: 403, error: "Forbidden" };
  return { ok: true as const, sb };
}

function normalizeClozeMarkers(text: string, minNum: number, maxNum: number): string {
  let s = stripLeadingClozeIntro(text)
    .replace(/(\d{1,2})\.\s*\[\[BLANK:\d{1,2}\]\]/g, "$1.")
    .replace(/(\d{1,2})\.\s*_{2,}/g, "$1.")
    .replace(/\[(\d{1,2})\]|\((\d{1,2})\)|__(\d{1,2})__/g, (full, a, b, c) => {
      const n = Number(a || b || c);
      return n >= minNum && n <= maxNum ? `${n}.` : full;
    });
  return s.replace(/(^|[\s(])(\d{1,2})\.(?!\s*\[\[BLANK:|\s*_)/g, (full, pre, nStr) => {
    const n = Number(nStr);
    if (n < minNum || n > maxNum) return full;
    return `${pre}${n}. [[BLANK:${n}]]`;
  });
}

function cleanS5CardDeterministic(card: any): any {
  if (!card || typeof card !== "object") return card;
  const next = { ...card };
  let nm = String(next.name || next.title || "").trim();
  nm = nm
    .replace(S5_LEAK_RE, "")
    .replace(/\$\d[\d,.\s/a-z]*/gi, "")
    .replace(/[•|]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (nm.length > 50) nm = nm.slice(0, 50).trim();
  if (nm) next.name = nm;

  const rawSpecs: string[] = Array.isArray(next.specs)
    ? next.specs
    : Array.isArray(next.bullets)
    ? next.bullets
    : [];
  const seen = new Set<string>();
  const deduped: string[] = [];
  for (const sp of rawSpecs) {
    const s = String(sp || "").trim();
    if (!s || s.length > 110 || S5_LEAK_RE.test(s)) continue;
    const k = normBullet(s);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    deduped.push(s);
    if (deduped.length >= 4) break;
  }
  next.specs = deduped;

  const pStr = String(next.price || "").trim();
  if (pStr) {
    const pDig = normDigits(pStr);
    const inSpecs = deduped.some((sp) =>
      pDig ? normDigits(sp).includes(pDig) : normBullet(sp).includes(normBullet(pStr))
    );
    if (inSpecs) next.price = "";
  }
  return next;
}

async function callRepairLLM(prompt: string): Promise<Record<string, any> | null> {
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    for (const model of GEMINI_MODELS) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(45000),
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: "application/json",
                temperature: 0.25,
                maxOutputTokens: 4096,
              },
            }),
          }
        );
        if (!res.ok) continue;
        const txt = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const cleaned = txt.replace(/^```json\s*/i, "").replace(/\s*```$/, "").trim();
        const parsed = JSON.parse(cleaned);
        if (parsed && typeof parsed === "object") return parsed;
      } catch {}
    }
  }

  const orKey = process.env.OPENROUTER_API_KEY;
  if (orKey) {
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${orKey}`,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(45000),
        body: JSON.stringify({
          model: "google/gemini-2.5-flash",
          response_format: { type: "json_object" },
          temperature: 0.25,
          messages: [
            { role: "system", content: "You are a strict CELPIP exam QA repair assistant. Return ONLY valid JSON." },
            { role: "user", content: prompt },
          ],
        }),
      });
      if (res.ok) {
        const txt = (await res.json())?.choices?.[0]?.message?.content || "";
        const cleaned = txt.replace(/^```json\s*/i, "").replace(/\s*```$/, "").trim();
        const parsed = JSON.parse(cleaned);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch {}
  }

  return null;
}

function normalizeDialogueNewlines(script: string): string {
  return String(script || "")
    .replace(/\r\n/g, "\n")
    .replace(/(?:^|\n|\s+)(Speaker\s+[A-C])\s*:\s*(?:[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\s*:\s*)?/g, "\n$1: ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

function extractL1ThreeSegmentScripts(content: Record<string, any>): [string, string, string] | null {
  const segs = content.audio_segments;
  if (Array.isArray(segs) && segs.length === 3) {
    const texts = segs.map((s: any) => String(s?.script || s?.transcript || "").trim());
    if (texts.every((t) => t.length >= 40)) {
      return [texts[0], texts[1], texts[2]];
    }
  }
  const full = String(content.transcript || content.audio_script || "").trim();
  const m = full.match(/\[Section\s*1\]([\s\S]*?)\[Section\s*2\]([\s\S]*?)\[Section\s*3\]([\s\S]*)/i);
  if (m) {
    const t1 = m[1].trim();
    const t2 = m[2].trim();
    const t3 = m[3].trim();
    if (t1.length >= 40 && t2.length >= 40 && t3.length >= 40) {
      return [t1, t2, t3];
    }
  }
  return null;
}

function countWords(text: string): number {
  return String(text || "")
    .replace(/\[Section\s+\d+\]/gi, " ")
    .replace(/\bSpeaker\s+[A-Z0-9]\s*:/gi, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

async function expandShortListeningOrReading(
  taskCode: string,
  taskSpec: ReturnType<typeof getCelpipTaskSpec>,
  title: string,
  content: Record<string, any>
): Promise<{ expanded: boolean; l1Segments?: [string, string, string]; note?: string }> {
  if (!taskSpec?.minWords || !taskSpec?.maxWords) return { expanded: false };
  const minW = taskSpec.minWords;
  const maxW = taskSpec.maxWords;
  const targetMid = Math.round((minW + maxW) / 2);

  const spkProfiles = Array.isArray(content.speaker_profiles) ? content.speaker_profiles : [];
  const spkBlock =
    spkProfiles.length > 0
      ? `\nPRESERVE THESE EXACT SPEAKER PROFILES:\n${JSON.stringify(spkProfiles)}`
      : "";

  if (taskCode === "celpip_l1") {
    const segMin = taskSpec.segmentMinWords ?? 100;
    const segMax = taskSpec.segmentMaxWords ?? 160;
    const existingSegs = extractL1ThreeSegmentScripts(content);
    const baseText = existingSegs
      ? existingSegs.map((s, i) => `[Section ${i + 1}]\n${s}`).join("\n\n")
      : String(content.transcript || content.audio_script || "").trim();
    if (baseText.length < 40) return { expanded: false };

    const prompt = [
      `Expand this CELPIP Listening Part 1 dialogue ("${title}") on the EXACT SAME topic and scenario so it meets official CELPIP length.`,
      `TARGET LENGTH: EACH of the 3 sections must be ${segMin}–${segMax} words (total ${minW}–${maxW} words, aim for ~${targetMid} total words).`,
      `RULES:`,
      `- Natural Canadian English (subtle realistic details, follow-up questions, practical options, natural back-and-forth).`,
      `- Use ONLY plain "Speaker A:" and "Speaker B:" labels, each turn on its own newline (\\n).`,
      `- Preserve existing character names, roles, and genders.`,
      spkBlock,
      `\nCURRENT SHORT TRANSCRIPT:\n${baseText.slice(0, 4500)}`,
      `\nReturn ONLY valid JSON: {"segments":["Speaker A: ...\\nSpeaker B: ...","Speaker A: ...\\nSpeaker B: ...","Speaker A: ...\\nSpeaker B: ..."]}`,
    ].join("\n");

    const res = await callRepairLLM(prompt);
    if (!res || !Array.isArray(res.segments) || res.segments.length !== 3) return { expanded: false };
    const cleaned = res.segments.map((s: any) => normalizeDialogueNewlines(String(s || "")));
    const totalW = cleaned.reduce((acc: number, s: string) => acc + countWords(s), 0);
    if (totalW < Math.round(minW * 0.75)) return { expanded: false };
    return {
      expanded: true,
      l1Segments: [cleaned[0], cleaned[1], cleaned[2]],
      note: `expanded L1 3-segment script to ${totalW} words`,
    };
  }

  if (taskCode.startsWith("celpip_l")) {
    const existing = String(content.transcript || content.audio_script || "").trim();
    if (existing.length < 40) return { expanded: false };
    const isMonologue = taskCode === "celpip_l4" || taskCode === "celpip_l6";
    const monoProfiles = isMonologue ? spkProfiles.slice(0, 1) : spkProfiles;
    const monoSpkBlock =
      monoProfiles.length > 0
        ? `\nPRESERVE THIS EXACT SPEAKER PROFILE:\n${JSON.stringify(monoProfiles)}`
        : "";
    const formatRule = isMonologue
      ? `- STRICT SINGLE-SPEAKER MONOLOGUE ONLY: Rewrite/expand as ONE narrator/radio journalist using ONLY plain "Speaker A:" (NO Speaker B, NO Speaker C, NO roundtable or back-and-forth dialogue). Report multiple viewpoints naturally in one continuous Canadian radio/news monologue with clear paragraphs.`
      : `- Keep it as a natural Canadian English conversation with each speaker turn on its own newline (\\n), preserving existing speaker names/roles/genders.`;

    const prompt = [
      `Expand this CELPIP ${taskCode.toUpperCase()} listening script ("${title}") on the EXACT SAME topic so it meets official CELPIP length.`,
      `TARGET LENGTH: Strictly ${minW}–${maxW} words (aim for ~${targetMid} words). Do NOT stop early.`,
      `RULES:`,
      formatRule,
      `- Add concrete Canadian details, supporting arguments, realistic examples, and nuanced viewpoints without changing the core topic.`,
      monoSpkBlock,
      `\nCURRENT SHORT SCRIPT (${countWords(existing)} words):\n${existing.slice(0, 4500)}`,
      `\nReturn ONLY valid JSON: {"transcript":"${isMonologue ? "Speaker A: ...expanded single-speaker monologue..." : "...expanded script..."}"${
        monoProfiles.length === 0
          ? `, "speaker_profiles":[{"label":"Speaker A","name":"...","role":"...","gender":"male"|"female"}]`
          : ""
      }}`,
    ].join("\n");

    const res = await callRepairLLM(prompt);
    const expandedText = String(res?.transcript || "").trim();
    const newWords = countWords(expandedText);
    if (newWords < Math.round(minW * 0.75)) return { expanded: false };

    let formatted = isMonologue ? expandedText : normalizeDialogueNewlines(expandedText);
    if (isMonologue) {
      // Deterministically enforce single-speaker Speaker A monologue (strip any stray Speaker B/C labels)
      const stripped = formatted
        .replace(/(?:^|\n)\s*Speaker\s+[A-C1-3]\s*(?:\([^)]*\))?\s*:\s*/gi, "\n")
        .trim();
      formatted = `Speaker A: ${stripped}`;
    }
    content.transcript = formatted;
    content.audio_script = formatted;
    content.audio_url = "";
    if (taskCode === "celpip_l5") {
      content.video_url = "";
    }
    if (isMonologue) {
      if (monoProfiles.length > 0) {
        content.speaker_profiles = [{ ...monoProfiles[0], label: "Speaker A" }];
      } else if (Array.isArray(res?.speaker_profiles) && res.speaker_profiles.length > 0) {
        content.speaker_profiles = [{ ...res.speaker_profiles[0], label: "Speaker A" }];
      }
    } else if (spkProfiles.length === 0 && Array.isArray(res?.speaker_profiles) && res.speaker_profiles.length > 0) {
      content.speaker_profiles = res.speaker_profiles;
    }
    return { expanded: true, note: `expanded ${taskCode} script to ${newWords} words (cleared stale audio_url)` };
  }

  if (taskCode.startsWith("celpip_r")) {
    const existing = String(content.passage_text || "").trim();
    if (existing.length < 40) return { expanded: false };
    const minFloor = Math.round(minW * 0.65);
    const rRule =
      taskCode === "celpip_r3"
        ? `- Preserve the 4 labelled content paragraphs (A., B., C., D.) with ~100–115 words per paragraph, NEVER write a 5th content paragraph E, and end with exact line "${R3_NOT_GIVEN_LINE}".`
        : taskCode === "celpip_r4"
        ? `- Write a full 4-paragraph Canadian editorial/viewpoints article (~85–95 words per paragraph, totaling ${minW}–${maxW} words): Paragraph 1 introduces the issue; Paragraph 2 presents Expert/Viewpoint 1 with concrete reasons; Paragraph 3 presents Expert/Viewpoint 2 with contrasting arguments; Paragraph 4 outlines broader community/policy implications.`
        : `- Preserve the original genre/format (email, diagram/info sheet, or article) and enrich with natural Canadian English details across 3–4 full paragraphs totaling ${minW}–${maxW} words.`;

    let currentDraft = existing;
    let bestText = "";
    let bestWords = countWords(existing);

    for (let attempt = 0; attempt < 2; attempt++) {
      const retryNote =
        attempt === 0
          ? ""
          : `\nPREVIOUS DRAFT WAS STILL TOO SHORT (${bestWords} words < ${minW} target). You MUST add at least ${Math.max(100, targetMid - bestWords)} more words of concrete Canadian examples, expert quotes, and supporting details so the total is ${minW}–${maxW} words.`;
      const prompt = [
        `Expand this CELPIP ${taskCode.toUpperCase()} reading passage ("${title}") on the EXACT SAME topic so it meets official CELPIP length.`,
        `TARGET LENGTH: Strictly ${minW}–${maxW} words (aim for ~${targetMid} words; MUST be at least ${minW} words). Do NOT summarize or stop early.`,
        `RULES:`,
        rRule,
        `- Natural Canadian English; keep all facts consistent with the original passage.`,
        retryNote,
        `\nCURRENT PASSAGE (${countWords(currentDraft)} words):\n${currentDraft.slice(0, 4500)}`,
        `\nReturn ONLY valid JSON: {"passage_text":"...full expanded passage..."}`,
      ].join("\n");

      const res = await callRepairLLM(prompt);
      const expandedText = String(res?.passage_text || "").trim();
      const newWords = countWords(expandedText);
      if (newWords > bestWords) {
        bestText = expandedText;
        bestWords = newWords;
        currentDraft = expandedText;
      }
      if (bestWords >= minW) break;
    }

    if (bestWords < minFloor || !bestText) return { expanded: false };
    content.passage_text =
      taskCode === "celpip_r3" ? ensureR3NotGivenLine(bestText) : bestText;
    return { expanded: true, note: `expanded ${taskCode} passage to ${bestWords} words` };
  }

  return { expanded: false };
}

async function splitLegacyL1IntoThreeSegments(
  title: string,
  flatTranscript: string
): Promise<[string, string, string] | null> {
  const prompt = [
    `Convert this CELPIP Listening Part 1 dialogue ("${title}") into EXACTLY 3 clean chronological sections (Section 1: introducing the problem, Section 2: exploring options/details, Section 3: reaching a resolution).`,
    `STRICT FORMATTING RULES:`,
    `- Use ONLY plain "Speaker A:" and "Speaker B:" labels (NO custom role names like "Homeowner:" or "Representative:").`,
    `- Put EVERY speaker turn on its own newline (\\n).`,
    `- Keep Speaker A and Speaker B consistent across all 3 sections and preserve the original scenario.`,
    `\nORIGINAL TRANSCRIPT:\n${flatTranscript.slice(0, 4500)}`,
    `\nReturn ONLY valid JSON: {"segments":["Speaker A: ...\\nSpeaker B: ...","Speaker A: ...\\nSpeaker B: ...","Speaker A: ...\\nSpeaker B: ..."]}`,
  ].join("\n");
  const res = await callRepairLLM(prompt);
  if (!res || !Array.isArray(res.segments) || res.segments.length !== 3) return null;
  const cleaned = res.segments.map((s: any) => normalizeDialogueNewlines(String(s || "")));
  if (cleaned.some((s: string) => s.length < 40)) return null;
  return [cleaned[0], cleaned[1], cleaned[2]];
}

async function generateL1SegmentMcqs(
  segIdx: number,
  segScript: string,
  qStart: number,
  qCount: number,
  speakerProfiles?: Array<{ label?: string; name?: string; role?: string; gender?: string }>
): Promise<any[] | null> {
  const spkContext =
    Array.isArray(speakerProfiles) && speakerProfiles.length > 0
      ? `\nSPEAKER IDENTITIES:\n${speakerProfiles
          .map((p) => `- ${p.label || "Speaker"}: ${p.name || ""} (${p.role || ""}, ${p.gender || ""})`)
          .join("\n")}`
      : "";
  const prompt = [
    `You are writing CELPIP Listening Part 1 Section ${segIdx + 1} questions.`,
    `Generate EXACTLY ${qCount} multiple-choice questions (Q${qStart}–Q${qStart + qCount - 1}) that are STRICTLY and EXCLUSIVELY answerable from the Section ${segIdx + 1} script below.`,
    `Do NOT reference anything outside this excerpt.`,
    `STRICT SPEAKER NAMING RULE: NEVER write "Speaker A", "Speaker B", or "Speaker C" in any question stem or option! Always refer to speakers naturally by gender, role, or name (e.g., "the man", "the woman", "Mark", "the clerk").`,
    spkContext,
    `\nSECTION ${segIdx + 1} SCRIPT ONLY:\n${segScript}`,
    `\nReturn ONLY valid JSON: {"mcq_items":[{"prompt":"Full question stem","options":["...","...","...","..."],"correct_answer":"1","explanation_fa":"توضیح کوتاه فارسی"}]}`,
    `Rules: EXACTLY ${qCount} items, 4 distinct realistic options each (no "Option N" or "1) " prefixes), correct_answer MUST be "1"|"2"|"3"|"4".`,
  ].join("\n");

  const res = await callRepairLLM(prompt);
  if (!res || !Array.isArray(res.mcq_items) || res.mcq_items.length !== qCount) return null;
  const letterMap: Record<string, string> = { A: "1", B: "2", C: "3", D: "4" };
  return res.mcq_items.map((it: any, i: number) => {
    const qNum = qStart + i;
    const opts = Array.isArray(it?.options) ? it.options.map((x: any) => String(x || "").trim()).filter(Boolean) : [];
    let ans = String(it?.correct_answer ?? "1").trim();
    if (letterMap[ans.toUpperCase()]) ans = letterMap[ans.toUpperCase()];
    return {
      id: `l1-q${qNum}`,
      prompt: String(it?.prompt || "").trim(),
      question_transcript: String(it?.prompt || "").trim(),
      options: opts,
      segment_index: segIdx,
      correct_answer: ans,
      explanation_fa: String(it?.explanation_fa || "").trim(),
    };
  });
}

async function generateMissingOrStubReadingPassage(
  taskCode: string,
  title: string,
  content: Record<string, any>
): Promise<{ generated: boolean; note?: string }> {
  const existing = String(content.passage_text || "").trim();
  const existingWords = countWords(existing);

  const isR3Missing =
    taskCode === "celpip_r3" &&
    (existingWords < 200 ||
      (["A", "B", "C", "D"] as const).some(
        (letter) => !new RegExp(`(?:^|\\n)\\s*${letter}\\.\\s+\\S`, "m").test(existing)
      ));
  const isR1Missing = taskCode === "celpip_r1" && existingWords < 120;
  const isR2Missing =
    taskCode === "celpip_r2" &&
    !content.image_url &&
    !(content.diagram_table && Array.isArray(content.diagram_table.rows) && content.diagram_table.rows.length > 0) &&
    existingWords < 80;
  const isR4Missing = taskCode === "celpip_r4" && existingWords < 200;

  if (!isR3Missing && !isR1Missing && !isR2Missing && !isR4Missing) {
    return { generated: false };
  }

  const mcqItems = Array.isArray(content.mcq_items) ? content.mcq_items : [];
  const letterByAns: Record<string, string> = { "1": "A", "2": "B", "3": "C", "4": "D", "5": "E (Not Given)" };
  const mcqSummary = mcqItems
    .map((it: any, idx: number) => {
      const ansRaw = String(it?.correct_answer ?? "").trim();
      const ansLabel =
        taskCode === "celpip_r3"
          ? letterByAns[ansRaw] || ansRaw
          : Array.isArray(it?.options) && /^[1-4]$/.test(ansRaw)
          ? `${ansRaw}: ${it.options[Number(ansRaw) - 1] || ""}`
          : ansRaw;
      return `Q${idx + 1}: ${String(it?.prompt || "").trim()} | Answer: ${ansLabel}${
        it?.explanation_fa ? ` | Hint: ${String(it.explanation_fa).trim()}` : ""
      }`;
    })
    .join("\n");

  const topicContext = [
    title ? `TITLE: ${title}` : "",
    content.prompt_text ? `STUB/TOPIC: ${content.prompt_text}` : "",
    existing ? `EXISTING SHORT PASSAGE: ${existing}` : "",
    content.inline_cloze_text ? `INLINE CLOZE:\n${content.inline_cloze_text}` : "",
    mcqSummary ? `EXISTING MCQ ITEMS (passage MUST match these exact answers):\n${mcqSummary}` : "",
  ]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 6000);

  let taskInstructions = "";
  if (taskCode === "celpip_r3") {
    taskInstructions = [
      `Write a cohesive, official-style CELPIP Reading Part 3 (Information) passage totaling 320–400 words with EXACTLY 4 labeled paragraphs: "A. ...", "B. ...", "C. ...", "D. ..." (~80–100 words each), separated by \\n\\n, and ending with the exact line:`,
      `${R3_NOT_GIVEN_LINE}`,
      `CRITICAL GROUNDING RULE: For every Q1–Q9 whose answer is A, B, C, or D, place the exact factual evidence clearly inside THAT specific paragraph letter (and NOT in the other paragraphs). For any question whose answer is E (Not Given), do NOT include that fact anywhere in paragraphs A–D.`,
      `NEVER write a 5th content paragraph E — E must ONLY be "${R3_NOT_GIVEN_LINE}".`,
    ].join("\n");
  } else if (taskCode === "celpip_r1") {
    taskInstructions = [
      `Write a realistic official-style CELPIP Reading Part 1 (Correspondence) letter/email totaling 240–340 words (greeting + 3–4 clear paragraphs + sign-off, separated by \\n\\n).`,
      `Ground every detail cleanly so ALL existing MCQ questions and answers are unambiguously supported by the letter.`,
    ].join("\n");
  } else if (taskCode === "celpip_r2") {
    taskInstructions = [
      `Write a structured, realistic official-style CELPIP Reading Part 2 brochure/schedule/guide totaling 130–200 words with 3–4 clear labeled sections (times, prices, options, rules).`,
      `Ensure ALL existing MCQ questions and answers match the brochure details verbatim.`,
    ].join("\n");
  } else {
    taskInstructions = [
      `Write a realistic official-style CELPIP Reading Part 4 (Viewpoints) website article totaling 300–370 words across 4 clear paragraphs (separated by \\n\\n) presenting TWO distinct competing viewpoints/experts.`,
      `Ensure ALL existing MCQ questions and answers are unambiguously supported by the article.`,
    ].join("\n");
  }

  const prompt = [
    `You are generating a missing official-exam CELPIP ${taskCode.toUpperCase()} reading passage.`,
    taskInstructions,
    `\nCONTEXT:\n${topicContext}`,
    `\nReturn ONLY valid JSON: {"passage_text":"...full passage..."}`,
  ].join("\n");

  const res = await callRepairLLM(prompt);
  const generatedText = String(res?.passage_text || "").trim();
  const newWords = countWords(generatedText);

  if (taskCode === "celpip_r3") {
    const hasAD = (["A", "B", "C", "D"] as const).every((letter) =>
      new RegExp(`(?:^|\\n)\\s*${letter}\\.\\s+\\S`, "m").test(generatedText)
    );
    if (newWords < 200 || !hasAD) return { generated: false };
    content.passage_text = ensureR3NotGivenLine(generatedText);
    return { generated: true, note: `generated R3 4-paragraph passage (${newWords}w) matching existing MCQs` };
  }

  const minWords = taskCode === "celpip_r2" ? 80 : taskCode === "celpip_r1" ? 120 : 200;
  if (newWords < minWords) return { generated: false };
  content.passage_text = generatedText;
  return { generated: true, note: `generated ${taskCode.toUpperCase()} passage (${newWords}w)` };
}

async function repairPteFibBlanks(
  taskCode: string,
  title: string,
  content: Record<string, any>
): Promise<{ repaired: boolean; notes: string[] }> {
  if (!["fib_rw", "fib_r", "fib_l"].includes(taskCode)) {
    return { repaired: false, notes: [] };
  }
  if (content.source_type === "official") {
    return { repaired: false, notes: [] };
  }
  const notes: string[] = [];

  // 1. Normalize passage_text markers ([[BLANK:N]] / [N] -> {{N}})
  let passage = String(content.passage_text || content.passage_with_blanks || "").trim();
  if (passage) {
    const normalized = passage
      .replace(/\[\[BLANK:(\d+)\]\]/gi, "{{$1}}")
      .replace(/\[(\d{1,2})\]/g, "{{$1}}");
    if (normalized !== content.passage_text) {
      content.passage_text = normalized;
      notes.push("passage_text (normalized {{N}} blanks)");
    }
    passage = normalized;
  }

  let blankNums = Array.from(passage.matchAll(/\{\{(\d+)\}\}/g)).map((m) => Number(m[1]));
  let expectedCount = blankNums.length;

  const resolveAns = (raw: unknown, opts: string[]): string => {
    const s = String(raw ?? "").trim();
    if (!s) return "";
    if (opts.length > 0) {
      const exact = opts.find((o) => o.toLowerCase() === s.toLowerCase());
      if (exact) return exact;
      if (/^[1-9]$/.test(s)) {
        const idx = Number(s) - 1;
        if (idx >= 0 && idx < opts.length) return opts[idx];
      }
      if (/^[A-E]$/i.test(s)) {
        const idx = s.toUpperCase().charCodeAt(0) - 65;
        if (idx >= 0 && idx < opts.length) return opts[idx];
      }
    }
    return s;
  };

  // 1b. Bare digest stub with ZERO {{N}} markers in passage_text -> generate full official-style passage + blanks
  if (expectedCount === 0) {
    const seedContext = [
      title ? `TOPIC / TITLE: ${title}` : "",
      passage ? `EXISTING STUB TEXT: ${passage.slice(0, 600)}` : "",
      content.prompt_text ? `PROMPT HINT: ${String(content.prompt_text).slice(0, 400)}` : "",
      content.audio_script ? `EXISTING AUDIO_SCRIPT: ${String(content.audio_script).slice(0, 800)}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const goldBlock = formatGoldCalibrationBlock("pte", taskCode);
    let stubPrompt = "";

    if (taskCode === "fib_rw") {
      stubPrompt = [
        `Create a complete, authentic PTE Core Reading & Writing: Fill in the Blanks (fib_rw) passage on the topic below.`,
        `Write a natural academic/workplace informational passage of 120–180 words containing EXACTLY 5 inline blanks marked {{1}}, {{2}}, {{3}}, {{4}}, {{5}}.`,
        `For each blank, provide EXACTLY 4 plausible options and set "answer" verbatim to one of those 4 options.`,
        goldBlock,
        `\nSOURCE STUB:\n${seedContext}`,
        `\nReturn ONLY valid JSON: {"passage_text":"... {{1}} ... {{2}} ... {{3}} ... {{4}} ... {{5}} ...","blanks":[{"index":1,"options":["opt1","opt2","opt3","opt4"],"answer":"opt2"}],"explanation_fa":"توضیح کوتاه فارسی"}`,
      ]
        .filter(Boolean)
        .join("\n");
    } else if (taskCode === "fib_r") {
      stubPrompt = [
        `Create a complete, authentic PTE Core Reading: Fill in the Blanks (fib_r) drag-and-drop passage on the topic below.`,
        `Write a natural practical/informational passage of 90–140 words containing EXACTLY 4 inline blanks marked {{1}}, {{2}}, {{3}}, {{4}}.`,
        `Each blank answer must be a single clear English word.`,
        `Provide "word_bank" containing ALL 4 exact blank answers PLUS 3–4 plausible single-word distractors (7–8 unique words total, shuffled).`,
        goldBlock,
        `\nSOURCE STUB:\n${seedContext}`,
        `\nReturn ONLY valid JSON: {"passage_text":"... {{1}} ... {{2}} ... {{3}} ... {{4}} ...","blanks":[{"index":1,"answer":"word1"}],"word_bank":["word1","distractor1","word2",...],"explanation_fa":"توضیح کوتاه فارسی"}`,
      ]
        .filter(Boolean)
        .join("\n");
    } else {
      // fib_l
      stubPrompt = [
        `Create a complete, authentic PTE Core Listening: Fill in the Blanks (fib_l) item on the topic below.`,
        `If EXISTING AUDIO_SCRIPT is already >= 60 words, preserve it verbatim and create "passage_text" by replacing 5 single content words with {{1}}..{{5}}. Otherwise write a natural 95–135 word spoken briefing as "audio_script" and the exact matching "passage_text" with {{1}}..{{5}}.`,
        goldBlock,
        `\nSOURCE STUB:\n${seedContext}`,
        `\nReturn ONLY valid JSON: {"audio_script":"Full spoken text...","passage_text":"Same text with {{1}} ... {{2}} ... {{3}} ... {{4}} ... {{5}}","blanks":[{"index":1,"answer":"word1"}],"explanation_fa":"توضیح کوتاه فارسی"}`,
      ]
        .filter(Boolean)
        .join("\n");
    }

    const gen = await callRepairLLM(stubPrompt);
    if (gen && typeof gen.passage_text === "string") {
      const genPassage = gen.passage_text
        .trim()
        .replace(/\[\[BLANK:(\d+)\]\]/gi, "{{$1}}");
      const genNums = Array.from(genPassage.matchAll(/\{\{(\d+)\}\}/g)).map((m) => Number(m[1]));
      const genBlanksRaw = Array.isArray(gen.blanks) ? gen.blanks : [];

      if (genNums.length >= 4 && genBlanksRaw.length === genNums.length) {
        const builtBlanks = genBlanksRaw.map((b: any, i: number) => {
          const opts = Array.isArray(b?.options)
            ? b.options.map((x: any) => String(x || "").trim()).filter(Boolean)
            : [];
          const ans = resolveAns(b?.answer ?? b?.correct_answer, opts);
          const finalOpts =
            taskCode === "fib_rw" && ans && opts.length > 0 && !opts.includes(ans)
              ? [ans, ...opts.slice(0, 3)]
              : opts;
          return {
            index: Number(b?.index || genNums[i] || i + 1),
            options: finalOpts,
            correct_answer: ans,
            answer: ans,
          };
        });

        const allValid = builtBlanks.every(
          (b: any) =>
            Boolean(b.correct_answer) &&
            (taskCode !== "fib_rw" || (b.options.length === 4 && b.options.includes(b.correct_answer)))
        );

        if (allValid) {
          content.passage_text = genPassage;
          content.blanks = builtBlanks;
          content.dropdown_gaps = builtBlanks.map((b: any) => ({
            index: b.index,
            options: b.options,
            answer: b.correct_answer,
          }));
          content.correct_answers = builtBlanks.map((b: any) => b.correct_answer);

          if (taskCode === "fib_r") {
            const rawBank = Array.isArray(gen.word_bank)
              ? gen.word_bank.map((x: any) => String(x || "").trim()).filter(Boolean)
              : [];
            const bankSet = new Set<string>(rawBank);
            for (const b of builtBlanks) {
              if (b.correct_answer) bankSet.add(b.correct_answer);
            }
            content.word_bank = Array.from(bankSet);
            content.options = content.word_bank;
          }

          if (taskCode === "fib_l") {
            const script = String(gen.audio_script || content.audio_script || "").trim();
            if (script) {
              content.audio_script = script;
              content.transcript = script;
            }
          }

          if (typeof gen.explanation_fa === "string" && gen.explanation_fa.trim() && !content.explanation_fa) {
            content.explanation_fa = gen.explanation_fa.trim();
          }

          notes.push(`generated ${taskCode} passage (${countWords(genPassage)}w) + ${builtBlanks.length} blanks`);
          return { repaired: true, notes };
        }
      }
    }
    return { repaired: notes.length > 0, notes };
  }

  // 2. Deterministic extraction from existing blanks / dropdown_gaps / mcq_items / choices / correct_answers
  const existingBlanks = Array.isArray(content.blanks) ? content.blanks : [];
  const hasValidWordBank =
    taskCode !== "fib_r" ||
    (Array.isArray(content.word_bank) && content.word_bank.length >= expectedCount);
  const hasValidExisting =
    hasValidWordBank &&
    existingBlanks.length === expectedCount &&
    existingBlanks.every((b: any) => {
      const ans = String(b?.correct_answer || b?.answer || "").trim();
      if (!ans) return false;
      if (taskCode === "fib_rw") {
        return Array.isArray(b?.options) && b.options.length >= 3 && b.options.includes(ans);
      }
      return true;
    });

  if (!hasValidExisting) {
    const sources: any[] =
      existingBlanks.length > 0
        ? existingBlanks
        : Array.isArray(content.dropdown_gaps) && content.dropdown_gaps.length > 0
        ? content.dropdown_gaps
        : Array.isArray(content.mcq_items) && content.mcq_items.length > 0
        ? content.mcq_items
        : Array.isArray(content.choices) && content.choices.length > 0
        ? content.choices
        : [];

    const byIndex = new Map<number, { index: number; options: string[]; correct_answer: string; answer: string }>();
    sources.forEach((it: any, i: number) => {
      const idxNum = Number(it?.index ?? it?.blankNumber ?? blankNums[i] ?? i + 1);
      const index = Number.isFinite(idxNum) && idxNum > 0 ? idxNum : i + 1;
      const opts = Array.isArray(it?.options)
        ? it.options.map((x: any) => String(x || "").trim()).filter(Boolean)
        : Array.isArray(it?.choices)
        ? it.choices.map((x: any) => String(x || "").trim()).filter(Boolean)
        : [];
      const ans = resolveAns(it?.correct_answer ?? it?.answer, opts);
      const prev = byIndex.get(index);
      const score = opts.length * 10 + (ans ? 20 : 0);
      const prevScore = prev ? prev.options.length * 10 + (prev.correct_answer ? 20 : 0) : -1;
      if (!prev || score > prevScore) {
        byIndex.set(index, { index, options: opts, correct_answer: ans, answer: ans });
      }
    });

    if (byIndex.size === 0 && Array.isArray(content.correct_answers) && content.correct_answers.length > 0) {
      content.correct_answers.forEach((a: any, i: number) => {
        const s = String(a || "").trim();
        if (s) byIndex.set(blankNums[i] ?? i + 1, { index: blankNums[i] ?? i + 1, options: [], correct_answer: s, answer: s });
      });
    }

    let built = Array.from(byIndex.values()).sort((a, b) => a.index - b.index);

    // 3. If deterministic extraction still incomplete (or fib_r word_bank missing), ask LLM to complete grounded in passage
    const deterministicOk =
      hasValidWordBank &&
      built.length === expectedCount &&
      built.every((b) => Boolean(b.correct_answer) && (taskCode !== "fib_rw" || (b.options.length >= 3 && b.options.includes(b.correct_answer))));

    if (!deterministicOk) {
      const llmPrompt = [
        `Repair PTE Core ${taskCode.toUpperCase()} blanks for "${title}".`,
        `PASSAGE (with ${expectedCount} blanks):\n${passage}`,
        content.audio_script ? `AUDIO_SCRIPT:\n${content.audio_script}` : "",
        Array.isArray(content.word_bank) ? `WORD_BANK: ${JSON.stringify(content.word_bank)}` : "",
        Array.isArray(content.options) ? `OPTIONS: ${JSON.stringify(content.options)}` : "",
        `Return ONLY valid JSON: {"blanks":[${
          taskCode === "fib_rw"
            ? '{"index":1,"options":["opt1","opt2","opt3","opt4"],"correct_answer":"opt2"}'
            : '{"index":1,"correct_answer":"word"}'
        }]${taskCode === "fib_r" ? ',"word_bank":["ans1","ans2","distractor1",...]' : ""}}`,
        `Rules: EXACTLY ${expectedCount} entries matching blank numbers ${blankNums.join(", ")}. Deduplicate any partial lines.${
          taskCode === "fib_r" ? ` word_bank MUST include all ${expectedCount} answers plus 3–4 plausible single-word distractors.` : ""
        }`,
      ]
        .filter(Boolean)
        .join("\n\n");

      const res = await callRepairLLM(llmPrompt);
      if (res && Array.isArray(res.blanks) && res.blanks.length === expectedCount) {
        built = res.blanks.map((b: any, i: number) => {
          const opts = Array.isArray(b?.options)
            ? b.options.map((x: any) => String(x || "").trim()).filter(Boolean)
            : [];
          const ans = resolveAns(b?.correct_answer ?? b?.answer, opts);
          const finalOpts =
            taskCode === "fib_rw" && ans && opts.length > 0 && !opts.includes(ans)
              ? [ans, ...opts.slice(0, 3)]
              : opts;
          return {
            index: Number(b?.index || blankNums[i] || i + 1),
            options: finalOpts,
            correct_answer: ans,
            answer: ans,
          };
        });
        if (taskCode === "fib_r") {
          const rawBank = Array.isArray(res.word_bank)
            ? res.word_bank.map((x: any) => String(x || "").trim()).filter(Boolean)
            : [];
          const bankSet = new Set<string>(rawBank);
          for (const b of built) {
            if (b.correct_answer) bankSet.add(b.correct_answer);
          }
          if (bankSet.size >= expectedCount) {
            content.word_bank = Array.from(bankSet);
            content.options = content.word_bank;
            notes.push(`word_bank (${content.word_bank.length})`);
          }
        }
      }
    }

    if (built.length > 0) {
      content.blanks = built;
      content.dropdown_gaps = built.map((b) => ({
        index: b.index,
        options: b.options,
        answer: b.correct_answer,
      }));
      content.correct_answers = built.map((b) => b.correct_answer);
      notes.push(`blanks (${built.length}) + dropdown_gaps synced`);
    }
  } else if (!Array.isArray(content.dropdown_gaps) || content.dropdown_gaps.length !== existingBlanks.length) {
    content.dropdown_gaps = existingBlanks.map((b: any, i: number) => ({
      index: Number(b?.index || blankNums[i] || i + 1),
      options: Array.isArray(b?.options) ? b.options : [],
      answer: String(b?.correct_answer || b?.answer || "").trim(),
    }));
    notes.push(`dropdown_gaps (${existingBlanks.length}) synced`);
  }

  return { repaired: notes.length > 0, notes };
}

const STATIC_RA_INSTRUCTION_RE =
  /^(?:look\s+at\s+the\s+(?:text|chart|diagram|image)\s+below|read\s+the\s+(?:text|passage|following)\s+aloud)/i;

async function repairPteReadAloud(
  title: string,
  content: Record<string, any>
): Promise<{ repaired: boolean; notes: string[] }> {
  if (String(content.source_type || "").toLowerCase() === "official") {
    return { repaired: false, notes: [] };
  }
  const existingPassage = String(content.passage_text || "").trim();
  const wc = countWords(existingPassage);
  const isInvalid =
    !existingPassage ||
    STATIC_RA_INSTRUCTION_RE.test(existingPassage) ||
    wc < 15 ||
    wc > 80;

  if (!isInvalid) {
    return { repaired: false, notes: [] };
  }

  const contextHints = [
    title ? `Title / Topic: ${title}` : "",
    content.prompt_text ? `Existing prompt_text: ${String(content.prompt_text).slice(0, 600)}` : "",
    existingPassage ? `Existing passage_text (${wc}w): ${existingPassage.slice(0, 800)}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const llmPrompt = [
    "You are an official Pearson PTE Core item writer for Read Aloud (ra).",
    "Write a natural, exam-authentic academic/workplace Read Aloud passage of STRICTLY 45 to 65 words (3–4 well-paced sentences with natural punctuation, suitable for reading aloud in 30–40 seconds).",
    "Ground the passage faithfully in the topic/notes below. Do NOT include any exam instructions like 'Look at the text below', headings, bullet points, or markdown.",
    "Also provide concise Persian study helpers if helpful: prompt_fa (1–2 sentence Persian translation/summary) and explanation_fa (1 short pronunciation/phrasing tip in Persian).",
    "Return ONLY valid JSON matching:",
    '{"passage_text":"45-65 word clean Read Aloud passage","prompt_fa":"ترجمه روان فارسی متن","explanation_fa":"نکته کوتاه تلفظ و مکث به فارسی"}',
    "",
    contextHints,
  ].join("\n");

  const res = await callRepairLLM(llmPrompt);
  const newPassage = String(res?.passage_text || "")
    .replace(/\s+/g, " ")
    .trim();
  const newWc = countWords(newPassage);
  if (!newPassage || STATIC_RA_INSTRUCTION_RE.test(newPassage) || newWc < 15 || newWc > 80) {
    return { repaired: false, notes: [] };
  }

  const notes: string[] = [];
  content.passage_text = newPassage;
  notes.push(`passage_text (RA ${newWc}w)`);

  if (!String(content.prompt_fa || "").trim() && typeof res?.prompt_fa === "string" && res.prompt_fa.trim()) {
    content.prompt_fa = res.prompt_fa.trim();
    notes.push("prompt_fa");
  }
  if (
    !String(content.explanation_fa || "").trim() &&
    typeof res?.explanation_fa === "string" &&
    res.explanation_fa.trim()
  ) {
    content.explanation_fa = res.explanation_fa.trim();
    notes.push("explanation_fa");
  }

  return { repaired: true, notes };
}

async function repairPteReorderParagraphs(
  title: string,
  content: Record<string, any>
): Promise<{ repaired: boolean; notes: string[] }> {
  if (String(content.source_type || "").toLowerCase() === "official") {
    return { repaired: false, notes: [] };
  }

  const existingReorder = Array.isArray(content.reorder_items)
    ? content.reorder_items.map((x: any) => String(x || "").trim()).filter(Boolean)
    : [];
  const rawParas = Array.isArray(content.paragraphs)
    ? content.paragraphs
    : Array.isArray(content.items)
    ? content.items
    : Array.isArray(content.sentences)
    ? content.sentences
    : [];
  const nonEmptyParas = rawParas
    .map((p: any) => (typeof p === "string" ? p.trim() : String(p?.text || p?.content || "").trim()))
    .filter(Boolean);
  const existingOrder = Array.isArray(content.correct_order)
    ? content.correct_order.map((x: any) => String(x || "").trim()).filter(Boolean)
    : Array.isArray(content.correct_answer)
    ? content.correct_answer.map((x: any) => String(x || "").trim()).filter(Boolean)
    : [];

  const alreadyValid =
    existingReorder.length >= 4 ||
    (new Set(nonEmptyParas).size >= 4 && existingOrder.length >= 4);

  if (alreadyValid) {
    return { repaired: false, notes: [] };
  }

  const contextHints = [
    title ? `Title / Topic: ${title}` : "",
    content.prompt_text ? `Existing prompt_text: ${String(content.prompt_text).slice(0, 600)}` : "",
    content.passage_text ? `Existing passage/snippet: ${String(content.passage_text).slice(0, 900)}` : "",
    nonEmptyParas.length > 0 ? `Existing partial paragraphs:\n- ${nonEmptyParas.join("\n- ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const llmPrompt = [
    "You are an official Pearson PTE Core item writer for Re-order Paragraphs (ro).",
    "Create 4 or 5 distinct, coherent paragraphs in their EXACT logical/chronological target order grounded in the topic/notes below.",
    "CRITICAL COHESION RULES:",
    "- Paragraph 1 MUST be a clear, self-contained topic introduction (no unresolved pronouns like 'This' or 'However' at the start).",
    "- Each subsequent paragraph (2..N) MUST have unmistakable discourse clues linking to the previous paragraph (pronoun reference, definite noun reference, chronological progression, cause-effect, or transition words like 'However', 'As a result', 'In addition', 'Finally').",
    "- Each paragraph should be 1–2 concise sentences (~18–38 words), authentic academic or workplace English, zero numbering/labels inside the paragraph text.",
    "- Also include concise Persian helpers: prompt_fa (short Persian topic overview) and explanation_fa (brief Persian explanation of the logical order clues).",
    "Return ONLY valid JSON matching:",
    '{"paragraphs_in_correct_order":["Paragraph 1 text...","Paragraph 2 text...","Paragraph 3 text...","Paragraph 4 text..."],"prompt_fa":"توضیح کوتاه فارسی موضوع","explanation_fa":"توضیح کوتاه فارسی منطق ترتیب پاراگراف‌ها"}',
    "",
    contextHints,
  ].join("\n");

  const res = await callRepairLLM(llmPrompt);
  const rawOrdered = Array.isArray(res?.paragraphs_in_correct_order)
    ? res.paragraphs_in_correct_order
    : Array.isArray(res?.reorder_items)
    ? res.reorder_items
    : [];
  const seen = new Set<string>();
  const cleanOrdered: string[] = [];
  for (const item of rawOrdered) {
    const cleaned = String(item || "")
      .replace(/^\s*(?:\d+[.)]\s*|[A-E][.)]\s*)/i, "")
      .replace(/\s+/g, " ")
      .trim();
    const key = cleaned.toLowerCase();
    if (cleaned.length >= 20 && !seen.has(key)) {
      seen.add(key);
      cleanOrdered.push(cleaned);
    }
  }

  if (cleanOrdered.length < 4) {
    return { repaired: false, notes: [] };
  }

  const finalOrdered = cleanOrdered.slice(0, 5);
  // Deterministic non-trivial permutation for displayed source labels ("1".."N")
  const n = finalOrdered.length;
  const perm =
    n === 4 ? [2, 0, 3, 1] : [2, 4, 0, 3, 1];
  const paragraphs = perm.map((origIdx, dispIdx) => ({
    label: String(dispIdx + 1),
    text: finalOrdered[origIdx],
  }));
  // Map each original correct position (0..n-1) to its assigned display label ("1".."N")
  const correctOrder = finalOrdered.map((_, origIdx) => {
    const dispIdx = perm.indexOf(origIdx);
    return String(dispIdx + 1);
  });

  const notes: string[] = [];
  content.reorder_items = finalOrdered;
  content.paragraphs = paragraphs;
  content.correct_order = correctOrder;
  notes.push(`RO paragraphs (${finalOrdered.length}) + correct_order + reorder_items`);

  if (!String(content.prompt_fa || "").trim() && typeof res?.prompt_fa === "string" && res.prompt_fa.trim()) {
    content.prompt_fa = res.prompt_fa.trim();
    notes.push("prompt_fa");
  }
  if (
    !String(content.explanation_fa || "").trim() &&
    typeof res?.explanation_fa === "string" &&
    res.explanation_fa.trim()
  ) {
    content.explanation_fa = res.explanation_fa.trim();
    notes.push("explanation_fa");
  }

  return { repaired: true, notes };
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });

  const body = await req.json();
  const id = String(body?.id || "").trim();
  const forceMcq = Boolean(body?.forceMcq);
  if (!id) return NextResponse.json({ success: false, error: "Missing id" }, { status: 400 });

  const { data: row, error: fetchErr } = await auth.sb
    .from("exam_questions")
    .select("*")
    .eq("id", id)
    .single();

  if (fetchErr || !row) {
    return NextResponse.json({ success: false, error: fetchErr?.message || "Row not found" }, { status: 404 });
  }

  const taskCode = String(row.task_code || "").toLowerCase().trim();
  const taskSpec = getCelpipTaskSpec(taskCode);
  const content: Record<string, any> = structuredClone(row.content || {});
  let title = String(row.title || "").trim();
  const repairedFields: string[] = [];

  // 1) Run initial QA gate
  const beforeQa = validateCelpipRowForPublish({
    exam_type: row.exam_type,
    task_code: taskCode,
    title,
    content,
  });

  // 2) Deterministic lossless fixes first
  const clozeRange = taskSpec?.clozeRange;
  if (clozeRange && typeof content.inline_cloze_text === "string" && content.inline_cloze_text.trim()) {
    const fixed = normalizeClozeMarkers(content.inline_cloze_text, clozeRange[0], clozeRange[1]);
    if (fixed !== content.inline_cloze_text) {
      content.inline_cloze_text = fixed;
      repairedFields.push("inline_cloze_text (normalized)");
    }
  }

  if (taskCode === "celpip_r3" && typeof content.passage_text === "string" && content.passage_text.trim()) {
    const fixedR3 = ensureR3NotGivenLine(content.passage_text);
    if (fixedR3 !== content.passage_text) {
      content.passage_text = fixedR3;
      repairedFields.push("passage_text (appended R3 line E)");
    }
  }

  if (taskCode === "celpip_s5") {
    if (Array.isArray(content.compare_options)) {
      content.compare_options = content.compare_options.map(cleanS5CardDeterministic);
    }
    if (content.compare_counter_option) {
      content.compare_counter_option = cleanS5CardDeterministic(content.compare_counter_option);
    }
  }

  // Deterministic option-prefix cleanup (fixes "Option A: Option A:" across all 3 exams)
  if (Array.isArray(content.survey_options) && content.survey_options.length > 0) {
    const cleanedSurveyOpts = content.survey_options.map(stripDuplicateOptionPrefix);
    if (cleanedSurveyOpts.some((v: string, idx: number) => v !== String(content.survey_options[idx] ?? "").trim())) {
      content.survey_options = cleanedSurveyOpts;
      repairedFields.push("survey_options (stripped duplicate Option A/B prefix)");
    }
  }
  if (Array.isArray(content.options) && content.options.length > 0) {
    const hasPrefixedOpt = content.options.some((o: any) => typeof o === "string" && OPTION_PREFIX_RE.test(o.trim()));
    if (hasPrefixedOpt) {
      const cleanedOpts = content.options.map((o: any) =>
        typeof o === "string" ? stripDuplicateOptionPrefix(o) : o
      );
      content.options = cleanedOpts;
      if (typeof content.correct_answer === "string" && OPTION_PREFIX_RE.test(content.correct_answer.trim())) {
        content.correct_answer = stripDuplicateOptionPrefix(content.correct_answer);
      }
      if (Array.isArray(content.correct_answers)) {
        content.correct_answers = content.correct_answers.map((a: any) =>
          typeof a === "string" ? stripDuplicateOptionPrefix(a) : a
        );
      }
      repairedFields.push("options (stripped duplicate Option prefix)");
    }
  }

  // 2.5) Bare digest stub detection & expansion across ALL 3 exams (CELPIP, PTE Core, TCF Canada)
  const examKey = normalizeAdminExamKey(row.exam_type);
  if (examKey === "pte" && ["fib_rw", "fib_r", "fib_l"].includes(taskCode)) {
    const fibRes = await repairPteFibBlanks(taskCode, title, content);
    if (fibRes.repaired) {
      repairedFields.push(...fibRes.notes);
    }
  }
  if (examKey === "pte" && taskCode === "ra") {
    const raRes = await repairPteReadAloud(title, content);
    if (raRes.repaired) {
      repairedFields.push(...raRes.notes);
    }
  }
  if (examKey === "pte" && taskCode === "ro") {
    const roRes = await repairPteReorderParagraphs(title, content);
    if (roRes.repaired) {
      repairedFields.push(...roRes.notes);
    }
  }
  // Verbatim passage_text -> audio_script copy for PTE Core listening tasks (sst, mcm_l, mcs_l, smw)
  // so real recalled scripts are NEVER rewritten by an LLM into a fabricated "Welcome everyone..." talk
  if (examKey === "pte" && ["sst", "mcm_l", "mcs_l", "smw"].includes(taskCode)) {
    const existingScript = String(content.audio_script || content.transcript || "").trim();
    const existingPassage = String(content.passage_text || "").trim();
    if (countWords(existingScript) < 50 && countWords(existingPassage) >= 50) {
      content.audio_script = existingPassage;
      content.transcript = existingPassage;
      content.passage_text = "";
      repairedFields.push("audio_script (copied verbatim from passage_text)");
    }
    if (
      taskCode === "sst" &&
      typeof content.prompt_text === "string" &&
      /\b(?:50\s*[-–—to]+\s*70|10\s+minutes?)\b/i.test(content.prompt_text)
    ) {
      content.prompt_text =
        "You will hear a short report. Write a summary for a fellow student who was not present. You should write 20-30 words. You have 8 minutes to finish this task.";
      repairedFields.push("prompt_text (normalized to PTE Core SST 20-30w / 8m)");
    }
  }
  const stubInfo = detectBarePromptStub(examKey, taskCode, content);
  if (stubInfo.isStub && examKey) {
    const stubRes = await expandBarePromptStub(examKey, taskCode, title, content, stubInfo);
    if (stubRes.expanded) {
      repairedFields.push(...stubRes.fields);
    }
  }

  // Re-evaluate after deterministic pass
  const midQa = validateCelpipRowForPublish({
    exam_type: row.exam_type,
    task_code: taskCode,
    title,
    content,
  });

  // Determine which text/structured fields still need LLM repair (ignore pure missing-media errors)
  const needsTitle =
    !title ||
    title.length < 6 ||
    BROKEN_TITLE_RE.test(title) ||
    Boolean(isGenericOrInvalidTitle(title));
  const nonMediaErrors = midQa.errors.filter(
    (e) =>
      !/requires (?:a diagram )?image_url|requires audio_url|requires video_url|missing image_url|3 distinct image_urls/i.test(e)
  );

  // Generate missing/stub reading passage (R1, R2, R3, R4) grounded in existing MCQs BEFORE MCQ repair
  if (taskCode.startsWith("celpip_r") && content.source_type !== "official") {
    const genReading = await generateMissingOrStubReadingPassage(taskCode, title, content);
    if (genReading.generated) {
      repairedFields.push(genReading.note || `generated ${taskCode} passage_text`);
    }
  }

  const expectedMcq = taskSpec?.questionCount ?? 0;
  const existingL1SegScripts = taskCode === "celpip_l1" ? extractL1ThreeSegmentScripts(content) : null;
  const needsL1SegSplit =
    taskCode === "celpip_l1" &&
    !existingL1SegScripts &&
    String(content.transcript || content.audio_script || content.prompt_text || "").trim().length >= 80;
  const isOfficialRow = content.source_type === "official";
  const needsWordExpansion =
    !isOfficialRow &&
    (taskCode.startsWith("celpip_l") || taskCode.startsWith("celpip_r")) &&
    nonMediaErrors.some((e) => /too short/i.test(e));

  if (needsTitle || nonMediaErrors.length > 0 || (forceMcq && expectedMcq > 0) || needsL1SegSplit || needsWordExpansion) {
    const instructions: string[] = [];
    const schemaHints: string[] = [];

    if (needsTitle) {
      instructions.push("Generate a clean, concise 3-6 word CELPIP title grounded in the source text (no '(Section)' or placeholders).");
      schemaHints.push(`"title": "Clean concise title"`);
    }

    let l1SegScripts = existingL1SegScripts;
    let segmentsRebuilt = false;
    let textExpanded = false;

    if (needsWordExpansion) {
      const exp = await expandShortListeningOrReading(taskCode, taskSpec, title, content);
      if (exp.expanded) {
        textExpanded = true;
        if (exp.l1Segments) {
          l1SegScripts = exp.l1Segments;
          segmentsRebuilt = true;
          content.audio_segments = exp.l1Segments.map((sc, idx) => ({
            index: idx,
            label: `Conversation Section ${idx + 1}`,
            audio_url: "",
            script: sc,
            transcript: sc,
          }));
          content.transcript = exp.l1Segments.map((sc, idx) => `[Section ${idx + 1}]\n${sc}`).join("\n\n");
          content.audio_script = content.transcript;
          content.audio_url = "";
          content.audio_only_questions = true;
        }
        repairedFields.push(exp.note || "expanded short text");
      }
    }

    if (needsL1SegSplit && !segmentsRebuilt) {
      const flatSrc = String(content.transcript || content.audio_script || content.prompt_text || "").trim();
      const splitSegs = await splitLegacyL1IntoThreeSegments(title, flatSrc);
      if (splitSegs) {
        l1SegScripts = splitSegs;
        segmentsRebuilt = true;
        content.audio_segments = splitSegs.map((sc, idx) => ({
          index: idx,
          label: `Conversation Section ${idx + 1}`,
          audio_url: "",
          script: sc,
          transcript: sc,
        }));
        content.transcript = splitSegs.map((sc, idx) => `[Section ${idx + 1}]\n${sc}`).join("\n\n");
        content.audio_script = content.transcript;
        content.audio_url = "";
        content.audio_only_questions = true;
        repairedFields.push("audio_segments (split legacy flat transcript into 3 sections)");
      }
    }

    const sourceText = [
      content.prompt_text ? `PROMPT:\n${content.prompt_text}` : "",
      content.passage_text ? `PASSAGE:\n${content.passage_text}` : "",
      content.inline_cloze_text ? `INLINE_CLOZE:\n${content.inline_cloze_text}` : "",
      content.audio_script || content.transcript ? `TRANSCRIPT:\n${content.audio_script || content.transcript}` : "",
    ]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 8000);

    const hasMcqErr =
      textExpanded ||
      segmentsRebuilt ||
      (forceMcq && expectedMcq > 0) ||
      nonMediaErrors.some((e) => /mcq_items|Q\d+|options|correct_answer|placeholder prompt|semantic mismatch|cross-segment|audio_segments|Speaker A/i.test(e));

    // Segment-isolated L1 repair: Q1-Q2 from seg 0 ONLY, Q3-Q5 from seg 1 ONLY, Q6-Q8 from seg 2 ONLY
    let handledL1SegmentedMcqs = false;
    if (taskCode === "celpip_l1" && hasMcqErr && l1SegScripts) {
      const [g0, g1, g2] = await Promise.all([
        generateL1SegmentMcqs(0, l1SegScripts[0], 1, 2, content.speaker_profiles),
        generateL1SegmentMcqs(1, l1SegScripts[1], 3, 3, content.speaker_profiles),
        generateL1SegmentMcqs(2, l1SegScripts[2], 6, 3, content.speaker_profiles),
      ]);
      if (g0 && g1 && g2) {
        const oldItems = Array.isArray(content.mcq_items) ? content.mcq_items : [];
        const combined = [...g0, ...g1, ...g2];
        content.mcq_items = combined.map((it, idx) => {
          const prev = oldItems[idx] || {};
          const promptChanged =
            segmentsRebuilt ||
            forceMcq ||
            String(prev.prompt || prev.question_transcript || "").trim() !== String(it.prompt || "").trim();
          return {
            ...prev,
            ...it,
            question_audio_url: promptChanged ? undefined : (prev.question_audio_url || undefined),
            option_images: prev.option_images || undefined,
          };
        });
        repairedFields.push(
          segmentsRebuilt
            ? "mcq_items (8, rebuilt segment-isolated 2+3+3)"
            : forceMcq
            ? "mcq_items (8, forced segment-isolated 2+3+3)"
            : "mcq_items (8, segment-isolated 2+3+3)"
        );
        handledL1SegmentedMcqs = true;
      }
    }

    if (expectedMcq && hasMcqErr && !handledL1SegmentedMcqs) {
      const optSpec =
        taskCode === "celpip_r3"
          ? `options MUST be ["A","B","C","D","E"] and correct_answer MUST be "1".."5"`
          : `options MUST be 4 distinct realistic strings (no "Option N" or "1) " prefixes) and correct_answer MUST be "1"|"2"|"3"|"4"`;
      const clozeHint = clozeRange
        ? `For cloze questions ${clozeRange[0]}..${clozeRange[1]}, set prompt to "Blank N" and ground options in the inline_cloze_text blanks.`
        : "";
      const listeningSpeakerRule = taskCode.startsWith("celpip_l")
        ? ` NEVER write literal "Speaker A", "Speaker B", or "Speaker C" in any stem or option — refer to speakers naturally by gender, role, or name (e.g., "the man", "the woman", "Mark", "the clerk").`
        : "";
      instructions.push(
        `Generate EXACTLY ${expectedMcq} mcq_items strictly grounded in the provided transcript/passage. ${optSpec}. Include concise Persian explanation_fa for each item. ${clozeHint}${listeningSpeakerRule}`
      );
      schemaHints.push(
        `"mcq_items": [{"id":"${taskCode.replace("celpip_", "")}-q1","prompt":"...","options":["...","...","...","..."],"correct_answer":"1","explanation_fa":"توضیح کوتاه فارسی"}]`
      );
      if (taskCode.startsWith("celpip_l") && (!Array.isArray(content.speaker_profiles) || content.speaker_profiles.length === 0)) {
        instructions.push(
          `Also extract content.speaker_profiles from the transcript as [{"label":"Speaker A","name":"...","role":"...","gender":"male"|"female"}, ...].`
        );
        schemaHints.push(
          `"speaker_profiles": [{"label":"Speaker A","name":"...","role":"...","gender":"male"},{"label":"Speaker B","name":"...","role":"...","gender":"female"}]`
        );
      }
    }

    const hasClozeErr = clozeRange && nonMediaErrors.some((e) => /inline_cloze_text|\[\[BLANK:/i.test(e));
    if (clozeRange && hasClozeErr) {
      const tokens = Array.from({ length: clozeRange[1] - clozeRange[0] + 1 }, (_, k) => `[[BLANK:${clozeRange[0] + k}]]`).join(", ");
      instructions.push(
        `Repair inline_cloze_text so it is a grounded reply/comment (~120-160 words) containing ALL 5 exact tokens ${tokens} with ZERO leading instruction sentences like "Here is a response...".`
      );
      schemaHints.push(`"inline_cloze_text": "... ${tokens} ..."`);
    }

    if (taskCode === "celpip_w1" && nonMediaErrors.length > 0) {
      instructions.push(
        `Extract/repair strictly from the W1 prompt: email_recipient (short role/name), email_tone ("formal"|"semi-formal"|"informal"), and 3-4 concise email_bullets.`
      );
      schemaHints.push(
        `"email_recipient": "...", "email_tone": "formal", "email_bullets": ["...", "...", "..."]`
      );
    }

    if (taskCode === "celpip_w2" && nonMediaErrors.length > 0) {
      instructions.push(
        `Extract/repair strictly from the W2 prompt: survey_options as an array of EXACTLY 2 distinct option descriptions (each >= 8 chars) WITHOUT leading "Option A:" or "Option B:" prefixes.`
      );
      schemaHints.push(`"survey_options": ["Clean description for first choice", "Clean description for second choice"]`);
    }

    if (taskCode === "celpip_s6" && nonMediaErrors.some((e) => /Choose ONE/i.test(e))) {
      instructions.push(
        `Reformat prompt_text cleanly into official CELPIP S6 structure keeping the exact same scenario and ending with:\nChoose ONE:\nEITHER\n...\nOR\n...`
      );
      schemaHints.push(`"prompt_text": "...\\n\\nChoose ONE:\\nEITHER\\n...\\nOR\\n..."`);
    }

    if (taskCode === "celpip_s5" && nonMediaErrors.length > 0) {
      instructions.push(
        `Repair compare_options (2 items) and compare_counter_option (1 item) so every card has a clean short name (<=50 chars, no price/bullets/leaks) and 3 distinct concise parallel specs (<=100 chars each, price="" so price is only inside specs if applicable). Preserve existing card concepts: ${JSON.stringify({
          compare_options: (content.compare_options || []).map((o: any) => ({ name: o?.name || o?.title, specs: o?.specs || o?.bullets })),
          compare_counter_option: content.compare_counter_option
            ? { name: content.compare_counter_option.name || content.compare_counter_option.title, specs: content.compare_counter_option.specs || content.compare_counter_option.bullets }
            : null,
        })}`
      );
      schemaHints.push(
        `"compare_options": [{"name":"...","price":"","specs":["...","...","..."]},{"name":"...","price":"","specs":["...","...","..."]}], "compare_counter_option": {"name":"...","price":"","specs":["...","...","..."]}`
      );
    }

    if (instructions.length > 0) {
      const llmPrompt = [
        `You are repairing a quarantined CELPIP ${taskCode.toUpperCase()} exam item.`,
        `Current title: ${JSON.stringify(title)}`,
        `Detected QA defects:\n- ${nonMediaErrors.join("\n- ")}`,
        `\nSOURCE CONTENT (stay strictly grounded in this; never invent unrelated topics):\n${sourceText || "(minimal prompt — repair based on title & task format)"}`,
        `\nREQUIRED REPAIRS:\n${instructions.map((x, i) => `${i + 1}. ${x}`).join("\n")}`,
        `\nReturn ONLY a valid JSON object containing ONLY the repaired fields:\n{ ${schemaHints.join(", ")} }`,
      ].join("\n");

      const repaired = await callRepairLLM(llmPrompt);
      if (repaired) {
        if (needsTitle && typeof repaired.title === "string" && repaired.title.trim().length >= 4) {
          title = repaired.title.trim().slice(0, 120);
          repairedFields.push("title");
        }

        if (expectedMcq && Array.isArray(repaired.mcq_items) && repaired.mcq_items.length === expectedMcq) {
          const oldItems = Array.isArray(content.mcq_items) ? content.mcq_items : [];
          content.mcq_items = repaired.mcq_items.map((it: any, idx: number) => {
            const prev = oldItems[idx] || {};
            const qNum = idx + 1;
            const opts =
              taskCode === "celpip_r3"
                ? ["A", "B", "C", "D", "E"]
                : (Array.isArray(it.options) ? it.options.map((x: any) => String(x || "").trim()).filter(Boolean) : []);
            const letterMap: Record<string, string> = { A: "1", B: "2", C: "3", D: "4", E: "5" };
            let ans = String(it.correct_answer ?? "1").trim();
            if (letterMap[ans.toUpperCase()]) ans = letterMap[ans.toUpperCase()];
            const nextPrompt = String(it.prompt || prev.prompt || "").trim();
            const promptChanged =
              textExpanded ||
              forceMcq ||
              String(prev.prompt || prev.question_transcript || "").trim() !== nextPrompt;
            return {
              ...prev,
              id: `${taskCode.replace("celpip_", "")}-q${qNum}`,
              prompt: nextPrompt,
              question_transcript: taskCode.startsWith("celpip_l") ? nextPrompt : prev.question_transcript,
              question_audio_url: promptChanged ? undefined : (prev.question_audio_url || undefined),
              options: opts,
              correct_answer: ans,
              explanation_fa: String(it.explanation_fa || prev.explanation_fa || "").trim(),
            };
          });
          repairedFields.push(`mcq_items (${expectedMcq})`);
        }

        if (Array.isArray(repaired.speaker_profiles) && repaired.speaker_profiles.length > 0) {
          content.speaker_profiles = repaired.speaker_profiles;
          repairedFields.push("speaker_profiles");
        }

        if (clozeRange && typeof repaired.inline_cloze_text === "string" && repaired.inline_cloze_text.trim()) {
          content.inline_cloze_text = normalizeClozeMarkers(repaired.inline_cloze_text, clozeRange[0], clozeRange[1]);
          repairedFields.push("inline_cloze_text");
        }

        if (taskCode === "celpip_w1") {
          if (typeof repaired.email_recipient === "string" && repaired.email_recipient.trim()) {
            content.email_recipient = repaired.email_recipient.trim();
            repairedFields.push("email_recipient");
          }
          const tone = String(repaired.email_tone || "").trim().toLowerCase();
          if (["formal", "semi-formal", "informal"].includes(tone)) {
            content.email_tone = tone;
            repairedFields.push("email_tone");
          }
          if (Array.isArray(repaired.email_bullets) && repaired.email_bullets.length >= 3 && repaired.email_bullets.length <= 4) {
            content.email_bullets = repaired.email_bullets.map((b: any) => String(b || "").trim()).filter(Boolean);
            repairedFields.push("email_bullets");
          }
        }

        if (taskCode === "celpip_w2" && Array.isArray(repaired.survey_options) && repaired.survey_options.length === 2) {
          content.survey_options = repaired.survey_options.map(stripDuplicateOptionPrefix);
          repairedFields.push("survey_options");
        }

        if (taskCode === "celpip_s6" && typeof repaired.prompt_text === "string" && repaired.prompt_text.trim().length >= 45) {
          content.prompt_text = repaired.prompt_text.trim();
          repairedFields.push("prompt_text (S6 format)");
        }

        if (taskCode === "celpip_r3" && typeof content.passage_text === "string" && content.passage_text.trim()) {
    const fixedR3 = ensureR3NotGivenLine(content.passage_text);
    if (fixedR3 !== content.passage_text) {
      content.passage_text = fixedR3;
      repairedFields.push("passage_text (appended R3 line E)");
    }
  }

  if (taskCode === "celpip_s5") {
          if (Array.isArray(repaired.compare_options) && repaired.compare_options.length === 2) {
            const oldOpts = Array.isArray(content.compare_options) ? content.compare_options : [];
            content.compare_options = repaired.compare_options.map((o: any, i: number) =>
              cleanS5CardDeterministic({
                ...(oldOpts[i] || {}),
                name: o.name || oldOpts[i]?.name,
                price: "",
                specs: Array.isArray(o.specs) ? o.specs : oldOpts[i]?.specs || [],
                image_url: oldOpts[i]?.image_url || o.image_url || "",
              })
            );
            repairedFields.push("compare_options");
          }
          if (repaired.compare_counter_option && typeof repaired.compare_counter_option === "object") {
            const oldCnt = content.compare_counter_option || {};
            content.compare_counter_option = cleanS5CardDeterministic({
              ...oldCnt,
              name: repaired.compare_counter_option.name || oldCnt.name,
              price: "",
              specs: Array.isArray(repaired.compare_counter_option.specs)
                ? repaired.compare_counter_option.specs
                : oldCnt.specs || [],
              image_url: oldCnt.image_url || repaired.compare_counter_option.image_url || "",
            });
            repairedFields.push("compare_counter_option");
          }
        }
      }
    }
  }

  // Re-run publish gate after repairs (NEVER auto-publish — always keep quarantined)
  const afterQa = validateCelpipRowForPublish({
    exam_type: row.exam_type,
    task_code: taskCode,
    title,
    content,
  });

  const nextAuditNotes = afterQa.ok
    ? ""
    : `Auto-repaired (${repairedFields.join(", ") || "checked"}); remaining QA: ${afterQa.errors.slice(0, 3).join(" | ")}`;

  const { data: updatedRow, error: updErr } = await auth.sb
    .from("exam_questions")
    .update({
      title,
      content,
      audit_notes: nextAuditNotes,
      status: "quarantined",
    })
    .eq("id", id)
    .select("*")
    .single();

  if (updErr) {
    return NextResponse.json({ success: false, error: updErr.message }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    row: updatedRow,
    repairedFields,
    beforeErrors: beforeQa.errors,
    qa: afterQa,
  });
}
