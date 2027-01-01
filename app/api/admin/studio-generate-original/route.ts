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
import {
  ADMIN_EXAM_REGISTRY,
  getAdminTaskCapability,
  normalizeAdminExamKey,
  type AdminExamKey,
  type AdminTaskCapability,
} from "@/lib/adminExamRegistry";
import { formatGoldCalibrationBlock } from "@/lib/officialGoldExamples";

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
  const goldBlock = formatGoldCalibrationBlock("celpip", taskCode);
  const diffBlock = `\nTarget difficulty: ${diff.label} (${diff.clb}). ${diff.guidance}`;
  const catBlock = `\nTopic category: ${topicCategory} (ground the scenario naturally in this domain).`;
  const hint = topicHint ? `\nPreferred topic/theme: ${topicHint}` : "";
  const avoid = avoidList ? `\nAvoid repeating these existing titles: ${avoidList}` : "";
  const meta = `${goldBlock}${diffBlock}${catBlock}${hint}${avoid}`;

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
{"title":"Short 3-5 word title","prompt_text":"Concise 3-4 sentence (40-65 words) CELPIP email scenario naming recipient and asking for 150-200 words","email_recipient":"e.g. Store Manager","email_tone":"formal|semi-formal|informal","email_bullets":["Bullet 1","Bullet 2","Bullet 3"],"sample_answer":"${diff.clb} email response (165-190 words)","explanation_fa":"نکته کوتاه فارسی"}
Choose an appropriate natural email_tone (formal, semi-formal, or informal) that genuinely fits the recipient and category.${meta}\nSeed: ${seed}`;
  }

  if (taskCode === "celpip_w2") {
    return `Create ONE brand-new CELPIP Writing Task 2 (Survey Response) prompt (${diff.clb}).
Return ONLY valid JSON:
{"title":"Short 3-5 word title","prompt_text":"Concise 3-4 sentence (45-75 words) survey scenario asking candidate to choose and explain reasons in 150-200 words","survey_options":["Clean 1-sentence description of first option WITHOUT 'Option A:' prefix","Clean 1-sentence description of second option WITHOUT 'Option B:' prefix"],"sample_answer":"${diff.clb} survey response (165-190 words)","explanation_fa":"نکته کوتاه فارسی"}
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

const PTE_TIMINGS: Record<string, { prep: number; duration: number }> = {
  ra: { prep: 35, duration: 40 },
  rs: { prep: 0, duration: 40 },
  di: { prep: 25, duration: 40 },
  rts: { prep: 20, duration: 40 },
  asq: { prep: 0, duration: 10 },
  swt: { prep: 0, duration: 600 },
  we: { prep: 0, duration: 540 },
  fib_rw: { prep: 0, duration: 0 },
  mcm_r: { prep: 0, duration: 0 },
  ro: { prep: 0, duration: 0 },
  fib_r: { prep: 0, duration: 0 },
  mcs_r: { prep: 0, duration: 0 },
  sst: { prep: 0, duration: 480 },
  mcm_l: { prep: 0, duration: 0 },
  fib_l: { prep: 0, duration: 0 },
  mcs_l: { prep: 0, duration: 0 },
  smw: { prep: 0, duration: 0 },
  hiw: { prep: 0, duration: 0 },
  wfd: { prep: 0, duration: 0 },
};

const TCF_TIMINGS: Record<string, { prep: number; duration: number }> = {
  tcf_co: { prep: 0, duration: 180 },
  tcf_ce: { prep: 0, duration: 240 },
  tcf_ee_t1: { prep: 0, duration: 900 },
  tcf_ee_t2: { prep: 0, duration: 1200 },
  tcf_ee_t3: { prep: 0, duration: 1500 },
  tcf_eo_t1: { prep: 0, duration: 120 },
  tcf_eo_t2: { prep: 120, duration: 210 },
  tcf_eo_t3: { prep: 0, duration: 270 },
};

