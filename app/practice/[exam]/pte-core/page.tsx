"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Mic,
  PenTool,
  BookOpen,
  Headphones,
  ChevronRight,
  Clock,
} from "lucide-react";
import StudyPaceWidget from "@/src/components/dashboard/StudyPaceWidget";
import AutoGrid from "@/components/common/AutoGrid";
import { getQuestionCountForTask } from "@/lib/questionsRepo";

const PTE_ACRONYMS: Record<string, string> = {
  read_aloud: "RA",
  repeat_sentence: "RS",
  describe_image: "DI",
  respond_situation: "RTS",
  answer_short_question: "ASQ",
  summarize_written_text: "SWT",
  write_email: "WE",
  fib_rw: "FIB-RW",
  mcm_r: "MCM-R",
  reorder: "RO",
  fib_r: "FIB-R",
  mcs_r: "MCS-R",
  sst: "SST",
  mcm_l: "MCM-L",
  fib_l: "FIB-L",
  hiw: "HIW",
  wfd: "WFD",
};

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
        description:
          "Read a short academic or workplace passage aloud naturally with proper pronunciation and oral fluency.",
        faDesc:
          "روخوانی متن کوتاه با تلفظ صحیح، تکیه صوتی مناسب و روانی کلام طبیعی (۶ الی ۷ آیتم).",
        href: "/practice/pte-core/speaking/read_aloud",
      },
      {
        code: "repeat_sentence",
        name: "Repeat Sentence",
        faName: "تکرار جمله بلافاصله پس از شنیدن",
        badge: "High Weight",
        faBadge: "ضریب نمره بسیار بالا",
        duration: "15s • 10–12 items",
        description:
          "Listen to a 3–9 second recording and repeat the exact sentence with matching rhythm and intonation.",
        faDesc:
          "شنیدن فایل صوتی ۳ تا ۹ ثانیه‌ای و تکرار کلمه‌به‌کلمه جمله با همان لحن و ریتم (۱۰ تا ۱۲ آیتم).",
        href: "/practice/pte-core/speaking/repeat_sentence",
      },
      {
        code: "describe_image",
        name: "Describe Image",
        faName: "توصیف نمودار یا چارت تصویری",
        badge: "Speaking",
        faBadge: "مهارت گفتاری",
        duration: "40s • 3–4 items",
        description:
          "Analyze a chart, graph, map, or process illustration and describe its key trends within 40 seconds.",
        faDesc:
          "تحلیل نمودار ستونی، خطی، نقشه یا چرخه و بیان روندهای اصلی، بالاترین و پایین‌ترین نقاط در ۴۰ ثانیه.",
        href: "/practice/pte-core/speaking/describe_image",
      },
      {
        code: "respond_situation",
        name: "Respond to a Situation",
        faName: "پاسخ گفتاری به موقعیت کاری/روزمره",
        badge: "Core Only",
        faBadge: "اختصاصی PTE Core",
        duration: "40s • 2–4 items",
        description:
          "Listen to and read a real-life workplace situation and speak your constructive response into the mic.",
        faDesc:
          "خواندن و شنیدن موقعیتی در محیط کار و ارائه پاسخ حرفه‌ای، کاربردی و محترمانه در میکروفون.",
        href: "/practice/pte-core/speaking/respond_situation",
      },
      {
        code: "answer_short_question",
        name: "Answer Short Question",
        faName: "پاسخ کوتاه تک‌کلمه‌ای به پرسش",
        badge: "Speaking",
        faBadge: "مهارت گفتاری",
        duration: "10s • 5–6 items",
        description:
          "Listen to a simple question and provide a direct, single-word or few-word accurate response.",
        faDesc:
          "شنیدن پرسشی درباره دانش عمومی روزمره و پاسخ سریع در قالب یک یا دو کلمه دقیق.",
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
        description:
          "Read a 300-word passage and synthesize the key points into exactly one single, complete grammatical sentence.",
        faDesc:
          "خواندن متنی تا ۳۰۰ کلمه و خلاصه کردن نکات اصلی دقیقاً در قالب یک تک‌جمله بین ۵ تا ۷۵ کلمه.",
        href: "/practice/pte-core/writing/summarize_written_text",
      },
      {
        code: "write_email",
        name: "Write Email",
        faName: "نگارش ایمیل در ۹ دقیقه",
        badge: "Core Only",
        faBadge: "اختصاصی PTE Core",
        duration: "9 min • 80–120 words",
        description:
          "Write a situational email to a colleague or client addressing all given bullet prompts thoroughly.",
        faDesc:
          "نوشتن ایمیل بر اساس سناریوی کاری مشخص با پوشش تمام دستورالعمل‌ها (۸۰ تا ۱۲۰ کلمه).",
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
        description:
          "Select the most appropriate contextual word from in-line dropdown blanks in a reading passage.",
        faDesc:
          "انتخاب دقیق‌ترین واژه متناسب با متن از منوهای کشویی درون متن بر اساس کالوکیشن و ساختار متن.",
        href: "/practice/pte-core/reading/fib_rw",
      },
      {
        code: "mcm_r",
        name: "Multiple Choice (Multiple)",
        faName: "چندگزینه‌ای چندپاسخی (نمره منفی)",
        badge: "Negative Marking",
        faBadge: "نمره منفی فعال",
        duration: "1.5 min • 1–2 items",
        description:
          "Read a passage and select all correct response options. Incorrect selections deduct 1 point.",
        faDesc:
          "انتخاب تمام پاسخ‌های درست؛ دقت کنید انتخاب گزینه غلط باعث کسر یک نمره مثبت خواهد شد.",
        href: "/practice/pte-core/reading/mcm_r",
      },
      {
        code: "reorder",
        name: "Re-order Paragraphs",
        faName: "مرتب‌سازی پاراگراف‌های نامرتب",
        badge: "Reading",
        faBadge: "مهارت خواندن",
        duration: "2 min • 2–3 items",
        description:
          "Drag jumbled paragraph sentences into correct, cohesive chronological and narrative order.",
        faDesc:
          "کشیدن و رها کردن پاراگراف‌ها برای ایجاد توالی منطقی و معنایی پیوسته در متن.",
        href: "/practice/pte-core/reading/reorder",
      },
      {
        code: "fib_r",
        name: "Reading Fill in the Blanks",
        faName: "پر کردن جای خالی با کلمات درگ‌کردنی",
        badge: "Reading",
        faBadge: "مهارت خواندن",
        duration: "2 min • 4–5 items",
        description:
          "Drag words from a bottom pool into empty gaps in a text passage.",
        faDesc:
          "انتخاب و کشیدن کلمات صحیح از فهرست کلمات پایین صفحه به داخل جای خالی‌های متن.",
        href: "/practice/pte-core/reading/fib_r",
      },
      {
        code: "mcs_r",
        name: "Multiple Choice (Single)",
        faName: "چندگزینه‌ای با تک‌پاسخ صحیح",
        badge: "Reading",
        faBadge: "مهارت خواندن",
        duration: "1 min • 1–2 items",
        description:
          "Read a short text and choose the single best answer from multiple choices.",
        faDesc:
          "خواندن متن کوتاه و انتخاب فقط یک گزینه پاسخ درست (بدون نمره منفی).",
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
        description:
          "Listen to an audio lecture and draft a 20–30 word summary capturing all essential ideas.",
        faDesc:
          "شنیدن فایل صوتی سخنرانی و نوشتن خلاصه ۲۰ تا ۳۰ کلمه‌ای از نکات کلیدی در تایمر مجزای ۱۰ دقیقه‌ای.",
        href: "/practice/pte-core/listening/sst",
      },
      {
        code: "mcm_l",
        name: "Multiple Choice (Multiple)",
        faName: "چندگزینه‌ای شنیداری چندپاسخی",
        badge: "Negative Marking",
        faBadge: "نمره منفی فعال",
        duration: "1 min • 1–2 items",
        description:
          "Listen to audio and select multiple answers. Incorrect choices deduct 1 mark.",
        faDesc:
          "گوش دادن به صوت و انتخاب چند گزینه صحیح؛ هر انتخاب غلط یک نمره کسر می‌کند.",
        href: "/practice/pte-core/listening/mcm_l",
      },
      {
        code: "fib_l",
        name: "Fill in the Blanks",
        faName: "پر کردن جای خالی متن از روی صوت",
        badge: "Listening",
        faBadge: "مهارت شنیداری",
        duration: "1 min • 2–3 items",
        description:
          "Listen to an audio clip and type the missing words directly into blanks in the transcript.",
        faDesc:
          "گوش دادن به فایل صوتی و تایپ هم‌زمان واژه‌های جاافتاده در جاهای خالی متن پیاده‌شده.",
        href: "/practice/pte-core/listening/fib_l",
      },
      {
        code: "hiw",
        name: "Highlight Incorrect Words",
        faName: "یافتن کلمات مغایر با متن صوتی",
        badge: "Negative Marking",
        faBadge: "نمره منفی فعال",
        duration: "1 min • 2–3 items",
        description:
          "Follow along with the audio and click words in the transcript that differ from the recording.",
        faDesc:
          "هم‌گام شدن چشم با صوت گوینده و کلیک روی کلماتی که گوینده متفاوت از متن مکتوب ادا می‌کند.",
        href: "/practice/pte-core/listening/hiw",
      },
      {
        code: "wfd",
        name: "Write from Dictation",
        faName: "املا و نگارش جمله از فایل صوتی",
        badge: "Highest Weight",
        faBadge: "بالاترین وزن نمره در PTE",
        duration: "30s • 3–4 items",
        description:
          "Listen to a sentence spoken once and type every word accurately. Critical score yield.",
        faDesc:
          "شنیدن یک جمله کوتاه که فقط یک‌بار پخش می‌شود و تایپ املای دقیق هر واژه؛ حیاتی‌ترین تسک کل آزمون.",
        href: "/practice/pte-core/listening/wfd",
      },
    ],
  },
];

