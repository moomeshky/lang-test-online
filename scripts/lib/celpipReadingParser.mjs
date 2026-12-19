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

const OFFICIAL_READING_COUNTS = {
  celpip_r1: 11, // 6 comprehension + 5 inline reply blanks
  celpip_r2: 8,
  celpip_r3: 9,
  celpip_r4: 10,
};

function preserveParagraphs(s) {
  return String(s || "")
    .replace(/\r\n?/g, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function cleanText(s) {
  return preserveParagraphs(s);
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const READING_TASK_META = {
  celpip_r_part1: {
    task_code: "celpip_r1",
    task_title: "Part 1: Reading Correspondence",
    prefix: "Correspondence",
    dur: 660,
  },
  celpip_r_part2: {
    task_code: "celpip_r2",
    task_title: "Part 2: Reading to Apply a Diagram",
    prefix: "Diagram",
    dur: 540,
  },
  celpip_r_part3: {
    task_code: "celpip_r3",
    task_title: "Part 3: Reading for Information",
    prefix: "Information",
    dur: 600,
  },
  celpip_r_part4: {
    task_code: "celpip_r4",
    task_title: "Part 4: Reading for Viewpoints",
    prefix: "Viewpoints",
    dur: 780,
  },
};

const R_STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "for", "with", "from", "into", "about",
  "this", "that", "these", "those", "here", "there", "they", "their", "them",
  "you", "your", "yours", "will", "would", "should", "could", "have", "has",
  "had", "been", "were", "was", "are", "is", "what", "which", "when", "where",
  "why", "how", "who", "read", "following", "message", "email", "article",
  "website", "subject", "from", "dear", "hello", "sorry", "taking", "long",
  "reply", "know", "very", "much", "more", "most", "some", "many", "well",
  "just", "really", "also", "even", "still", "only", "after", "before",
  "people", "person", "because", "however", "diagram", "examine", "schedule",
]);

function deriveReadingTitle(section, passageText, secondaryText, usedTitlesByTask) {
  const meta = READING_TASK_META[section];
  const src = (passageText || secondaryText || "").slice(0, 600);
  const words = src
    .replace(/^(?:Read the following[\s\S]*?\.\s*|A\.\s+)/i, "")
    .replace(/\b(?:To|From|Subject):[^\n]*/gi, " ")
    .replace(/[^a-zA-Z0-9\s'-]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^['-]+|['-]+$/g, ""))
    .filter((w) => w.length >= 4 && !R_STOPWORDS.has(w.toLowerCase()));

  const picked = [];
  const seen = new Set();
  for (const w of words) {
    const low = w.toLowerCase();
    if (seen.has(low)) continue;
    seen.add(low);
    picked.push(w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
    if (picked.length >= 4) break;
  }

  let base = `${meta.prefix}: ${picked.join(" ") || "Comprehension Passage"}`;
  const taskSet = usedTitlesByTask.get(meta.task_code) || new Set();
  let title = base;
  let n = 2;
  while (taskSet.has(title)) {
    title = `${base} (${n++})`;
  }
  taskSet.add(title);
  usedTitlesByTask.set(meta.task_code, taskSet);
  return title;
}

function buildClozeFromEmailChunk(chunkText, optsArr, validQuestionNumbers) {
  let work = String(chunkText || "")
    .replace(/Select the best choice for each blank from the drop-down menu\s*(?:\(🔽\))?\.?\s*/i, "")
    .trim();

  // Sort question indices descending or process sequentially using each item's exact choices
  for (let i = 0; i < optsArr.length; i++) {
    const qNum = optsArr[i]?.question || i + 1;
    const choices = Array.isArray(optsArr[i]?.choices)
      ? optsArr[i].choices.map((c) => cleanText(c))
      : [];
    if (choices.length === 0) continue;

    const escapedChoices = choices.map((c) => escapeRegExp(c)).join("\\s+");
    // Full pattern: "7. choice1 choice2 choice3 choice4 The correct option is: 1"
    const fullRe = new RegExp(
      `\\b${qNum}\\.\\s*${escapedChoices}\\s*(?:The correct option is:\\s*\\d*)?`,
      "i"
    );
    // Truncated pattern near end if only partial choices appear before cutoff
    const partialRe = new RegExp(
      `\\b${qNum}\\.\\s*${escapeRegExp(choices[0])}[\\s\\S]*$`,
      "i"
    );

    const token = validQuestionNumbers.has(qNum) ? `[[BLANK:${qNum}]]` : "_____";
    if (fullRe.test(work)) {
      work = work.replace(fullRe, token);
    } else if (partialRe.test(work)) {
      work = work.replace(partialRe, validQuestionNumbers.has(qNum) ? token : "");
    }
  }

  return work
    .replace(/\bShow Answer\b|\bThe correct option is:\s*\d*/gi, "")
    .split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function parseReadingPartRow(row, options = {}) {
  const { keepUngraded = true } = options;
  const partNum = parseInt(row.section.replace(/\D/g, ""), 10);
  const meta = READING_TASK_META[row.section];
  if (!meta) return null;

  const optsArr = safeJsonParse(row.options_json) || [];
  if (!Array.isArray(optsArr) || optsArr.length < 3) return null;

  const raw = cleanText(row.prompt_text || "");
  const showIdx = raw.search(/\bShow Answer\b/i);
  if (showIdx < 0 && partNum !== 2) return null;

  let passageText = showIdx >= 0 ? raw.slice(0, showIdx).trim() : "";
  const afterShow = showIdx >= 0 ? raw.slice(showIdx + "Show Answer".length).trim() : raw;

  if (partNum === 3 && passageText) {
    passageText = passageText
      .replace(/^Read the following message\.\s*/i, "")
      .replace(/\s+([B-E]\.\s)/g, "\n\n$1")
      .trim();
  } else if (partNum === 2 && !passageText) {
    passageText =
      "Examine the informational diagram/schedule carefully and complete the email and comprehension questions.";
  } else if (passageText) {
    passageText = passageText
      .replace(/^Read the following (?:message|article from a website)\.\s*/i, "")
      .trim();
  }

  const rawItems = [];
  if (partNum === 3) {
    const cleanAfter = afterShow
      .replace(/^Decide which paragraph[\s\S]*?paragraphs\.\s*/i, "")
      .trim();
    const stmtRegex =
      /A\s+B\s+C\s+D\s+E\s*[-–]?\s*(\d+)\.\s*([\s\S]*?)(?=(?:A\s+B\s+C\s+D(?:\s+E)?\s*[-–]?\s*(?:\d+\.|$))|$)/gi;
    const byNum = new Map();
    let m;
    while ((m = stmtRegex.exec(cleanAfter)) !== null) {
      const qNum = parseInt(m[1], 10);
      const body = m[2];
      const ansM = body.match(/The correct option is:\s*([A-E])\b/i);
      const stem = body
        .replace(/The correct option is:[\s\S]*$/i, "")
        .replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n")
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
      rawItems.push({
        id: `r3-q${qNum}`,
        number: qNum,
        prompt: parsed?.stem || `Statement ${qNum} (Match to Paragraph A–E)`,
        options: choices,
        correct_index: parsed ? parsed.correctIndex : null,
      });
    }
  } else {
    let work = afterShow
      .replace(
        /^(?:Read the following[\s\S]*?\(🔽\)\.|Using the drop-down menu\s*\(🔽\),?\s*choose the best option[\s\S]*?(?=\b1\.))/i,
        ""
      )
      .trim();

    for (let i = 0; i < optsArr.length; i++) {
      const qNum = optsArr[i]?.question || i + 1;
      const choices = Array.isArray(optsArr[i]?.choices)
        ? optsArr[i].choices.map((c) => cleanText(c))
        : [];
      const nextNum = i + 1 < optsArr.length ? optsArr[i + 1]?.question || i + 2 : null;
      const blockRe = nextNum
        ? new RegExp(`(?:^|\\s)${qNum}\\.\\s*([\\s\\S]*?)(?=(?:\\b${nextNum}\\.(?!\\d)))`, "i")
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
          block = block.replace(/The correct option[\s\S]*$/i, "").trim();
        }

        if (choices.length > 0) {
          const joinedChoicesRe = new RegExp(
            choices.map((c) => escapeRegExp(c)).join("\\s+") + "\\s*$",
            "i"
          );
          if (joinedChoicesRe.test(block)) {
            block = block.replace(joinedChoicesRe, "").trim();
          } else {
            const firstCIdx = block.indexOf(choices[0]);
            if (firstCIdx >= 0) block = block.slice(0, firstCIdx).trim();
          }
        }

        block = block
          .replace(/Here is a response to the message[\s\S]*?(?=[A-Z]|$)/i, "")
          .replace(/The following is a comment[\s\S]*?(?=[A-Z]|$)/i, "")
          .replace(/Using the drop-down menu[\s\S]*?\.$/i, "")
          .replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n")
          .trim();

        if (block.length >= 4 && !/^\.{2,}$/.test(block)) {
          stem = block;
        } else {
          stem = `Blank #${qNum} — Choose the best word or phrase to complete the text.`;
        }
      }

      stem = stem.replace(/\bShow Answer\b|\bThe correct option is:.*$/gi, "").trim();
      rawItems.push({
        id: `r${partNum}-q${qNum}`,
        number: qNum,
        prompt: stem || `Question ${qNum}`,
        options: choices,
        correct_index: correctIndex,
      });
    }
  }

  const finalItems = keepUngraded
    ? rawItems
    : rawItems;
  if (finalItems.length < 3) return null;

  const validQNums = new Set(finalItems.map((it) => it.number));
  let inlineClozeText = "";
  let secondaryPassage = "";

  if (partNum === 2) {
    const emailStart = afterShow.search(/\bSubject:|\bTo:|\bFrom:|\bHi\s+[A-Z]|\bDear\s+/i);
    if (emailStart >= 0) {
      const endOfEmail = afterShow.search(/(?:\bUsing the drop-down menu|\b6\s*\.)/i);
      const rawChunk =
        endOfEmail > emailStart ? afterShow.slice(emailStart, endOfEmail) : afterShow.slice(emailStart);
      inlineClozeText = buildClozeFromEmailChunk(rawChunk, optsArr, validQNums);
      secondaryPassage = inlineClozeText.replace(/\[\[BLANK:(\d+)\]\]/g, "[$1 _____]");
    }
  } else if (partNum === 1 || partNum === 4) {
    const introRe =
      partNum === 1
        ? /\bHere is a response to the message\.?[\s\S]*$/i
        : /\bThe following is a comment[\s\S]*$/i;
    const mIntro = afterShow.match(introRe);
    if (mIntro) {
      const rawChunk = mIntro[0];
      inlineClozeText = buildClozeFromEmailChunk(rawChunk, optsArr, validQNums);
      if (inlineClozeText.includes("[[BLANK:")) {
        secondaryPassage = inlineClozeText.replace(/\[\[BLANK:(\d+)\]\]/g, "[$1 _____]");
      } else {
        inlineClozeText = "";
      }
    }
  }

  // Format line breaks before Subject/To/From/Dear/Hi inside cloze
  if (inlineClozeText) {
    inlineClozeText = inlineClozeText
      .replace(/\s+(To:|From:|Subject:|Hi\s+[A-Z]|Dear\s+[A-Z])/g, "\n$1")
      .trim();
  }

  return {
    part_number: partNum,
    section: row.section,
    title: meta.task_title,
    duration_seconds: meta.dur,
    passage_text: passageText.replace(/\bShow Answer\b|\bThe correct option is:.*$/gi, "").trim(),
    ...(secondaryPassage ? { secondary_passage: secondaryPassage } : {}),
    ...(inlineClozeText ? { inline_cloze_text: inlineClozeText } : {}),
    ...(row.image_source_url ? { image_url: row.image_source_url.trim() } : {}),
    items: finalItems,
  };
}

export function buildReadingSetsFromCrawler(db) {
  const rows = db
    .prepare(
      `SELECT id, content_hash, title, skill, section, prompt_text, options_json,
              image_source_url, difficulty, validity, validity_score,
              appeared_in_official_exam, source_name, source_url, tags_json
       FROM questions
       WHERE exam_type = 'celpip' AND skill = 'reading' AND title LIKE '%CELPIP Golden%'
       ORDER BY id`
    )
    .all();

  const usedTitlesByTask = new Map();
  const seenKeys = new Set();
  const records = [];

  for (const row of rows) {
    const m = String(row.title || "").match(/Set\s+(\d+)\s+Test\s+([AB])/i);
    if (!m) continue;
    const setNum = parseInt(m[1], 10);
    const variant = m[2].toUpperCase();
    const partNum = parseInt(row.section.replace(/\D/g, ""), 10);
    const setKey = `s${String(setNum).padStart(2, "0")}_${variant.toLowerCase()}`;
    const canonicalId = `crawler_r_${partNum}_${setKey}`;
    if (seenKeys.has(canonicalId)) continue;

    const parsed = parseReadingPartRow(row, { keepUngraded: false });
    if (!parsed) continue;
    seenKeys.add(canonicalId);

    const meta = READING_TASK_META[row.section];
    const title = deriveReadingTitle(
      row.section,
      parsed.passage_text,
      parsed.inline_cloze_text,
      usedTitlesByTask
    );

    const diffLower = String(row.difficulty || "").toLowerCase();
    const difficulty = diffLower === "easy" ? "Easy" : diffLower === "hard" ? "Hard" : "Medium";

    const officialExpectedCount = OFFICIAL_READING_COUNTS[meta.task_code] || null;
    const missingKeyItems = parsed.items.filter(
      (it) =>
        typeof it.correct_index !== "number" ||
        !Number.isInteger(it.correct_index) ||
        it.correct_index < 0 ||
        !Array.isArray(it.options) ||
        it.options.length === 0
    );
    const hasCountMismatch =
      officialExpectedCount !== null && parsed.items.length !== officialExpectedCount;
    const auditIssues = [];
    if (hasCountMismatch) {
      auditIssues.push(`تعداد سوالات (${parsed.items.length}) با استاندارد رسمی (${officialExpectedCount}) مطابقت ندارد`);
    }
    if (missingKeyItems.length > 0) {
      auditIssues.push(`${missingKeyItems.length} سوال فاقد کلید پاسخ یا گزینه معتبر است`);
    }

    const mcqItems = parsed.items.map((it) => {
      const hasValidKey =
        typeof it.correct_index === "number" &&
        Number.isInteger(it.correct_index) &&
        it.correct_index >= 0;
      return {
        id: it.id,
        prompt: it.prompt,
        options: Array.isArray(it.options) ? it.options : [],
        correct_answer: hasValidKey ? String(it.correct_index + 1) : "",
        explanation_fa: hasValidKey
          ? `پاسخ صحیح گزینه ${String.fromCharCode(65 + it.correct_index)} بر اساس شواهد مستقیم متن است.`
          : "کلید پاسخ این سوال در منبع ناقص بوده و نیازمند بررسی دستی است.",
      };
    });

    const readingAuditNote =
      auditIssues.length > 0
        ? `قرنطینه (Reading): ${auditIssues.join(" • ")}`
        : "منتقل شده از crawler — ساختار پاراگراف و تعداد سوالات رسمی تایید شد؛ نیازمند بازبینی نهایی قبل از انتشار";

    records.push({
      id: canonicalId,
      exam_type: "celpip",
      skill: "reading",
      task_code: meta.task_code,
      task_title: meta.task_title,
      question_number: `#R${partNum}-${setNum}${variant}`,
      title,
      difficulty,
      is_prediction: false,
      status: "quarantined",
      curation_tier: "Needs Review",
      quality_score: typeof row.validity_score === "number" && Number.isFinite(row.validity_score) ? row.validity_score : null,
      audit_notes: readingAuditNote,
      prep_seconds: null,
      duration_seconds: meta.dur,
      min_words: null,
      max_words: null,
      content: {
        passage_text: parsed.passage_text,
        ...(parsed.secondary_passage ? { document_2: parsed.secondary_passage } : {}),
        ...(parsed.inline_cloze_text ? { inline_cloze_text: parsed.inline_cloze_text } : {}),
        ...(parsed.image_url ? { image_url: parsed.image_url } : {}),
        mcq_items: mcqItems,
        crawler_meta: {
          crawler_row_id: row.id,
          set_number: setNum,
          test_variant: variant,
          raw_section: row.section,
          source_name: row.source_name,
        },
      },
    });
  }

  return records;
}