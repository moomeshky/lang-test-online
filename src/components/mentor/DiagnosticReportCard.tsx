"use client";

import React from "react";
import Link from "next/link";
import {
    Award,
    CheckCircle2,
    AlertTriangle,
    Clock,
    BookOpen,
    Lightbulb,
    ArrowLeft,
    TrendingUp,
    ShieldAlert,
    Target,
    Zap,
} from "lucide-react";

export interface DiagnosticDimension {
    score: number; // 0 to 100
    label: string;
    faLabel: string;
    feedback: string;
    faFeedback: string;
}

export interface RemedialActionItem {
    id: string;
    title: string;
    faTitle: string;
    description: string;
    faDescription: string;
    actionUrl: string;
    difficulty: "Easy" | "Medium" | "Hard";
}

export interface TestSubmissionResult {
    id: string;
    examType: "celpip" | "pte-core" | "tcf-canada" | "tef-canada";
    skill: "speaking" | "writing" | "reading" | "listening";
    taskTitle: string;
    rawScore: number;
    maxRawScore: number;
    benchmarkLabel: string; // e.g. "CLB 8" or "NCLC 7"
    targetBenchmark: string; // e.g. "CLB 9"
    submittedAt: string;
    dimensions: {
        vocabulary: DiagnosticDimension;
        grammar: DiagnosticDimension;
        timeManagement: DiagnosticDimension;
        coherence?: DiagnosticDimension;
    };
    strengths: string[];
    weaknesses: string[];
    remedialActionItems: RemedialActionItem[];
}

export const SAMPLE_SUBMISSION_RESULT: TestSubmissionResult = {
    id: "sub-recent-01",
    examType: "celpip",
    skill: "writing",
    taskTitle: "CELPIP Writing Task 1: Formal Email",
    rawScore: 8.2,
    maxRawScore: 12,
    benchmarkLabel: "CLB 8",
    targetBenchmark: "CLB 9",
    submittedAt: "امروز، ساعت ۱۴:۳۰",
    dimensions: {
        vocabulary: {
            score: 75,
            label: "Vocabulary Diversity",
            faLabel: "تنوع واژگان و کالوکیشن‌ها",
            feedback: "Good topic-specific vocabulary, but overusing repetitive transition words.",
            faFeedback: "استفاده از لغات اداری مناسب بود، اما کلمات ربط مانند 'Also' و 'Furthermore' تکراری به کار رفته‌اند.",
        },
        grammar: {
            score: 82,
            label: "Grammar Accuracy",
            faLabel: "دقت گرامری و ساختار جملات",
            feedback: "Complex sentence clauses constructed accurately. Watch out for preposition pairings.",
            faFeedback: "جملات مرکب و پیچیده به درستی ساخته شدند؛ تنها ۲ اشتباه در حروف اضافه مشاهده شد.",
        },
        timeManagement: {
            score: 68,
            label: "Time Management",
            faLabel: "مدیریت زمان و مهلت نگارش",
            feedback: "Spent 22 out of 27 minutes on the opening paragraph; final proofreading was rushed.",
            faFeedback: "زمان زیادی صرف پاراگراف آغازین شد و تنها ۲ دقیقه برای بازخوانی نهایی باقی ماند.",
        },
        coherence: {
            score: 85,
            label: "Coherence & Task Fulfillment",
            faLabel: "انسجام متن و پوشش دستورالعمل‌ها",
            feedback: "Addressed all 3 required bullet points effectively and politely.",
            faFeedback: "هر ۳ بند خواسته شده در سناریو به صورت کامل و با لحن محترمانه پوشش داده شدند.",
        },
    },
    strengths: [
        "رعایت دقیق لحن رسمی و متناسب با ایمیل به سرپرست یا مدیریت",
        "استفاده صحیح از وجه مجهول (Passive Voice) برای لحن بی‌طرفانه اداری",
        "تقسیم‌بندی ایده‌آل متن به ۴ پاراگراف مشخص و استاندارد",
    ],
    weaknesses: [
        "کمبود زمان برای ویرایش املایی (تایپ عجولانه واژگان در ۵ دقیقه پایانی)",
        "عدم استفاده از عبارات شرطی پیشرفته (Inversion یا Mixed Conditionals) برای ارتقا به نمره ۹",
    ],
    remedialActionItems: [
        {
            id: "act-1",
            title: "Practice Inverted Conditionals for Formal Requests",
            faTitle: "تمرین ساختارهای شرطی معکوس (Should you require... / Had I been informed...)",
            description: "Replace standard 'If you have any questions' with advanced C1-level inversions.",
            faDescription: "استفاده از این ساختار در ایمیل‌های سلپیپ فوراً توجه ممتحن را جلب کرده و نمره ۹ را تضمین می‌کند.",
            actionUrl: "/practice/celpip/writing/1",
            difficulty: "Medium",
        },
        {
            id: "act-2",
            title: "5-Minute Timed Outlining Drill",
            faTitle: "تمرین طراحی سریع چارچوب ایمیل در ۳ الی ۵ دقیقه",
            description: "Practice planning the 3 bullet points before typing to balance your 27-minute countdown.",
            faDescription: "پیش از شروع تایپ، نکات کلیدی هر بند را یادداشت کنید تا در پایان حداقل ۴ دقیقه وقت بازخوانی داشته باشید.",
            actionUrl: "/practice/celpip/writing/1",
            difficulty: "Easy",
        },
    ],
};

