"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePlatform, type ExamType } from "@/components/PlatformContext";
import { FlagIcon } from "@/components/FlagIcon";
import {
  getVisibleExamConfigs,
  isExamTypeVisible,
  type ExamDisplayConfig,
} from "@/lib/examConfig";

export default function LanguagePortalPage() {
  const router = useRouter();
  const { setActiveLanguage, setActiveExam } = usePlatform();
  const [savedExam, setSavedExam] = useState<ExamType | null>(null);
  const [pendingSlug, setPendingSlug] = useState<string | null>(null);

  const visibleExams = getVisibleExamConfigs();

  useEffect(() => {
    setPendingSlug(null);
    visibleExams.forEach((exam) => {
      router.prefetch(exam.hubHref);
    });
    try {
      const stored = localStorage.getItem("lang_active_exam") as ExamType | null;
      if (stored && isExamTypeVisible(stored)) {
        setSavedExam(stored);
      }
    } catch {
      // ignore storage errors
    }

    const resetPending = () => setPendingSlug(null);
    window.addEventListener("pageshow", resetPending);
    window.addEventListener("focus", resetPending);
    document.addEventListener("visibilitychange", resetPending);
    return () => {
      window.removeEventListener("pageshow", resetPending);
      window.removeEventListener("focus", resetPending);
      document.removeEventListener("visibilitychange", resetPending);
    };
  }, [router, visibleExams]);

  const handleLaunchExam = (exam: ExamDisplayConfig) => {
    setPendingSlug(exam.slug);
    setActiveLanguage(exam.language);
    setActiveExam(exam.examType);
    try {
      localStorage.setItem("lang_active_exam", exam.examType);
      localStorage.setItem("activeExam", exam.key);
    } catch {}
    router.push(exam.hubHref);
    window.setTimeout(() => {
      setPendingSlug(null);
    }, 1500);
  };

  const savedExamCfg = savedExam
    ? visibleExams.find((e) => e.examType === savedExam) ?? null
    : null;

  return (
    <main
      dir="rtl"
      className="relative w-full overflow-hidden min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center py-12 bg-background text-foreground"
    >
      {/* Subtle Ambient Gradient Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-0 overflow-hidden"
      >
        <div className="absolute -top-28 right-1/4 w-[28rem] h-[28rem] rounded-full bg-rose-500/10 dark:bg-rose-500/15 blur-3xl" />
        <div className="absolute -bottom-24 left-1/4 w-[26rem] h-[26rem] rounded-full bg-indigo-500/10 dark:bg-indigo-500/15 blur-3xl" />
        <div
          className="absolute inset-0 opacity-[0.35] dark:opacity-[0.18]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, rgba(100,116,139,0.22) 1px, transparent 0)",
            backgroundSize: "26px 26px",
          }}
        />
      </div>

      <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-9">
        {/* 1. Focused International Hero Header */}
        <header className="text-center space-y-3.5">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-card/90 backdrop-blur-xs border border-card-border shadow-2xs text-xs font-bold text-text-muted">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
            <span>شبیه‌ساز هوشمند آزمون‌های بین‌المللی زبان</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-black text-text-main tracking-tight text-balance">
            آزمون هدف خود را انتخاب کنید
          </h1>
          <p className="text-xs sm:text-sm text-text-muted max-w-2xl mx-auto leading-relaxed text-balance">
            با شبیه‌ساز تسک، تمرین آزاد، آزمون‌های کامل ماک و ارزیابی هوشمند، مسیر خود را شروع کنید.
          </p>
        </header>

        {/* 2. Balanced Responsive Exam Grid (2 today, scales cleanly to 2x2) */}
        <div className="grid grid-cols-1 md:grid-cols-2 max-w-4xl mx-auto gap-6">
          {visibleExams.map((exam) => {
            const isPending = pendingSlug === exam.slug;
            const isPrimary = exam.isPrimary;

            const topBarClass = isPrimary
              ? "from-rose-600 via-primary to-rose-400"
              : "from-indigo-600 via-blue-600 to-indigo-400";
            const cardBorderClass = isPrimary
              ? "border-rose-200/80 dark:border-rose-900/50 hover:border-rose-400 dark:hover:border-rose-600 hover:shadow-rose-500/15"
              : "border-indigo-200/80 dark:border-indigo-900/50 hover:border-indigo-400 dark:hover:border-indigo-500 hover:shadow-indigo-500/15";
            const checkColorClass = isPrimary
              ? "text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60"
              : "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60";
            const btnGradientClass = isPrimary
              ? "from-rose-600 to-primary hover:from-rose-500 hover:to-rose-600 shadow-rose-600/25 hover:shadow-rose-600/35"
              : "from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 shadow-indigo-600/25 hover:shadow-indigo-600/35";

            return (
              <section
                key={exam.slug}
                data-exam={exam.dataExam}
                onClick={() => handleLaunchExam(exam)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleLaunchExam(exam);
                  }
                }}
                className={`group relative overflow-hidden rounded-2xl bg-card/95 backdrop-blur-xs border min-w-0 flex flex-col justify-between gap-6 p-6 transition-all duration-300 cursor-pointer shadow-sm hover:shadow-xl hover:-translate-y-1 ${cardBorderClass}`}
              >
                {/* Top Colored Accent Bar */}
                <div
                  className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-l ${topBarClass}`}
                />

                <div className="space-y-4 min-w-0 pt-1">
                  {/* Top Row: Flags + Title */}
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-11 px-3 rounded-xl bg-surface border border-card-border flex items-center justify-center gap-1.5 shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                      {exam.flags.map((flag) => (
                        <FlagIcon
                          key={flag}
                          country={flag}
                          className="w-5 h-3.5 rounded-xs object-cover"
                        />
                      ))}
                    </div>
                    <div className="min-w-0">
                      <h2
                        dir="ltr"
                        className="text-lg sm:text-xl font-black text-text-main font-en tracking-tight text-end truncate"
                      >
                        {exam.fullTitle}
                      </h2>
                      <p className="text-[11px] font-semibold text-text-muted truncate">
                        {exam.subtitleFa}
                      </p>
                    </div>
                  </div>

                  {/* Concise Summary */}
                  <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                    <bdi>{exam.descriptionFa}</bdi>
                  </p>

                  {/* Key Highlights */}
                  <ul className="space-y-2.5 pt-4 border-t border-card-border text-xs text-text-main">
                    {exam.highlightsFa.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-full inline-flex items-center justify-center text-[11px] font-black shrink-0 mt-0.5 ${checkColorClass}`}
                        >
                          ✓
                        </span>
                        <span className="leading-relaxed min-w-0">
                          <bdi>{item}</bdi>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Primary Centered Gradient CTA */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleLaunchExam(exam);
                  }}
                  className={`w-full h-12 px-5 rounded-xl bg-gradient-to-l text-white text-xs sm:text-sm font-bold transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 group/btn shadow-md hover:shadow-lg ${btnGradientClass}`}
                >
                  <span>
                    {isPending ? (
                      "در حال ورود..."
                    ) : (
                      <>
                        ورود به{" "}
                        <bdi dir="ltr" className="font-en font-extrabold">
                          {exam.fullTitle}
                        </bdi>
                      </>
                    )}
                  </span>
                  <span className="text-base shrink-0 transition-transform duration-200 group-hover/btn:-translate-x-1">
                    {isPending ? "…" : "←"}
                  </span>
                </button>
              </section>
            );
          })}
        </div>

        {/* 3. Quick Resume Pill */}
        {savedExamCfg && (
          <div className="pt-1 flex justify-center">
            <Link
              href={savedExamCfg.hubHref}
              data-exam={savedExamCfg.dataExam}
              className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-card/90 backdrop-blur-xs border border-card-border hover:border-primary text-xs font-bold text-text-main shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all group"
            >
              <span className="w-2 h-2 rounded-full bg-primary" />
              <span>
                ادامه آخرین تمرین در{" "}
                <strong dir="ltr" className="font-en font-bold text-primary">
                  {savedExamCfg.fullTitle}
                </strong>
              </span>
              <span className="text-text-muted group-hover:text-primary transition-transform group-hover:-translate-x-1">
                ←
              </span>
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