export default function PteCoreDashboard() {
  const [activeSkill, setActiveSkill] = useState<
    "speaking" | "writing" | "reading" | "listening"
  >("speaking");

  const currentSection =
    PTE_SKILLS.find((s) => s.id === activeSkill) || PTE_SKILLS[0];

  return (
    <div
      data-exam="pte-core"
      className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5"
    >
      {/* 1. Compact 3-Column Personalized Study Planner Widget */}
      <StudyPaceWidget overrideExam="pte-core" />

      {/* 2. Skills Filter Bar + Active Skill Summary */}
      <div className="ui-card p-2 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 flex-1">
          {PTE_SKILLS.map((skill) => {
            const Icon = skill.icon;
            const isActive = activeSkill === skill.id;

            return (
              <button
                key={skill.id}
                type="button"
                onClick={() => setActiveSkill(skill.id)}
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  isActive
                    ? "bg-primary text-white shadow-2xs"
                    : "text-text-muted hover:text-text-main hover:bg-surface"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? "text-white" : "text-text-muted"
                  }`}
                />
                <span className="font-en truncate">{skill.title}</span>
                <span className="text-[11px] font-normal opacity-85 hidden xl:inline">
                  ({skill.faTitle})
                </span>
              </button>
            );
          })}
        </div>

        {/* Section Summary Pill */}
        <div className="flex items-center justify-between lg:justify-end gap-2 px-2 pt-2 lg:pt-0 border-t lg:border-t-0 border-card-border shrink-0">
          <span className="text-xs font-bold text-text-main">
            {currentSection.faTitle}
          </span>
          <span className="text-[11px] font-en font-semibold px-2.5 py-1 rounded-lg bg-surface text-primary border border-primary/20">
            {currentSection.totalTasks} • {currentSection.durationBadge}
          </span>
        </div>
      </div>

      {/* 3. Task Types Grid */}
      <AutoGrid minItemWidth="280px" gap="3.5">
        {currentSection.tasks.map((task) => {
          const questionCount = getQuestionCountForTask(
            "pte",
            currentSection.id,
            task.code
          );
          const acronym = PTE_ACRONYMS[task.code] || task.code.toUpperCase();

          return (
            <div
              key={task.code}
              className="ui-card p-4 hover:border-primary/50 hover:shadow-sm transition-all flex flex-col justify-between gap-3.5"
            >
              <div className="space-y-2.5">
                {/* Top Meta Badges */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-surface text-primary font-bold text-xs border border-primary/20">
                      <span className="font-en">{questionCount}</span> تمرین
                    </span>
                    <div className="flex items-center gap-1 text-[11px] font-en text-text-muted">
                      <Clock className="w-3 h-3" />
                      <span>{task.duration}</span>
                    </div>
                  </div>

                  {task.badge && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                        task.badge === "Negative Marking"
                          ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25"
                          : task.badge === "Highest Weight" ||
                            task.badge === "High Weight"
                          ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25"
                          : "bg-surface text-primary border-primary/20"
                      }`}
                    >
                      {task.faBadge || task.badge}
                    </span>
                  )}
                </div>

                {/* Acronym + Title */}
                <div>
                  <h3
                    className="text-sm font-bold text-text-main truncate font-en"
                    dir="ltr"
                    title={`${acronym} · ${task.name}`}
                  >
                    <span className="font-extrabold text-primary">
                      {acronym}
                    </span>
                    <span className="text-text-muted mx-1.5">·</span>
                    <span>{task.name}</span>
                  </h3>
                  <span className="text-xs font-semibold text-text-main/90 block truncate mt-0.5">
                    {task.faName}
                  </span>
                </div>

                {/* Concise Persian Description */}
                <p
                  className="text-xs text-text-muted line-clamp-2 leading-relaxed"
                  title={task.faDesc || task.description}
                >
                  {task.faDesc || task.description}
                </p>
              </div>

              {/* Action CTA */}
              <div className="pt-2.5 border-t border-card-border">
                <Link
                  href={task.href}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-primary hover:opacity-95 text-white shadow-2xs transition cursor-pointer"
                >
                  <span>مشاهده و شروع تمرین</span>
                  <ChevronRight className="w-3.5 h-3.5 rotate-180" />
                </Link>
              </div>
            </div>
          );
        })}
      </AutoGrid>
    </div>
  );
}