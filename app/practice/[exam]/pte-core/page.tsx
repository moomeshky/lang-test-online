"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Mic, PenTool, BookOpen, Headphones, ChevronRight, Clock, AlertTriangle } from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import ExamGuideModal from "@/components/common/ExamGuideModal";
import ExamModeSwitcher from "@/components/practice/ExamModeSwitcher";
import StudyPaceWidget from "@/src/components/dashboard/StudyPaceWidget";
import { getQuestionCountForTask } from "@/lib/questionsRepo";

interface PteTask {
    code: string;
    name: string;
    faName: string;
    badge?: string;
    faBadge?: string;
    duration: string;
    description: string;
    faDesc: string;
    href: string;
}

interface PteSkillSection {
    id: "speaking" | "writing" | "reading" | "listening";
    title: string;
    faTitle: string;
    durationBadge: string;
    totalTasks: string;
    icon: React.ComponentType<{ className?: string }>;
    tasks: PteTask[];
}

const PTE_SKILLS: PteSkillSection[] = [
    {
        id: "speaking",
        title: "Speaking",
        faTitle: "مهارت گفتاری",
        durationBadge: "~35 min",
        totalTasks: "5 Task Types",
        icon: Mic,
        tasks: [
            {
                code: "read_aloud",
                name: "Read Aloud",
                faName: "روخوانی متن با تلفظ صحیح",
                badge: "Speaking",
                faBadge: "مهارت گفتاری",
                duration: "30–40s • 6–7 items",
                description: "Read a short academic or workplace passage aloud naturally with proper pronunciation and oral fluency.",
                faDesc: "روخوانی متن کوتاه با تلفظ صحیح، تکیه صوتی مناسب و روانی کلام طبیعی (۶ الی ۷ آیتم).",
                href: "/practice/pte-core/speaking/read_aloud",
            },
            {
                code: "repeat_sentence",
                name: "Repeat Sentence",
                faName: "تکرار جمله بلافاصله پس از شنیدن",
                badge: "High Weight",
                faBadge: "ضریب نمره بسیار بالا",
                duration: "15s • 10–12 items",
                description: "Listen to a 3–9 second recording and repeat the exact sentence with matching rhythm and intonation.",
                faDesc: "شنیدن فایل صوتی ۳ تا ۹ ثانیه‌ای و تکرار کلمه‌به‌کلمه جمله با همان لحن و ریتم (۱۰ تا ۱۲ آیتم).",
                href: "/practice/pte-core/speaking/repeat_sentence",
            },
            {
                code: "describe_image",
                name: "Describe Image",
                faName: "توصیف نمودار یا چارت تصویری",
                badge: "Speaking",
                faBadge: "مهارت گفتاری",
                duration: "40s • 3–4 items",
                description: "Analyze a chart, graph, map, or process illustration and describe its key trends within 40 seconds.",
                faDesc: "تحلیل نمودار ستونی، خطی، نقشه یا چرخه و بیان روندهای اصلی، بالاترین و پایین‌ترین نقاط در ۴۰ ثانیه.",
                href: "/practice/pte-core/speaking/describe_image",
            },
            {
                code: "respond_situation",
                name: "Respond to a Situation",
                faName: "پاسخ گفتاری به موقعیت کاری/روزمره",
                badge: "Core Only",
                faBadge: "اختصاصی PTE Core",
                duration: "40s • 2–4 items",
                description: "Listen to and read a real-life workplace situation and speak your constructive response into the mic.",
                faDesc: "خواندن و شنیدن موقعیتی در محیط کار و ارائه پاسخ حرفه‌ای، کاربردی و محترمانه در میکروفون.",
                href: "/practice/pte-core/speaking/respond_situation",
            },
            {
                code: "answer_short_question",
                name: "Answer Short Question",
                faName: "پاسخ کوتاه تک‌کلمه‌ای به پرسش",
                badge: "Speaking",
                faBadge: "مهارت گفتاری",
                duration: "10s • 5–6 items",
                description: "Listen to a simple question and provide a direct, single-word or few-word accurate response.",
                faDesc: "شنیدن پرسشی درباره دانش عمومی روزمره و پاسخ سریع در قالب یک یا دو کلمه دقیق.",
                href: "/practice/pte-core/speaking/answer_short_question",
            },
        ],
    },
    {
        id: "writing",
        title: "Writing",
        faTitle: "مهارت نگارش",
        durationBadge: "~19 min",
        totalTasks: "2 Task Types",
        icon: PenTool,
        tasks: [
            {
                code: "summarize_written_text",
                name: "Summarize Written Text",
                faName: "خلاصه‌سازی متن در یک جمله",
                badge: "Writing",
                faBadge: "مهارت نگارش",
                duration: "10 min • 5–75 words",
                description: "Read a 300-word passage and synthesize the key points into exactly one single, complete grammatical sentence.",
                faDesc: "خواندن متنی تا ۳۰۰ کلمه و خلاصه کردن نکات اصلی دقیقاً در قالب یک تک‌جمله بین ۵ تا ۷۵ کلمه.",
                href: "/practice/pte-core/writing/summarize_written_text",
            },
            {
                code: "write_email",
                name: "Write Email",
                faName: "نگارش ایمیل در ۹ دقیقه",
                badge: "Core Only",
                faBadge: "اختصاصی PTE Core",
                duration: "9 min • 80–120 words",
                description: "Write a situational email to a colleague or client addressing all given bullet prompts thoroughly.",
                faDesc: "نوشتن ایمیل بر اساس سناریوی کاری مشخص با پوشش تمام دستورالعمل‌ها (۸۰ تا ۱۲۰ کلمه).",
                href: "/practice/pte-core/writing/write_email",
            },
        ],
    },
    {
        id: "reading",
        title: "Reading",
        faTitle: "مهارت درک مطلب",
        durationBadge: "~30 min",
        totalTasks: "5 Task Types",
        icon: BookOpen,
        tasks: [
            {
                code: "fib_rw",
                name: "Reading & Writing FIB",
                faName: "جای خالی کشویی (خواندن و نگارش)",
                badge: "High Weight",
                faBadge: "ضریب نمره بالا",
                duration: "2–3 min • 5–6 items",
                description: "Select the most appropriate contextual word from in-line dropdown blanks in a reading passage.",
                faDesc: "انتخاب دقیق‌ترین واژه متناسب با متن از منوهای کشویی درون متن بر اساس کالوکیشن و ساختار متن.",
                href: "/practice/pte-core/reading/fib_rw",
            },
            {
                code: "mcm_r",
                name: "Multiple Choice (Multiple)",
                faName: "چندگزینه‌ای چندپاسخی (نمره منفی)",
                badge: "Negative Marking",
                faBadge: "نمره منفی فعال",
                duration: "1.5 min • 1–2 items",
                description: "Read a passage and select all correct response options. Incorrect selections deduct 1 point.",
                faDesc: "انتخاب تمام پاسخ‌های درست؛ دقت کنید انتخاب گزینه غلط باعث کسر یک نمره مثبت خواهد شد.",
                href: "/practice/pte-core/reading/mcm_r",
            },
            {
                code: "reorder",
                name: "Re-order Paragraphs",
                faName: "مرتب‌سازی پاراگراف‌های نامرتب",
                badge: "Reading",
                faBadge: "مهارت خواندن",
                duration: "2 min • 2–3 items",
                description: "Drag jumbled paragraph sentences into correct, cohesive chronological and narrative order.",
                faDesc: "کشیدن و رها کردن پاراگراف‌ها برای ایجاد توالی منطقی و معنایی پیوسته در متن.",
                href: "/practice/pte-core/reading/reorder",
            },
            {
                code: "fib_r",
                name: "Reading Fill in the Blanks",
                faName: "پر کردن جای خالی با کلمات درگ‌کردنی",
                badge: "Reading",
                faBadge: "مهارت خواندن",
                duration: "2 min • 4–5 items",
                description: "Drag words from a bottom pool into empty gaps in a text passage.",
                faDesc: "انتخاب و کشیدن کلمات صحیح از فهرست کلمات پایین صفحه به داخل جای خالی‌های متن.",
                href: "/practice/pte-core/reading/fib_r",
            },
            {
                code: "mcs_r",
                name: "Multiple Choice (Single)",
                faName: "چندگزینه‌ای با تک‌پاسخ صحیح",
                badge: "Reading",
                faBadge: "مهارت خواندن",
                duration: "1 min • 1–2 items",
                description: "Read a short text and choose the single best answer from multiple choices.",
                faDesc: "خواندن متن کوتاه و انتخاب فقط یک گزینه پاسخ درست (بدون نمره منفی).",
                href: "/practice/pte-core/reading/mcs_r",
            },
        ],
    },
    {
        id: "listening",
        title: "Listening",
        faTitle: "مهارت شنیداری",
        durationBadge: "~30 min",
        totalTasks: "5 Task Types",
        icon: Headphones,
        tasks: [
            {
                code: "sst",
                name: "Summarize Spoken Text",
                faName: "خلاصه‌سازی متن گفتاری در ۱۰ دقیقه",
                badge: "10 min Dedicated",
                faBadge: "تایمر مستقل ۱۰ دقیقه",
                duration: "10 min • 20–30 words",
                description: "Listen to an audio lecture and draft a 20–30 word summary capturing all essential ideas.",
                faDesc: "شنیدن فایل صوتی سخنرانی و نوشتن خلاصه ۲۰ تا ۳۰ کلمه‌ای از نکات کلیدی در تایمر مجزای ۱۰ دقیقه‌ای.",
                href: "/practice/pte-core/listening/sst",
            },
            {
                code: "mcm_l",
                name: "Multiple Choice (Multiple)",
                faName: "چندگزینه‌ای شنیداری چندپاسخی",
                badge: "Negative Marking",
                faBadge: "نمره منفی فعال",
                duration: "1 min • 1–2 items",
                description: "Listen to audio and select multiple answers. Incorrect choices deduct 1 mark.",
                faDesc: "گوش دادن به صوت و انتخاب چند گزینه صحیح؛ هر انتخاب غلط یک نمره کسر می‌کند.",
                href: "/practice/pte-core/listening/mcm_l",
            },
            {
                code: "fib_l",
                name: "Fill in the Blanks",
                faName: "پر کردن جای خالی متن از روی صوت",
                badge: "Listening",
                faBadge: "مهارت شنیداری",
                duration: "1 min • 2–3 items",
                description: "Listen to an audio clip and type the missing words directly into blanks in the transcript.",
                faDesc: "گوش دادن به فایل صوتی و تایپ هم‌زمان واژه‌های جاافتاده در جاهای خالی متن پیاده‌شده.",
                href: "/practice/pte-core/listening/fib_l",
            },
            {
                code: "hiw",
                name: "Highlight Incorrect Words",
                faName: "یافتن کلمات مغایر با متن صوتی",
                badge: "Negative Marking",
                faBadge: "نمره منفی فعال",
                duration: "1 min • 2–3 items",
                description: "Follow along with the audio and click words in the transcript that differ from the recording.",
                faDesc: "هم‌گام شدن چشم با صوت گوینده و کلیک روی کلماتی که گوینده متفاوت از متن مکتوب ادا می‌کند.",
                href: "/practice/pte-core/listening/hiw",
            },
            {
                code: "wfd",
                name: "Write from Dictation",
                faName: "املا و نگارش جمله از فایل صوتی",
                badge: "Highest Weight",
                faBadge: "بالاترین وزن نمره در PTE",
                duration: "30s • 3–4 items",
                description: "Listen to a sentence spoken once and type every word accurately. Critical score yield.",
                faDesc: "شنیدن یک جمله کوتاه که فقط یک‌بار پخش می‌شود و تایپ املای دقیق هر واژه؛ حیاتی‌ترین تسک کل آزمون.",
                href: "/practice/pte-core/listening/wfd",
            },
        ],
    },
];

