"use client";

import React from "react";
import Link from "next/link";
import {
  PRACTICE_STATUS_META,
  type FrequencyTopic,
  type PracticeStatus,
} from "./frequencyTopicsData";
import { FlagIcon } from "./FlagIcon";

interface FrequencyTopicCardProps {
  topic: FrequencyTopic;
  rank: number;
  taskId: string;
  status: PracticeStatus;
  onStatusChange: (topicId: string, nextStatus: PracticeStatus) => void;
  showPersian: boolean;
  showEnglish: boolean;
}

export default function FrequencyTopicCard({
  topic,
  rank,
  taskId,
  status,
  onStatusChange,
  showPersian,
  showEnglish,
}: FrequencyTopicCardProps) {
  const statusMeta = PRACTICE_STATUS_META[status || "none"];
  const isFrench = topic.examGroup === "FR";

  return (
    <article className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 hover:border-[#1e3c72] dark:hover:border-sky-500 shadow-xs hover:shadow-md transition-all p-5 flex flex-col justify-between gap-4">
      <div className="space-y-3">
        {/* Top Row: Rank + Frequency Badge + Metadata + Status Mark Selector */}
        <div
          dir="rtl"
          className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-[#1e3c72] text-white font-mono text-xs font-black flex items-center justify-center">
              #{rank}
            </span>

            {/* Frequency Badge */}
            <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300/60">
              🔥 {topic.frequency}x {isFrench ? "fois / تکرار" : "تکرار"}
            </span>

            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {topic.category}
            </span>

            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
              {topic.structure}
            </span>

            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500">
              ابهام: {topic.ambiguityLevel}/8
            </span>
          </div>

          {/* Status Mark Selector on Card Corner */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1.5"
          >
            <select
              aria-label="Practice Status Selector"
              value={status}
              onChange={(e) =>
                onStatusChange(topic.id, e.target.value as PracticeStatus)
              }
              className={`px-2.5 py-1 rounded-xl border text-xs font-bold cursor-pointer outline-none ${statusMeta.badgeClass}`}
            >
              <option value="none">⬜ بدون علامت</option>
              <option value="practiced">✅ تمرین شده</option>
              <option value="needs_practice">📝 نیاز به تمرین</option>
              <option value="in_progress">🔄 در حال تمرین</option>
              <option value="important">⭐ مهم</option>
              <option value="skipped">❌ رد شده</option>
            </select>
          </div>
        </div>

        {/* Clickable Body Navigating to /writing/task/[taskId]/subject/[subjectId] */}
        <Link
          href={`/writing/task/${taskId}/subject/${topic.id}`}
          className="block space-y-2.5 group"
        >
          {/* Bold Topic Title & Full Prompt Text (dir="ltr") */}
          <div dir="ltr" className="text-start space-y-1.5">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white group-hover:text-[#1e3c72] dark:group-hover:text-sky-400 transition-colors">
              {topic.title}
            </h3>
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {topic.promptText}
            </p>
          </div>

          {/* Toggleable Persian Translation (dir="rtl") */}
          {showPersian && (
            <div
              dir="rtl"
              className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/60 text-end"
            >
              <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center justify-end gap-1.5 mb-1">
                <span>ترجمه فارسی صورت سوال:</span>
                <FlagIcon country="ir" className="w-3.5 h-2.5 rounded-xs" />
              </span>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {topic.translationFa}
              </p>
            </div>
          )}

          {/* Toggleable English Translation (dir="ltr") */}
          {showEnglish && (
            <div
              dir="ltr"
              className="p-3.5 rounded-xl bg-sky-50/60 dark:bg-sky-950/25 border border-sky-200/80 dark:border-sky-800/60 text-start"
            >
              <span className="text-[10px] font-bold uppercase text-sky-700 dark:text-sky-400 flex items-center gap-1.5 mb-1">
                <FlagIcon country="gb" className="w-3.5 h-2.5 rounded-xs" />
                <span>English Translation / Summary:</span>
              </span>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {topic.translationEn}
              </p>
            </div>
          )}
        </Link>
      </div>

      {/* Footer Link */}
      <div
        dir="rtl"
        className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-bold text-[#1e3c72] dark:text-sky-400"
      >
        <Link
          href={`/writing/task/${taskId}/subject/${topic.id}`}
          className="hover:underline flex items-center gap-1.5"
        >
          <span>✍️ ورود به صفحه تمرین و پاسخ‌های این سوژه</span>
          <span>←</span>
        </Link>
        <span className="text-[11px] text-slate-400 font-normal">
          آخرین گزارش در آزمون: {topic.monthsAgo} ماه پیش
        </span>
      </div>
    </article>
  );
}

