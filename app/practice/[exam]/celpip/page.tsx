"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import {
    Mic,
    PenTool,
    BookOpen,
    Headphones,
    ChevronRight,
    Clock,
} from "lucide-react";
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
    iconSrc: string;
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
            { id: "s1", label: "Task 1", title: "Giving Advice", faTitle: "مشاوره و راهنمایی به یک دوست", duration: "30s prep • 90s rec", href: "/practice/celpip/speaking/1", iconSrc: "/icons/celpip/s1.jpeg" },
            { id: "s2", label: "Task 2", title: "Personal Experience", faTitle: "روایت یک تجربه شخصی", duration: "30s prep • 60s rec", href: "/practice/celpip/speaking/2", iconSrc: "/icons/celpip/s2.jpeg" },
            { id: "s3", label: "Task 3", title: "Describing a Scene", faTitle: "توصیف دقیق تصویر و صحنه", duration: "30s prep • 60s rec", href: "/practice/celpip/speaking/3", iconSrc: "/icons/celpip/s3.jpeg" },
            { id: "s4", label: "Task 4", title: "Making Predictions", faTitle: "پیش‌بینی وقایع بعدی در تصویر", duration: "30s prep • 60s rec", href: "/practice/celpip/speaking/4", iconSrc: "/icons/celpip/s4.jpeg" },
            { id: "s5", label: "Task 5", title: "Comparing & Persuading", faTitle: "مقایسه دو گزینه و متقاعدسازی", duration: "60s sel • 60s prep • 60s rec", href: "/practice/celpip/speaking/5", iconSrc: "/icons/celpip/s5.jpeg" },
            { id: "s6", label: "Task 6", title: "Difficult Situation", faTitle: "حل موقعیت دشوار و حساس", duration: "60s prep • 60s rec", href: "/practice/celpip/speaking/6", iconSrc: "/icons/celpip/s6.jpeg" },
            { id: "s7", label: "Task 7", title: "Expressing Opinions", faTitle: "بیان نظر و استدلال درباره موضوع عمومی", duration: "30s prep • 90s rec", href: "/practice/celpip/speaking/7", iconSrc: "/icons/celpip/s7.jpeg" },
            { id: "s8", label: "Task 8", title: "Unusual Situation", faTitle: "توصیف شیء یا موقعیت عجیب پشت تلفن", duration: "30s prep • 60s rec", href: "/practice/celpip/speaking/8", iconSrc: "/icons/celpip/8.jpeg" },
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
            { id: "w1", label: "Task 1", title: "Writing an Email", faTitle: "نگارش ایمیل (رسمی و غیررسمی)", duration: "27 min • 150–200 words", href: "/practice/celpip/writing/1", iconSrc: "/icons/celpip/w1.jpeg" },
            { id: "w2", label: "Task 2", title: "Responding to Survey", faTitle: "پاسخ به نظرسنجی سازمانی یا شهری", duration: "26 min • 150–200 words", href: "/practice/celpip/writing/2", iconSrc: "/icons/celpip/w2.jpeg" },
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
            { id: "r1", label: "Task 1", title: "Reading Correspondence", faTitle: "خواندن مکاتبات و نامه‌ها", duration: "11 min • 11 questions", href: "/practice/celpip/reading/1", iconSrc: "/icons/celpip/r1.jpeg" },
            { id: "r2", label: "Task 2", title: "Reading to Apply a Diagram", faTitle: "تطبیق متن و نمودار / جدول اطلاعاتی", duration: "9 min • 8 questions", href: "/practice/celpip/reading/2", iconSrc: "/icons/celpip/r2.jpeg" },
            { id: "r3", label: "Task 3", title: "Reading for Information", faTitle: "درک اطلاعات و تطبیق پاراگراف‌ها", duration: "10 min • 9 questions", href: "/practice/celpip/reading/3", iconSrc: "/icons/celpip/r3.jpeg" },
            { id: "r4", label: "Task 4", title: "Reading for Viewpoints", faTitle: "تحلیل دیدگاه‌ها و مقالات تحلیلی", duration: "13 min • 10 questions", href: "/practice/celpip/reading/4", iconSrc: "/icons/celpip/r4.jpeg" },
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
            { id: "l1", label: "Task 1", title: "Problem Solving", faTitle: "حل مسئله در مکالمات روزمره", duration: "8 min • 8 questions", href: "/practice/celpip/listening/1", iconSrc: "/icons/celpip/l1.jpeg" },
            { id: "l2", label: "Task 2", title: "Daily Life Conversation", faTitle: "مکالمه دونفره در زندگی روزمره", duration: "5 min • 5 questions", href: "/practice/celpip/listening/2", iconSrc: "/icons/celpip/l2.jpeg" },
            { id: "l3", label: "Task 3", title: "Listening for Information", faTitle: "شنیدن اطلاعات و آموزش تخصصی", duration: "6 min • 6 questions", href: "/practice/celpip/listening/3", iconSrc: "/icons/celpip/l3.jpeg" },
            { id: "l4", label: "Task 4", title: "Listening to a News Item", faTitle: "اخبار رادیویی و گزارش رویداد", duration: "5 min • 5 questions", href: "/practice/celpip/listening/4", iconSrc: "/icons/celpip/l4.jpeg" },
            { id: "l5", label: "Task 5", title: "Discussion / Video Scenario", faTitle: "جلسه کاری و سناریوی ویدئویی", duration: "8 min • 8 questions", href: "/practice/celpip/listening/5", iconSrc: "/icons/celpip/l5.jpeg" },
            { id: "l6", label: "Task 6", title: "Listening to Viewpoints", faTitle: "شنیدن دیدگاه‌ها و مونولوگ تحلیلی", duration: "8 min • 6 questions", href: "/practice/celpip/listening/6", iconSrc: "/icons/celpip/l6.jpeg" },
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
        <div data-exam="celpip" className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-4 space-y-6">
            {/* Airy Unboxed Hero Row — Style 12 Coral-Rose + Obsidian Slate Bento */}
            <header className="flex flex-wrap items-center justify-between gap-3 px-1">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
                    <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
                        <span className="inline-flex items-center justify-center w-9 h-9 rounded-2xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm shrink-0">
                            <ActiveIcon className="w-4.5 h-4.5" />
                        </span>
                        <span>{currentSection.faTitle}</span>
                    </h1>
                    <span
                        dir="ltr"
                        className="font-en text-sm sm:text-base font-bold text-slate-400 dark:text-slate-500 tracking-tight"
                    >
                        {currentSection.title} Hub
                    </span>
                </div>

                <span
                    dir="ltr"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/80 dark:bg-slate-900/75 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/70 text-xs font-en font-bold text-slate-700 dark:text-slate-200 shadow-2xs shrink-0"
                >
                    <FlagIcon country="ca" className="w-4 h-2.5 rounded-[2px] object-cover shrink-0" />
                    <span>CELPIP General</span>
                    <span className="text-slate-300 dark:text-slate-600">•</span>
                    <span>{currentSection.totalTasks}</span>
                    <span className="text-slate-300 dark:text-slate-600">•</span>
                    <span className="text-rose-600 dark:text-rose-400">{currentSection.durationBadge}</span>
                </span>
            </header>

            {/* Balanced Symmetric Task Grid — Style 12 Obsidian Bento × Style 8 Frosted Glass */}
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
                            className="glass-card group relative overflow-hidden rounded-3xl p-5 flex flex-col justify-between gap-4"
                        >
                            <div className="space-y-3.5">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 overflow-hidden dark:bg-white/95 dark:p-1 dark:shadow-sm transition-transform duration-200 group-hover:scale-105">
                                            <img
                                                src={task.iconSrc}
                                                alt={task.title}
                                                loading="lazy"
                                                className="w-14 h-14 object-contain mix-blend-multiply dark:mix-blend-normal"
                                            />
                                        </div>
                                        <span
                                            dir="ltr"
                                            className="px-2.5 py-0.5 rounded-lg bg-slate-900/5 dark:bg-white/10 font-en font-extrabold text-xs text-slate-800 dark:text-slate-200 tracking-tight"
                                        >
                                            {task.label}
                                        </span>
                                    </div>
                                    <span
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/80 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 font-bold text-[11px] border border-slate-200/70 dark:border-slate-700/60 shrink-0"
                                        dir="rtl"
                                    >
                                        <span className="font-mono font-black text-slate-900 dark:text-white" suppressHydrationWarning>{questionCount}</span> تمرین
                                    </span>
                                </div>

                                <div className="space-y-1">
                                    <h3
                                        dir="ltr"
                                        className="text-base font-black text-slate-900 dark:text-white font-en leading-snug transition-colors text-end group-hover:text-rose-600 dark:group-hover:text-rose-400"
                                    >
                                        {task.title}
                                    </h3>
                                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 leading-relaxed" dir="rtl">
                                        {task.faTitle}
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-3 pt-1">
                                <div className="flex items-center pt-2.5 border-t border-slate-200/70 dark:border-slate-700/60">
                                    <span
                                        dir="ltr"
                                        className="inline-flex items-center gap-1.5 text-[11px] font-en font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap tracking-tight"
                                    >
                                        <Clock className="w-3.5 h-3.5 shrink-0 text-rose-500 dark:text-rose-400" />
                                        {task.duration}
                                    </span>
                                </div>

                                <div
                                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl py-2.5 px-4 text-sm font-semibold bg-slate-900 text-white group-hover:bg-rose-600 dark:bg-slate-100 dark:text-slate-950 dark:group-hover:bg-rose-500 dark:group-hover:text-white shadow-sm transition-colors duration-200"
                                    dir="rtl"
                                >
                                    <span>{isSimulation ? "شروع آزمون" : "شروع تمرین آزاد"}</span>
                                    <ChevronRight className="w-4 h-4 rtl:rotate-180 transition-transform duration-200 group-hover:-translate-x-0.5" />
                                </div>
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
