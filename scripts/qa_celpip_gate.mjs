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
 *   --json <path>       Write structured JSON report to <path> (alias: --json-out <path>)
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

function resolveJsonOutArg(argv) {
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--json" || arg === "--json-out") {
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(`Missing output path after ${arg}`);
      }
      return path.isAbsolute(next) ? next : path.resolve(APP_ROOT, next);
    }
    if (arg.startsWith("--json=") || arg.startsWith("--json-out=")) {
      const val = arg.slice(arg.indexOf("=") + 1).trim();
      if (!val) throw new Error(`Missing output path for ${arg}`);
      return path.isAbsolute(val) ? val : path.resolve(APP_ROOT, val);
    }
  }
  return null;
}

const JSON_OUT_PATH = resolveJsonOutArg(process.argv);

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
    .replace(/&#0*39;|&apos;|&#x27;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&rsquo;|&#8217;/gi, "'")
    .replace(/&lsquo;|&#8216;/gi, "'")
    .replace(/&rdquo;|&#8221;/gi, '"')
    .replace(/&ldquo;|&#8220;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();

const normOpt = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();

function parseListeningHtml(html) {
  const tabs = html.split(/(?=<div[^>]*class="[^"]*\btab\b[^"]*")/i).slice(1);
  const parts = {
    1: { mainAudios: [], videoUrls: [], questions: [] },
    2: { mainAudios: [], videoUrls: [], questions: [] },
    3: { mainAudios: [], videoUrls: [], questions: [] },
    4: { mainAudios: [], videoUrls: [], questions: [] },
    5: { mainAudios: [], videoUrls: [], questions: [] },
    6: { mainAudios: [], videoUrls: [], questions: [] },
  };
  for (const tab of tabs) {
    const plainHead = stripTags(tab.slice(0, 1200));
    const pm = plainHead.match(/Listening\s+Part\s*([1-6])\b/i);
    if (!pm) continue;
    const pn = parseInt(pm[1], 10);
    const mp3s = [
      ...new Set(
        [...tab.matchAll(/[^"'\s<>]+\.mp3/gi)]
          .map((m) => bn(m[0]))
          .filter((f) => !/^ce_l_ex_/i.test(f))
      ),
    ];
    const mp4s = [...new Set([...tab.matchAll(/[^"'\s<>]+\.mp4/gi)].map((m) => bn(m[0])))];
    for (const v of mp4s) {
      if (!parts[pn].videoUrls.includes(v)) parts[pn].videoUrls.push(v);
    }
    if (pn <= 3) {
      const labelMatches = [...tab.matchAll(/<label[^>]*>([\s\S]*?)<\/label>/gi)];
      if (labelMatches.length >= 3) {
        const opts = [];
        const optImgs = [];
        for (const lm of labelMatches) {
          const inner = lm[1];
          const imgM = inner.match(/<img[^>]+src=["']([^"']+)["']/i);
          if (imgM) optImgs.push(bn(imgM[1]));
          opts.push(stripTags(inner));
        }
        const qAudio = mp3s.find((f) => !/main/i.test(f)) || mp3s[0] || "";
        parts[pn].questions.push({ audio: qAudio, options: opts, optionImages: optImgs });
      } else {
        for (const a of mp3s) {
          if (!parts[pn].mainAudios.includes(a)) parts[pn].mainAudios.push(a);
        }
      }
    } else {
      const selects = [...tab.matchAll(/<select[^>]*>([\s\S]*?)<\/select>/gi)];
      if (selects.length >= 3) {
        for (const sm of selects) {
          const optMatches = [...sm[1].matchAll(/<option[^>]*>([\s\S]*?)<\/option>/gi)]
            .map((om) => stripTags(om[1]))
            .filter((txt) => txt.length > 0 && !/^(?:--|\.\.\.|choose\s+one|select\s+one)/i.test(txt));
          parts[pn].questions.push({ audio: "", options: optMatches, optionImages: [] });
        }
      } else {
        for (const a of mp3s) {
          if (!parts[pn].mainAudios.includes(a)) parts[pn].mainAudios.push(a);
        }
      }
    }
  }
  return parts;
}

const errors = [];
const warnings = [];
const checks = [];
const r2UrlsToCheck = new Set();
const r2SpeakingSceneUrlsToCheck = new Set();
const r2ListeningUrlsToCheck = new Set();
const listeningHtmlCache = {};
const loadedMocks = [];

const WS_LEAK_RE =
  /(?:Show Answer|Saved Words|Click here to view|Start Recording|Stop Recording|Preparation Time\s*\d+|Recording \.\.\.|Reset Test|Answer key|Time remaining:|Word Count)/i;

const wordOverlap = (a, b) => {
  const wa = normOpt(a).split(" ").filter((w) => w.length >= 3);
  const wbSet = new Set(normOpt(b).split(" ").filter((w) => w.length >= 3));
  if (!wa.length) return 0;
  return wa.filter((w) => wbSet.has(w)).length / wa.length;
};

function parseWritingHtmlW1(html) {
  const tabs = html.split(/(?=<div[^>]*class="[^"]*\btab\b[^"]*")/i).slice(1);
  const tab = tabs.find((t) => /Writing\s+Task\s*1\b/i.test(stripTags(t.slice(0, 500))));
  if (!tab) return null;
  const bullets = [...tab.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)]
    .map((m) => stripTags(m[1]))
    .filter((b) => b.length > 5 && !/click on "NEXT"|53 minutes/i.test(b));
  const plain = stripTags(tab).replace(/Click here to view sample responses\.?/gi, "");
  return { bullets, plain };
}

function parseSpeakingHtmlTasks(html) {
  const tabs = html.split(/(?=<div[^>]*class="[^"]*\btab\b[^"]*")/i).slice(1);
  const byTask = {};
  for (const t of tabs) {
    const head = stripTags(t.slice(0, 400));
    const m = head.match(/Speaking\s+Task\s*([1-8])\b/i);
    if (!m) continue;
    const tn = parseInt(m[1], 10);
    if (tn === 5) continue;
    const imgs = [...t.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)]
      .map((im) => bn(im[1]))
      .filter((f) => f && !/logo|icon|video/i.test(f));
    let plain = stripTags(t);
    const nextIdx = plain.indexOf("NEXT ");
    if (nextIdx >= 0) plain = plain.slice(nextIdx + 5);
    const stopIdx = plain.search(/(?:Preparation Time\s*\d+|Start Recording|Show Answer)/i);
    if (stopIdx >= 0) plain = plain.slice(0, stopIdx);
    byTask[tn] = { promptChunk: plain.trim(), images: imgs };
  }
  return byTask;
}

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
  loadedMocks.push({ mnum, setNum, variant, tag, d });

  // Listening invariants + DOM alignment (L1–L6)
  verifyListeningInvariants(d, tag, setNum, variant);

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

  // Writing & Speaking (W1, S1–S4, S6–S8) DOM & Structural invariants
  verifyWritingSpeakingInvariants(d, tag, setNum, variant);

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

function verifyListeningInvariants(d, tag, setNum, variant) {
  const lParts = d.listening || [];
  if (lParts.length !== 6) errors.push(`[L] ${tag}: expected 6 parts, got ${lParts.length}`);

  const lHtmlPath = path.join(HTML_DIR, `set_${String(setNum).padStart(2, "0")}_${variant}_listening.html`);
  let htmlParts = null;
  if (fs.existsSync(lHtmlPath)) {
    htmlParts = parseListeningHtml(fs.readFileSync(lHtmlPath, "utf-8"));
    listeningHtmlCache[`${String(setNum).padStart(2, "0")}_${String(variant).toLowerCase()}`] = htmlParts;
  }

  for (const p of lParts) {
    const pn = p.part_number;
    const items = p.items || [];
    const hp = htmlParts ? htmlParts[pn] : null;
    if (EXPECTED_L[pn] && items.length !== EXPECTED_L[pn]) {
      errors.push(`[L] ${tag} L${pn}: expected ${EXPECTED_L[pn]} items, got ${items.length}`);
    }

    // Collect L4-L6 media URLs for HTTP HEAD 200 reachability
    if (pn === 5 && p.video_url) r2ListeningUrlsToCheck.add(p.video_url);
    if ((pn === 4 || pn === 6) && p.audio_url) r2ListeningUrlsToCheck.add(p.audio_url);

    // Check L4-L6 main media alignment vs fresh_html
    if (hp) {
      if (pn === 5 && hp.videoUrls.length && (!p.video_url || !hp.videoUrls.includes(bn(p.video_url)))) {
        errors.push(`[L-DOM] ${tag} L5: video_url=${bn(p.video_url) || "MISSING"} vs HTML=${JSON.stringify(hp.videoUrls)}`);
      }
      if ((pn === 4 || pn === 6) && hp.mainAudios.length && bn(p.audio_url) !== hp.mainAudios[0]) {
        errors.push(`[L-DOM] ${tag} L${pn}: audio_url=${bn(p.audio_url) || "MISSING"} vs HTML=${hp.mainAudios[0]}`);
      }
    }

    const seenQAudios = new Map();
    let prevSegIdx = -1;
    items.forEach((it, idx) => {
      const qNum = it.number || idx + 1;
      if (it.correct_index === null || it.correct_index === undefined) {
        errors.push(`[L] ${tag} L${pn} Q${qNum}: correct_index is null`);
      }
      const opts = it.options || [];
      if (opts.length < 3) {
        errors.push(`[L] ${tag} L${pn} Q${qNum}: options.length < 3`);
      }
      if ([4, 5, 6].includes(pn) && (!it.prompt || PLACEHOLDER_RE.test(String(it.prompt)))) {
        errors.push(`[L] ${tag} L${pn} Q${qNum}: placeholder prompt ${JSON.stringify(it.prompt)}`);
      }

      // Check for numbered backfill prefixes ("1) ...") and placeholder "Option N" on text-only items
      const optImgs = (it.option_images || []).filter(Boolean);
      if (opts.some((o) => /^\s*[1-4]\)\s+/.test(String(o)))) {
        errors.push(`[L-OPT] ${tag} L${pn} Q${qNum}: numbered backfill prefix in options`);
      }
      if (optImgs.length < 3 && opts.some((o) => /^\s*Option\s+[1-4A-D]\s*$/i.test(String(o)))) {
        errors.push(`[L-OPT] ${tag} L${pn} Q${qNum}: placeholder "Option N" without option_images`);
      }

      if (pn === 1 && typeof it.segment_index === "number") {
        if (it.segment_index < prevSegIdx) {
          errors.push(`[L-SEG] ${tag} L1 Q${qNum}: non-monotonic segment_index ${it.segment_index} after ${prevSegIdx}`);
        }
        prevSegIdx = it.segment_index;
      }

      if (pn <= 3) {
        const qUrl = String(it.question_audio_url || it.audio_url || "").trim();
        const qBase = bn(qUrl);
        if (!qUrl) {
          errors.push(`[L-AUDIO] ${tag} L${pn} Q${qNum}: missing question_audio_url${hp?.questions[idx]?.audio ? ` (HTML=${hp.questions[idx].audio})` : ""}`);
        } else {
          r2ListeningUrlsToCheck.add(qUrl);
          if (seenQAudios.has(qBase)) {
            errors.push(`[L-AUDIO-DUP] ${tag} L${pn} Q${qNum}: duplicate audio ${qBase} (same as Q${seenQAudios.get(qBase)})`);
          } else {
            seenQAudios.set(qBase, qNum);
          }
          if (hp?.questions[idx]?.audio && qBase !== hp.questions[idx].audio) {
            errors.push(`[L-AUDIO-DOM] ${tag} L${pn} Q${qNum}: JSON=${qBase} vs HTML=${hp.questions[idx].audio}`);
          }
        }
        if (hp?.questions[idx]) {
          const hImgs = hp.questions[idx].optionImages || [];
          const jImgs = optImgs.map(bn);
          if (hImgs.length > 0 && (jImgs.length !== hImgs.length || jImgs.some((im, k) => im !== hImgs[k]))) {
            errors.push(`[L-IMG-DOM] ${tag} L${pn} Q${qNum}: option_images mismatch vs HTML`);
          }
        }
      }

      if (hp?.questions[idx]) {
        const hOpts = (hp.questions[idx].options || []).map(normOpt);
        const jOpts = opts.map(normOpt);
        const isImgOnly = (hp.questions[idx].optionImages || []).length >= 3 && hOpts.every((x) => !x);
        if (!isImgOnly) {
          if (jOpts.length !== hOpts.length) {
            errors.push(`[L-OPT-DOM] ${tag} L${pn} Q${qNum}: option count JSON=${jOpts.length} vs HTML=${hOpts.length}`);
          } else {
            let diffs = 0;
            for (let oi = 0; oi < hOpts.length; oi++) if (jOpts[oi] !== hOpts[oi]) diffs++;
            if (diffs >= 2) {
              errors.push(`[L-OPT-DOM] ${tag} L${pn} Q${qNum}: options mismatch vs HTML (${diffs}/${hOpts.length} differ)`);
            }
          }
        }
      }
    });
  }
}

function verifyWritingSpeakingInvariants(d, tag, setNum, variant) {
  // W1 invariants
  const w1 = (d.writing || []).find((t) => t.task_number === 1);
  if (!w1) {
    errors.push(`[W1] ${tag}: missing Writing Task 1`);
  } else {
    const pt = String(w1.prompt_text || "").trim();
    const bullets = Array.isArray(w1.email_bullets) ? w1.email_bullets : [];
    const tone = String(w1.email_tone || "").trim().toLowerCase();
    const recip = String(w1.email_recipient || "").trim();
    if (pt.length < 80) errors.push(`[W1] ${tag}: short prompt_text (len=${pt.length})`);
    if (WS_LEAK_RE.test(pt)) errors.push(`[W1] ${tag}: leaked UI text in prompt_text`);
    if (bullets.length < 3 || bullets.length > 4) {
      errors.push(`[W1] ${tag}: email_bullets.length=${bullets.length} (expected 3..4)`);
    }
    if (!recip) errors.push(`[W1] ${tag}: missing email_recipient`);
    if (!["formal", "semi-formal", "informal"].includes(tone)) {
      errors.push(`[W1] ${tag}: invalid email_tone=${JSON.stringify(w1.email_tone)}`);
    }

    const wHtmlPath = path.join(HTML_DIR, `set_${String(setNum).padStart(2, "0")}_${variant}_writing.html`);
    if (fs.existsSync(wHtmlPath)) {
      const hw = parseWritingHtmlW1(fs.readFileSync(wHtmlPath, "utf-8"));
      if (!hw) {
        errors.push(`[W1-DOM] ${tag}: failed to parse W1 tab in fresh_html`);
      } else {
        const ov = wordOverlap(pt, hw.plain);
        if (ov < 0.9) {
          errors.push(`[W1-DOM] ${tag}: prompt overlap=${Math.round(ov * 100)}% (<90%) vs fresh_html`);
        }
        if (bullets.length !== hw.bullets.length) {
          errors.push(`[W1-DOM] ${tag}: bullet count JSON=${bullets.length} vs HTML=${hw.bullets.length}`);
        } else {
          bullets.forEach((b, bi) => {
            if (wordOverlap(b, hw.bullets[bi]) < 0.9) {
              errors.push(`[W1-DOM] ${tag}: bullet[${bi}] mismatch vs fresh_html`);
            }
          });
        }
      }
    }
  }

  // S1–S4, S6–S8 invariants
  const sHtmlPath = path.join(HTML_DIR, `set_${String(setNum).padStart(2, "0")}_${variant}_speaking.html`);
  const sHtmlParsed = fs.existsSync(sHtmlPath)
    ? parseSpeakingHtmlTasks(fs.readFileSync(sHtmlPath, "utf-8"))
    : null;

  for (const tn of [1, 2, 3, 4, 6, 7, 8]) {
    const task = (d.speaking || []).find((t) => t.task_number === tn);
    if (!task) {
      errors.push(`[S${tn}] ${tag}: missing Speaking Task ${tn}`);
      continue;
    }
    const pt = String(task.prompt_text || "").trim();
    const minLen = tn === 4 ? 30 : 45;
    if (pt.length < minLen) errors.push(`[S${tn}] ${tag}: short prompt_text (len=${pt.length})`);
    if (WS_LEAK_RE.test(pt)) errors.push(`[S${tn}] ${tag}: leaked UI text in prompt_text`);

    if (tn === 6) {
      if (!/choose\s+one/i.test(pt) || !/\beither\b/i.test(pt) || !/\bor\b/i.test(pt)) {
        errors.push(`[S6] ${tag}: missing "Choose ONE / EITHER / OR" structure`);
      }
    }

    const isImgTask = [3, 4, 8].includes(tn);
    const imgUrl = String(task.image_url || "").trim();
    if (isImgTask) {
      if (!imgUrl) {
        errors.push(`[S${tn}] ${tag}: missing image_url`);
      } else {
        r2SpeakingSceneUrlsToCheck.add(imgUrl);
      }
    }

    if (sHtmlParsed && sHtmlParsed[tn]) {
      const hs = sHtmlParsed[tn];
      const ov = wordOverlap(pt, hs.promptChunk);
      if (ov < 0.85) {
        errors.push(`[S${tn}-DOM] ${tag}: prompt overlap=${Math.round(ov * 100)}% (<85%) vs fresh_html`);
      }
      if (isImgTask && hs.images[0] && bn(imgUrl) !== hs.images[0]) {
        errors.push(`[S${tn}-DOM] ${tag}: image_url=${bn(imgUrl)} vs HTML=${hs.images[0]}`);
      }
    }
  }
}

// 2. HTTP HEAD 200 verification on S5 R2 images + S3/S4/S8 R2 images + L1–L6 R2 audio/video URLs
async function checkR2Images() {
  if (SKIP_NETWORK) {
    console.log("ℹ️  Skipping R2 HTTP HEAD checks (--skip-network).");
    checks.push({
      name: "r2_media_http",
      status: "skipped",
      details: {
        reason: "--skip-network",
        queued_urls: {
          s5_images: r2UrlsToCheck.size,
          speaking_scene_images: r2SpeakingSceneUrlsToCheck.size,
          listening_media: r2ListeningUrlsToCheck.size,
        },
      },
    });
    return;
  }
  const errBefore = errors.length;
  async function verifyBatch(urlSet, label) {
    const urls = [...urlSet];
    let okCount = 0;
    const batchSize = 8;
    for (let i = 0; i < urls.length; i += batchSize) {
      const batch = urls.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (u) => {
          try {
            let res = await fetch(u, { method: "HEAD" });
            for (let attempt = 1; attempt <= 3 && (res.status === 429 || res.status >= 500); attempt++) {
              await new Promise((r) => setTimeout(r, 800 * attempt));
              res = await fetch(u, { method: "HEAD" });
            }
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
      if (i + batchSize < urls.length) {
        await new Promise((r) => setTimeout(r, 80));
      }
    }
    console.log(`✅ ${label} HTTP HEAD 200 verified: ${okCount}/${urls.length}`);
    return { ok: okCount, total: urls.length };
  }
  const s5Res = await verifyBatch(r2UrlsToCheck, "R2 S5 image");
  const spRes = await verifyBatch(r2SpeakingSceneUrlsToCheck, "R2 Speaking S3/S4/S8 image");
  const liRes = await verifyBatch(r2ListeningUrlsToCheck, "R2 Listening L1–L6 media");
  const newErrors = errors.length - errBefore;
  checks.push({
    name: "r2_media_http",
    status: newErrors === 0 ? "passed" : "failed",
    error_count: newErrors,
    details: {
      s5_images: s5Res,
      speaking_scene_images: spRes,
      listening_media: liRes,
    },
  });
}

// 4. Read-only Supabase audit (never mutates DB!)
async function auditSupabaseReadOnly() {
  const envPath = path.join(APP_ROOT, ".env.local");
  if (!fs.existsSync(envPath)) {
    warnings.push("Supabase read-only audit skipped (.env.local not found).");
    checks.push({
      name: "supabase_readonly_audit",
      status: "skipped",
      details: { reason: ".env.local not found" },
    });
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
    checks.push({
      name: "supabase_readonly_audit",
      status: "skipped",
      details: { reason: "credentials missing" },
    });
    return;
  }

  try {
    const headers = { apikey: key, Authorization: `Bearer ${key}` };
    const liveFilter = "or=(status.is.null,status.eq.published)";
    const [
      l1Res, l2Res, l3Res, l4Res, l5Res, l6Res,
      r1Res, r2Res, r3Res, r4Res,
      w1Res, w2Res,
      s1Res, s2Res, s3Res, s4Res, s5Res, s6Res, s7Res, s8Res,
    ] = await Promise.all([
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_l1&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_l2&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_l3&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_l4&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_l5&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_l6&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_r1&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_r2&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_r3&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_r4&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_w1&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_w2&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_s1&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_s2&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_s3&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_s4&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_s5&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_s6&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_s7&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
      fetch(`${url}/rest/v1/exam_questions?exam_type=eq.celpip&task_code=eq.celpip_s8&${liveFilter}&select=id,title,status,content&limit=200`, { headers }),
    ]);

    const lRowsByPart = [
      [1, l1Res.ok ? await l1Res.json() : []],
      [2, l2Res.ok ? await l2Res.json() : []],
      [3, l3Res.ok ? await l3Res.json() : []],
      [4, l4Res.ok ? await l4Res.json() : []],
      [5, l5Res.ok ? await l5Res.json() : []],
      [6, l6Res.ok ? await l6Res.json() : []],
    ];
    const r1Rows = r1Res.ok ? await r1Res.json() : [];
    const r2Rows = r2Res.ok ? await r2Res.json() : [];
    const r3Rows = r3Res.ok ? await r3Res.json() : [];
    const r4Rows = r4Res.ok ? await r4Res.json() : [];
    const w1Rows = w1Res.ok ? await w1Res.json() : [];
    const w2Rows = w2Res.ok ? await w2Res.json() : [];
    const sRowsByTask = {
      1: s1Res.ok ? await s1Res.json() : [],
      2: s2Res.ok ? await s2Res.json() : [],
      3: s3Res.ok ? await s3Res.json() : [],
      4: s4Res.ok ? await s4Res.json() : [],
      6: s6Res.ok ? await s6Res.json() : [],
      7: s7Res.ok ? await s7Res.json() : [],
      8: s8Res.ok ? await s8Res.json() : [],
    };
    const s5Rows = s5Res.ok ? await s5Res.json() : [];

    const sbListening = [];
    let totalLRows = 0;
    for (const [pn, rows] of lRowsByPart) {
      totalLRows += rows.length;
      for (const r of rows) {
        const items = r.content?.mcq_items || r.content?.items || [];
        const sm = String(r.id).match(/(?:set_|s)(\d{2})_([ab])\b/i);
        const hp = sm ? listeningHtmlCache[`${sm[1]}_${sm[2].toLowerCase()}`]?.[pn] : null;
        if (items.length !== EXPECTED_L[pn]) {
          sbListening.push(`celpip_l${pn}/${r.id}: count=${items.length} (expected ${EXPECTED_L[pn]})`);
        }
        const seenA = new Map();
        items.forEach((it, idx) => {
          const opts = it.options || [];
          const optImgs = (it.option_images || []).filter(Boolean);
          if (opts.some((o) => /^\s*[1-4]\)\s+/.test(String(o)))) {
            sbListening.push(`celpip_l${pn}/${r.id} Q${idx + 1}: numbered backfill prefix`);
          }
          if (optImgs.length < 3 && opts.some((o) => /^\s*Option\s+[1-4A-D]\s*$/i.test(String(o)))) {
            sbListening.push(`celpip_l${pn}/${r.id} Q${idx + 1}: placeholder Option N`);
          }
          if (pn <= 3) {
            const qBase = bn(it.question_audio_url || it.audio_url);
            if (!qBase) {
              sbListening.push(`celpip_l${pn}/${r.id} Q${idx + 1}: missing question_audio_url${hp?.questions[idx]?.audio ? ` (HTML=${hp.questions[idx].audio})` : ""}`);
            } else {
              if (seenA.has(qBase)) {
                sbListening.push(`celpip_l${pn}/${r.id} Q${idx + 1}: dup audio ${qBase}`);
              } else {
                seenA.set(qBase, idx + 1);
              }
              if (hp?.questions[idx]?.audio && qBase !== hp.questions[idx].audio) {
                sbListening.push(`celpip_l${pn}/${r.id} Q${idx + 1}: audio=${qBase} vs HTML=${hp.questions[idx].audio}`);
              }
            }
          }
          if (hp?.questions[idx]) {
            const hOpts = (hp.questions[idx].options || []).map(normOpt);
            const sOpts = opts.map(normOpt);
            const isImgOnly = (hp.questions[idx].optionImages || []).length >= 3 && hOpts.every((x) => !x);
            if (!isImgOnly && hOpts.length === sOpts.length) {
              let diffs = 0;
              for (let oi = 0; oi < hOpts.length; oi++) if (hOpts[oi] !== sOpts[oi]) diffs++;
              if (diffs >= 2) {
                sbListening.push(`celpip_l${pn}/${r.id} Q${idx + 1}: options mismatch vs HTML (${diffs}/${hOpts.length})`);
              }
            }
          }
        });
      }
    }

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

    // Match official mock W1 & S1–S4/S6–S8 tasks against live Supabase rows
    function matchOfficialRow(rows, jsonTask, setNum, variant, isImgTask) {
      const jImg = bn(jsonTask.image_url);
      if (isImgTask && jImg) {
        const byPack = rows.find((r) => {
          const u = String(r.content?.image_url || "").toLowerCase();
          return u.includes(`/pack/${setNum}/${String(variant).toLowerCase()}/`) && bn(u) === jImg;
        });
        if (byPack) return byPack;
      }
      const byMeta = rows.find((r) => {
        const cm = r.content?.crawler_meta || {};
        return Number(cm.set_number || cm.set) === Number(setNum) && String(cm.variant || "").toUpperCase() === String(variant).toUpperCase();
      });
      if (byMeta) return byMeta;
      const jp = String(jsonTask.prompt_text || "");
      let best = null;
      let bestScore = 0;
      for (const r of rows) {
        const rp = String(r.content?.prompt_text || "");
        if (!rp) continue;
        const sc = Math.min(wordOverlap(jp, rp), wordOverlap(rp, jp));
        if (sc > bestScore) {
          bestScore = sc;
          best = r;
        }
      }
      return bestScore >= 0.78 ? best : null;
    }

    const sbW1 = [];
    const sbSpeakingOther = [];
    for (const { setNum, variant, tag, d } of loadedMocks) {
      const w1 = (d.writing || []).find((t) => t.task_number === 1);
      if (w1) {
        const row = matchOfficialRow(w1Rows, w1, setNum, variant, false);
        if (!row) {
          sbW1.push(`${tag}: no matching published row in celpip_w1`);
        } else {
          const sc = row.content || {};
          const sbB = Array.isArray(sc.email_bullets) ? sc.email_bullets : [];
          const jB = Array.isArray(w1.email_bullets) ? w1.email_bullets : [];
          if (!String(sc.email_recipient || "").trim()) sbW1.push(`${row.id}: missing email_recipient`);
          if (!String(sc.email_tone || "").trim()) sbW1.push(`${row.id}: missing email_tone`);
          if (sbB.length !== jB.length || jB.some((b, i) => normOpt(b) !== normOpt(sbB[i]))) {
            sbW1.push(`${row.id}: email_bullets mismatch vs ${tag}`);
          }
          if (WS_LEAK_RE.test(String(sc.prompt_text || ""))) sbW1.push(`${row.id}: leaked UI text`);
        }
      }
      for (const tn of [1, 2, 3, 4, 6, 7, 8]) {
        const st = (d.speaking || []).find((t) => t.task_number === tn);
        if (!st) continue;
        const isImg = [3, 4, 8].includes(tn);
        const row = matchOfficialRow(sRowsByTask[tn] || [], st, setNum, variant, isImg);
        if (!row) {
          sbSpeakingOther.push(`celpip_s${tn}/${tag}: no matching published row`);
        } else {
          const sc = row.content || {};
          if (WS_LEAK_RE.test(String(sc.prompt_text || ""))) {
            sbSpeakingOther.push(`celpip_s${tn}/${row.id}: leaked UI text`);
          }
          if (isImg) {
            const sbImg = String(sc.image_url || "").trim();
            if (!sbImg || bn(sbImg) !== bn(st.image_url)) {
              sbSpeakingOther.push(`celpip_s${tn}/${row.id}: image_url=${bn(sbImg) || "MISSING"} vs ${bn(st.image_url)}`);
            }
          }
        }
      }
    }

    const totalSOtherRows = Object.values(sRowsByTask).reduce((acc, arr) => acc + arr.length, 0);
    console.log(`\n📊 Supabase Read-Only Audit Summary (DRY-RUN / NO WRITES):`);
    console.log(`   - celpip_l1..l6 rows/items with audio/DOM issues:   ${sbListening.length} issue(s) across ${totalLRows} rows`);
    console.log(`   - celpip_r1/r2/r4 rows with duplicated cloze intro: ${sbCloze.length}/${r1Rows.length + r2Rows.length + r4Rows.length}`);
    console.log(`   - celpip_r3 rows with Statement placeholders:       ${sbR3.length}/${r3Rows.length}`);
    console.log(`   - celpip_w1 official mocks with metadata/DOM drift: ${sbW1.length}/28 (${w1Rows.length} live rows)`);
    console.log(`   - celpip_w2 rows missing survey_options:            ${sbW2.length}/${w2Rows.length}`);
    console.log(`   - celpip_s1..s4,s6..s8 official mocks with issues:  ${sbSpeakingOther.length}/196 (${totalSOtherRows} live rows)`);
    console.log(`   - celpip_s5 rows with leak/dup-bullet/dup-price:    ${sbS5.length}/${s5Rows.length}`);

    const sbDriftTotal =
      sbListening.length +
      sbCloze.length +
      sbR3.length +
      sbW1.length +
      sbW2.length +
      sbSpeakingOther.length +
      sbS5.length;

    checks.push({
      name: "supabase_readonly_audit",
      status: sbDriftTotal === 0 ? "passed" : STRICT_SUPABASE ? "failed" : "warning",
      strict: STRICT_SUPABASE,
      issue_count: sbDriftTotal,
      details: {
        listening_issues: sbListening.length,
        listening_rows: totalLRows,
        cloze_intro_issues: sbCloze.length,
        r3_placeholder_issues: sbR3.length,
        w1_drift_issues: sbW1.length,
        w2_missing_options: sbW2.length,
        speaking_other_issues: sbSpeakingOther.length,
        s5_issues: sbS5.length,
      },
    });

    if (STRICT_SUPABASE) {
      sbListening.forEach((x) => errors.push(`[SUPABASE-L] ${x}`));
      sbCloze.forEach((x) => errors.push(`[SUPABASE-CLOZE-INTRO] ${x}`));
      sbR3.forEach((x) => errors.push(`[SUPABASE-R3] ${x}`));
      sbW1.forEach((x) => errors.push(`[SUPABASE-W1] ${x}`));
      sbW2.forEach((x) => errors.push(`[SUPABASE-W2] ${x}`));
      sbSpeakingOther.forEach((x) => errors.push(`[SUPABASE-S] ${x}`));
      sbS5.forEach((x) => errors.push(`[SUPABASE-S5] ${x}`));
    } else if (sbDriftTotal > 0) {
      warnings.push(
        `Supabase pending sync (read-only): L=${sbListening.length}, ClozeIntro=${sbCloze.length}, R3=${sbR3.length}, W1=${sbW1.length}, W2=${sbW2.length}, S=${sbSpeakingOther.length}, S5=${sbS5.length} (pass --strict-supabase to fail on DB drift)`
      );
    }
  } catch (err) {
    warnings.push(`Supabase read-only audit error: ${err.message}`);
    checks.push({
      name: "supabase_readonly_audit",
      status: "warning",
      details: { error: err.message },
    });
  }
}

(async () => {
  const localMockErrorCount = errors.length;
  checks.push({
    name: "local_mocks_structural_and_dom",
    status: localMockErrorCount === 0 ? "passed" : "failed",
    error_count: localMockErrorCount,
    details: {
      mocks_checked: loadedMocks.length,
      expected_mocks: 28,
    },
  });

  await checkR2Images();
  await auditSupabaseReadOnly();

  if (JSON_OUT_PATH) {
    const report = {
      exam_type: "celpip",
      generated_at: new Date().toISOString(),
      ok: errors.length === 0,
      error_count: errors.length,
      warning_count: warnings.length,
      checks,
      warnings,
      errors,
    };
    fs.mkdirSync(path.dirname(JSON_OUT_PATH), { recursive: true });
    fs.writeFileSync(JSON_OUT_PATH, JSON.stringify(report, null, 2) + "\n", "utf-8");
    console.log(`\n📝 Structured JSON report written to: ${JSON_OUT_PATH}`);
  }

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
