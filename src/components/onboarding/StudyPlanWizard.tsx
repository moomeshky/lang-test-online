"use client";

import React, { useState, useEffect } from "react";
import {
    Calendar,
    Target,
    Clock,
    Award,
    CheckCircle2,
    ArrowRight,
    ArrowLeft,
    X,
    Sparkles,
    Flame,
    Compass,
    BookOpen,
    Check,
} from "lucide-react";
import {
    type TargetExamId,
    type SkillId,
    type UserStudyPlan,
    loadStudyPlan,
    saveStudyPlan,
    DEFAULT_STUDY_PLAN,
} from "@/lib/studyPlanStorage";
import { isExamKeyVisible } from "@/lib/examConfig";
import type { ExamKey } from "@/lib/questionsRepo";

const TARGET_EXAM_TO_KEY: Record<TargetExamId, ExamKey> = {
    "celpip": "celpip",
    "pte-core": "pte",
    "tcf-canada": "tcf",
    "tef-canada": "tef",
};

interface StudyPlanWizardProps {
    isOpen: boolean;
    onClose: () => void;
    onSaved?: (plan: UserStudyPlan) => void;
    initialPlan?: UserStudyPlan;
}

const EXAM_OPTIONS: {
    id: TargetExamId;
    title: string;
    faTitle: string;
    lang: "en" | "fr";
    icon: string;
    badge: string;
    desc: string;
    accentBorder: string;
}[] = [
    {
        id: "celpip",
        title: "CELPIP General",
        faTitle: "سلپیپ جنرال کانادا",
        lang: "en",
        icon: "🍁",
        badge: "CLB 4–12",
        desc: "انگلیسی کاربردی کانادایی برای اکسپرس انتری و اقامت دائم",
        accentBorder: "hover:border-red-500",
    },
    {
        id: "pte-core",
        title: "PTE Core™",
        faTitle: "پی‌تی‌ای کور پیرسون",
        lang: "en",
        icon: "🎯",
        badge: "Pearson Scale",
        desc: "آزمون کامپیوتری سریع پیرسون با نتایج ۲ روزه برای مهاجرت",
        accentBorder: "hover:border-teal-500",
    },
    {
        id: "tcf-canada",
        title: "TCF Canada",
        faTitle: "تی‌سی‌اف کانادا (FEI)",
        lang: "fr",
        icon: "🇫🇷",
        badge: "NCLC 4–12",
        desc: "سنجش فرانسوی با ۳۹ سوال تستی و بدون نمره منفی",
        accentBorder: "hover:border-blue-500",
    },
    {
        id: "tef-canada",
        title: "TEF Canada",
        faTitle: "تف کانادا (CCIP)",
        lang: "fr",
        icon: "🔴",
        badge: "NCLC 4–12",
        desc: "آزمون اتاق بازرگانی پاریس با ۵۰ سوال خواندن و ۶۰ شنیداری",
        accentBorder: "hover:border-rose-500",
    },
];

const QUICK_DATES = [
    { id: "1m", label: "< 1 Month", faLabel: "کمتر از ۱ ماه (فشرده)", days: 25 },
    { id: "3m", label: "1-3 Months", faLabel: "۱ تا ۳ ماه (استاندارد)", days: 60 },
    { id: "6m", label: "3+ Months", faLabel: "بیش از ۳ ماه (بلندمدت)", days: 120 },
    { id: "none", label: "Not yet registered", faLabel: "هنوز ثبت‌نام نکرده‌ام", days: 0 },
];

