"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { Mic, PenTool, BookOpen, Headphones, ChevronRight, Clock } from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import StudyPaceWidget from "@/components/dashboard/StudyPaceWidget";
import AutoGrid from "@/components/common/AutoGrid";
import {
    getQuestionCountForTask,
    fetchRemoteTaskCounts,
    canonicalTaskCode,
    normTaskCode,
} from "@/lib/questionsRepo";

interface CelpipTask {
    id: string;
    num: string;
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
    icon: React.ComponentType<{ className?: string }>;
    tasks: CelpipTask[];
}

const CELPIP_SKILLS: CelpipSkillSection[] = [
    {
        id: "speaking",
        title: "Speaking",
        faTitle: "مهارت گفتاری",
        durationBadge: "20 min",
        totalTasks: "8 Tasks",
        icon: Mic,
        tasks: [
            { id: "s1", num: "01", title: "Giving Advice", faTitle: "مشاوره و راهنمایی به یک دوست", duration: "30s prep • 90s rec", href: "/practice/celpip/speaking/1" },
            { id: "s2", num: "02", title: "Personal Experience", faTitle: "روایت یک تجربه شخصی", duration: "30s prep • 60s rec", href: "/practice/celpip/speaking/2" },
            { id: "s3", num: "03", title: "Describing a Scene", faTitle: "توصیف دقیق تصویر و صحنه", duration: "30s prep • 60s rec", href: "/practice/celpip/speaking/3" },
            { id: "s4", num: "04", title: "Making Predictions", faTitle: "پیش‌بینی وقایع بعدی در تصویر", duration: "30s prep • 60s rec", href: "/practice/celpip/speaking/4" },
            { id: "s5", num: "05", title: "Comparing & Persuading", faTitle: "مقایسه دو گزینه و متقاعدسازی", duration: "60s sel • 60s prep • 60s rec", href: "/practice/celpip/speaking/5" },
            { id: "s6", num: "06", title: "Difficult Situation", faTitle: "حل موقعیت دشوار و حساس", duration: "60s prep • 60s rec", href: "/practice/celpip/speaking/6" },
            { id: "s7", num: "07", title: "Expressing Opinions", faTitle: "بیان نظر و استدلال درباره موضوع عمومی", duration: "30s prep • 90s rec", href: "/practice/celpip/speaking/7" },
            { id: "s8", num: "08", title: "Unusual Situation", faTitle: "توصیف شیء یا موقعیت عجیب پشت تلفن", duration: "30s prep • 60s rec", href: "/practice/celpip/speaking/8" },
        ],
    },
    {
        id: "writing",
        title: "Writing",
        faTitle: "مهارت نگارش",
        durationBadge: "53 min",
        totalTasks: "2 Tasks",
        icon: PenTool,
        tasks: [
            { id: "w1", num: "01", title: "Writing an Email", faTitle: "نگارش ایمیل (رسمی و غیررسمی)", duration: "27 min • 150–200 words", href: "/practice/celpip/writing/1" },
            { id: "w2", num: "02", title: "Responding to Survey", faTitle: "پاسخ به نظرسنجی سازمانی یا شهری", duration: "26 min • 150–200 words", href: "/practice/celpip/writing/2" },
        ],
    },
    {
        id: "reading",
        title: "Reading",
        faTitle: "درک مطلب",
        durationBadge: "55 min",
        totalTasks: "4 Parts",
        icon: BookOpen,
        tasks: [
            { id: "r1", num: "01", title: "Reading Correspondence", faTitle: "خواندن مکاتبات و نامه‌ها", duration: "11 min • 11 questions", href: "/practice/celpip/reading/1" },
            { id: "r2", num: "02", title: "Reading to Apply a Diagram", faTitle: "تطبیق متن و نمودار / جدول اطلاعاتی", duration: "9 min • 8 questions", href: "/practice/celpip/reading/2" },
            { id: "r3", num: "03", title: "Reading for Information", faTitle: "درک اطلاعات و تطبیق پاراگراف‌ها", duration: "10 min • 9 questions", href: "/practice/celpip/reading/3" },
            { id: "r4", num: "04", title: "Reading for Viewpoints", faTitle: "تحلیل دیدگاه‌ها و مقالات تحلیلی", duration: "13 min • 10 questions", href: "/practice/celpip/reading/4" },
        ],
    },
    {
        id: "listening",
        title: "Listening",
        faTitle: "مهارت شنیداری",
        durationBadge: "50 min",
        totalTasks: "6 Parts",
        icon: Headphones,
        tasks: [
            { id: "l1", num: "01", title: "Problem Solving", faTitle: "حل مسئله در مکالمات روزمره", duration: "8 min • 8 questions", href: "/practice/celpip/listening/1" },
            { id: "l2", num: "02", title: "Daily Life Conversation", faTitle: "مکالمه دونفره در زندگی روزمره", duration: "5 min • 5 questions", href: "/practice/celpip/listening/2" },
            { id: "l3", num: "03", title: "Listening for Information", faTitle: "شنیدن اطلاعات و آموزش تخصصی", duration: "6 min • 6 questions", href: "/practice/celpip/listening/3" },
            { id: "l4", num: "04", title: "Listening to a News Item", faTitle: "اخبار رادیویی و گزارش رویداد", duration: "5 min • 5 questions", href: "/practice/celpip/listening/4" },
            { id: "l5", num: "05", title: "Discussion / Video Scenario", faTitle: "جلسه کاری و سناریوی ویدئویی", duration: "8 min • 8 questions", href: "/practice/celpip/listening/5" },
            { id: "l6", num: "06", title: "Listening to Viewpoints", faTitle: "شنیدن دیدگاه‌ها و مونولوگ تحلیلی", duration: "8 min • 6 questions", href: "/practice/celpip/listening/6" },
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
        return () => {
            alive = false;
        };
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
        <div data-exam="celpip" className="space-y-5">
            <StudyPaceWidget overrideExam="celpip" />

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5" role="tablist" aria-label="انتخاب مهارت">
                {CELPIP_SKILLS.map((sk) => {
                    const SkIcon = sk.icon;
                    const isAct = sk.id === activeSkill;
                    return (
                        <button
                            key={sk.id}
                            type="button"
                            role="tab"
                            aria-selected={isAct}
                            onClick={() => handleSkillSelect(sk.id)}
                            className={`px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-2 shrink-0 transition-all cursor-pointer ${
                                isAct
                                    ? "bg-gradient-to-l from-rose-600 to-rose-500 text-white border-rose-600 shadow-md shadow-rose-600/20"
                                    : "bg-card text-text-muted border-card-border hover:border-rose-300 hover:text-text-main"
                            }`}
                        >
                            <SkIcon className="w-4 h-4 shrink-0" />
                            <span dir="ltr" className="font-en font-extrabold">{sk.title}</span>
                            <span className={`hidden sm:inline text-[11px] font-semibold ${isAct ? "text-rose-100" : "text-text-muted"}`}>
                                {sk.faTitle}
                            </span>
                        </button>
                    );
                })}
            </div>

            <div className="rounded-2xl border border-rose-200/70 dark:border-rose-900/50 bg-gradient-to-l from-rose-50/80 via-card to-card dark:from-rose-950/30 px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-600 to-rose-500 text-white flex items-center justify-center shrink-0 shadow-sm shadow-rose-600/20">
                        <ActiveIcon className="w-5 h-5" />
                    </span>
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <h2 dir="ltr" className="font-en font-black text-lg sm:text-xl text-text-main leading-none">
                            {currentSection.title}
                        </h2>
                        <span className="text-xs font-bold text-rose-700 dark:text-rose-400">
                            {currentSection.faTitle}
                        </span>
                    </div>
                </div>
                <span
                    dir="ltr"
                    className="text-xs font-en font-bold px-3 py-1 rounded-full bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 shrink-0 shadow-2xs"
                >
                    {currentSection.totalTasks} • {currentSection.durationBadge}
                </span>
            </div>

            <AutoGrid minItemWidth="270px" gap="4">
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
                            className="group relative overflow-hidden rounded-2xl bg-card border border-card-border hover:border-rose-400 dark:hover:border-rose-600 p-5 flex flex-col justify-between gap-4 shadow-xs hover:shadow-lg hover:shadow-rose-500/10 hover:-translate-y-0.5 transition-all duration-200"
                        >
                            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-rose-600 via-rose-500 to-rose-300 opacity-75 group-hover:opacity-100 transition-opacity" />

                            <div className="space-y-3 pt-0.5">
                                <div className="flex items-center justify-between gap-2">
                                    <span
                                        dir="ltr"
                                        className="w-11 h-11 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200/80 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 font-en font-black text-xl flex items-center justify-center shrink-0 group-hover:bg-rose-600 group-hover:text-white group-hover:border-rose-600 transition-colors"
                                    >
                                        {task.num}
                                    </span>
                                    <span
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface text-text-muted font-bold text-[11px] border border-card-border"
                                        dir="rtl"
                                    >
                                        <span className="font-mono text-text-main">{questionCount}</span> تمرین
                                    </span>
                                </div>

                                <div className="space-y-1">
                                    <h3
                                        dir="ltr"
                                        className="text-base font-black text-text-main font-en leading-snug group-hover:text-rose-700 dark:group-hover:text-rose-400 transition-colors text-end"
                                    >
                                        {task.title}
                                    </h3>
                                    <div className="text-xs font-semibold text-text-muted leading-snug" dir="rtl">
                                        {task.faTitle}
                                    </div>
                                </div>
                            </div>

                            <div className="pt-3 border-t border-card-border flex items-center justify-between gap-2">
                                <span
                                    dir="ltr"
                                    className="inline-flex items-center gap-1 text-[11px] font-en font-semibold text-text-muted"
                                >
                                    <Clock className="w-3.5 h-3.5 text-rose-500/80 shrink-0" />
                                    {task.duration}
                                </span>
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 dark:text-rose-400 group-hover:gap-1.5 transition-all" dir="rtl">
                                    <span>شروع</span>
                                    <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                                </span>
                            </div>
                        </Link>
                    );
                })}
            </AutoGrid>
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
