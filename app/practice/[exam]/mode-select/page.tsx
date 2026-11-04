"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { usePlatform } from "@/components/PlatformContext";
import {
  EXAM_CATALOG,
  isExamKey,
  examTypeFromKey,
  type ExamKey,
} from "@/lib/questionsRepo";

function ModeSelectInner() {
  const params = useParams<{ exam: string }>();
  const router = useRouter();
  const { setActiveExam, setActiveLanguage, setPracticeMode, setExamMode } = usePlatform();

  const examParam = params?.exam ?? "";
  const valid = isExamKey(examParam);
  const [isMounted, setIsMounted] = useState(false);

  const currentExam =
    EXAM_CATALOG.find((e) => e.key === examParam) ?? EXAM_CATALOG[0];

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isMounted) return;
    if (!valid) {
      router.replace("/");
      return;
    }
    setActiveExam(examTypeFromKey(examParam as ExamKey));
    setActiveLanguage(examParam === "tcf" || examParam === "tef" ? "fr" : "en");
  }, [isMounted, valid, examParam, router, setActiveExam, setActiveLanguage]);

  if (!isMounted || !valid) return null;

  const selectMode = (mode: "simulator" | "practice") => {
    if (!isMounted) return;
    setPracticeMode(mode);
    setExamMode(mode === "simulator" ? "simulation" : "practice");
    try {
      localStorage.setItem("lang_practice_mode", mode);
      localStorage.setItem("lang_exam_mode", mode === "simulator" ? "simulation" : "practice");
    } catch { }

    // Direct candidate to the corresponding practice hub
    if (examParam === "celpip") {
      router.push("/practice/celpip");
    } else if (examParam === "pte") {
      router.push("/practice/pte-core");
    } else if (examParam === "tcf") {
      router.push("/practice/tcf-canada");
    } else if (examParam === "tef") {
      router.push("/practice/tef-canada");
    } else {
      router.push("/dashboard");
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center px-4 sm:px-6 py-8">
      <div className="w-full max-w-4xl mx-auto space-y-8">
        {/* Navigation & Breadcrumb */}
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition"
          >
            <span>→</span>
            <span>بازگشت به انتخاب آزمون‌ها</span>
          </Link>

          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200">
            <span dir="ltr">{currentExam.fullTitle}</span>
          </div>
        </div>

        {/* Title Header */}
        <header className="text-center space-y-2">
          <h1
            dir="rtl"
            className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight"
          >
            انتخاب حالت آزمون برای {currentExam.label}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
            لطفاً نحوه اجرای سوالات و تسک‌ها را مشخص کنید. شما در هر زمان می‌توانید این حالت را از بالای صفحه تغییر دهید.
          </p>
        </header>

        {/* 2-Card Dual Mode Selection Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Option 1: Exam Simulator */}
          <div
            onClick={() => selectMode("simulator")}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                selectMode("simulator");
              }
            }}
            className="group relative rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 hover:border-indigo-600 dark:hover:border-indigo-500 p-6 sm:p-7 shadow-sm hover:shadow-xl transition-all cursor-pointer flex flex-col justify-between gap-6"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <span className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/80 border border-indigo-200/70 dark:border-indigo-800/70 flex items-center justify-center text-2xl shrink-0 group-hover:scale-110 transition-transform">
                  ⏱️
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  محیط رسمی و استاندارد
                </span>
              </div>

              <div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  شبیه‌ساز رسمی آزمون
                </h2>
                <p dir="ltr" className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 mt-0.5">
                  Exam Simulator Mode
                </p>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                  محیط واقعی و زمان‌دار آزمون؛ مناسب برای سنجش آمادگی واقعی و ارزیابی سطح نهایی پیش از شرکت در امتحان.
                </p>
              </div>

              {/* Feature Checklist */}
              <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800/80 pt-4">
                <li className="flex items-center gap-2">
                  <span className="text-indigo-600 font-bold">✓</span>
                  <span>تایمر رسمی معکوس و زمان‌بندی استاندارد آزمون</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-indigo-600 font-bold">✓</span>
                  <span>قفل بودن پاسخ‌های نمونه تا زمان ثبت نهایی کارنامه</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-indigo-600 font-bold">✓</span>
                  <span>محاسبه دقیق نمره کلی و انطباق با معیارهای رسمی CLB / NCLC</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                selectMode("simulator");
              }}
              className="w-full py-3 min-h-[44px] rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md shadow-indigo-600/20 transition flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
            >
              <span>ورود به شبیه‌ساز رسمی آزمون</span>
              <span className="text-base">←</span>
            </button>
          </div>

          {/* Option 2: Practice & Learning Mode */}
          <div
            onClick={() => selectMode("practice")}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                selectMode("practice");
              }
            }}
            className="group relative rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 hover:border-emerald-600 dark:hover:border-emerald-500 p-6 sm:p-7 shadow-sm hover:shadow-xl transition-all cursor-pointer flex flex-col justify-between gap-6"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <span className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-200/70 dark:border-emerald-800/70 flex items-center justify-center text-2xl shrink-0 group-hover:scale-110 transition-transform">
                  💡
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  آموزش و یادگیری آزاد
                </span>
              </div>

              <div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  مود تمرینی-آموزشی
                </h2>
                <p dir="ltr" className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                  Practice & Learning Mode
                </p>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                  تمرین آزاد بدون استرس زمان با دسترسی لحظه‌ای به نکات کلیدی، پاسخ‌های نمونه سطح بالا و تحلیل هوش مصنوعی.
                </p>
              </div>

              {/* Feature Checklist */}
              <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800/80 pt-4">
                <li className="flex items-center gap-2">
                  <span className="text-emerald-600 font-bold">✓</span>
                  <span>زمان آزاد و تایمر اختیاری بدون استرس مهلت زمان</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-600 font-bold">✓</span>
                  <span>دسترسی آنی به پاسخ‌های نمونه و تحلیل ساختار نگارش/مکالمه</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-600 font-bold">✓</span>
                  <span>امکان بازنویسی و تلاش مجدد برای تسلط کامل بر نقاط ضعف</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                selectMode("practice");
              }}
              className="w-full py-3 min-h-[44px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md shadow-emerald-600/20 transition flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
            >
              <span>ورود به مود تمرینی-آموزشی</span>
              <span className="text-base">←</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ModeSelectPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">…</div>}>
      <ModeSelectInner />
    </Suspense>
  );
}

