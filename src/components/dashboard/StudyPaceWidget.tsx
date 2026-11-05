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
} from "lucide-react";
import {
    type UserStudyPlan,
    loadStudyPlan,
    saveStudyPlan,
    getDaysRemaining,
    generateDailyMilestones,
    DEFAULT_STUDY_PLAN,
} from "@/lib/studyPlanStorage";
import StudyPlanWizard from "@/src/components/onboarding/StudyPlanWizard";

const EXAM_DISPLAY_NAMES: Record<string, { name: string; faName: string; icon: string; accentColor: string }> = {
    celpip: {
        name: "CELPIP General",
        faName: "سلپیپ جنرال",
        icon: "🍁",
        accentColor: "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/50",
    },
    "pte-core": {
        name: "PTE Core™",
        faName: "پی‌تی‌ای کور",
        icon: "🎯",
        accentColor: "text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-900/50",
    },
    "tcf-canada": {
        name: "TCF Canada",
        faName: "تی‌سی‌اف کانادا",
        icon: "🇫🇷",
        accentColor: "text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-900/50",
    },
    "tef-canada": {
        name: "TEF Canada",
        faName: "تف کانادا",
        icon: "🔴",
        accentColor: "text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/50",
    },
};

interface StudyPaceWidgetProps {
    className?: string;
    overrideExam?: "celpip" | "pte-core" | "tcf-canada" | "tef-canada";
}

