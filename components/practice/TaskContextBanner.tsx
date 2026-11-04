"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, BookOpen, ChevronRight } from "lucide-react";
import { parseExamKeyFromPath } from "@/components/TopNav";
import { usePlatform } from "@/components/PlatformContext";
import PteMockBanner from "@/components/practice/PteMockBanner";
import type { ExamKey } from "@/lib/questionsRepo";

// Branding & theme definitions for each exam
interface ExamIdentityConfig {
    name: string;
    faName: string;
    icon: string;
    borderClass: string;
    textAccentClass: string;
    badgeBgClass: string;
    hubHref: string;
}

const EXAM_CONFIGS: Record<ExamKey, ExamIdentityConfig> = {
    celpip: {
        name: "CELPIP General",
        faName: "سلپیپ جنرال",
        icon: "🍁",
        borderClass: "border-red-500/40 dark:border-red-500/30",
        textAccentClass: "text-[#1A365D] dark:text-red-300",
        badgeBgClass: "bg-[#1A365D] text-white",
        hubHref: "/practice/celpip",
    },
    pte: {
        name: "PTE Core™",
        faName: "پی‌تی‌ای کور",
        icon: "🎯",
        borderClass: "border-[#005A70]/40 dark:border-teal-500/30",
        textAccentClass: "text-[#005A70] dark:text-teal-300",
        badgeBgClass: "bg-[#005A70] text-white",
        hubHref: "/practice/pte-core",
    },
    tcf: {
        name: "TCF Canada",
        faName: "تی‌سی‌اف کانادا",
        icon: "🇫🇷",
        borderClass: "border-blue-500/40 dark:border-blue-400/30",
        textAccentClass: "text-[#1B365D] dark:text-blue-300",
        badgeBgClass: "bg-[#1B365D] text-[#E5B842]",
        hubHref: "/practice/tcf-canada",
    },
    tef: {
        name: "TEF Canada",
        faName: "تف کانادا",
        icon: "🔴",
        borderClass: "border-red-600/40 dark:border-red-500/30",
        textAccentClass: "text-[#0F2042] dark:text-red-400",
        badgeBgClass: "bg-[#0F2042] text-red-200",
        hubHref: "/practice/tef-canada",
    },
};

// Skill title translations
const SKILL_NAMES: Record<string, { en: string; fa: string }> = {
    speaking: { en: "Speaking", fa: "گفتاری" },
    writing: { en: "Writing", fa: "نگارش" },
    reading: { en: "Reading", fa: "درک مطلب" },
    listening: { en: "Listening", fa: "شنیداری" },
};

