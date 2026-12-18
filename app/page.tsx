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
    visibleExams.forEach((exam) => {
      router.prefetch(exam.modeSelectHref);
    });
    try {
      const stored = localStorage.getItem("lang_active_exam") as ExamType | null;
      if (stored && isExamTypeVisible(stored)) {
        setSavedExam(stored);
      }
    } catch {
      // ignore storage errors
    }
  }, [router, visibleExams]);

  const handleLaunchExam = (exam: ExamDisplayConfig) => {
    if (pendingSlug) return;
    setPendingSlug(exam.slug);
    setActiveLanguage(exam.language);
    setActiveExam(exam.examType);
    try {
      localStorage.setItem("lang_active_exam", exam.examType);
      localStorage.setItem("activeExam", exam.key);
    } catch {}
    router.push(exam.modeSelectHref);
  };

  const getSavedExamConfig = (examType: ExamType) => {
    return visibleExams.find((e) => e.examType === examType);
  };

  const savedExamCfg = savedExam ? getSavedExamConfig(savedExam) : null;

  return (
    <main
      dir="rtl"
      className="min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center px-4 sm:px-6 py-10 bg-background text-foreground"
    >
      <div className="w-full max-w-4xl mx-auto space-y-8">
        {/* 1. Focused Hero Header */}
        <header className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface border border-card-border text-xs font-bold text-text-muted">
            <FlagIcon country="ca" className="w-4 h-2.5 rounded-xs" />
            <span>آمادگی آزمون‌های زبان مهاجرتی کانادا (IRCC)</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-text-main tracking-tight">
            آزمون هدف خود را انتخاب کنید
          </h1>
          <p className="text-xs sm:text-sm text-text-muted max-w-lg mx-auto leading-relaxed">
            بین شبیه‌ساز رسمی، تمرین آزاد و آزمون‌های کامل ماک، مسیر متناسب با آزمون خود را شروع کنید.
          </p>
        </header>

        {/* 2. Balanced 2-Card Entry Grid (CELPIP primary, PTE Core secondary) */}
        <div className="grid grid-cols-1 md:grid-cols-2 max-w-4xl mx-auto gap-6">
          {visibleExams.map((exam) => {
            const isPending = pendingSlug === exam.slug;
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
                className={`ui-card group min-w-0 flex flex-col justify-between gap-6 p-6 transition-all cursor-pointer hover:shadow-lg ${
                  exam.isPrimary
                    ? "border-primary/40 hover:border-primary ring-1 ring-primary/10"
                    : "hover:border-primary/60"
                }`}
              >
                <div className="space-y-4 min-w-0">
                  {/* Top Row: Flags + Title + Badge */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 px-2.5 rounded-xl bg-surface border border-card-border flex items-center justify-center gap-1.5 shrink-0">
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

                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                        exam.isPrimary
                          ? "bg-primary/10 text-primary border-primary/25"
                          : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          exam.isPrimary ? "bg-primary" : "bg-emerald-500"
                        }`}
                      />
                      <span>{exam.badgeFa}</span>
                    </span>
                  </div>

                  {/* Concise Summary */}
                  <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                    {exam.descriptionFa}
                  </p>

                  {/* Key Highlights */}
                  <ul className="space-y-2 pt-3.5 border-t border-card-border text-xs text-text-main">
                    {exam.highlightsFa.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2 min-w-0">
                        <span className="text-primary font-black shrink-0 mt-0.5">
                          ✓
                        </span>
                        <span className="leading-relaxed min-w-0">{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Primary CTA */}
                <button
                  type="button"
                  disabled={Boolean(pendingSlug)}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleLaunchExam(exam);
                  }}
                  className="w-full h-12 px-4 rounded-xl bg-primary hover:opacity-95 disabled:opacity-75 text-white text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-between gap-2 group/btn shadow-xs"
                >
                  <span>
                    {isPending ? (
                      "در حال ورود..."
                    ) : (
                      <>
                        ورود به{" "}
                        <span dir="ltr" className="font-en font-extrabold">
                          {exam.fullTitle}
                        </span>
                      </>
                    )}
                  </span>
                  <span className="text-base shrink-0 transition-transform group-hover/btn:-translate-x-1">
                    {isPending ? "…" : "←"}
                  </span>
                </button>
              </section>
            );
          })}
        </div>

        {/* 3. Quick Resume Bar (only for visible exams) */}
        {savedExamCfg && (
          <div className="pt-2 flex justify-center">
            <Link
              href={savedExamCfg.modeSelectHref}
              data-exam={savedExamCfg.dataExam}
              className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-card border border-card-border hover:border-primary text-xs font-bold text-text-main shadow-2xs hover:shadow-sm transition-all group"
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