interface DiagnosticReportCardProps {
    submission?: TestSubmissionResult;
    className?: string;
}

export default function DiagnosticReportCard({
    submission = SAMPLE_SUBMISSION_RESULT,
    className = "",
}: DiagnosticReportCardProps) {
    const isTargetAchieved = submission.benchmarkLabel === submission.targetBenchmark;

    return (
        <div className={`space-y-6 select-none ${className}`} dir="rtl">
            {/* 1. Header & Official Benchmark Badge Banner */}
            <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white border border-indigo-500/30 shadow-md">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                                گزارش تشخیصی هوش مصنوعی (AI Diagnostic)
                            </span>
                            <span className="text-xs text-slate-400">{submission.submittedAt}</span>
                        </div>
                        <h3 className="text-lg sm:text-xl font-bold tracking-tight text-white flex items-center gap-2">
                            <Award className="w-5 h-5 text-amber-400 shrink-0" />
                            <span>{submission.taskTitle}</span>
                        </h3>
                        <p className="text-xs text-slate-300">
                            تحلیل تخصصی مولفه‌های زبانی و تعیین سطح دقیق تطبیقی طبق چارچوب رسمی IRCC
                        </p>
                    </div>

                    {/* Official Benchmark Scale Capsule */}
                    <div className="flex items-center gap-3 bg-white/10 dark:bg-black/30 backdrop-blur-sm p-3 rounded-xl border border-white/15 shrink-0">
                        <div className="text-center px-2">
                            <span className="text-[10px] text-slate-300 block">سطح ارزیابی‌شده</span>
                            <span className="text-2xl font-black text-amber-400 tracking-wider" dir="ltr">
                                {submission.benchmarkLabel}
                            </span>
                        </div>
                        <div className="h-8 w-px bg-white/20" />
                        <div className="text-center px-2">
                            <span className="text-[10px] text-slate-300 block">هدف داوطلب</span>
                            <span className="text-2xl font-black text-emerald-400 tracking-wider" dir="ltr">
                                {submission.targetBenchmark}
                            </span>
                        </div>
                        <div className="h-8 w-px bg-white/20" />
                        <div className="text-center px-1">
                            <span className="text-[10px] text-slate-300 block">نمره خام</span>
                            <span className="text-sm font-bold font-mono text-slate-200">
                                {submission.rawScore} / {submission.maxRawScore}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Progress bar to target benchmark */}
                <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between gap-4 text-xs">
                    <span className="text-slate-300 flex items-center gap-1.5">
                        <Target className="w-3.5 h-3.5 text-indigo-400" />
                        <span>فاصله تا نمره هدف ({submission.targetBenchmark}):</span>
                        <strong className="text-amber-300 font-bold">تنها ۱ سطح نیاز به ارتقا</strong>
                    </span>
                    <span className="text-[11px] font-mono text-emerald-300 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-500/30">
                        واجد شرایط اکسپرس انتری ✓
                    </span>
                </div>
            </div>

            {/* 2. Strength & Weakness Dimensional Breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Vocabulary Diversity */}
                <div className="p-4 rounded-xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                            <BookOpen className="w-4 h-4 text-indigo-500" />
                            <span>تنوع واژگان</span>
                        </span>
                        <span className="font-mono font-bold text-xs text-indigo-600 dark:text-indigo-400">
                            {submission.dimensions.vocabulary.score}%
                        </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                            className="h-full bg-indigo-500 rounded-full transition-all duration-300"
                            style={{ width: `${submission.dimensions.vocabulary.score}%` }}
                        />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        {submission.dimensions.vocabulary.faFeedback}
                    </p>
                </div>

                {/* Grammar Accuracy */}
                <div className="p-4 rounded-xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            <span>دقت گرامری</span>
                        </span>
                        <span className="font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400">
                            {submission.dimensions.grammar.score}%
                        </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                            className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                            style={{ width: `${submission.dimensions.grammar.score}%` }}
                        />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        {submission.dimensions.grammar.faFeedback}
                    </p>
                </div>

                {/* Time Management */}
                <div className="p-4 rounded-xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                            <Clock className="w-4 h-4 text-amber-500" />
                            <span>مدیریت زمان</span>
                        </span>
                        <span className="font-mono font-bold text-xs text-amber-600 dark:text-amber-400">
                            {submission.dimensions.timeManagement.score}%
                        </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                            className="h-full bg-amber-500 rounded-full transition-all duration-300"
                            style={{ width: `${submission.dimensions.timeManagement.score}%` }}
                        />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        {submission.dimensions.timeManagement.faFeedback}
                    </p>
                </div>
            </div>

            {/* 3. Strengths vs Weaknesses Comparison */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/40 space-y-2.5">
                    <h4 className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>نقاط قوت کلیدی (Strengths):</span>
                    </h4>
                    <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 pr-4 list-disc marker:text-emerald-500">
                        {submission.strengths.map((s, idx) => (
                            <li key={idx}>{s}</li>
                        ))}
                    </ul>
                </div>

                <div className="p-4 rounded-xl border bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/40 space-y-2.5">
                    <h4 className="text-xs font-extrabold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-rose-600" />
                        <span>حوزه‌های نیازمند بهبود (Weaknesses):</span>
                    </h4>
                    <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 pr-4 list-disc marker:text-rose-500">
                        {submission.weaknesses.map((w, idx) => (
                            <li key={idx}>{w}</li>
                        ))}
                    </ul>
                </div>
            </div>

            {/* 4. AI Remedial Recommendations (Action items to jump to next band) */}
            <div className="p-5 rounded-2xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600">
                            <Lightbulb className="w-4 h-4" />
                        </div>
                        <div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                                برنامه اقدام ترمیمی هوش مصنوعی (Remedial Action Items)
                            </h4>
                            <p className="text-xs text-slate-400">
                                اجرای این ۲ تمرین برای پرش به سطح {submission.targetBenchmark} توصیه می‌شود:
                            </p>
                        </div>
                    </div>
                    <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-1 rounded-full border border-indigo-100 dark:border-indigo-800">
                        پرش تضمینی نمره
                    </span>
                </div>

                <div className="space-y-2.5">
                    {submission.remedialActionItems.map((item) => (
                        <div
                            key={item.id}
                            className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-indigo-300 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                            <div className="space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                                        {item.faTitle}
                                    </span>
                                    <span className="text-[10px] font-mono text-slate-400" dir="ltr">
                                        ({item.title})
                                    </span>
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                                    {item.faDescription}
                                </p>
                            </div>

                            <Link
                                href={item.actionUrl}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition shrink-0 self-start sm:self-center"
                            >
                                <span>انجام تمرین هدفمند</span>
                                <ArrowLeft className="w-3.5 h-3.5" />
                            </Link>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

