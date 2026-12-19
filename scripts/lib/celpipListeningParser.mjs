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

const LISTENING_TASK_META = {
  celpip_l_part1: {
    task_code: "celpip_l1",
    task_title: "Part 1: Listening to Problem Solving",
    prefix: "Problem Solving",
    dur: 480,
  },
  celpip_l_part2: {
    task_code: "celpip_l2",
    task_title: "Part 2: Listening to a Daily Life Conversation",
    prefix: "Daily Conversation",
    dur: 300,
  },
  celpip_l_part3: {
    task_code: "celpip_l3",
    task_title: "Part 3: Listening for Information",
    prefix: "Information",
    dur: 360,
  },
  celpip_l_part4: {
    task_code: "celpip_l4",
    task_title: "Part 4: Listening to a News Item",
    prefix: "News Item",
    dur: 300,
  },
  celpip_l_part5: {
    task_code: "celpip_l5",
    task_title: "Part 5: Listening to a Discussion",
    prefix: "Discussion Video",
    dur: 480,
  },
  celpip_l_part6: {
    task_code: "celpip_l6",
    task_title: "Part 6: Listening for Viewpoints",
    prefix: "Viewpoints",
    dur: 480,
  },
};

const OFFICIAL_LISTENING_COUNTS = {
  celpip_l1: 8,
  celpip_l2: 5,
  celpip_l3: 6,
  celpip_l4: 5,
  celpip_l5: 8,
  celpip_l6: 6,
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

function stripSpeakerTag(s) {
  return String(s || "")
    .replace(
      /^(?:WOMAN|MAN|SPEAKER|INTERVIEWER|HOST|REPORTER|ANCHOR|DOCTOR|NURSE|TEACHER|STUDENT|CUSTOMER|AGENT|DRIVER|CLERK|BOSS|MANAGER)\s*\d*\s*:\s*/i,
      ""
    )
    .trim();
}

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "for", "with", "from", "into", "about",
  "this", "that", "these", "those", "here", "there", "they", "their", "them",
  "you", "your", "yours", "will", "would", "should", "could", "have", "has",
  "had", "been", "were", "was", "are", "is", "what", "which", "when", "where",
  "why", "how", "who", "whom", "some", "many", "much", "more", "most", "very",
  "just", "really", "well", "yeah", "yes", "okay", "sure", "hello", "hi",
  "excuse", "sorry", "please", "thank", "thanks", "actually", "today", "now",
  "hear", "listen", "conversation", "between", "three", "two", "four", "five",
  "people", "talking", "discussion", "news", "item", "story", "woman", "man",
  "girl", "boy", "one", "statement", "choose", "best", "answer", "question",
  "complete", "drop", "down", "menu", "according", "speaker", "audio", "watch",
  "cafe", "good", "session", "going", "want", "need", "know", "think", "tell",
  "said", "says", "asked", "tells", "doing", "made", "make", "getting", "look",
  "last", "next", "first", "second", "third", "happen", "mean", "sure", "right",
  "left", "also", "even", "still", "only", "after", "before", "under", "over",
  "take", "took", "taken", "give", "gave", "given", "come", "came", "find",
  "found", "found", "trying", "tried", "work", "worked", "present", "members",
  "twenty", "thirty", "forty", "fifty", "eight", "seven", "nine", "ten", "six",
  "almost", "already", "always", "never", "sometimes", "maybe", "probably",
  "something", "anything", "everything", "nothing", "someone", "everyone", "anyone",
  "thing", "things", "place", "time", "year", "years", "week", "weeks", "days",
  "been", "being", "does", "didn", "don", "isn", "aren", "wasn", "weren", "won",
  "wouldn", "couldn", "shouldn", "might", "must", "shall", "will", "another",
  "other", "others", "around", "through", "during", "while", "since", "until",
  "though", "although", "because", "however", "therefore", "then", "than", "more",
  "less", "much", "very", "quite", "rather", "little", "big", "small", "great",
  "nice", "fine", "bad", "wrong", "true", "false", "same", "different", "back",
  "away", "along", "down", "into", "onto", "upon", "ma", "am", "mr", "ms", "mrs",
]);

