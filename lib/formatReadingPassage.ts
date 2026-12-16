/**
 * Preserves authentic CELPIP Reading passage text without artificially breaking
 * paragraphs into arbitrary sentence chunks. Only restores structural line breaks
 * for Part 3 A–E paragraph labels and collapsed email headers/greetings/sign-offs.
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

  // If text already has explicit paragraph breaks, preserve them verbatim
  if (/\n\s*\n/.test(text)) {
    return text.replace(/\n{3,}/g, "\n\n").trim();
  }

  let working = text.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();

  // Part 1 & Part 2: Format email headers, greetings, and sign-offs only (do NOT split body paragraphs)
  if (partNumber === 1 || partNumber === 2) {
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
