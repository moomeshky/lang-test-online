"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
    Calendar,
    Target,
    Clock,
    CheckCircle2,
    Circle,
    Flame,
    Sparkles,
    Edit3,
    ArrowLeft,
    Check,
    AlertCircle,
    Trophy,
} from "lucide-react";
import {
    type UserStudyPlan,
    type MilestoneTask,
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
            // Adapt target exam context for the active hub
            const updated = { ...current, targetExam: overrideExam };
            setPlan(updated);
            setDaysRemaining(getDaysRemaining(updated.targetDate));
        } else {
            setPlan(current);
            setDaysRemaining(getDaysRemaining(current.targetDate));
        }

        // Auto trigger onboarding wizard on first visit if not yet completed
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
            <div className="h-44 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
        );
    }

    return (
        <>
            <section
                aria-label="Personalized Study Pace and Milestone Checklist"
                className={`w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm p-4 sm:p-5 transition-all select-none ${className}`}
                dir="rtl"
            >
                {/* Top Bar: Live Countdown & Edit Plan Action */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2.5 flex-wrap">
                        {/* Live Countdown Badge */}
                        <div
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold ${examMeta.accentColor}`}
                        >
                            <span className="text-sm">{examMeta.icon}</span>
                            {daysRemaining !== null ? (
                                daysRemaining > 0 ? (
                                    <span>
                                        ⏳ {daysRemaining} روز تا آزمون {examMeta.name}
                                    </span>
                                ) : daysRemaining === 0 ? (
                                    <span>🚨 امروز روز آزمون {examMeta.name} است!</span>
                                ) : (
                                    <span>⚠️ تاریخ آزمون سپری شده است</span>
                                )
                            ) : (
                                <span>🎯 در حال آماده‌سازی برای {examMeta.name}</span>
                            )}
                        </div>

                        {/* Benchmark & Daily Minutes Capsule */}
                        <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/80 px-2.5 py-1 rounded-lg">
                            <span className="flex items-center gap-1">
                                <Target className="w-3.5 h-3.5 text-indigo-500" />
                                <span>هدف: {plan.targetCLB}</span>
                            </span>
                            <span className="text-slate-300 dark:text-slate-600">•</span>
                            <span className="flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                <span>روزی {plan.dailyMinutes} دقیقه</span>
                            </span>
                        </div>
                    </div>

                    {/* Edit Plan Trigger */}
                    <button
                        type="button"
                        onClick={() => setIsWizardOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 border border-indigo-200/60 dark:border-indigo-900/50 transition cursor-pointer self-start sm:self-auto"
                        title="ویرایش تاریخ، مهارت‌ها و هدف"
                    >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>ویرایش برنامه (Edit Plan)</span>
                    </button>
                </div>

                {/* Progress Status Bar */}
                <div className="pt-3 pb-2 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                        <span className="font-extrabold text-slate-800 dark:text-slate-100">
                            چک‌لیست تمرین امروز:
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            ({completedCount} از {milestones.length} تسک تکمیل شده)
                        </span>
                    </div>

                    <div className="flex items-center gap-2 w-32 sm:w-44">
                        <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                                style={{ width: `${progressPercent}%` }}
                            />
                        </div>
                        <span className="font-mono font-bold text-[11px] text-emerald-600 dark:text-emerald-400 w-8 text-end">
                            {progressPercent}%
                        </span>
                    </div>
                </div>

                {/* Milestone Checklist Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                    {milestones.map((task) => {
                        const isDone = completedSet.has(task.id);
                        return (
                            <div
                                key={task.id}
                                className={`p-3 rounded-xl border transition flex items-center justify-between gap-2.5 ${
                                    isDone
                                        ? "bg-slate-50/80 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-800 text-slate-400"
                                        : "bg-white dark:bg-slate-800/80 border-slate-200/80 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-slate-600 shadow-2xs"
                                }`}
                            >
                                {/* Checkbox and Titles */}
                                <div className="flex items-start gap-2.5 min-w-0">
                                    <button
                                        type="button"
                                        onClick={() => toggleMilestone(task.id)}
                                        className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition cursor-pointer ${
                                            isDone
                                                ? "bg-emerald-500 border-emerald-500 text-white"
                                                : "border-slate-300 dark:border-slate-600 hover:border-indigo-500 bg-white dark:bg-slate-900"
                                        }`}
                                        title={isDone ? "علامت‌گذاری به عنوان انجام‌نشده" : "علامت‌گذاری به عنوان تکمیل‌شده"}
                                    >
                                        {isDone && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                    </button>

                                    <div className="min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <p
                                                className={`text-xs font-bold leading-snug truncate ${
                                                    isDone
                                                        ? "line-through text-slate-400 dark:text-slate-500"
                                                        : "text-slate-800 dark:text-slate-100"
                                                }`}
                                            >
                                                {task.faTitle}
                                            </p>
                                            {task.isWeakArea && (
                                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900">
                                                    نیاز به تمرین 🔥
                                                </span>
                                            )}
                                        </div>
                                        <span className="text-[10px] text-slate-400 block font-mono">
                                            {task.durationMinutes} min • {task.title}
                                        </span>
                                    </div>
                                </div>

                                {/* Direct Action Button */}
                                <Link
                                    href={task.href}
                                    className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${
                                        isDone
                                            ? "bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-600"
                                            : "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white"
                                    }`}
                                >
                                    <span>{isDone ? "تکرار" : "تمرین"}</span>
                                    <ArrowLeft className="w-3 h-3" />
                                </Link>
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* Attached Modal for editing or first-time setup */}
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
        <React.Suspense fallback={<div className="h-44 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />}>
            <StudyPaceWidgetInner {...props} />
        </React.Suspense>
    );
}
