"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import Link from "next/link";
import {
  Calendar,
  Target,
  Clock,
  Sparkles,
  CheckCircle2,
  Check,
  Edit3,
  ArrowLeft,
  Compass,
  Flame,
  Award,
  ChevronLeft,
  Zap,
} from "lucide-react";
import {
  type UserStudyPlan,
  type MilestoneTask,
  loadStudyPlan,
  saveStudyPlan,
  getDaysRemaining,
  generateDailyMilestones,
  DEFAULT_STUDY_PLAN,
  type TargetExamId,
} from "@/lib/studyPlanStorage";
import StudyPlanWizard from "@/src/components/onboarding/StudyPlanWizard";

const EXAM_LABELS: Record<
  TargetExamId,
  { name: string; faName: string; icon: string; badgeClasses: string }
> = {
  celpip: {
    name: "CELPIP General",
    faName: "سلپیپ جنرال کانادا",
    icon: "🍁",
    badgeClasses: "bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/50",
  },
  "pte-core": {
    name: "PTE Core™",
    faName: "پی‌تی‌ای کور پیرسون",
    icon: "🎯",
    badgeClasses: "bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-900/50",
  },
  "tcf-canada": {
    name: "TCF Canada",
    faName: "تی‌سی‌اف کانادا",
    icon: "🇫🇷",
    badgeClasses: "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900/50",
  },
  "tef-canada": {
    name: "TEF Canada",
    faName: "تف کانادا",
    icon: "🔴",
    badgeClasses: "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900/50",
  },
};

interface MentorDailyPlanProps {
  className?: string;
  overrideExam?: TargetExamId;
}

