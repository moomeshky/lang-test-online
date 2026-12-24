"use client";

import React, { useEffect, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Mic,
  PenTool,
  BookOpen,
  Headphones,
  ChevronRight,
  Clock,
} from "lucide-react";
import StudyPaceWidget from "@/components/dashboard/StudyPaceWidget";
import {
  getQuestionCountForTask,
  fetchRemoteTaskCounts,
  canonicalTaskCode,
  normTaskCode,
} from "@/lib/questionsRepo";
import { usePlatform } from "@/components/PlatformContext";

interface PteTask {
  code: string;
  label: string;
  name: string;
  faName: string;
  duration: string;
  href: string;
}

interface PteSkillSection {
  id: "speaking" | "writing" | "reading" | "listening";
  title: string;
  faTitle: string;
  durationBadge: string;
  totalTasks: string;
  gridCols: string;
  icon: React.ComponentType<{ className?: string }>;
  tasks: PteTask[];
}

const PTE_SKILLS: PteSkillSection[] = [
  {
    id: "speaking",
    title: "Speaking",
    faTitle: "مهارت گفتاری",
    durationBadge: "~30–35 min",
    totalTasks: "5 Tasks",
    gridCols: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
    icon: Mic,
    tasks: [
      {
        code: "read_aloud",
        label: "RA",
        name: "Read Aloud",
        faName: "روخوانی متن با تلفظ صحیح",
        duration: "35s prep • 40s rec",
        href: "/practice/pte-core/speaking/read_aloud",
      },
      {
        code: "repeat_sentence",
        label: "RS",
        name: "Repeat Sentence",
        faName: "تکرار جمله بلافاصله پس از شنیدن",
        duration: "15s rec • 10–12 items",
        href: "/practice/pte-core/speaking/repeat_sentence",
      },
      {
        code: "describe_image",
        label: "DI",
        name: "Describe Image",
        faName: "توصیف نمودار یا تصویر",
        duration: "25s prep • 40s rec",
        href: "/practice/pte-core/speaking/describe_image",
      },
      {
        code: "respond_situation",
        label: "RTS",
        name: "Respond to a Situation",
        faName: "پاسخ گفتاری به موقعیت کاری یا روزمره",
        duration: "20s prep • 40s rec",
        href: "/practice/pte-core/speaking/respond_situation",
      },
      {
        code: "answer_short_question",
        label: "ASQ",
        name: "Answer Short Question",
        faName: "پاسخ کوتاه تک‌کلمه‌ای به پرسش",
        duration: "10s rec • 5–6 items",
        href: "/practice/pte-core/speaking/answer_short_question",
      },
    ],
  },
  {
    id: "writing",
    title: "Writing",
    faTitle: "مهارت نگارش",
    durationBadge: "~28 min",
    totalTasks: "2 Tasks",
    gridCols: "grid-cols-1 sm:grid-cols-2",
    icon: PenTool,
    tasks: [
      {
        code: "summarize_written_text",
        label: "SWT",
        name: "Summarize Written Text",
        faName: "خلاصه‌سازی متن نوشتاری (۲۵ تا ۵۰ کلمه)",
        duration: "10 min • 25–50 words",
        href: "/practice/pte-core/writing/summarize_written_text",
      },
      {
        code: "write_email",
        label: "WE",
        name: "Write Email",
        faName: "نگارش ایمیل کاری یا روزمره",
        duration: "9 min • 50–120 words",
        href: "/practice/pte-core/writing/write_email",
      },
    ],
  },
  {
    id: "reading",
    title: "Reading",
    faTitle: "درک مطلب",
    durationBadge: "27–37 min",
    totalTasks: "5 Tasks",
    gridCols: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
    icon: BookOpen,
    tasks: [
      {
        code: "fib_rw",
        label: "FIB-RW",
        name: "Reading & Writing: Fill in the Blanks",
        faName: "پر کردن جای خالی کشویی (خواندن و نگارش)",
        duration: "2–3 min • 5–6 items",
        href: "/practice/pte-core/reading/fib_rw",
      },
      {
        code: "mcm_r",
        label: "MCM-R",
        name: "Multiple Choice, Multiple Answers",
        faName: "چندگزینه‌ای چندپاسخی درک مطلب",
        duration: "1.5 min • 1–2 items",
        href: "/practice/pte-core/reading/mcm_r",
      },
      {
        code: "reorder",
        label: "RO",
        name: "Re-order Paragraphs",
        faName: "مرتب‌سازی منطقی پاراگراف‌ها",
        duration: "2 min • 2–3 items",
        href: "/practice/pte-core/reading/reorder",
      },
      {
        code: "fib_r",
        label: "FIB-R",
        name: "Reading: Fill in the Blanks",
        faName: "پر کردن جای خالی از بانک کلمات",
        duration: "1.5 min • 4–5 items",
        href: "/practice/pte-core/reading/fib_r",
      },
      {
        code: "mcs_r",
        label: "MCS-R",
        name: "Multiple Choice, Single Answer",
        faName: "چندگزینه‌ای تک‌پاسخی درک مطلب",
        duration: "1 min • 1–2 items",
        href: "/practice/pte-core/reading/mcs_r",
      },
    ],
  },
  {
    id: "listening",
    title: "Listening",
    faTitle: "مهارت شنیداری",
    durationBadge: "22–37 min",
    totalTasks: "7 Tasks",
    gridCols: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
    icon: Headphones,
    tasks: [
      {
        code: "sst",
        label: "SST",
        name: "Summarize Spoken Text",
        faName: "خلاصه‌سازی فایل صوتی (۲۰ تا ۳۰ کلمه)",
        duration: "8 min • 20–30 words",
        href: "/practice/pte-core/listening/sst",
      },
      {
        code: "mcm_l",
        label: "MCM-L",
        name: "Multiple Choice, Multiple Answers",
        faName: "چندگزینه‌ای شنیداری چندپاسخی",
        duration: "1 min • 1–2 items",
        href: "/practice/pte-core/listening/mcm_l",
      },
      {
        code: "fib_l",
        label: "FIB-L",
        name: "Fill in the Blanks",
        faName: "پر کردن جای خالی متن از روی صوت",
        duration: "1 min • 2–3 items",
        href: "/practice/pte-core/listening/fib_l",
      },
      {
        code: "mcs_l",
        label: "MCS-L",
        name: "Multiple Choice, Single Answer",
        faName: "چندگزینه‌ای شنیداری تک‌پاسخی",
        duration: "1 min • 1–2 items",
        href: "/practice/pte-core/listening/mcs_l",
      },
      {
        code: "smw",
        label: "SMW",
        name: "Select Missing Word",
        faName: "انتخاب کلمه یا عبارت جایگزین بوق",
        duration: "45s • 1–2 items",
        href: "/practice/pte-core/listening/smw",
      },
      {
        code: "hiw",
        label: "HIW",
        name: "Highlight Incorrect Words",
        faName: "یافتن کلمات مغایر با متن صوتی",
        duration: "1 min • 2–3 items",
        href: "/practice/pte-core/listening/hiw",
      },
      {
        code: "wfd",
        label: "WFD",
        name: "Write from Dictation",
        faName: "املا و نگارش جمله از فایل صوتی",
        duration: "30s • 3–4 items",
        href: "/practice/pte-core/listening/wfd",
      },
    ],
  },
];

