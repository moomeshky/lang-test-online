"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
    ShieldAlert,
    CheckCircle2,
    RotateCcw,
    Filter,
    Search,
    BookOpen,
    Headphones,
    PenTool,
    Mic,
    Check,
    Clock,
    Sparkles,
    Trash2,
    ChevronDown,
} from "lucide-react";

export interface VaultMistakeItem {
    id: string;
    skill: "listening" | "reading" | "writing" | "speaking";
    category: "Grammar" | "Vocabulary" | "Spelling" | "Timing" | "Comprehension";
    exam: "celpip" | "pte-core" | "tcf-canada" | "tef-canada";
    taskName: string;
    questionContext: string;
    wrongAnswer: string;
    correctAnswer: string;
    explanation: string;
    retryHref: string;
    isMastered: boolean;
    dateAdded: string;
}

export const INITIAL_MISTAKE_VAULT: VaultMistakeItem[] = [
    {
        id: "mv-1",
        skill: "writing",
        category: "Grammar",
        exam: "celpip",
        taskName: "Writing Task 1 (Formal Email)",
        questionContext: "Subject: Request for lease extension inquiry to property management",
        wrongAnswer: "Despite of my repeated phone calls to the front desk regarding the heating issue",
        correctAnswer: "Despite my repeated phone calls / In spite of my repeated phone calls",
        explanation: "بعد از واژه Despite هرگز از حرف اضافه of استفاده نمی‌شود. یا از Despite به تنهایی استفاده کنید یا عبارت In spite of را به کار ببرید.",
        retryHref: "/practice/celpip/writing/1",
        isMastered: false,
        dateAdded: "۲ روز پیش",
    },
    {
        id: "mv-2",
        skill: "listening",
        category: "Comprehension",
        exam: "celpip",
        taskName: "Listening Part 4 (News Item)",
        questionContext: "Why did the city council postpone the transit expansion budget vote?",
        wrongAnswer: "Due to widespread neighborhood protests against highway noise levels.",
        correctAnswer: "Because environmental impact assessments were delayed by winter storms.",
        explanation: "در مکالمه صوتی گوینده تصریح کرد که تعویق به دلیل تأخیر در ارزیابی زیست‌محیطی ناشی از طوفان زمستانی بوده است؛ اعتراضات محلی مربوط به پروژه دیگری بود.",
        retryHref: "/practice/celpip/listening/4",
        isMastered: false,
        dateAdded: "۳ روز پیش",
    },
    {
        id: "mv-3",
        skill: "reading",
        category: "Vocabulary",
        exam: "pte-core",
        taskName: "Reading: Fill in the Blanks (R&W)",
        questionContext: "Corporate innovation relies on ... employee collaboration.",
        wrongAnswer: "fostering (انتخاب اشتباه: furthering)",
        correctAnswer: "fostering collaborative teamwork",
        explanation: "کالوکیشن استاندارد اداری در آزمون پیرسون foster collaboration است، نه further collaboration.",
        retryHref: "/practice/pte-core/reading/fib_rw",
        isMastered: true,
        dateAdded: "۵ روز پیش",
    },
    {
        id: "mv-4",
        skill: "writing",
        category: "Spelling",
        exam: "celpip",
        taskName: "Writing Task 2 (Survey Response)",
        questionContext: "Option A: Expanding community recreational facilities",
        wrongAnswer: "accomodation / untill",
        correctAnswer: "accommodation (دو تا c و دو تا m) / until (یک l)",
        explanation: "این دو واژه از خطاهای پرریسک تایپی هستند که در الگوریتم تصحیح هوش مصنوعی سلپیپ باعث کسر نمره دایره لغات می‌شوند.",
        retryHref: "/practice/celpip/writing/2",
        isMastered: false,
        dateAdded: "۱ هفته پیش",
    },
    {
        id: "mv-5",
        skill: "speaking",
        category: "Grammar",
        exam: "tcf-canada",
        taskName: "Expression Orale: Tâche 2",
        questionContext: "Poser des questions sur une annonce de colocation",
        wrongAnswer: "Est-ce que c'est possible de je visite l'appartement ?",
        correctAnswer: "Serait-il possible de visiter l'appartement demain ?",
        explanation: "در زبان فرانسه بعد از حرف اضافه de از مصدر (visiter) یا ساختار شرطی مودبانه (Conditionnel de politesse) استفاده می‌شود.",
        retryHref: "/practice/tcf-canada/speaking/2",
        isMastered: false,
        dateAdded: "۱ هفته پیش",
    },
];