export default function PteCoreDashboard() {
    const { examMode } = usePlatform();
    const isSimulation = examMode === "simulation";
    const [activeSkill, setActiveSkill] = useState<"speaking" | "writing" | "reading" | "listening">("speaking");

    const currentSection = PTE_SKILLS.find((s) => s.id === activeSkill) || PTE_SKILLS[0];

    return (
        <div className="space-y-6">
            {/* Personalized Study Planner Widget */}
            <StudyPaceWidget overrideExam="pte-core" />

            {/* Prominent Segmented Switcher at the top of the hub */}
            <ExamModeSwitcher />

            {/* Top Pearson Header Banner with ExamGuideModal */}
            <div
                className={`transition-all duration-200 border shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    isSimulation
                        ? "bg-[#005A70] text-white border-teal-700 rounded-sm p-5"
                        : "bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-800 rounded-2xl p-6"
                }`}
            >
                <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-3">
                        <h2 className="text-lg sm:text-xl font-bold tracking-tight flex items-center gap-2">
                            <span>PTE Core™ {isSimulation ? "Official Mock Test" : "Practice Dashboard"}</span>
                            <span className="text-sm font-normal text-teal-200 dark:text-teal-400" dir="rtl">
                                (داشبورد آزمون پی‌تی‌ای کور)
                            </span>
                        </h2>
                        <span
                            className={`text-[10px] uppercase font-mono font-bold px-2.5 py-0.5 ${
                                isSimulation
                                    ? "bg-teal-200 text-[#005A70] rounded-sm"
                                    : "bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300 rounded-full"
                            }`}
                        >
                            {isSimulation ? "Timed Exam • شبیه‌ساز رسمی" : "Self-Paced • تمرین خودخوان"}
                        </span>
                    </div>
                    <p className={`text-xs sm:text-sm max-w-2xl leading-relaxed ${isSimulation ? "text-teal-100" : "text-slate-600 dark:text-slate-300"}`}>
                        {isSimulation ? (
                            <>
                                <span className="block font-medium">
                                    Strict Pearson computer-delivered exam conditions with continuous countdown and authentic 1-play audio.
                                </span>
                                <span className="block text-xs text-teal-200 mt-0.5" dir="rtl">
                                    محیط شبیه‌ساز پیرسون با شمارش معکوس پیوسته، پخش تک‌باره صدا، بدون راهنما و اعمال نمره منفی.
                                </span>
                            </>
                        ) : (
                            <>
                                <span className="block font-medium">
                                    Untimed training mode with instant answer validation, grammar breakdowns, and audio playback.
                                </span>
                                <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5" dir="rtl">
                                    حالت تمرین خودخوان با اعتبارسنجی فوری پاسخ‌ها، نکات گرامری، بازپخش صدا و نمره نمونه.
                                </span>
                            </>
                        )}
                    </p>
                </div>

                {/* Visible Prominent Trigger Button */}
                <div className="shrink-0 self-start sm:self-auto">
                    <ExamGuideModal examKey="pte-core" />
                </div>
            </div>

            {/* 1. Sleek Segmented Tab Bar for the 4 Skills */}
            <div className="bg-slate-100 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 grid grid-cols-2 sm:grid-cols-4 gap-1.5 select-none">
                {PTE_SKILLS.map((skill) => {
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
                                        ? "bg-[#005A70] text-white shadow-md border border-teal-600 scale-[1.01]"
                                        : "bg-white dark:bg-slate-900 text-teal-800 dark:text-teal-300 shadow-md border border-slate-200/80 dark:border-slate-700 scale-[1.01]"
                                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/40 dark:hover:bg-slate-700/50"
                            }`}
                        >
                            <div className="flex items-center gap-1.5">
                                <Icon className={`w-4 h-4 shrink-0 ${isActive ? (isSimulation ? "text-teal-200" : "text-[#005A70]") : "text-slate-400"}`} />
                                <span className="truncate">{skill.title}</span>
                            </div>
                            <span className="text-[11px] font-normal opacity-85 hidden sm:inline" dir="rtl">
                                ({skill.faTitle})
                            </span>
                            <span
                                className={`text-[10px] font-mono font-normal px-1.5 py-0.5 rounded-md hidden lg:inline-block ${
                                    isActive
                                        ? isSimulation
                                            ? "bg-teal-900/60 text-teal-200"
                                            : "bg-teal-50 dark:bg-teal-950 text-teal-800 dark:text-teal-300"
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
                        PTE Core {currentSection.title} Section
                    </span>
                    <span className="text-xs font-semibold text-teal-700 dark:text-teal-400" dir="rtl">
                        ({currentSection.faTitle})
                    </span>
                    <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                        {currentSection.totalTasks} • {currentSection.durationBadge}
                    </span>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400" dir="rtl">
                    یک تسک پیرسون را برای ورود به آزمون یا تمرین انتخاب کنید
                </span>
            </div>

            {/* 2. Consistent Uniform Task Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {currentSection.tasks.map((task) => {
                    const questionCount = getQuestionCountForTask("pte", currentSection.id, task.code);
                    return (
                    <div
                        key={task.code}
                        className={`min-h-[160px] flex flex-col justify-between border transition-all duration-200 ${
                            isSimulation
                                ? "bg-white border-slate-200 hover:border-[#005A70] rounded-sm p-4 shadow-2xs hover:shadow-md"
                                : "bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 hover:border-teal-400 rounded-xl p-4 shadow-2xs hover:shadow-md"
                        }`}
                    >
                        <div>
                            {/* Card Top: Badges, Duration & Available Count */}
                            <div className="flex items-center justify-between gap-2 mb-2">
                                <span
                                    className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded flex items-center gap-1.5 ${
                                        task.badge === "Negative Marking"
                                            ? "bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900"
                                            : task.badge === "Highest Weight" || task.badge === "High Weight"
                                            ? "bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900"
                                            : isSimulation
                                            ? "bg-slate-100 text-[#005A70] border border-slate-200"
                                            : "bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border border-teal-100 dark:border-teal-900"
                                    }`}
                                >
                                    <span>{task.badge || "PTE Core"}</span>
                                    {task.faBadge && (
                                        <span className="opacity-70 font-normal" dir="rtl">({task.faBadge})</span>
                                    )}
                                </span>
                                <div className="flex items-center gap-2">
                                    <span
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/70 text-teal-800 dark:text-teal-300 font-bold text-[11px] border border-teal-100 dark:border-teal-900"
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
                                {task.name}
                            </h3>
                            <div className="text-xs font-semibold text-teal-700 dark:text-teal-400 mb-2 leading-relaxed" dir="rtl">
                                {task.faName}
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
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/80 text-teal-800 dark:text-teal-300 font-medium text-[11px] border border-teal-200 dark:border-teal-900 shadow-2xs"
                                dir="rtl"
                            >
                                <span className="font-mono font-bold text-teal-700 dark:text-teal-400">{questionCount}</span> تمرین در دسترس
                            </span>
                            <Link
                                href={task.href}
                                className={`inline-flex items-center justify-center gap-1 px-3.5 py-2 min-h-[44px] text-xs font-bold transition rounded-lg touch-manipulation ${
                                    isSimulation
                                        ? "bg-[#005A70] hover:bg-[#004354] text-white rounded-sm"
                                        : "bg-teal-50 dark:bg-teal-950/80 text-[#005A70] dark:text-teal-300 hover:bg-[#005A70] hover:text-white"
                                }`}
                            >
                                <span>{isSimulation ? "مشاهده تمرین‌ها (شبیه‌ساز)" : "مشاهده تمرین‌ها (View Questions)"}</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>
                    </div>
                );})}
            </div>
        </div>
    );
}
