"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import {
    Mic,
    PenTool,
    BookOpen,
    Headphones,
    ChevronDown,
    Check,
    Clock,
    Target,
    Info,
} from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import StudyPaceWidget from "@/components/dashboard/StudyPaceWidget";
import ExamGuideModal from "@/components/common/ExamGuideModal";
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
    const [skillMenuOpen, setSkillMenuOpen] = useState<boolean>(false);
    const skillMenuRef = useRef<HTMLDivElement>(null);
    const [liveCounts, setLiveCounts] = useState<Record<string, number> | null>(null);
    const lastSyncedUrlModeRef = useRef<string | null>(null);

    useEffect(() => {
        if (!skillMenuOpen) return;
        const handleClickOutside = (event: MouseEvent) => {
            if (skillMenuRef.current && !skillMenuRef.current.contains(event.target as Node)) {
                setSkillMenuOpen(false);
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") setSkillMenuOpen(false);
        };
        document.addEventListener("mousedown", handleClickOutside);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [skillMenuOpen]);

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
        setSkillMenuOpen(false);
        if (pathname) {
            const params = new URLSearchParams(searchParams?.toString() || "");
            params.set("skill", next);
            params.set("mode", platformMode);
            router.replace(`${pathname}?${params.toString()}`, { scroll: false });
        }
    };

    const orderedDropdownSkills = (["listening", "reading", "writing", "speaking"] as const)
        .map((id) => CELPIP_SKILLS.find((s) => s.id === id))
        .filter((s): s is CelpipSkillSection => Boolean(s));

    const currentSection = CELPIP_SKILLS.find((s) => s.id === activeSkill) || CELPIP_SKILLS[0];
    const ActiveIcon = currentSection.icon;

    return (
        <div data-exam="celpip" className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-4 space-y-6">
            {/* Airy Unboxed Hero Row — Interactive Skill Switcher Dropdown */}
            <header className="flex flex-wrap items-center justify-between gap-3 px-1">
                <div className="relative min-w-0" ref={skillMenuRef}>
                    <button
                        type="button"
                        onClick={() => setSkillMenuOpen((prev) => !prev)}
                        aria-expanded={skillMenuOpen}
                        aria-haspopup="menu"
                        aria-label="تغییر مهارت CELPIP"
                        className="group inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-2.5 py-1.5 -mx-2.5 hover:bg-white/75 dark:hover:bg-slate-900/70 hover:backdrop-blur-md border border-transparent hover:border-slate-200/80 dark:hover:border-slate-700/70 hover:shadow-2xs transition-all cursor-pointer text-start"
                    >
                        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
                            <span className="inline-flex items-center justify-center w-9 h-9 rounded-2xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm shrink-0 group-hover:scale-105 transition-transform">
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
                        <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-white/75 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/70 text-slate-500 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white transition-colors shrink-0">
                            <ChevronDown
                                className={`w-4 h-4 transition-transform duration-200 ${
                                    skillMenuOpen ? "rotate-180" : ""
                                }`}
                            />
                        </span>
                    </button>

                    {skillMenuOpen && (
                        <div
                            role="menu"
                            aria-label="انتخاب مهارت CELPIP"
                            className="absolute start-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-white/90 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/80 dark:border-slate-700/80 shadow-xl p-2 space-y-1 z-50"
                        >
                            <div className="px-3 pt-1 pb-1.5 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                                <span className="font-bold text-slate-700 dark:text-slate-200">
                                    انتخاب مهارت آزمون
                                </span>
                                <span dir="ltr" className="font-en text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
                                    Esc
                                </span>
                            </div>

                            {orderedDropdownSkills.map((skill) => {
                                const SkillIcon = skill.icon;
                                const isActive = skill.id === activeSkill;
                                return (
                                    <button
                                        key={skill.id}
                                        type="button"
                                        role="menuitem"
                                        onClick={() => handleSkillSelect(skill.id)}
                                        className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-start transition cursor-pointer ${
                                            isActive
                                                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-xs"
                                                : "text-slate-800 dark:text-slate-100 hover:bg-slate-100/85 dark:hover:bg-slate-800/80"
                                        }`}
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <span
                                                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                                    isActive
                                                        ? "bg-white/15 text-white dark:bg-slate-900/15 dark:text-slate-950"
                                                        : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                                                }`}
                                            >
                                                <SkillIcon className="w-4 h-4" />
                                            </span>
                                            <div className="min-w-0">
                                                <div className="text-xs font-extrabold leading-tight truncate">
                                                    {skill.faTitle}
                                                </div>
                                                <div
                                                    dir="ltr"
                                                    className={`text-[11px] font-en font-semibold leading-tight text-end ${
                                                        isActive
                                                            ? "text-slate-300 dark:text-slate-600"
                                                            : "text-slate-500 dark:text-slate-400"
                                                    }`}
                                                >
                                                    {skill.title}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            <span
                                                dir="ltr"
                                                className={`px-2 py-0.5 rounded-full text-[11px] font-en font-bold ${
                                                    isActive
                                                        ? "bg-white/15 text-white dark:bg-slate-900/15 dark:text-slate-950"
                                                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                                                }`}
                                            >
                                                {skill.tasks.length}
                                            </span>
                                            {isActive && (
                                                <Check className="w-4 h-4 shrink-0" />
                                            )}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <Link
                        href="/practice/celpip/mocks"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold shadow-sm shadow-rose-500/20 transition-colors whitespace-nowrap"
                    >
                        <Target className="w-4 h-4 shrink-0" />
                        <span>آزمون کامل ماک (۲۸)</span>
                    </Link>

                    <ExamGuideModal
                        examKey="celpip"
                        trigger={(open) => (
                            <button
                                type="button"
                                onClick={open}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white bg-white/75 dark:bg-slate-900/75 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/70 backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap"
                                title="راهنما و ساختار رسمی آزمون CELPIP"
                            >
                                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span>راهنما</span>
                            </button>
                        )}
                    />
                </div>
            </header>

            {/* Centered Vertical Bento Task Grid — Style 12 Obsidian Bento × Style 8 Frosted Glass */}
            <div className={`grid gap-4 ${currentSection.gridCols}`}>
                {currentSection.tasks.map((task) => {
                    const canonical = canonicalTaskCode(task.id, "celpip", currentSection.id);
                    const liveCount = liveCounts ? (liveCounts[normTaskCode(canonical)] ?? 0) : 0;
                    const questionCount =
                        liveCount > 0
                            ? liveCount
                            : getQuestionCountForTask("celpip", currentSection.id, task.id);

                    return (
                        <div
                            key={task.id}
                            className="glass-card group relative overflow-hidden rounded-3xl p-5 flex flex-col items-center text-center gap-3.5"
                        >
                            {/* Prominent 3D Task Icon */}
                            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl flex items-center justify-center shrink-0 overflow-hidden dark:bg-white/95 dark:p-1.5 dark:shadow-sm transition-transform duration-200 group-hover:scale-105">
                                <img
                                    src={task.iconSrc}
                                    alt={task.title}
                                    loading="lazy"
                                    className="w-full h-full object-contain mix-blend-multiply dark:mix-blend-normal"
                                />
                            </div>

                            {/* Task Number & Question Count Pills */}
                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                <span
                                    dir="ltr"
                                    className="px-2.5 py-0.5 rounded-full bg-slate-900/6 dark:bg-white/10 font-en font-extrabold text-[11px] text-slate-800 dark:text-slate-200 tracking-tight"
                                >
                                    {task.label}
                                </span>
                                <span
                                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 font-bold text-[11px] border border-slate-200/70 dark:border-slate-700/60"
                                    dir="rtl"
                                >
                                    <span className="font-mono font-black text-slate-900 dark:text-white" suppressHydrationWarning>{questionCount}</span> تمرین
                                </span>
                            </div>

                            {/* Title & Persian Subtitle */}
                            <div className="space-y-1">
                                <h3
                                    dir="ltr"
                                    className="text-base font-black text-slate-900 dark:text-white font-en leading-snug transition-colors group-hover:text-rose-600 dark:group-hover:text-rose-400"
                                >
                                    {task.title}
                                </h3>
                                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 leading-relaxed" dir="rtl">
                                    {task.faTitle}
                                </div>
                            </div>

                            {/* Single-Line Timing */}
                            <span
                                dir="ltr"
                                className="inline-flex items-center justify-center gap-1.5 text-[11px] font-en font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap tracking-tight"
                            >
                                <Clock className="w-3.5 h-3.5 shrink-0 text-rose-500 dark:text-rose-400" />
                                {task.duration}
                            </span>

                            {/* Dual Action Buttons Row: Practice (Primary) + Simulator (Secondary) */}
                            <div className="mt-auto w-full pt-2 flex items-center gap-2" dir="rtl">
                                <Link
                                    href={`${task.href}?mode=practice`}
                                    onClick={() => {
                                        setPracticeMode("practice");
                                        setExamMode("practice");
                                    }}
                                    className="flex-1 inline-flex items-center justify-center rounded-xl py-2.5 px-3 text-xs sm:text-sm font-semibold bg-slate-900 text-white hover:bg-rose-600 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-rose-500 dark:hover:text-white shadow-sm transition-colors whitespace-nowrap"
                                >
                                    تمرین آزاد
                                </Link>
                                <Link
                                    href={`${task.href}?mode=simulation`}
                                    onClick={() => {
                                        setPracticeMode("simulator");
                                        setExamMode("simulation");
                                    }}
                                    title="شبیه‌ساز رسمی: تایمر واقعی Paragon و قفل راهنما تا ثبت پاسخ"
                                    className="inline-flex items-center justify-center rounded-xl py-2.5 px-3.5 text-xs sm:text-sm font-medium bg-white/80 hover:bg-rose-50 text-slate-700 hover:text-rose-700 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-rose-950/60 dark:hover:text-rose-300 border border-slate-200/80 dark:border-slate-700/70 transition-colors whitespace-nowrap shrink-0"
                                >
                                    شبیه‌ساز
                                </Link>
                            </div>
                        </div>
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
