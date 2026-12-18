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
  ChevronDown,
  ChevronUp,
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
  const [isExpanded, setIsExpanded] = useState(false);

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
      <div className="h-11 rounded-xl bg-card border border-card-border animate-pulse" />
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
        aria-label="منتور هوشمند و ماموریت روزانه"
        data-exam={activeExamKey}
        className={`w-full ui-card !py-2 !px-3 select-none space-y-2 ${className}`}
        dir="rtl"
      >
        {/* ردیف تک‌سطری فشرده (به‌صورت پیش‌فرض بسته) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              aria-expanded={isExpanded}
              className="inline-flex items-center gap-1.5 text-primary font-extrabold text-xs cursor-pointer hover:opacity-85 transition"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>
                ماموریت امروز{" "}
                <span dir="ltr" className="font-mono">
                  ({completedCount}/{milestones.length})
                </span>
              </span>
              {isExpanded ? (
                <ChevronUp className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>

            <div className="w-16 h-1.5 rounded-full bg-surface border border-card-border overflow-hidden hidden sm:block">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface text-primary border border-primary/20 text-[10px] font-bold">
              <Target className="w-2.5 h-2.5" />
              <span>
                هدف:{" "}
                <span dir="ltr" className="font-en">
                  {plan.targetCLB}
                </span>
              </span>
            </span>

            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface text-text-muted border border-card-border text-[10px] font-bold">
              <Calendar className="w-2.5 h-2.5" />
              <span>{daysLabel}</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold text-text-muted hover:text-primary hover:bg-surface transition cursor-pointer"
            >
              <span>{isExpanded ? "بستن" : "نمایش"}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsWizardOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold text-text-muted hover:text-primary hover:bg-surface transition cursor-pointer"
            >
              <Edit3 className="w-3 h-3" />
              <span>تنظیمات</span>
            </button>
          </div>
        </div>

        {/* ردیف ۲: فقط وقتی کاربر بازش کند نمایش داده می‌شود */}
        {isExpanded && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-1.5 border-t border-card-border/70">
            {milestones.slice(0, 3).map((task) => {
              const isDone = completedSet.has(task.id);
              return (
                <div
                  key={task.id}
                  className={`h-10 px-2.5 rounded-lg border flex items-center justify-between gap-2 transition-all ${
                    isDone
                      ? "bg-surface/40 border-card-border opacity-65"
                      : "bg-background/80 border-card-border hover:border-primary/50"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => toggleMilestone(task.id)}
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition cursor-pointer ${
                        isDone
                          ? "bg-primary border-primary text-white"
                          : "border-card-border hover:border-primary bg-card"
                      }`}
                    >
                      {isDone && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </button>

                    <span
                      className={`text-xs font-bold truncate ${
                        isDone ? "line-through text-text-muted" : "text-text-main"
                      }`}
                      title={task.faTitle || task.title}
                    >
                      {task.faTitle || task.title}
                    </span>

                    {task.isWeakArea && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"
                        title="نقطه ضعف"
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] text-text-muted hidden xl:inline-flex items-center gap-0.5">
                      <Clock className="w-2.5 h-2.5" />
                      <span dir="ltr">{task.durationMinutes}m</span>
                    </span>

                    {task.href && (
                      <Link
                        href={task.href}
                        className="inline-flex items-center gap-1 bg-primary hover:opacity-95 text-white text-[11px] px-2 py-1 rounded-md font-bold transition whitespace-nowrap"
                      >
                        <span>{isDone ? "مرور" : "شروع"}</span>
                        <ArrowLeft className="w-2.5 h-2.5" />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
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
        <div className="h-11 rounded-xl bg-card border border-card-border animate-pulse" />
      }
    >
      <StudyPaceWidgetInner {...props} />
    </React.Suspense>
  );
}
