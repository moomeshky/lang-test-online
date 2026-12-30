"use client";

import React from "react";
import Link from "next/link";

export interface PteTaskPillItem {
  code: string;
  slug: string;
  label: string;
  name: string;
}

export const PTE_INLINE_SKILL_TASKS: Record<
  "speaking" | "writing" | "reading" | "listening",
  PteTaskPillItem[]
> = {
  speaking: [
    { code: "ra", slug: "read_aloud", label: "RA", name: "Read Aloud" },
    { code: "rs", slug: "repeat_sentence", label: "RS", name: "Repeat Sentence" },
    { code: "di", slug: "describe_image", label: "DI", name: "Describe Image" },
    { code: "rts", slug: "respond_situation", label: "RTS", name: "Respond to a Situation" },
    { code: "asq", slug: "answer_short_question", label: "ASQ", name: "Answer Short Question" },
  ],
  writing: [
    { code: "swt", slug: "summarize_written_text", label: "SWT", name: "Summarize Written Text" },
    { code: "we", slug: "write_email", label: "WE", name: "Write Email" },
  ],
  reading: [
    { code: "fib_rw", slug: "fib_rw", label: "FIB-RW", name: "Reading & Writing: Fill in the Blanks" },
    { code: "mcm_r", slug: "mcm_r", label: "MCM", name: "Multiple Choice, Multiple Answers" },
    { code: "ro", slug: "ro", label: "RO", name: "Re-order Paragraphs" },
    { code: "fib_r", slug: "fib_r", label: "FIB-R", name: "Reading: Fill in the Blanks" },
    { code: "mcs_r", slug: "mcs_r", label: "MCS", name: "Multiple Choice, Single Answer" },
  ],
  listening: [
    { code: "sst", slug: "sst", label: "SST", name: "Summarize Spoken Text" },
    { code: "mcm_l", slug: "mcm_l", label: "MCM", name: "Multiple Choice, Multiple Answers" },
    { code: "fib_l", slug: "fib_l", label: "FIB-L", name: "Fill in the Blanks" },
    { code: "mcs_l", slug: "mcs_l", label: "MCS", name: "Multiple Choice, Single Answer" },
    { code: "smw", slug: "smw", label: "SMW", name: "Select Missing Word" },
    { code: "hiw", slug: "hiw", label: "HIW", name: "Highlight Incorrect Words" },
    { code: "wfd", slug: "wfd", label: "WFD", name: "Write from Dictation" },
  ],
};

function normalizePteTaskKey(raw?: string | number): string {
  const s = String(raw ?? "").trim().toLowerCase().replace(/-/g, "_");
  const aliases: Record<string, string> = {
    read_aloud: "ra",
    repeat_sentence: "rs",
    describe_image: "di",
    respond_situation: "rts",
    respond_to_a_situation: "rts",
    answer_short_question: "asq",
    summarize_written_text: "swt",
    write_email: "we",
    summarize_spoken_text: "sst",
    rw_fill_in_blanks: "fib_rw",
    r_fill_in_blanks: "fib_r",
    l_fill_in_blanks: "fib_l",
    reorder_paragraphs: "ro",
    reorder: "ro",
    r_mc_multiple: "mcm_r",
    r_mc_single: "mcs_r",
    l_mc_multiple: "mcm_l",
    l_mc_single: "mcs_l",
    select_missing_word: "smw",
    highlight_incorrect_words: "hiw",
    write_from_dictation: "wfd",
  };
  return aliases[s] || s;
}

export interface PteInlineTaskSwitcherProps {
  skill?: string;
  activeTaskId?: string | number;
  modeParam?: string;
  className?: string;
}

export default function PteInlineTaskSwitcher({
  skill,
  activeTaskId,
  modeParam,
  className = "",
}: PteInlineTaskSwitcherProps) {
  const normalizedSkill = String(skill || "").toLowerCase().trim() as
    | "speaking"
    | "writing"
    | "reading"
    | "listening";
  const tasks = PTE_INLINE_SKILL_TASKS[normalizedSkill];
  if (!tasks) return null;

  const activeCode = normalizePteTaskKey(activeTaskId);
  const querySuffix = modeParam ? `?mode=${encodeURIComponent(modeParam)}` : "";

  return (
    <nav
      dir="rtl"
      aria-label="تغییر تسک"
      className={`flex items-center justify-start lg:justify-center lg:flex-1 gap-2 overflow-x-auto whitespace-nowrap max-w-full py-0.5 lg:py-0 ${className}`}
    >
      <span className="text-[11px] font-bold text-[var(--text-muted)] whitespace-nowrap shrink-0">
        تغییر تسک:
      </span>
      <div
        dir="ltr"
        className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-[var(--theme-surface)] border border-[var(--card-border)] shrink-0"
      >
        {tasks.map((t) => {
          const isActive = activeCode === t.code;
          const href = `/practice/pte-core/${normalizedSkill}/${t.slug}${querySuffix}`;
          return (
            <Link
              key={t.code}
              href={href}
              title={`${t.label} — ${t.name}`}
              aria-current={isActive ? "page" : undefined}
              className={`px-2.5 py-1 rounded-lg text-xs font-en font-extrabold transition whitespace-nowrap shrink-0 ${
                isActive
                  ? "bg-indigo-600 text-white shadow-xs dark:bg-indigo-500 dark:text-white"
                  : "text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--card-bg)]"
              }`}
            >
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
