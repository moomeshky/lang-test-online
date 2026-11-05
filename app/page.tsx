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

interface ExamItem {
  id: ExamType;
  label: string;
  slug: string;
  dataExam: string;
}

interface LanguagePortalSection {
  code: LanguageCode | "de" | "es";
  nameFa: string;
  nameEn: string;
  flags: ("gb" | "ca" | "fr" | "de" | "es")[];
  isActive: boolean;
  statusBadge: string;
  upcomingText: string;
  upcomingBadge: string;
  activeExams?: ExamItem[];
  upcomingExams?: string[];
}

const PORTAL_SECTIONS: LanguagePortalSection[] = [
  {
    code: "en",
    nameFa: "زبان انگلیسی",
    nameEn: "English",
    flags: ["ca", "gb"],
    isActive: true,
    statusBadge: "۲ آزمون فعال",
    upcomingText: "در حال آماده‌سازی:",
    upcomingBadge: "IELTS Academic & General",
    activeExams: [
      {
        id: "PTE Core",
        label: "PTE Core",
        slug: "pte",
        dataExam: "pte-core",
      },
      {
        id: "CELPIP",
        label: "CELPIP",
        slug: "celpip",
        dataExam: "celpip",
      },
    ],
  },
  {
    code: "fr",
    nameFa: "زبان فرانسه",
    nameEn: "Français",
    flags: ["ca", "fr"],
    isActive: true,
    statusBadge: "۲ آزمون فعال",
    upcomingText: "در حال آماده‌سازی:",
    upcomingBadge: "DELF / DALF (CEFR)",
    activeExams: [
      {
        id: "TCF",
        label: "TCF Canada",
        slug: "tcf",
        dataExam: "tcf-canada",
      },
      {
        id: "TEF",
        label: "TEF Canada",
        slug: "tef",
        dataExam: "tef-canada",
      },
    ],
  },
  {
    code: "de",
    nameFa: "زبان آلمانی",
    nameEn: "Deutsch",
    flags: ["de"],
    isActive: false,
    statusBadge: "به‌زودی",
    upcomingText: "سطوح ارزیابی:",
    upcomingBadge: "B1, B2, C1 (CEFR)",
    upcomingExams: ["Goethe", "TestDaF", "Telc"],
  },
  {
    code: "es",
    nameFa: "زبان اسپانیایی",
    nameEn: "Español",
    flags: ["es"],
    isActive: false,
    statusBadge: "به‌زودی",
    upcomingText: "سطوح ارزیابی:",
    upcomingBadge: "DELE A1 - C2",
    upcomingExams: ["DELE", "SIELE"],
  },
];

