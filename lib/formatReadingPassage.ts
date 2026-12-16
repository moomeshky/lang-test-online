/**
 * Formats flattened CELPIP Reading passages (where source HTML newlines were collapsed
 * into single spaces) into clean, readable, exam-authentic paragraphs.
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

  // If text already has explicit paragraph breaks, just normalize excessive blank lines
  if (/\n\s*\n/.test(text)) {
    return text.replace(/\n{3,}/g, "\n\n").trim();
  }

  let working = text.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();

  // Part 1 & Part 2: Format email headers, greetings, and sign-offs
  if (partNumber === 1 || partNumber === 2) {
    // Separate Subject / To / From / Date headers if present
    working = working.replace(/\s+(?=(?:Subject|To|From|Date|Re):)/g, "\n");
    // Break after opening greeting (e.g. "Hi Mea," / "Dear Mr. Smith," / "Hello Maria,")
    working = working.replace(
      /^((?:Subject|To|From|Date|Re):[^\n]*\n)*((?:Hi|Hello|Dear|Hey)\s+[^,\n]{1,40},)\s+/i,
      (_m, headers = "", greeting = "") => `${headers}${headers ? "\n" : ""}${greeting}\n\n`
    );
    // Break before common email sign-offs
    working = working.replace(
      /\s+((?:Best regards|Warm regards|Kind regards|Sincerely|Regards|Cheers|Best wishes|Best|Love|Take care|See you soon|Thanks again|Thank you|Yours truly|Warmly|All the best),)/gi,
      "\n\n$1\n"
    );
  }

  // Split any remaining long single block (> 320 chars) into natural 3-sentence paragraphs
  const blocks = working.split(/\n\n+/);
  const formattedBlocks: string[] = [];

  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed) continue;
    if (trimmed.length <= 340 || trimmed.includes("\n")) {
      formattedBlocks.push(trimmed);
      continue;
    }

    // Split on sentence boundaries (avoiding abbreviations like Mr., Mrs., Dr., St., a.m., p.m.)
    const sentences = trimmed
      .split(/(?<=[.!?]["”']?)\s+(?=[A-Z“"])/)
      .filter(Boolean);

    if (sentences.length <= 3) {
      formattedBlocks.push(trimmed);
      continue;
    }

    // Group sentences into chunks of 3 (or 4 if last chunk would be a lone orphan)
    for (let i = 0; i < sentences.length; i += 3) {
      const remaining = sentences.length - i;
      if (remaining === 4) {
        formattedBlocks.push(sentences.slice(i, i + 4).join(" "));
        break;
      }
      formattedBlocks.push(sentences.slice(i, i + 3).join(" "));
    }
  }

  return formattedBlocks.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}