// Known task names lookup
const TASK_NAME_MAP: Record<string, string> = {
    // CELPIP Speaking
    "celpip-speaking-1": "Giving Advice (مشاوره به دوست)",
    "celpip-speaking-2": "Personal Experience (تجربه شخصی)",
    "celpip-speaking-3": "Describing a Scene (توصیف صحنه)",
    "celpip-speaking-4": "Making Predictions (پیش‌بینی آینده)",
    "celpip-speaking-5": "Comparing & Persuading (مقایسه و متقاعدسازی)",
    "celpip-speaking-6": "Difficult Situation (موقعیت دشوار)",
    "celpip-speaking-7": "Expressing Opinions (بیان نظر)",
    "celpip-speaking-8": "Unusual Situation (موقعیت عجیب)",

    // CELPIP Writing
    "celpip-writing-1": "Writing an Email (نگارش ایمیل)",
    "celpip-writing-2": "Responding to Survey (پاسخ به نظرسنجی)",

    // PTE Core Speaking
    "pte-speaking-read_aloud": "Read Aloud (روخوانی متن)",
    "pte-speaking-repeat_sentence": "Repeat Sentence (تکرار جمله)",
    "pte-speaking-describe_image": "Describe Image (توصیف تصویر)",
    "pte-speaking-respond_situation": "Respond to a Situation (پاسخ به موقعیت)",
    "pte-speaking-answer_short_question": "Answer Short Question (پاسخ کوتاه)",

    // PTE Core Writing
    "pte-writing-summarize_written_text": "Summarize Written Text (خلاصه‌سازی متن)",
    "pte-writing-write_email": "Write Email (نگارش ایمیل)",

    // PTE Core Reading & Listening codes
    "pte-reading-fib_rw": "Reading & Writing FIB (جاهای خالی کشویی)",
    "pte-reading-mcm_r": "Multiple Choice, Multiple (چندگزینه‌ای منفی‌دار)",
    "pte-reading-reorder": "Re-order Paragraphs (مرتب‌سازی متن)",
    "pte-reading-fib_r": "Reading FIB (پر کردن جای خالی)",
    "pte-reading-mcs_r": "Multiple Choice, Single (چندگزینه‌ای)",
    "pte-listening-sst": "Summarize Spoken Text (خلاصه شنیداری)",
    "pte-listening-mcm_l": "Multiple Choice, Multiple (چندگزینه‌ای شنیداری)",
    "pte-listening-fib_l": "Fill in the Blanks (جاهای خالی شنیداری)",
    "pte-listening-hiw": "Highlight Incorrect Words (کلمات مغایر)",
    "pte-listening-wfd": "Write from Dictation (املا از فایل صوتی)",

    // TCF Canada
    "tcf-listening-1": "Niveau A1/A2 : Situations quotidiennes (سطح پایه)",
    "tcf-listening-2": "Niveau B1/B2 : Émissions et débats (سطح متوسط)",
    "tcf-listening-3": "Niveau C1/C2 : Conférences complexes (سطح پیشرفته)",
    "tcf-reading-1": "Niveau A1/A2 : Messages et annonces (سطح پایه)",
    "tcf-reading-2": "Niveau B1/B2 : Articles de presse (سطح متوسط)",
    "tcf-reading-3": "Niveau C1/C2 : Analyses critiques (سطح پیشرفته)",
    "tcf-writing-1": "Tâche 1 : Message court ou invitation (پیام کوتاه)",
    "tcf-writing-2": "Tâche 2 : Article ou récit d'expérience (روایت تجربه)",
    "tcf-writing-3": "Tâche 3 : Deux avis comparés et opinion (دیدگاه مستدل)",
    "tcf-speaking-1": "Tâche 1 : Entretien dirigé (مصاحبه هدایت‌شده)",
    "tcf-speaking-2": "Tâche 2 : Exercice en interaction (طرح سوال)",
    "tcf-speaking-3": "Tâche 3 : Expression d'un point de vue (دفاع از موضع)",

    // TEF Canada
    "tef-listening-1": "Section A : Documents sonores courts (فایل‌های کوتاه)",
    "tef-listening-2": "Section B : Enquêtes et conversations (نظرسنجی و مصاحبه)",
    "tef-listening-3": "Section C : Émissions et débats (مباحث علمی)",
    "tef-reading-1": "Section A : Documents du quotidien (متون روزمره)",
    "tef-reading-2": "Section B : Articles informatifs (مقالات خبری)",
    "tef-reading-3": "Section C : Reconstitution logique (بازسازی منطقی)",
    "tef-writing-1": "Section A : Suite d'un fait divers (تکمیل خبر حادثه)",
    "tef-writing-2": "Section B : Lettre d'opinion argumentée (نامه به سردبیر)",
    "tef-speaking-1": "Section A : Prise d'informations (کسب اطلاعات)",
    "tef-speaking-2": "Section B : Persuasion et argumentation (متقاعدسازی دوست)",
};

interface TaskContextBannerProps {
    defaultExamKey?: string;
    skill?: string;
    taskTitle?: string;
}