function buildPteCorePrompt(
  taskCode: string,
  avoidList: string,
  topicHint: string,
  seed: string,
  difficultyTier: DifficultyTier,
  topicCategory: TopicCategory
): string {
  const diff = DIFFICULTY_TIERS[difficultyTier];
  const goldBlock = formatGoldCalibrationBlock("pte", taskCode);
  const meta = [
    goldBlock,
    `\nTarget difficulty: ${diff.label} (${diff.clb}). ${diff.guidance}`,
    `Topic category: ${topicCategory} (practical everyday, community, or workplace context suitable for PTE Core — NOT Academic essay/lecture style).`,
    topicHint ? `Preferred topic/theme: ${topicHint}` : "",
    avoidList ? `Avoid repeating these existing titles: ${avoidList}` : "",
    `Seed: ${seed}`,
  ]
    .filter(Boolean)
    .join("\n");

  switch (taskCode) {
    case "ra":
      return `Create ONE brand-new PTE Core Read Aloud (ra) item.
Return ONLY valid JSON:
{"title":"Short 3-5 word topic title (never 'Read Aloud')","prompt_text":"Look at the text below. In 40 seconds, you must read this text aloud as naturally and clearly as possible. You have 40 seconds to read aloud.","passage_text":"Natural, well-paced 45-60 word paragraph suitable for reading aloud.","sample_answer":"Same passage_text","explanation_fa":"نکته کوتاه تلفظ و مکث به فارسی"}${meta}`;
    case "rs":
      return `Create ONE brand-new PTE Core Repeat Sentence (rs) item.
Return ONLY valid JSON:
{"title":"Short 3-5 word topic title (never 'Repeat Sentence')","prompt_text":"You will hear a sentence. Please repeat the sentence exactly as you hear it. You will hear the sentence only once.","audio_script":"One clear, natural 9-15 word spoken English sentence.","sample_answer":"Exact same sentence","explanation_fa":"نکته کوتاه فارسی"}${meta}`;
    case "di":
      return `Create ONE brand-new PTE Core Describe Image (di) item (chart, graph, table, or process diagram).
Return ONLY valid JSON:
{"title":"Short 3-5 word chart title (never 'Describe Image')","prompt_text":"Look at the chart/diagram below. In 25 seconds, please speak into the microphone and describe in detail what the chart/diagram is showing. You will have 40 seconds to give your response.","image_prompt":"Clean flat data visualization chart with clear labels and numbers on white background (bar/line/pie chart or simple process diagram) showing ...","key_points":["Main trend 1","Highest/lowest value","Key comparison or conclusion"],"sample_answer":"40-second structured spoken description (~95-115 words)","explanation_fa":"نکته کوتاه فارسی"}${meta}`;
    case "rts":
      return `Create ONE brand-new PTE Core Respond to a Situation (rts) item (everyday/workplace scenario).
Return ONLY valid JSON:
{"title":"Short 3-5 word scenario title","prompt_text":"Listen to and read a description of a situation. You will have 20 seconds to think about your answer. Then you will hear a beep. You will have 40 seconds to answer the question.","audio_script":"40-60 word realistic everyday or workplace situation describing who you are talking to and what you need to say.","sample_answer":"Polite, natural 40-second spoken response (~90-110 words)","explanation_fa":"نکته کوتاه فارسی"}${meta}`;
    case "asq":
      return `Create ONE brand-new PTE Core Answer Short Question (asq) item.
Return ONLY valid JSON:
{"title":"Short 3-4 word topic title","prompt_text":"You will hear a question. Please give a simple and short answer. Often just one or a few words is enough.","audio_script":"Clear general-knowledge question answerable in 1-3 words.","correct_answer":"1-3 word exact answer","acceptable_answers":["exact answer","synonym if any"],"explanation_fa":"توضیح کوتاه فارسی"}${meta}`;
    case "swt":
      return `Create ONE brand-new PTE Core Summarize Written Text (swt) item.
Return ONLY valid JSON:
{"title":"Short 3-5 word topic title","prompt_text":"Read the passage below and summarize it using between 25 and 50 words. You have 10 minutes to finish this task.","passage_text":"Coherent 130-195 word informational passage (2-3 short paragraphs separated by \\n\\n).","sample_answer":"Concise 30-45 word summary covering main points.","explanation_fa":"نکته کوتاه فارسی"}${meta}`;
    case "we":
      return `Create ONE brand-new PTE Core Write Email (we) item (NO academic essay).
Return ONLY valid JSON:
{"title":"Short 3-5 word email topic title","prompt_text":"Realistic workplace or community email prompt ending with 3 clear bullet points to address in 50-120 words (9 minutes).","email_bullets":["Point 1","Point 2","Point 3"],"sample_answer":"Well-structured 85-115 word email with greeting, body covering all 3 bullets, and sign-off.","explanation_fa":"نکته کوتاه فارسی"}${meta}`;
    case "fib_rw":
      return `Create ONE brand-new PTE Core Reading & Writing: Fill in the Blanks (fib_rw) item.
Return ONLY valid JSON:
{"title":"Short 3-5 word topic title","prompt_text":"Below is a text with blanks. Click on each blank, a list of choices will appear. Select the appropriate answer choice for each blank.","passage_text":"Coherent 120-185 word text containing EXACTLY 5 inline blanks marked [[BLANK:1]], [[BLANK:2]], [[BLANK:3]], [[BLANK:4]], [[BLANK:5]].","blanks":[{"index":1,"options":["opt1","opt2","opt3","opt4"],"correct_answer":"opt2"}],"explanation_fa":"نکته کوتاه فارسی"}
Rules: EXACTLY 5 blanks (index 1..5). Each blank has 4 distinct single-word/short-phrase options and correct_answer MUST exactly match one of its 4 options.${meta}`;
    case "fib_r":
      return `Create ONE brand-new PTE Core Reading: Fill in the Blanks (fib_r) drag-and-drop item.
Return ONLY valid JSON:
{"title":"Short 3-5 word topic title","prompt_text":"In the text below some words are missing. Drag words from the box below to the appropriate place in the text.","passage_text":"Coherent 110-175 word text containing EXACTLY 4 inline blanks marked [[BLANK:1]], [[BLANK:2]], [[BLANK:3]], [[BLANK:4]].","word_bank":["ans1","ans2","ans3","ans4","distractor1","distractor2","distractor3"],"blanks":[{"index":1,"correct_answer":"ans1"}],"explanation_fa":"نکته کوتاه فارسی"}
Rules: EXACTLY 4 blanks (index 1..4). word_bank MUST contain all 4 correct_answer words plus 3 plausible distractors (7 unique words total, shuffled).${meta}`;
    case "ro":
      return `Create ONE brand-new PTE Core Re-order Paragraphs (ro) item.
Return ONLY valid JSON:
{"title":"Short 3-5 word topic title","prompt_text":"The text boxes in the left panel have been placed in a random order. Restore the original order by dragging the text boxes from the left panel to the right panel.","paragraphs":[{"id":"A","text":"Sentence/paragraph 1 (topic intro)"},{"id":"B","text":"Sentence/paragraph 2 (logical follow-up with pronoun/connector)"},{"id":"C","text":"Sentence/paragraph 3"},{"id":"D","text":"Sentence/paragraph 4 (conclusion)"}],"correct_order":["A","B","C","D"],"explanation_fa":"توضیح ترتیب منطقی پاراگراف‌ها به فارسی"}
Rules: 4 distinct paragraphs (total 85-110 words, strictly <= 110 words) with clear logical cohesion so only one order is correct.${meta}`;
    case "mcm_r":
      return `Create ONE brand-new PTE Core Reading Multiple Choice, Multiple Answers (mcm_r) item.
Return ONLY valid JSON:
{"title":"Short 3-5 word topic title","prompt_text":"Read the text and answer the question by selecting all the correct responses. More than one response is correct.","passage_text":"Informational passage (160-240 words).","question":"Clear comprehension question stem.","options":["Option 1","Option 2","Option 3","Option 4","Option 5"],"correct_answers":["Option 1","Option 4"],"explanation_fa":"توضیح کوتاه فارسی"}
Rules: EXACTLY 5 options; correct_answers MUST contain 2 or 3 strings that exactly match entries in options.${meta}`;
    case "mcs_r":
      return `Create ONE brand-new PTE Core Reading Multiple Choice, Single Answer (mcs_r) item.
Return ONLY valid JSON:
{"title":"Short 3-5 word topic title","prompt_text":"Read the text and answer the multiple-choice question by selecting the correct response. Only one response is correct.","passage_text":"Informational passage (120-190 words).","question":"Clear comprehension question stem.","options":["Option 1","Option 2","Option 3","Option 4"],"correct_answer":"Option 2","explanation_fa":"توضیح کوتاه فارسی"}
Rules: EXACTLY 4 options; correct_answer MUST exactly match one entry in options.${meta}`;
    case "sst":
      return `Create ONE brand-new PTE Core Summarize Spoken Text (sst) item (8 minutes, 20-30 words).
Return ONLY valid JSON:
{"title":"Short 3-5 word topic title","prompt_text":"You will hear a short report. Write a summary for a fellow student who was not present. You should write 20-30 words. You have 8 minutes to finish this task.","audio_script":"Natural 120-170 word spoken workplace/community briefing or talk.","sample_answer":"Concise 22-28 word summary capturing key facts.","explanation_fa":"نکته کوتاه فارسی"}${meta}`;
    case "mcm_l":
      return `Create ONE brand-new PTE Core Listening Multiple Choice, Multiple Answers (mcm_l) item.
Return ONLY valid JSON:
{"title":"Short 3-5 word topic title","prompt_text":"Listen to the recording and answer the question by selecting all the correct responses. You will need to select more than one response.","audio_script":"Natural 110-160 word spoken clip.","question":"Clear comprehension question stem.","options":["Option 1","Option 2","Option 3","Option 4","Option 5"],"correct_answers":["Option 2","Option 5"],"explanation_fa":"توضیح کوتاه فارسی"}
Rules: EXACTLY 5 options; correct_answers MUST contain 2 or 3 exact matches from options.${meta}`;
    case "fib_l":
      return `Create ONE brand-new PTE Core Listening: Fill in the Blanks (fib_l) item.
Return ONLY valid JSON:
{"title":"Short 3-5 word topic title","prompt_text":"You will hear a recording. Type the missing words in each blank.","audio_script":"Complete spoken text (95-140 words) with all words intact.","passage_text":"Exact same text as audio_script, except 5 key content words are replaced by [[BLANK:1]], [[BLANK:2]], [[BLANK:3]], [[BLANK:4]], [[BLANK:5]].","blanks":[{"index":1,"correct_answer":"word1"}],"explanation_fa":"نکته کوتاه فارسی"}
Rules: EXACTLY 5 blanks (index 1..5), each a single clearly-spelled English word.${meta}`;
    case "mcs_l":
      return `Create ONE brand-new PTE Core Listening Multiple Choice, Single Answer (mcs_l) item.
Return ONLY valid JSON:
{"title":"Short 3-5 word topic title","prompt_text":"Listen to the recording and answer the multiple-choice question by selecting the correct response. Only one response is correct.","audio_script":"Natural 90-140 word spoken clip.","question":"Clear comprehension question stem.","options":["Option 1","Option 2","Option 3","Option 4"],"correct_answer":"Option 3","explanation_fa":"توضیح کوتاه فارسی"}
Rules: EXACTLY 4 options; correct_answer MUST exactly match one option.${meta}`;
    case "smw":
      return `Create ONE brand-new PTE Core Select Missing Word (smw) item.
Return ONLY valid JSON:
{"title":"Short 3-5 word topic title","prompt_text":"You will hear a recording. At the end of the recording the last word or group of words has been replaced by a beep. Select the correct option to complete the recording.","audio_script":"Natural 85-130 word spoken monologue stopping RIGHT BEFORE the final missing word/phrase (do NOT include the answer or '[BEEP]' at the end).","options":["Option 1","Option 2","Option 3","Option 4"],"correct_answer":"Option 1","explanation_fa":"توضیح کوتاه فارسی"}
Rules: EXACTLY 4 options; correct_answer MUST exactly match one option and MUST NOT appear at the end of audio_script.${meta}`;
    case "hiw":
      return `Create ONE brand-new PTE Core Highlight Incorrect Words (hiw) item.
Return ONLY valid JSON:
{"title":"Short 3-5 word topic title","prompt_text":"You will hear a recording. Below is a transcription of the recording. Some words in the transcription differ from what the speaker said. Click on the words that are different.","audio_script":"True spoken monologue (85-120 words).","passage_text":"Same text as audio_script EXCEPT 5 single words have been replaced by plausible wrong words.","correct_answer":["wrongWord1","wrongWord2","wrongWord3","wrongWord4","wrongWord5"],"explanation_fa":"توضیح کوتاه فارسی"}
Rules: Every word in correct_answer MUST appear in passage_text and differ from audio_script.${meta}`;
    case "wfd":
    default:
      return `Create ONE brand-new PTE Core Write from Dictation (wfd) item.
Return ONLY valid JSON:
{"title":"Short 3-5 word topic title","prompt_text":"You will hear a sentence. Type the sentence in the box below exactly as you hear it.","audio_script":"One clear, natural 8-14 word spoken English sentence.","correct_answer":"Exact same sentence","explanation_fa":"نکته کوتاه املایی به فارسی"}${meta}`;
  }
}

