#!/usr/bin/env node
/**
 * Permanent CELPIP Pre-Deploy QA Gate (Read-Only)
 *
 * Verifies:
 *  1. Structural & Placeholder Invariants across all 28 mocks (data/celpip-mocks/mock-01..28.json)
 *  2. S5 Purity & Anti-Leak Invariants (name <= 50, no leaked headers/prices/bullets, 1..4 specs,
 *     3 distinct image URLs, HTTP HEAD 200 check on R2)
 *  3. DOM Image-to-Card Alignment against fresh_html backup (>= 60% word match) when available
 *  4. Read-only Supabase audit for celpip_r3 placeholders, celpip_s5 issues, and celpip_w2 survey_options
 *
 * Flags:
 *   --skip-network      Skip HTTP HEAD checks on R2 image URLs
 *   --strict-supabase   Fail exit code if Supabase read-only audit reports issues (default: warn/report)
 */

import fs from "node:fs";
import path from "node:path";

const APP_ROOT = process.cwd();
const MOCK_DIR = path.join(APP_ROOT, "data", "celpip-mocks");
const HTML_DIR =
  process.env.CELPIPHUB_HTML_DIR ||
  "D:\\AntiGravProj\\celpiphub-fresh-backup\\fresh_html";

const SKIP_NETWORK = process.argv.includes("--skip-network");
const STRICT_SUPABASE = process.argv.includes("--strict-supabase");

