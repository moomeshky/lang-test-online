import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  ensureR3NotGivenLine,
  R3_NOT_GIVEN_LINE,
  stripLeadingClozeIntro,
  validateCelpipRowForPublish,
} from "@/lib/celpipPublishGate";
import { getCelpipTaskSpec } from "@/lib/celpipCanonicalSpec";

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

  // Re-evaluate after deterministic pass
  const midQa = validateCelpipRowForPublish({
    exam_type: row.exam_type,
    task_code: taskCode,
    title,
    content,
  });

  // Determine which text/structured fields still need LLM repair (ignore pure missing-media errors)
  const needsTitle = !title || title.length < 6 || BROKEN_TITLE_RE.test(title);
  const nonMediaErrors = midQa.errors.filter(
    (e) =>
      !/requires (?:a diagram )?image_url|requires audio_url|requires video_url|missing image_url|3 distinct image_urls/i.test(e)
  );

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
        `Extract/repair strictly from the W2 prompt: survey_options as an array of EXACTLY 2 distinct option strings (each >= 8 chars).`
      );
      schemaHints.push(`"survey_options": ["Option A: ...", "Option B: ..."]`);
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
          content.survey_options = repaired.survey_options.map((o: any) => String(o || "").trim());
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
