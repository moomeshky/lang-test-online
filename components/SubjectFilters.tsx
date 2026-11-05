"use client";

import React, { useRef, useEffect, useState } from "react";
import { FlagIcon } from "./FlagIcon";
import type {
  PracticeStatus,
  StructureType,
  TopicCategory,
} from "./frequencyTopicsData";

export type TimePeriodFilter =
  | "all"
  | "this_month"
  | "1_month"
  | "6_months"
  | "1_year"
  | "3_years";

export interface SubjectFiltersState {
  searchQuery: string;
  searchMode: "keyword" | "semantic";
  timePeriod: TimePeriodFilter;
  mergeSimilarEnabled: boolean;
  mergeSimilarityThreshold: number; // 20 to 98, default 80
  practiceStatus: "all" | PracticeStatus;
  structure: "all" | StructureType;
  ambiguityMax: "all" | number;
  category: "all" | TopicCategory;
  showPersianTranslation: boolean;
  showEnglishTranslation: boolean;
}

interface SubjectFiltersProps {
  filters: SubjectFiltersState;
  onChange: (next: SubjectFiltersState) => void;
  onReset: () => void;
  filteredCount: number;
  onCopyVisiblePrompts: () => void;
}

export default function SubjectFilters({
  filters,
  onChange,
  onReset,
  filteredCount,
  onCopyVisiblePrompts,
}: SubjectFiltersProps) {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [copiedFeedback, setCopiedFeedback] = useState(false);

  // "/" keyboard shortcut to focus search bar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA" &&
        document.activeElement?.tagName !== "SELECT"
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const updateField = <K extends keyof SubjectFiltersState>(
    key: K,
    val: SubjectFiltersState[K]
  ) => {
    onChange({ ...filters, [key]: val });
  };

  // Active filter chips for quick inspection
  const activeChips: { label: string; clear: () => void }[] = [];
  if (filters.timePeriod !== "all") {
    activeChips.push({
      label: `بازه: ${filters.timePeriod}`,
      clear: () => updateField("timePeriod", "all"),
    });
  }
  if (filters.mergeSimilarEnabled) {
    activeChips.push({
      label: `ادغام مشابه ≥ ${filters.mergeSimilarityThreshold}%`,
      clear: () => updateField("mergeSimilarEnabled", false),
    });
  }
  if (filters.practiceStatus !== "all") {
    activeChips.push({
      label: `وضعیت: ${filters.practiceStatus}`,
      clear: () => updateField("practiceStatus", "all"),
    });
  }
  if (filters.structure !== "all") {
    activeChips.push({
      label: `ساختار: ${filters.structure}`,
      clear: () => updateField("structure", "all"),
    });
  }
  if (filters.ambiguityMax !== "all") {
    activeChips.push({
      label: `ابهام ≤ ${filters.ambiguityMax}`,
      clear: () => updateField("ambiguityMax", "all"),
    });
  }
  if (filters.category !== "all") {
    activeChips.push({
      label: `دسته: ${filters.category}`,
      clear: () => updateField("category", "all"),
    });
  }

  const handleCopy = () => {
    onCopyVisiblePrompts();
    setCopiedFeedback(true);
    setTimeout(() => setCopiedFeedback(false), 2200);
  };

  return (
    <div dir="rtl" className="space-y-4 text-end">
      {/* 1. Search Bar with Keyword & AI Semantic Modes */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-3.5 sm:p-4 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1 flex items-center">
          <span className="absolute right-3.5 text-slate-400 pointer-events-none">
            🔍
          </span>
          <input
            ref={searchInputRef}
            type="text"
            value={filters.searchQuery}
            onChange={(e) => updateField("searchQuery", e.target.value)}
            placeholder={
              filters.searchMode === "semantic"
                ? "جستجوی معنایی AI (مثال: شکایت از همسایه، جشن تولد، سفر، کار...)"
                : "جستجو در متن اصلی، ترجمه فارسی و انگلیسی..."
            }
            className="w-full pe-10 ps-16 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-xs sm:text-sm focus:border-[var(--theme-primary)] focus:ring-2 focus:ring-[var(--theme-accent)]/20 outline-none"
          />

          <div className="absolute left-3 flex items-center gap-1.5">
            {filters.searchQuery && (
              <button
                type="button"
                onClick={() => updateField("searchQuery", "")}
                aria-label="Clear search"
                className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-800 hover:bg-rose-500 hover:text-white text-slate-600 dark:text-slate-300 flex items-center justify-center text-xs font-bold transition cursor-pointer"
              >
                ✕
              </button>
            )}
            <kbd
              title="Press / to focus search"
              className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[10px] font-mono font-bold text-slate-500"
            >
              /
            </kbd>
          </div>
        </div>

        {/* Mode Toggle Buttons: Keyword vs AI Semantic */}
        <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
          <button
            type="button"
            onClick={() => updateField("searchMode", "keyword")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
              filters.searchMode === "keyword"
                ? "bg-[var(--theme-primary)] text-white shadow-2xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
            }`}
          >
            کلمه‌ای (Keyword)
          </button>
          <button
            type="button"
            onClick={() => updateField("searchMode", "semantic")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition flex items-center gap-1.5 cursor-pointer ${
              filters.searchMode === "semantic"
                ? "bg-purple-600 text-white shadow-2xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
            }`}
          >
            <span>✨ معنایی AI (Semantic)</span>
          </button>
        </div>
      </div>

      {/* 2. Advanced 6-Facet Filter Panel */}
      <section
        aria-label="Advanced Subject Filters"
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-4 sm:p-5 space-y-4"
      >
        {/* Filter Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-extrabold text-slate-900 dark:text-white">
              🎛️ فیلترها
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300/60">
              {filteredCount} سوژه
            </span>

            {/* Active Filter Chips */}
            {activeChips.map((chip, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  onClick={chip.clear}
                  className="hover:text-rose-600 font-black cursor-pointer"
                >
                  ✕
                </button>
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={onReset}
            className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
          >
            حذف فیلترها (Reset)
          </button>
        </div>

        {/* 6 Dropdown / Facet Filters in Responsive Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* 1) بازهٔ زمانی (Time Period) */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
              ۱) بازهٔ زمانی (Time Period)
            </label>
            <select
              value={filters.timePeriod}
              onChange={(e) =>
                updateField("timePeriod", e.target.value as TimePeriodFilter)
              }
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              <option value="all">همه (All Time)</option>
              <option value="this_month">این ماه (This Month)</option>
              <option value="1_month">۱ ماه اخیر (Last 1 Month)</option>
              <option value="6_months">۶ ماه اخیر (Last 6 Months)</option>
              <option value="1_year">۱ سال اخیر (Last 1 Year)</option>
              <option value="3_years">۳ سال اخیر (Last 3 Years)</option>
            </select>
          </div>

          {/* 2) ادغام سوژه‌های مشابه (Merge Similar Topics) */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                ۲) ادغام سوژه‌های مشابه
              </label>
              <button
                type="button"
                role="switch"
                aria-checked={filters.mergeSimilarEnabled}
                onClick={() =>
                  updateField(
                    "mergeSimilarEnabled",
                    !filters.mergeSimilarEnabled
                  )
                }
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                  filters.mergeSimilarEnabled
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                }`}
              >
                {filters.mergeSimilarEnabled ? "فعال" : "غیرفعال"}
              </button>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <input
                type="range"
                min={20}
                max={98}
                step={2}
                disabled={!filters.mergeSimilarEnabled}
                value={filters.mergeSimilarityThreshold}
                onChange={(e) =>
                  updateField(
                    "mergeSimilarityThreshold",
                    Number(e.target.value)
                  )
                }
                className="flex-1 accent-emerald-600 disabled:opacity-40"
              />
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 min-w-[38px]">
                {filters.mergeSimilarityThreshold}%
              </span>
            </div>
          </div>

          {/* 3) وضعیت تمرین (Practice Status) */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
              ۳) وضعیت تمرین (Practice Status)
            </label>
            <select
              value={filters.practiceStatus}
              onChange={(e) =>
                updateField(
                  "practiceStatus",
                  e.target.value as "all" | PracticeStatus
                )
              }
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              <option value="all">همه وضعیت‌ها</option>
              <option value="practiced">✅ تمرین شده</option>
              <option value="needs_practice">📝 نیاز به تمرین</option>
              <option value="in_progress">🔄 در حال تمرین</option>
              <option value="important">⭐ مهم</option>
              <option value="skipped">❌ رد شده</option>
              <option value="none">⬜ بدون علامت</option>
            </select>
          </div>

          {/* 4) ساختار نامه (Structure - Premium badge) */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                ۴) ساختار نامه (Structure)
              </label>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                PRO ✨
              </span>
            </div>
            <select
              value={filters.structure}
              onChange={(e) =>
                updateField(
                  "structure",
                  e.target.value as "all" | StructureType
                )
              }
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              <option value="all">همه ساختارها</option>
              <option value="inviter">Inviting (inviter / دعوت)</option>
              <option value="repondre">Replying (repondre / پاسخ)</option>
              <option value="raconter">Recounting (raconter / روایت تجربه)</option>
              <option value="formel">Formal/Complaint (formel / رسمی)</option>
            </select>
          </div>

          {/* 5) سطح ابهام (Ambiguity Level - Premium badge) */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                ۵) سطح ابهام و دشواری (۱ تا ۸)
              </label>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                PRO ✨
              </span>
            </div>
            <select
              value={filters.ambiguityMax}
              onChange={(e) =>
                updateField(
                  "ambiguityMax",
                  e.target.value === "all" ? "all" : Number(e.target.value)
                )
              }
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              <option value="all">همه سطوح دشواری (۱ تا ۸)</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((lvl) => (
                <option key={lvl} value={lvl}>
                  حداکثر سطح ابهام {lvl} از ۸
                </option>
              ))}
            </select>
          </div>

          {/* 6) دسته‌بندی (Category - Premium badge) */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                ۶) دسته‌بندی موضوعی (Category)
              </label>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                PRO ✨
              </span>
            </div>
            <select
              value={filters.category}
              onChange={(e) =>
                updateField("category", e.target.value as "all" | TopicCategory)
              }
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              <option value="all">همه دسته‌بندی‌ها</option>
              <option value="Housing">Housing (مسکن و آپارتمان)</option>
              <option value="Work">Work (محیط کار و شغل)</option>
              <option value="Sports">Sports (ورزش و باشگاه)</option>
              <option value="Travel & Holidays">
                Travel &amp; Holidays (سفر و تعطیلات)
              </option>
              <option value="Celebrations">
                Celebrations (جشن تولد و مناسبت‌ها)
              </option>
              <option value="Education">Education (آموزش و دانشگاه)</option>
              <option value="Shopping/Services">
                Shopping/Services (خرید و خدمات)
              </option>
            </select>
          </div>
        </div>

        {/* Filter Footer Bar: Instant Translation Toggles + Copy Visible Prompts */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500">
              نمایش آنی ترجمه زیر کارت‌ها:
            </span>
            <button
              type="button"
              onClick={() =>
                updateField(
                  "showPersianTranslation",
                  !filters.showPersianTranslation
                )
              }
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                filters.showPersianTranslation
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
              }`}
            >
              <FlagIcon country="ir" className="w-3.5 h-2.5 rounded-xs" />
              <span>فارسی</span>
            </button>
            <button
              type="button"
              onClick={() =>
                updateField(
                  "showEnglishTranslation",
                  !filters.showEnglishTranslation
                )
              }
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                filters.showEnglishTranslation
                  ? "bg-sky-600 text-white border-sky-600"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
              }`}
            >
              <FlagIcon country="gb" className="w-3.5 h-2.5 rounded-xs" />
              <span>English</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="px-4 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-[var(--theme-primary)] hover:text-white text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-slate-700 transition cursor-pointer"
          >
            {copiedFeedback
              ? "✓ سوژه‌ها در کلیپ‌بورد کپی شدند!"
              : "📋 کپی سوژه‌های نمایش‌داده‌شده"}
          </button>
        </div>
      </section>
    </div>
  );
}

