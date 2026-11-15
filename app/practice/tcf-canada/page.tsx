"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Headphones, BookOpen, PenTool, Mic, ChevronRight, Clock, ShieldAlert, Sparkles } from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import StudyPaceWidget from "@/src/components/dashboard/StudyPaceWidget";
import AutoGrid from "@/components/common/AutoGrid";
import { getQuestionCountForTask } from "@/lib/questionsRepo";

interface TcfTask {
    code: string;
    title: string;
    faTitle: string;
    badge: string;
    faBadge: string;
    duration: string;
    description: string;
    faDesc: string;
    href: string;
}

interface TcfSkillSection {
    id: "listening" | "reading" | "writing" | "speaking";
    title: string;
    faTitle: string;
    subtitle: string;
    durationBadge: string;
    totalTasks: string;
    icon: React.ComponentType<{ className?: string }>;
    tasks: TcfTask[];
}

const TCF_SKILLS: TcfSkillSection[] = [
    {
        id: "listening",
        title: "Compréhension Orale (CO)",
        faTitle: "درک شنیداری فرانسوی",
        subtitle: "39 questions à choix multiple (4 choix A–D • 1 seule écoute)",
        durationBadge: "35 min",
        totalTasks: "3 Niveaux • 39 QCM",
        icon: Headphones,
        tasks: [
            {
                code: "co-p1",
                title: "Niveau A1/A2 : Situations de la vie quotidienne (Q1–Q10)",
                faTitle: "سطح A1/A2: موقعیت‌های روزمره و اعلانات (سوالات ۱ تا ۱۰)",
                badge: "Niveau A1/A2",
                faBadge: "سطح پایه A1/A2",
                duration: "10 min • Q1 à Q10",
                description: "Messages courts, annonces en gare ou magasins, conversations informelles de tous les jours.",
                faDesc: "شنیدن پیام‌های صوتی کوتاه، اعلانات ایستگاه و فروشگاه و مکالمات غیررسمی روزمره با پخش تک‌بار در آزمون رسمی.",
                href: "/practice/tcf-canada/listening/1",
            },
            {
                code: "co-p2",
                title: "Niveau B1/B2 : Émissions et discussions publiques (Q11–Q29)",
                faTitle: "سطح B1/B2: برنامه‌های رادیویی و مصاحبه‌های تخصصی (سوالات ۱۱ تا ۲۹)",
                badge: "Niveau B1/B2",
                faBadge: "سطح متوسط B1/B2",
                duration: "15 min • Q11 à Q29",
                description: "Interviews radiophoniques, sondages d'opinion, avis d'experts et chroniques d'actualité.",
                faDesc: "مصاحبه‌های رادیویی، نظرسنجی‌ها و گفتگوهای اجتماعی و کاری سطح NCLC 7–8.",
                href: "/practice/tcf-canada/listening/2",
            },
            {
                code: "co-p3",
                title: "Niveau C1/C2 : Conférences et débats complexes (Q30–Q39)",
                faTitle: "سطح C1/C2: سخنرانی‌ها و مباحث تخصصی پیشرفته (سوالات ۳۰ تا ۳۹)",
                badge: "Niveau C1/C2",
                faBadge: "سطح پیشرفته C1/C2",
                duration: "10 min • Q30 à Q39",
                description: "Exposés scientifiques, conférences universitaires et argumentations abstraites nuancées.",
                faDesc: "سخنرانی‌های دانشگاهی با سرعت طبیعی بالا، استدلال‌های انتزاعی و بحث‌های تخصصی سطح NCLC 9–10.",
                href: "/practice/tcf-canada/listening/3",
            },
        ],
    },
    {
        id: "reading",
        title: "Compréhension Écrite (CE)",
        faTitle: "درک مطلب کتبی فرانسوی",
        subtitle: "39 questions à choix multiple (4 choix A–D • difficulté progressive)",
        durationBadge: "60 min",
        totalTasks: "3 Niveaux • 39 QCM",
        icon: BookOpen,
        tasks: [
            {
                code: "ce-p1",
                title: "Niveau A1/A2 : Messages courts et annonces (Q1–Q10)",
                faTitle: "سطح A1/A2: پیام‌های کوتاه، ایمیل‌ها و تابلوهای راهنما (سوالات ۱ تا ۱۰)",
                badge: "Niveau A1/A2",
                faBadge: "سطح پایه A1/A2",
                duration: "15 min • Q1 à Q10",
                description: "Menus, horaires, courriels familiers, panneaux d'information et annonces municipales simples.",
                faDesc: "خواندن تابلوهای اطلاعاتی، ایمیل‌های دوستانه، بروشورها و آگهی‌های کوتاه روزمره (NCLC 4–6).",
                href: "/practice/tcf-canada/reading/1",
            },
            {
                code: "ce-p2",
                title: "Niveau B1/B2 : Articles de presse et rapports (Q11–Q29)",
                faTitle: "سطح B1/B2: مقالات مطبوعاتی و گزارش‌های تحلیلی (سوالات ۱۱ تا ۲۹)",
                badge: "Niveau B1/B2",
                faBadge: "سطح متوسط B1/B2",
                duration: "25 min • Q11 à Q29",
                description: "Articles journalistiques, correspondances professionnelles et synthèses sociétales.",
                faDesc: "مقالات روزنامه‌ای فرانسوی، مکاتبات حرفه‌ای کاری و گزارش‌های اجتماعی و فرهنگی (NCLC 7–8).",
                href: "/practice/tcf-canada/reading/2",
            },
            {
                code: "ce-p3",
                title: "Niveau C1/C2 : Analyses critiques et synthèses (Q30–Q39)",
                faTitle: "سطح C1/C2: مقالات تحلیلی، انتقادی و آکادمیک (سوالات ۳۰ تا ۳۹)",
                badge: "Niveau C1/C2",
                faBadge: "سطح پیشرفته C1/C2",
                duration: "20 min • Q30 à Q39",
                description: "Chroniques littéraires, essais d'opinion engagés et éditoriaux spécialisés.",
                faDesc: "متون ادبی و فلسفی، یادداشت‌های انتقادی و سرمقاله‌های تخصصی پیچیده سطح NCLC 9–10.",
                href: "/practice/tcf-canada/reading/3",
            },
        ],
    },
    {
        id: "writing",
        title: "Expression Écrite (EE)",
        faTitle: "مهارت نگارش فرانسوی",
        subtitle: "3 tâches de rédaction obligatoires (60 minutes au total)",
        durationBadge: "60 min",
        totalTasks: "3 Tâches Rédaction",
        icon: PenTool,
        tasks: [
            {
                code: "1",
                title: "Tâche 1 : Message court ou invitation",
                faTitle: "تسک ۱: پیام کوتاه اطلاع‌رسانی یا دعوت‌نامه",
                badge: "Tâche 1 sur 3",
                faBadge: "تسک ۱ از ۳",
                duration: "15 min • 60 à 120 mots",
                description: "Rédiger un message pour décrire, raconter et/ou expliquer à un ou plusieurs destinataires.",
                faDesc: "نگارش پیام یا ایمیل کوتاه برای توصیف، روایت یا دعوت همراه با جزئیات مکان/زمان در ۶۰ تا ۱۲۰ کلمه.",
                href: "/practice/tcf-canada/writing/1",
            },
            {
                code: "2",
                title: "Tâche 2 : Article de blog ou récit d'expérience",
                faTitle: "تسک ۲: مقاله وبلاگ یا گزارش تجربه شخصی",
                badge: "Tâche 2 sur 3",
                faBadge: "تسک ۲ از ۳",
                duration: "20 min • 120 à 150 mots",
                description: "Rendre compte d'une expérience ou d'un récit en y ajoutant des commentaires, opinions ou conseils.",
                faDesc: "روایت یک تجربه واقعی (سفر، دوچرخه‌سواری، رویداد) به همراه نظرات و توصیه به خوانندگان در ۱۲۰ تا ۱۵۰ کلمه.",
                href: "/practice/tcf-canada/writing/2",
            },
            {
                code: "3",
                title: "Tâche 3 : Synthèse de 2 documents et argumentation",
                faTitle: "تسک ۳: خلاصه دو سند متضاد و بیان دیدگاه مستدل",
                badge: "Tâche 3 sur 3",
                faBadge: "تسک ۳ از ۳",
                duration: "25 min • 120 à 180 mots",
                description: "1re partie (40–60 mots) : comparer deux points de vue opposés. 2e partie (80–120 mots) : prendre position.",
                faDesc: "بخش اول (۴۰ تا ۶۰ کلمه): سنتز دو دیدگاه متضاد با کلمات خودتان؛ بخش دوم (۸۰ تا ۱۲۰ کلمه): بیان موضع استدلالی (مجموعاً ۱۲۰ تا ۱۸۰ کلمه).",
                href: "/practice/tcf-canada/writing/3",
            },
        ],
    },
    {
        id: "speaking",
        title: "Expression Orale (EO)",
        faTitle: "مهارت مکالمه فرانسوی",
        subtitle: "3 tâches consécutives face à un examinateur (12 min au total)",
        durationBadge: "12 min",
        totalTasks: "3 Tâches Orale",
        icon: Mic,
        tasks: [
            {
                code: "1",
                title: "Tâche 1 : Entretien dirigé (Sans préparation)",
                faTitle: "تسک ۱: مصاحبه هدایت‌شده بدون زمان آمادگی",
                badge: "Tâche 1 sur 3",
                faBadge: "تسک ۱ از ۳",
                duration: "2 min • Sans préparation",
                description: "Présentation personnelle, parcours professionnel, goûts et projets d'installation au Canada.",
                faDesc: "معرفی شخصی، سوابق تحصیلی و شغلی، علایق و اهداف مهاجرتی در گفتگوی مستقیم با ممتحن (۲ دقیقه بدون زمان آمادگی).",
                href: "/practice/tcf-canada/speaking/1",
            },
            {
                code: "2",
                title: "Tâche 2 : Exercice en interaction (Jeu de rôle)",
                faTitle: "تسک ۲: ایفای نقش و پرسش‌گری از ممتحن",
                badge: "Tâche 2 sur 3",
                faBadge: "تسک ۲ از ۳",
                duration: "5 min 30 s • 2m prép + 3m30 échange",
                description: "Poser une dizaine de questions précises à l'examinateur pour obtenir des informations pratiques.",
                faDesc: "۲ دقیقه آمادگی و یادداشت‌برداری، سپس ۳ دقیقه و ۳۰ ثانیه مکالمه برای پرسیدن ۸ تا ۱۰ سوال دقیق و متنوع از ممتحن.",
                href: "/practice/tcf-canada/speaking/2",
            },
            {
                code: "3",
                title: "Tâche 3 : Expression d'un point de vue (Sans préparation)",
                faTitle: "تسک ۳: بیان دیدگاه و مونولوگ استدلالی بدون آمادگی",
                badge: "Tâche 3 sur 3",
                faBadge: "تسک ۳ از ۳",
                duration: "4 min 30 s • Sans préparation",
                description: "Monologue argumenté continu sur une question de société tirée au sort, sans temps de préparation.",
                faDesc: "ارائه مونولوگ منسجم، مستدل و ساختاریافته درباره یک موضوع اجتماعی بدون زمان آمادگی قبلی (۴ دقیقه و ۳۰ ثانیه صحبت پیوسته).",
                href: "/practice/tcf-canada/speaking/3",
            },
        ],
    },
];

function TcfCanadaHubContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { examMode, setExamMode, setPracticeMode, setActiveExam } = usePlatform();

    const urlSkill = searchParams?.get("skill") as "listening" | "reading" | "writing" | "speaking" | null;
    const urlMode = searchParams?.get("mode");

    const [activeSkill, setActiveSkill] = useState<"listening" | "reading" | "writing" | "speaking">(
        urlSkill && ["listening", "reading", "writing", "speaking"].includes(urlSkill) ? urlSkill : "listening"
    );

    useEffect(() => {
        setActiveExam("TCF");
    }, [setActiveExam]);

    useEffect(() => {
        if (urlSkill && ["listening", "reading", "writing", "speaking"].includes(urlSkill)) {
            setActiveSkill(urlSkill);
        }
    }, [urlSkill]);

    useEffect(() => {
        if (urlMode === "simulator" || urlMode === "simulation") {
            setPracticeMode("simulator");
            setExamMode("simulation");
        } else if (urlMode === "practice") {
            setPracticeMode("practice");
            setExamMode("practice");
        }
    }, [urlMode, setPracticeMode, setExamMode]);

    const isSimulation = examMode === "simulation";
    const modeQueryValue = isSimulation ? "simulator" : "practice";

    const handleSwitchMode = (targetSim: boolean) => {
        const nextMode = targetSim ? "simulator" : "practice";
        setPracticeMode(nextMode);
        setExamMode(targetSim ? "simulation" : "practice");
        const params = new URLSearchParams(searchParams?.toString() || "");
        params.set("mode", nextMode);
        params.set("skill", activeSkill);
        router.replace(`/practice/tcf-canada?${params.toString()}`, { scroll: false });
    };

    const handleSelectSkill = (skillId: "listening" | "reading" | "writing" | "speaking") => {
        setActiveSkill(skillId);
        const params = new URLSearchParams(searchParams?.toString() || "");
        params.set("skill", skillId);
        params.set("mode", modeQueryValue);
        router.replace(`/practice/tcf-canada?${params.toString()}`, { scroll: false });
    };

    const currentSection = TCF_SKILLS.find((s) => s.id === activeSkill) || TCF_SKILLS[0];

    return (
        <div className="space-y-6">
            {/* Personalized Study Planner Widget */}
            <StudyPaceWidget overrideExam="tcf-canada" />

            {/* Official Simulator vs. Open Practice Mode Banner & Switcher */}
            <div
                className={`rounded-2xl border p-4 transition-all ${
                    isSimulation
                        ? "bg-rose-950/10 border-rose-500/40 dark:bg-rose-950/25"
                        : "bg-indigo-950/10 border-indigo-500/35 dark:bg-indigo-950/25"
                }`}
            >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1.5" dir="rtl">
                        <div className="flex items-center gap-2 flex-wrap">
                            {isSimulation ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold bg-rose-600 text-white shadow-xs">
                                    <ShieldAlert className="w-3.5 h-3.5" />
                                    مود شبیه‌ساز رسمی آزمون (Mode Examen Officiel FEI)
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold bg-indigo-600 text-white shadow-xs">
                                    <Sparkles className="w-3.5 h-3.5" />
                                    مود تمرینی آزاد و آموزشی (Mode Entraînement Libre)
                                </span>
                            )}
                            <span className="text-xs font-mono text-[var(--text-muted)]" dir="ltr">
                                France Éducation international • TCF Canada (IRCC)
                            </span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                            {isSimulation
                                ? "شرایط دقیق آزمون رسمی TCF Canada: تایمر شمارش معکوس بدون توقف، پخش فقط یک‌بار فایل صوتی در بخش شنیداری (CO) بدون نمایش متن تا پایان آزمون، زمان‌بندی رسمی مصاحبه شفاهی (EO: تسک ۱ و ۳ بدون آمادگی، تسک ۲ با ۲ دقیقه آمادگی و ۳:۳۰ مکالمه) و قفل بودن کپی/پیست خارجی در بخش نگارش (EE)."
                                : "محیط کاملاً منعطف برای یادگیری عمیق: امکان توقف/ریست تایمر یا رد کردن زمان آمادگی، پخش نامحدود فایل‌های صوتی با تنظیم سرعت (0.85x تا 1.15x) و مشاهده متن مکالمه در هر لحظه، شابلون‌های NCLC 9+، پاسخ‌های تعاملی ممتحن در تسک ۲ گفتاری، بررسی تکی سوالات و حالت Ghost Writing."}
                        </p>
                    </div>

                    <div className="flex items-center gap-1.5 bg-[var(--theme-surface)] p-1.5 rounded-xl border border-[var(--card-border)] shrink-0 self-start lg:self-center">
                        <button
                            type="button"
                            onClick={() => handleSwitchMode(false)}
                            className={`px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                                !isSimulation
                                    ? "bg-indigo-600 text-white shadow-xs"
                                    : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                            }`}
                        >
                            🎯 مود تمرینی آزاد (Practice)
                        </button>
                        <button
                            type="button"
                            onClick={() => handleSwitchMode(true)}
                            className={`px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                                isSimulation
                                    ? "bg-rose-600 text-white shadow-xs"
                                    : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                            }`}
                        >
                            🏛️ شبیه‌ساز رسمی (Simulator)
                        </button>
                    </div>
                </div>
            </div>

            {/* 1. Sleek Segmented Tab Bar for the 4 Skills */}
            <div className="bg-slate-100 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 grid grid-cols-2 sm:grid-cols-4 gap-1.5 select-none">
                {TCF_SKILLS.map((skill) => {
                    const Icon = skill.icon;
                    const isActive = activeSkill === skill.id;

                    const labelFr =
                        skill.id === "listening"
                            ? "CO (Écoute)"
                            : skill.id === "reading"
                            ? "CE (Lecture)"
                            : skill.id === "writing"
                            ? "EE (Écrit)"
                            : "EO (Parler)";

                    return (
                        <button
                            key={skill.id}
                            type="button"
                            onClick={() => handleSelectSkill(skill.id)}
                            className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 py-2.5 sm:py-3 px-3 min-h-[44px] rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer touch-manipulation ${
                                isActive
                                    ? "bg-[var(--theme-primary)] text-white shadow-md scale-[1.01]"
                                    : "text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--theme-surface)]"
                            }`}
                        >
                            <div className="flex items-center gap-1.5">
                                <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-white" : "text-[var(--text-muted)]"}`} />
                                <span className="truncate">{labelFr}</span>
                            </div>
                            <span className="text-[11px] font-normal opacity-85 hidden sm:inline" dir="rtl">
                                ({skill.faTitle.split(" ")[0]})
                            </span>
                            <span
                                className={`text-[10px] font-mono font-normal px-1.5 py-0.5 rounded-md hidden lg:inline-block ${
                                    isActive
                                        ? "bg-white/20 text-white"
                                        : "bg-[var(--card-border)]/50 text-[var(--text-muted)]"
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
                        Épreuve active :
                    </span>
                    <span className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                        {currentSection.title}
                    </span>
                    <span className="text-xs font-semibold text-[var(--theme-primary)]" dir="rtl">
                        ({currentSection.faTitle})
                    </span>
                    <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-[var(--card-border)]/50 text-[var(--text-muted)] border border-[var(--card-border)]">
                        {currentSection.totalTasks} • {currentSection.durationBadge}
                    </span>
                </div>
                <span className="text-xs text-[var(--text-muted)]" dir="rtl">
                    {isSimulation
                        ? "ورود به تسک با قوانین سخت‌گیرانه شبیه‌ساز رسمی TCF Canada"
                        : "ورود به تسک با امکانات کامل آموزشی، ترجمه فارسی و شابلون‌های NCLC 9+"}
                </span>
            </div>

            {/* 2. Consistent Uniform Task Grid */}
            <AutoGrid minItemWidth="280px" gap="3">
                {currentSection.tasks.map((task) => {
                    const taskKey = task.href.split("/").pop() || task.code;
                    const questionCount = getQuestionCountForTask("tcf", currentSection.id, taskKey);
                    const hrefWithMode = `${task.href}?mode=${modeQueryValue}`;
                    return (
                    <div
                        key={task.code}
                        className="ui-card !p-4 min-h-[160px] flex flex-col justify-between hover:border-[var(--theme-accent)] transition-all duration-200"
                    >
                        <div>
                            {/* Card Top: Badges and Duration */}
                            <div className="flex items-center justify-between gap-2 mb-2">
                                <span
                                    className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded flex items-center gap-1.5 bg-[var(--theme-surface)] text-[var(--theme-primary)] border border-[var(--theme-accent)]/20"
                                >
                                    <span>{task.badge}</span>
                                    <span className="opacity-70 font-normal" dir="rtl">({task.faBadge})</span>
                                </span>
                                <div className="flex items-center gap-2">
                                    <span
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--theme-surface)] text-[var(--theme-primary)] font-bold text-[11px] border border-[var(--theme-accent)]/20"
                                        dir="rtl"
                                    >
                                        <span className="font-mono text-xs">{questionCount}</span> تمرین
                                    </span>
                                    <div className="flex items-center gap-1 text-[11px] font-mono text-[var(--text-muted)]">
                                        <Clock className="w-3 h-3 text-[var(--text-muted)]" />
                                        <span>{task.duration}</span>
                                    </div>
                                </div>
                            </div>

                            {/* Card Title & Persian Subtitle */}
                            <h3 className="text-sm font-bold text-[var(--text-main)] leading-snug mb-0.5">
                                {task.title}
                            </h3>
                            <div className="text-xs font-semibold text-[var(--theme-primary)] mb-2 leading-relaxed" dir="rtl">
                                {task.faTitle}
                            </div>

                            {/* Card Descriptions (French official context + Persian practical guide) */}
                            <p className="text-xs text-[var(--text-muted)] line-clamp-2 leading-relaxed mb-1">
                                {task.description}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)] opacity-85 line-clamp-2 leading-relaxed" dir="rtl">
                                {task.faDesc}
                            </p>
                        </div>

                        {/* Card Bottom: Question Counter Badge & Action Link */}
                        <div className="pt-3 mt-3 border-t border-[var(--card-border)] flex items-center justify-between gap-2">
                            <span
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--theme-surface)] text-[var(--theme-primary)] font-medium text-[11px] border border-[var(--theme-accent)]/20 shadow-2xs"
                                dir="rtl"
                            >
                                <span className="font-mono font-bold">{questionCount}</span> تمرین در دسترس
                            </span>
                            <Link
                                href={hrefWithMode}
                                className={`inline-flex items-center justify-center gap-1 px-3.5 py-2 min-h-[44px] text-xs font-bold transition rounded-xl touch-manipulation text-white shadow-xs ${
                                    isSimulation
                                        ? "bg-rose-600 hover:bg-rose-500"
                                        : "bg-[var(--theme-primary)] hover:opacity-90"
                                }`}
                            >
                                <span>
                                    {isSimulation
                                        ? "Démarrer l'examen (شروع شبیه‌ساز)"
                                        : "Voir les exercices (شروع تمرین)"}
                                </span>
                                <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>
                    </div>
                );})}
            </AutoGrid>
        </div>
    );
}

export default function TcfCanadaHubPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Chargement TCF Canada...</div>}>
            <TcfCanadaHubContent />
        </Suspense>
    );
}
