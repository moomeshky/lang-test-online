"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Mic, PenTool, BookOpen, Headphones, ChevronRight, Clock, ShieldCheck, Sparkles, Award } from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import ExamGuideModal from "@/components/common/ExamGuideModal";
import ExamModeSwitcher from "@/components/practice/ExamModeSwitcher";
import StudyPaceWidget from "@/src/components/dashboard/StudyPaceWidget";
import { getQuestionCountForTask } from "@/lib/questionsRepo";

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
        activeBorder: "border-[#2B6CB0] bg-[#1A365D] text-white",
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
                duration: "60s prep • 60s rec",
                description: "Compare two product or travel options and persuade a family member to choose your favorite.",
                faDesc: "بررسی دو جدول مشخصات و متقاعد کردن دوست یا عضو خانواده برای انتخاب گزینه مدنظر.",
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
                faTitle: "نگارش ایمیل رسمی / کاری",
                badge: "Task 1 of 2",
                faBadge: "تسک ۱ از ۲",
                duration: "27 min • 150–200 words",
                description: "Draft a formal or semi-formal email addressing a landlord, manager, or civic official.",
                faDesc: "نگارش ایمیل رسمی در پاسخ به ۳ پرسش مشخص (تعداد کلمات ایده‌آل: ۱۵۰ الی ۲۰۰ کلمه).",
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

