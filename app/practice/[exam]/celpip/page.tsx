"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { Mic, PenTool, BookOpen, Headphones, ChevronRight, Clock, ShieldCheck, Sparkles, Award } from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import StudyPaceWidget from "@/src/components/dashboard/StudyPaceWidget";
import AutoGrid from "@/components/common/AutoGrid";
import {
    getQuestionCountForTask,
    fetchRemoteTaskCounts,
    canonicalTaskCode,
    normTaskCode,
} from "@/lib/questionsRepo";

interface CelpipTask {
    id: string;
    title: string;
    faTitle: string;
    badge: string;
    faBadge: string;
    duration: string;
    description: string;
    faDesc: string;
    href: string;
}

interface CelpipSkillSection {
    id: "speaking" | "writing" | "reading" | "listening";
    title: string;
    faTitle: string;
    durationBadge: string;
    totalTasks: string;
    icon: React.ComponentType<{ className?: string }>;
    accentColor: string;
    activeBorder: string;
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
        accentColor: "text-blue-600 bg-blue-50 dark:bg-blue-950/60",
        activeBorder: "border-[var(--theme-accent)] bg-[var(--theme-primary)] text-white",
        tasks: [
            {
                id: "s1",
                title: "Giving Advice",
                faTitle: "مشاوره و راهنمایی به یک دوست",
                badge: "Task 1 of 8",
                faBadge: "تسک ۱ از ۸",
                duration: "30s prep • 90s rec",
                description: "Help a friend or colleague solve a practical dilemma regarding housing, work, or lifestyle.",
                faDesc: "راهنمایی دوستانه در یک چالش روزمره کاری یا زندگی (۳۰ ثانیه آمادگی، ۹۰ ثانیه ضبط).",
                href: "/practice/celpip/speaking/1",
            },
            {
                id: "s2",
                title: "Personal Experience",
                faTitle: "روایت یک تجربه شخصی",
                badge: "Task 2 of 8",
                faBadge: "تسک ۲ از ۸",
                duration: "30s prep • 60s rec",
                description: "Narrate a memorable personal event, celebration, or learning milestone with chronological flow.",
                faDesc: "تعریف یک خاطره یا رویداد واقعی از گذشته با حفظ ترتیب زمانی دقیق و افعال گذشته.",
                href: "/practice/celpip/speaking/2",
            },
            {
                id: "s3",
                title: "Describing a Scene",
                faTitle: "توصیف دقیق تصویر و صحنه",
                badge: "Task 3 of 8",
                faBadge: "تسک ۳ از ۸",
                duration: "30s prep • 60s rec",
                description: "Provide a detailed spatial description of an illustrated community or workplace scene.",
                faDesc: "توصیف موقعیت مکانی افراد، اشیا و کنش‌های حاضر در یک تصویر شلوغ روزمره.",
                href: "/practice/celpip/speaking/3",
            },
            {
                id: "s4",
                title: "Making Predictions",
                faTitle: "پیش‌بینی وقایع بعدی در تصویر",
                badge: "Task 4 of 8",
                faBadge: "تسک ۴ از ۸",
                duration: "30s prep • 60s rec",
                description: "Predict likely subsequent events or actions based on the illustrated scene.",
                faDesc: "حدس زدن منطقی اتفاقاتی که پس از صحنه تصویر شده رخ خواهند داد با ساختارهای آینده.",
                href: "/practice/celpip/speaking/4",
            },
            {
                id: "s5",
                title: "Comparing & Persuading",
                faTitle: "مقایسه دو گزینه و متقاعدسازی",
                badge: "Task 5 of 8",
                faBadge: "تسک ۵ از ۸",
                duration: "60s select • 60s prep • 60s rec",
                description: "Select one of two options (60s), compare against the alternative (60s prep), and persuade the listener (60s rec).",
                faDesc: "مرحله ۱: انتخاب گزینه (۶۰ ثانیه) • مرحله ۲: آماده‌سازی مقایسه (۶۰ ثانیه) • مرحله ۳: ضبط استدلال (۶۰ ثانیه).",
                href: "/practice/celpip/speaking/5",
            },
            {
                id: "s6",
                title: "Difficult Situation",
                faTitle: "حل موقعیت دشوار و حساس",
                badge: "Task 6 of 8",
                faBadge: "تسک ۶ از ۸",
                duration: "60s prep • 60s rec",
                description: "Resolve an awkward interpersonal conflict or deliver sensitive news with diplomatic courtesy.",
                faDesc: "حل تعارض بین‌فردی یا انتقال خبر نامطلوب با لحن محترمانه و دیپلماتیک.",
                href: "/practice/celpip/speaking/6",
            },
            {
                id: "s7",
                title: "Expressing Opinions",
                faTitle: "بیان نظر و استدلال درباره موضوع عمومی",
                badge: "Task 7 of 8",
                faBadge: "تسک ۷ از ۸",
                duration: "30s prep • 90s rec",
                description: "Present a persuasive, well-structured stance on a controversial public issue.",
                faDesc: "ارائه دیدگاه منسجم، ذکر دلایل منطقی و پاسخ به دغدغه‌های یک موضوع چالشی اجتماعی.",
                href: "/practice/celpip/speaking/7",
            },
            {
                id: "s8",
                title: "Unusual Situation",
                faTitle: "توصیف شیء یا موقعیت عجیب پشت تلفن",
                badge: "Task 8 of 8",
                faBadge: "تسک ۸ از ۸",
                duration: "30s prep • 60s rec",
                description: "Describe an unfamiliar, bizarre object or picture over the phone to someone who cannot see it.",
                faDesc: "توصیف تلفنی ظاهر، ابعاد و کاربرد یک شیء یا صحنه غیرمعمول برای مخاطبی که تصویر را نمی‌بیند.",
                href: "/practice/celpip/speaking/8",
            },
        ],
    },
    {
        id: "writing",
        title: "Writing",
        faTitle: "مهارت نگارش",
        durationBadge: "53 min",
        totalTasks: "2 Tasks",
        icon: PenTool,
        accentColor: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60",
        activeBorder: "border-emerald-600 bg-emerald-900 text-white",
        tasks: [
            {
                id: "w1",
                title: "Writing an Email",
                faTitle: "نگارش ایمیل (رسمی و غیررسمی)",
                badge: "Task 1 of 2",
                faBadge: "تسک ۱ از ۲",
                duration: "27 min • 150–200 words",
                description: "Write a formal or informal email addressing a manager, organization, friend, or family member.",
                faDesc: "نگارش ایمیل رسمی یا غیررسمی در پاسخ به ۳ خواسته مشخص با لحن متناسب با مخاطب (۱۵۰ تا ۲۰۰ کلمه).",
                href: "/practice/celpip/writing/1",
            },
            {
                id: "w2",
                title: "Responding to Survey",
                faTitle: "پاسخ به نظرسنجی سازمانی یا شهری",
                badge: "Task 2 of 2",
                faBadge: "تسک ۲ از ۲",
                duration: "26 min • 150–200 words",
                description: "Evaluate two civic development options, state a clear choice, and support it with convincing reasons.",
                faDesc: "مقایسه دو گزینه پیشنهادی شهری، اعلام موضع روشن و دفاع استدلالی در ۱۵۰ الی ۲۰۰ کلمه.",
                href: "/practice/celpip/writing/2",
            },
        ],
    },
    {
        id: "reading",
        title: "Reading",
        faTitle: "درک مطلب",
        durationBadge: "55 min",
        totalTasks: "4 Parts",
        icon: BookOpen,
        accentColor: "text-amber-600 bg-amber-50 dark:bg-amber-950/60",
        activeBorder: "border-amber-600 bg-amber-900 text-white",
        tasks: [
            {
                id: "r1",
                title: "Reading Correspondence",
                faTitle: "خواندن مکاتبات و نامه‌ها",
                badge: "Part 1 of 4",
                faBadge: "بخش ۱ از ۴",
                duration: "11 min • 11 questions",
                description: "Analyze a personal or business letter and answer comprehension questions about the reply.",
                faDesc: "تحلیل یک نامه و پاسخ به ۱۱ سوال چندگزینه‌ای و تکمیل متن پاسخ در ۱۱ دقیقه.",
                href: "/practice/celpip/reading/1",
            },
            {
                id: "r2",
                title: "Reading to Apply a Diagram",
                faTitle: "تطبیق متن و نمودار / جدول اطلاعاتی",
                badge: "Part 2 of 4",
                faBadge: "بخش ۲ از ۴",
                duration: "9 min • 8 questions",
                description: "Cross-examine a visual layout, schedule, or price diagram with an accompanying email message.",
                faDesc: "بررسی تقاطعی یک جدول، بروشور یا نمودار با ایمیل ارسالی و پاسخ به ۸ سوال در ۹ دقیقه.",
                href: "/practice/celpip/reading/2",
            },
            {
                id: "r3",
                title: "Reading for Information",
                faTitle: "درک اطلاعات و تطبیق پاراگراف‌ها",
                badge: "Part 3 of 4",
                faBadge: "بخش ۳ از ۴",
                duration: "10 min • 9 questions",
                description: "Match factual statements to paragraphs A–D, recognizing when information is Not Given (E).",
                faDesc: "تطبیق گزاره‌های خبری با پاراگراف‌های A تا D یا تشخیص گزینه E (Not Given) در ۱۰ دقیقه.",
                href: "/practice/celpip/reading/3",
            },
            {
                id: "r4",
                title: "Reading for Viewpoints",
                faTitle: "تحلیل دیدگاه‌ها و مقالات تحلیلی",
                badge: "Part 4 of 4",
                faBadge: "بخش ۴ از ۴",
                duration: "13 min • 10 questions",
                description: "Examine an editorial article discussing differing societal perspectives and commentary.",
                faDesc: "بررسی یک مقاله انتقادی اجتماعی و بازخورد مخاطبان با ۱۰ سوال مفهومی در ۱۳ دقیقه.",
                href: "/practice/celpip/reading/4",
            },
        ],
    },
    {
        id: "listening",
        title: "Listening",
        faTitle: "مهارت شنیداری",
        durationBadge: "50 min",
        totalTasks: "6 Parts",
        icon: Headphones,
        accentColor: "text-violet-600 bg-violet-50 dark:bg-violet-950/60",
        activeBorder: "border-violet-600 bg-violet-900 text-white",
        tasks: [
            {
                id: "l1",
                title: "Problem Solving",
                faTitle: "حل مسئله در مکالمات روزمره",
                badge: "Part 1 of 6",
                faBadge: "بخش ۱ از ۶",
                duration: "8 min • 8 questions",
                description: "Listen to 3 dialogue segments where individuals resolve a practical daily dilemma.",
                faDesc: "گوش دادن به ۳ بخش مکالمه حل بحران روزمره و پاسخ به ۸ سوال در ۸ دقیقه.",
                href: "/practice/celpip/listening/1",
            },
            {
                id: "l2",
                title: "Daily Life Conversation",
                faTitle: "مکالمه دونفره در زندگی روزمره",
                badge: "Part 2 of 6",
                faBadge: "بخش ۲ از ۶",
                duration: "5 min • 5 questions",
                description: "Understand key details and implied attitudes in an informal conversation between two peers.",
                faDesc: "درک نکات کلیدی و لحن در گفتگوی غیررسمی دونفره با ۵ سوال چندگزینه‌ای.",
                href: "/practice/celpip/listening/2",
            },
            {
                id: "l3",
                title: "Listening for Information",
                faTitle: "شنیدن اطلاعات و آموزش تخصصی",
                badge: "Part 3 of 6",
                faBadge: "بخش ۳ از ۶",
                duration: "6 min • 6 questions",
                description: "Extract specific facts and guidance from an expert presentation or interview.",
                faDesc: "استخراج حقایق و نکات دقیق از یک مصاحبه یا سخنرانی آموزشی در ۶ دقیقه.",
                href: "/practice/celpip/listening/3",
            },
            {
                id: "l4",
                title: "Listening to a News Item",
                faTitle: "اخبار رادیویی و گزارش رویداد کانادا",
                badge: "Part 4 of 6",
                faBadge: "بخش ۴ از ۶",
                duration: "5 min • 5 questions",
                description: "Listen to a Canadian radio news report about a community initiative or scientific finding.",
                faDesc: "درک گزارش خبری رادیویی درباره ابتکارات اجتماعی، محیط‌زیستی یا علمی در کانادا.",
                href: "/practice/celpip/listening/4",
            },
            {
                id: "l5",
                title: "Discussion / Video Scenario",
                faTitle: "جلسه کاری و سناریوی ویدئویی",
                badge: "Part 5 of 6",
                faBadge: "بخش ۵ از ۶",
                duration: "8 min • 8 questions",
                description: "Observe interactions, disagreement, and consensus in a multi-speaker workplace meeting.",
                faDesc: "تماشای ویدئوی جلسه کاری چندنفره، بررسی زبان بدن، توافق یا مخالفت افراد (۸ سوال).",
                href: "/practice/celpip/listening/5",
            },
            {
                id: "l6",
                title: "Listening to Viewpoints",
                faTitle: "شنیدن دیدگاه‌ها و مونولوگ تحلیلی",
                badge: "Part 6 of 6",
                faBadge: "بخش ۶ از ۶",
                duration: "8 min • 6 questions",
                description: "Analyze a complex monologue presenting nuanced philosophical and social viewpoints.",
                faDesc: "تحلیل مونولوگ عمیق و چندلایه با موضوعات اجتماعی و فلسفی در ۸ دقیقه.",
                href: "/practice/celpip/listening/6",
            },
        ],
    },
];

function CelpipDashboardContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();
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
            try {
                localStorage.setItem("celpip_platform_mode", "simulator");
            } catch {}
            return;
        }
        if (queryMode === "practice") {
            setPracticeMode("practice");
            setExamMode("practice");
            try {
                localStorage.setItem("celpip_platform_mode", "practice");
            } catch {}
        }
    }, [searchParams, setActiveExam, setPracticeMode, setExamMode]);

    const handleModeSwitch = (nextMode: "practice" | "simulator") => {
        if (nextMode === "simulator") {
            setPracticeMode("simulator");
            setExamMode("simulation");
        } else {
            setPracticeMode("practice");
            setExamMode("practice");
        }
        try {
            localStorage.setItem("celpip_platform_mode", nextMode);
        } catch {}
        if (pathname) {
            const params = new URLSearchParams(searchParams?.toString() || "");
            params.set("mode", nextMode);
            params.set("skill", activeSkill);
            router.replace(`${pathname}?${params.toString()}`, { scroll: false });
        }
    };

    const handleSkillChange = (nextSkill: "speaking" | "writing" | "reading" | "listening") => {
        setActiveSkill(nextSkill);
        if (pathname) {
            const params = new URLSearchParams(searchParams?.toString() || "");
            params.set("skill", nextSkill);
            params.set("mode", platformMode);
            router.replace(`${pathname}?${params.toString()}`, { scroll: false });
        }
    };

    const currentSection = CELPIP_SKILLS.find((s) => s.id === activeSkill) || CELPIP_SKILLS[0];

    return (
        <div className="space-y-6">
            {/* Personalized Study Planner Widget */}
            <StudyPaceWidget overrideExam="celpip" />

            {/* Mode Switcher Banner: Practice vs. Official Simulator */}
            <div
                className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 transition-colors ${
                    isSimulation
                        ? "bg-rose-950/90 text-rose-100 border-rose-800 shadow-sm"
                        : "bg-emerald-50/85 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-800 text-slate-800 dark:text-emerald-100"
                }`}
            >
                <div className="flex items-center gap-2.5 text-xs sm:text-sm" dir="rtl">
                    <span className="text-lg">{isSimulation ? "🔒" : "🌱"}</span>
                    <div>
                        <span className="font-extrabold">
                            {isSimulation
                                ? "حالت شبیه‌ساز رسمی آزمون CELPIP-General فعال است"
                                : "حالت تمرین آزاد و آموزشی CELPIP فعال است"}
                        </span>
                        <p className="text-[11px] opacity-80 mt-0.5">
                            {isSimulation
                                ? "تایمرهای غیرقابل توقف، پخش تک‌مرتبه‌ای فایل صوتی در Listening، بدون امکان رد کردن زمان آمادگی و قفل راهنماها تا پایان تسک"
                                : "امکان توقف و رد کردن تایمر، پخش چندباره صوت، مشاهده شابلون‌های CLB 9+، ترجمه فارسی و نمونه پاسخ در حین تمرین"}
                        </p>
                    </div>
                </div>
            </div>

            {/* Full-Length 28 CELPIP Mock Exams Banner (Deep Crimson Exam Theme) */}
            <div
                dir="rtl"
                className="p-4 rounded-2xl border border-rose-800/80 bg-gradient-to-l from-rose-950 via-rose-900 to-red-950 text-white flex flex-wrap items-center justify-between gap-3 shadow-md"
            >
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-rose-800/90 border border-rose-600/60 text-white flex items-center justify-center shrink-0 shadow-xs text-lg">
                        🎯
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h2 className="text-sm sm:text-base font-black text-white">
                                بخش آزمون‌های کامل ماک CELPIP (آزمون ۱ تا ۲۸)
                            </h2>
                            <span className="px-2 py-0.5 rounded-full bg-rose-800/90 text-rose-100 border border-rose-600/50 text-[10px] font-bold">
                                Full-Length 4-Skill Mock
                            </span>
                        </div>
                        <p className="text-xs text-rose-200/90 mt-0.5">
                            اجرای پیوسته و یکپارچه هر آزمون ماک (Listening → Reading → Writing → Speaking) عیناً مطابق ساختار آزمون رسمی
                        </p>
                    </div>
                </div>
                <Link
                    href={`/practice/celpip/mocks?mode=${platformMode}`}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-rose-50 text-rose-950 text-xs font-extrabold shadow-xs transition shrink-0"
                >
                    <span>ورود به ۲۸ آزمون ماک</span>
                    <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                </Link>
            </div>

            {/* 1. Sleek Segmented Tab Bar for the 4 Skills */}
            <div className="bg-slate-100 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 grid grid-cols-2 sm:grid-cols-4 gap-1.5 select-none">
                {CELPIP_SKILLS.map((skill) => {
                    const Icon = skill.icon;
                    const isActive = activeSkill === skill.id;

                    return (
                        <button
                            key={skill.id}
                            type="button"
                            onClick={() => handleSkillChange(skill.id)}
                            className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 py-3 px-3 min-h-[48px] rounded-xl transition-all cursor-pointer touch-manipulation ${
                                isActive
                                    ? "bg-[var(--theme-primary)] text-white shadow-md scale-[1.01]"
                                    : "text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--theme-surface)]"
                            }`}
                        >
                            <div className="flex items-center gap-1.5">
                                <Icon className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 ${isActive ? "text-white" : "text-[var(--text-muted)]"}`} />
                                <span className="font-en font-black text-base sm:text-lg tracking-tight truncate">
                                    {skill.title}
                                </span>
                            </div>
                            <span className="text-xs font-semibold opacity-90 hidden sm:inline" dir="rtl">
                                ({skill.faTitle})
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* 2. Clean & Compact Task Grid (English & Persian Titles Only) */}
            <AutoGrid minItemWidth="260px" gap="3">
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
                        className="group ui-card !p-4 flex flex-col justify-between gap-3 hover:border-[var(--theme-accent)] hover:shadow-md transition-all duration-200"
                    >
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md bg-[var(--theme-surface)] text-[var(--theme-primary)] border border-[var(--theme-accent)]/20 font-en">
                                    {task.badge}
                                </span>
                                <span
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--theme-surface)] text-[var(--theme-primary)] font-bold text-[11px] border border-[var(--theme-accent)]/20"
                                    dir="rtl"
                                >
                                    <span className="font-mono">{questionCount}</span> تمرین
                                </span>
                            </div>

                            <h3 className="text-base font-extrabold text-[var(--text-main)] font-en leading-snug group-hover:text-[var(--theme-primary)] transition-colors" dir="ltr">
                                {task.title}
                            </h3>
                            <div className="text-xs sm:text-sm font-semibold text-[var(--text-muted)] leading-snug" dir="rtl">
                                {task.faTitle}
                            </div>
                        </div>

                        <div className="pt-2.5 border-t border-[var(--card-border)] flex items-center justify-end">
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--theme-primary)] group-hover:gap-1.5 transition-all" dir="rtl">
                                <span>مشاهده تمرین‌ها</span>
                                <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                            </span>
                        </div>
                    </Link>
                );})}
            </AutoGrid>
        </div>
    );
}

export default function CelpipDashboard() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-sm text-slate-400">Loading CELPIP Practice Hub...</div>}>
            <CelpipDashboardContent />
        </Suspense>
    );
}
