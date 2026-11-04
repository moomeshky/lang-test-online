"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { usePlatform } from "@/components/PlatformContext";
import { HIGH_FREQUENCY_TOPICS } from "@/components/frequencyTopicsData";

const MODE_LABELS: Record<
  string,
  { en: string; fa: string; desc: string; icon: string }
> = {
  search: {
    en: "Keyword & Semantic Topic Search",
    fa: "جستجوی پیشرفته در بانک سوالات",
    desc: "Search across all prompts in English, French, and Persian.",
    icon: "🔍",
  },
  "by-month": {
    en: "Topics Organized Chronologically by Month",
    fa: "مرور سوالات به تفکیک ماه و سال برگزاری آزمون",
    desc: "Real reported exam topics grouped by exam month.",
    icon: "📅",
  },
  "by-category": {
    en: "Topics Grouped by Thematic Category",
    fa: "دسته‌بندی موضوعی سوالات آزمون",
    desc: "Housing, Workplace, Community, Technology, Travel, and Services.",
    icon: "🗂️",
  },
  "semantic-map": {
    en: "AI Semantic Topic Cluster Map",
    fa: "نقشه معنایی و خوشه‌بندی هوشمند سوژه‌ها",
    desc: "Visual cluster groups of semantically related exam prompts.",
    icon: "🕸️",
  },
  export: {
    en: "Export Topics & Saved Responses",
    fa: "دریافت خروجی PDF / JSON از سوالات و پاسخ‌ها",
    desc: "Download printable study packets and AI evaluation summaries.",
    icon: "📥",
  },
  samples: {
    en: "Verified CLB 9+ / NCLC 9+ Sample Answers",
    fa: "بانک نمونه پاسخ‌های استاندارد نمره بالا",
    desc: "Model essays with highlighted connectors and lexical upgrades.",
    icon: "🏅",
  },
  "by-structure": {
    en: "Topics by Rhetorical Structure & Register",
    fa: "تفکیک بر اساس ساختار نگارشی و لحن رسمی/دوستانه",
    desc: "Formal complaint, Informal invitation, Opinion synthesis, Requesting info.",
    icon: "📐",
  },
};

function TaskModeExplorerInner() {
  const params = useParams<{ taskId: string; mode: string }>();
  const taskId = params?.taskId || "1";
  const mode = params?.mode || "search";
  const { activeExam } = usePlatform();

  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");

  const meta = MODE_LABELS[mode] || {
    en: `Topic Explorer — ${mode}`,
    fa: "مرورگر هوشمند سوالات آزمون",
    desc: "Interactive topic explorer.",
    icon: "📚",
  };

  const isFrench = activeExam === "TCF" || activeExam === "TEF";
  const topics = HIGH_FREQUENCY_TOPICS.filter(
    (t) => t.examGroup === (isFrench ? "FR" : "EN")
  );
  const categories = Array.from(new Set(topics.map((t) => t.category)));

  const filtered = topics.filter((t) => {
    if (selectedCategory !== "ALL" && t.category !== selectedCategory) {
      return false;
    }
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      t.title.toLowerCase().includes(q) ||
      t.promptText.toLowerCase().includes(q) ||
      t.translationFa.includes(q)
    );
  });

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500">
          <Link
            href="/dashboard"
            className="font-bold hover:text-[#1e3c72] dark:hover:text-sky-400"
          >
            Dashboard
          </Link>
          <span>/</span>
          <Link
            href={`/writing/task/${taskId}`}
            className="font-bold hover:text-[#1e3c72] dark:hover:text-sky-400"
          >
            Task {taskId} Modes
          </Link>
          <span>/</span>
          <span className="font-extrabold text-slate-900 dark:text-white">
            {meta.en}
          </span>
        </div>

        <Link
          href={`/writing/task/${taskId}/by-frequency`}
          className="px-3.5 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 text-xs font-extrabold hover:bg-amber-200 transition"
        >
          🔥 Switch to High-Frequency Strategy View
        </Link>
      </div>

      {/* Header Card */}
      <section className="rounded-2xl bg-gradient-to-r from-[#1e3c72] to-[#2a5298] text-white p-6 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center text-2xl">
            {meta.icon}
          </span>
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-sky-200">
              {activeExam} • Task {taskId}
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold">{meta.en}</h1>
            <p dir="rtl" className="text-xs sm:text-sm text-amber-300 font-bold mt-0.5">
              {meta.fa}
            </p>
          </div>
        </div>

        {mode === "export" && (
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-extrabold shadow-xs transition cursor-pointer"
          >
            🖨️ Print / Save PDF ({filtered.length} Topics)
          </button>
        )}
      </section>

      {/* Filter & Search Bar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search topics in English, French, or Persian (جستجوی کلمه کلیدی)..."
          className="flex-1 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
        />

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory("ALL")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              selectedCategory === "ALL"
                ? "bg-[#1e3c72] text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            All ({topics.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                selectedCategory === cat
                  ? "bg-[#1e3c72] text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Topic List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((topic) => (
          <div
            key={topic.id}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-500 p-5 shadow-2xs flex flex-col justify-between transition"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300">
                  {topic.category} • {topic.monthsAgo}m ago
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                  {topic.frequency}x Repeated
                </span>
              </div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {topic.title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 line-clamp-3 leading-relaxed">
                {topic.promptText}
              </p>
              <p
                dir="rtl"
                className="text-xs text-sky-700 dark:text-sky-400 font-medium mt-2 text-end"
              >
                {topic.translationFa}
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-400">
                Structure: {topic.structure}
              </span>
              <Link
                href={`/writing/task/${taskId}/subject/${topic.id}`}
                className="px-3.5 py-1.5 rounded-xl bg-[#1e3c72] hover:bg-[#162d57] text-white text-xs font-extrabold transition"
              >
                ✍️ Practice &amp; AI Grade →
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function TaskModeExplorerPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto p-12 text-center text-sm text-slate-500">
          Loading Topic Mode...
        </div>
      }
    >
      <TaskModeExplorerInner />
    </Suspense>
  );
}