const ENGLISH_BENCHMARKS = [
    {
        id: "CLB 7",
        title: "CLB 7 (B2 Threshold)",
        faTitle: "سطح متوسط رو به بالا (حداقل اکسپرس انتری)",
        desc: "مناسب برای متقاضیان جاب آفر یا داشتن امتیاز سن و سابقه کار بالا",
    },
    {
        id: "CLB 9",
        title: "CLB 9 (CRS Max Points)",
        faTitle: "سطح طلایی اقامت دائم (بیشترین پرش امتیاز)",
        desc: "افزایش ۱۰۰+ امتیاز CRS در سیستم اکسپرس انتری کانادا",
        recommended: true,
    },
    {
        id: "CLB 10+",
        title: "CLB 10+ (Fluent / Native)",
        faTitle: "تسلط کامل و حداکثر امتیاز ممکن زبان",
        desc: "ایده‌آل برای قبولی در انتخاب‌های جنرال بدون نیاز به نامزدی استانی",
    },
];

const FRENCH_BENCHMARKS = [
    {
        id: "NCLC 7",
        title: "NCLC 7 (Niveau B2)",
        faTitle: "آستانه کسب ۵۰ امتیاز بونوس فرانسه اکسپرس انتری",
        desc: "حداقل نمره برای واجد شرایط شدن در دسته‌بندی قرعه‌کشی‌های زبان فرانسه",
        recommended: true,
    },
    {
        id: "NCLC 8+",
        title: "NCLC 8+ (Niveau C1)",
        faTitle: "تسلط پیشرفته و حداکثر امتیاز در مهارت‌های زبانی",
        desc: "امتیاز فوق‌العاده برای نامزدی استانی انتاریو و برنامه‌های کبک",
    },
];

const TIME_OPTIONS = [
    {
        minutes: 30,
        label: "30 mins / روزی نیم ساعت",
        desc: "تمرین سبک و پیوسته (حل روزانه ۱ یا ۲ تسک متمرکز)",
    },
    {
        minutes: 60,
        label: "60 mins / روزی ۱ ساعت",
        desc: "تعادل ایده‌آل روزانه برای تسلط بر مهارت‌های ضعیف‌تر",
        recommended: true,
    },
    {
        minutes: 120,
        label: "120+ mins / روزی ۲ ساعت یا بیشتر",
        desc: "برنامه فشرده ویژه داوطلبانی با زمان کمتر از ۶۰ روز تا آزمون",
    },
];

const SKILL_OPTIONS: { id: SkillId; title: string; faTitle: string; icon: string }[] = [
    { id: "speaking", title: "Speaking", faTitle: "گفتاری و مکالمه", icon: "🎙️" },
    { id: "writing", title: "Writing", faTitle: "نگارش و ایمیل‌نویسی", icon: "✍️" },
    { id: "reading", title: "Reading", faTitle: "درک مطلب و متن", icon: "📖" },
    { id: "listening", title: "Listening", faTitle: "شنیداری و صوتی", icon: "🎧" },
];