function validateAndNormalizePteContent(taskCode: string, j: any): { ok: boolean; content: Record<string, any> } {
  if (!j || typeof j !== "object" || !String(j.title || "").trim()) return { ok: false, content: {} };
  const c: Record<string, any> = { ...j };

  if (["rs", "rts", "asq", "sst", "mcm_l", "fib_l", "mcs_l", "smw", "hiw", "wfd"].includes(taskCode)) {
    const script = String(c.audio_script || c.transcript || "").trim();
    if (script.length < 15) return { ok: false, content: {} };
    c.audio_script = script;
    c.transcript = script;
    c.audio_url = null;
  }

  if (taskCode === "ra" || taskCode === "swt") {
    if (String(c.passage_text || "").trim().length < 40) return { ok: false, content: {} };
  }
  if (taskCode === "we") {
    if (String(c.prompt_text || "").trim().length < 40) return { ok: false, content: {} };
  }
  if (taskCode === "fib_rw") {
    const blanks = Array.isArray(c.blanks) ? c.blanks : [];
    if (!String(c.passage_text || "").includes("[[BLANK:1]]") || blanks.length < 3) return { ok: false, content: {} };
    const valid = blanks.every(
      (b: any) => Array.isArray(b?.options) && b.options.length === 4 && b.options.includes(b.correct_answer)
    );
    if (!valid) return { ok: false, content: {} };
  }
  if (taskCode === "fib_r") {
    const blanks = Array.isArray(c.blanks) ? c.blanks : [];
    const bank = Array.isArray(c.word_bank) ? c.word_bank : [];
    if (!String(c.passage_text || "").includes("[[BLANK:1]]") || blanks.length < 3 || bank.length < blanks.length + 2) {
      return { ok: false, content: {} };
    }
  }
  if (taskCode === "fib_l") {
    const blanks = Array.isArray(c.blanks) ? c.blanks : [];
    if (!String(c.passage_text || "").includes("[[BLANK:1]]") || blanks.length < 3) return { ok: false, content: {} };
  }
  if (taskCode === "ro") {
    const paras = Array.isArray(c.paragraphs) ? c.paragraphs : [];
    if (paras.length < 4) return { ok: false, content: {} };
    if (!Array.isArray(c.correct_order) || c.correct_order.length !== paras.length) {
      c.correct_order = paras.map((p: any) => String(p.id || ""));
    }
  }
  if (taskCode === "mcm_r" || taskCode === "mcm_l") {
    const opts = Array.isArray(c.options) ? c.options : [];
    const ans = Array.isArray(c.correct_answers) ? c.correct_answers : [];
    if (opts.length < 4 || ans.length < 2 || !ans.every((a: any) => opts.includes(a))) return { ok: false, content: {} };
  }
  if (taskCode === "mcs_r" || taskCode === "mcs_l" || taskCode === "smw") {
    const opts = Array.isArray(c.options) ? c.options : [];
    if (opts.length < 4 || !opts.includes(c.correct_answer)) return { ok: false, content: {} };
  }
  if (taskCode === "hiw") {
    const passage = String(c.passage_text || "").trim();
    const ans = Array.isArray(c.correct_answer) ? c.correct_answer : [];
    if (passage.length < 40 || ans.length < 3) return { ok: false, content: {} };
  }
  if (taskCode === "wfd" || taskCode === "asq") {
    if (!String(c.correct_answer || "").trim()) return { ok: false, content: {} };
  }

  return { ok: true, content: c };
}

