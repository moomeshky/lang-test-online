import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { loadW1Curation, parseCleanW1Prompt } from "./lib/celpipW1Parser.mjs";
import { parseCleanW2Prompt } from "./lib/celpipW2Parser.mjs";
import { buildListeningSetsFromCrawler } from "./lib/celpipListeningParser.mjs";
import { parseReadingPartRow } from "./lib/celpipReadingParser.mjs";

const APP_ROOT = process.cwd();
const CRAWLER_DB_PATH = process.env.PTE_CRAWLER_DB || "D:\\AntiGravProj\\pteCrawler\\data\\pte_core.db";
const S5_ENRICHED_PATH = path.join(APP_ROOT, "data", "celpip_s5_enriched.json");
const GENERATED_TITLES_PATH = path.join(APP_ROOT, "data", "celpip_generated_titles.json");
const OUT_DIR = path.join(APP_ROOT, "data", "celpip-mocks");

function loadJsonSafe(fp) {
  try {
    if (fs.existsSync(fp)) return JSON.parse(fs.readFileSync(fp, "utf-8"));
  } catch {
    // ignore
  }
  return {};
}

function safeJsonParse(raw) {
  if (!raw || typeof raw !== "string") return null;
  const t = raw.trim();
  if (!t) return null;
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
}