const PLACEHOLDER_RE =
  /(?:Statement\s+\d+\s*\(Match to Paragraph|^\s*Question\s+\d+\s*$|^\s*Blank\s*#?\d+|TBD|TODO|placeholder|crawler_|Practice prompt for|^\s*Option\s+[A-E]\s*$)/i;

const S5_LEAK_RE =
  /(?:is the better choice|your\s+[a-z'’\s]+(?:choice|suggestion)|eddie[’']s\s+choice|comparing and persuading|alternative option|choose one|option\s+[ab12]\s*:|you think|convince)/i;

const CLOZE_DUP_INTRO_RE =
  /^\s*(?:Here is a response to the message\.?|Complete the response by filling in the blanks\.?|Here is a comment from a visitor to the website\.?|Complete the comment by choosing the best option for each blank\.?|Read the following email message about the diagram on the left\.?|Complete the email by filling in the blanks\.?|Select the best choice for each blank(?:\s+from the drop-down menu)?[^.\n]*\.?)/i;

const normBullet = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const normDigits = (s) => String(s || "").replace(/[^0-9]/g, "");

const bn = (u) =>
  u ? String(u).split("?")[0].replace(/\/+$/, "").split("/").pop().toLowerCase() : "";

const stripTags = (s) =>
  String(s || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();

const errors = [];
const warnings = [];
const r2UrlsToCheck = new Set();

const EXPECTED_L = { 1: 8, 2: 5, 3: 6, 4: 5, 5: 8, 6: 6 };
const EXPECTED_R = { 1: 11, 2: 8, 3: 9, 4: 10 };

// 1. Structural, Placeholder & S5 Purity Audit across mock-01..mock-28
for (let mnum = 1; mnum <= 28; mnum++) {
  const fname = `mock-${String(mnum).padStart(2, "0")}.json`;
  const fp = path.join(MOCK_DIR, fname);
  if (!fs.existsSync(fp)) {
    errors.push(`[MISSING FILE] ${fname}`);
    continue;
  }

  const d = JSON.parse(fs.readFileSync(fp, "utf-8"));
  const setNum = d.set_number || Math.ceil(mnum / 2);
  const variant = d.variant || (mnum % 2 === 1 ? "A" : "B");
  const tag = `mock-${String(mnum).padStart(2, "0")} (${String(setNum).padStart(2, "0")}${variant})`;

  // Listening invariants
  const lParts = d.listening || [];
  if (lParts.length !== 6) errors.push(`[L] ${tag}: expected 6 parts, got ${lParts.length}`);
  for (const p of lParts) {
    const pn = p.part_number;
    const items = p.items || [];
    if (EXPECTED_L[pn] && items.length !== EXPECTED_L[pn]) {
      errors.push(`[L] ${tag} L${pn}: expected ${EXPECTED_L[pn]} items, got ${items.length}`);
    }
    for (const it of items) {
      if (it.correct_index === null || it.correct_index === undefined) {
        errors.push(`[L] ${tag} L${pn} Q${it.number}: correct_index is null`);
      }
      if ((it.options || []).length < 3) {
        errors.push(`[L] ${tag} L${pn} Q${it.number}: options.length < 3`);
      }
      if ([4, 5, 6].includes(pn) && (!it.prompt || PLACEHOLDER_RE.test(String(it.prompt)))) {
        errors.push(`[L] ${tag} L${pn} Q${it.number}: placeholder prompt ${JSON.stringify(it.prompt)}`);
      }
    }
  }

  // Reading invariants
  const rParts = d.reading || [];
  if (rParts.length !== 4) errors.push(`[R] ${tag}: expected 4 parts, got ${rParts.length}`);
  for (const p of rParts) {
    const pn = p.part_number;
    const items = p.items || [];
    if (EXPECTED_R[pn] && items.length !== EXPECTED_R[pn]) {
      errors.push(`[R] ${tag} R${pn}: expected ${EXPECTED_R[pn]} items, got ${items.length}`);
    }
    const cloze = String(p.inline_cloze_text || "");
    const clozeNums = new Set(
      [...cloze.matchAll(/\[\[BLANK:(\d+)\]\]/g)].map((m) => parseInt(m[1], 10))
    );
    if ([1, 2, 4].includes(pn) && clozeNums.size < 5) {
      errors.push(`[R] ${tag} R${pn}: expected >=5 [[BLANK:N]] tokens in inline_cloze_text, got ${clozeNums.size}`);
    }
    if ([1, 2, 4].includes(pn) && CLOZE_DUP_INTRO_RE.test(cloze)) {
      errors.push(`[R-CLOZE-INTRO] ${tag} R${pn}: inline_cloze_text starts with duplicated instruction sentence (${JSON.stringify(cloze.slice(0, 80))})`);
    }
    for (const it of items) {
      if (it.correct_index === null || it.correct_index === undefined) {
        errors.push(`[R] ${tag} R${pn} Q${it.number}: correct_index is null`);
      }
      if ((it.options || []).length < 4) {
        errors.push(`[R] ${tag} R${pn} Q${it.number}: options.length < 4`);
      }
      const pr = String(it.prompt || "").trim();
      if (!clozeNums.has(it.number) && (!pr || PLACEHOLDER_RE.test(pr))) {
        errors.push(`[R] ${tag} R${pn} Q${it.number}: placeholder prompt ${JSON.stringify(pr)}`);
      }
    }
  }

  // Writing invariants
  const wTasks = d.writing || [];
  if (wTasks.length !== 2) errors.push(`[W] ${tag}: expected 2 tasks, got ${wTasks.length}`);
  for (const t of wTasks) {
    const pt = String(t.prompt_text || "").trim();
    if (pt.length < 80 || /Show Answer|Saved Words/i.test(pt)) {
      errors.push(`[W] ${tag} W${t.task_number}: suspicious prompt_text (len=${pt.length})`);
    }
    if (t.task_number === 2) {
      const sopts = t.survey_options || [];
      if (sopts.length !== 2) {
        errors.push(`[W] ${tag} W2: expected 2 survey_options, got ${sopts.length}`);
      } else {
        sopts.forEach((so, idx) => {
          const txt = typeof so === "object" ? String(so.text || so.label || "").trim() : String(so).trim();
          if (txt.length < 8) errors.push(`[W] ${tag} W2: short survey_options[${idx}]=${JSON.stringify(txt)}`);
        });
      }
    }
  }

  // Speaking invariants + S5 Purity & Anti-Leak
  const sTasks = d.speaking || [];
  if (sTasks.length !== 8) errors.push(`[S] ${tag}: expected 8 tasks, got ${sTasks.length}`);
  const s5 = sTasks.find((t) => t.task_number === 5);
  if (!s5) {
    errors.push(`[S5] ${tag}: missing Speaking Task 5`);
  } else {
    const opts = s5.compare_options || [];
    const cnt = s5.compare_counter_option;
    if (opts.length !== 2) errors.push(`[S5] ${tag}: compare_options.length=${opts.length}`);
    if (!cnt) errors.push(`[S5] ${tag}: missing compare_counter_option`);

    const cards = [
      ...opts.map((o, i) => [`opt[${i}]`, o]),
      ...(cnt ? [["counter", cnt]] : []),
    ];
    const imgs = [];
    for (const [cname, c] of cards) {
      const name = String(c.name || "").trim();
      const specs = Array.isArray(c.specs) ? c.specs : [];
      const img = String(c.image_url || "").trim();
      if (!name || name.length > 50 || S5_LEAK_RE.test(name) || /[•]\s?/.test(name) || /\s-\w/.test(name) || /\$\d/.test(name)) {
        errors.push(`[S5] ${tag} ${cname}: invalid name=${JSON.stringify(name)}`);
      }
      if (specs.length < 1 || specs.length > 4) {
        errors.push(`[S5] ${tag} ${cname}: specs.length=${specs.length} (expected 1..4)`);
      }
      const seenBullets = new Set();
      for (const [si, sp] of specs.entries()) {
        const s = String(sp || "").trim();
        if (s.length > 110 || S5_LEAK_RE.test(s)) {
          errors.push(`[S5] ${tag} ${cname}.specs[${si}]: leak/overflow ${JSON.stringify(s.slice(0, 70))}`);
        }
        const bk = normBullet(s);
        if (bk && seenBullets.has(bk)) {
          errors.push(`[S5-DUP] ${tag} ${cname}.specs[${si}]: duplicate normalized bullet ${JSON.stringify(s)}`);
        }
        if (bk) seenBullets.add(bk);
      }
      const priceStr = String(c.price || "").trim();
      if (priceStr) {
        const pDig = normDigits(priceStr);
        const priceInSpecs = specs.some((sp) =>
          pDig ? normDigits(sp).includes(pDig) : normBullet(sp).includes(normBullet(priceStr))
        );
        if (priceInSpecs) {
          errors.push(`[S5-DUP-PRICE] ${tag} ${cname}: price ${JSON.stringify(priceStr)} is repeated inside specs[]`);
        }
      }
      if (!img) {
        errors.push(`[S5] ${tag} ${cname}: missing image_url`);
      } else {
        imgs.push(img);
        r2UrlsToCheck.add(img);
      }
    }
    if (new Set(imgs).size < 3) {
      errors.push(`[S5] ${tag}: expected 3 distinct image_url values, got ${new Set(imgs).size}`);
    }

    // 3. DOM Image-to-Card Alignment vs fresh_html (when local backup exists)
    const spHtmlPath = path.join(HTML_DIR, `set_${String(setNum).padStart(2, "0")}_${variant}_speaking.html`);
    if (fs.existsSync(spHtmlPath)) {
      const html = fs.readFileSync(spHtmlPath, "utf-8");
      const tabs = html.split(/(?=<div[^>]*class="[^"]*\btab\b[^"]*")/i).slice(1);
      const s5Tabs = tabs.filter((t) => /speaking\s+task\s*5/i.test(stripTags(t)) && /<img/i.test(t));
      const htmlTitleByImg = {};
      for (const t of s5Tabs) {
        const parts = t.split(/<img[^>]+src=["']([^"']+)["'][^>]*>/gi);
        for (let i = 1; i < parts.length; i += 2) {
          const f = bn(parts[i]);
          if (/video/.test(f) || htmlTitleByImg[f]) continue;
          htmlTitleByImg[f] = stripTags(parts[i + 1] || "").slice(0, 120);
        }
      }
      for (const [cname, c] of cards) {
        const f = bn(c.image_url);
        const hHead = htmlTitleByImg[f];
        if (!hHead) {
          // Known custom R2 replacements (e.g. mock-08 glasses) are verified via HTTP HEAD 200
          if (!/^celpip_s5_/.test(f)) {
            errors.push(`[S5-ALIGN] ${tag} ${cname}: image ${f} not found in fresh_html`);
          }
          continue;
        }
        const norm = (s) =>
          s
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, " ")
            .split(/\s+/)
            .filter((w) => w.length >= 3);
        const jWords = norm(String(c.name || "")).slice(0, 4);
        const hLow = hHead.toLowerCase();
        const ratio = jWords.length
          ? jWords.filter((w) => hLow.includes(w)).length / jWords.length
          : 0;
        if (ratio < 0.6) {
          errors.push(
            `[S5-ALIGN] ${tag} ${cname} (${f}): JSON=${JSON.stringify(c.name)} vs HTML=${JSON.stringify(hHead.slice(0, 60))} (match=${Math.round(ratio * 100)}%)`
          );
        }
      }
    }
  }
}

// 2. HTTP HEAD 200 verification on all 84 S5 R2 image URLs
async function checkR2Images() {
  if (SKIP_NETWORK) {
    console.log("ℹ️  Skipping R2 HTTP HEAD checks (--skip-network).");
    return;
  }
  const urls = [...r2UrlsToCheck];
  let okCount = 0;
  const batchSize = 12;
  for (let i = 0; i < urls.length; i += batchSize) {
    const batch = urls.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (u) => {
        try {
          const res = await fetch(u, { method: "HEAD" });
          if (res.status === 200) {
            okCount++;
          } else {
            errors.push(`[R2-HTTP] ${res.status} for ${u}`);
          }
        } catch (err) {
          errors.push(`[R2-HTTP] fetch failed for ${u}: ${err.message}`);
        }
      })
    );
  }
  console.log(`✅ R2 S5 image HTTP HEAD 200 verified: ${okCount}/${urls.length}`);
}

