#!/usr/bin/env node
/**
 * Resumable Bilingual Study-Guide Backfill Script for CLBTrack
 * Covers ALL 3 active exams: CELPIP General, PTE Core, TCF Canada.
 *
 * Detects published rows missing:
 *  - content.fa_translation (or truncated ending with dangling ":")
 *  - content.explanation_fa (scoring tip / Persian guidance read by practice drawers & engines)
 *  - content.sample_answer (for open-response Writing & Speaking tasks)
 *
 * Usage:
 *   node scripts/backfill_bilingual_guides.mjs --dry-run
 *   node scripts/backfill_bilingual_guides.mjs --exam pte --task we --limit 10 --apply
 *   node scripts/backfill_bilingual_guides.mjs --exam all --limit 25 --apply
 */

import fs from "fs";
import path from "path";

const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
];

const ACTIVE_EXAMS = ["celpip", "pte", "tcf"];

const OPEN_RESPONSE_SAMPLE_SPECS = {
  // CELPIP Writing & Speaking
  celpip_w1: { lang: "English", minWords: 150, maxWords: 200, desc: "CELPIP Task 1 Email (150–200 words)" },
  celpip_w2: { lang: "English", minWords: 150, maxWords: 200, desc: "CELPIP Task 2 Survey Response (150–200 words)" },
  celpip_s1: { lang: "English", minWords: 120, maxWords: 165, desc: "CELPIP Speaking Task 1 Giving Advice (90s spoken, ~130–160w)" },
  celpip_s2: { lang: "English", minWords: 100, maxWords: 140, desc: "CELPIP Speaking Task 2 Personal Experience (60s spoken, ~110–135w)" },
  celpip_s3: { lang: "English", minWords: 100, maxWords: 140, desc: "CELPIP Speaking Task 3 Describing a Scene (60s spoken, ~110–135w)" },
  celpip_s4: { lang: "English", minWords: 100, maxWords: 140, desc: "CELPIP Speaking Task 4 Making Predictions (60s spoken, ~110–135w)" },
  celpip_s5: { lang: "English", minWords: 100, maxWords: 140, desc: "CELPIP Speaking Task 5 Comparing & Persuading (60s spoken, ~110–135w)" },
  celpip_s6: { lang: "English", minWords: 100, maxWords: 140, desc: "CELPIP Speaking Task 6 Difficult Situation (60s spoken, ~110–135w)" },
  celpip_s7: { lang: "English", minWords: 120, maxWords: 165, desc: "CELPIP Speaking Task 7 Expressing Opinions (90s spoken, ~130–160w)" },
  celpip_s8: { lang: "English", minWords: 100, maxWords: 140, desc: "CELPIP Speaking Task 8 Unusual Situation (60s spoken, ~110–135w)" },
  // PTE Core open-response tasks
  we: { lang: "English", minWords: 80, maxWords: 120, desc: "PTE Core Write Email (80–120 words)" },
  swt: { lang: "English", minWords: 25, maxWords: 50, desc: "PTE Core Summarize Written Text (25–50 words)" },
  sst: { lang: "English", minWords: 20, maxWords: 30, desc: "PTE Core Summarize Spoken Text (20–30 words)" },
  di: { lang: "English", minWords: 80, maxWords: 115, desc: "PTE Core Describe Image (40s spoken, 85–110 words)" },
  rts: { lang: "English", minWords: 80, maxWords: 115, desc: "PTE Core Respond to a Situation (40s spoken, 85–110 words)" },
  // TCF Canada Writing & Speaking (both canonical and legacy short task_codes)
  tcf_ee_t1: { lang: "French", minWords: 70, maxWords: 115, desc: "TCF Canada EE Tâche 1 (60–120 mots en français)" },
  tcf_ee_t2: { lang: "French", minWords: 125, maxWords: 145, desc: "TCF Canada EE Tâche 2 (120–150 mots en français)" },
  tcf_ee_t3: { lang: "French", minWords: 135, maxWords: 175, desc: "TCF Canada EE Tâche 3 (120–180 mots en français)" },
  tcf_ee1: { lang: "French", minWords: 70, maxWords: 115, desc: "TCF Canada EE Tâche 1 (60–120 mots en français)" },
  tcf_ee2: { lang: "French", minWords: 125, maxWords: 145, desc: "TCF Canada EE Tâche 2 (120–150 mots en français)" },
  tcf_ee3: { lang: "French", minWords: 135, maxWords: 175, desc: "TCF Canada EE Tâche 3 (120–180 mots en français)" },
  tcf_eo_t1: { lang: "French", minWords: 90, maxWords: 130, desc: "TCF Canada EO Tâche 1 (~110 mots en français)" },
  tcf_eo_t2: { lang: "French", minWords: 100, maxWords: 140, desc: "TCF Canada EO Tâche 2 (~120 mots en français)" },
  tcf_eo_t3: { lang: "French", minWords: 110, maxWords: 155, desc: "TCF Canada EO Tâche 3 (~130 mots en français)" },
  tcf_eo1: { lang: "French", minWords: 90, maxWords: 130, desc: "TCF Canada EO Tâche 1 (~110 mots en français)" },
  tcf_eo2: { lang: "French", minWords: 100, maxWords: 140, desc: "TCF Canada EO Tâche 2 (~120 mots en français)" },
  tcf_eo3: { lang: "French", minWords: 110, maxWords: 155, desc: "TCF Canada EO Tâche 3 (~130 mots en français)" },
};