function TaskContextBannerInner({
    defaultExamKey,
    skill: explicitSkill,
    taskTitle: explicitTaskTitle,
}: TaskContextBannerProps) {
    const pathname = usePathname();

    // Determine normalized exam key
    let resolvedExamKey: ExamKey = "celpip";
    const pathKey = parseExamKeyFromPath(pathname);
    if (pathKey) {
        resolvedExamKey = pathKey;
    } else if (defaultExamKey) {
        const d = defaultExamKey.toLowerCase();
        if (d.includes("celpip")) resolvedExamKey = "celpip";
        else if (d.includes("pte")) resolvedExamKey = "pte";
        else if (d.includes("tcf")) resolvedExamKey = "tcf";
        else if (d.includes("tef")) resolvedExamKey = "tef";
    }

    // Determine if we are on a task execution page
    // Patterns:
    // /practice/[exam]/[skill]/[taskId]
    // /practice/celpip/speaking/1
    // /practice/pte-core/speaking/read_aloud
    // /practice/tcf-canada/writing/1
    // /practice/tef-canada/speaking/2
    const taskMatch = pathname.match(
        /\/(speaking|writing|reading|listening)\/([^/?#]+)/i
    );

    // If we're on a root hub (e.g. /practice/celpip, /practice/pte-core), do not show task banner
    if (!taskMatch && !explicitSkill) {
        return null;
    }

    const detectedSkill = (explicitSkill || (taskMatch ? taskMatch[1] : "")).toLowerCase();
    const detectedTaskId = taskMatch ? decodeURIComponent(taskMatch[2]) : "";

    const examConfig = EXAM_CONFIGS[resolvedExamKey] || EXAM_CONFIGS.celpip;
    const skillMeta = SKILL_NAMES[detectedSkill] || {
        en: detectedSkill.charAt(0).toUpperCase() + detectedSkill.slice(1),
        fa: detectedSkill,
    };

    // Lookup task name or format a clean fallback
    const lookupKey = `${resolvedExamKey}-${detectedSkill}-${detectedTaskId}`;
    const taskName =
        explicitTaskTitle ||
        TASK_NAME_MAP[lookupKey] ||
        (detectedTaskId ? `تسک ${detectedTaskId}` : "جلسه تمرین");

    const { examMode } = usePlatform();

    if (resolvedExamKey === "pte" && examMode === "simulation") {
        return (
            <div className="mb-4 w-full select-none">
                <PteMockBanner />
            </div>
        );
    }

    return (
        <div className="mb-4 w-full select-none" dir="rtl">
            <div
                className={`flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2 rounded-xl border bg-white/95 dark:bg-slate-900/90 shadow-2xs backdrop-blur-xs text-xs transition ${examConfig.borderClass}`}
            >
                {/* Single-line Context Header */}
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className="inline-flex items-center gap-1.5 font-bold shrink-0">
                        <span className="text-sm">{examConfig.icon}</span>
                        <span className="text-slate-400 dark:text-slate-500 font-normal">
                            آزمون انتخابی:
                        </span>
                        <span className={`font-extrabold ${examConfig.textAccentClass}`}>
                            {examConfig.name}
                        </span>
                    </span>

                    <span className="text-slate-300 dark:text-slate-700 shrink-0">•</span>

                    <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 shrink-0">
                        <span className="text-slate-400 dark:text-slate-500 font-normal">
                            مهارت:
                        </span>
                        <span className="font-bold">
                            {skillMeta.fa} <span className="text-[11px] font-normal text-slate-400">({skillMeta.en})</span>
                        </span>
                    </span>

                    <span className="text-slate-300 dark:text-slate-700 shrink-0">•</span>

                    <span className="inline-flex items-center gap-1 text-slate-800 dark:text-slate-100 font-medium truncate">
                        <span className="text-slate-400 dark:text-slate-500 font-normal shrink-0">
                            تسک:
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white truncate">
                            {taskName}
                        </span>
                    </span>
                </div>

                {/* Subtle Return Link */}
                <Link
                    href={examConfig.hubHref}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition shrink-0 ms-auto"
                >
                    <span>داشبورد {examConfig.faName}</span>
                    <ArrowLeft className="w-3 h-3 rotate-180" />
                </Link>
            </div>
        </div>
    );
}

export default function TaskContextBanner(props: TaskContextBannerProps) {
    return (
        <Suspense fallback={null}>
            <TaskContextBannerInner {...props} />
        </Suspense>
    );
}
