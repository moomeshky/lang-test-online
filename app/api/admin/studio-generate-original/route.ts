import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { composeHybridR2BrochureSvg } from "@/lib/r2BrochureComposer";
import {
  checkDuplicateContent,
  ensureR3NotGivenLine,
  R3_NOT_GIVEN_LINE,
  stripLeadingClozeIntro,
  validateCelpipRowForPublish,
} from "@/lib/celpipPublishGate";
import {
  CELPIP_SUPPORTED_TASK_CODES,
  getCelpipTaskSpec,
} from "@/lib/celpipCanonicalSpec";

const MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
];

const SUPPORTED_TASKS = CELPIP_SUPPORTED_TASK_CODES;

type DifficultyTier = "easy" | "medium" | "hard";

const DIFFICULTY_TIERS: Record<
  DifficultyTier,
  { label: string; clb: string; guidance: string }
> = {
  easy: {
    label: "Easy",
    clb: "CLB 6-7",
    guidance:
      "Use clear, everyday Canadian English vocabulary, direct main ideas, straightforward sentence structure, and clear distractors.",
  },
  medium: {
    label: "Medium",
    clb: "CLB 8-9",
    guidance:
      "Use natural Canadian idioms and expressions, moderate paraphrasing, nuanced details, and realistic close distractors.",
  },
  hard: {
    label: "Hard",
    clb: "CLB 10-12",
    guidance:
      "Use sophisticated vocabulary, subtle inference, speaker attitude/tone shifts, indirect phrasing, and high-precision distractors.",
  },
};

const TOPIC_CATEGORIES = [
  "Workplace",
  "Housing/Landlord",
  "Healthcare",
  "Community/Events",
  "Travel/Transit",
  "Retail/Customer Service",
  "Education/Training",
  "Technology/Software",
  "Environment/City Services",
  "Personal/Family",
] as const;

type TopicCategory = (typeof TOPIC_CATEGORIES)[number];

const CATEGORY_KEYWORDS: Record<TopicCategory, RegExp> = {
  Workplace: /\b(office|boss|manager|coworker|colleague|shift|salary|meeting|company|job|workplace|hr|employee|promotion)\b/i,
  "Housing/Landlord": /\b(apartment|landlord|rent|lease|tenant|condo|building|neighbour|neighbor|plumbing|heating|balcony|roof)\b/i,
  Healthcare: /\b(doctor|clinic|hospital|dentist|pharmacy|medicine|appointment|health|patient|nurse|prescription|medical)\b/i,
  "Community/Events": /\b(community|volunteer|festival|charity|library|park|club|centre|center|concert|neighbourhood|event|museum)\b/i,
  "Travel/Transit": /\b(bus|train|flight|airport|hotel|transit|subway|ticket|trip|vacation|commute|shuttle|ferry|travel|luggage)\b/i,
  "Retail/Customer Service": /\b(store|shop|refund|warranty|order|delivery|receipt|restaurant|cafe|customer|purchase|product|return)\b/i,
  "Education/Training": /\b(school|college|university|course|class|teacher|professor|student|workshop|training|tuition|exam|campus)\b/i,
  "Technology/Software": /\b(software|app|computer|laptop|internet|wifi|phone|website|account|password|login|system|tech|printer)\b/i,
  "Environment/City Services": /\b(recycling|garbage|waste|energy|solar|water|city|municipal|council|traffic|bike|green|climate|pollution)\b/i,
  "Personal/Family": /\b(friend|family|wedding|birthday|parent|sister|brother|child|pet|dog|hobby|vacation|dinner|gift|gym)\b/i,
};

function inferCategoryFromRow(r: { title?: string; content?: Record<string, any> }): TopicCategory | null {
  const explicit = String(r.content?.topic_category || "").trim();
  if ((TOPIC_CATEGORIES as readonly string[]).includes(explicit)) return explicit as TopicCategory;
  const blob = `${r.title || ""} ${String(r.content?.prompt_text || "").slice(0, 250)} ${String(r.content?.passage_text || "").slice(0, 250)}`;
  for (const cat of TOPIC_CATEGORIES) {
    if (CATEGORY_KEYWORDS[cat].test(blob)) return cat;
  }
  return null;
}

function pickLeastUsedDifficulty(counts: Record<DifficultyTier, number>): DifficultyTier {
  const order: DifficultyTier[] = ["easy", "medium", "hard"];
  let best: DifficultyTier = order[0];
  for (const t of order) {
    if (counts[t] < counts[best]) best = t;
  }
  return best;
}

function pickLeastUsedCategory(counts: Record<TopicCategory, number>): TopicCategory {
  let best: TopicCategory = TOPIC_CATEGORIES[0];
  for (const cat of TOPIC_CATEGORIES) {
    if (counts[cat] < counts[best]) best = cat;
  }
  return best;
}