function cleanText(s) {
  return String(s || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseReadingPart(row) {
  const partNum = parseInt(row.section.replace(/\D/g, ""), 10);
  const titleMap = {
    1: "Part 1: Reading Correspondence",
    2: "Part 2: Reading to Apply a Diagram",
    3: "Part 3: Reading for Information",
    4: "Part 4: Reading for Viewpoints",
  };
  const durMap = { 1: 660, 2: 540, 3: 600, 4: 780 };

  const optsArr = safeJsonParse(row.options_json) || [];
  const raw = cleanText(row.prompt_text || "");
  const showIdx = raw.search(/\bShow Answer\b/i);

  let passageText = showIdx >= 0 ? raw.slice(0, showIdx).trim() : "";
  const afterShow = showIdx >= 0 ? raw.slice(showIdx + "Show Answer".length).trim() : raw;
  let secondaryPassage = "";

  // Clean secondary blank-completion email/comment block if present
  // Part 2 has NO text before Show Answer (the diagram image is left side, email with blanks is right/secondary!)
  if (partNum === 2) {
    const emailStart = afterShow.search(/\bSubject:|\bTo:|\bFrom:|\bHi\s+[A-Z]|\bDear\s+/i);
    if (emailStart >= 0) {
      // Extract up to "Using the drop-down menu" or Q6
      const endOfEmail = afterShow.search(/(?:\bUsing the drop-down menu|\b6\s*\.)/i);
      const emailChunk = endOfEmail > emailStart ? afterShow.slice(emailStart, endOfEmail) : afterShow.slice(emailStart);
      secondaryPassage = emailChunk
        .replace(/\bThe correct option is:\s*\d+/gi, "")
        .replace(/\s+/g, " ")
        .trim();
    }
  } else if (partNum === 1 || partNum === 4) {
    const respMatch = afterShow.match(
      /((?:Here is a response to the message|The following is a comment|Complete the response by filling in the blanks)[\s\S]*?)(?=(?:Using the drop-down menu|$))/i
    );
    if (respMatch) {
      // Trim only up to the end if it spans until the end
      const rawSec = respMatch[1]
        .replace(/\bThe correct option is:\s*\d+/gi, "")
        .replace(/\s+/g, " ")
        .trim();
      if (rawSec.length >= 40) secondaryPassage = rawSec;
    }
  }

  // Format Reading Part 3 paragraphs nicely onto separate lines
  if (partNum === 3 && passageText) {
    passageText = passageText
      .replace(/^Read the following message\.\s*/i, "")
      .replace(/\s+([B-E]\.\s)/g, "\n\n$1")
      .trim();
  }

  // Extract each sub-question cleanly using options_json
  const items = [];
  if (partNum === 3) {
    // Part 3 format: "A B C D E - 1. Statement ... The correct option is: B"
    const cleanAfter = afterShow
      .replace(/^Decide which paragraph[\s\S]*?paragraphs\.\s*/i, "")
      .trim();
    const stmtRegex = /A\s+B\s+C\s+D\s+E\s*[-–]?\s*(\d+)\.\s*([\s\S]*?)(?=(?:A\s+B\s+C\s+D(?:\s+E)?\s*[-–]?\s*(?:\d+\.|$))|$)/gi;
    const byNum = new Map();
    let m;
    while ((m = stmtRegex.exec(cleanAfter)) !== null) {
      const qNum = parseInt(m[1], 10);
      const body = m[2];
      const ansM = body.match(/The correct option is:\s*([A-E])\b/i);
      const stem = body
        .replace(/The correct option is:[\s\S]*$/i, "")
        .replace(/\s+/g, " ")
        .trim();
      const letterIdx = ansM ? ["A", "B", "C", "D", "E"].indexOf(ansM[1].toUpperCase()) : -1;
      byNum.set(qNum, {
        stem,
        correctIndex: letterIdx >= 0 ? letterIdx : null,
      });
    }

    for (let i = 0; i < optsArr.length; i++) {
      const qNum = optsArr[i]?.question || i + 1;
      const choices = Array.isArray(optsArr[i]?.choices)
        ? optsArr[i].choices.map((c) => cleanText(c))
        : ["A", "B", "C", "D", "E"];
      const parsed = byNum.get(qNum);
      items.push({
        id: `r3-q${qNum}`,
        number: qNum,
        prompt: parsed?.stem || `Statement ${qNum} (Match to Paragraph A–E)`,
        options: choices,
        correct_index: parsed ? parsed.correctIndex : null,
      });
    }
  } else {
    // Parts 1, 2, 4: Extract each numbered question block "n. ... The correct option is: k"
    // Strip instructional preambles cleanly
    let work = afterShow
      .replace(/^(?:Read the following[\s\S]*?\(🔽\)\.|Using the drop-down menu\s*\(🔽\),?\s*choose the best option[\s\S]*?(?=\b1\.))/i, "")
      .trim();

    // Tokenize numbered blocks matching 1. .. N.
    for (let i = 0; i < optsArr.length; i++) {
      const qNum = optsArr[i]?.question || i + 1;
      const choices = Array.isArray(optsArr[i]?.choices)
        ? optsArr[i].choices.map((c) => cleanText(c))
        : [];

      const nextNum = i + 1 < optsArr.length ? (optsArr[i + 1]?.question || i + 2) : null;
      const blockRe = nextNum
        ? new RegExp(`(?:^|\\s)${qNum}\\.\\s*([\\s\\S]*?)(?=(?:\\b${nextNum}\\.\\s))`, "i")
        : new RegExp(`(?:^|\\s)${qNum}\\.\\s*([\\s\\S]*)$`, "i");
      const m = work.match(blockRe);
      let stem = `Question ${qNum}`;
      let correctIndex = null;

      if (m) {
        let block = m[1].trim();
        const ansM = block.match(/The correct option is:\s*(\d+)/i);
        if (ansM) {
          const parsedIdx = parseInt(ansM[1], 10) - 1;
          if (parsedIdx >= 0 && parsedIdx < choices.length) {
            correctIndex = parsedIdx;
          }
          block = block.slice(0, ansM.index).trim();
        } else {
          // Strip trailing incomplete "The correct option..." if cut at 3500
          block = block.replace(/The correct option[\s\S]*$/i, "").trim();
        }

        // Remove inline choices list from the end of block so stem stays clean!
        if (choices.length > 0) {
          const joinedChoicesRe = new RegExp(
            choices.map((c) => escapeRegExp(c)).join("\\s+") + "\\s*$",
            "i"
          );
          if (joinedChoicesRe.test(block)) {
            block = block.replace(joinedChoicesRe, "").trim();
          } else {
            // Fallback: strip from first choice if choices appear consecutively
            const firstCIdx = block.indexOf(choices[0]);
            if (firstCIdx >= 0) {
              block = block.slice(0, firstCIdx).trim();
            }
          }
        }

        // Keep readable stem (especially for blanks, add _____ if ends mid-clause)
        block = block
          .replace(/Here is a response to the message[\s\S]*?(?=[A-Z]|$)/i, "")
          .replace(/Using the drop-down menu[\s\S]*?\.$/i, "")
          .replace(/\s+/g, " ")
          .trim();

        if (block.length >= 4 && !/^\.{2,}$/.test(block)) {
          stem = block;
        } else {
          stem = `Blank #${qNum} — Choose the best word or phrase to complete this sentence.`;
        }
      }

      // Clean any leaked HTML/marker
      stem = stem.replace(/\bShow Answer\b|\bThe correct option is:.*$/gi, "").trim();

      items.push({
        id: `r${partNum}-q${qNum}`,
        number: qNum,
        prompt: stem || `Question ${qNum}`,
        options: choices,
        correct_index: correctIndex,
      });
    }
  }

  // Clean passageText for Part 2 diagram intro if empty
  if (partNum === 2 && !passageText) {
    passageText = "Examine the diagram / schedule carefully and complete the email and comprehension questions.";
  }

  return {
    part_number: partNum,
    section: row.section,
    title: titleMap[partNum] || `Reading Part ${partNum}`,
    duration_seconds: durMap[partNum] || 600,
    passage_text: passageText.replace(/\bShow Answer\b|\bThe correct option is:.*$/gi, "").trim(),
    ...(secondaryPassage ? { secondary_passage: secondaryPassage } : {}),
    ...(row.image_source_url ? { image_url: row.image_source_url.trim() } : {}),
    items,
  };
}

function cleanFallbackW1Prompt(rawText) {
  let s = String(rawText || "").trim();
  if (/<ul\b/i.test(s)) {
    const bullets = [...s.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)]
      .map((m) => cleanText(m[1]).replace(/^[•\-–*]+\s*/, ""))
      .filter(Boolean);
    const ulIdx = s.search(/<ul\b/i);
    const beforeUl = s.slice(0, ulIdx);
    const head = beforeUl.slice(0, 40).trim();
    const dupIdx = beforeUl.indexOf(head, 30);
    const bodyRaw = dupIdx >= 0 ? beforeUl.slice(dupIdx) : beforeUl.slice(0, beforeUl.search(/<\/?br/i));
    const prompt_text = bodyRaw
      .split(/(?:<\/?br\s*\/?>\s*)+/i)
      .map((p) => cleanText(p))
      .filter(Boolean)
      .join("\n\n");
    return { prompt_text, email_bullets: bullets };
  }
  return { prompt_text: cleanText(s), email_bullets: [] };
}

function parseWritingTask1(row, w1Curation) {
  const cur = w1Curation[String(row.id)];
  let parsed;
  try {
    parsed = parseCleanW1Prompt(row.prompt_text, row.id);
  } catch {
    parsed = cleanFallbackW1Prompt(row.prompt_text);
  }
  const ans = safeJsonParse(row.answer_key_json);
  const tone =
    cur?.email_tone ||
    (/\b(neighbour|friend|co-worker|cousin|uncle|grandparents|this student)\b/i.test(parsed.prompt_text)
      ? "informal"
      : "formal");

  return {
    task_number: 1,
    section: "celpip_w_task1",
    title: "Task 1: Writing an Email",
    duration_seconds: 1620,
    min_words: 150,
    max_words: 200,
    prompt_text: parsed.prompt_text,
    email_bullets: parsed.email_bullets,
    email_tone: tone,
    ...(cur?.email_recipient ? { email_recipient: cur.email_recipient } : {}),
    ...(typeof ans === "string" && ans.trim().length > 40 ? { sample_answer: ans.trim() } : {}),
  };
}

function parseWritingTask2(row) {
  let parsed = null;
  try {
    parsed = parseCleanW2Prompt(row.prompt_text, row.id);
  } catch {
    parsed = null;
  }
  const ans = safeJsonParse(row.answer_key_json);
  const fallbackPrompt = cleanText(row.prompt_text || "")
    .replace(/\s*\*NOTE:[\s\S]*$/i, "")
    .replace(/\s*Words:\s*$/i, "")
    .trim();

  return {
    task_number: 2,
    section: "celpip_w_task2",
    title: "Task 2: Responding to Survey Questions",
    duration_seconds: 1560,
    min_words: 150,
    max_words: 200,
    prompt_text: parsed?.prompt_text || fallbackPrompt,
    ...(parsed?.survey_options ? { option_a: parsed.survey_options[0], option_b: parsed.survey_options[1] } : {}),
    ...(typeof ans === "string" && ans.trim().length > 40 ? { sample_answer: ans.trim() } : {}),
  };
}

const SPEAKING_SPECS = {
  1: { title: "Task 1: Giving Advice", prep: 30, dur: 90 },
  2: { title: "Task 2: Talking about a Personal Experience", prep: 30, dur: 60 },
  3: { title: "Task 3: Describing a Scene", prep: 30, dur: 60 },
  4: { title: "Task 4: Making Predictions", prep: 30, dur: 60 },
  5: { title: "Task 5: Comparing and Persuading", prep: 60, dur: 60 },
  6: { title: "Task 6: Dealing with a Difficult Situation", prep: 60, dur: 60 },
  7: { title: "Task 7: Expressing Opinions", prep: 30, dur: 90 },
  8: { title: "Task 8: Describing an Unusual Situation", prep: 30, dur: 60 },
};

function parseSpeakingTasks(rows, s5Enriched) {
  const byNum = new Map();
  for (const r of rows) {
    const n = parseInt(r.section.replace(/\D/g, ""), 10);
    if (!n || n < 1 || n > 8) continue;
    if (n === 5) {
      // Prefer Step 1 row (CE_S_compare_1.jpg or 3.jpg, longest prompt)
      const img = (r.image_source_url || "").trim();
      const isStep1 = /\/(?:CE_S_compare_1\.jpg|3\.jpg)$/i.test(img);
      const prev = byNum.get(5);
      if (!prev || (isStep1 && !prev._isStep1) || (isStep1 === prev._isStep1 && (r.prompt_text || "").length > (prev.prompt_text || "").length)) {
        byNum.set(5, { ...r, _isStep1: isStep1 });
      }
    } else if (!byNum.has(n) || (r.image_source_url && !byNum.get(n).image_source_url)) {
      byNum.set(n, r);
    }
  }

  const tasks = [];
  for (let n = 1; n <= 8; n++) {
    const r = byNum.get(n);
    if (!r) continue;
    const sp = SPEAKING_SPECS[n];
    const cleanP = cleanText(r.prompt_text || "")
      .replace(/\b(?:Preparation\s+Time|Recording\s+Time)\s*\d*\b/gi, "")
      .replace(/\s*\*NOTE:[\s\S]*$/i, "")
      .trim();

    const cid =
      r.content_hash && r.content_hash.trim().length >= 16
        ? `crawler_${r.content_hash.trim().slice(0, 16)}`
        : `crawler_row_${r.id}`;

    const taskObj = {
      task_number: n,
      section: `celpip_s_task${n}`,
      title: sp.title,
      prep_seconds: sp.prep,
      duration_seconds: sp.dur,
      prompt_text: cleanP,
      ...(r.image_source_url ? { image_url: r.image_source_url.trim() } : {}),
    };

    if (n === 5 && s5Enriched[cid]) {
      const e = s5Enriched[cid];
      if (e.compare_options) taskObj.compare_options = e.compare_options;
      if (e.compare_counter_option) taskObj.compare_counter_option = e.compare_counter_option;
      if (e.compare_step1_prompt) taskObj.compare_step1_prompt = e.compare_step1_prompt;
      if (e.compare_step2_prompt) taskObj.compare_step2_prompt = e.compare_step2_prompt;
    }

    tasks.push(taskObj);
  }
  return tasks;
}

function main() {
  if (!fs.existsSync(CRAWLER_DB_PATH)) {
    throw new Error(`Crawler DB not found at ${CRAWLER_DB_PATH}`);
  }

  const w1Curation = loadW1Curation();
  const s5Enriched = loadJsonSafe(S5_ENRICHED_PATH);
  const generatedTitles = loadJsonSafe(GENERATED_TITLES_PATH);

  const db = new DatabaseSync(CRAWLER_DB_PATH, { readOnly: true });
  let listeningSets;
  let allGoldenRows;
  try {
    listeningSets = buildListeningSetsFromCrawler(db);
    allGoldenRows = db
      .prepare("SELECT * FROM questions WHERE exam_type = 'celpip' AND title LIKE '%CELPIP Golden — Set %' ORDER BY id")
      .all();
  } finally {
    db.close();
  }

  // Index listening sets by setKey ("s01_a")
  const listeningBySet = new Map();
  for (const ls of listeningSets) {
    const m = ls.id.match(/^crawler_l_(\d+)_(s\d{2}_[ab])$/);
    if (!m) continue;
    const partNum = parseInt(m[1], 10);
    const setKey = m[2];
    if (!listeningBySet.has(setKey)) listeningBySet.set(setKey, []);
    const c = ls.content || {};
    listeningBySet.get(setKey).push({
      part_number: partNum,
      section: c.crawler_meta?.raw_section || `celpip_l_part${partNum}`,
      title: ls.task_title,
      topic_title: generatedTitles[ls.id] || ls.title,
      duration_seconds: ls.duration_seconds || 360,
      audio_only_questions: Boolean(c.audio_only_questions),
      ...(c.audio_url ? { audio_url: c.audio_url } : {}),
      ...(c.video_url ? { video_url: c.video_url } : {}),
      ...(c.image_url ? { image_url: c.image_url } : {}),
      ...(c.audio_segments ? { audio_segments: c.audio_segments } : {}),
      ...(c.audio_script ? { transcript: c.audio_script } : {}),
      items: (c.mcq_items || []).map((it, idx) => {
        const opts = it.options || [];
        const rawAns = String(it.correct_answer || "1").trim();
        let cIdx = 0;
        if (/^\d+$/.test(rawAns)) cIdx = Math.max(0, Math.min(opts.length - 1, parseInt(rawAns, 10) - 1));
        return {
          id: `l${partNum}-q${idx + 1}`,
          prompt: it.prompt || "",
          options: opts,
          ...(it.option_images ? { option_images: it.option_images } : {}),
          ...(it.question_audio_url ? { question_audio_url: it.question_audio_url } : {}),
          ...(it.question_transcript ? { question_transcript: it.question_transcript } : {}),
          ...(typeof it.segment_index === "number" ? { segment_index: it.segment_index } : {}),
          correct_index: cIdx,
        };
      }),
    });
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const index = [];
  const leakErrors = [];

  for (let setNum = 1; setNum <= 14; setNum++) {
    for (const variant of ["A", "B"]) {
      const slug = `set-${String(setNum).padStart(2, "0")}-${variant.toLowerCase()}`;
      const setKey = `s${String(setNum).padStart(2, "0")}_${variant.toLowerCase()}`;
      const matchStr = `Set ${setNum} Test ${variant} `;

      const rows = allGoldenRows.filter((r) => (r.title || "").includes(matchStr));
      const lParts = (listeningBySet.get(setKey) || []).sort((a, b) => a.part_number - b.part_number);

      const rRows = rows.filter((r) => r.skill === "reading");
      const rByPart = new Map();
      for (const rr of rRows) {
        const p = parseInt(rr.section.replace(/\D/g, ""), 10);
        if (p >= 1 && p <= 4 && !rByPart.has(p)) {
          const parsedR = parseReadingPartRow(rr, { keepUngraded: true });
          if (parsedR) rByPart.set(p, parsedR);
        }
      }
      const rParts = [...rByPart.values()].sort((a, b) => a.part_number - b.part_number);

      const w1Row = rows.find((r) => r.section === "celpip_w_task1");
      const w2Row = rows.find((r) => r.section === "celpip_w_task2");
      const wTasks = [];
      if (w1Row) wTasks.push(parseWritingTask1(w1Row, w1Curation));
      if (w2Row) wTasks.push(parseWritingTask2(w2Row));

      const sRows = rows.filter((r) => r.skill === "speaking");
      const sTasks = parseSpeakingTasks(sRows, s5Enriched);

      const mockObj = {
        slug,
        set_number: setNum,
        variant,
        title: `CELPIP Mock — Set ${setNum} • Test ${variant}`,
        source_title: `CELPIP Golden — Set ${setNum} Test ${variant}`,
        duration_minutes: 180,
        listening: lParts,
        reading: rParts,
        writing: wTasks,
        speaking: sTasks,
      };

      // Self-audit for HTML / Show Answer / The correct option is: leaks
      const checkPayload = JSON.stringify({ listening: lParts, reading: rParts, writing: wTasks, speaking: sTasks });
      if (/Show Answer|The correct option is:/i.test(checkPayload)) {
        leakErrors.push(`${slug}: leaked Show Answer / The correct option is:`);
      }

      fs.writeFileSync(path.join(OUT_DIR, `${slug}.json`), JSON.stringify(mockObj, null, 2), "utf-8");

      index.push({
        slug,
        set_number: setNum,
        variant,
        title: mockObj.title,
        duration_minutes: 180,
        counts: {
          listening_parts: lParts.length,
          listening_questions: lParts.reduce((a, p) => a + p.items.length, 0),
          reading_parts: rParts.length,
          reading_questions: rParts.reduce((a, p) => a + p.items.length, 0),
          writing_tasks: wTasks.length,
          speaking_tasks: sTasks.length,
        },
      });
    }
  }

  fs.writeFileSync(path.join(OUT_DIR, "index.json"), JSON.stringify(index, null, 2), "utf-8");
  console.log(`Built ${index.length} CELPIP Full Mock Exams in ${OUT_DIR}`);
  console.log("Leak errors:", leakErrors.length);
  if (leakErrors.length > 0) {
    console.error(leakErrors);
    process.exit(1);
  }
  console.log("Sample Set 1 A counts:", index[0].counts);
  console.log("Sample Set 14 B counts:", index[index.length - 1].counts);
}

main();