function loadEnv() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  const env = { ...process.env };
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const idx = line.indexOf("=");
      if (idx > 0 && !line.trim().startsWith("#")) {
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
        if (!env[k]) env[k] = v;
      }
    }
  }
  return env;
}

function parseArgs(argv) {
  const opts = {
    apply: false,
    exam: "all",
    task: "",
    limit: 0,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--apply") opts.apply = true;
    else if (a === "--dry-run") opts.apply = false;
    else if (a === "--exam" && argv[i + 1]) opts.exam = argv[++i].toLowerCase().trim();
    else if (a.startsWith("--exam=")) opts.exam = a.slice(7).toLowerCase().trim();
    else if (a === "--task" && argv[i + 1]) opts.task = argv[++i].toLowerCase().trim();
    else if (a.startsWith("--task=")) opts.task = a.slice(7).toLowerCase().trim();
    else if (a === "--limit" && argv[i + 1]) opts.limit = Math.max(0, Number(argv[++i]) || 0);
    else if (a.startsWith("--limit=")) opts.limit = Math.max(0, Number(a.slice(8)) || 0);
  }
  return opts;
}

function isTruncatedFa(s) {
  const t = String(s || "").trim();
  if (!t || t.length < 12) return true;
  if (/[:：]\s*$/.test(t)) return true;
  return false;
}

function detectMissingFields(row) {
  const tc = String(row.task_code || "").toLowerCase().trim();
  const c = row.content && typeof row.content === "object" ? row.content : {};
  const missingFa = isTruncatedFa(c.fa_translation);
  const missingTip = !String(c.explanation_fa || c.tip_fa || c.notes_fa || "").trim();
  const needsSample = Boolean(OPEN_RESPONSE_SAMPLE_SPECS[tc]);
  const missingSample = needsSample && !String(c.sample_answer || "").trim();
  return {
    missingFa,
    missingTip,
    missingSample,
    anyMissing: missingFa || missingTip || missingSample,
  };
}

async function fetchPublishedRows(sbUrl, sbKey, examFilter, taskFilter) {
  const exams = examFilter === "all" ? ACTIVE_EXAMS : [examFilter];
  const all = [];
  for (let offset = 0; offset < 20000; offset += 1000) {
    const params = new URLSearchParams();
    params.set("select", "id,exam_type,skill,task_code,title,status,is_prediction,content");
    params.set("exam_type", `in.(${exams.join(",")})`);
    params.set("or", "(status.is.null,status.eq.published)");
    if (taskFilter) params.set("task_code", `eq.${taskFilter}`);
    params.set("order", "created_at.desc");

    const res = await fetch(`${sbUrl}/rest/v1/exam_questions?${params.toString()}`, {
      headers: {
        apikey: sbKey,
        Authorization: `Bearer ${sbKey}`,
        Range: `${offset}-${offset + 999}`,
      },
    });
    if (!res.ok) {
      throw new Error(`Supabase fetch failed (${res.status}): ${await res.text()}`);
    }
    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    all.push(...batch);
    if (batch.length < 1000) break;
  }
  return all;
}

async function callGeminiJson(apiKey, prompt) {
  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(45000),
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.3,
              maxOutputTokens: 2048,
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
  return null;
}

