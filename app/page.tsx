"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  usePlatform,
  type ExamType,
  type LanguageCode,
} from "@/components/PlatformContext";
import { FlagIcon } from "@/components/FlagIcon";

export default function LanguagePortalPage() {
  const router = useRouter();
  const { setActiveLanguage, setActiveExam } = usePlatform();
  const [savedExam, setSavedExam] = useState<ExamType | null>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("lang_active_exam") as ExamType | null;
      if (
        stored &&
        ["CELPIP", "PTE Core", "TCF", "TEF"].includes(stored)
      ) {
        setSavedExam(stored);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleLaunchExam = (_lang: LanguageCode, exam: ExamType) => {
    setActiveExam(exam);
    const examKey = exam === "PTE Core" ? "pte" : exam.toLowerCase();
    router.push(`/practice/${examKey}/mode-select`);
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center px-4 sm:px-6 py-8">
      <div className="w-full max-w-4xl mx-auto space-y-7">
        {/* 1. Header */}
        <header className="text-center space-y-2">
          <h1
            dir="rtl"
            className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight"
          >
            انتخاب زبان و آزمون هدف
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
            آزمون مورد نظر خود را انتخاب کنید تا حالت آزمون (شبیه‌ساز رسمی یا تمرینی-آموزشی) را مشخص نمایید.
          </p>
        </header>

        {/* 2. Symmetrical 2x2 Language & Exam Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Card 1: English */}
          <div className="group rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-500/80 dark:hover:border-sky-500/80 p-6 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between gap-5">
            {/* Language Header Box (Flags next to Language Name) */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-16 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/70 border border-sky-200/70 dark:border-sky-800/70 flex items-center justify-center gap-1.5 shrink-0 shadow-2xs">
                  <FlagIcon country="gb" className="w-6 h-4 rounded-xs shadow-xs object-cover" />
                  <FlagIcon country="ca" className="w-6 h-4 rounded-xs shadow-xs object-cover" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    English
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <span
                    dir="rtl"
                    className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300"
                  >
                    زبان انگلیسی
                  </span>
                </div>
              </div>

              <span
                dir="rtl"
                className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/60 shrink-0 flex items-center gap-1.5"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>۲ آزمون فعال</span>
              </span>
            </div>

            {/* Exam Names Box (No flags on exam names, perfectly aligned) */}
            <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="text-[11px] font-bold text-slate-400 dark:text-slate-500 flex items-center justify-between">
                <span>آزمون‌های در دسترس:</span>
                <span className="text-[10px] text-slate-400">کلیک جهت شروع</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleLaunchExam("en", "CELPIP")}
                  className="h-11 px-4 rounded-xl bg-[#1e3c72] hover:bg-[#162d57] text-white text-xs sm:text-sm font-bold shadow-2xs hover:shadow-xs transition-all cursor-pointer flex items-center justify-between group/btn"
                >
                  <span>CELPIP</span>
                  <span className="text-slate-300 group-hover/btn:text-white transition-transform group-hover/btn:-translate-x-1">→</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleLaunchExam("en", "PTE Core")}
                  className="h-11 px-4 rounded-xl bg-slate-100 hover:bg-sky-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold shadow-2xs hover:shadow-xs transition-all cursor-pointer flex items-center justify-between group/btn"
                >
                  <span>PTE Core</span>
                  <span className="text-slate-400 group-hover/btn:text-sky-600 dark:group-hover/btn:text-white transition-transform group-hover/btn:-translate-x-1">→</span>
                </button>
              </div>

              <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
                <span>در حال آماده‌سازی:</span>
                <span className="px-2 py-0.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  IELTS Academic &amp; General
                </span>
              </div>
            </div>
          </div>

          {/* Card 2: Français */}
          <div className="group rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500/80 dark:hover:border-indigo-500/80 p-6 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between gap-5">
            {/* Language Header Box (Flags next to Language Name) */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-16 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200/70 dark:border-indigo-800/70 flex items-center justify-center gap-1.5 shrink-0 shadow-2xs">
                  <FlagIcon country="fr" className="w-6 h-4 rounded-xs shadow-xs object-cover" />
                  <FlagIcon country="ca" className="w-6 h-4 rounded-xs shadow-xs object-cover" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    Français
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <span
                    dir="rtl"
                    className="text-sm font-bold text-slate-600 dark:text-slate-300"
                  >
                    زبان فرانسه
                  </span>
                </div>
              </div>

              <span
                dir="rtl"
                className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/60 shrink-0 flex items-center gap-1.5"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>۲ آزمون فعال</span>
              </span>
            </div>

            {/* Exam Names Box (No flags on exam names, perfectly aligned) */}
            <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="text-[11px] font-bold text-slate-400 dark:text-slate-500 flex items-center justify-between">
                <span>آزمون‌های در دسترس:</span>
                <span className="text-[10px] text-slate-400">کلیک جهت شروع</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleLaunchExam("fr", "TCF")}
                  className="h-11 px-4 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs sm:text-sm font-bold shadow-2xs hover:shadow-xs transition-all cursor-pointer flex items-center justify-between group/btn"
                >
                  <span>TCF Canada</span>
                  <span className="text-indigo-200 group-hover/btn:text-white transition-transform group-hover/btn:-translate-x-1">→</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleLaunchExam("fr", "TEF")}
                  className="h-11 px-4 rounded-xl bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold shadow-2xs hover:shadow-xs transition-all cursor-pointer flex items-center justify-between group/btn"
                >
                  <span>TEF Canada</span>
                  <span className="text-slate-400 group-hover/btn:text-indigo-600 dark:group-hover/btn:text-white transition-transform group-hover/btn:-translate-x-1">→</span>
                </button>
              </div>

              <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
                <span>در حال آماده‌سازی:</span>
                <span className="px-2 py-0.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  DELF / DALF (CEFR)
                </span>
              </div>
            </div>
          </div>

          {/* Card 3: Deutsch */}
          <div className="rounded-2xl bg-slate-50/80 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800/80 p-6 flex flex-col justify-between gap-5 opacity-85 select-none">
            {/* Language Header Box (Flag next to Language Name) */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-16 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 shadow-2xs">
                  <FlagIcon country="de" className="w-6 h-4 rounded-xs shadow-xs object-cover" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-base sm:text-lg font-bold text-slate-700 dark:text-slate-300">
                    Deutsch
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <span
                    dir="rtl"
                    className="text-sm font-bold text-slate-500 dark:text-slate-400"
                  >
                    زبان آلمانی
                  </span>
                </div>
              </div>

              <span
                dir="rtl"
                className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300/60 dark:border-slate-700 shrink-0"
              >
                به‌زودی
              </span>
            </div>

            {/* Exam Names Box (No flags on exam names, perfectly aligned) */}
            <div className="space-y-3 pt-4 border-t border-slate-200/60 dark:border-slate-800">
              <div className="text-[11px] font-bold text-slate-400 dark:text-slate-500 flex items-center justify-between">
                <span>آزمون‌های این بخش:</span>
                <span className="text-[10px] text-slate-400">به‌زودی</span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="h-11 px-2 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-center text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs">
                  Goethe
                </div>
                <div className="h-11 px-2 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-center text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs">
                  TestDaF
                </div>
                <div className="h-11 px-2 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-center text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs">
                  Telc
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
                <span>سطوح ارزیابی:</span>
                <span className="px-2 py-0.5 rounded-lg bg-white/60 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  B1, B2, C1 (CEFR)
                </span>
              </div>
            </div>
          </div>

          {/* Card 4: Español */}
          <div className="rounded-2xl bg-slate-50/80 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800/80 p-6 flex flex-col justify-between gap-5 opacity-85 select-none">
            {/* Language Header Box (Flag next to Language Name) */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-16 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 shadow-2xs">
                  <FlagIcon country="es" className="w-6 h-4 rounded-xs shadow-xs object-cover" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-base sm:text-lg font-bold text-slate-700 dark:text-slate-300">
                    Español
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <span
                    dir="rtl"
                    className="text-sm font-bold text-slate-500 dark:text-slate-400"
                  >
                    زبان اسپانیایی
                  </span>
                </div>
              </div>

              <span
                dir="rtl"
                className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300/60 dark:border-slate-700 shrink-0"
              >
                به‌زودی
              </span>
            </div>

            {/* Exam Names Box (No flags on exam names, perfectly aligned) */}
            <div className="space-y-3 pt-4 border-t border-slate-200/60 dark:border-slate-800">
              <div className="text-[11px] font-bold text-slate-400 dark:text-slate-500 flex items-center justify-between">
                <span>آزمون‌های این بخش:</span>
                <span className="text-[10px] text-slate-400">به‌زودی</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="h-11 px-3 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-center text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs">
                  DELE
                </div>
                <div className="h-11 px-3 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-center text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs">
                  SIELE
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
                <span>سطوح ارزیابی:</span>
                <span className="px-2 py-0.5 rounded-lg bg-white/60 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  DELE A1 - C2
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Quick Resume Bar (Bottom of the grid) */}
        {savedExam && (
          <div className="pt-2 flex justify-center">
            <Link
              href="/dashboard"
              dir="rtl"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-500 dark:hover:border-sky-500 text-xs font-bold text-slate-700 dark:text-slate-200 shadow-2xs hover:shadow-xs transition"
            >
              <span className="w-2 h-2 rounded-full bg-sky-500" />
              <span>ادامه آخرین تمرین شما در {savedExam} ←</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
