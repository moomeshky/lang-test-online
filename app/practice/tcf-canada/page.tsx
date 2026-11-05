"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Headphones, BookOpen, PenTool, Mic, ChevronRight, Clock, Award } from "lucide-react";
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
        subtitle: "39 questions à choix multiple",
        durationBadge: "35 min",
        totalTasks: "3 Niveaux • 39 QCM",
        icon: Headphones,
        tasks: [
            {
                code: "co-p1",
                title: "Niveau A1/A2 : Situations de la vie quotidienne",
                faTitle: "سطح A1/A2: موقعیت‌های روزمره و اعلانات",
                badge: "Niveau A1/A2",
                faBadge: "سطح پایه A1/A2",
                duration: "10 min • 15 questions",
                description: "Messages courts, annonces en gare ou magasins, conversations informelles de tous les jours.",
                faDesc: "شنیدن پیام‌های صوتی کوتاه، اعلانات ایستگاه و فروشگاه و مکالمات غیررسمی روزمره (۱۵ سوال).",
                href: "/practice/tcf-canada/listening/1",
            },
            {
                code: "co-p2",
                title: "Niveau B1/B2 : Émissions et discussions publiques",
                faTitle: "سطح B1/B2: برنامه‌ها و مصاحبه‌های عمومی",
                badge: "Niveau B1/B2",
                faBadge: "سطح متوسط B1/B2",
                duration: "15 min • 16 questions",
                description: "Interviews radiophoniques, sondages d'opinion, avis d'experts et chroniques d'actualité.",
                faDesc: "مصاحبه‌های رادیویی، نظرسنجی‌ها و گفتگوهای اجتماعی با واژگان متنوع‌تر (۱۶ سوال).",
                href: "/practice/tcf-canada/listening/2",
            },
            {
                code: "co-p3",
                title: "Niveau C1/C2 : Conférences et débats complexes",
                faTitle: "سطح C1/C2: سخنرانی‌ها و مباحث تخصصی",
                badge: "Niveau C1/C2",
                faBadge: "سطح پیشرفته C1/C2",
                duration: "10 min • 8 questions",
                description: "Exposés scientifiques, conférences universitaires et argumentations abstraites nuancées.",
                faDesc: "سخنرانی‌های دانشگاهی، استدلال‌های انتزاعی و بحث‌های تخصصی علمی و اجتماعی (۸ سوال).",
                href: "/practice/tcf-canada/listening/3",
            },
        ],
    },
    {
        id: "reading",
        title: "Compréhension Écrite (CE)",
        faTitle: "درک مطلب کتبی فرانسوی",
        subtitle: "39 questions à choix multiple",
        durationBadge: "60 min",
        totalTasks: "3 Niveaux • 39 QCM",
        icon: BookOpen,
        tasks: [
            {
                code: "ce-p1",
                title: "Niveau A1/A2 : Messages courts et annonces",
                faTitle: "سطح A1/A2: پیام‌های کوتاه و تابلوهای راهنما",
                badge: "Niveau A1/A2",
                faBadge: "سطح پایه A1/A2",
                duration: "15 min • 15 questions",
                description: "Menus, horaires, courriels familiers, panneaux d'information et annonces simples.",
                faDesc: "خواندن تابلوهای اطلاعاتی، ایمیل‌های دوستانه، بروشورها و آگهی‌های کوتاه روزمره (۱۵ سوال).",
                href: "/practice/tcf-canada/reading/1",
            },
            {
                code: "ce-p2",
                title: "Niveau B1/B2 : Articles de presse et rapports",
                faTitle: "سطح B1/B2: مقالات مطبوعاتی و گزارش‌ها",
                badge: "Niveau B1/B2",
                faBadge: "سطح متوسط B1/B2",
                duration: "25 min • 16 questions",
                description: "Articles journalistiques, correspondances professionnelles et synthèses sociétales.",
                faDesc: "مقالات روزنامه‌ای فرانسوی، مکاتبات حرفه‌ای کاری و گزارش‌های اجتماعی و فرهنگی (۱۶ سوال).",
                href: "/practice/tcf-canada/reading/2",
            },
            {
                code: "ce-p3",
                title: "Niveau C1/C2 : Analyses critiques et synthèses",
                faTitle: "سطح C1/C2: مقالات تحلیلی و ادبی تخصصی",
                badge: "Niveau C1/C2",
                faBadge: "سطح پیشرفته C1/C2",
                duration: "20 min • 8 questions",
                description: "Chroniques littéraires, essais d'opinion engagés et éditoriaux spécialisés.",
                faDesc: "متون ادبی و فلسفی، یادداشت‌های انتقادی و سرمقاله‌های تخصصی پیچیده (۸ سوال).",
                href: "/practice/tcf-canada/reading/3",
            },
        ],
    },
    {
        id: "writing",
        title: "Expression Écrite (EE)",
        faTitle: "مهارت نگارش فرانسوی",
        subtitle: "3 tâches de rédaction obligatoires",
        durationBadge: "60 min",
        totalTasks: "3 Tâches Rédaction",
        icon: PenTool,
        tasks: [
            {
                code: "1",
                title: "Tâche 1 : Message court ou invitation",
                faTitle: "تسک ۱: پیام کوتاه یا دعوت‌نامه دوستانه",
                badge: "Tâche 1 sur 3",
                faBadge: "تسک ۱ از ۳",
                duration: "15 min • 60 à 120 mots",
                description: "Rédiger un courriel amical ou une invitation pour décrire votre emménagement à Québec.",
                faDesc: "نگارش پیام غیررسمی یا دعوت‌نامه برای یک دوست در مورد نقل‌مکان یا رویداد در ۶۰ تا ۱۲۰ کلمه.",
                href: "/practice/tcf-canada/writing/1",
            },
            {
                code: "2",
                title: "Tâche 2 : Article ou récit d'expérience",
                faTitle: "تسک ۲: گزارش تجربه شخصی یا مقاله کوتاه",
                badge: "Tâche 2 sur 3",
                faBadge: "تسک ۲ از ۳",
                duration: "20 min • 120 à 150 mots",
                description: "Raconter au passé une expérience citoyenne ou écologique et inciter les lecteurs à participer.",
                faDesc: "روایت یک تجربه واقعی به زمان گذشته و تشویق دیگران به همکاری در ۱۲۰ تا ۱۵۰ کلمه.",
                href: "/practice/tcf-canada/writing/2",
            },
            {
                code: "3",
                title: "Tâche 3 : Deux avis comparés et opinion",
                faTitle: "تسک ۳: تحلیل دو دیدگاه و اعلام نظر مستدل",
                badge: "Tâche 3 sur 3",
                faBadge: "تسک ۳ از ۳",
                duration: "25 min • 120 à 180 mots",
                description: "Présenter deux opinions contradictoires sur un débat de société puis donner votre point de vue argumenté.",
                faDesc: "بررسی دو دیدگاه مختلف در مورد یک موضوع اجتماعی و سپس بیان موضع استدلالی خود در ۱۲۰ تا ۱۸۰ کلمه.",
                href: "/practice/tcf-canada/writing/3",
            },
        ],
    },
    {
        id: "speaking",
        title: "Expression Orale (EO)",
        faTitle: "مهارت مکالمه فرانسوی",
        subtitle: "3 tâches consécutives d'entretien",
        durationBadge: "12 min",
        totalTasks: "3 Tâches Orale",
        icon: Mic,
        tasks: [
            {
                code: "1",
                title: "Tâche 1 : Entretien dirigé",
                faTitle: "تسک ۱: مصاحبه هدایت‌شده بدون آمادگی",
                badge: "Tâche 1 sur 3",
                faBadge: "تسک ۱ از ۳",
                duration: "2 min • Sans préparation",
                description: "Présentation personnelle, parcours, goûts et projets de vie devant l'examinateur.",
                faDesc: "معرفی شخصی، سوابق تحصیلی و شغلی، علایق و اهداف زندگی در گفتگوی مستقیم با ممتحن (۲ دقیقه).",
                href: "/practice/tcf-canada/speaking/1",
            },
            {
                code: "2",
                title: "Tâche 2 : Exercice en interaction",
                faTitle: "تسک ۲: تعامل و پرسیدن سوال از ممتحن",
                badge: "Tâche 2 sur 3",
                faBadge: "تسک ۲ از ۳",
                duration: "5 min 30 s • dont 2 min prép",
                description: "Poser une dizaine de questions précises pour obtenir des informations sur une annonce.",
                faDesc: "پرسیدن حدود ۱۰ سوال متنوع بر اساس متن یک آگهی برای دریافت اطلاعات بیشتر (۲ دقیقه تفکر، ۳.۵ دقیقه پرسش).",
                href: "/practice/tcf-canada/speaking/2",
            },
            {
                code: "3",
                title: "Tâche 3 : Expression d'un point de vue",
                faTitle: "تسک ۳: بیان موضع و دفاع از دیدگاه شخصی",
                badge: "Tâche 3 sur 3",
                faBadge: "تسک ۳ از ۳",
                duration: "4 min 30 s • dont 1 min 30 prép",
                description: "Exprimer et défendre une opinion structurée et nuancée sur un thème de société.",
                faDesc: "ارائه دیدگاه منسجم، مستدل و ساختاریافته در مورد یک موضوع روز اجتماعی بدون قطع کلام (۴.۵ دقیقه).",
                href: "/practice/tcf-canada/speaking/3",
            },
        ],
    },
];

