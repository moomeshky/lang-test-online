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
    Info,
    MessageCircle,
    BookOpenText,
    Image,
    Sparkles,
    Scale,
    Handshake,
    Megaphone,
    Box,
    Mail,
    ClipboardList,
    MailOpen,
    BarChart3,
    FileSearch,
    MessagesSquare,
    Lightbulb,
    Coffee,
    Newspaper,
    Video,
    Radio,
} from "lucide-react";
import { FlagIcon } from "@/components/FlagIcon";
import { usePlatform } from "@/components/PlatformContext";
import StudyPaceWidget from "@/components/dashboard/StudyPaceWidget";
import ExamGuideModal from "@/components/common/ExamGuideModal";
import {
    getQuestionCountForTask,
    fetchRemoteTaskCounts,
    canonicalTaskCode,
    normTaskCode,
} from "@/lib/questionsRepo";

type TaskTone = "rose" | "indigo" | "emerald" | "amber" | "slate";

interface CelpipTask {
    id: string;
    label: string;
    title: string;
    faTitle: string;
    duration: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    tone: TaskTone;
}

const TASK_TONE_STYLES: Record<TaskTone, string> = {
    rose: "bg-gradient-to-br from-rose-500/14 via-rose-500/8 to-pink-500/12 text-rose-600 border-rose-200/75 dark:from-rose-500/22 dark:to-pink-500/15 dark:text-rose-300 dark:border-rose-400/25",
    indigo: "bg-gradient-to-br from-indigo-500/14 via-indigo-500/8 to-violet-500/12 text-indigo-600 border-indigo-200/75 dark:from-indigo-500/22 dark:to-violet-500/15 dark:text-indigo-300 dark:border-indigo-400/25",
    emerald: "bg-gradient-to-br from-emerald-500/14 via-emerald-500/8 to-teal-500/12 text-emerald-600 border-emerald-200/75 dark:from-emerald-500/22 dark:to-teal-500/15 dark:text-emerald-300 dark:border-emerald-400/25",
    amber: "bg-gradient-to-br from-amber-500/16 via-amber-500/8 to-orange-500/12 text-amber-600 border-amber-200/75 dark:from-amber-500/22 dark:to-orange-500/15 dark:text-amber-300 dark:border-amber-400/25",
    slate: "bg-gradient-to-br from-slate-500/14 via-slate-500/8 to-sky-500/12 text-slate-700 border-slate-200/80 dark:from-slate-500/24 dark:to-sky-500/15 dark:text-slate-200 dark:border-slate-500/30",
};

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
            { id: "s1", label: "Task 1", title: "Giving Advice", faTitle: "مشاوره و راهنمایی به یک دوست", duration: "30s prep • 90s rec", href: "/practice/celpip/speaking/1", icon: MessageCircle, tone: "rose" },
            { id: "s2", label: "Task 2", title: "Personal Experience", faTitle: "روایت یک تجربه شخصی", duration: "30s prep • 60s rec", href: "/practice/celpip/speaking/2", icon: BookOpenText, tone: "indigo" },
            { id: "s3", label: "Task 3", title: "Describing a Scene", faTitle: "توصیف دقیق تصویر و صحنه", duration: "30s prep • 60s rec", href: "/practice/celpip/speaking/3", icon: Image, tone: "emerald" },
            { id: "s4", label: "Task 4", title: "Making Predictions", faTitle: "پیش‌بینی وقایع بعدی در تصویر", duration: "30s prep • 60s rec", href: "/practice/celpip/speaking/4", icon: Sparkles, tone: "amber" },
            { id: "s5", label: "Task 5", title: "Comparing & Persuading", faTitle: "مقایسه دو گزینه و متقاعدسازی", duration: "60s sel • 60s prep • 60s rec", href: "/practice/celpip/speaking/5", icon: Scale, tone: "indigo" },
            { id: "s6", label: "Task 6", title: "Difficult Situation", faTitle: "حل موقعیت دشوار و حساس", duration: "60s prep • 60s rec", href: "/practice/celpip/speaking/6", icon: Handshake, tone: "rose" },
            { id: "s7", label: "Task 7", title: "Expressing Opinions", faTitle: "بیان نظر و استدلال درباره موضوع عمومی", duration: "30s prep • 90s rec", href: "/practice/celpip/speaking/7", icon: Megaphone, tone: "amber" },
            { id: "s8", label: "Task 8", title: "Unusual Situation", faTitle: "توصیف شیء یا موقعیت عجیب پشت تلفن", duration: "30s prep • 60s rec", href: "/practice/celpip/speaking/8", icon: Box, tone: "slate" },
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
            { id: "w1", label: "Task 1", title: "Writing an Email", faTitle: "نگارش ایمیل (رسمی و غیررسمی)", duration: "27 min • 150–200 words", href: "/practice/celpip/writing/1", icon: Mail, tone: "rose" },
            { id: "w2", label: "Task 2", title: "Responding to Survey", faTitle: "پاسخ به نظرسنجی سازمانی یا شهری", duration: "26 min • 150–200 words", href: "/practice/celpip/writing/2", icon: ClipboardList, tone: "indigo" },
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
            { id: "r1", label: "Task 1", title: "Reading Correspondence", faTitle: "خواندن مکاتبات و نامه‌ها", duration: "11 min • 11 questions", href: "/practice/celpip/reading/1", icon: MailOpen, tone: "rose" },
            { id: "r2", label: "Task 2", title: "Reading to Apply a Diagram", faTitle: "تطبیق متن و نمودار / جدول اطلاعاتی", duration: "9 min • 8 questions", href: "/practice/celpip/reading/2", icon: BarChart3, tone: "emerald" },
            { id: "r3", label: "Task 3", title: "Reading for Information", faTitle: "درک اطلاعات و تطبیق پاراگراف‌ها", duration: "10 min • 9 questions", href: "/practice/celpip/reading/3", icon: FileSearch, tone: "indigo" },
            { id: "r4", label: "Task 4", title: "Reading for Viewpoints", faTitle: "تحلیل دیدگاه‌ها و مقالات تحلیلی", duration: "13 min • 10 questions", href: "/practice/celpip/reading/4", icon: MessagesSquare, tone: "amber" },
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
            { id: "l1", label: "Task 1", title: "Problem Solving", faTitle: "حل مسئله در مکالمات روزمره", duration: "8 min • 8 questions", href: "/practice/celpip/listening/1", icon: Lightbulb, tone: "amber" },
            { id: "l2", label: "Task 2", title: "Daily Life Conversation", faTitle: "مکالمه دونفره در زندگی روزمره", duration: "5 min • 5 questions", href: "/practice/celpip/listening/2", icon: Coffee, tone: "emerald" },
            { id: "l3", label: "Task 3", title: "Listening for Information", faTitle: "شنیدن اطلاعات و آموزش تخصصی", duration: "6 min • 6 questions", href: "/practice/celpip/listening/3", icon: Info, tone: "indigo" },
            { id: "l4", label: "Task 4", title: "Listening to a News Item", faTitle: "اخبار رادیویی و گزارش رویداد", duration: "5 min • 5 questions", href: "/practice/celpip/listening/4", icon: Newspaper, tone: "rose" },
            { id: "l5", label: "Task 5", title: "Discussion / Video Scenario", faTitle: "جلسه کاری و سناریوی ویدئویی", duration: "8 min • 8 questions", href: "/practice/celpip/listening/5", icon: Video, tone: "indigo" },
            { id: "l6", label: "Task 6", title: "Listening to Viewpoints", faTitle: "شنیدن دیدگاه‌ها و مونولوگ تحلیلی", duration: "8 min • 6 questions", href: "/practice/celpip/listening/6", icon: Radio, tone: "slate" },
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
            <header className="flex flex-wrap items-end justify-between gap-4 px-1">
                <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <span
                            dir="ltr"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/80 dark:bg-slate-900/75 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/70 text-[11px] font-en font-bold text-slate-700 dark:text-slate-200 shadow-2xs"
                        >
                            <FlagIcon country="ca" className="w-4 h-2.5 rounded-[2px] object-cover shrink-0" />
                            <span>CELPIP General</span>
                            <span className="text-slate-300 dark:text-slate-600">•</span>
                            <span>{currentSection.totalTasks}</span>
                            <span className="text-slate-300 dark:text-slate-600">•</span>
                            <span className="text-rose-600 dark:text-rose-400">{currentSection.durationBadge}</span>
                        </span>

                        <ExamGuideModal
                            examKey="celpip"
                            trigger={(open) => (
                                <button
                                    type="button"
                                    onClick={open}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold text-slate-600 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400 hover:bg-white/70 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                                >
                                    <Info className="w-3.5 h-3.5 shrink-0" />
                                    <span>راهنما و ساختار</span>
                                </button>
                            )}
                        />
                    </div>

                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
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
                </div>

                <p className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 max-w-md">
                    {isSimulation
                        ? "حالت شبیه‌ساز رسمی فعال است — هر تسک با تایمر واقعی Paragon اجرا می‌شود."
                        : "حالت تمرین آزاد فعال است — هر تسک را با سرعت دلخواه و راهنمای کامل تمرین کنید."}
                </p>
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
                    const TaskIcon = task.icon;
                    const toneClass = TASK_TONE_STYLES[task.tone];

                    return (
                        <Link
                            key={task.id}
                            href={`${task.href}?mode=${platformMode}`}
                            className="glass-card group relative overflow-hidden rounded-3xl p-5 flex flex-col justify-between gap-4"
                        >
                            <div className="space-y-4">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <span
                                            className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 shadow-2xs transition-transform duration-200 group-hover:scale-105 ${toneClass}`}
                                        >
                                            <TaskIcon className="w-5 h-5" />
                                        </span>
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

                            <div className="space-y-3 pt-2">
                                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/60">
                                    <span
                                        dir="ltr"
                                        className="inline-flex items-center gap-1.5 text-[11px] font-en font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap tracking-tight"
                                    >
                                        <Clock className="w-3.5 h-3.5 shrink-0 text-rose-500 dark:text-rose-400" />
                                        {task.duration}
                                    </span>
                                    <span
                                        className={`w-2 h-2 rounded-full shrink-0 ${
                                            isSimulation ? "bg-rose-500" : "bg-emerald-500"
                                        }`}
                                        aria-hidden="true"
                                    />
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
