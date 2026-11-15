"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
    Headphones,
    BookOpen,
    PenTool,
    Mic,
    ChevronRight,
    Clock,
    ShieldAlert,
    Sparkles,
} from "lucide-react";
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
        subtitle: "40 questions QCM • 40 min • Sans points négatifs (+1 pt / 0 pt)",
        durationBadge: "40 min",
        totalTasks: "3 Sections • 40 Questions QCM",
        icon: Headphones,
        tasks: [
            {
                code: "co-sec1",
                title: "Section 1 : Dialogues illustrés, Messages vocaux & Annonces",
                faTitle: "بخش ۱: مکالمات تصویری، پیام‌های تلفنی و اطلاعیه‌های عمومی (A2–B1)",
                badge: "Questions 1 à 14",
                faBadge: "سوالات ۱ تا ۱۴",
                duration: "12 min • 14 QCM",
                description:
                    "Conversations quotidiennes associées à des images, messages sur répondeur téléphonique et annonces dans les lieux publics (écoute unique).",
                faDesc:
                    "تشخیص تصویر مرتبط با دیالوگ‌های روزمره، پیام‌های منشی تلفنی (پزشکی، اداری، خدماتی) و اطلاعیه‌های فرودگاه یا ایستگاه قطار (۱۴ سوال).",
                href: "/practice/tef-canada/listening/1",
            },
            {
                code: "co-sec2",
                title: "Section 2 : Sondages radio, Micro-trottoirs & Chroniques",
                faTitle: "بخش ۲: نظرسنجی‌های خیابانی (Micro-trottoir) و برنامه‌های رادیویی (B1–B2)",
                badge: "Questions 15 à 28",
                faBadge: "سوالات ۱۵ تا ۲۸",
                duration: "14 min • 14 QCM",
                description:
                    "Micro-trottoirs exprimant des opinions citoyennes (favorable, opposé, hésitant) et chroniques radiophoniques pratiques.",
                faDesc:
                    "نظرسنجی از شهروندان درباره موضوعات اجتماعی روز (تشخیص موافقت، مخالفت یا تردید گویندگان) و ستون‌های مشاوره‌ای رادیو (۱۴ سوال).",
                href: "/practice/tef-canada/listening/2",
            },
            {
                code: "co-sec3",
                title: "Section 3 : Interviews approfondies, Reportages & Phrases rapides",
                faTitle: "بخش ۳: مصاحبه‌های تحلیلی، گزارش‌های تخصصی و جملات سریع (B2–C1)",
                badge: "Questions 29 à 40",
                faBadge: "سوالات ۲۹ تا ۴۰",
                duration: "14 min • 12 QCM",
                description:
                    "Entretiens longs avec des experts, reportages d'actualité et identification de nuances phonétiques et lexicales à débit soutenu.",
                faDesc:
                    "مصاحبه‌های تحلیلی بلند با کارشناسان اقتصادی، علمی و فرهنگی به همراه بخش تشخیص دقیق ظرافت‌های آوایی و معنایی (۱۲ سوال).",
                href: "/practice/tef-canada/listening/3",
            },
        ],
    },
    {
        id: "reading",
        title: "Compréhension Écrite (CE)",
        faTitle: "درک مطلب کتبی فرانسوی",
        subtitle: "40 questions QCM • 60 min • Sans points négatifs (+1 pt / 0 pt)",
        durationBadge: "60 min",
        totalTasks: "3 Sections • 40 Questions QCM",
        icon: BookOpen,
        tasks: [
            {
                code: "ce-sec1",
                title: "Section 1 : Documents quotidiens & Lecture rapide de graphiques",
                faTitle: "بخش ۱: اسناد روزمره، اطلاعیه‌ها و خوانش سریع جدول‌ها (A2–B1)",
                badge: "12 Questions QCM",
                faBadge: "۱۲ سوال (۷ سند + ۵ گراف)",
                duration: "15 min • 12 QCM",
                description:
                    "Compréhension de documents de la vie courante (enseignes, courriels, règlements, petites annonces) et lecture rapide de tableaux/graphiques.",
                faDesc:
                    "درک سریع تابلوها، آگهی‌ها، ایمیل‌ها و بروشورهای شهری (۷ سوال) به همراه استخراج سریع اطلاعات از جداول آماری و فهرست‌ها (۵ سوال).",
                href: "/practice/tef-canada/reading/1",
            },
            {
                code: "ce-sec2",
                title: "Section 2 : Phrases lacunaires & Textes à trous",
                faTitle: "بخش ۲: تکمیل جملات و متون ناقص واژگانی و ساختاری (B1–B2)",
                badge: "10 Questions QCM",
                faBadge: "۱۰ سوال جاخالی",
                duration: "15 min • 10 QCM",
                description:
                    "Choisir le terme ou le connecteur logique exact pour compléter des phrases lacunaires et reconstituer la cohérence de textes à trous.",
                faDesc:
                    "انتخاب دقیق‌ترین واژه، اصطلاح یا حرف ربط منطقی در بافت جمله و تکمیل پاراگراف‌های ناقص با تمرکز بر ظرافت‌های معنایی (۱۰ سوال).",
                href: "/practice/tef-canada/reading/2",
            },
            {
                code: "ce-sec3",
                title: "Section 3 : Documents administratifs/pro & Articles de presse",
                faTitle: "بخش ۳: متون اداری، حرفه‌ای و مقالات تحلیلی مطبوعات (B2–C1)",
                badge: "18 Questions QCM",
                faBadge: "۱۸ سوال (۱۰ اداری + ۸ مطبوعاتی)",
                duration: "30 min • 18 QCM",
                description:
                    "Analyse de notes de service, contrats, rapports professionnels et éditoriaux de presse complexes exprimant des points de vue nuancés.",
                faDesc:
                    "تحلیل بخشنامه‌های اداری، نامه‌های رسمی شرکتی و قراردادها (۱۰ سوال) و درک عمیق مقالات و سرمقاله‌های تحلیلی روزنامه‌ها (۸ سوال).",
                href: "/practice/tef-canada/reading/3",
            },
        ],
    },
    {
        id: "writing",
        title: "Expression Écrite (EE)",
        faTitle: "مهارت نگارش فرانسوی",
        subtitle: "2 sections obligatoires • 60 min au total (Échelle 0–699 pts)",
        durationBadge: "60 min",
        totalTasks: "2 Sections Rédaction",
        icon: PenTool,
        tasks: [
            {
                code: "1",
                title: "Section A : Suite d'un fait divers journalistique",
                faTitle: "بخش A: ادامه و تکمیل گزارش خبری حادثه (Fait divers)",
                badge: "80 mots min",
                faBadge: "حداقل ۸۰ کلمه",
                duration: "25 min • ≥ 80 mots",
                description:
                    "Poursuivre le début d'un article de presse (rubrique faits divers) au passé, à la 3e personne, en ajoutant des péripéties, un témoignage et le dénouement.",
                faDesc:
                    "ادامه دادن چند خط ابتدایی یک خبر حادثه با رعایت سبک روزنامه‌نگاری، زمان‌های گذشته (Passé composé, Imparfait, Plus-que-parfait)، ساختار مجهول و نقل قول شاهد عینی (توصیه: ۲۵ دقیقه، حداقل ۸۰ کلمه).",
                href: "/practice/tef-canada/writing/1",
            },
            {
                code: "2",
                title: "Section B : Lettre d'argumentation au rédacteur en chef",
                faTitle: "بخش B: نامه استدلالی به سردبیر روزنامه (Argumentation)",
                badge: "200 mots min",
                faBadge: "حداقل ۲۰۰ کلمه",
                duration: "35 min • ≥ 200 mots",
                description:
                    "Écrire une lettre formelle au rédacteur en chef en réaction à une phrase extraite d'un journal : développer au moins 3 arguments illustrés d'exemples.",
                faDesc:
                    "نگارش نامه رسمی به سردبیر در واکنش به یک گزاره اجتماعی: بازنویسی موضوع، ارائه حداقل ۳ استدلال منسجم همراه با مثال‌های ملموس، حروف ربط سطح بالا و جمع‌بندی (توصیه: ۳۵ دقیقه، حداقل ۲۰۰ کلمه).",
                href: "/practice/tef-canada/writing/2",
            },
        ],
    },
    {
        id: "speaking",
        title: "Expression Orale (EO)",
        faTitle: "مهارت مکالمه فرانسوی",
        subtitle: "2 sections en face-à-face avec un examinateur • 15 min au total",
        durationBadge: "15 min",
        totalTasks: "2 Sections Orale",
        icon: Mic,
        tasks: [
            {
                code: "1",
                title: "Section A : Obtenir des renseignements (Formel — « Vous »)",
                faTitle: "بخش A: کسب اطلاعات تلفنی از روی آگهی و پرسیدن حدود ۱۰ سوال",
                badge: "1m prép + 5m",
                faBadge: "۱ دقیقه آمادگی + ۵ دقیقه",
                duration: "1 min prép + 5 min • Vouvoiement",
                description:
                    "Vous avez lu une petite annonce. Après 1 minute de préparation, vous appelez pour poser une dizaine de questions variées et précises en vouvoyant l'examinateur.",
                faDesc:
                    "۱ دقیقه مطالعه آگهی و ۵ دقیقه مکالمه رسمی با ضمیر «Vous» برای پرسیدن حدود ۱۰ سوال متنوع و طبیعی درباره جزئیات آگهی (شرایط، قیمت، ساعات، مکان و...).",
                href: "/practice/tef-canada/speaking/1",
            },
            {
                code: "2",
                title: "Section B : Convaincre et argumenter (Informel — « Tu »)",
                faTitle: "بخش B: متقاعد کردن دوست مردد و پاسخ به مخالفت‌های او",
                badge: "1m prép + 10m",
                faBadge: "۱ دقیقه آمادگی + ۱۰ دقیقه",
                duration: "1 min prép + 10 min • Tutoiement",
                description:
                    "Après 1 minute de préparation sur un document publicitaire, vous présentez le sujet à un ami (l'examinateur) et tentez de le convaincre en réfutant ses objections.",
                faDesc:
                    "۱ دقیقه آمادگی روی بروشور/آگهی و ۱۰ دقیقه مکالمه صمیمانه با ضمیر «Tu» برای ترغیب و متقاعد کردن دوست مردد و رد کردن منطقی بهانه‌ها و مخالفت‌های ممتحن.",
                href: "/practice/tef-canada/speaking/2",
            },
        ],
    },
];

function TefCanadaHubContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { examMode, setExamMode, setPracticeMode, setActiveExam } = usePlatform();

    const urlSkill = searchParams?.get("skill") as "listening" | "reading" | "writing" | "speaking" | null;
    const urlMode = searchParams?.get("mode");

    const [activeSkill, setActiveSkill] = useState<"listening" | "reading" | "writing" | "speaking">(
        urlSkill && ["listening", "reading", "writing", "speaking"].includes(urlSkill) ? urlSkill : "listening"
    );

    useEffect(() => {
        setActiveExam("TEF");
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
        router.replace(`/practice/tef-canada?${params.toString()}`, { scroll: false });
    };

    const handleSelectSkill = (skillId: "listening" | "reading" | "writing" | "speaking") => {
        setActiveSkill(skillId);
        const params = new URLSearchParams(searchParams?.toString() || "");
        params.set("skill", skillId);
        params.set("mode", modeQueryValue);
        router.replace(`/practice/tef-canada?${params.toString()}`, { scroll: false });
    };

    const currentSection = TEF_SKILLS.find((s) => s.id === activeSkill) || TEF_SKILLS[0];

    return (
        <div className="space-y-6">
            {/* Personalized Study Planner Widget */}
            <StudyPaceWidget overrideExam="tef-canada" />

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
                                    مود شبیه‌ساز رسمی آزمون (Mode Examen Officiel CCI Paris)
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold bg-indigo-600 text-white shadow-xs">
                                    <Sparkles className="w-3.5 h-3.5" />
                                    مود تمرینی آزاد و آموزشی (Mode Entraînement Libre)
                                </span>
                            )}
                            <span className="text-xs font-mono text-[var(--text-muted)]" dir="ltr">
                                CCI Paris Île-de-France • TEF Canada (IRCC • 0–699 pts • Sans points négatifs)
                            </span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                            {isSimulation
                                ? "شرایط دقیق آزمون رسمی TEF Canada (فرمت جدید CCI Paris): تایمر شمارش معکوس بدون توقف، ۴۰ سوال شنیداری در ۴۰ دقیقه با پخش فقط یک‌بار فایل صوتی بدون نمایش متن، ۴۰ سوال خواندن در ۶۰ دقیقه بدون نمره منفی، زمان‌بندی رسمی مصاحبه شفاهی (۱ دقیقه آمادگی الزامی + ۵ دقیقه بخش A / ۱۰ دقیقه بخش B) و قفل بودن کپی/پیست و راهنماها در بخش نگارش."
                                : "محیط کاملاً منعطف برای یادگیری عمیق: امکان توقف/ریست تایمر یا رد کردن زمان آمادگی ۶۰ ثانیه‌ای در اسپیکینگ، پخش نامحدود فایل‌های صوتی با تنظیم سرعت و مشاهده متن مکالمه در هر لحظه، شابلون‌های سطح NCLC 9+ (فرم رسمی Vous در بخش A و فرم صمیمی Tu در بخش B)، پاسخ‌ها و اعتراض‌های نمونه ممتحن، بررسی تکی سوالات و حالت Ghost Writing."}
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
                    {currentSection.subtitle}
                </span>
            </div>

            {/* 2. Consistent Uniform Task Grid */}
            <AutoGrid minItemWidth="280px" gap="3">
                {currentSection.tasks.map((task) => {
                    const taskKey = task.href.split("/").pop() || task.code;
                    const questionCount = getQuestionCountForTask("tef", currentSection.id, taskKey);
                    const targetHref = `${task.href}?mode=${modeQueryValue}`;
                    return (
                        <div
                            key={task.code}
                            className="ui-card !p-4 min-h-[160px] flex flex-col justify-between hover:border-[var(--theme-accent)] transition-all duration-200"
                        >
                            <div>
                                {/* Card Top: Badges and Duration */}
                                <div className="flex items-center justify-between gap-2 mb-2">
                                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded flex items-center gap-1.5 bg-[var(--theme-surface)] text-[var(--theme-primary)] border border-[var(--theme-accent)]/20">
                                        <span>{task.badge}</span>
                                        <span className="opacity-70 font-normal" dir="rtl">
                                            ({task.faBadge})
                                        </span>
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
                                <div
                                    className="text-xs font-semibold text-[var(--theme-primary)] mb-2 leading-relaxed"
                                    dir="rtl"
                                >
                                    {task.faTitle}
                                </div>

                                {/* Card Descriptions (French official context + Persian practical guide) */}
                                <p className="text-xs text-[var(--text-muted)] line-clamp-2 leading-relaxed mb-1">
                                    {task.description}
                                </p>
                                <p
                                    className="text-[11px] text-[var(--text-muted)] opacity-85 line-clamp-2 leading-relaxed"
                                    dir="rtl"
                                >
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
                                    href={targetHref}
                                    className={`inline-flex items-center justify-center gap-1 px-3.5 py-2 min-h-[44px] text-xs font-bold transition rounded-xl touch-manipulation text-white shadow-xs ${
                                        isSimulation
                                            ? "bg-rose-600 hover:bg-rose-500"
                                            : "bg-[var(--theme-primary)] hover:opacity-90"
                                    }`}
                                >
                                    <span>
                                        {isSimulation
                                            ? "Lancer la simulation (شبیه‌ساز رسمی)"
                                            : "Voir les exercices (تمرین آزاد)"}
                                    </span>
                                    <ChevronRight className="w-3.5 h-3.5" />
                                </Link>
                            </div>
                        </div>
                    );
                })}
            </AutoGrid>
        </div>
    );
}

export default function TefCanadaHubPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Chargement du hub TEF Canada...</div>}>
            <TefCanadaHubContent />
        </Suspense>
    );
}