export default function TcfCanadaHubPage() {
    const { examMode } = usePlatform();
    const isSimulation = examMode === "simulation";
    const [activeSkill, setActiveSkill] = useState<"listening" | "reading" | "writing" | "speaking">("listening");

    const currentSection = TCF_SKILLS.find((s) => s.id === activeSkill) || TCF_SKILLS[0];

    return (
        <div className="space-y-6">
            {/* Personalized Study Planner Widget */}
            <StudyPaceWidget overrideExam="tcf-canada" />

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
                            onClick={() => setActiveSkill(skill.id)}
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
                    یک بخش را برای تمرین یا شرکت در شبیه‌ساز رسمی انتخاب کنید
                </span>
            </div>

            {/* 2. Consistent Uniform Task Grid */}
            <AutoGrid minItemWidth="280px" gap="3">
                {currentSection.tasks.map((task) => {
                    const taskKey = task.href.split("/").pop() || task.code;
                    const questionCount = getQuestionCountForTask("tcf", currentSection.id, taskKey);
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
                                href={task.href}
                                className="inline-flex items-center justify-center gap-1 px-3.5 py-2 min-h-[44px] text-xs font-bold transition rounded-xl touch-manipulation bg-[var(--theme-primary)] hover:opacity-90 text-white shadow-xs"
                            >
                                <span>Voir les exercices (مشاهده تمرین‌ها)</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>
                    </div>
                );})}
            </AutoGrid>
        </div>
    );
}