function PteCoreDashboardContent() {
  const searchParams = useSearchParams();
  const {
    practiceMode,
    examMode,
    setPracticeMode,
    setExamMode,
    setActiveExam,
  } = usePlatform();
  const isSimulation = practiceMode === "simulator" || examMode === "simulation";
  const platformMode: "practice" | "simulator" = isSimulation
    ? "simulator"
    : "practice";
  const [activeSkill, setActiveSkill] = useState<
    "speaking" | "writing" | "reading" | "listening"
  >("speaking");
  const [liveCounts, setLiveCounts] = useState<Record<string, number> | null>(
    null
  );
  const lastSyncedUrlModeRef = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchRemoteTaskCounts("pte").then((counts) => {
      if (alive && counts && Object.keys(counts).length > 0) {
        setLiveCounts(counts);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    setActiveExam("PTE Core");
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

  const currentSection =
    PTE_SKILLS.find((s) => s.id === activeSkill) || PTE_SKILLS[0];

  return (
    <div
      data-exam="pte-core"
      className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-2 space-y-6"
    >
      {/* Balanced Symmetric Task Grid — Matching CELPIP Task Cards 1:1 */}
      <div className={`grid gap-4 ${currentSection.gridCols}`}>
        {currentSection.tasks.map((task) => {
          const canonical = canonicalTaskCode(
            task.code,
            "pte",
            currentSection.id
          );
          const liveCount = liveCounts
            ? (liveCounts[normTaskCode(canonical)] ??
              liveCounts[normTaskCode(task.code)] ??
              0)
            : 0;
          const questionCount =
            liveCount > 0
              ? liveCount
              : getQuestionCountForTask("pte", currentSection.id, task.code);

          return (
            <Link
              key={task.code}
              href={`${task.href}?mode=${platformMode}`}
              className={`group relative overflow-hidden rounded-2xl bg-card border p-5 flex flex-col justify-between gap-4 shadow-xs hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 ${
                isSimulation
                  ? "border-rose-200/80 dark:border-rose-900/50 hover:border-rose-500 hover:shadow-rose-500/15"
                  : "border-emerald-200/80 dark:border-emerald-900/50 hover:border-emerald-500 hover:shadow-emerald-500/15"
              }`}
            >
              <div
                className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-l opacity-90 group-hover:opacity-100 transition-opacity ${
                  isSimulation
                    ? "from-rose-600 via-rose-500 to-rose-400"
                    : "from-emerald-600 via-emerald-500 to-teal-400"
                }`}
              />

              <div className="space-y-3 pt-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    dir="ltr"
                    className={`px-3 py-1 rounded-lg border font-en font-black text-sm tracking-tight transition-colors ${
                      isSimulation
                        ? "bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 group-hover:bg-rose-600 group-hover:text-white group-hover:border-rose-600"
                        : "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-600"
                    }`}
                  >
                    {task.label}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface text-text-muted font-bold text-[11px] border border-card-border"
                    dir="rtl"
                  >
                    <span className="font-mono text-text-main">
                      {questionCount}
                    </span>{" "}
                    تمرین
                  </span>
                </div>

                <div className="space-y-1">
                  <h3
                    dir="ltr"
                    className={`text-base font-black text-text-main font-en leading-snug transition-colors text-end ${
                      isSimulation
                        ? "group-hover:text-rose-700 dark:group-hover:text-rose-400"
                        : "group-hover:text-emerald-700 dark:group-hover:text-emerald-400"
                    }`}
                  >
                    {task.name}
                  </h3>
                  <div
                    className="text-xs font-semibold text-text-muted leading-snug"
                    dir="rtl"
                  >
                    {task.faName}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-card-border flex items-center justify-between gap-2">
                <span
                  dir="ltr"
                  className="inline-flex items-center gap-1 text-[11px] font-en font-semibold text-text-muted"
                >
                  <Clock
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isSimulation ? "text-rose-500" : "text-emerald-500"
                    }`}
                  />
                  {task.duration}
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-extrabold group-hover:gap-1.5 transition-all ${
                    isSimulation
                      ? "text-rose-700 dark:text-rose-400"
                      : "text-emerald-700 dark:text-emerald-400"
                  }`}
                  dir="rtl"
                >
                  <span>{isSimulation ? "شروع آزمون" : "تمرین آزاد"}</span>
                  <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      <div className="pt-2">
        <StudyPaceWidget overrideExam="pte-core" />
      </div>
    </div>
  );
}

export default function PteCoreDashboard() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-text-muted">
          در حال بارگذاری...
        </div>
      }
    >
      <PteCoreDashboardContent />
    </Suspense>
  );
}
