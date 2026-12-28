"use client";

import React, { useMemo } from "react";

interface FormattedListeningTranscriptProps {
  text: string;
  className?: string;
}

interface ParsedTurn {
  kind: "section" | "turn" | "paragraph";
  speaker?: string;
  text: string;
}

const ROLE_SPEAKER_LABELS =
  "MAN|WOMAN|SPEAKER|HOST|GUEST|REPORTER|NEWSREADER|NARRATOR|MANAGER|INTERVIEWER|CLERK|DOCTOR|TEACHER|STUDENT|EMPLOYEE|COLLEAGUE|AGENT|CALLER|CUSTOMER|REPRESENTATIVE|HOMEOWNER|ANNOUNCER|MODERATOR|EXPERT|OFFICER|ASSISTANT|RECEPTIONIST|LIBRARIAN|PHARMACIST|NURSE|COACH|TRAINER|DRIVER|GUIDE|CHEF|LANDLORD|TENANT|NEIGHBOUR|NEIGHBOR|FRIEND|BOSS|SUPERVISOR|DIRECTOR|PROFESSOR|PRINCIPAL|COUNSELOR|COUNSELLOR|DENTIST|LAWYER|ACCOUNTANT|MECHANIC|TECHNICIAN|ENGINEER";

const SPEAKER_CUE_PATTERN = new RegExp(
  `(?:^|\\n|\\s+)((?:${ROLE_SPEAKER_LABELS})(?:\\s+[A-C1-3])?(?:\\s*\\([^)]{1,28}\\))?)\\s*:`,
  "gi"
);

const NON_SPEAKER_PROPER_WORDS = new Set([
  "Note",
  "Warning",
  "Example",
  "Tip",
  "Hint",
  "Question",
  "Answer",
  "Option",
  "Part",
  "Section",
  "Task",
  "Intro",
  "Introduction",
  "Summary",
  "Conclusion",
  "Important",
  "Remember",
  "Attention",
  "Update",
  "Breaking",
  "News",
  "Date",
  "Time",
  "Location",
  "Subject",
  "From",
  "To",
  "Re",
  "Dear",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]);

// Matches capitalized proper-name speaker cues (e.g. "Eric:", "Isabella:", "Marie:", "Dr. Patel:", "Eric and Isabella:")
// when preceded by start-of-line or sentence-ending punctuation.
const PROPER_NAME_SPEAKER_INLINE_RE =
  /(^|\n|[.!?…"”]\s+)((?:(?:Mr\.|Mrs\.|Ms\.|Dr\.)\s+)?[A-Z][a-z]{1,20}(?:\s+and\s+[A-Z][a-z]{1,20})?(?:\s*\([^)]{1,28}\))?)\s*:/g;

const PROPER_NAME_SPEAKER_LINE_RE =
  /^((?:(?:Mr\.|Mrs\.|Ms\.|Dr\.)\s+)?[A-Z][a-z]{1,20}(?:\s+and\s+[A-Z][a-z]{1,20})?(?:\s*\([^)]{1,28}\))?)\s*:\s*(.*)$/;

function isLikelyProperNameSpeaker(label: string): boolean {
  const clean = label.replace(/\s*\([^)]*\)\s*$/, "").trim();
  const firstWord = clean.split(/\s+/)[0] || "";
  if (!firstWord || NON_SPEAKER_PROPER_WORDS.has(firstWord)) return false;
  return true;
}

const INTRO_PREFIX_RE =
  /^(?:You will (?:hear|watch|listen)|Listen to|Watch the|In this (?:conversation|discussion|news|report|recording))/i;