export default function LanguagePortalPage() {
  const router = useRouter();
  const { setActiveLanguage, setActiveExam } = usePlatform();
  const [savedExam, setSavedExam] = useState<ExamType | null>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("lang_active_exam") as ExamType | null;
      if (stored && ["CELPIP", "PTE Core", "TCF", "TEF"].includes(stored)) {
        setSavedExam(stored);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleLaunchExam = (lang: LanguageCode, exam: ExamItem) => {
    setActiveLanguage(lang);
    setActiveExam(exam.id);
    router.push(`/practice/${exam.slug}/mode-select`);
  };

  const getSavedExamSlug = (exam: ExamType) => {
    return exam === "PTE Core" ? "pte" : exam.toLowerCase();
  };

  return (
    <main className="min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center px-4 sm:px-6 py-10 bg-background text-foreground">
      <div className="w-full max-w-4xl mx-auto space-y-8">
        {/* 1. Header */}
        <header className="text-center space-y-2.5">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-text-main tracking-tight">
            انتخاب زبان و آزمون هدف
          </h1>
          <p className="text-xs sm:text-sm text-text-muted max-w-lg mx-auto leading-relaxed">
            آزمون مورد نظر خود را انتخاب کنید تا وارد محیط شبیه‌ساز رسمی یا بخش تمرین‌های هوشمند شوید.
          </p>
        </header>

        {/* 2. Symmetrical 2x2 Language & Exam Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {PORTAL_SECTIONS.map((section) => (
            <section
              key={section.code}
              className={`ui-card flex flex-col justify-between gap-5 transition-all ${
                section.isActive
                  ? "hover:border-primary/60 hover:shadow-md"
                  : "opacity-75 select-none bg-surface/40"
              }`}
            >
              {/* Card Header: Flags & Language Titles */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-15 h-10 rounded-xl bg-surface border border-card-border flex items-center justify-center gap-1.5 shrink-0">
                    {section.flags.map((flag) => (
                      <FlagIcon
                        key={flag}
                        country={flag}
                        className="w-5 h-3.5 rounded-xs object-cover"
                      />
                    ))}
                  </div>

                  <div className="flex flex-col">
                    <span className="text-sm sm:text-base font-bold text-text-main">
                      {section.nameFa}
                    </span>
                    <span className="text-xs font-semibold text-text-muted font-en">
                      {section.nameEn}
                    </span>
                  </div>
                </div>

                {/* Status Badge */}
                {section.isActive ? (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>{section.statusBadge}</span>
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-surface text-text-muted border border-card-border shrink-0">
                    {section.statusBadge}
                  </span>
                )}
              </div>

              {/* Card Body: Exam Buttons */}
              <div className="space-y-3 pt-4 border-t border-card-border">
                <div className="text-[11px] font-bold text-text-muted flex items-center justify-between">
                  <span>
                    {section.isActive ? "آزمون‌های در دسترس:" : "آزمون‌های این بخش:"}
                  </span>
                  <span className="text-[10px] opacity-80">
                    {section.isActive ? "کلیک جهت ورود" : "به‌زودی"}
                  </span>
                </div>

                {section.isActive && section.activeExams ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    {section.activeExams.map((exam) => (
                      <button
                        key={exam.id}
                        type="button"
                        data-exam={exam.dataExam}
                        onClick={() =>
                          handleLaunchExam(section.code as LanguageCode, exam)
                        }
                        className="h-11 px-4 rounded-xl bg-primary hover:opacity-95 text-white text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-between group/btn shadow-2xs"
                      >
                        <span className="font-en tracking-wide">{exam.label}</span>
                        <span className="text-white/80 group-hover/btn:text-white transition-transform group-hover/btn:-translate-x-1">
                          ←
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div
                    className={`grid gap-2 ${
                      section.upcomingExams?.length === 3
                        ? "grid-cols-3"
                        : "grid-cols-2"
                    }`}
                  >
                    {section.upcomingExams?.map((examName) => (
                      <div
                        key={examName}
                        className="h-11 px-2 rounded-xl bg-background/60 border border-card-border flex items-center justify-center text-xs font-semibold text-text-muted font-en"
                      >
                        {examName}
                      </div>
                    ))}
                  </div>
                )}

                {/* Card Footer: Upcoming / Metadata */}
                <div className="flex items-center justify-between pt-1 text-[11px] text-text-muted">
                  <span>{section.upcomingText}</span>
                  <span className="px-2 py-0.5 rounded-lg bg-surface border border-card-border text-[11px] font-medium text-text-muted font-en">
                    {section.upcomingBadge}
                  </span>
                </div>
              </div>
            </section>
          ))}
        </div>

        {/* 3. Quick Resume Bar */}
        {savedExam && (
          <div className="pt-2 flex justify-center">
            <Link
              href={`/practice/${getSavedExamSlug(savedExam)}/mode-select`}
              data-exam={getSavedExamSlug(savedExam)}
              className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-card border border-card-border hover:border-primary text-xs font-bold text-text-main shadow-2xs hover:shadow-sm transition-all group"
            >
              <span className="w-2 h-2 rounded-full bg-primary" />
              <span>
                ادامه آخرین تمرین در{" "}
                <strong className="font-en font-bold text-primary">
                  {savedExam}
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