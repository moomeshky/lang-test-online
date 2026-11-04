"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Headphones, BookOpen, PenTool, Mic, ChevronRight, Clock, Award, AlertTriangle } from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import ExamGuideModal from "@/components/common/ExamGuideModal";
import ExamModeSwitcher from "@/components/practice/ExamModeSwitcher";
import StudyPaceWidget from "@/src/components/dashboard/StudyPaceWidget";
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

            {/* Prominent Segmented Switcher at the top of the hub */}
            <ExamModeSwitcher isFrench />

            {/* Bannière d'introduction CCIP TEF Canada */}
            <div
                className={`transition-all duration-200 text-white shadow-md border ${
                    isSimulation
                        ? "bg-gradient-to-r from-[#0F2042] to-[#1A2E56] rounded-sm p-6 sm:p-8 border-red-500"
                        : "bg-gradient-to-r from-[#0F2042] to-[#203666] rounded-2xl p-6 sm:p-8 border-red-500/40"
                }`}
            >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="max-w-3xl space-y-3">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-600/20 border border-red-500/40 text-red-200 text-xs font-bold uppercase tracking-wider">
                            <Award className="w-3.5 h-3.5 text-red-400" />
                            <span>Test d'évaluation de français pour le Canada (CCIP)</span>
                        </div>
                        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5 flex-wrap">
                            <span>{isSimulation ? "Examen Blanc Officiel TEF Canada" : "Hub d'Entraînement TEF Canada"}</span>
                            <span className="text-base font-normal text-red-300" dir="rtl">
                                ({isSimulation ? "شبیه‌ساز رسمی تف کانادا" : "داشبورد تمرین تف کانادا"})
                            </span>
                        </h2>
                        <div className="space-y-1 text-sm text-slate-300 leading-relaxed">
                            {isSimulation ? (
                                <>
                                    <p className="font-medium">
                                        Épreuve officielle administrée selon les normes CCIP. Chronomètre strict, écoute unique et barème négatif actif (-1 pt si faux).
                                    </p>
                                    <p className="text-xs text-red-200" dir="rtl">
                                        شبیه‌ساز رسمی اتاق بازرگانی پاریس (CCIP) با زمان‌سنج بدون توقف، پخش تک‌باره صدا و احتساب نمره منفی (-۱ امتیاز به ازای هر پاسخ غلط).
                                    </p>
                                </>
                            ) : (
                                <>
                                    <p className="font-medium">
                                        Entraînement libre et auto-dirigé : réécoute audio, exercices pas-à-pas, conseils d'expression et grilles de points.
                                    </p>
                                    <p className="text-xs text-slate-300" dir="rtl">
                                        تمرین آزاد و خودخوان بدون نمره منفی، با امکان گوش دادن مجدد به فایل‌های صوتی و پاسخ‌های نمونه.
                                    </p>
                                </>
                            )}
                        </div>
                    </div>

                    <div className="shrink-0 self-start sm:self-auto">
                        <ExamGuideModal examKey="tef-canada" />
                    </div>
                </div>

                <div className="mt-6 pt-6 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                    <div>
                        <span className="text-slate-400 block">Organisme / برگزارکننده رسمی :</span>
                        <span className="font-bold text-white">CCI Paris Île-de-France</span>
                    </div>
                    <div>
                        <span className="text-slate-400 block">Seuil Express Entry / حداقل قبولی :</span>
                        <span className="font-bold text-red-300">NCLC 7 (B2)</span>
                    </div>
                    <div>
                        <span className="text-slate-400 block">Bonus maximal CRS / امتیاز حداکثری :</span>
                        <span className="font-bold text-emerald-400">NCLC 9 (C1)</span>
                    </div>
                    <div>
                        <span className="text-slate-400 block">Points négatifs / نمره منفی :</span>
                        <span className="font-bold text-amber-300">
                            {isSimulation ? "Oui (-1 pt si faux) / فعال" : "Désactivés en pratique / غیرفعال"}
                        </span>
                    </div>
                </div>
            </div>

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
                                    ? isSimulation
                                        ? "bg-[#0F2042] text-white shadow-md border border-red-500 scale-[1.01]"
                                        : "bg-white dark:bg-slate-900 text-red-700 dark:text-red-300 shadow-md border border-slate-200/80 dark:border-slate-700 scale-[1.01]"
                                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/40 dark:hover:bg-slate-700/50"
                            }`}
                        >
                            <div className="flex items-center gap-1.5">
                                <Icon className={`w-4 h-4 shrink-0 ${isActive ? (isSimulation ? "text-red-400" : "text-red-600") : "text-slate-400"}`} />
                                <span className="truncate">{labelFr}</span>
                            </div>
                            <span className="text-[11px] font-normal opacity-85 hidden sm:inline" dir="rtl">
                                ({skill.faTitle.split(" ")[0]})
                            </span>
                            <span
                                className={`text-[10px] font-mono font-normal px-1.5 py-0.5 rounded-md hidden lg:inline-block ${
                                    isActive
                                        ? isSimulation
                                            ? "bg-red-950/80 text-red-200"
                                            : "bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300"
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
                        Épreuve active :
                    </span>
                    <span className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                        {currentSection.title}
                    </span>
                    <span className="text-xs font-semibold text-red-600 dark:text-red-400" dir="rtl">
                        ({currentSection.faTitle})
                    </span>
                    <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                        {currentSection.totalTasks} • {currentSection.durationBadge}
                    </span>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400" dir="rtl">
                    یک بخش را برای تمرین یا ورود به آزمون شبیه‌ساز رسمی CCIP انتخاب کنید
                </span>
            </div>

            {/* 2. Consistent Uniform Task Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {currentSection.tasks.map((task) => {
                    const taskKey = task.href.split("/").pop() || task.code;
                    const questionCount = getQuestionCountForTask("tef", currentSection.id, taskKey);
                    return (
                    <div
                        key={task.code}
                        className={`min-h-[160px] flex flex-col justify-between border transition-all duration-200 ${
                            isSimulation
                                ? "bg-white border-slate-200 hover:border-red-600 rounded-sm p-4 shadow-2xs hover:shadow-md"
                                : "bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 hover:border-red-400 rounded-xl p-4 shadow-2xs hover:shadow-md"
                        }`}
                    >
                        <div>
                            {/* Card Top: Badges and Duration */}
                            <div className="flex items-center justify-between gap-2 mb-2">
                                <span
                                    className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded flex items-center gap-1.5 ${
                                        isSimulation
                                            ? "bg-slate-100 text-[#0F2042] border border-slate-200"
                                            : "bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-100 dark:border-red-900"
                                    }`}
                                >
                                    <span>{task.badge}</span>
                                    <span className="opacity-70 font-normal" dir="rtl">({task.faBadge})</span>
                                </span>
                                <div className="flex items-center gap-2">
                                    <span
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-50 dark:bg-red-950/70 text-red-700 dark:text-red-300 font-bold text-[11px] border border-red-100 dark:border-red-900"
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
                            <div className="text-xs font-semibold text-red-600 dark:text-red-400 mb-2 leading-relaxed" dir="rtl">
                                {task.faTitle}
                            </div>

                            {/* Card Descriptions (French official context + Persian practical guide) */}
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
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/80 text-red-800 dark:text-red-300 font-medium text-[11px] border border-red-200 dark:border-red-900 shadow-2xs"
                                dir="rtl"
                            >
                                <span className="font-mono font-bold text-red-700 dark:text-red-400">{questionCount}</span> تمرین در دسترس
                            </span>
                            <Link
                                href={task.href}
                                className={`inline-flex items-center justify-center gap-1 px-3.5 py-2 min-h-[44px] text-xs font-bold transition rounded-lg touch-manipulation ${
                                    isSimulation
                                        ? "bg-[#0F2042] hover:bg-red-700 text-white rounded-sm"
                                        : "bg-red-50 dark:bg-red-950/80 text-red-700 dark:text-red-300 hover:bg-red-600 hover:text-white"
                                }`}
                            >
                                <span>{isSimulation ? "Voir les épreuves (مشاهده سوالات)" : "Voir les exercices (مشاهده تمرین‌ها)"}</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>
                    </div>
                );})}
            </div>
        </div>
    );
}
