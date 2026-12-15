export function parseCleanW2Prompt(rawText, rowId) {
  const idNum = Number(rowId);
  let s = String(rawText || "").replace(/\s+/g, " ").trim();

  // Reject vocab/tips sheets & tutorials (5221)
  if (
    idNum === 5221 ||
    /^(?:Vocabulary\s+)?[A-Z][a-z]+\s*\([^)]+\)\s+[A-Z]|Sentence Model|In this book|Writing Part \d+:/i.test(
      s
    )
  ) {
    return null;
  }

  // Strip scraper UI chrome ("Vocabulary", "Words: *NOTE: ... Back")
  s = s
    .replace(/^(?:Vocabulary\s+)+/i, "")
    .replace(/\s*(?:Words:\s*)?\*NOTE:[\s\S]*$/i, "")
    .replace(/\s*Back\s*$/i, "")
    .trim();

  if (s.length < 80) return null;

  // Locate first "Write about 150-200 words[.]" and trailing duplicate "Explain the reasons for your choice. Write about 150-200 words."
  const firstInstrRe = /Write\s+about\s+150\s*[–-]\s*200\s+words\.?/i;
  const firstMatch = s.match(firstInstrRe);

  // Strip trailing duplicate instruction
  const trailingInstrRe =
    /\s*(?:Why\s+do\s+you\s+prefer\s+your\s+choice\??\s*)?Explain\s+the\s+reasons\s+for\s+your\s+choice\.?\s*Write\s+about\s+150\s*[–-]\s*200\s+words\.?\s*$/i;

  let scenarioAndIntro = s;
  let optionsBlock = "";

  if (firstMatch && firstMatch.index !== undefined) {
    const afterFirstIdx = firstMatch.index + firstMatch[0].length;
    const afterFirst = s.slice(afterFirstIdx).replace(trailingInstrRe, "").trim();
    if (afterFirst.length >= 16) {
      scenarioAndIntro = s.slice(0, afterFirstIdx).trim();
      optionsBlock = afterFirst;
    } else {
      scenarioAndIntro = s.replace(trailingInstrRe, "").trim();
    }
  } else {
    // Check if Option A / Option B appear inline without repeated footer
    const optStart = s.search(/\bOption\s*A\s*[:\-–]/i);
    if (optStart > 40) {
      scenarioAndIntro = s.slice(0, optStart).trim();
      optionsBlock = s.slice(optStart).replace(trailingInstrRe, "").trim();
    }
  }

  let optionA = "";
  let optionB = "";

  // Fix "Option Option B:" typo in source row 4520
  const cleanOptBlock = optionsBlock
    .replace(/\bOption\s+Option\s*B\s*:/gi, "Option B:")
    .replace(/\bconcentrationOption\b/gi, "concentration.")
    .trim();

  // Pattern 1: Explicit Option A / Option B
  const abMatch = cleanOptBlock.match(
    /Option\s*A\s*[:\-–]\s*([\s\S]+?)\s+Option\s*B\s*[:\-–]\s*([\s\S]+)$/i
  );
  // Pattern 2: Explicit "A: ... B: ..."
  const shortAbMatch = !abMatch
    ? cleanOptBlock.match(/^A\s*[:\-–]\s*([\s\S]+?)\s+B\s*[:\-–]\s*([\s\S]+)$/i)
    : null;

  if (abMatch) {
    optionA = abMatch[1].trim();
    optionB = abMatch[2].trim();
  } else if (shortAbMatch) {
    optionA = shortAbMatch[1].trim();
    optionB = shortAbMatch[2].trim();
  } else if (cleanOptBlock) {
    // Pattern 3: Two labeled items ("Shopping Complex: ... Recreational Park: ...") or two balanced sentences
    const cleanQuoted = cleanOptBlock
      .replace(/^["“]|["”]$/g, "")
      .replace(/"\s+"/g, ". ")
      .trim();

    // Split on sentence boundary followed by Title/Capitalized statement (not abbreviations like a.m./p.m.)
    const sentences = [];
    let cur = "";
    const parts = cleanQuoted.split(/(?<=[.!?])\s+(?=[A-Z"“])/);
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      cur = cur ? `${cur} ${p}` : p;
      const hasSecondLabel = parts.slice(i + 1).some((rem) => /^[A-Z][A-Za-z\s'-]{2,35}:/.test(rem));
      const startsNewOptionVoice = /^(?:I\s+(?:would\s+)?(?:prefer|think|choose|want)|[A-Z][A-Za-z\s'-]{2,35}:)/.test(
        parts[i + 1]
      );
      if (
        i < parts.length - 1 &&
        (startsNewOptionVoice || (!/(?:a\.m\.|p\.m\.|Dr\.|Mr\.|Ms\.)$/i.test(cur) && !hasSecondLabel))
      ) {
        sentences.push(cur.trim());
        cur = "";
      }
    }
    if (cur.trim()) sentences.push(cur.trim());

    if (sentences.length === 2) {
      optionA = sentences[0];
      optionB = sentences[1];
    } else if (sentences.length > 2) {
      // Group into 2 halves by Colon labels if present, else midpoint
      const secondColonIdx = sentences.findIndex((seg, idx) => idx > 0 && /^[A-Z][A-Za-z\s'-]{2,35}:/.test(seg));
      if (secondColonIdx > 0) {
        optionA = sentences.slice(0, secondColonIdx).join(" ");
        optionB = sentences.slice(secondColonIdx).join(" ");
      } else {
        const mid = Math.floor(sentences.length / 2);
        optionA = sentences.slice(0, mid).join(" ");
        optionB = sentences.slice(mid).join(" ");
      }
    }
  }

  const cleanOptionStr = (val) =>
    String(val || "")
      .replace(/^["“]+|["”]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();

  optionA = cleanOptionStr(optionA);
  optionB = cleanOptionStr(optionB);

  if (!optionA || !optionB || optionA.length < 5 || optionB.length < 5) {
    throw new Error(`Could not extract both Option A & Option B for W2 row ${idNum}: block="${cleanOptBlock}"`);
  }

  // Build clean prompt_text keeping original scenario cleanly + formatted options
  const promptText = `${scenarioAndIntro}\n\nOption A: ${optionA}\nOption B: ${optionB}`;

  if (/\*NOTE:|Reset Test|<[^>]+>|^\s*Vocabulary\b/i.test(promptText)) {
    throw new Error(`Validation failed (dirty marker leaked) for W2 row ${idNum}`);
  }

  return {
    prompt_text: promptText,
    survey_options: [optionA, optionB],
  };
}
