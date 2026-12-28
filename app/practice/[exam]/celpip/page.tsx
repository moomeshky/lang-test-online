"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { Mic, PenTool, BookOpen, Headphones, ChevronRight, Clock } from "lucide-react";
import { FlagIcon } from "@/components/FlagIcon";
import { usePlatform } from "@/components/PlatformContext";
import StudyPaceWidget from "@/components/dashboard/StudyPaceWidget";
import {
    getQuestionCountForTask,
    fetchRemoteTaskCounts,
    canonicalTaskCode,
    normTaskCode,
} from "@/lib/questionsRepo";

interface CelpipTask {
    id: string;
    label: string;
    title: string;
    faTitle: string;
    duration: string;
    href: string;
}

interface CelpipSkillSection {
    id: "speaking" | "writing" | "reading" | "listening";
    title: string;
    faTitle: string;
    durationBadge: string;
    totalTasks: string;
    gridCols: string;
    icon: React.ComponentType<{ className?: string }>;
    tasks: CelpipTask[];
}

const CELPIP_SKILLS: CelpipSkillSection[] = [
    {
        id: "speaking",
        title: "Speaking",
        faTitle: "مهارت گفتاری",
        durationBadge: "15 min",
        totalTasks: "8 Tasks",
        gridCols: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
        icon: Mic,
        tasks: [
            { id: "s1", label: "Task 1", title: "Giving Advice", faTitle: "مشاوره و راهنمایی به یک دوست", duration: "30s prep • 90s rec", href: "/practice/celpip/speaking/1" },
            { id: "s2", label: "Task 2", title: "Personal Experience", faTitle: "روایت یک تجربه شخصی", duration: "30s prep • 60s rec", href: "/practice/celpip/speaking/2" },
            { id: "s3", label: "Task 3", title: "Describing a Scene", faTitle: "توصیف دقیق تصویر و صحنه", duration: "30s prep • 60s rec", href: "/practice/celpip/speaking/3" },
            { id: "s4", label: "Task 4", title: "Making Predictions", faTitle: "پیش‌بینی وقایع بعدی در تصویر", duration: "30s prep • 60s rec", href: "/practice/celpip/speaking/4" },
            { id: "s5", label: "Task 5", title: "Comparing & Persuading", faTitle: "مقایسه دو گزینه و متقاعدسازی", duration: "60s sel • 60s prep • 60s rec", href: "/practice/celpip/speaking/5" },
            { id: "s6", label: "Task 6", title: "Difficult Situation", faTitle: "حل موقعیت دشوار و حساس", duration: "60s prep • 60s rec", href: "/practice/celpip/speaking/6" },
            { id: "s7", label: "Task 7", title: "Expressing Opinions", faTitle: "بیان نظر و استدلال درباره موضوع عمومی", duration: "30s prep • 90s rec", href: "/practice/celpip/speaking/7" },
            { id: "s8", label: "Task 8", title: "Unusual Situation", faTitle: "توصیف شیء یا موقعیت عجیب پشت تلفن", duration: "30s prep • 60s rec", href: "/practice/celpip/speaking/8" },
        ],
    },
    {
        id: "writing",
        title: "Writing",
        faTitle: "مهارت نگارش",
        durationBadge: "53 min",
        totalTasks: "2 Tasks",
        gridCols: "grid-cols-1 sm:grid-cols-2",
        icon: PenTool,
        tasks: [
            { id: "w1", label: "Task 1", title: "Writing an Email", faTitle: "نگارش ایمیل (رسمی و غیررسمی)", duration: "27 min • 150–200 words", href: "/practice/celpip/writing/1" },
            { id: "w2", label: "Task 2", title: "Responding to Survey", faTitle: "پاسخ به نظرسنجی سازمانی یا شهری", duration: "26 min • 150–200 words", href: "/practice/celpip/writing/2" },
        ],
    },
    {
        id: "reading",
        title: "Reading",
        faTitle: "درک مطلب",
        durationBadge: "43–56 min",
        totalTasks: "4 Parts",
        gridCols: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
        icon: BookOpen,
        tasks: [
            { id: "r1", label: "Task 1", title: "Reading Correspondence", faTitle: "خواندن مکاتبات و نامه‌ها", duration: "11 min • 11 questions", href: "/practice/celpip/reading/1" },
            { id: "r2", label: "Task 2", title: "Reading to Apply a Diagram", faTitle: "تطبیق متن و نمودار / جدول اطلاعاتی", duration: "9 min • 8 questions", href: "/practice/celpip/reading/2" },
            { id: "r3", label: "Task 3", title: "Reading for Information", faTitle: "درک اطلاعات و تطبیق پاراگراف‌ها", duration: "10 min • 9 questions", href: "/practice/celpip/reading/3" },
            { id: "r4", label: "Task 4", title: "Reading for Viewpoints", faTitle: "تحلیل دیدگاه‌ها و مقالات تحلیلی", duration: "13 min • 10 questions", href: "/practice/celpip/reading/4" },
        ],
    },
    {
        id: "listening",
        title: "Listening",
        faTitle: "مهارت شنیداری",
        durationBadge: "46–55 min",
        totalTasks: "6 Parts",
        gridCols: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
        icon: Headphones,
        tasks: [
            { id: "l1", label: "Task 1", title: "Problem Solving", faTitle: "حل مسئله در مکالمات روزمره", duration: "8 min • 8 questions", href: "/practice/celpip/listening/1" },
            { id: "l2", label: "Task 2", title: "Daily Life Conversation", faTitle: "مکالمه دونفره در زندگی روزمره", duration: "5 min • 5 questions", href: "/practice/celpip/listening/2" },
            { id: "l3", label: "Task 3", title: "Listening for Information", faTitle: "شنیدن اطلاعات و آموزش تخصصی", duration: "6 min • 6 questions", href: "/practice/celpip/listening/3" },
            { id: "l4", label: "Task 4", title: "Listening to a News Item", faTitle: "اخبار رادیویی و گزارش رویداد", duration: "5 min • 5 questions", href: "/practice/celpip/listening/4" },
            { id: "l5", label: "Task 5", title: "Discussion / Video Scenario", faTitle: "جلسه کاری و سناریوی ویدئویی", duration: "8 min • 8 questions", href: "/practice/celpip/listening/5" },
            { id: "l6", label: "Task 6", title: "Listening to Viewpoints", faTitle: "شنیدن دیدگاه‌ها و مونولوگ تحلیلی", duration: "8 min • 6 questions", href: "/practice/celpip/listening/6" },
        ],
    },
];

function CelpipDashboardContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const pathname = usePathname() || "";
    const { practiceMode, examMode, setPracticeMode, setExamMode, setActiveExam } = usePlatform();
    const isSimulation = practiceMode === "simulator" || examMode === "simulation";
    const platformMode: "practice" | "simulator" = isSimulation ? "simulator" : "practice";
    const [activeSkill, setActiveSkill] = useState<"speaking" | "writing" | "reading" | "listening">("speaking");
    const [liveCounts, setLiveCounts] = useState<Record<string, number> | null>(null);
    const lastSyncedUrlModeRef = useRef<string | null>(null);

    useEffect(() => {
        let alive = true;
        fetchRemoteTaskCounts("celpip").then((counts) => {
            if (alive && counts && Object.keys(counts).length > 0) {
                setLiveCounts(counts);
            }
        });
        return () => { alive = false; };
    }, []);

    useEffect(() => {
        setActiveExam("CELPIP");
        const querySkill = searchParams?.get("skill");
        if (
            querySkill === "speaking" ||
            querySkill === "writing" ||
            querySkill === "reading" ||
            querySkill === "listening"
        ) {
            setActiveSkill(querySkill);
        }

        const queryMode = searchParams?.get("mode");
        if (!queryMode || queryMode === lastSyncedUrlModeRef.current) return;
        lastSyncedUrlModeRef.current = queryMode;
        if (queryMode === "simulator" || queryMode === "simulation") {
            setPracticeMode("simulator");
            setExamMode("simulation");
            try { localStorage.setItem("celpip_platform_mode", "simulator"); } catch {}
            return;
        }
        if (queryMode === "practice") {
            setPracticeMode("practice");
            setExamMode("practice");
            try { localStorage.setItem("celpip_platform_mode", "practice"); } catch {}
        }
    }, [searchParams, setActiveExam, setPracticeMode, setExamMode]);

    const handleSkillSelect = (next: "speaking" | "writing" | "reading" | "listening") => {
        setActiveSkill(next);
        if (pathname) {
            const params = new URLSearchParams(searchParams?.toString() || "");
            params.set("skill", next);
            params.set("mode", platformMode);
            router.replace(`${pathname}?${params.toString()}`, { scroll: false });
        }
    };

    const currentSection = CELPIP_SKILLS.find((s) => s.id === activeSkill) || CELPIP_SKILLS[0];
    const ActiveIcon = currentSection.icon;

    return (
        <div data-exam="celpip" className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-2 space-y-5">
            {/* نوار هویت بصری اختصاصی CELPIP General (کاراکتر سرخ و گرم کانادایی) */}
            <div className="relative overflow-hidden rounded-2xl border border-rose-200/85 dark:border-rose-900/60 bg-gradient-to-l from-rose-50/90 via-card to-amber-50/40 dark:from-rose-950/40 dark:via-card dark:to-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-rose-200/80 dark:border-rose-800/70 flex items-center justify-center gap-1.5 shrink-0 shadow-2xs">
                        <FlagIcon country="ca" className="w-5 h-3.5 rounded-xs object-cover" />
                        <span dir="ltr" className="font-en font-black text-xs text-rose-700 dark:text-rose-300 tracking-tight">
                            CELPIP
                        </span>
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h1 dir="ltr" className="text-sm sm:text-base font-black text-text-main font-en tracking-tight">
                                CELPIP General
                            </h1>
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100/80 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/60">
                                استاندارد Paragon کانادا
                            </span>
                        </div>
                        <p className="text-[11px] text-text-muted truncate">
                            {currentSection.faTitle} — شبیه‌سازی محیط رسمی آزمون جنرال مهاجرت کانادا
                        </p>
                    </div>
                </div>

                <div
                    dir="ltr"
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-rose-200/80 dark:border-rose-800/60 text-xs font-en font-bold text-rose-800 dark:text-rose-200 shrink-0"
                >
                    <ActiveIcon className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                    <span>{currentSection.title}</span>
                    <span className="text-rose-300 dark:text-rose-700">•</span>
                    <span>{currentSection.totalTasks}</span>
                    <span className="text-rose-300 dark:text-rose-700">•</span>
                    <span>{currentSection.durationBadge}</span>
                </div>
            </div>

            {/* Balanced Symmetric Task Grid — CELPIP Maple-Crimson Character */}
            <div className={`grid gap-4 ${currentSection.gridCols}`}>
                {currentSection.tasks.map((task) => {
                    const canonical = canonicalTaskCode(task.id, "celpip", currentSection.id);
                    const liveCount = liveCounts ? (liveCounts[normTaskCode(canonical)] ?? 0) : 0;
                    const questionCount =
                        liveCount > 0
                            ? liveCount
                            : getQuestionCountForTask("celpip", currentSection.id, task.id);
                    return (
                        <Link
                            key={task.id}
                            href={`${task.href}?mode=${platformMode}`}
                            className="group relative overflow-hidden rounded-2xl bg-card border border-rose-200/85 dark:border-rose-900/55 hover:border-rose-500 dark:hover:border-rose-500 p-5 flex flex-col justify-between gap-4 shadow-xs hover:shadow-lg hover:shadow-rose-500/15 hover:-translate-y-0.5 transition-all duration-200"
                        >
                            <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-l from-rose-700 via-rose-500 to-amber-500 opacity-90 group-hover:opacity-100 transition-opacity" />

                            <div className="space-y-3 pt-0.5">
                                <div className="flex items-center justify-between gap-2">
                                    <span
                                        dir="ltr"
                                        className="px-3 py-1 rounded-lg border font-en font-black text-sm tracking-tight transition-colors bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 group-hover:bg-rose-600 group-hover:text-white group-hover:border-rose-600"
                                    >
                                        {task.label}
                                    </span>
                                    <span
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50/60 dark:bg-rose-950/35 text-text-muted font-bold text-[11px] border border-rose-200/70 dark:border-rose-900/50"
                                        dir="rtl"
                                    >
                                        <span className="font-mono text-rose-800 dark:text-rose-200" suppressHydrationWarning>{questionCount}</span> تمرین
                                    </span>
                                </div>

                                <div className="space-y-1">
                                    <h3
                                        dir="ltr"
                                        className="text-base font-black text-text-main font-en leading-snug transition-colors text-end group-hover:text-rose-700 dark:group-hover:text-rose-400"
                                    >
                                        {task.title}
                                    </h3>
                                    <div className="text-xs font-semibold text-text-muted leading-snug" dir="rtl">
                                        {task.faTitle}
                                    </div>
                                </div>
                            </div>

                            <div className="pt-3 border-t border-rose-100 dark:border-rose-950/70 flex items-center justify-between gap-2">
                                <span
                                    dir="ltr"
                                    className="inline-flex items-center gap-1 text-[11px] font-en font-semibold text-text-muted"
                                >
                                    <Clock className="w-3.5 h-3.5 shrink-0 text-rose-500" />
                                    {task.duration}
                                </span>
                                <span
                                    className={`inline-flex items-center gap-1 text-xs font-extrabold group-hover:gap-1.5 transition-all ${
                                        isSimulation
                                            ? "text-rose-700 dark:text-rose-400"
                                            : "text-emerald-700 dark:text-emerald-400"
                                    }`}
                                    dir="rtl"
                                >
                                    <span
                                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                            isSimulation ? "bg-rose-600" : "bg-emerald-500"
                                        }`}
                                    />
                                    <span>{isSimulation ? "شروع آزمون" : "تمرین آزاد"}</span>
                                    <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                                </span>
                            </div>
                        </Link>
                    );
                })}
            </div>

            <div className="pt-2">
                <StudyPaceWidget overrideExam="celpip" />
            </div>
        </div>
    );
}

export default function CelpipDashboard() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-sm text-text-muted">در حال بارگذاری...</div>}>
            <CelpipDashboardContent />
        </Suspense>
    );
}