function StudyPaceWidgetInner({ className = "", overrideExam }: StudyPaceWidgetProps) {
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
    const examMeta = EXAM_DISPLAY_NAMES[activeExamKey] || EXAM_DISPLAY_NAMES.celpip;
    const milestones = useMemo(() => generateDailyMilestones(plan), [plan]);

    const completedSet = useMemo(() => new Set(plan.completedMilestones || []), [plan.completedMilestones]);
    const completedCount = milestones.filter((m) => completedSet.has(m.id)).length;
    const progressPercent = milestones.length > 0 ? Math.round((completedCount / milestones.length) * 100) : 0;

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
            <div className="h-32 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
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
                aria-label="Personalized Study Pace and Milestone Checklist"
                className={`w-full rounded-2xl ui-card border border-[var(--card-border)] shadow-xs p-3.5 sm:p-4 select-none ${className}`}
                dir="rtl"
            >
                {/* 1. Single-Line Compact Mentor Header */}
                <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-[var(--card-border)]">
                    <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap min-w-0">
                        {/* Branding: Icon + Title */}
                        <div className="flex items-center gap-2 shrink-0">
                            <div className="w-7 h-7 rounded-lg bg-[var(--theme-surface)] border border-[var(--theme-accent)]/30 flex items-center justify-center text-[var(--theme-primary)] dark:text-[var(--theme-accent)]">
                                <Sparkles className="w-4 h-4" />
                            </div>
                            <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                                منتور هوشمند
                            </h2>
                        </div>

                        {/* Inline Badges: Target + Days Remaining + Daily Duration */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                            {/* Target CLB Badge */}
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--theme-surface)] text-[var(--theme-primary)] dark:text-[var(--theme-accent)] border border-[var(--theme-accent)]/25 text-[11px] font-semibold whitespace-nowrap">
                                <Target className="w-3 h-3 text-[var(--theme-primary)]" />
                                <span>هدف: {plan.targetCLB}</span>
                            </span>

                            {/* Countdown Badge */}
                            <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${examMeta.accentColor}`}
                            >
                                <span>{examMeta.icon}</span>
                                <span>روزهای باقیمانده: {daysLabel}</span>
                            </span>

                            {/* Daily Time Commitment */}
                            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 text-[11px] font-semibold whitespace-nowrap">
                                <Clock className="w-3 h-3 text-slate-400" />
                                <span>{plan.dailyMinutes} دقیقه/روز</span>
                            </span>
                        </div>
                    </div>

                    {/* Edit Plan Action Button */}
                    <button
                        type="button"
                        onClick={() => setIsWizardOpen(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold text-[var(--theme-primary)] hover:bg-[var(--theme-surface)] border border-[var(--theme-accent)]/30 transition cursor-pointer shrink-0"
                        title="ویرایش تاریخ، مهارت‌ها و هدف"
                    >
                        <Edit3 className="w-3 h-3" />
                        <span>ویرایش برنامه</span>
                    </button>
                </div>

                {/* 2. Slim Progress Bar Row */}
                <div className="flex items-center justify-between gap-3 text-xs pt-2.5 pb-2">
                    <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                            ماموریت امروز شما:
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            ({completedCount} از {milestones.length} تسک)
                        </span>
                    </div>

                    {/* Integrated Micro Progress Bar */}
                    <div className="flex items-center gap-2 w-32 sm:w-44">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                                style={{ width: `${progressPercent}%` }}
                            />
                        </div>
                        <span className="font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400 w-8 text-end">
                            {progressPercent}%
                        </span>
                    </div>
                </div>

                {/* 3. Balanced Dynamic 3-Column Mentor Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 w-full mt-3">
                    {milestones.slice(0, 3).map((task) => {
                        const isDone = completedSet.has(task.id);
                        return (
                            <div
                                key={task.id}
                                className={`flex flex-col justify-between p-3.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] min-h-[130px] transition-all hover:shadow-sm ${
                                    isDone
                                        ? "opacity-75 bg-[var(--theme-surface)]/40"
                                        : ""
                                }`}
                            >
                                {/* Top Section: Checkbox + Task Title aligned cleanly */}
                                <div className="flex items-start gap-2.5 min-w-0">
                                    <button
                                        type="button"
                                        onClick={() => toggleMilestone(task.id)}
                                        className={`mt-0.5 w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 transition cursor-pointer ${
                                            isDone
                                                ? "bg-emerald-500 border-emerald-500 text-white"
                                                : "border-[var(--card-border)] hover:border-primary bg-[var(--card-bg)] text-[var(--text-main)]"
                                        }`}
                                        title={isDone ? "تغییر به انجام‌نشده" : "تکمیل شد"}
                                    >
                                        {isDone && <Check className="w-3 h-3 stroke-[3]" />}
                                    </button>

                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <h3
                                                className={`text-xs sm:text-sm font-bold leading-snug line-clamp-1 ${
                                                    isDone
                                                        ? "line-through text-[var(--text-muted)]"
                                                        : "text-[var(--text-main)]"
                                                }`}
                                            >
                                                {task.faTitle || task.title}
                                            </h3>
                                            {task.isWeakArea && (
                                                <span className="text-[11px] px-1.5 py-0.5 rounded-md font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 whitespace-nowrap">
                                                    نقطه ضعف 🔥
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Bottom Action Row: Time estimate + Compact "شروع تمرین" button */}
                                <div className="flex items-center justify-between pt-2.5 border-t border-[var(--card-border)] text-xs mt-auto">
                                    <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)] font-medium text-xs">
                                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                                        <span>{task.durationMinutes} دقیقه</span>
                                    </span>

                                    {task.href ? (
                                        <Link
                                            href={task.href}
                                            className="inline-flex items-center gap-1 bg-primary text-white text-xs px-3 py-1.5 rounded-lg hover:opacity-90 font-bold transition cursor-pointer shadow-2xs whitespace-nowrap"
                                        >
                                            <span>{isDone ? "مرور" : "شروع تمرین"}</span>
                                            <ArrowLeft className="w-3 h-3" />
                                        </Link>
                                    ) : (
                                        <span className="text-xs text-[var(--text-muted)]">
                                            تکمیل خودکار
                                        </span>
                                    )}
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
                onSaved={(newPlan) => setPlan(newPlan)}
            />
        </>
    );
}

export default function StudyPaceWidget(props: StudyPaceWidgetProps) {
    return (
        <React.Suspense fallback={<div className="h-32 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />}>
            <StudyPaceWidgetInner {...props} />
        </React.Suspense>
    );
}