const norm = (s: unknown) =>
  String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function normalizeClozeText(text: string, minNum: number, maxNum: number, mode: "blank" | "underscore" = "blank"): string {
  let s = String(text || "")
    .replace(/(\d{1,2})\.\s*\[\[BLANK:\d{1,2}\]\]/g, "$1.")
    .replace(/(\d{1,2})\.\s*_{2,}/g, "$1.")
    .replace(/\[(\d{1,2})\]|\((\d{1,2})\)|__(\d{1,2})__/g, (full, a, b, c) => {
      const n = Number(a || b || c);
      return n >= minNum && n <= maxNum ? `${n}.` : full;
    });
  return s.replace(/(^|[\s(])(\d{1,2})\.(?!\s*\[\[BLANK:|\s*_)/g, (full, pre, nStr) => {
    const n = Number(nStr);
    if (n < minNum || n > maxNum) return full;
    return mode === "blank" ? `${pre}${n}. [[BLANK:${n}]]` : `${pre}${n}. _____`;
  });
}

function getClozeRange(taskCode: string): [number, number] | null {
  return getCelpipTaskSpec(taskCode)?.clozeRange ?? null;
}

function normalizeMcqItems(taskCode: string, items: any[]): { ok: boolean; items: any[] } {
  const spec = getCelpipTaskSpec(taskCode);
  const expected = spec?.questionCount ?? 0;

  if (expected === 0) return { ok: true, items: [] };
  if (!Array.isArray(items) || items.length !== expected) return { ok: false, items: [] };

  const optCount = spec?.optionCount ?? 4;
  const segMap = spec?.defaultSegmentMap;
  const letterMap: Record<string, string> = { A: "1", B: "2", C: "3", D: "4", E: "5" };
  const cleaned: any[] = [];

  for (let idx = 0; idx < items.length; idx++) {
    const q = items[idx] || {};
    const qNum = idx + 1;
    const opts = Array.isArray(q.options)
      ? q.options.map((o: any) => String(o || "").trim()).filter(Boolean)
      : [];
    if (taskCode !== "celpip_r3" && opts.length !== optCount) return { ok: false, items: [] };

    let ans = String(q.correct_answer ?? "").trim();
    if (letterMap[ans.toUpperCase()]) ans = letterMap[ans.toUpperCase()];
    const ansNum = Number(ans);
    if (!Number.isInteger(ansNum) || ansNum < 1 || ansNum > optCount) return { ok: false, items: [] };

    const isCloze =
      (taskCode === "celpip_r1" && qNum >= 7) ||
      (taskCode === "celpip_r2" && qNum <= 5) ||
      (taskCode === "celpip_r4" && qNum >= 6);

    let prompt = String(q.prompt || "").trim();
    if (isCloze) {
      prompt = `Blank ${qNum}`;
    } else if (!prompt || /^question\s*\d+$/i.test(prompt)) {
      return { ok: false, items: [] };
    }

    cleaned.push({
      id: `${taskCode.replace("celpip_", "")}-q${qNum}`,
      prompt,
      options: taskCode === "celpip_r3" ? ["A", "B", "C", "D", "E"] : opts,
      ...(segMap ? { segment_index: segMap[idx] ?? 0 } : {}),
      correct_answer: String(ansNum),
      explanation_fa: String(q.explanation_fa || "").trim(),
    });
  }
  return { ok: true, items: cleaned };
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

function buildPrompt(
  taskCode: string,
  avoidList: string,
  topicHint: string,
  seed: string,
  difficultyTier: DifficultyTier,
  topicCategory: TopicCategory
): string {
  const spec = getCelpipTaskSpec(taskCode);
  const diff = DIFFICULTY_TIERS[difficultyTier];
  const diffBlock = `\nTarget difficulty: ${diff.label} (${diff.clb}). ${diff.guidance}`;
  const catBlock = `\nTopic category: ${topicCategory} (ground the scenario naturally in this domain).`;
  const hint = topicHint ? `\nPreferred topic/theme: ${topicHint}` : "";
  const avoid = avoidList ? `\nAvoid repeating these existing titles: ${avoidList}` : "";
  const meta = `${diffBlock}${catBlock}${hint}${avoid}`;

  if (taskCode === "celpip_r1") {
    const pRange = `${spec?.minWords ?? 330}-${spec?.maxWords ?? 395}`;
    const cRange = `${spec?.clozeMinWords ?? 90}-${spec?.clozeMaxWords ?? 135}`;
    return `Create ONE brand-new CELPIP Reading Part 1 (Correspondence) exam set (${diff.clb}).
Return ONLY valid JSON:
{"title":"Short 3-5 word title","passage_text":"Realistic letter/email (${pRange} words) formatted cleanly as: greeting line + 3-4 short body paragraphs + sign-off/name, separated by \\n\\n","inline_cloze_text":"Short reply email (${cRange} words) formatted cleanly with greeting, 1-2 short paragraphs, and sign-off separated by \\n\\n, with exact inline blank markers 7. 8. 9. 10. 11. (NO brackets around numbers)","mcq_items":[{"id":"r1-q1","prompt":"Full comprehension question stem","options":["...","...","...","..."],"correct_answer":"1","explanation_fa":"توضیح کوتاه فارسی"}]}
Rules: EXACTLY 11 mcq_items (r1-q1..q6 MUST have full real question stems, never 'Question N'; r1-q7..q11 have prompt "Blank 7".."Blank 11"). Inside inline_cloze_text, blanks MUST be written EXACTLY as 7. , 8. , 9. , 10. , 11. (NO [7] brackets!). Exactly 4 options each. correct_answer MUST be "1"|"2"|"3"|"4". passage_text MUST format cleanly as greeting + 3-4 short paragraphs + sign-off separated by \\n\\n (NEVER a single solid wall of text). Match the official ${pRange}-word passage length strictly.${meta}\nSeed: ${seed}`;
  }

  if (taskCode === "celpip_r2") {
    const cRange = `${spec?.clozeMinWords ?? 115}-${spec?.clozeMaxWords ?? 175}`;
    return `Create ONE brand-new CELPIP Reading Part 2 (Apply a Diagram) exam set (${diff.clb}).
Return ONLY valid JSON:
{"title":"Short 3-5 word title","passage_text":"Clean structured brochure/schedule text with 3-4 clear labeled sections (prices, times, locations, rules)","inline_cloze_text":"Subject: ...\\nTo: ...\\nFrom: ...\\nHi ..., 1. ... 2. ... 3. ... 4. ... 5. ... (${cRange} words email with exact markers 1. 2. 3. 4. 5., NO brackets)","mcq_items":[{"id":"r2-q1","prompt":"Blank 1","options":["...","...","...","..."],"correct_answer":"2","explanation_fa":"توضیح کوتاه فارسی"}],"diagram_svg":"<svg xmlns=\\"http://www.w3.org/2000/svg\\" viewBox=\\"0 0 1100 660\\" width=\\"1100\\" height=\\"660\\" font-family=\\"Arial, Helvetica, sans-serif\\">...</svg>"}
Rules: EXACTLY 8 mcq_items (r2-q1..q5 blanks "Blank 1".."Blank 5", r2-q6..q8 full comprehension questions). Inside inline_cloze_text, blanks MUST be written EXACTLY as 1. , 2. , 3. , 4. , 5. (NO [1] brackets!). 4 options each. correct_answer MUST be "1"|"2"|"3"|"4". diagram_svg MUST be clean readable light-background vector SVG matching passage_text verbatim with zero overlapping text.${meta}\nSeed: ${seed}`;
  }

  if (taskCode === "celpip_l5") {
    const wRange = `${spec?.minWords ?? 375}-${spec?.maxWords ?? 515}`;
    const secTarget = spec?.targetAudioSeconds ?? 186;
    return `Create ONE brand-new CELPIP Listening Part 5 (Discussion / Video Scenario) exam set (${diff.clb}).
Return ONLY valid JSON:
{"title":"Short 3-5 word discussion title","prompt_text":"Listen to/watch the discussion carefully and answer the 8 questions.","speaker_profiles":[{"label":"Speaker A","name":"Realistic first name","role":"e.g. Project Lead","gender":"female"},{"label":"Speaker B","name":"Realistic first name","role":"e.g. Designer","gender":"male"},{"label":"Speaker C","name":"Realistic first name","role":"e.g. Manager","gender":"male"}],"transcript":"Realistic 3-speaker discussion (${wRange} words, ~${Math.round(secTarget / 60 * 10) / 10} min at 145 wpm) where speakers introduce/use each other's names naturally, formatted with plain Speaker A: / Speaker B: / Speaker C: labels each on its own newline","mcq_items":[{"id":"l5-q1","prompt":"Full question stem","options":["...","...","...","..."],"correct_answer":"1","explanation_fa":"توضیح کوتاه فارسی"}]}
Rules: EXACTLY 8 mcq_items with real question stems. 4 options each. correct_answer MUST be "1"|"2"|"3"|"4". STRICT LENGTH: transcript MUST be ${wRange} words. NEVER write "Speaker A", "Speaker B", or "Speaker C" inside mcq_items prompts or options — always refer to speakers naturally by name, role, or gender (e.g., "Mark", "the manager", "the woman").${meta}\nSeed: ${seed}`;
  }

  if (taskCode === "celpip_l1") {
    const segRange = `${spec?.segmentMinWords ?? 115}-${spec?.segmentMaxWords ?? 165}`;
    const totRange = `${spec?.minWords ?? 370}-${spec?.maxWords ?? 470}`;
    return `Create ONE brand-new CELPIP Listening Part 1 (Problem Solving) 3-section dialogue script (${diff.clb}).
Return ONLY valid JSON:
{"title":"Short 3-5 word everyday scenario title","prompt_text":"Listen to the conversation in 3 sections and answer the 8 questions.","speaker_profiles":[{"label":"Speaker A","name":"Realistic first name","role":"e.g. Customer / Tenant","gender":"male"},{"label":"Speaker B","name":"Realistic first name","role":"e.g. Store Clerk / Manager","gender":"female"}],"audio_segments":[{"index":0,"label":"Conversation Section 1","script":"Speaker A: ...\\nSpeaker B: ... (${segRange} words introducing the problem and names/roles naturally)"},{"index":1,"label":"Conversation Section 2","script":"Speaker A: ...\\nSpeaker B: ... (${segRange} words exploring options/details)"},{"index":2,"label":"Conversation Section 3","script":"Speaker A: ...\\nSpeaker B: ... (${segRange} words reaching a resolution)"}]}
Rules: EXACTLY 3 audio_segments (index 0, 1, 2) totaling ${totRange} words (${segRange} words per section, ~3 min total at 145 wpm) forming one coherent Canadian English problem-solving dialogue between Speaker A and Speaker B (one male, one female) who introduce their names/roles naturally in Section 1. Use ONLY plain "Speaker A:" and "Speaker B:" labels (NO custom role names like "Homeowner:" or "Representative:"), with EVERY turn on its own newline (\\n). Do NOT include mcq_items yet (they will be generated separately per segment).${meta}\nSeed: ${seed}`;
  }

  if (["celpip_l2", "celpip_l3", "celpip_l4", "celpip_l6"].includes(taskCode)) {
    const qCount = spec?.questionCount ?? (taskCode === "celpip_l2" || taskCode === "celpip_l4" ? 5 : 6);
    const wRange = `${spec?.minWords ?? 325}-${spec?.maxWords ?? 440}`;
    const secTarget = spec?.targetAudioSeconds ?? 150;
    const style =
      taskCode === "celpip_l2" ? "casual daily life conversation between two friends/colleagues" :
      taskCode === "celpip_l3" ? "expert interview or informative presentation" :
      taskCode === "celpip_l4" ? "Canadian radio news report monologue" :
      "nuanced analytical viewpoints monologue";
    const spkSchema =
      taskCode === "celpip_l4" || taskCode === "celpip_l6"
        ? `[{"label":"Speaker A","name":"Realistic name","role":"e.g. Radio Reporter / Commentator","gender":"female"}]`
        : `[{"label":"Speaker A","name":"Realistic first name","role":"e.g. Coworker / Host","gender":"male"},{"label":"Speaker B","name":"Realistic first name","role":"e.g. Friend / Guest Expert","gender":"female"}]`;
    return `Create ONE brand-new CELPIP ${taskCode.toUpperCase()} Listening exam set (${style}, ${diff.clb}).
Return ONLY valid JSON:
{"title":"Short 3-5 word title","prompt_text":"Listen to the recording carefully and answer the ${qCount} questions.","speaker_profiles":${spkSchema},"transcript":"Complete natural Canadian English script (${wRange} words, ~${secTarget}s at 145 wpm) introducing names/roles naturally, using plain Speaker A: / Speaker B: labels each on its own newline","mcq_items":[{"id":"${taskCode}-q1","prompt":"Full question stem","options":["...","...","...","..."],"correct_answer":"2","explanation_fa":"توضیح کوتاه فارسی"}]}
Rules: EXACTLY ${qCount} mcq_items with real question stems. 4 options each. correct_answer MUST be "1"|"2"|"3"|"4". STRICT LENGTH: transcript MUST be ${wRange} words (do NOT write a short summary!). NEVER write "Speaker A", "Speaker B", or "Speaker C" inside mcq_items prompts or options — always refer to speakers naturally by name, role, or gender (e.g., "the man", "the woman", "Sarah", "the reporter").${meta}\nSeed: ${seed}`;
  }

  if (taskCode === "celpip_r3") {
    const pRange = `${spec?.minWords ?? 390}-${spec?.maxWords ?? 460}`;
    return `Create ONE brand-new CELPIP Reading Part 3 (Information) exam set (${diff.clb}).
Return ONLY valid JSON:
{"title":"Short 3-5 word title","passage_text":"A. (~105 words)\\n\\nB. (~105 words)\\n\\nC. (~105 words)\\n\\nD. (~105 words)\\n\\n${R3_NOT_GIVEN_LINE}","mcq_items":[{"id":"r3-q1","prompt":"Factual statement...","options":["A","B","C","D","E"],"correct_answer":"2","explanation_fa":"توضیح کوتاه فارسی"}]}
Rules: 4 labeled content paragraphs A..D totaling ${pRange} words, NEVER a 5th content paragraph labeled E, ending with the exact line "${R3_NOT_GIVEN_LINE}". EXACTLY 9 mcq_items (r3-q1..q9). Include 1-2 Not Given ("5" = E). options MUST be ["A","B","C","D","E"]. correct_answer MUST be "1".."5".${meta}\nSeed: ${seed}`;
  }

  if (taskCode === "celpip_r4") {
    const pRange = `${spec?.minWords ?? 330}-${spec?.maxWords ?? 370}`;
    const cRange = `${spec?.clozeMinWords ?? 90}-${spec?.clozeMaxWords ?? 130}`;
    return `Create ONE brand-new CELPIP Reading Part 4 (Viewpoints) exam set (${diff.clb}).
Return ONLY valid JSON:
{"title":"Short 3-5 word title","passage_text":"Editorial (${pRange} words, 4 paragraphs, two competing expert viewpoints)","inline_cloze_text":"Reader comment (${cRange} words) with exact inline blank markers 6. 7. 8. 9. 10. (NO brackets around numbers)","mcq_items":[{"id":"r4-q1","prompt":"Full comprehension question stem","options":["...","...","...","..."],"correct_answer":"3","explanation_fa":"توضیح کوتاه فارسی"}]}
Rules: EXACTLY 10 mcq_items (r4-q1..q5 full comprehension questions, r4-q6..q10 "Blank 6".."Blank 10"). Inside inline_cloze_text, blanks MUST be written EXACTLY as 6. , 7. , 8. , 9. , 10. (NO [6] brackets!). 4 options each. correct_answer MUST be "1"|"2"|"3"|"4".${meta}\nSeed: ${seed}`;
  }

  if (taskCode === "celpip_s5") {
    return `Create ONE brand-new CELPIP Speaking Task 5 (Comparing and Persuading) exam set (${diff.clb}).
Return ONLY valid JSON:
{"title":"Short 3-5 word title","prompt_text":"Scenario with Using the pictures and information below... If you do not choose an option...","compare_step1_prompt":"Same step 1 prompt","compare_step2_prompt":"Your friend/family/boss is suggesting another option. Persuade them that your choice is better.","compare_options":[{"id":"opt-a","name":"Short Option A Title","badge":"Option A","price":"","specs":["spec 1 including cost if relevant","spec 2","spec 3"],"image_prompt":"Realistic photograph of ..."},{"id":"opt-b","name":"Short Option B Title","badge":"Option B","price":"","specs":["spec 1 including cost if relevant","spec 2","spec 3"],"image_prompt":"Realistic photograph of ..."}],"compare_counter_option":{"id":"opt-c","name":"Short Option C Title","badge":"Your Friend's Choice","price":"","specs":["spec 1","spec 2","spec 3"],"image_prompt":"Realistic photograph of ..."},"sample_answer":"${diff.clb} persuasive 60s spoken response","explanation_fa":"نکته کوتاه فارسی"}
Rules: Each of the 3 options MUST have a short clean name (no price in name) and at least 3 distinct concise specs. image_prompt MUST describe a REAL photograph.${meta}\nSeed: ${seed}`;
  }

  if (["celpip_s3", "celpip_s4", "celpip_s8"].includes(taskCode)) {
    return `Create ONE brand-new CELPIP ${taskCode.toUpperCase()} speaking task (${diff.clb}).
Return ONLY valid JSON:
{"title":"Short 3-5 word scene title","prompt_text":"Official CELPIP-style instruction prompt","image_prompt":"Simple naive hand-drawn 2D colored cartoon illustration, thin slightly uneven black ink pen outlines, flat bright marker fills, clean uncluttered light background: (detailed lively scene with clear actions)","sample_answer":"${diff.clb} spoken response (~140 words)","explanation_fa":"نکته کوتاه فارسی"}
Rules: Do NOT use photography words in image_prompt; keep it simple 2D cartoon.${meta}\nSeed: ${seed}`;
  }

  if (taskCode === "celpip_w1") {
    return `Create ONE brand-new CELPIP Writing Task 1 (Email) prompt (${diff.clb}).
Return ONLY valid JSON:
{"title":"Short 3-5 word title","prompt_text":"Full CELPIP email scenario ending with 3 clear bullet points to cover (150-200 words)","email_recipient":"e.g. Store Manager","email_tone":"formal|semi-formal|informal","email_bullets":["Bullet 1","Bullet 2","Bullet 3"],"sample_answer":"${diff.clb} email response (165-190 words)","explanation_fa":"نکته کوتاه فارسی"}
Choose an appropriate natural email_tone (formal, semi-formal, or informal) that genuinely fits the recipient and category.${meta}\nSeed: ${seed}`;
  }

  if (taskCode === "celpip_w2") {
    return `Create ONE brand-new CELPIP Writing Task 2 (Survey Response) prompt (${diff.clb}).
Return ONLY valid JSON:
{"title":"Short 3-5 word title","prompt_text":"Survey title + context + Option A: ...\\nOption B: ...","survey_options":["Option A: ...","Option B: ..."],"sample_answer":"${diff.clb} survey response (165-190 words)","explanation_fa":"نکته کوتاه فارسی"}
${meta}\nSeed: ${seed}`;
  }

  return `Create ONE brand-new CELPIP ${taskCode.toUpperCase()} speaking task (${diff.clb}).
Return ONLY valid JSON:
{"title":"Short 3-5 word title","prompt_text":"Realistic official-style CELPIP prompt","sample_answer":"${diff.clb} natural spoken response","explanation_fa":"نکته کوتاه فارسی"}
${meta}\nSeed: ${seed}`;
}

async function generateL1SegmentGroup(
  apiKey: string,
  segIdx: number,
  segScript: string,
  qStart: number,
  qCount: number,
  difficultyTier: DifficultyTier,
  speakerProfiles?: Array<{ label?: string; name?: string; role?: string; gender?: string }>
): Promise<any[] | null> {
  const diff = DIFFICULTY_TIERS[difficultyTier];
  const spkContext =
    Array.isArray(speakerProfiles) && speakerProfiles.length > 0
      ? `\nSPEAKER IDENTITIES:\n${speakerProfiles
          .map((p) => `- ${p.label || "Speaker"}: ${p.name || ""} (${p.role || ""}, ${p.gender || ""})`)
          .join("\n")}`
      : "";
  const segPrompt = [
    `Create EXACTLY ${qCount} CELPIP Listening Part 1 questions (Q${qStart}–Q${qStart + qCount - 1}) at ${diff.label} (${diff.clb}) level, grounded STRICTLY and EXCLUSIVELY in Section ${segIdx + 1} below.`,
    `${diff.guidance} Do NOT reference facts outside this section.`,
    `STRICT SPEAKER NAMING RULE: NEVER write "Speaker A" or "Speaker B" in any question stem or option! Always refer to speakers naturally by gender, role, or name (e.g., "the man", "the woman", "Mark", "the clerk").`,
    spkContext,
    `\nSECTION ${segIdx + 1} SCRIPT ONLY:\n${segScript}`,
    `\nReturn ONLY valid JSON: {"mcq_items":[{"id":"l1-q${qStart}","prompt":"Full question stem","options":["...","...","...","..."],"correct_answer":"1","explanation_fa":"توضیح کوتاه فارسی"}]}`,
    `Rules: EXACTLY ${qCount} items, 4 distinct options each, correct_answer MUST be "1"|"2"|"3"|"4".`,
  ].join("\n");

  for (const model of MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(35000),
          body: JSON.stringify({
            contents: [{ parts: [{ text: segPrompt }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.4, maxOutputTokens: 2048 },
          }),
        }
      );
      if (!res.ok) continue;
      const txt = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const parsed = JSON.parse(txt.replace(/```json|```/g, "").trim());
      if (Array.isArray(parsed?.mcq_items) && parsed.mcq_items.length === qCount) {
        return parsed.mcq_items.map((q: any, idx: number) => ({
          ...q,
          id: `l1-q${qStart + idx}`,
          segment_index: segIdx,
        }));
      }
    } catch {}
  }
  return null;
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ success: false, error: "Missing GEMINI_API_KEY" }, { status: 500 });

  const body = await req.json();
  const taskCode = String(body.taskCode || "").toLowerCase().trim();
  const count = Math.max(1, Math.min(5, Number(body.count) || 1));
  const topicHint = String(body.topicHint || "").trim();
  const publishNow = Boolean(body.publishNow);
  const rawDifficulty = String(body.difficulty || "auto").toLowerCase().trim();
  const requestedDifficulty: DifficultyTier | "auto" =
    rawDifficulty === "easy" || rawDifficulty === "medium" || rawDifficulty === "hard"
      ? rawDifficulty
      : "auto";
  const rawCategory = String(body.topicCategory || "auto").trim();
  const requestedCategory: TopicCategory | "auto" = (TOPIC_CATEGORIES as readonly string[]).includes(rawCategory)
    ? (rawCategory as TopicCategory)
    : "auto";

  if (!SUPPORTED_TASKS.has(taskCode)) {
    return NextResponse.json({ success: false, error: `Unsupported taskCode: ${taskCode}` }, { status: 400 });
  }

  const { data: tpl } = await auth.sb
    .from("exam_questions")
    .select("*")
    .eq("task_code", taskCode)
    .eq("status", "published")
    .eq("content->>source_type", "official")
    .limit(1)
    .single();

  if (!tpl) {
    return NextResponse.json({ success: false, error: `No official template found for ${taskCode}` }, { status: 404 });
  }

  const { data: existing } = await auth.sb
    .from("exam_questions")
    .select("id, title, content")
    .eq("task_code", taskCode)
    .in("status", ["published", "quarantined"]);
  const existingPool: Array<{ id?: string; title?: string; content?: Record<string, any> }> = (existing || []).map(
    (r: any) => ({ id: r.id, title: r.title, content: r.content })
  );
  const recentTitles = existingPool.map((r) => String(r.title || "").trim()).filter(Boolean);

  // Track existing difficulty & topic category distributions for balanced auto-rotation
  const diffCounts: Record<DifficultyTier, number> = { easy: 0, medium: 0, hard: 0 };
  const catCounts: Record<TopicCategory, number> = Object.fromEntries(
    TOPIC_CATEGORIES.map((c) => [c, 0])
  ) as Record<TopicCategory, number>;
  for (const r of existingPool) {
    const dt = String(r.content?.difficulty_tier || "").toLowerCase().trim();
    if (dt === "easy" || dt === "medium" || dt === "hard") diffCounts[dt]++;
    const inferredCat = inferCategoryFromRow(r);
    if (inferredCat) catCounts[inferredCat]++;
  }

  const clozeRange = getClozeRange(taskCode);
  const createdRows: any[] = [];
  const warnings: string[] = [];

  for (let i = 1; i <= count; i++) {
    const itemDifficulty: DifficultyTier =
      requestedDifficulty === "auto" ? pickLeastUsedDifficulty(diffCounts) : requestedDifficulty;
    const itemCategory: TopicCategory =
      requestedCategory === "auto" ? pickLeastUsedCategory(catCounts) : requestedCategory;
    const prompt = buildPrompt(
      taskCode,
      recentTitles.slice(-40).join("; "),
      topicHint,
      `${i}-${Date.now()}`,
      itemDifficulty,
      itemCategory
    );
    let parsed: any = null;

    for (const model of MODELS) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(45000),
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { responseMimeType: "application/json", temperature: 0.7, maxOutputTokens: 4096 },
            }),
          }
        );
        if (!res.ok) continue;
        const txt = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const j = JSON.parse(txt.replace(/```json|```/g, "").trim());
        if (!j?.title) continue;

        if (taskCode === "celpip_s5") {
          if (!Array.isArray(j.compare_options) || j.compare_options.length < 2 || !j.compare_counter_option) continue;
          const allOpts = [...j.compare_options, j.compare_counter_option];
          if (allOpts.some((o: any) => !o?.name || !Array.isArray(o?.specs) || o.specs.length < 3)) continue;
        } else if (taskCode === "celpip_l1") {
          const segs = Array.isArray(j.audio_segments) ? j.audio_segments : [];
          if (segs.length !== 3) continue;
          const segScripts = segs.map((s: any) =>
            String(s?.script || s?.transcript || "")
              .replace(/\r\n/g, "\n")
              .replace(/(?:^|\n|\s+)(Speaker\s+[A-C])\s*:\s*(?:[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\s*:\s*)?/g, "\n$1: ")
              .replace(/\n{2,}/g, "\n")
              .trim()
          );
          if (segScripts.some((s: string) => s.length < 40)) continue;
          // Generate Q1-Q2 from seg 0 ONLY, Q3-Q5 from seg 1 ONLY, Q6-Q8 from seg 2 ONLY
          const [g0, g1, g2] = await Promise.all([
            generateL1SegmentGroup(apiKey, 0, segScripts[0], 1, 2, itemDifficulty, j.speaker_profiles),
            generateL1SegmentGroup(apiKey, 1, segScripts[1], 3, 3, itemDifficulty, j.speaker_profiles),
            generateL1SegmentGroup(apiKey, 2, segScripts[2], 6, 3, itemDifficulty, j.speaker_profiles),
          ]);
          if (!g0 || !g1 || !g2) continue;
          const check = normalizeMcqItems("celpip_l1", [...g0, ...g1, ...g2]);
          if (!check.ok) continue;
          j.mcq_items = check.items;
          j.audio_segments = segScripts.map((sc: string, idx: number) => ({
            index: idx,
            label: `Conversation Section ${idx + 1}`,
            audio_url: "",
            script: sc,
            transcript: sc,
          }));
          j.transcript = segScripts.map((sc: string, idx: number) => `[Section ${idx + 1}]\n${sc}`).join("\n\n");
          j.audio_script = j.transcript;
        } else {
          const check = normalizeMcqItems(taskCode, j.mcq_items);
          if (!check.ok) continue;
          if (check.items.length > 0) j.mcq_items = check.items;
        }

        if (clozeRange && typeof j.inline_cloze_text === "string") {
          const strippedCloze = stripLeadingClozeIntro(j.inline_cloze_text);
          const fixedCloze = normalizeClozeText(strippedCloze, clozeRange[0], clozeRange[1]);
          const missingBlank = Array.from({ length: clozeRange[1] - clozeRange[0] + 1 }, (_, k) => clozeRange[0] + k)
            .some((n) => !fixedCloze.includes(`[[BLANK:${n}]]`));
          if (missingBlank) continue;
          j.inline_cloze_text = fixedCloze;
        }

        if (taskCode === "celpip_r3" && typeof j.passage_text === "string") {
          j.passage_text = ensureR3NotGivenLine(j.passage_text);
        }

        const dup = checkDuplicateContent({ title: j.title, content: j }, existingPool, 0.7);
        if (dup.isDuplicate) {
          warnings.push(`Skipped duplicate (${dup.reason}): "${j.title}" ≈ "${dup.matchedTitle}"`);
          continue;
        }
        parsed = j;
        break;
      } catch {}
    }

    if (!parsed) {
      warnings.push(`Failed to generate valid item #${i} for ${taskCode}`);
      continue;
    }

    const shortId = crypto.randomBytes(6).toString("hex");
    const id = `orig_${taskCode}_${shortId}`;
    const content: Record<string, any> = {
      ...parsed,
      source_type: "original",
      difficulty_tier: itemDifficulty,
      topic_category: itemCategory,
    };

    if (taskCode === "celpip_r2") {
      try {
        const hybridSvg = await composeHybridR2BrochureSvg({ title: parsed.title, content });
        const sp = `images/${id}_r2_${Date.now()}.svg`;
        const { error: upErr } = await auth.sb.storage.from("exam-media").upload(sp, Buffer.from(hybridSvg, "utf8"), { contentType: "image/svg+xml", upsert: true });
        if (!upErr) {
          content.image_url = `${auth.sb.storage.from("exam-media").getPublicUrl(sp).data.publicUrl}?v=${Date.now()}`;
        }
      } catch (r2Err) {
        if (typeof parsed.diagram_svg === "string" && parsed.diagram_svg.includes("<svg")) {
          const cleanSvg = '<?xml version="1.0" encoding="UTF-8"?>\n' + parsed.diagram_svg.slice(parsed.diagram_svg.indexOf("<svg"), parsed.diagram_svg.lastIndexOf("</svg>") + 6);
          const sp = `images/${id}_r2_${Date.now()}.svg`;
          const { error: upErr } = await auth.sb.storage.from("exam-media").upload(sp, Buffer.from(cleanSvg, "utf8"), { contentType: "image/svg+xml", upsert: true });
          if (!upErr) {
            content.image_url = `${auth.sb.storage.from("exam-media").getPublicUrl(sp).data.publicUrl}?v=${Date.now()}`;
          }
        }
        warnings.push(`Hybrid R2 photo brochure fallback notice: ${r2Err instanceof Error ? r2Err.message : String(r2Err)}`);
      }
      delete content.diagram_svg;
    }
    if (taskCode === "celpip_l5") {
      content.video_url = content.video_url || "";
      content.audio_url = content.audio_url || "";
    } else if (taskCode.startsWith("celpip_l")) {
      content.audio_url = content.audio_url || "";
    }
    if (taskCode.startsWith("celpip_l")) {
      content.audio_script = content.audio_script || content.transcript || "";
      content.transcript = content.audio_script;
      content.audio_only_questions = true;
    }
    if (parsed.inline_cloze_text && clozeRange) content.document_2 = normalizeClozeText(parsed.inline_cloze_text, clozeRange[0], clozeRange[1], "underscore");
    else if (parsed.inline_cloze_text) content.document_2 = parsed.inline_cloze_text;

    const candidateRow = {
      id,
      exam_type: tpl.exam_type,
      skill: tpl.skill,
      task_code: tpl.task_code,
      task_title: tpl.task_title,
      question_number: `#OR-${shortId.slice(0, 4).toUpperCase()}`,
      title: String(parsed.title).trim(),
      status: "quarantined",
      is_prediction: false,
      prep_seconds: tpl.prep_seconds,
      duration_seconds: tpl.duration_seconds,
      content,
    };

    if (publishNow) {
      const qa = validateCelpipRowForPublish(candidateRow);
      if (qa.ok) {
        candidateRow.status = "published";
      } else {
        warnings.push(`Kept "${candidateRow.title}" in quarantined (QA blocked auto-publish: ${qa.errors[0]})`);
      }
    }

    const row = candidateRow;

    const { error: iErr } = await auth.sb.from("exam_questions").insert(row);
    if (iErr) {
      warnings.push(`DB insert failed for ${id}: ${iErr.message}`);
      continue;
    }
    existingPool.push({ id: row.id, title: row.title, content: row.content });
    recentTitles.push(row.title);
    diffCounts[itemDifficulty]++;
    catCounts[itemCategory]++;
    createdRows.push(row);
  }

  return NextResponse.json({
    success: true,
    rows: createdRows,
    warnings,
    createdCount: createdRows.length,
  });
}