export default function CelpipDashboard() {
    const { examMode } = usePlatform();
    const isSimulation = examMode === "simulation";
    const [activeSkill, setActiveSkill] = useState<"speaking" | "writing" | "reading" | "listening">("speaking");

    const currentSection = CELPIP_SKILLS.find((s) => s.id === activeSkill) || CELPIP_SKILLS[0];

    return (
        <div className="space-y-6">
            {/* Personalized Study Planner Widget */}
            <StudyPaceWidget overrideExam="celpip" />

            {/* Prominent Segmented Switcher at the top of the hub */}
            <ExamModeSwitcher />

            {/* Header / Intro Card with ExamGuideModal prominently mounted */}
            <div
                className={`transition-all duration-200 border shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    isSimulation
                        ? "bg-[#1A365D] text-white border-[#2B6CB0] rounded-sm p-5"
                        : "bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-800 rounded-2xl p-6"
                }`}
            >
                <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-3">
                        <h2 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
                            <span>CELPIP Test Hub</span>
                            <span className="text-sm font-normal text-slate-400 dark:text-slate-400" dir="rtl">
                                (داشبورد آزمون سلپیپ جنرال)
                            </span>
                        </h2>
                        <span
                            className={`text-[10px] uppercase font-mono font-bold px-2.5 py-0.5 ${
                                isSimulation
                                    ? "bg-amber-400 text-[#1A365D] rounded-sm"
                                    : "bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 rounded-full"
                            }`}
                        >
                            {isSimulation ? "Timed Simulation • شبیه‌ساز رسمی" : "Self-Paced • تمرین خودخوان"}
                        </span>
                    </div>
                    <p className={`text-xs sm:text-sm max-w-2xl leading-relaxed ${isSimulation ? "text-blue-100" : "text-slate-600 dark:text-slate-300"}`}>
                        {isSimulation ? (
                            <>
                                <span className="block font-medium">
                                    Strict unpauseable exam conditions modeled after the official Prometric/Paragon interface. Time does not roll over.
                                </span>
                                <span className="block text-xs text-blue-200 mt-0.5" dir="rtl">
                                    شرایط رسمی آزمون بدون امکان توقف زمان؛ فایل صوتی فقط یک‌بار پخش شده و زمان ذخیره نمی‌شود.
                                </span>
                            </>
                        ) : (
                            <>
                                <span className="block font-medium">
                                    Explore questions at your own speed with instant feedback, model answers, pauseable timers, and audio replays.
                                </span>
                                <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5" dir="rtl">
                                    تمرین مرحله‌به‌مرحله با زمان‌سنج قابل مکث، پاسخ‌های نمونه، نکات ارزیابی و بازپخش آزاد صدا.
                                </span>
                            </>
                        )}
                    </p>
                </div>

                {/* Visible Prominent Trigger Button */}
                <div className="shrink-0 self-start sm:self-auto">
                    <ExamGuideModal examKey="celpip" />
                </div>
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
                            onClick={() => setActiveSkill(skill.id)}
                            className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 py-2.5 sm:py-3 px-3 min-h-[44px] rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer touch-manipulation ${
                                isActive
                                    ? isSimulation
                                        ? "bg-[#1A365D] text-white shadow-md border border-[#2B6CB0] scale-[1.01]"
                                        : "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-md border border-slate-200/80 dark:border-slate-700 scale-[1.01]"
                                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/40 dark:hover:bg-slate-700/50"
                            }`}
                        >
                            <div className="flex items-center gap-1.5">
                                <Icon className={`w-4 h-4 shrink-0 ${isActive ? (isSimulation ? "text-amber-400" : "text-blue-600") : "text-slate-400"}`} />
                                <span className="truncate">{skill.title}</span>
                            </div>
                            <span className="text-[11px] font-normal opacity-85 hidden sm:inline" dir="rtl">
                                ({skill.faTitle})
                            </span>
                            <span
                                className={`text-[10px] font-mono font-normal px-1.5 py-0.5 rounded-md hidden lg:inline-block ${
                                    isActive
                                        ? isSimulation
                                            ? "bg-blue-900/60 text-blue-200"
                                            : "bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300"
                                        : "bg-slate-200/60 dark:bg-slate-700 text-slate-500 dark:text-slate-400"
                                }`}
                            >
                                {skill.durationBadge}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* Section Summary Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs uppercase font-bold tracking-wider text-slate-400">
                        Active Skill:
                    </span>
                    <span className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                        CELPIP {currentSection.title} Module
                    </span>
                    <span className="text-xs font-semibold text-blue-600 dark:text-blue-400" dir="rtl">
                        ({currentSection.faTitle})
                    </span>
                    <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                        {currentSection.totalTasks} • {currentSection.durationBadge}
                    </span>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400" dir="rtl">
                    یک تسک را انتخاب کنید تا وارد محیط آزمون شوید
                </span>
            </div>

            {/* 2. Consistent Uniform Task Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {currentSection.tasks.map((task) => {
                    const questionCount = getQuestionCountForTask("celpip", currentSection.id, task.id);
                    return (
                    <div
                        key={task.id}
                        className={`min-h-[160px] flex flex-col justify-between border transition-all duration-200 ${
                            isSimulation
                                ? "bg-white border-slate-200 hover:border-[#1A365D] rounded-sm p-4 shadow-2xs hover:shadow-md"
                                : "bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 hover:border-blue-400 rounded-xl p-4 shadow-2xs hover:shadow-md"
                        }`}
                    >
                        <div>
                            {/* Card Top: Badges and Duration */}
                            <div className="flex items-center justify-between gap-2 mb-2">
                                <span
                                    className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded flex items-center gap-1.5 ${
                                        isSimulation
                                            ? "bg-slate-100 text-[#1A365D] border border-slate-200"
                                            : "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-900"
                                    }`}
                                >
                                    <span>{task.badge}</span>
                                    <span className="opacity-70 font-normal" dir="rtl">({task.faBadge})</span>
                                </span>
                                <div className="flex items-center gap-2">
                                    <span
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 font-bold text-[11px] border border-blue-100 dark:border-blue-900"
                                        dir="rtl"
                                    >
                                        <span className="font-mono text-xs">{questionCount}</span> تمرین
                                    </span>
                                    <div className="flex items-center gap-1 text-[11px] font-mono text-slate-400">
                                        <Clock className="w-3 h-3 text-slate-400" />
                                        <span>{task.duration}</span>
                                    </div>
                                </div>
                            </div>

                            {/* Card Title & Persian Subtitle */}
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug mb-0.5">
                                {task.title}
                            </h3>
                            <div className="text-xs font-semibold text-blue-600 dark:text-blue-400 mb-2 leading-relaxed" dir="rtl">
                                {task.faTitle}
                            </div>

                            {/* Card Descriptions (English official context + Persian practical guide) */}
                            <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed mb-1">
                                {task.description}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed" dir="rtl">
                                {task.faDesc}
                            </p>
                        </div>

                        {/* Card Bottom: Question Counter Badge & Action Link */}
                        <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                            <span
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300 font-medium text-[11px] border border-blue-200 dark:border-blue-900 shadow-2xs"
                                dir="rtl"
                            >
                                <span className="font-mono font-bold text-blue-700 dark:text-blue-400">{questionCount}</span> تمرین در دسترس
                            </span>
                            <Link
                                href={task.href}
                                aria-label="Launch Practice"
                                className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] text-xs font-bold transition rounded-lg touch-manipulation ${
                                    isSimulation
                                        ? "bg-[#1A365D] hover:bg-[#0F2942] text-white rounded-sm"
                                        : "bg-blue-600 hover:bg-blue-700 text-white shadow-xs"
                                }`}
                            >
                                <span>Launch Practice</span>
                                <span className="opacity-90 font-normal" dir="rtl">(مشاهده تمرین‌ها)</span>
                                <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
                            </Link>
                        </div>
                    </div>
                );})}
            </div>
        </div>
    );
}
