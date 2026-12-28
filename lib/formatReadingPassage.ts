const EMAIL_SIGN_OFF_RE =
  /^(?:Best regards|Warm regards|Kind regards|Sincerely|Regards|Cheers|Best wishes|Best|Love|Take care|See you soon|Thanks again|Thank you|Yours truly|Warmly|All the best|Respectfully|Cordially|Thanks),?$/i;

const EMAIL_GREETING_RE = /^(?:Hi|Hello|Dear|Hey|Good\s+(?:morning|afternoon|evening))\b[^,\n]{0,50},$/i;

const EMAIL_HEADER_RE = /^(?:Subject|To|From|Date|Re):/i;

function splitDenseEmailBody(body: string): string {
  const cleaned = body.replace(/[ \t]+/g, " ").trim();
  if (!cleaned) return "";

  const words = cleaned.split(/\s+/).filter(Boolean);
  // Only split genuinely dense walls of text (~110+ words)
  if (words.length < 110) return cleaned;

  const sentences = cleaned
    .split(/(?<=[.!?]["”']?)\s+(?=[A-Z"“'])/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length < 4) return cleaned;

  const targetParas = words.length >= 240 ? 4 : 3;
  const targetWordsPerPara = Math.ceil(words.length / targetParas);

  const paragraphs: string[] = [];
  let current: string[] = [];
  let currentWords = 0;

  for (let i = 0; i < sentences.length; i++) {
    const s = sentences[i];
    const sWords = s.split(/\s+/).filter(Boolean).length;
    current.push(s);
    currentWords += sWords;

    const remainingSentences = sentences.length - 1 - i;
    const parasNeeded = targetParas - paragraphs.length - 1;

    if (
      parasNeeded > 0 &&
      remainingSentences >= parasNeeded &&
      currentWords >= targetWordsPerPara * 0.8
    ) {
      paragraphs.push(current.join(" "));
      current = [];
      currentWords = 0;
    }
  }

  if (current.length > 0) {
    paragraphs.push(current.join(" "));
  }

  return paragraphs.join("\n\n");
}

function formatPart1Email(raw: string): string {
  const normalized = raw.replace(/\r\n/g, "\n").trim();
  if (!normalized) return "";

  // If explicit double-newline paragraphs already exist, preserve them cleanly
  if (/\n\s*\n/.test(normalized)) {
    const blocks = normalized
      .split(/\n{2,}/)
      .map((b) => b.trim())
      .filter(Boolean);

    // Gracefully split any single oversized body block (> 160 words) that lacks breaks
    return blocks
      .map((block) => {
        const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
        if (lines.length === 1 && !EMAIL_HEADER_RE.test(lines[0]) && !EMAIL_GREETING_RE.test(lines[0]) && !EMAIL_SIGN_OFF_RE.test(lines[0])) {
          const wordCount = lines[0].split(/\s+/).filter(Boolean).length;
          if (wordCount >= 160) {
            return splitDenseEmailBody(lines[0]);
          }
        }
        return block;
      })
      .join("\n\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  // No \n\n yet: restore structural breaks for headers, greeting, single-newline paragraphs, and sign-off
  let working = normalized
    .replace(/[ \t]+/g, " ")
    .replace(/\s+(?=(?:Subject|To|From|Date|Re):)/g, "\n")
    .replace(
      /^((?:(?:Subject|To|From|Date|Re):[^\n]*\n)*)((?:Hi|Hello|Dear|Hey|Good\s+(?:morning|afternoon|evening))\s+[^,\n]{1,45},)\s+/i,
      (_m, headers = "", greeting = "") => `${headers}${headers ? "\n" : ""}${greeting}\n\n`
    )
    .replace(
      /\s+((?:Best regards|Warm regards|Kind regards|Sincerely|Regards|Cheers|Best wishes|Best|Love|Take care|See you soon|Thanks again|Thank you|Yours truly|Warmly|All the best|Respectfully|Cordially),)/gi,
      "\n\n$1\n"
    )
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // Promote single newlines between body paragraphs while keeping header lines and sign-off + name grouped
  const sections = working.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean);
  const formattedSections: string[] = [];

  for (const section of sections) {
    const lines = section.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;

    // Header block (Subject/To/From/Date/Re)
    if (lines.every((l) => EMAIL_HEADER_RE.test(l))) {
      formattedSections.push(lines.join("\n"));
      continue;
    }

    // Sign-off block (e.g. "Best regards,\nSarah")
    if (EMAIL_SIGN_OFF_RE.test(lines[0]) && lines.length <= 3) {
      formattedSections.push(lines.join("\n"));
      continue;
    }

    // Greeting + body lines that were only separated by single \n
    if (lines.length > 1) {
      let i = 0;
      while (i < lines.length) {
        const line = lines[i];
        if (EMAIL_HEADER_RE.test(line)) {
          const headerGroup = [line];
          while (i + 1 < lines.length && EMAIL_HEADER_RE.test(lines[i + 1])) {
            i++;
            headerGroup.push(lines[i]);
          }
          formattedSections.push(headerGroup.join("\n"));
        } else if (EMAIL_SIGN_OFF_RE.test(line)) {
          const signOffGroup = [line];
          if (i + 1 < lines.length) {
            i++;
            signOffGroup.push(lines[i]);
          }
          formattedSections.push(signOffGroup.join("\n"));
        } else {
          formattedSections.push(splitDenseEmailBody(line));
        }
        i++;
      }
      continue;
    }

    // Single line section: split if it's a dense body wall of text
    const single = lines[0];
    if (!EMAIL_GREETING_RE.test(single) && !EMAIL_SIGN_OFF_RE.test(single)) {
      formattedSections.push(splitDenseEmailBody(single));
    } else {
      formattedSections.push(single);
    }
  }

  return formattedSections.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Preserves authentic CELPIP Reading passage text without artificially breaking
 * well-formatted paragraphs. Restores structural line breaks for Part 3 A–E
 * paragraph labels, Part 1 email readability (greeting, paragraphs, sign-off),
 * and collapsed Part 2 email headers/greetings/sign-offs.
 */
export function formatReadingPassage(raw: string | undefined | null, partNumber: number): string {
  const text = String(raw || "").trim();
  if (!text) return "";

  // Part 3: Ensure clear double-newline breaks before A., B., C., D., E. paragraph labels
  if (partNumber === 3) {
    return text
      .replace(/\s*(?=\b[A-E]\.\s)/g, "\n\n")
      .replace(/^\n+/, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  // Part 1: Display-safe email formatting (preserves explicit \n\n, promotes single \n, splits dense wall-of-text bodies)
  if (partNumber === 1) {
    return formatPart1Email(text);
  }

  // If text already has explicit paragraph breaks, preserve them verbatim
  if (/\n\s*\n/.test(text)) {
    return text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  let working = text.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();

  // Part 2: Format email headers, greetings, and sign-offs only
  if (partNumber === 2) {
    working = working.replace(/\s+(?=(?:Subject|To|From|Date|Re):)/g, "\n");
    working = working.replace(
      /^((?:Subject|To|From|Date|Re):[^\n]*\n)*((?:Hi|Hello|Dear|Hey)\s+[^,\n]{1,40},)\s+/i,
      (_m, headers = "", greeting = "") => `${headers}${headers ? "\n" : ""}${greeting}\n\n`
    );
    working = working.replace(
      /\s+((?:Best regards|Warm regards|Kind regards|Sincerely|Regards|Cheers|Best wishes|Best|Love|Take care|See you soon|Thanks again|Thank you|Yours truly|Warmly|All the best),)/gi,
      "\n\n$1\n"
    );
  }

  return working.replace(/\n{3,}/g, "\n\n").trim();
}