export default function MentorDailyPlan({ className = "", overrideExam }: MentorDailyPlanProps) {
  const [mounted, setMounted] = useState(false);
  const [plan, setPlan] = useState<UserStudyPlan>(DEFAULT_STUDY_PLAN);
  const [daysRemaining, setDaysRemaining] = useState<number | null>(null);
  const [isWizardOpen, setIsWizardOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
    const current = loadStudyPlan();
    if (overrideExam && current.targetExam !== overrideExam) {
      const updated = { ...current, targetExam: overrideExam };
      setPlan(updated);
      setDaysRemaining(getDaysRemaining(updated.targetDate));
    } else {
      setPlan(current);
      setDaysRemaining(getDaysRemaining(current.targetDate));
    }
  }, [overrideExam]);

  useEffect(() => {
    if (mounted) {
      setDaysRemaining(getDaysRemaining(plan.targetDate));
    }
  }, [plan.targetDate, mounted]);

  const activeExamKey = overrideExam || plan.targetExam;
  const examInfo = EXAM_LABELS[activeExamKey] || EXAM_LABELS.celpip;
  const milestones = useMemo(() => generateDailyMilestones(plan), [plan]);

  const completedSet = useMemo(
    () => new Set(plan.completedMilestones || []),
    [plan.completedMilestones]
  );
  const completedCount = milestones.filter((m) => completedSet.has(m.id)).length;
  const progressPercent =
    milestones.length > 0 ? Math.round((completedCount / milestones.length) * 100) : 0;

  const toggleMilestone = async (taskId: string) => {
    const nextCompleted = completedSet.has(taskId)
      ? (plan.completedMilestones || []).filter((id) => id !== taskId)
      : [...(plan.completedMilestones || []), taskId];

    const updatedPlan: UserStudyPlan = {
      ...plan,
      completedMilestones: nextCompleted,
    };

    setPlan(updatedPlan);
    await saveStudyPlan(updatedPlan);
  };

  if (!mounted) {
    return (
      <div className="h-48 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
    );
  }

  return (
    <>
      <section
        aria-label="AI Mentor Daily Plan Card"
        className={`w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm p-5 sm:p-6 transition-all select-none ${className}`}
        dir="rtl"
      >
        {/* Sticky Header: AI Mentor Branding & Countdown Badge & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-3 flex-wrap">
            {/* AI Mentor Icon & Title */}
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-indigo-50 dark:bg-indigo-950/80 border border-indigo-200 dark:border-indigo-800/80 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shadow-xs">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                    منتور هوشمند آمادگی آزمون
                  </h2>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                    AI Mentor
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  نقشه راه اختصاصی روزانه متناسب با سطح و تاریخ آزمون
                </p>
              </div>
            </div>

            {/* Countdown Badge */}
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold ${examInfo.badgeClasses}`}
            >
              <span className="text-sm">{examInfo.icon}</span>
              {daysRemaining !== null ? (
                daysRemaining > 0 ? (
                  <span>روزهای باقیمانده تا آزمون: {daysRemaining} روز</span>
                ) : daysRemaining === 0 ? (
                  <span>🚨 امروز روز برگزاری آزمون است!</span>
                ) : (
                  <span>⚠️ تاریخ آزمون سپری شده است</span>
                )
              ) : (
                <span>آماده‌سازی برای {examInfo.name} (تاریخ نامشخص)</span>
              )}
            </div>

            {/* Target Benchmark Badge */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold">
              <Target className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>هدف: {plan.targetCLB}</span>
            </div>

            {/* Daily Commitment Pill */}
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 text-xs font-semibold">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>{plan.dailyMinutes} دقیقه در روز</span>
            </div>
          </div>

          {/* Action Buttons: Update Plan & Onboarding */}
          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setIsWizardOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/80 transition cursor-pointer"
              title="ویرایش تاریخ، معیار نمره و زمان روزانه"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>ویرایش برنامه (Update Plan)</span>
            </button>
          </div>
        </div>

        {/* Middle Status: Today's Action Items Header & Progress */}
        <div className="pt-4 pb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-black text-slate-900 dark:text-white text-sm flex items-center gap-1.5">
              <span>🎯</span>
              <span>ماموریت امروز شما (Today's Action Items):</span>
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              ({completedCount} از {milestones.length} تسک تکمیل شد)
            </span>
          </div>

          {/* Progress Bar */}
          <div className="flex items-center gap-2 w-full sm:w-56">
            <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <span className="font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400 w-10 text-end">
              {progressPercent}%
            </span>
          </div>
        </div>

        {/* Milestone Action Task Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
          {milestones.map((task) => {
            const isDone = completedSet.has(task.id);
            return (
              <div
                key={task.id}
                className={`p-3.5 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                  isDone
                    ? "bg-slate-50/80 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-800 text-slate-400"
                    : "bg-white dark:bg-slate-800/90 border-slate-200/90 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500/80 shadow-xs"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {/* Complete/Incomplete Checkbox */}
                  <button
                    type="button"
                    onClick={() => toggleMilestone(task.id)}
                    className={`mt-0.5 w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 transition cursor-pointer ${
                      isDone
                        ? "bg-emerald-500 border-emerald-500 text-white"
                        : "border-slate-300 dark:border-slate-600 hover:border-indigo-500 bg-white dark:bg-slate-900"
                    }`}
                    title={isDone ? "تغییر به انجام‌نشده" : "تکمیل شد"}
                  >
                    {isDone && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      <h3
                        className={`text-xs font-bold leading-snug ${
                          isDone
                            ? "line-through text-slate-400 dark:text-slate-500"
                            : "text-slate-900 dark:text-white"
                        }`}
                      >
                        {task.faTitle}
                      </h3>
                      {task.isWeakArea && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900">
                          نقطه ضعف 🔥
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 font-medium" dir="ltr">
                      {task.title}
                    </p>
                  </div>
                </div>

                {/* Card Bottom: Duration & Launch Link */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
                  <span className="text-slate-400 font-medium">
                    ⏱️ {task.durationMinutes} دقیقه
                  </span>

                  <Link
                    href={task.href}
                    className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition"
                  >
                    <span>شروع تمرین</span>
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Update Plan Modal Wizard */}
      <StudyPlanWizard
        isOpen={isWizardOpen}
        onClose={() => setIsWizardOpen(false)}
        initialPlan={plan}
        onSaved={(updated) => {
          setPlan(updated);
          setDaysRemaining(getDaysRemaining(updated.targetDate));
        }}
      />
    </>
  );
}

