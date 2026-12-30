#!/usr/bin/env node
/**
 * PTE Core QA Gate & Auto-Quarantine Script (`exam_type = 'pte'` ONLY)
 *
 * Audits all PTE Core rows in Supabase `exam_questions` for:
 *  1. Scraped marketing / boilerplate / competitor / site-instruction leaks
 *  2. HTML / encoding artifacts (&amp;, &nbsp;, <br, <div, <p>, <span, U+FFFD)
 *  3. Per-task length & structural sanity (ra, rs, wfd, swt, we, fib_*, mcm_*, mcs_*, smw, ro)
 *
 * Safety guarantees:
 *  - Defaults to DRY-RUN (zero DB writes unless --apply is explicitly passed).
 *  - Never touches `celpip` or `tcf` rows.
 *  - Never modifies `is_prediction` (never moves rows into `core p`).
 *  - Never deletes rows; --apply only sets `status = 'quarantined'` and appends QA flag reasons.
 *
 * Usage:
 *   node scripts/qa_pte_gate.mjs
 *   node scripts/qa_pte_gate.mjs --apply
 */

import fs from "node:fs";
import path from "node:path";

const REPORT_PATH = path.resolve(process.cwd(), "reports", "pte_qa_gate_report.json");
const APPLY = process.argv.includes("--apply");

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const SUPABASE_URL =
  process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "";

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error(
    "[qa_pte_gate] Missing SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY."
  );
  process.exit(1);
}