export default function StudyPlanWizard({
    isOpen,
    onClose,
    onSaved,
    initialPlan,
}: StudyPlanWizardProps) {
    const [step, setStep] = useState<number>(1);
    const [isSaving, setIsSaving] = useState(false);

    // Form state
    const [targetExam, setTargetExam] = useState<TargetExamId>("celpip");
    const [targetDate, setTargetDate] = useState<string>("");
    const [selectedQuickDate, setSelectedQuickDate] = useState<string>("3m");
    const [targetCLB, setTargetCLB] = useState<string>("CLB 9");
    const [dailyMinutes, setDailyMinutes] = useState<number>(60);
    const [weakSkills, setWeakSkills] = useState<SkillId[]>(["speaking", "writing"]);

    const visibleExamOptions = EXAM_OPTIONS.filter((exam) =>
        isExamKeyVisible(TARGET_EXAM_TO_KEY[exam.id])
    );

    useEffect(() => {
        if (isOpen) {
            const plan = initialPlan || loadStudyPlan();
            const isSavedVisible =
                Boolean(TARGET_EXAM_TO_KEY[plan.targetExam]) &&
                isExamKeyVisible(TARGET_EXAM_TO_KEY[plan.targetExam]);
            const fallbackExam = visibleExamOptions[0]?.id ?? "celpip";
            const safeExam = isSavedVisible ? plan.targetExam : fallbackExam;
            const isSafeExamFrench =
                safeExam === "tcf-canada" || safeExam === "tef-canada";
            const safeCLB =
                isSafeExamFrench
                    ? plan.targetCLB?.startsWith("NCLC")
                        ? plan.targetCLB
                        : "NCLC 7"
                    : plan.targetCLB?.startsWith("CLB")
                    ? plan.targetCLB
                    : "CLB 9";

            setTargetExam(safeExam);
            setTargetDate(plan.targetDate === "unregistered" ? "" : plan.targetDate);
            setSelectedQuickDate(plan.targetDate === "unregistered" ? "none" : "3m");
            setTargetCLB(safeCLB);
            setDailyMinutes(plan.dailyMinutes);
            setWeakSkills(plan.weakSkills.length ? plan.weakSkills : ["speaking", "writing"]);
            setStep(1);
        }
    }, [isOpen, initialPlan]);

    if (!isOpen) return null;

    const isFrench = targetExam === "tcf-canada" || targetExam === "tef-canada";
    const benchmarkOptions = isFrench ? FRENCH_BENCHMARKS : ENGLISH_BENCHMARKS;

    // Quick date picker helper
    const handleSelectQuickDate = (id: string, days: number) => {
        setSelectedQuickDate(id);
        if (id === "none") {
            setTargetDate("unregistered");
        } else {
            const d = new Date();
            d.setDate(d.getDate() + days);
            setTargetDate(d.toISOString().split("T")[0]);
        }
    };

    // Toggle weak skill multi-select
    const toggleWeakSkill = (skill: SkillId) => {
        if (weakSkills.includes(skill)) {
            // Keep at least one skill selected
            if (weakSkills.length > 1) {
                setWeakSkills(weakSkills.filter((s) => s !== skill));
            }
        } else {
            setWeakSkills([...weakSkills, skill]);
        }
    };

    const handleNext = () => {
        if (step < 4) {
            setStep(step + 1);
        } else {
            handleSave();
        }
    };

    const handleSave = async () => {
        setIsSaving(true);
        const finalPlan: UserStudyPlan = {
            targetExam,
            targetDate: targetDate || "unregistered",
            targetCLB,
            dailyMinutes,
            weakSkills,
            onboardingCompleted: true,
            completedMilestones: [],
            lastActiveDate: new Date().toISOString().split("T")[0],
        };

        await saveStudyPlan(finalPlan);
        setIsSaving(false);
        onSaved?.(finalPlan);
        onClose();
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
            <div
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-2xl w-full flex flex-col overflow-hidden max-h-[92vh] select-none"
                dir="rtl"
            >
                {/* Modal Top Header */}
                <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                            <Compass className="w-4 h-4" />
                        </div>
                        <div>
                            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                                برنامه‌ریزی هوشمند مطالعاتی (Study Planner)
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                مرحله {step} از ۴: تنظیم هدف، تاریخ آزمون و برنامه روزانه
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                        title="بستن"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Step Progress Indicators */}
                <div className="grid grid-cols-4 gap-1.5 px-6 pt-3">
                    {[1, 2, 3, 4].map((s) => (
                        <div
                            key={s}
                            className={`h-1.5 rounded-full transition-all duration-300 ${
                                s < step
                                    ? "bg-emerald-500"
                                    : s === step
                                    ? "bg-indigo-600"
                                    : "bg-slate-200 dark:bg-slate-800"
                            }`}
                        />
                    ))}
                </div>

                {/* Modal Content Body */}
                <div className="p-6 overflow-y-auto space-y-6 flex-1">
                    {/* STEP 1: TARGET EXAM */}
                    {step === 1 && (
                        <div className="space-y-4 animate-in fade-in duration-150">
                            <div>
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
                                    آزمون هدف خود را برای مهاجرت انتخاب کنید:
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    تمام تمرین‌ها، شبیه‌سازها و سوالات روزانه بر اساس این آزمون تطبیق خواهند یافت.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {visibleExamOptions.map((exam) => {
                                    const isSelected = targetExam === exam.id;
                                    return (
                                        <button
                                            key={exam.id}
                                            type="button"
                                            onClick={() => {
                                                setTargetExam(exam.id);
                                                // Reset benchmark when switching between EN and FR
                                                if (exam.lang === "fr" && !targetCLB.startsWith("NCLC")) {
                                                    setTargetCLB("NCLC 7");
                                                } else if (exam.lang === "en" && !targetCLB.startsWith("CLB")) {
                                                    setTargetCLB("CLB 9");
                                                }
                                            }}
                                            className={`p-4 rounded-2xl border text-start transition cursor-pointer flex flex-col justify-between gap-3 ${
                                                isSelected
                                                    ? "bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-600 ring-2 ring-indigo-500/20 shadow-sm"
                                                    : "bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-2xl">{exam.icon}</span>
                                                    <div>
                                                        <h4 className="font-extrabold text-sm text-slate-900 dark:text-white" dir="ltr">
                                                            {exam.title}
                                                        </h4>
                                                        <span className="text-xs text-slate-500 dark:text-slate-400">
                                                            {exam.faTitle}
                                                        </span>
                                                    </div>
                                                </div>
                                                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                                    {exam.badge}
                                                </span>
                                            </div>

                                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                                                {exam.desc}
                                            </p>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* STEP 2: TEST DATE */}
                    {step === 2 && (
                        <div className="space-y-4 animate-in fade-in duration-150">
                            <div>
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
                                    زمان حدودی یا تاریخ دقیق آزمون شما چه زمانی است؟
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    شمارش معکوس زنده و سرعت مطالعه روزانه بر پایه این تاریخ تنظیم می‌شود.
                                </p>
                            </div>

                            {/* Quick selection pills */}
                            <div className="grid grid-cols-2 gap-2.5">
                                {QUICK_DATES.map((qd) => (
                                    <button
                                        key={qd.id}
                                        type="button"
                                        onClick={() => handleSelectQuickDate(qd.id, qd.days)}
                                        className={`p-3 rounded-xl border text-start text-xs font-semibold transition cursor-pointer flex items-center justify-between ${
                                            selectedQuickDate === qd.id
                                                ? "bg-indigo-50 dark:bg-indigo-950/60 border-indigo-600 text-indigo-700 dark:text-indigo-300"
                                                : "bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300"
                                        }`}
                                    >
                                        <div>
                                            <span className="block font-bold">{qd.label}</span>
                                            <span className="text-[10px] text-slate-400 font-normal">{qd.faLabel}</span>
                                        </div>
                                        {selectedQuickDate === qd.id && (
                                            <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />
                                        )}
                                    </button>
                                ))}
                            </div>

                            {/* Custom Date Input */}
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                    یا انتخاب تاریخ دقیق تقویمی (میلادی):
                                </label>
                                <div className="relative">
                                    <input
                                        type="date"
                                        min={new Date().toISOString().split("T")[0]}
                                        value={targetDate === "unregistered" ? "" : targetDate}
                                        onChange={(e) => {
                                            setTargetDate(e.target.value);
                                            setSelectedQuickDate("custom");
                                        }}
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                                        dir="ltr"
                                    />
                                    <Calendar className="w-4 h-4 text-slate-400 absolute start-3 top-3 pointer-events-none" />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* STEP 3: TARGET BENCHMARK */}
                    {step === 3 && (
                        <div className="space-y-4 animate-in fade-in duration-150">
                            <div>
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
                                    هدف نمره یا معیار زبانی (Benchmark) شما چیست؟
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    معیار امتیازبندی اکسپرس انتری کانادا بر پایه چارچوب CLB / NCLC ارزیابی می‌شود.
                                </p>
                            </div>

                            <div className="space-y-2.5">
                                {benchmarkOptions.map((opt) => {
                                    const isSelected = targetCLB === opt.id;
                                    return (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() => setTargetCLB(opt.id)}
                                            className={`w-full p-4 rounded-2xl border text-start transition cursor-pointer flex items-center justify-between gap-3 ${
                                                isSelected
                                                    ? "bg-indigo-50/80 dark:bg-indigo-950/60 border-indigo-600 ring-2 ring-indigo-500/20"
                                                    : "bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                                            }`}
                                        >
                                            <div>
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="font-extrabold text-sm text-slate-900 dark:text-white" dir="ltr">
                                                        {opt.title}
                                                    </span>
                                                    {opt.recommended && (
                                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                                                            پیشنهادی CRS
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300 mb-0.5">
                                                    {opt.faTitle}
                                                </p>
                                                <p className="text-[11px] text-slate-400">
                                                    {opt.desc}
                                                </p>
                                            </div>
                                            <div
                                                className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                                                    isSelected
                                                        ? "border-indigo-600 bg-indigo-600 text-white"
                                                        : "border-slate-300 dark:border-slate-600"
                                                }`}
                                            >
                                                {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* STEP 4: DAILY MINUTES & WEAK SKILLS */}
                    {step === 4 && (
                        <div className="space-y-5 animate-in fade-in duration-150">
                            {/* Part A: Daily Availability */}
                            <div>
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
                                    زمان در دسترس شما برای مطالعه در روز چقدر است؟
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mb-2.5">
                                    تعداد تسک‌های پیشنهادی در چک‌لیست روزانه متناسب با این زمان تنظیم می‌شود.
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                    {TIME_OPTIONS.map((time) => {
                                        const isSelected = dailyMinutes === time.minutes;
                                        return (
                                            <button
                                                key={time.minutes}
                                                type="button"
                                                onClick={() => setDailyMinutes(time.minutes)}
                                                className={`p-3 rounded-xl border text-start transition cursor-pointer flex flex-col justify-between ${
                                                    isSelected
                                                        ? "bg-indigo-50 dark:bg-indigo-950/60 border-indigo-600 text-indigo-900 dark:text-indigo-200"
                                                        : "bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300"
                                                }`}
                                            >
                                                <span className="font-bold text-xs mb-1">{time.label}</span>
                                                <span className="text-[10px] text-slate-400 leading-tight">
                                                    {time.desc}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Part B: Primary Weak Areas (Multi-select) */}
                            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
                                    مهارت‌های نیازمند تقویت و تمرین بیشتر (Weak Skills):
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mb-2.5">
                                    سیستم هوشمند هوش مصنوعی تمرکز تسک‌های روزانه را بر این مهارت‌ها معطوف خواهد کرد.
                                </p>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    {SKILL_OPTIONS.map((skill) => {
                                        const isSelected = weakSkills.includes(skill.id);
                                        return (
                                            <button
                                                key={skill.id}
                                                type="button"
                                                onClick={() => toggleWeakSkill(skill.id)}
                                                className={`p-2.5 rounded-xl border text-center transition cursor-pointer flex flex-col items-center gap-1 ${
                                                    isSelected
                                                        ? "bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-700 dark:text-rose-300 shadow-xs"
                                                        : "bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300"
                                                }`}
                                            >
                                                <span className="text-xl">{skill.icon}</span>
                                                <span className="text-xs font-bold">{skill.title}</span>
                                                <span className="text-[10px] text-slate-400 font-normal">{skill.faTitle}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Modal Footer Controls */}
                <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    {step > 1 ? (
                        <button
                            type="button"
                            onClick={() => setStep(step - 1)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition cursor-pointer"
                        >
                            <ArrowRight className="w-3.5 h-3.5" />
                            <span>مرحله قبل</span>
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
                        >
                            انصراف
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={handleNext}
                        disabled={isSaving}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20 transition cursor-pointer disabled:opacity-50"
                    >
                        <span>{step === 4 ? (isSaving ? "در حال ثبت..." : "ذخیره و ایجاد برنامه 🚀") : "ادامه"}</span>
                        {step < 4 && <ArrowLeft className="w-3.5 h-3.5" />}
                    </button>
                </div>
            </div>
        </div>
    );
}