function buildTcfPrompt(
  taskCode: string,
  avoidList: string,
  topicHint: string,
  seed: string,
  difficultyTier: DifficultyTier,
  topicCategory: TopicCategory
): string {
  const cefr =
    difficultyTier === "easy" ? "A2–B1" : difficultyTier === "medium" ? "B2" : "C1";
  const goldBlock = formatGoldCalibrationBlock("tcf", taskCode);
  const meta = [
    goldBlock,
    `\nTarget CEFR level: ${cefr}. Write authentic Canadian/Standard French.`,
    `Topic category: ${topicCategory}.`,
    topicHint ? `Preferred topic/theme: ${topicHint}` : "",
    avoidList ? `Avoid repeating these existing titles: ${avoidList}` : "",
    `Seed: ${seed}`,
  ]
    .filter(Boolean)
    .join("\n");

  if (taskCode === "tcf_co") {
    return `Create ONE brand-new TCF Canada Compréhension orale (tcf_co) French listening set (${cefr}).
Return ONLY valid JSON:
{"title":"Short French title (3-6 words)","prompt_text":"Écoutez l'extrait sonore et répondez aux questions.","audio_script":"Authentic French dialogue or radio announcement (90-140 words).","mcq_items":[{"id":"tcf-co-q1","prompt":"Question en français ?","options":["Option A","Option B","Option C","Option D"],"correct_answer":"1","explanation_fa":"توضیح کوتاه فارسی"}]}
Rules: EXACTLY 3 mcq_items, 4 French options each, correct_answer "1"|"2"|"3"|"4".${meta}`;
  }
  if (taskCode === "tcf_ce") {
    return `Create ONE brand-new TCF Canada Compréhension écrite (tcf_ce) French reading set (${cefr}).
Return ONLY valid JSON:
{"title":"Short French title (3-6 words)","prompt_text":"Lisez le document et répondez aux questions.","passage_text":"Authentic French article, email, or notice (140-220 words).","mcq_items":[{"id":"tcf-ce-q1","prompt":"Question en français ?","options":["Option A","Option B","Option C","Option D"],"correct_answer":"2","explanation_fa":"توضیح کوتاه فارسی"}]}
Rules: EXACTLY 3 mcq_items, 4 French options each, correct_answer "1"|"2"|"3"|"4".${meta}`;
  }
  if (taskCode === "tcf_ee_t1") {
    return `Create ONE brand-new TCF Canada Expression écrite — Tâche 1 (tcf_ee_t1, 60-120 words, French).
Return ONLY valid JSON:
{"title":"Short French title","prompt_text":"Consigne officielle en français (60 à 120 mots) — message/courriel à un ami ou collègue.","fa_translation":"ترجمه دقیق و روان صورت سوال به فارسی","sample_answer":"Réponse modèle en français (80-110 mots)","explanation_fa":"نکته کوتاه فارسی"}${meta}`;
  }
  if (taskCode === "tcf_ee_t2") {
    return `Create ONE brand-new TCF Canada Expression écrite — Tâche 2 (tcf_ee_t2, 120-150 words, French).
Return ONLY valid JSON:
{"title":"Short French title","prompt_text":"Consigne officielle en français (120 à 150 mots) — récit, article de blog ou témoignage.","fa_translation":"ترجمه دقیق و روان صورت سوال به فارسی","sample_answer":"Réponse modèle en français (130-145 mots)","explanation_fa":"نکته کوتاه فارسی"}${meta}`;
  }
  if (taskCode === "tcf_ee_t3") {
    return `Create ONE brand-new TCF Canada Expression écrite — Tâche 3 (tcf_ee_t3, 120-180 words, synthèse + opinion, French).
Return ONLY valid JSON:
{"title":"Short French title","prompt_text":"Consigne officielle en français demandant de comparer les deux documents (40-60 mots) puis donner son point de vue (80-120 mots).","doc1":"Document 1 : Court extrait d'opinion (~75 words in French).","doc2":"Document 2 : Court extrait d'opinion contrastée (~75 words in French).","fa_translation":"ترجمه کوتاه صورت سوال به فارسی","sample_answer":"Réponse modèle en français (145-170 mots)","explanation_fa":"نکته کوتاه فارسی"}${meta}`;
  }
  return `Create ONE brand-new TCF Canada Expression orale (${taskCode}) French speaking prompt (${cefr}).
Return ONLY valid JSON:
{"title":"Short French title","prompt_text":"Consigne officielle d'expression orale en français (${taskCode === "tcf_eo_t1" ? "entretien dirigé" : taskCode === "tcf_eo_t2" ? "exercice en interaction avec rôle" : "expression d'un point de vue argumenté"}).","fa_translation":"ترجمه کوتاه صورت سوال به فارسی","sample_answer":"Réponse modèle orale en français (~120 words)","explanation_fa":"نکته کوتاه فارسی"}${meta}`;
}

