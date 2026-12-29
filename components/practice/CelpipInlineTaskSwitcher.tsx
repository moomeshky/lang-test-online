"use client";

import React from "react";
import Link from "next/link";

export interface CelpipTaskPillItem {
  num: string;
  label: string;
  name: string;
}

export const CELPIP_INLINE_SKILL_TASKS: Record<
  "speaking" | "listening" | "reading" | "writing",
  {
    prefix: string;
    tasks: CelpipTaskPillItem[];
  }
> = {
  speaking: {
    prefix: "S",
    tasks: [
      { num: "1", label: "S1", name: "Giving Advice (ارائه مشاوره)" },
      { num: "2", label: "S2", name: "Personal Experience (تجربه شخصی)" },
      { num: "3", label: "S3", name: "Describing a Scene (توصیف صحنه)" },
      { num: "4", label: "S4", name: "Making Predictions (پیش‌بینی آینده)" },
      { num: "5", label: "S5", name: "Comparing & Persuading (مقایسه و متقاعدسازی)" },
      { num: "6", label: "S6", name: "Difficult Situation (موقعیت دشوار)" },
      { num: "7", label: "S7", name: "Expressing Opinions (بیان نظر)" },
      { num: "8", label: "S8", name: "Unusual Situation (موقعیت غیرعادی)" },
    ],
  },
  listening: {
    prefix: "L",
    tasks: [
      { num: "1", label: "L1", name: "Problem Solving (حل مسئله)" },
      { num: "2", label: "L2", name: "Daily Life Conversation (مکالمه روزمره)" },
      { num: "3", label: "L3", name: "Listening for Information (شنیدن برای اطلاعات)" },
      { num: "4", label: "L4", name: "News Item (گزارش خبری)" },
      { num: "5", label: "L5", name: "Discussion (بحث گروهی)" },
      { num: "6", label: "L6", name: "Viewpoints (دیدگاه‌ها)" },
    ],
  },
  reading: {
    prefix: "R",
    tasks: [
      { num: "1", label: "R1", name: "Correspondence (مکاتبات)" },
      { num: "2", label: "R2", name: "Apply a Diagram (کاربرد نمودار)" },
      { num: "3", label: "R3", name: "Information (درک اطلاعات)" },
      { num: "4", label: "R4", name: "Viewpoints (دیدگاه‌ها)" },
    ],
  },
  writing: {
    prefix: "W",
    tasks: [
      { num: "1", label: "W1", name: "Writing an Email (نوشتن ایمیل)" },
      { num: "2", label: "W2", name: "Survey Response (پاسخ به نظرسنجی)" },
    ],
  },
};

export interface CelpipInlineTaskSwitcherProps {
  skill?: string;
  activeTaskId?: string | number;
  modeParam?: string;
  className?: string;
}

export default function CelpipInlineTaskSwitcher({
  skill,
  activeTaskId,
  modeParam,
  className = "",
}: CelpipInlineTaskSwitcherProps) {
  const normalizedSkill = String(skill || "").toLowerCase().trim() as
    | "speaking"
    | "listening"
    | "reading"
    | "writing";
  const meta = CELPIP_INLINE_SKILL_TASKS[normalizedSkill];
  if (!meta) return null;

  const activeNum = String(activeTaskId ?? "").replace(/\D/g, "");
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
        {meta.tasks.map((t) => {
          const isActive = activeNum === t.num;
          const href = `/practice/celpip/${normalizedSkill}/${t.num}${querySuffix}`;
          return (
            <Link
              key={t.label}
              href={href}
              title={`${t.label} — ${t.name}`}
              aria-current={isActive ? "page" : undefined}
              className={`px-2.5 py-1 rounded-lg text-xs font-en font-extrabold transition whitespace-nowrap shrink-0 ${
                isActive
                  ? "bg-slate-900 text-white shadow-xs dark:bg-white dark:text-slate-950"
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