interface MistakeVaultProps {
    className?: string;
    onRetry?: (mistake: VaultMistakeItem) => void;
}

export default function MistakeVault({ className = "", onRetry }: MistakeVaultProps) {
    const [mistakes, setMistakes] = useState<VaultMistakeItem[]>(INITIAL_MISTAKE_VAULT);
    const [selectedSkill, setSelectedSkill] = useState<"all" | "listening" | "reading" | "writing" | "speaking">("all");
    const [selectedCategory, setSelectedCategory] = useState<string>("all");
    const [searchQuery, setSearchQuery] = useState("");

    const filteredMistakes = useMemo(() => {
        return mistakes.filter((item) => {
            const matchesSkill = selectedSkill === "all" || item.skill === selectedSkill;
            const matchesCat = selectedCategory === "all" || item.category === selectedCategory;
            const matchesQuery =
                !searchQuery ||
                item.wrongAnswer.toLowerCase().includes(searchQuery.toLowerCase()) ||
                item.correctAnswer.toLowerCase().includes(searchQuery.toLowerCase()) ||
                item.explanation.toLowerCase().includes(searchQuery.toLowerCase()) ||
                item.taskName.toLowerCase().includes(searchQuery.toLowerCase());
            return matchesSkill && matchesCat && matchesQuery;
        });
    }, [mistakes, selectedSkill, selectedCategory, searchQuery]);

    const toggleMastered = (id: string) => {
        setMistakes((prev) =>
            prev.map((m) => (m.id === id ? { ...m, isMastered: !m.isMastered } : m))
        );
    };

    const deleteMistake = (id: string) => {
        setMistakes((prev) => prev.filter((m) => m.id !== id));
    };

    const pendingCount = mistakes.filter((m) => !m.isMastered).length;
    const masteredCount = mistakes.filter((m) => m.isMastered).length;

    return (
        <div className={`space-y-6 select-none ${className}`} dir="rtl">
            {/* Header & Stats Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                <div>
                    <div className="flex items-center gap-2">
                        <span className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600">
                            <ShieldAlert className="w-4 h-4" />
                        </span>
                        <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                            بانک اشتباهات و بازبینی هوشمند (Mistake Vault)
                        </h3>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        سوالات و اشتباهات نشانه‌گذاری‌شده در آزمون‌ها را در حالت تمرینی آزاد مرور کنید.
                    </p>
                </div>

                <div className="flex items-center gap-3">
                    <div className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300 text-xs font-bold">
                        <span>{pendingCount} نیاز به مرور</span>
                    </div>
                    <div className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                        <span>{masteredCount} رفع‌شده ✓</span>
                    </div>
                </div>
            </div>

            {/* Filter Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                {/* Skill Filter Buttons */}
                <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 overflow-x-auto scrollbar-none">
                    {[
                        { id: "all", label: "همه مهارت‌ها" },
                        { id: "writing", label: "نگارش (Writing)" },
                        { id: "reading", label: "درک مطلب (Reading)" },
                        { id: "listening", label: "شنیداری (Listening)" },
                        { id: "speaking", label: "گفتاری (Speaking)" },
                    ].map((s) => (
                        <button
                            key={s.id}
                            type="button"
                            onClick={() => setSelectedSkill(s.id as any)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                                selectedSkill === s.id
                                    ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                            }`}
                        >
                            {s.label}
                        </button>
                    ))}
                </div>

                {/* Search Box */}
                <div className="relative w-full sm:w-64">
                    <input
                        type="text"
                        placeholder="جستجو در سوالات و اشتباهات..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full px-3 py-1.5 ps-8 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-2.5" />
                </div>
            </div>

            {/* Mistakes List Grid */}
            {filteredMistakes.length === 0 ? (
                <div className="p-10 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 space-y-2">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                    <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                        هیچ اشتباهی در این دسته‌بندی یافت نشد!
                    </h4>
                    <p className="text-xs text-slate-400">
                        تمام خطاهای مربوط به این فیلتر رفع شده‌اند یا آزمونی نشانه‌گذاری نشده است.
                    </p>
                </div>
            ) : (
                <div className="space-y-3.5">
                    {filteredMistakes.map((item) => (
                        <div
                            key={item.id}
                            className={`p-4 sm:p-5 rounded-2xl border transition-all duration-200 bg-white dark:bg-slate-900 ${
                                item.isMastered
                                    ? "border-emerald-200/60 dark:border-emerald-950 opacity-80"
                                    : "border-slate-200/90 dark:border-slate-800 shadow-2xs hover:border-indigo-300"
                            }`}
                        >
                            {/* Card Top: Badges & Actions */}
                            <div className="flex items-center justify-between gap-3 mb-3">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                        {item.skill.toUpperCase()}
                                    </span>
                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-900">
                                        {item.category}
                                    </span>
                                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                                        {item.taskName}
                                    </span>
                                </div>

                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => toggleMastered(item.id)}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                                            item.isMastered
                                                ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300"
                                                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-emerald-600"
                                        }`}
                                        title={item.isMastered ? "علامت‌گذاری به عنوان نیازمند مرور" : "ثبت به عنوان تسلط‌یافته"}
                                    >
                                        <Check className="w-3.5 h-3.5" />
                                        <span>{item.isMastered ? "تسلط یافتم ✓" : "ثبت تسلط"}</span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => deleteMistake(item.id)}
                                        className="text-slate-400 hover:text-rose-500 p-1 rounded-lg transition"
                                        title="حذف از بانک اشتباهات"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>

                            {/* Question Context */}
                            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3" dir="ltr">
                                <strong>Context:</strong> {item.questionContext}
                            </p>

                            {/* Wrong vs Correct Answer Blocks */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                                <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/50">
                                    <span className="text-[10px] uppercase font-bold text-rose-700 dark:text-rose-400 block mb-1">
                                        پاسخ نادرست در آزمون (Your Answer):
                                    </span>
                                    <p className="text-xs font-medium text-rose-900 dark:text-rose-200 leading-relaxed" dir="ltr">
                                        ❌ {item.wrongAnswer}
                                    </p>
                                </div>

                                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/50">
                                    <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400 block mb-1">
                                        پاسخ صحیح استاندارد (Correct Answer):
                                    </span>
                                    <p className="text-xs font-medium text-emerald-900 dark:text-emerald-200 leading-relaxed" dir="ltr">
                                        ✓ {item.correctAnswer}
                                    </p>
                                </div>
                            </div>

                            {/* Persian AI Explanation */}
                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 mb-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                                <span className="font-bold text-indigo-600 dark:text-indigo-400 block mb-0.5">
                                    تحلیل و نکته آموزشی هوش مصنوعی:
                                </span>
                                {item.explanation}
                            </div>

                            {/* Retry Action Link */}
                            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/60 text-xs">
                                <span className="text-[11px] text-slate-400 font-mono">
                                    ثبت‌شده در {item.dateAdded}
                                </span>

                                <Link
                                    href={item.retryHref}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white transition"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>تمرین مجدد در حالت آزاد (Retry)</span>
                                </Link>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

