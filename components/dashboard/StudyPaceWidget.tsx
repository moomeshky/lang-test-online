"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Target,
  Clock,
  Sparkles,
  Edit3,
  ArrowLeft,
  Check,
  Calendar,
} from "lucide-react";
import {
  type UserStudyPlan,
  type TargetExamId,
  loadStudyPlan,
  saveStudyPlan,
  getDaysRemaining,
  generateDailyMilestones,
  DEFAULT_STUDY_PLAN,
} from "@/lib/studyPlanStorage";
import StudyPlanWizard from "@/src/components/onboarding/StudyPlanWizard";

export interface StudyPaceWidgetProps {
  className?: string;
  overrideExam?: TargetExamId;
}

function StudyPaceWidgetInner({
  className = "",
  overrideExam,
}: StudyPaceWidgetProps) {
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

    if (!current.onboardingCompleted) {
      const hasSeen = sessionStorage.getItem("lang_seen_onboarding_modal");
      if (!hasSeen) {
        setIsWizardOpen(true);
        sessionStorage.setItem("lang_seen_onboarding_modal", "true");
      }
    }
  }, [overrideExam]);

  useEffect(() => {
    if (mounted) {
      setDaysRemaining(getDaysRemaining(plan.targetDate));
    }
  }, [plan.targetDate, mounted]);

  const activeExamKey = overrideExam || plan.targetExam;
  const milestones = useMemo(() => generateDailyMilestones(plan), [plan]);

  const completedSet = useMemo(
    () => new Set(plan.completedMilestones || []),
    [plan.completedMilestones]
  );
  const completedCount = milestones.filter((m) =>
    completedSet.has(m.id)
  ).length;
  const progressPercent =
    milestones.length > 0
      ? Math.round((completedCount / milestones.length) * 100)
      : 0;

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
      <div className="h-28 rounded-2xl bg-card border border-card-border animate-pulse" />
    );
  }

  const daysLabel =
    daysRemaining !== null
      ? daysRemaining > 0
        ? `${daysRemaining} روز`
        : daysRemaining === 0
        ? "امروز"
        : "منقضی"
      : "نامشخص";

  return (
    <>
      <section
        aria-label="منتور هوشمند و برنامه روزانه"
        data-exam={activeExamKey}
        className={`w-full ui-card p-3.5 sm:p-4 select-none space-y-3 ${className}`}
        dir="rtl"
      >
        {/* 1. Single-Line Compact Header + Progress Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-card-border">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="w-6 h-6 rounded-lg bg-surface border border-primary/25 flex items-center justify-center text-primary">
                <Sparkles className="w-3.5 h-3.5" />
              </div>
              <h2 className="text-xs sm:text-sm font-extrabold text-text-main whitespace-nowrap">
                منتور هوشمند
              </h2>
            </div>

            {/* Metadata Pills */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface text-primary border border-primary/20 text-[11px] font-bold whitespace-nowrap">
                <Target className="w-3 h-3" />
                <span>هدف: {plan.targetCLB}</span>
              </span>

              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface text-primary border border-primary/20 text-[11px] font-bold whitespace-nowrap">
                <Calendar className="w-3 h-3" />
                <span>باقیمانده: {daysLabel}</span>
              </span>

              <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-background text-text-muted border border-card-border text-[11px] font-semibold whitespace-nowrap">
                <Clock className="w-3 h-3" />
                <span>{plan.dailyMinutes} دقیقه/روز</span>
              </span>
            </div>
          </div>

          {/* Right Side: Progress + Edit Button */}
          <div className="flex items-center gap-3 shrink-0 ms-auto">
            <div className="hidden sm:flex items-center gap-2">
              <span className="text-[11px] font-bold text-text-muted">
                ماموریت امروز ({completedCount}/{milestones.length}):
              </span>
              <div className="w-20 h-1.5 rounded-full bg-surface border border-card-border overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <span className="font-en font-bold text-[11px] text-primary">
                {progressPercent}%
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsWizardOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-primary hover:bg-surface border border-primary/25 transition cursor-pointer shrink-0"
              title="ویرایش برنامه مطالعاتی"
            >
              <Edit3 className="w-3 h-3" />
              <span>ویرایش برنامه</span>
            </button>
          </div>
        </div>

        {/* 2. Compact 3-Column Horizontal Daily Tasks Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full">
          {milestones.slice(0, 3).map((task) => {
            const isDone = completedSet.has(task.id);
            return (
              <div
                key={task.id}
                className={`flex flex-col justify-between gap-2.5 p-3 rounded-xl border transition-all ${
                  isDone
                    ? "bg-surface/40 border-card-border opacity-75"
                    : "bg-background/60 border-card-border hover:border-primary/40"
                }`}
              >
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="flex items-start gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleMilestone(task.id)}
                      className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition cursor-pointer ${
                        isDone
                          ? "bg-primary border-primary text-white"
                          : "border-card-border hover:border-primary bg-card"
                      }`}
                      title={isDone ? "لغو تکمیل" : "علامت‌گذاری به عنوان انجام‌شده"}
                    >
                      {isDone && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </button>

                    <h3
                      className={`text-xs font-bold leading-snug line-clamp-1 ${
                        isDone
                          ? "line-through text-text-muted"
                          : "text-text-main"
                      }`}
                      title={task.faTitle || task.title}
                    >
                      {task.faTitle || task.title}
                    </h3>
                  </div>

                  {task.isWeakArea && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/25 shrink-0 whitespace-nowrap">
                      نقطه ضعف
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-card-border text-[11px]">
                  <span className="inline-flex items-center gap-1 text-text-muted font-medium">
                    <Clock className="w-3 h-3" />
                    <span>{task.durationMinutes} دقیقه</span>
                  </span>

                  {task.href ? (
                    <Link
                      href={task.href}
                      className="inline-flex items-center gap-1 bg-primary text-white text-[11px] px-2.5 py-1 rounded-lg hover:opacity-90 font-bold transition cursor-pointer whitespace-nowrap"
                    >
                      <span>{isDone ? "مرور" : "شروع تمرین"}</span>
                      <ArrowLeft className="w-3 h-3" />
                    </Link>
                  ) : (
                    <span className="text-[11px] text-text-muted">
                      تکمیل خودکار
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <StudyPlanWizard
        isOpen={isWizardOpen}
        onClose={() => setIsWizardOpen(false)}
        initialPlan={plan}
        onSaved={(newPlan) => {
          setPlan(newPlan);
          setDaysRemaining(getDaysRemaining(newPlan.targetDate));
        }}
      />
    </>
  );
}

export default function StudyPaceWidget(props: StudyPaceWidgetProps) {
  return (
    <React.Suspense
      fallback={
        <div className="h-28 rounded-2xl bg-card border border-card-border animate-pulse" />
      }
    >
      <StudyPaceWidgetInner {...props} />
    </React.Suspense>
  );
}