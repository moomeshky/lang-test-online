"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Headphones, BookOpen, PenTool, Mic, ChevronRight, Clock, Award, AlertTriangle } from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import StudyPaceWidget from "@/src/components/dashboard/StudyPaceWidget";
import AutoGrid from "@/components/common/AutoGrid";
import { getQuestionCountForTask } from "@/lib/questionsRepo";

interface TefTask {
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

interface TefSkillSection {
    id: "listening" | "reading" | "writing" | "speaking";
    title: string;
    faTitle: string;
    subtitle: string;
    durationBadge: string;
    totalTasks: string;
    icon: React.ComponentType<{ className?: string }>;
    tasks: TefTask[];
}

const TEF_SKILLS: TefSkillSection[] = [
    {
        id: "listening",
        title: "Compréhension Orale (CO)",
        faTitle: "درک شنیداری فرانسوی",
        subtitle: "60 questions • Barème négatif (-1 pt si faux)",
        durationBadge: "40 min",
        totalTasks: "3 Sections • 60 Questions",
        icon: Headphones,
        tasks: [
            {
                code: "co-secA",
                title: "Section A : Documents sonores très courts",
                faTitle: "بخش A: فایل‌های صوتی بسیار کوتاه روزمره",
                badge: "Section A",
                faBadge: "بخش A",
                duration: "10 min • 15 items",
                description: "Messages téléphoniques, alertes en gare, courts messages de la vie courante.",
                faDesc: "پیام‌های تلفنی کوتاه، اعلانات ایستگاه قطار و پیام‌های رادیویی روزمره (۱۵ سوال).",
                href: "/practice/tef-canada/listening/1",
            },
            {
                code: "co-secB",
                title: "Section B : Enquêtes et conversations de société",
                faTitle: "بخش B: نظرسنجی‌ها و مصاحبه‌های خیابانی",
                badge: "Section B",
                faBadge: "بخش B",
                duration: "15 min • 25 items",
                description: "Interviews de rue, micros-trottoirs et échanges dialogués sur des sujets d'intérêt public.",
                faDesc: "مصاحبه‌های میدانی خیابانی و مکالمات پیرامون موضوعات اجتماعی روز (۲۵ سوال).",
                href: "/practice/tef-canada/listening/2",
            },
            {
                code: "co-secC",
                title: "Section C : Émissions radiophoniques et débats",
                faTitle: "بخش C: برنامه‌های رادیویی و مباحث علمی",
                badge: "Section C",
                faBadge: "بخش C",
                duration: "15 min • 20 items",
                description: "Chroniques de vulgarisation, extraits de débats polémiques et analyses sociologiques.",
                faDesc: "برنامه‌های علمی رادیویی، بخش‌هایی از مناظره‌های جدی و تحلیل‌های جامعه‌شناسی (۲۰ سوال).",
                href: "/practice/tef-canada/listening/3",
            },
        ],
    },
    {
        id: "reading",
        title: "Compréhension Écrite (CE)",
        faTitle: "درک مطلب کتبی فرانسوی",
        subtitle: "50 questions • Barème négatif (-1 pt si faux)",
        durationBadge: "60 min",
        totalTasks: "3 Sections • 50 Questions",
        icon: BookOpen,
        tasks: [
            {
                code: "ce-secA",
                title: "Section A : Documents de la vie quotidienne",
                faTitle: "بخش A: متون و آگهی‌های کوتاه زندگی روزمره",
                badge: "Section A",
                faBadge: "بخش A",
                duration: "15 min • 20 items",
                description: "Petites annonces, notes informatives, dépliants et extraits simples de faits divers.",
                faDesc: "آگهی‌های کوتاه، یادداشت‌های اداری، بروشورهای خدماتی و حوادث روزمره (۲۰ سوال).",
                href: "/practice/tef-canada/reading/1",
            },
            {
                code: "ce-secB",
                title: "Section B : Articles informatifs et chroniques",
                faTitle: "بخش B: مقالات خبری و گزارش‌های تحلیلی",
                badge: "Section B",
                faBadge: "بخش B",
                duration: "25 min • 20 items",
                description: "Articles de journaux d'envergure, portraits de personnalités et reportages de fond.",
                faDesc: "مقالات روزنامه‌های معتبر فرانسوی، بیوگرافی شخصیت‌ها و گزارش‌های تحقیقی (۲۰ سوال).",
                href: "/practice/tef-canada/reading/2",
            },
            {
                code: "ce-secC",
                title: "Section C : Reconstitution de texte logique",
                faTitle: "بخش C: بازسازی منطقی متن و جملات زائد",
                badge: "Section C",
                faBadge: "بخش C",
                duration: "20 min • 10 items",
                description: "Reconstituer l'enchaînement logique d'un texte découpé et identifier les phrases parasites.",
                faDesc: "مرتب‌سازی بخش‌های به هم ریخته یک مقاله به ترتیب منطقی و تشخیص جملات نامربوط (۱۰ سوال).",
                href: "/practice/tef-canada/reading/3",
            },
        ],
    },
    {
        id: "writing",
        title: "Expression Écrite (EE)",
        faTitle: "مهارت نگارش فرانسوی",
        subtitle: "2 sujets obligatoires de rédaction",
        durationBadge: "60 min",
        totalTasks: "2 Sections Rédaction",
        icon: PenTool,
        tasks: [
            {
                code: "1",
                title: "Section A : Suite d'un fait divers journalistique",
                faTitle: "بخش A: تکمیل گزارش حادثه روزنامه‌ای",
                badge: "80 mots min",
                faBadge: "حداقل ۸۰ کلمه",
                duration: "20 min • 80 mots min",
                description: "Poursuivre la narration d'un article de presse au passé avec chronologie et réalisme.",
                faDesc: "ادامه دادن روایت یک خبر حادثه روزنامه‌ای به زمان گذشته با سیر منطقی و خلاقانه (حداقل ۸۰ کلمه).",
                href: "/practice/tef-canada/writing/1",
            },
            {
                code: "2",
                title: "Section B : Lettre d'opinion argumentée",
                faTitle: "بخش B: نامه استدلالی و متقاعدکننده به سردبیر",
                badge: "200 mots min",
                faBadge: "حداقل ۲۰۰ کلمه",
                duration: "40 min • 200 mots min",
                description: "Rédiger un plaidoyer persuasif adressé à la rédaction du journal pour défendre une cause citoyenne.",
                faDesc: "نگارش یک نامه اعتراضی یا متقاعدکننده خطاب به سردبیر روزنامه در دفاع از یک ایده (حداقل ۲۰۰ کلمه).",
                href: "/practice/tef-canada/writing/2",
            },
        ],
    },
    {
        id: "speaking",
        title: "Expression Orale (EO)",
        faTitle: "مهارت مکالمه فرانسوی",
        subtitle: "2 jeux de rôle avec l'examinateur",
        durationBadge: "15 min",
        totalTasks: "2 Sections Orale",
        icon: Mic,
        tasks: [
            {
                code: "1",
                title: "Section A : Prise d'informations",
                faTitle: "بخش A: کسب اطلاعات و پرسیدن حداقل ۱۰ سوال",
                badge: "10 questions min",
                faBadge: "حداقل ۱۰ سوال",
                duration: "5 min • Entretien direct",
                description: "Poser au moins 10 questions précises et variées pour recueillir des informations sur une annonce.",
                faDesc: "ایفای نقش متقاضی و پرسیدن حداقل ۱۰ سوال ساختاریافته و گوناگون از ممتحن در مورد یک آگهی (۵ دقیقه).",
                href: "/practice/tef-canada/speaking/1",
            },
            {
                code: "2",
                title: "Section B : Persuasion et argumentation",
                faTitle: "بخش B: متقاعد کردن دوست مردد و رفع مخالفت‌ها",
                badge: "Plaidoyer",
                faBadge: "ایفای نقش استدلالی",
                duration: "10 min • Jeu de rôle",
                description: "Présenter une opportunité à un ami hésitant et réfuter ses objections avec courtoisie et persévérance.",
                faDesc: "معرفی یک پیشنهاد جذاب به دوست مردد خود و پاسخ محترمانه و قاطعانه به تمام بهانه‌های او (۱۰ دقیقه).",
                href: "/practice/tef-canada/speaking/2",
            },
        ],
    },
];

export default function TefCanadaHubPage() {
    const { examMode } = usePlatform();
    const isSimulation = examMode === "simulation";
    const [activeSkill, setActiveSkill] = useState<"listening" | "reading" | "writing" | "speaking">("listening");

    const currentSection = TEF_SKILLS.find((s) => s.id === activeSkill) || TEF_SKILLS[0];

    return (
        <div className="space-y-6">
            {/* Personalized Study Planner Widget */}
            <StudyPaceWidget overrideExam="tef-canada" />

            {/* 1. Sleek Segmented Tab Bar for the 4 Skills */}
            <div className="bg-slate-100 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 grid grid-cols-2 sm:grid-cols-4 gap-1.5 select-none">
                {TEF_SKILLS.map((skill) => {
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
                    یک بخش را برای تمرین یا ورود به آزمون شبیه‌ساز رسمی CCIP انتخاب کنید
                </span>
            </div>

            {/* 2. Consistent Uniform Task Grid */}
            <AutoGrid minItemWidth="280px" gap="3">
                {currentSection.tasks.map((task) => {
                    const taskKey = task.href.split("/").pop() || task.code;
                    const questionCount = getQuestionCountForTask("tef", currentSection.id, taskKey);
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