function parseListeningTranscript(raw: string): {
  intro: string | null;
  items: ParsedTurn[];
} {
  const normalized = String(raw || "").replace(/\r\n/g, "\n").trim();
  if (!normalized) return { intro: null, items: [] };

  // Insert clean newline breaks before inline speaker cues (roles + proper names) and [Section N] markers
  const withBreaks = normalized
    .replace(/\s*(\[Section\s+\d+\])\s*/gi, "\n$1\n")
    .replace(SPEAKER_CUE_PATTERN, (_match, label) => {
      const cleanLabel = String(label || "").trim();
      return `\n${cleanLabel}: `;
    })
    .replace(PROPER_NAME_SPEAKER_INLINE_RE, (fullMatch, prefix, label) => {
      const cleanLabel = String(label || "").trim();
      if (!isLikelyProperNameSpeaker(cleanLabel)) return fullMatch;
      const trimmedPrefix = String(prefix || "").replace(/\s+$/, "");
      return `${trimmedPrefix}\n${cleanLabel}: `;
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const rawLines = withBreaks.split(/\n+/).map((l) => l.trim()).filter(Boolean);

  let intro: string | null = null;
  const items: ParsedTurn[] = [];
  let seenFirstSpeaker = false;

  const lineSpeakerRe = new RegExp(
    `^((?:${ROLE_SPEAKER_LABELS})(?:\\s+[A-C1-3])?(?:\\s*\\([^)]{1,28}\\))?)\\s*:\\s*(.*)$`,
    "i"
  );

  for (const line of rawLines) {
    if (/^\[Section\s+\d+\]$/i.test(line)) {
      seenFirstSpeaker = true;
      items.push({ kind: "section", text: line });
      continue;
    }

    const m = line.match(lineSpeakerRe);
    if (m) {
      seenFirstSpeaker = true;
      const speaker = m[1].trim();
      const body = m[2].trim();
      if (body) {
        items.push({ kind: "turn", speaker, text: body });
      }
      continue;
    }

    const pm = line.match(PROPER_NAME_SPEAKER_LINE_RE);
    if (pm && isLikelyProperNameSpeaker(pm[1].trim())) {
      seenFirstSpeaker = true;
      const speaker = pm[1].trim();
      const body = pm[2].trim();
      if (body) {
        items.push({ kind: "turn", speaker, text: body });
      }
      continue;
    }

    if (!seenFirstSpeaker && !intro && INTRO_PREFIX_RE.test(line)) {
      intro = line;
      continue;
    }

    // If this line follows a turn and has no speaker cue, append cleanly or add as paragraph
    if (items.length > 0 && items[items.length - 1].kind === "turn" && !seenFirstSpeaker) {
      items[items.length - 1].text += ` ${line}`;
    } else {
      items.push({ kind: "paragraph", text: line });
    }
  }

  return { intro, items };
}

export default function FormattedListeningTranscript({
  text,
  className = "",
}: FormattedListeningTranscriptProps) {
  const { intro, items } = useMemo(() => parseListeningTranscript(text), [text]);

  if (!intro && items.length === 0) return null;

  return (
    <div dir="ltr" className={`space-y-3.5 text-left font-en text-[15px] sm:text-[15.5px] leading-[1.85] ${className}`}>
      {intro && (
        <div className="px-3 py-2 rounded-md bg-slate-100/90 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[13px] italic text-slate-600 dark:text-slate-300 leading-relaxed">
          <span className="not-italic font-bold text-slate-700 dark:text-slate-200 mr-1.5">
            Intro:
          </span>
          {intro}
        </div>
      )}

      <div className="space-y-3.5">
        {items.map((item, idx) => {
          if (item.kind === "section") {
            return (
              <div
                key={idx}
                className="pt-2 first:pt-0 text-[11px] font-extrabold uppercase tracking-wide text-[#1d557e] dark:text-sky-400 border-b border-slate-200/80 dark:border-slate-700/80 pb-0.5"
              >
                {item.text.replace(/^\[|\]$/g, "")}
              </div>
            );
          }
          if (item.kind === "turn" && item.speaker) {
            return (
              <p key={idx} className="m-0">
                <strong className="font-bold text-slate-900 dark:text-slate-100 mr-1.5">
                  {item.speaker}:
                </strong>
                <span>{item.text}</span>
              </p>
            );
          }
          return (
            <p key={idx} className="m-0">
              {item.text}
            </p>
          );
        })}
      </div>
    </div>
  );
}