const BOILERPLATE_RULES = [
  { id: "leak:data_bank", re: /\bdata bank\b/i },
  { id: "leak:question_bank", re: /\bquestion bank\b/i },
  { id: "leak:realistic_questions", re: /\brealistic questions\b/i },
  { id: "leak:you_get_to_practice", re: /\byou get to practice\b/i },
  { id: "leak:practice_on", re: /\bpractice on\b/i },
  { id: "leak:our_website", re: /\bour website\b/i },
  { id: "leak:our_platform", re: /\bour platform\b/i },
  { id: "leak:subscribe", re: /\bsubscribe\b/i },
  { id: "leak:premium", re: /\bpremium\b/i },
  { id: "leak:mock_test", re: /\bmock test\b/i },
  { id: "leak:click_here", re: /\bclick here\b/i },
  { id: "leak:click_on_each", re: /\bclick on each\b/i },
  { id: "leak:drag_words_from_box", re: /\bdrag words from the box\b/i },
  { id: "leak:drag_and_drop", re: /\bdrag and drop\b/i },
  { id: "leak:you_will_hear_a", re: /\byou will hear a\b/i },
  { id: "leak:you_will_see_a", re: /\byou will see a\b/i },
  { id: "leak:please_repeat_sentence", re: /\bplease repeat the sentence\b/i },
  { id: "leak:read_this_text_aloud", re: /\bread this text aloud\b/i },
  { id: "leak:look_at_text_below", re: /\blook at the text below\b/i },
  { id: "leak:apeuni", re: /\bapeuni\b/i },
  { id: "leak:alfapte", re: /\balfapte\b/i },
  { id: "leak:language_academy", re: /\blanguage academy\b/i },
  { id: "leak:ptetutorials", re: /\bptetutorials\b/i },
  { id: "leak:realpte", re: /\brealpte\b/i },
  { id: "leak:e2language", re: /\be2language\b/i },
  { id: "leak:peters", re: /\bpeters\b/i },
  { id: "leak:guru", re: /\b(?:pte\s*guru|gurully|guru\.com)\b/i },
  { id: "leak:pearson", re: /\bpearson\b/i },
  { id: "leak:http_url", re: /https?:\/\//i },
  { id: "leak:www_url", re: /\bwww\./i },
  { id: "leak:gmail", re: /@gmail\b/i },
  { id: "leak:copyright", re: /\bcopyright\b/i },
  { id: "leak:all_rights_reserved", re: /\ball rights reserved\b/i },
  { id: "leak:telegram", re: /\btelegram\b/i },
  { id: "leak:whatsapp", re: /\bwhatsapp\b/i },
  { id: "leak:youtube", re: /\byoutube\b/i },
];

const HTML_ENCODING_RULES = [
  { id: "html:entity", re: /&(?:amp|nbsp|quot);|&#(?:\d+|x[0-9a-f]+);/i },
  { id: "html:tag", re: /<(?:br|div|p|span)(?:\s|>|\/|$)|<\/(?:div|p|span)>/i },
  { id: "encoding:replacement_char", re: /\uFFFD/ },
];

function countWords(text) {
  if (!text || typeof text !== "string") return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function normalizeTaskCode(raw) {
  const s = String(raw || "").trim().toLowerCase().replace(/-/g, "_");
  const aliases = {
    read_aloud: "ra",
    repeat_sentence: "rs",
    describe_image: "di",
    respond_to_a_situation: "rts",
    answer_short_question: "asq",
    summarize_written_text: "swt",
    write_email: "we",
    summarize_spoken_text: "sst",
    rw_fill_in_blanks: "fib_rw",
    r_fill_in_blanks: "fib_r",
    l_fill_in_blanks: "fib_l",
    reorder_paragraphs: "ro",
    r_mc_multiple: "mcm_r",
    r_mc_single: "mcs_r",
    l_mc_multiple: "mcm_l",
    l_mc_single: "mcs_l",
    select_missing_word: "smw",
    highlight_incorrect_words: "hiw",
    write_from_dictation: "wfd",
  };
  return aliases[s] || s;
}

function collectTextFields(row) {
  const c = row.content && typeof row.content === "object" ? row.content : {};
  const fields = [];
  const push = (field, val) => {
    if (typeof val === "string" && val.trim()) {
      fields.push({ field, text: val });
    }
  };

  push("title", row.title);
  push("prompt", c.prompt_text ?? c.prompt);
  push("passage", c.passage_text ?? c.passage);
  push("audio_transcript", c.audio_script ?? c.audio_transcript);

  if (Array.isArray(c.options)) {
    c.options.forEach((o, i) => push(`options[${i}]`, typeof o === "string" ? o : JSON.stringify(o)));
  }
  if (Array.isArray(c.mcq_items)) {
    c.mcq_items.forEach((it, idx) => {
      push(`mcq_items[${idx}].prompt`, it?.prompt);
      if (Array.isArray(it?.options)) {
        it.options.forEach((o, oi) => push(`mcq_items[${idx}].options[${oi}]`, o));
      }
    });
  }
  if (Array.isArray(c.reorder_items)) {
    c.reorder_items.forEach((p, i) => push(`reorder_items[${i}]`, p));
  }
  if (Array.isArray(c.email_bullets)) {
    c.email_bullets.forEach((b, i) => push(`email_bullets[${i}]`, b));
  }
  return fields;
}

function extractSnippet(text, matchIndex = 0) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= 110) return clean;
  const start = Math.max(0, matchIndex - 30);
  const slice = clean.slice(start, start + 110);
  return `${start > 0 ? "..." : ""}${slice}${start + 110 < clean.length ? "..." : ""}`;
}

function auditRow(row) {
  const task = normalizeTaskCode(row.task_code);
  const c = row.content && typeof row.content === "object" ? row.content : {};
  const flags = [];
  let firstSnippet = "";

  const addFlag = (rule, detail, snippet) => {
    flags.push({ rule, detail, snippet });
    if (!firstSnippet && snippet) {
      firstSnippet = snippet;
    }
  };

  // Standard Pearson task-level instructions stored in `content.prompt_text` for gap/reorder/dictation tasks
  const SKIP_PROMPT_INSTRUCTION_RULES = new Set([
    "leak:drag_words_from_box",
    "leak:click_on_each",
  ]);
  const isPromptInstructionCarrier =
    task === "fib_r" ||
    task === "fib_rw" ||
    task === "fib_l" ||
    task === "ro" ||
    task === "hiw" ||
    task === "wfd";

  // 1 & 2. Regex checks across all user-visible text fields
  const fields = collectTextFields(row);
  const matchedRules = new Set();
  for (const { field, text } of fields) {
    for (const r of BOILERPLATE_RULES) {
      if (matchedRules.has(r.id)) continue;
      if (
        isPromptInstructionCarrier &&
        field === "prompt" &&
        SKIP_PROMPT_INSTRUCTION_RULES.has(r.id)
      ) {
        continue;
      }
      const m = text.match(r.re);
      if (m) {
        matchedRules.add(r.id);
        addFlag(r.id, `${field} matched ${r.re}`, extractSnippet(text, m.index ?? 0));
      }
    }
    for (const r of HTML_ENCODING_RULES) {
      if (matchedRules.has(r.id)) continue;
      const m = text.match(r.re);
      if (m) {
        matchedRules.add(r.id);
        addFlag(r.id, `${field} matched ${r.re}`, extractSnippet(text, m.index ?? 0));
      }
    }
  }

  // 3. Per-task length & structural sanity checks
  const passageOrPrompt = String(c.passage_text || c.prompt_text || "").trim();
  const audioOrPassage = String(
    c.audio_script || c.audio_transcript || c.passage_text || c.prompt_text || ""
  ).trim();

  if (task === "ra") {
    const wc = countWords(passageOrPrompt);
    if (wc < 20) {
      addFlag(
        "struct:ra_too_short",
        `RA passage has ${wc} words (minimum 20)`,
        extractSnippet(passageOrPrompt || row.title || "(empty)")
      );
    }
  } else if (task === "rs") {
    const wc = countWords(audioOrPassage);
    if (wc < 4 || wc > 22) {
      addFlag(
        "struct:rs_invalid_length",
        `RS sentence has ${wc} words (expected 4-22)`,
        extractSnippet(audioOrPassage || row.title || "(empty)")
      );
    }
    if (/^(please|click|listen|type|read|select|choose|note:)/i.test(audioOrPassage)) {
      addFlag(
        "struct:rs_instruction_like",
        "RS text starts like a site instruction",
        extractSnippet(audioOrPassage)
      );
    }
  } else if (task === "wfd") {
    const ref =
      (typeof c.correct_answer === "string" && c.correct_answer.trim()) ||
      audioOrPassage;
    const wc = countWords(ref);
    if (wc < 4 || wc > 20) {
      addFlag(
        "struct:wfd_invalid_length",
        `WFD sentence has ${wc} words (expected 4-20)`,
        extractSnippet(ref || row.title || "(empty)")
      );
    }
  } else if (task === "swt") {
    const wc = countWords(passageOrPrompt);
    if (wc < 50) {
      addFlag(
        "struct:swt_too_short",
        `SWT passage has ${wc} words (minimum 50)`,
        extractSnippet(passageOrPrompt || row.title || "(empty)")
      );
    }
  } else if (task === "we") {
    const fullWePrompt = [
      c.prompt_text || "",
      ...(Array.isArray(c.email_bullets) ? c.email_bullets : []),
    ]
      .join(" ")
      .trim();
    const wc = countWords(fullWePrompt);
    if (wc < 20) {
      addFlag(
        "struct:we_too_short",
        `WE prompt has ${wc} words (minimum 20)`,
        extractSnippet(fullWePrompt || row.title || "(empty)")
      );
    }
  } else if (task === "fib_rw" || task === "fib_r" || task === "fib_l") {
    const gaps = Array.isArray(c.dropdown_gaps) ? c.dropdown_gaps : [];
    const hasMarkers = /\{\{\d+\}\}/.test(String(c.passage_text || ""));
    if (gaps.length < 1 || !hasMarkers) {
      addFlag(
        "struct:fib_missing_gaps",
        `${task} has ${gaps.length} gaps (markers=${hasMarkers})`,
        extractSnippet(c.passage_text || row.title || "(empty)")
      );
    } else {
      const badAns = gaps.some((g) => !g || !String(g.answer || "").trim());
      if (badAns) {
        addFlag(
          "struct:fib_missing_answer",
          `${task} has a gap with empty answer`,
          extractSnippet(c.passage_text || row.title || "")
        );
      }
      if (task === "fib_rw") {
        const badOpts = gaps.some((g) => !Array.isArray(g.options) || g.options.length < 2);
        if (badOpts) {
          addFlag(
            "struct:fib_rw_missing_options",
            "fib_rw gap has fewer than 2 dropdown options",
            extractSnippet(c.passage_text || row.title || "")
          );
        }
      }
      if (task === "fib_r") {
        const bank = Array.isArray(c.options) ? c.options : [];
        if (bank.length < gaps.length) {
          addFlag(
            "struct:fib_r_short_word_bank",
            `fib_r word bank (${bank.length}) < gaps (${gaps.length})`,
            extractSnippet(c.passage_text || row.title || "")
          );
        }
      }
    }
  } else if (
    task === "mcm_r" ||
    task === "mcs_r" ||
    task === "mcm_l" ||
    task === "mcs_l" ||
    task === "smw"
  ) {
    const mcqItems =
      Array.isArray(c.mcq_items) && c.mcq_items.length > 0
        ? c.mcq_items
        : [
            {
              options: c.options,
              correct_answer: c.correct_answer,
            },
          ];
    const invalidItem = mcqItems.some((it) => {
      const opts = Array.isArray(it?.options) ? it.options.filter(Boolean) : [];
      const ans = Array.isArray(it?.correct_answer)
        ? it.correct_answer.filter(Boolean)
        : typeof it?.correct_answer === "string" && it.correct_answer.trim()
        ? [it.correct_answer.trim()]
        : [];
      return opts.length < 2 || ans.length < 1;
    });
    if (invalidItem) {
      addFlag(
        "struct:mcq_invalid_options_or_answer",
        `${task} missing >=2 options or non-empty answer`,
        extractSnippet(c.prompt_text || c.passage_text || row.title || "(empty)")
      );
    }
  } else if (task === "ro") {
    const items = Array.isArray(c.reorder_items)
      ? c.reorder_items.filter((x) => typeof x === "string" && x.trim())
      : [];
    if (items.length < 3) {
      addFlag(
        "struct:ro_too_few_paragraphs",
        `RO has ${items.length} paragraphs (minimum 3)`,
        extractSnippet(items[0] || row.title || "(empty)")
      );
    }
  }

  return {
    task,
    flags,
    snippet: firstSnippet || extractSnippet(passageOrPrompt || row.title || ""),
  };
}

async function fetchAllPteRows() {
  const rows = [];
  const pageSize = 1000;
  for (let offset = 0; offset < 50000; offset += pageSize) {
    const url = new URL(`${SUPABASE_URL}/rest/v1/exam_questions`);
    url.searchParams.set("exam_type", "eq.pte");
    url.searchParams.set(
      "select",
      "id,exam_type,skill,task_code,title,status,is_prediction,content"
    );
    url.searchParams.set("order", "id.asc");

    const res = await fetch(url.toString(), {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        Range: `${offset}-${offset + pageSize - 1}`,
      },
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Supabase fetch failed (${res.status}): ${body.slice(0, 300)}`);
    }
    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows;
}

async function quarantineRow(row, flags) {
  const existingContent =
    row.content && typeof row.content === "object" ? { ...row.content } : {};
  const prevFlags = Array.isArray(existingContent.qa_flags)
    ? existingContent.qa_flags
    : [];
  const mergedFlagRules = Array.from(
    new Set([...prevFlags, ...flags.map((f) => `${f.rule}: ${f.detail}`)])
  );
  existingContent.qa_flags = mergedFlagRules;
  existingContent.qa_quarantined_at = new Date().toISOString();

  const url = `${SUPABASE_URL}/rest/v1/exam_questions?id=eq.${encodeURIComponent(
    row.id
  )}&exam_type=eq.pte`;
  const res = await fetch(url, {
    method: "PATCH",
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({
      status: "quarantined",
      content: existingContent,
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`PATCH ${row.id} failed (${res.status}): ${body.slice(0, 200)}`);
  }
}

async function main() {
  console.log(
    `[qa_pte_gate] Mode: ${APPLY ? "APPLY (will quarantine flagged PTE rows)" : "DRY-RUN (read-only)"}`
  );
  const rows = await fetchAllPteRows();
  console.log(`[qa_pte_gate] Loaded ${rows.length} exam_type='pte' rows from Supabase.`);

  const byTaskStatus = {};
  const ruleCounts = {};
  const flaggedRows = [];

  for (const row of rows) {
    const effectiveStatus = row.status || "published";
    const { task, flags, snippet } = auditRow(row);
    const key = `${task} | ${effectiveStatus}`;
    if (!byTaskStatus[key]) {
      byTaskStatus[key] = { task_code: task, status: effectiveStatus, total: 0, flagged: 0 };
    }
    byTaskStatus[key].total += 1;

    if (flags.length > 0) {
      byTaskStatus[key].flagged += 1;
      for (const f of flags) {
        ruleCounts[f.rule] = (ruleCounts[f.rule] || 0) + 1;
      }
      flaggedRows.push({
        id: row.id,
        task_code: task,
        status: effectiveStatus,
        is_prediction: Boolean(row.is_prediction),
        title: row.title || "",
        rules: flags.map((f) => f.rule),
        details: flags,
        snippet,
        _rawRow: row,
      });
    }
  }

  let appliedCount = 0;
  let applyErrors = 0;
  if (APPLY && flaggedRows.length > 0) {
    for (const item of flaggedRows) {
      try {
        await quarantineRow(item._rawRow, item.details);
        appliedCount += 1;
      } catch (err) {
        applyErrors += 1;
        console.error(`[qa_pte_gate] Error quarantining ${item.id}:`, err.message);
      }
    }
  }

  const summaryTable = Object.values(byTaskStatus).sort((a, b) =>
    a.task_code === b.task_code
      ? a.status.localeCompare(b.status)
      : a.task_code.localeCompare(b.task_code)
  );
  const topRules = Object.entries(ruleCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([rule, count]) => ({ rule, count }));

  const reportPayload = {
    exam_type: "pte",
    mode: APPLY ? "apply" : "dry_run",
    generated_at: new Date().toISOString(),
    total_scanned: rows.length,
    total_flagged: flaggedRows.length,
    published_flagged: flaggedRows.filter((r) => r.status === "published").length,
    quarantined_flagged: flaggedRows.filter((r) => r.status === "quarantined").length,
    applied_quarantined: appliedCount,
    apply_errors: applyErrors,
    by_task_and_status: summaryTable,
    rule_counts: topRules,
    flagged_items: flaggedRows.map(({ _rawRow, ...rest }) => rest),
  };

  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  fs.writeFileSync(REPORT_PATH, JSON.stringify(reportPayload, null, 2), "utf8");

  console.log("\n=== Summary by task_code & status ===");
  for (const s of summaryTable) {
    console.log(
      `  ${s.task_code.padEnd(8)} | ${s.status.padEnd(11)} | total=${String(s.total).padStart(4)} | flagged=${String(s.flagged).padStart(4)}`
    );
  }

  console.log(
    `\n=== Totals ===\n  Scanned: ${rows.length} | Flagged: ${flaggedRows.length} (published: ${reportPayload.published_flagged}, quarantined: ${reportPayload.quarantined_flagged})`
  );

  console.log("\n=== Top Matched Rules ===");
  for (const r of topRules.slice(0, 15)) {
    console.log(`  ${r.rule.padEnd(36)} : ${r.count}`);
  }

  console.log("\n=== Sample Flagged Snippets (up to 15) ===");
  for (const item of flaggedRows.slice(0, 15)) {
    console.log(
      `  ${item.id} | ${item.task_code} | ${item.status} | ${item.rules.join(",")} | ${item.snippet}`
    );
  }

  if (APPLY) {
    console.log(`\n[qa_pte_gate] Applied quarantine to ${appliedCount} rows (errors: ${applyErrors}).`);
  }
  console.log(`\n[qa_pte_gate] Full JSON report saved to: ${REPORT_PATH}`);
}

main().catch((err) => {
  console.error("[qa_pte_gate] Fatal error:", err);
  process.exit(1);
});
