"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { usePlatform } from "@/components/PlatformContext";
import {
  EXAM_CATALOG,
  SKILL_KEYS,
  canonicalExamKey,
  examKeyFromType,
  examTypeFromKey,
  getSkillMeta,
  getTasks,
  type ExamKey,
} from "@/lib/questionsRepo";
import { loadStudyPlan } from "@/lib/studyPlanStorage";
import { isExamKeyVisible } from "@/lib/examConfig";
import { EXAM_ROOT_HUBS } from "@/components/TopNav";
import { FlagIcon } from "@/components/FlagIcon";
import MentorDailyPlan from "@/components/dashboard/MentorDailyPlan";
import AnalyticsOverview from "@/components/dashboard/AnalyticsOverview";
import { BarChart3, BookOpen } from "lucide-react";

function DashboardContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "analytics" ? "analytics" : "practice";
  const [dashboardView, setDashboardView] = useState<"practice" | "analytics">(initialTab);

  const { activeExam, setActiveExam, setActiveLanguage, practiceMode } = usePlatform();
  const userSwitchedRef = useRef(false);

  // Respect saved study-plan / onboarding exam on initial load instead of silently defaulting to PTE Core
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const storedKey =
          canonicalExamKey(localStorage.getItem("activeExam") || undefined) ||
          canonicalExamKey(localStorage.getItem("lang_active_exam") || undefined);
        if (storedKey && !userSwitchedRef.current) {
          setActiveExam(examTypeFromKey(storedKey));
          setActiveLanguage(storedKey === "tcf" || storedKey === "tef" ? "fr" : "en");
          return;
        }
        const plan = await loadStudyPlan();
        if (!alive || userSwitchedRef.current || !plan?.targetExam) return;
        const planKey = canonicalExamKey(plan.targetExam);
        if (planKey) {
          setActiveExam(examTypeFromKey(planKey));
          setActiveLanguage(planKey === "tcf" || planKey === "tef" ? "fr" : "en");
          try {
            localStorage.setItem("activeExam", planKey);
            localStorage.setItem("lang_active_exam", examTypeFromKey(planKey));
          } catch {}
        }
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, [setActiveExam, setActiveLanguage]);

  const visibleCatalog = EXAM_CATALOG.filter((e) => isExamKeyVisible(e.key));
  const rawExamKey = examKeyFromType(activeExam);
  const currentExam =
    visibleCatalog.find((e) => e.key === rawExamKey) ?? visibleCatalog[0] ?? EXAM_CATALOG[0];
  const examKey = currentExam.key;

  const handleSwitchExam = (key: ExamKey) => {
    userSwitchedRef.current = true;
    setActiveExam(examTypeFromKey(key));
    setActiveLanguage(key === "tcf" || key === "tef" ? "fr" : "en");
    try {
      localStorage.setItem("activeExam", key);
      localStorage.setItem("lang_active_exam", examTypeFromKey(key));
    } catch {}
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* 1. Header & Quick Exam Switcher */}
      <header className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex flex-wrap items-center gap-2.5">
              <span dir="ltr" className="font-extrabold text-slate-900 dark:text-white">
                {currentExam.fullTitle}
              </span>
              <span className="text-slate-400 font-normal text-lg">·</span>
              <span className="text-slate-700 dark:text-slate-300 text-lg">
                {dashboardView === "analytics" ? "تحلیل عملکرد و کارنامه‌ها" : "مهارت‌ها"}
              </span>
              <span className="ms-1 px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5">
                {currentExam.lang === "en" ? (
                  <>
                    <FlagIcon country="gb" className="w-3.5 h-2.5 rounded-xs" />
                    <FlagIcon country="ca" className="w-3.5 h-2.5 rounded-xs" />
                  </>
                ) : (
                  <>
                    <FlagIcon country="fr" className="w-3.5 h-2.5 rounded-xs" />
                    <FlagIcon country="ca" className="w-3.5 h-2.5 rounded-xs" />
                  </>
                )}
                <span>{currentExam.langLabel}</span>
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {dashboardView === "analytics"
                ? "بررسی برآورد نمره رسمی، زنجیره مطالعه، بانک اشتباهات و تاریخچه ارزیابی‌های هوش مصنوعی."
                : "یک مهارت یا مستقیماً یک تسک تمرینی را برای آغاز ارزیابی انتخاب کنید."}
            </p>
          </div>

          {/* Quick Segmented Exam Switcher Pill (only enabled exams) */}
          <div
            dir="ltr"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 self-start sm:self-auto overflow-x-auto max-w-full scrollbar-none"
          >
            {visibleCatalog.map((e) => {
              const active = e.key === examKey;
              return (
                <button
                  key={e.key}
                  type="button"
                  onClick={() => handleSwitchExam(e.key)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    active
                      ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <span>{e.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Dashboard View Switcher: Practice vs Performance Analytics */}
        <div className="flex items-center gap-2 p-1 bg-slate-100 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-fit">
          <button
            type="button"
            onClick={() => setDashboardView("practice")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
              dashboardView === "practice"
                ? "bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>تمرین و برنامه‌ریزی روزانه</span>
          </button>

          <button
            type="button"
            onClick={() => setDashboardView("analytics")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
              dashboardView === "analytics"
                ? "bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <BarChart3 className="w-4 h-4 text-indigo-500" />
            <span>داشبورد تحلیلی و سوابق عملکرد</span>
          </button>
        </div>
      </header>

      {/* Main Content Area based on View Switcher */}
      {dashboardView === "analytics" ? (
        <AnalyticsOverview />
      ) : (
        <>
          {/* Personalized AI Mentor Daily Plan & Milestone Pace */}
          <MentorDailyPlan />

          {/* 3. 4-Skill Cards Grid (Writing, Speaking, Reading, Listening) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {SKILL_KEYS.map((skill) => {
              const tasks = getTasks(examKey, skill);
              const meta = getSkillMeta(skill, examKey);
              const examHubBase = EXAM_ROOT_HUBS[examKey] ?? `/practice/${examKey}`;
              const modernSkillHref = `${examHubBase}?skill=${skill}&mode=${practiceMode}`;
              const resolveModernTaskHref = (taskCode: string) => {
                if (examKey === "celpip") {
                  const m = taskCode.toLowerCase().match(/^celpip_[swrl](\d+)$/);
                  if (m) return `/practice/celpip/${skill}/${m[1]}?mode=${practiceMode}`;
                }
                return `${examHubBase}?skill=${skill}&task=${taskCode}&mode=${practiceMode}`;
              };

              return (
                <section
                  key={skill}
                  className="ui-card !p-6 sm:!p-7 h-full flex flex-col justify-between overflow-hidden dark:!bg-slate-900 dark:!border-slate-800 hover:border-indigo-400/80 transition-colors"
                >
                  <div className="space-y-4">
                    {/* Strict RTL/LTR Card Header */}
                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-2xl shrink-0">{meta.icon}</span>
                        <div className="flex items-baseline gap-2 min-w-0">
                          <span
                            dir="ltr"
                            className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white tracking-wide truncate"
                          >
                            {meta.title}
                          </span>
                          <span
                            dir="rtl"
                            className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400 shrink-0"
                          >
                            ({meta.subFa})
                          </span>
                        </div>
                      </div>

                      <Link
                        href={modernSkillHref}
                        className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 shrink-0 inline-flex items-center gap-1 transition"
                      >
                        <span>ورود به بخش</span>
                        <span className="text-sm">←</span>
                      </Link>
                    </div>

                    {/* Non-Clipping Wrap Tag Pills Wrapper */}
                    <div className="flex flex-wrap gap-2 items-center pt-1">
                      {tasks.map((t) => (
                        <Link
                          key={t.code}
                          href={resolveModernTaskHref(t.code)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-50 dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-300 transition text-start max-w-full"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />
                          <span dir="ltr" className="break-words line-clamp-1">
                            {t.title}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>

                  {/* Bottom Footer Action */}
                  <div className="pt-4 mt-2 border-t border-slate-100 dark:border-slate-800/50 flex items-center justify-between text-xs text-slate-400">
                    <span>{tasks.length} نوع تسک استاندارد</span>
                    <Link
                      href={modernSkillHref}
                      className="font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
                    >
                      مشاهده همه سوالات →
                    </Link>
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-5xl mx-auto px-4 py-16 text-center text-slate-400">
          در حال بارگذاری داشبورد داوطلب...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