function buildBackfillPrompt(row, miss) {
  const tc = String(row.task_code || "").toLowerCase().trim();
  const c = row.content || {};
  const sampleSpec = OPEN_RESPONSE_SAMPLE_SPECS[tc];

  const sourceParts = [
    `EXAM: ${String(row.exam_type || "").toUpperCase()} | TASK: ${tc}`,
    row.title ? `TITLE: ${row.title}` : "",
    c.prompt_text ? `PROMPT_TEXT:\n${c.prompt_text}` : "",
    Array.isArray(c.email_bullets) && c.email_bullets.length
      ? `EMAIL_BULLETS:\n- ${c.email_bullets.join("\n- ")}`
      : "",
    Array.isArray(c.survey_options) && c.survey_options.length
      ? `SURVEY_OPTIONS:\n- ${c.survey_options.map((x) => (typeof x === "object" ? x?.text || x?.label : x)).join("\n- ")}`
      : "",
    c.passage_text ? `PASSAGE_TEXT:\n${String(c.passage_text).slice(0, 1800)}` : "",
    c.audio_script || c.transcript
      ? `AUDIO_SCRIPT:\n${String(c.audio_script || c.transcript).slice(0, 1500)}`
      : "",
    c.doc1 ? `DOC1:\n${c.doc1}` : "",
    c.doc2 ? `DOC2:\n${c.doc2}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const reqs = [];
  const schema = [];

  if (miss.missingFa) {
    reqs.push(
      `1. "fa_translation": Write a COMPLETE, natural Persian translation of the entire prompt/scenario. You MUST translate BOTH PROMPT_TEXT AND EVERY SINGLE EMAIL_BULLETS / SURVEY_OPTIONS item completely (bulleted or cleanly formatted). NEVER stop at a dangling colon (":"). If there is only a passage or audio script, translate its full meaning/summary clearly into Persian.`
    );
    schema.push(`"fa_translation": "ترجمه کامل فارسی صورت سوال همراه با تمام بولت‌ها و گزینه‌ها..."`);
  }

  if (miss.missingTip) {
    reqs.push(
      `2. "explanation_fa": Write a concise, high-value Persian scoring tip (2–3 sentences) tailored specifically to this ${String(row.exam_type || "").toUpperCase()} ${tc} question (key traps, structure, tone, or scoring criteria).`
    );
    schema.push(`"explanation_fa": "نکته کلیدی و استراتژی نمره‌دهی فارسی..."`);
  }

  if (miss.missingSample && sampleSpec) {
    reqs.push(
      `3. "sample_answer": Write a CLB 9+ / top-band model answer in ${sampleSpec.lang} for ${sampleSpec.desc}. STRICT WORD COUNT: ${sampleSpec.minWords}–${sampleSpec.maxWords} words. Address every bullet/option directly.`
    );
    schema.push(`"sample_answer": "Full ${sampleSpec.lang} model answer (${sampleSpec.minWords}-${sampleSpec.maxWords} words)..."`);
  }

  return [
    `You are an expert bilingual (${sampleSpec?.lang || "English"} + Persian) exam coach for CELPIP General, PTE Core, and TCF Canada.`,
    `\nSOURCE QUESTION:\n${sourceParts}`,
    `\nGENERATE ONLY THE MISSING FIELDS BELOW:\n${reqs.join("\n")}`,
    `\nReturn ONLY valid JSON:\n{ ${schema.join(", ")} }`,
  ].join("\n");
}

async function main() {
  const env = loadEnv();
  const opts = parseArgs(process.argv.slice(2));
  const sbUrl = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL;
  const sbKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const geminiKey = env.GEMINI_API_KEY;

  if (!sbUrl || !sbKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
    process.exit(1);
  }
  if (opts.apply && !geminiKey) {
    console.error("Missing GEMINI_API_KEY for --apply mode.");
    process.exit(1);
  }

  console.log(
    `[backfill_bilingual_guides] mode=${opts.apply ? "APPLY" : "DRY-RUN"} exam=${opts.exam} task=${opts.task || "all"} limit=${opts.limit || "unlimited"}`
  );

  const rows = await fetchPublishedRows(sbUrl, sbKey, opts.exam, opts.task);
  const stats = new Map();
  const candidates = [];

  for (const r of rows) {
    const exam = String(r.exam_type || "unknown").toLowerCase();
    const tc = String(r.task_code || "unknown").toLowerCase();
    const key = `${exam}::${tc}`;
    if (!stats.has(key)) {
      stats.set(key, { exam, tc, total: 0, needs: 0, missFa: 0, missTip: 0, missSample: 0 });
    }
    const st = stats.get(key);
    st.total++;

    const miss = detectMissingFields(r);
    if (miss.anyMissing) {
      st.needs++;
      if (miss.missingFa) st.missFa++;
      if (miss.missingTip) st.missTip++;
      if (miss.missingSample) st.missSample++;
      candidates.push({ row: r, miss });
    }
  }

  const sortedStats = Array.from(stats.values()).sort((a, b) =>
    a.exam === b.exam ? a.tc.localeCompare(b.tc) : a.exam.localeCompare(b.exam)
  );

  console.log("\nexam   | task_code  | published | needs_backfill | missing_fa | missing_tip | missing_sample");
  console.log("-------+------------+-----------+----------------+------------+-------------+---------------");
  let totPub = 0, totNeeds = 0, totFa = 0, totTip = 0, totSample = 0;
  for (const s of sortedStats) {
    totPub += s.total;
    totNeeds += s.needs;
    totFa += s.missFa;
    totTip += s.missTip;
    totSample += s.missSample;
    console.log(
      `${s.exam.padEnd(6)} | ${s.tc.padEnd(10)} | ${String(s.total).padStart(9)} | ${String(s.needs).padStart(14)} | ${String(s.missFa).padStart(10)} | ${String(s.missTip).padStart(11)} | ${String(s.missSample).padStart(14)}`
    );
  }
  console.log("-------+------------+-----------+----------------+------------+-------------+---------------");
  console.log(
    `TOTAL  | ${"all".padEnd(10)} | ${String(totPub).padStart(9)} | ${String(totNeeds).padStart(14)} | ${String(totFa).padStart(10)} | ${String(totTip).padStart(11)} | ${String(totSample).padStart(14)}`
  );

  if (!opts.apply) {
    console.log("\n[DRY-RUN] Zero rows modified. Pass --apply (optionally with --exam, --task, --limit) to backfill.");
    return;
  }

  const toProcess = opts.limit > 0 ? candidates.slice(0, opts.limit) : candidates;
  let updated = 0;
  let failed = 0;

  for (let i = 0; i < toProcess.length; i++) {
    const { row, miss } = toProcess[i];
    const prompt = buildBackfillPrompt(row, miss);
    const gen = await callGeminiJson(geminiKey, prompt);
    if (!gen) {
      console.error(`[FAIL] ${row.id} (${row.exam_type}/${row.task_code}): Gemini returned null`);
      failed++;
      continue;
    }

    // Preserve ALL existing healthy fields
    const nextContent = { ...(row.content && typeof row.content === "object" ? row.content : {}) };
    const filled = [];

    if (miss.missingFa && typeof gen.fa_translation === "string" && !isTruncatedFa(gen.fa_translation)) {
      nextContent.fa_translation = gen.fa_translation.trim();
      filled.push("fa_translation");
    }
    if (miss.missingTip && typeof gen.explanation_fa === "string" && gen.explanation_fa.trim().length >= 10) {
      nextContent.explanation_fa = gen.explanation_fa.trim();
      filled.push("explanation_fa");
    }
    if (miss.missingSample && typeof gen.sample_answer === "string" && gen.sample_answer.trim().length >= 30) {
      nextContent.sample_answer = gen.sample_answer.trim();
      filled.push("sample_answer");
    }

    if (filled.length === 0) {
      console.warn(`[SKIP] ${row.id}: no valid generated fields`);
      failed++;
      continue;
    }

    const patchRes = await fetch(
      `${sbUrl}/rest/v1/exam_questions?id=eq.${encodeURIComponent(row.id)}`,
      {
        method: "PATCH",
        headers: {
          apikey: sbKey,
          Authorization: `Bearer ${sbKey}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify({ content: nextContent }),
      }
    );

    if (!patchRes.ok) {
      console.error(`[ERR] ${row.id}: Supabase PATCH failed (${patchRes.status})`);
      failed++;
      continue;
    }

    updated++;
    console.log(`[OK ${i + 1}/${toProcess.length}] ${row.id} (${row.exam_type}/${row.task_code}) -> ${filled.join(", ")}`);
  }

  console.log(`\nDone. updated=${updated}, failed=${failed}, remaining=${Math.max(0, candidates.length - updated)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