function validateAndNormalizeTcfContent(taskCode: string, j: any): { ok: boolean; content: Record<string, any> } {
  if (!j || typeof j !== "object" || !String(j.title || "").trim()) return { ok: false, content: {} };
  const c: Record<string, any> = { ...j };
  if (taskCode === "tcf_co" || taskCode === "tcf_ce") {
    const items = Array.isArray(c.mcq_items) ? c.mcq_items : [];
    if (items.length < 2) return { ok: false, content: {} };
    if (taskCode === "tcf_co") {
      const sc = String(c.audio_script || c.transcript || "").trim();
      if (sc.length < 30) return { ok: false, content: {} };
      c.audio_script = sc;
      c.transcript = sc;
      c.audio_url = null;
    } else if (String(c.passage_text || "").trim().length < 40) {
      return { ok: false, content: {} };
    }
  } else if (String(c.prompt_text || "").trim().length < 25) {
    return { ok: false, content: {} };
  }
  return { ok: true, content: c };
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ success: false, error: "Missing GEMINI_API_KEY" }, { status: 500 });

  const body = await req.json();
  const taskCode = String(body.taskCode || "").toLowerCase().trim().replace(/-/g, "_");
  const requestedExam = normalizeAdminExamKey(body.examType);
  const taskCap: AdminTaskCapability | undefined = getAdminTaskCapability(requestedExam || "", taskCode);
  const examKey: AdminExamKey | null =
    requestedExam ||
    (SUPPORTED_TASKS.has(taskCode)
      ? "celpip"
      : ADMIN_EXAM_REGISTRY.pte.tasks.some((t) => t.code === taskCode)
      ? "pte"
      : ADMIN_EXAM_REGISTRY.tcf.tasks.some((t) => t.code === taskCode)
      ? "tcf"
      : null);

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

  if (!examKey || !taskCap) {
    return NextResponse.json({ success: false, error: `Unsupported taskCode: ${taskCode}` }, { status: 400 });
  }

  // Handle PTE Core (19 official tasks) & TCF Canada (8 active tasks)
  if (examKey === "pte" || examKey === "tcf") {
    const { data: existing } = await auth.sb
      .from("exam_questions")
      .select("id, title, content")
      .eq("exam_type", examKey)
      .eq("task_code", taskCode)
      .in("status", ["published", "quarantined"]);

    const existingPool: Array<{ id?: string; title?: string; content?: Record<string, any> }> = (existing || []).map(
      (r: any) => ({ id: r.id, title: r.title, content: r.content })
    );
    const recentTitles = existingPool.map((r) => String(r.title || "").trim()).filter(Boolean);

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

    const timing =
      examKey === "pte"
        ? PTE_TIMINGS[taskCode] || { prep: 0, duration: 0 }
        : TCF_TIMINGS[taskCode] || { prep: 0, duration: 0 };
    const createdRows: any[] = [];
    const warnings: string[] = [];

    for (let i = 1; i <= count; i++) {
      const itemDifficulty: DifficultyTier =
        requestedDifficulty === "auto" ? pickLeastUsedDifficulty(diffCounts) : requestedDifficulty;
      const itemCategory: TopicCategory =
        requestedCategory === "auto" ? pickLeastUsedCategory(catCounts) : requestedCategory;

      const prompt =
        examKey === "pte"
          ? buildPteCorePrompt(taskCode, recentTitles.slice(-40).join("; "), topicHint, `${i}-${Date.now()}`, itemDifficulty, itemCategory)
          : buildTcfPrompt(taskCode, recentTitles.slice(-40).join("; "), topicHint, `${i}-${Date.now()}`, itemDifficulty, itemCategory);

      let parsedContent: Record<string, any> | null = null;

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
          const checked =
            examKey === "pte"
              ? validateAndNormalizePteContent(taskCode, j)
              : validateAndNormalizeTcfContent(taskCode, j);
          if (!checked.ok) continue;

          const dup = checkDuplicateContent({ title: checked.content.title, content: checked.content }, existingPool, 0.7);
          if (dup.isDuplicate) {
            warnings.push(`Skipped duplicate (${dup.reason}): "${checked.content.title}" ≈ "${dup.matchedTitle}"`);
            continue;
          }
          parsedContent = checked.content;
          break;
        } catch {}
      }

      if (!parsedContent) {
        warnings.push(`Failed to generate valid item #${i} for ${taskCode}`);
        continue;
      }

      const shortId = crypto.randomBytes(6).toString("hex");
      const id = `orig_${examKey}_${taskCode}_${shortId}`;
      const content: Record<string, any> = {
        ...parsedContent,
        source_type: "original",
        difficulty_tier: itemDifficulty,
        topic_category: itemCategory,
      };

      let status: "quarantined" | "published" = "quarantined";
      if (publishNow) {
        if (taskCap.needsAudio || taskCap.needsImage || taskCap.needsVideo) {
          warnings.push(`Kept "${parsedContent.title}" in quarantined (needs media generation before publish)`);
        } else {
          status = "published";
        }
      }

      const row = {
        id,
        exam_type: examKey,
        skill: taskCap.skill,
        task_code: taskCode,
        task_title: taskCap.label,
        question_number: `#OR-${shortId.slice(0, 4).toUpperCase()}`,
        title: String(parsedContent.title).trim(),
        status,
        is_prediction: false,
        prep_seconds: timing.prep,
        duration_seconds: timing.duration,
        content,
      };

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