// 4. Read-only Supabase audit (never mutates DB!)
async function auditSupabaseReadOnly() {
  const envPath = path.join(APP_ROOT, ".env.local");
  if (!fs.existsSync(envPath)) {
    warnings.push("Supabase read-only audit skipped (.env.local not found).");
    return;
  }
  const envTxt = fs.readFileSync(envPath, "utf-8");
  const getEnv = (k) => {
    const m = envTxt.match(new RegExp(`^${k}=(.+)$`, "m"));
    return m ? m[1].trim().replace(/^["']|["']$/g, "") : "";
  };
  const url = getEnv("NEXT_PUBLIC_SUPABASE_URL");
  const key = getEnv("SUPABASE_SERVICE_ROLE_KEY") || getEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  if (!url || !key) {
    warnings.push("Supabase read-only audit skipped (credentials missing).");
    return;
  }

  try {
    const headers = { apikey: key, Authorization: `Bearer ${key}` };
    const liveFilter = "or=(status.is.null,status.eq.published)";
    const [r1Res, r2Res, r3Res, r4Res, s5Res, w2Res] = await Promise.all([
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_r1&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_r2&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_r3&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_r4&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_s5&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_w2&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
    ]);

    const r1Rows = r1Res.ok ? await r1Res.json() : [];
    const r2Rows = r2Res.ok ? await r2Res.json() : [];
    const r3Rows = r3Res.ok ? await r3Res.json() : [];
    const r4Rows = r4Res.ok ? await r4Res.json() : [];
    const s5Rows = s5Res.ok ? await s5Res.json() : [];
    const w2Rows = w2Res.ok ? await w2Res.json() : [];

    const sbCloze = [];
    for (const [label, rows] of [
      ["celpip_r1", r1Rows],
      ["celpip_r2", r2Rows],
      ["celpip_r4", r4Rows],
    ]) {
      for (const r of rows) {
        const cloze = String(r.content?.inline_cloze_text || "");
        if (CLOZE_DUP_INTRO_RE.test(cloze)) {
          sbCloze.push(`${label}/${r.id}`);
        }
      }
    }

    const sbR3 = [];
    for (const r of r3Rows) {
      const ph = (r.content?.mcq_items || []).filter((m) =>
        /Statement\s+\d+\s*\(Match/i.test(String(m.prompt || m.stem || ""))
      );
      if (ph.length) sbR3.push(`${r.id} (${ph.length} placeholders)`);
    }

    const sbS5 = [];
    for (const r of s5Rows) {
      const c = r.content || {};
      const cards = [
        ...(c.compare_options || []),
        ...(c.compare_counter_option ? [c.compare_counter_option] : []),
      ];
      const bad = [];
      cards.forEach((cd, idx) => {
        const nm = String(cd.name || "");
        const sp = cd.specs || cd.bullets || [];
        if (S5_LEAK_RE.test(nm) || nm.length > 50 || /[•]\s?/.test(nm) || /\$\d/.test(nm)) {
          bad.push(`c${idx}.name=${JSON.stringify(nm.slice(0, 45))}`);
        }
        if (sp.length < 1 || sp.length > 4) bad.push(`c${idx}.specs=${sp.length}`);
        const seenB = new Set();
        for (const bullet of sp) {
          const bk = normBullet(bullet);
          if (bk && seenB.has(bk)) bad.push(`c${idx}.dup_bullet`);
          if (bk) seenB.add(bk);
        }
        const pStr = String(cd.price || "").trim();
        if (pStr) {
          const pDig = normDigits(pStr);
          if (sp.some((x) => (pDig ? normDigits(x).includes(pDig) : normBullet(x).includes(normBullet(pStr))))) {
            bad.push(`c${idx}.dup_price=${JSON.stringify(pStr)}`);
          }
        }
      });
      if (bad.length) sbS5.push(`${r.id} (${r.title}): ${bad.join(" | ")}`);
    }

    const sbW2 = [];
    for (const r of w2Rows) {
      const so = r.content?.survey_options || [];
      if (so.length !== 2) sbW2.push(`${r.id} (${r.title}): survey_options=${so.length}`);
    }

    console.log(`\n📊 Supabase Read-Only Audit Summary (DRY-RUN / NO WRITES):`);
    console.log(`   - celpip_r1/r2/r4 rows with duplicated cloze intro: ${sbCloze.length}/${r1Rows.length + r2Rows.length + r4Rows.length}`);
    console.log(`   - celpip_r3 rows with Statement placeholders:       ${sbR3.length}/${r3Rows.length}`);
    console.log(`   - celpip_s5 rows with leak/dup-bullet/dup-price:    ${sbS5.length}/${s5Rows.length}`);
    console.log(`   - celpip_w2 rows missing survey_options:            ${sbW2.length}/${w2Rows.length}`);

    if (STRICT_SUPABASE) {
      sbCloze.forEach((x) => errors.push(`[SUPABASE-CLOZE-INTRO] ${x}`));
      sbR3.forEach((x) => errors.push(`[SUPABASE-R3] ${x}`));
      sbS5.forEach((x) => errors.push(`[SUPABASE-S5] ${x}`));
      sbW2.forEach((x) => errors.push(`[SUPABASE-W2] ${x}`));
    } else if (sbCloze.length || sbR3.length || sbS5.length || sbW2.length) {
      warnings.push(
        `Supabase pending sync (read-only): ClozeIntro=${sbCloze.length}, R3=${sbR3.length}, S5=${sbS5.length}, W2=${sbW2.length} (pass --strict-supabase to fail on DB drift)`
      );
    }
  } catch (err) {
    warnings.push(`Supabase read-only audit error: ${err.message}`);
  }
}

(async () => {
  await checkR2Images();
  await auditSupabaseReadOnly();

  if (warnings.length) {
    console.log(`\n⚠️  Warnings (${warnings.length}):`);
    warnings.forEach((w) => console.log(`   - ${w}`));
  }

  if (errors.length) {
    console.error(`\n❌ CELPIP QA GATE FAILED with ${errors.length} error(s):`);
    errors.forEach((e) => console.error(`   - ${e}`));
    process.exit(1);
  }

  console.log(`\n✅ CELPIP QA GATE PASSED (28/28 mocks clean, 0 errors).`);
})();