function toTitleCase(word) {
  if (!word) return "";
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function deriveCleanTopicTitle(section, transcript, stems, options, usedTitlesByTask) {
  const meta = LISTENING_TASK_META[section];
  const prefix = meta.prefix;

  // Priority 1: Check Part 4/6 first stem like "The news item is about _____" or "This is a story about _____" + correct answer!
  const firstStem = stems[0] || "";
  const introSource = transcript || firstStem || "";
  // Extract informative keywords from cleaned sentences
  const sentences = introSource
    .replace(/([.!?])\s+/g, "$1\n")
    .split("\n")
    .map((line) => stripSpeakerTag(line))
    .filter((line) => line.length > 15 && !/^(?:you will hear|you will watch|they all belong|good session|excuse me|hi\b|hello\b)/i.test(line));

  const candidateCorpus = [
    ...sentences.slice(0, 3),
    firstStem,
    ...(options[0]?.choices || []).slice(0, 2),
  ].join(" ");

  const rawWords = candidateCorpus
    .replace(/[^a-zA-Z0-9\s'-]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^['-]+|['-]+$/g, ""))
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w.toLowerCase()));

  const uniqueWords = [];
  const seenW = new Set();
  for (const w of rawWords) {
    const low = w.toLowerCase();
    if (seenW.has(low)) continue;
    seenW.add(low);
    uniqueWords.push(toTitleCase(w));
    if (uniqueWords.length >= 5) break;
  }

  let topic = uniqueWords.length >= 2 ? uniqueWords.slice(0, 4).join(" ") : "Everyday Topic";
  let title = `${prefix}: ${topic}`;

  // Disambiguate if another set within the same task_code collided on those 4 words
  const taskSet = usedTitlesByTask.get(meta.task_code) || new Set();
  if (taskSet.has(title) && uniqueWords.length >= 5) {
    title = `${prefix}: ${uniqueWords.slice(0, 5).join(" ")}`;
  }
  if (taskSet.has(title)) {
    const extraWords = rawWords
      .filter((w) => !seenW.has(w.toLowerCase()))
      .slice(0, 2);
    // Walk further in transcript for extra noun
    const moreWords = cleanText(transcript || stems.join(" "))
      .replace(/[^a-zA-Z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 5 && !STOPWORDS.has(w.toLowerCase()) && !seenW.has(w.toLowerCase()));
    const qualifier = moreWords[0] || extraWords[0];
    if (qualifier) {
      const alt = `${prefix}: ${uniqueWords.slice(0, 3).join(" ")} (${toTitleCase(qualifier)})`;
      if (!taskSet.has(alt)) title = alt;
    }
  }
  let suffixNum = 2;
  const baseTitle = title;
  while (taskSet.has(title)) {
    title = `${baseTitle} (${suffixNum++})`;
  }
  taskSet.add(title);
  usedTitlesByTask.set(meta.task_code, taskSet);
  return title;
}

function parsePart456Stems(promptText, expectedCount) {
  let cleaned = cleanText(promptText)
    .replace(/^(?:Choose the best(?:\s+way\s+to\s+complete\s+each\s+statement|\s+answer\s+to\s+each\s+question)\s+from\s+the\s+drop-down\s+menu\s*(?:\(\s*\))?\.?\s*)/i, "")
    .replace(/\s*Show Answer\b[\s\S]*$/i, "")
    .trim();

  // Split by question numbers "1 .", "2 .", etc.
  const parts = [];
  const regex = /(?:^|\s)(\d+)\s*\.\s*([\s\S]*?)(?=(?:\s\d+\s*\.\s)|$)/g;
  let m;
  while ((m = regex.exec(cleaned)) !== null) {
    let stem = m[2]
      .replace(/\s*\[___\]\s*/g, " _____ ")
      .replace(/\s+The correct option is:\s*\d+\s*$/i, "")
      .replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n")
      .trim();
    if (stem) parts.push(stem);
  }

  // Ensure length alignment
  if (parts.length === expectedCount) return parts;
  const out = [];
  for (let i = 0; i < expectedCount; i++) {
    out.push(parts[i] || `Question ${i + 1}`);
  }
  return out;
}

function extractQuestionNumberFromUrl(url, fallbackId) {
  const m = String(url || "").match(/CE_best_q_(\d+)\.mp3/i);
  if (m) return parseInt(m[1], 10);
  const tm = String(url || "").match(/(\d+)/);
  if (tm) return parseInt(tm[1], 10);
  return fallbackId;
}

export function buildListeningSetsFromCrawler(db) {
  const rows = db
    .prepare(
      `SELECT id, content_hash, title, skill, section, prompt_text, transcript, question_transcript,
              options_json, answer_key_json, explanation, difficulty, validity, validity_score,
              appeared_in_official_exam, source_name, source_url, tags_json,
              image_source_url, audio_source_url, passage_audio_source_url, video_source_url
       FROM questions
       WHERE exam_type = 'celpip' AND skill = 'listening' AND title LIKE '%CELPIP Golden%'
       ORDER BY id`
    )
    .all();

  const grouped = new Map();
  for (const row of rows) {
    const m = String(row.title || "").match(/Set\s+(\d+)\s+Test\s+([AB])/i);
    if (!m) continue;
    const setNum = parseInt(m[1], 10);
    const variant = m[2].toUpperCase();
    const setKey = `s${String(setNum).padStart(2, "0")}_${variant.toLowerCase()}`;
    const mapKey = `${setKey}::${row.section}`;
    if (!grouped.has(mapKey)) {
      grouped.set(mapKey, { setNum, variant, setKey, section: row.section, rows: [] });
    }
    grouped.get(mapKey).rows.push(row);
  }

  const usedTitlesByTask = new Map();
  const records = [];

  // Sort deterministically by section order then setNum then variant
  const sectionOrder = [
    "celpip_l_part1",
    "celpip_l_part2",
    "celpip_l_part3",
    "celpip_l_part4",
    "celpip_l_part5",
    "celpip_l_part6",
  ];
  const entries = [...grouped.values()].sort((a, b) => {
    const sa = sectionOrder.indexOf(a.section);
    const sb = sectionOrder.indexOf(b.section);
    if (sa !== sb) return sa - sb;
    if (a.setNum !== b.setNum) return a.setNum - b.setNum;
    return a.variant.localeCompare(b.variant);
  });

  for (const group of entries) {
    const meta = LISTENING_TASK_META[group.section];
    if (!meta) continue;
    const partNum = group.section.replace(/\D/g, "");
    const canonicalId = `crawler_l_${partNum}_${group.setKey}`;

    if (["celpip_l_part1", "celpip_l_part2", "celpip_l_part3"].includes(group.section)) {
      // Deduplicate by question audio clip / question number, preferring rows with transcripts
      const sorted = [...group.rows].sort((a, b) => {
        const qa = extractQuestionNumberFromUrl(a.audio_source_url, a.id);
        const qb = extractQuestionNumberFromUrl(b.audio_source_url, b.id);
        if (qa !== qb) return qa - qb;
        return a.id - b.id;
      });

      const byQClip = new Map();
      for (const r of sorted) {
        const clipKey = (r.audio_source_url || "").trim() || `row_${r.id}`;
        const existing = byQClip.get(clipKey);
        if (!existing) {
          byQClip.set(clipKey, r);
        } else {
          const exScore = (existing.question_transcript ? 2 : 0) + (existing.transcript ? 1 : 0);
          const curScore = (r.question_transcript ? 2 : 0) + (r.transcript ? 1 : 0);
          if (curScore > exScore) byQClip.set(clipKey, r);
        }
      }

      const uniqueRows = [...byQClip.values()];
      const segmentUrlToIndex = new Map();
      const audioSegments = [];

      for (const r of uniqueRows) {
        const segUrl = (r.passage_audio_source_url || "").trim();
        if (segUrl && !segmentUrlToIndex.has(segUrl)) {
          const idx = audioSegments.length;
          segmentUrlToIndex.set(segUrl, idx);
          audioSegments.push({
            index: idx,
            label:
              group.section === "celpip_l_part1"
                ? `Conversation Section ${idx + 1}`
                : meta.task_title,
            audio_url: segUrl,
            transcript: cleanText(r.transcript || ""),
            ...(r.image_source_url ? { image_url: r.image_source_url.trim() } : {}),
          });
        } else if (segUrl) {
          const idx = segmentUrlToIndex.get(segUrl);
          if (!audioSegments[idx].transcript && r.transcript) {
            audioSegments[idx].transcript = cleanText(r.transcript);
          }
          if (!audioSegments[idx].image_url && r.image_source_url) {
            audioSegments[idx].image_url = r.image_source_url.trim();
          }
        }
      }

      const mcqItems = uniqueRows.map((r, qIdx) => {
        const parsedOpts = safeJsonParse(r.options_json) || [];
        let options = [];
        let optionImages;

        if (Array.isArray(parsedOpts) && parsedOpts.length > 0 && typeof parsedOpts[0] === "object" && parsedOpts[0] !== null) {
          optionImages = parsedOpts
            .map((o) => String(o.image_source_url || o.image_url || "").trim())
            .filter(Boolean);
          options = parsedOpts.map((o, oi) =>
            String(o.label || o.text || `Option ${String.fromCharCode(65 + oi)}`).trim()
          );
        } else if (Array.isArray(parsedOpts)) {
          options = parsedOpts.map((opt) =>
            cleanText(String(opt || "").replace(/^\d+\)\s*/, ""))
          );
        }

        const rawAns = safeJsonParse(r.answer_key_json);
        const correctAnswer =
          rawAns !== null && rawAns !== undefined ? String(rawAns).trim() : "1";
        const segUrl = (r.passage_audio_source_url || "").trim();
        const segIdx = segmentUrlToIndex.has(segUrl) ? segmentUrlToIndex.get(segUrl) : 0;

        return {
          prompt: "", // Audio-only in official CELPIP Parts 1-3!
          options,
          ...(optionImages && optionImages.length > 0 ? { option_images: optionImages } : {}),
          ...(r.audio_source_url ? { question_audio_url: r.audio_source_url.trim() } : {}),
          ...(r.question_transcript
            ? { question_transcript: cleanText(r.question_transcript) }
            : {}),
          segment_index: segIdx,
          correct_answer: correctAnswer,
          explanation_fa: `پاسخ صحیح گزینه ${correctAnswer} بر اساس فایل صوتی رسمی مکالمه است.`,
        };
      });

      const combinedTranscript = audioSegments
        .map((seg, si) =>
          audioSegments.length > 1
            ? `[Section ${si + 1}]\n${seg.transcript || ""}`
            : seg.transcript || ""
        )
        .filter((s) => s.trim().length > 0)
        .join("\n\n");

      const firstImgRow = uniqueRows.find((r) => r.image_source_url);
      const sceneImg = firstImgRow ? firstImgRow.image_source_url.trim() : undefined;
      const primaryAudio = audioSegments[0]?.audio_url || "";
      const stemsForTitle = mcqItems.map((it) => it.question_transcript || "").filter(Boolean);

      const title = deriveCleanTopicTitle(
        group.section,
        combinedTranscript,
        stemsForTitle,
        [],
        usedTitlesByTask
      );

      const baseRow = uniqueRows[0];
      const diffLower = String(baseRow.difficulty || "").toLowerCase();
      const difficulty = diffLower === "easy" ? "Easy" : diffLower === "hard" ? "Hard" : "Medium";

      records.push({
        id: canonicalId,
        exam_type: "celpip",
        skill: "listening",
        task_code: meta.task_code,
        task_title: meta.task_title,
        question_number: `#L${partNum}-${group.setNum}${group.variant}`,
        title,
        difficulty,
        is_prediction: false,
        status: "quarantined",
        curation_tier: "Needs Review",
        quality_score: typeof baseRow.validity_score === "number" && Number.isFinite(baseRow.validity_score) ? baseRow.validity_score : null,
        audit_notes: (() => {
          const expected = OFFICIAL_LISTENING_COUNTS[meta.task_code] || null;
          const issues = [];
          if (expected !== null && mcqItems.length !== expected) {
            issues.push(`تعداد سوالات (${mcqItems.length}) با استاندارد رسمی (${expected}) مطابقت ندارد`);
          }
          if (!primaryAudio && audioSegments.length === 0) {
            issues.push("فایل صوتی یافت نشد");
          }
          return issues.length > 0
            ? `قرنطینه (Listening): ${issues.join(" • ")}`
            : "منتقل شده از crawler — تعداد سوالات و رسانه تایید شد؛ نیازمند بازبینی انسانی قبل از انتشار";
        })(),
        prep_seconds: null,
        duration_seconds: meta.dur,
        min_words: null,
        max_words: null,
        content: {
          prompt_text: `Listen to the recording carefully and answer the ${mcqItems.length} questions.`,
          audio_only_questions: true,
          ...(primaryAudio ? { audio_url: primaryAudio } : {}),
          ...(audioSegments.length > 0 ? { audio_segments: audioSegments } : {}),
          ...(sceneImg ? { image_url: sceneImg } : {}),
          ...(combinedTranscript ? { audio_script: combinedTranscript } : {}),
          mcq_items: mcqItems,
          crawler_meta: {
            set_number: group.setNum,
            test_variant: group.variant,
            raw_section: group.section,
            source_row_ids: uniqueRows.map((u) => u.id),
            source_name: baseRow.source_name,
          },
        },
      });
    } else {
      // Parts 4, 5, 6 (1 row per set)
      const r = group.rows[0];
      const opts = safeJsonParse(r.options_json) || [];
      const ans = safeJsonParse(r.answer_key_json) || [];
      const stems = parsePart456Stems(r.prompt_text, opts.length);

      const mcqItems = opts.map((o, idx) => {
        const choices = Array.isArray(o?.choices)
          ? o.choices.map((c) => cleanText(c))
          : ["Option A", "Option B", "Option C", "Option D"];
        const correctAnswer =
          ans[idx] !== undefined && ans[idx] !== null ? String(ans[idx]).trim() : "1";
        return {
          prompt: stems[idx] || `Question ${idx + 1}`,
          options: choices,
          correct_answer: correctAnswer,
          explanation_fa: `پاسخ صحیح گزینه ${correctAnswer} بر اساس فایل ${
            group.section === "celpip_l_part5" ? "ویدیویی" : "صوتی"
          } رسمی است.`,
        };
      });

      const transcriptText = cleanText(r.transcript || "");
      const title = deriveCleanTopicTitle(
        group.section,
        transcriptText,
        stems,
        opts,
        usedTitlesByTask
      );

      const diffLower = String(r.difficulty || "").toLowerCase();
      const difficulty = diffLower === "easy" ? "Easy" : diffLower === "hard" ? "Hard" : "Medium";
      const isPart5 = group.section === "celpip_l_part5";

      records.push({
        id: canonicalId,
        exam_type: "celpip",
        skill: "listening",
        task_code: meta.task_code,
        task_title: meta.task_title,
        question_number: `#L${partNum}-${group.setNum}${group.variant}`,
        title,
        difficulty,
        is_prediction: false,
        status: "quarantined",
        curation_tier: "Needs Review",
        quality_score: typeof r.validity_score === "number" && Number.isFinite(r.validity_score) ? r.validity_score : null,
        audit_notes: (() => {
          const expected = OFFICIAL_LISTENING_COUNTS[meta.task_code] || null;
          const issues = [];
          if (expected !== null && mcqItems.length !== expected) {
            issues.push(`تعداد سوالات (${mcqItems.length}) با استاندارد رسمی (${expected}) مطابقت ندارد`);
          }
          const hasMedia = isPart5
            ? Boolean(r.video_source_url && r.video_source_url.trim())
            : Boolean((r.passage_audio_source_url || r.audio_source_url || "").trim());
          if (!hasMedia) {
            issues.push(isPart5 ? "فایل ویدیویی Part 5 یافت نشد" : "فایل صوتی یافت نشد");
          }
          return issues.length > 0
            ? `قرنطینه (Listening): ${issues.join(" • ")}`
            : isPart5
            ? "منتقل شده از crawler — ویدیو و تعداد سوالات Part 5 تایید شد؛ نیازمند بازبینی نهایی"
            : "منتقل شده از crawler — صوت و تعداد سوالات تایید شد؛ نیازمند بازبینی نهایی";
        })(),
        prep_seconds: null,
        duration_seconds: meta.dur,
        min_words: null,
        max_words: null,
        content: {
          prompt_text: isPart5
            ? "Watch the discussion video and choose the best answer to each question."
            : "Listen to the audio recording and choose the best way to complete each statement.",
          audio_only_questions: false,
          ...(isPart5 && r.video_source_url ? { video_url: r.video_source_url.trim() } : {}),
          ...(!isPart5 && (r.passage_audio_source_url || r.audio_source_url)
            ? { audio_url: (r.passage_audio_source_url || r.audio_source_url).trim() }
            : {}),
          ...(transcriptText ? { audio_script: transcriptText } : {}),
          mcq_items: mcqItems,
          crawler_meta: {
            set_number: group.setNum,
            test_variant: group.variant,
            raw_section: group.section,
            source_row_ids: [r.id],
            source_name: r.source_name,
          },
        },
      });
    }
  }

  return records;
}