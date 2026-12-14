import fs from "node:fs";
import path from "node:path";

const DEFAULT_CURATION_PATH = path.join(process.cwd(), "data", "celpip_w1_curation.json");

export function loadW1Curation(curationPath = DEFAULT_CURATION_PATH) {
  if (!fs.existsSync(curationPath)) {
    throw new Error(`CELPIP W1 curation file not found: ${curationPath}`);
  }
  const parsed = JSON.parse(fs.readFileSync(curationPath, "utf-8"));
  if (!parsed || typeof parsed !== "object") {
    throw new Error(`Invalid CELPIP W1 curation JSON in ${curationPath}`);
  }
  return parsed;
}

function stripTags(str) {
  return String(str || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanBullet(str) {
  return stripTags(str).replace(/^[•\-–*]+\s*/, "").trim();
}

export function parseCleanW1Prompt(rawText, rowId) {
  let s = String(rawText || "").trim();
  const idNum = Number(rowId);
  const hasHtml = /<\/?(?:br|ul|li|p|div)\b/i.test(s);

  let promptText = "";
  let emailBullets = [];

  if (hasHtml && /<ul\b/i.test(s)) {
    // Case 1: HTML-duplicated Golden rows with <ul><li> (3568..4455)
    emailBullets = [...s.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)]
      .map((m) => cleanBullet(m[1]))
      .filter(Boolean);

    const ulIdx = s.search(/<ul\b/i);
    let beforeUl = s.slice(0, ulIdx);

    // Remove stray section header before the HTML copy (3870, 4427, 4455)
    beforeUl = beforeUl.replace(
      /^(?:Apartment security survey|Construction Safety Concern|Recommending a Book)\s+/i,
      ""
    );
    beforeUl = beforeUl.replace(
      /(?:Apartment security survey|Construction Safety Concern|Recommending a Book)\s*(?:<\/?br\s*\/?>\s*)+/gi,
      ""
    );

    const head = beforeUl.slice(0, 40).trim();
    const dupIdx = beforeUl.indexOf(head, 30);
    if (dupIdx === -1) {
      throw new Error(`Case 1 dup boundary not found for row ${idNum}`);
    }

    const secondCopyPreUl = beforeUl.slice(dupIdx);
    const parts = secondCopyPreUl
      .split(/(?:<\/?br\s*\/?>\s*)+/i)
      .map((part) => stripTags(part))
      .filter(Boolean);

    promptText = parts.join("\n\n").trim();
  } else if (hasHtml) {
    // Case 2: HTML-duplicated Golden rows without <ul><li> (4483..5101)
    let cleaned = s.replace(/\s*Words:\s*\*NOTE:[\s\S]*$/i, "").trim();
    const head = cleaned.slice(0, 40).trim();
    const dupIdx = cleaned.indexOf(head, 30);
    if (dupIdx === -1) {
      throw new Error(`Case 2 dup boundary not found for row ${idNum}`);
    }

    const secondCopy = cleaned.slice(dupIdx);
    const segs = secondCopy
      .split(/(?:<\/?br\s*\/?>\s*)+/i)
      .map((part) => stripTags(part))
      .filter(Boolean);

    if (idNum === 4762 && segs.length === 2) {
      promptText = segs[0];
      emailBullets = segs[1]
        .split(/(?<=\.)(?=[A-Z])/)
        .map((b) => cleanBullet(b))
        .filter(Boolean);
    } else if ((idNum === 4655 || idNum === 4728 || idNum === 4896) && segs.length === 4) {
      promptText = segs[0];
      emailBullets = segs.slice(1).map((b) => cleanBullet(b)).filter(Boolean);
    } else if (segs.length >= 5) {
      promptText = [segs[0], segs[1]].join("\n\n").trim();
      emailBullets = segs.slice(2).map((b) => cleanBullet(b)).filter(Boolean);
    } else {
      throw new Error(`Case 2 unexpected segment count (${segs.length}) for row ${idNum}`);
    }
  } else {
    // Case 3: Plain CELPIP Mad rows (5216..5253)
    let cleaned = s
      .replace(/^(?:Vocabulary\s+)+/i, "")
      .replace(
        /\s*Write an email to the agency in about 150-200 words\.\s*Your email should do the following things:\s*\*NOTE:[\s\S]*$/i,
        ""
      )
      .trim();

    // Peel off footnote on 5232 (* "Layout" means...)
    let layoutNote = "";
    const noteMatch = cleaned.match(/\s*(\*\s*[“"]Layout[”"][\s\S]*)$/i);
    if (noteMatch) {
      layoutNote = noteMatch[1].trim();
      cleaned = cleaned.slice(0, noteMatch.index).trim();
    }

    const splitMatch = cleaned.match(/((?:include|do)\s+the\s+following\s+things:)\s*([\s\S]+)$/i);
    if (!splitMatch) {
      throw new Error(`Case 3 could not locate bullet intro for row ${idNum}`);
    }

    const introEndIdx = splitMatch.index + splitMatch[1].length;
    promptText = cleaned.slice(0, introEndIdx).trim();
    if (layoutNote) {
      promptText = `${promptText}\n\nNote: ${layoutNote.replace(/^\*\s*/, "")}`;
    }

    const bulletTail = splitMatch[2].trim();
    emailBullets = bulletTail
      .split(/(?<=[.!?])\s+(?=[A-Z])/)
      .map((b) => cleanBullet(b))
      .filter(Boolean);
  }

  // Self-validation assertions
  const combined = `${promptText}\n${emailBullets.join("\n")}`;
  if (/<[^>]+>/.test(combined)) {
    throw new Error(`Validation failed (HTML tag leaked) for row ${idNum}`);
  }
  if (
    /\*NOTE:|Reset Test|AI \(\d+ Seconds\)|^\s*Vocabulary\b|Apartment security survey|\bBack\s*$/i.test(
      combined
    )
  ) {
    throw new Error(`Validation failed (UI chrome leaked) for row ${idNum}`);
  }
  if (promptText.length < 70) {
    throw new Error(`Validation failed (prompt too short: ${promptText.length}) for row ${idNum}`);
  }
  const opener = promptText.slice(0, 40).trim();
  if (opener.length >= 25 && promptText.indexOf(opener, 25) !== -1) {
    throw new Error(`Validation failed (duplicated opener) for row ${idNum}`);
  }
  if (emailBullets.length < 3 || emailBullets.length > 4) {
    throw new Error(
      `Validation failed (expected 3-4 bullets, got ${emailBullets.length}) for row ${idNum}`
    );
  }

  return { prompt_text: promptText, email_bullets: emailBullets };
}
