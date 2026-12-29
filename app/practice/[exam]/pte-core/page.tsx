"use client";

import React, { useEffect, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Mic,
  PenTool,
  BookOpen,
  Headphones,
  ChevronDown,
  Check,
  Clock,
  Target,
  Info,
  Volume2,
  Repeat,
  Image as ImageIcon,
  MessageSquare,
  HelpCircle,
  FileText,
  Mail,
  ListChecks,
  CheckSquare,
  ArrowUpDown,
  BookMarked,
  CircleDot,
  AudioLines,
  Highlighter,
  Keyboard,
} from "lucide-react";
import StudyPaceWidget from "@/components/dashboard/StudyPaceWidget";
import ExamGuideModal from "@/components/common/ExamGuideModal";
import {
  getQuestionCountForTask,
  fetchRemoteTaskCounts,
  canonicalTaskCode,
  normTaskCode,
} from "@/lib/questionsRepo";
import { usePlatform } from "@/components/PlatformContext";

type PteTileTone = "indigo" | "violet" | "sky" | "emerald" | "slate";

interface PteTask {
  code: string;
  label: string;
  name: string;
  faName: string;
  duration: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: PteTileTone;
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

const PTE_TILE_STYLES: Record<PteTileTone, string> = {
  indigo:
    "bg-gradient-to-br from-indigo-500/18 via-indigo-500/10 to-violet-500/15 text-indigo-600 border-indigo-200/80 dark:from-indigo-500/25 dark:to-violet-500/20 dark:text-indigo-300 dark:border-indigo-400/30",
  violet:
    "bg-gradient-to-br from-violet-500/18 via-purple-500/10 to-indigo-500/15 text-violet-600 border-violet-200/80 dark:from-violet-500/25 dark:to-indigo-500/20 dark:text-violet-300 dark:border-violet-400/30",
  sky:
    "bg-gradient-to-br from-sky-500/18 via-cyan-500/10 to-indigo-500/15 text-sky-600 border-sky-200/80 dark:from-sky-500/25 dark:to-indigo-500/20 dark:text-sky-300 dark:border-sky-400/30",
  emerald:
    "bg-gradient-to-br from-emerald-500/16 via-teal-500/10 to-sky-500/14 text-emerald-600 border-emerald-200/80 dark:from-emerald-500/24 dark:to-sky-500/18 dark:text-emerald-300 dark:border-emerald-400/30",
  slate:
    "bg-gradient-to-br from-slate-500/16 via-slate-500/10 to-indigo-500/14 text-slate-700 border-slate-200/80 dark:from-slate-500/24 dark:to-indigo-500/18 dark:text-slate-200 dark:border-slate-500/30",
};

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
        icon: Volume2,
        tone: "indigo",
      },
      {
        code: "repeat_sentence",
        label: "RS",
        name: "Repeat Sentence",
        faName: "تکرار جمله بلافاصله پس از شنیدن",
        duration: "15s rec • 10–12 items",
        href: "/practice/pte-core/speaking/repeat_sentence",
        icon: Repeat,
        tone: "violet",
      },
      {
        code: "describe_image",
        label: "DI",
        name: "Describe Image",
        faName: "توصیف نمودار یا تصویر",
        duration: "25s prep • 40s rec",
        href: "/practice/pte-core/speaking/describe_image",
        icon: ImageIcon,
        tone: "sky",
      },
      {
        code: "respond_situation",
        label: "RTS",
        name: "Respond to a Situation",
        faName: "پاسخ گفتاری به موقعیت کاری یا روزمره",
        duration: "20s prep • 40s rec",
        href: "/practice/pte-core/speaking/respond_situation",
        icon: MessageSquare,
        tone: "emerald",
      },
      {
        code: "answer_short_question",
        label: "ASQ",
        name: "Answer Short Question",
        faName: "پاسخ کوتاه تک‌کلمه‌ای به پرسش",
        duration: "10s rec • 5–6 items",
        href: "/practice/pte-core/speaking/answer_short_question",
        icon: HelpCircle,
        tone: "slate",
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
        icon: FileText,
        tone: "indigo",
      },
      {
        code: "write_email",
        label: "WE",
        name: "Write Email",
        faName: "نگارش ایمیل کاری یا روزمره",
        duration: "9 min • 50–120 words",
        href: "/practice/pte-core/writing/write_email",
        icon: Mail,
        tone: "violet",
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
        icon: ListChecks,
        tone: "indigo",
      },
      {
        code: "mcm_r",
        label: "MCM-R",
        name: "Multiple Choice, Multiple Answers",
        faName: "چندگزینه‌ای چندپاسخی درک مطلب",
        duration: "1.5 min • 1–2 items",
        href: "/practice/pte-core/reading/mcm_r",
        icon: CheckSquare,
        tone: "violet",
      },
      {
        code: "reorder",
        label: "RO",
        name: "Re-order Paragraphs",
        faName: "مرتب‌سازی منطقی پاراگراف‌ها",
        duration: "2 min • 2–3 items",
        href: "/practice/pte-core/reading/reorder",
        icon: ArrowUpDown,
        tone: "sky",
      },
      {
        code: "fib_r",
        label: "FIB-R",
        name: "Reading: Fill in the Blanks",
        faName: "پر کردن جای خالی از بانک کلمات",
        duration: "1.5 min • 4–5 items",
        href: "/practice/pte-core/reading/fib_r",
        icon: BookMarked,
        tone: "emerald",
      },
      {
        code: "mcs_r",
        label: "MCS-R",
        name: "Multiple Choice, Single Answer",
        faName: "چندگزینه‌ای تک‌پاسخی درک مطلب",
        duration: "1 min • 1–2 items",
        href: "/practice/pte-core/reading/mcs_r",
        icon: CircleDot,
        tone: "slate",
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
        icon: AudioLines,
        tone: "indigo",
      },
      {
        code: "mcm_l",
        label: "MCM-L",
        name: "Multiple Choice, Multiple Answers",
        faName: "چندگزینه‌ای شنیداری چندپاسخی",
        duration: "1 min • 1–2 items",
        href: "/practice/pte-core/listening/mcm_l",
        icon: CheckSquare,
        tone: "violet",
      },
      {
        code: "fib_l",
        label: "FIB-L",
        name: "Fill in the Blanks",
        faName: "پر کردن جای خالی متن از روی صوت",
        duration: "1 min • 2–3 items",
        href: "/practice/pte-core/listening/fib_l",
        icon: ListChecks,
        tone: "sky",
      },
      {
        code: "mcs_l",
        label: "MCS-L",
        name: "Multiple Choice, Single Answer",
        faName: "چندگزینه‌ای شنیداری تک‌پاسخی",
        duration: "1 min • 1–2 items",
        href: "/practice/pte-core/listening/mcs_l",
        icon: CircleDot,
        tone: "emerald",
      },
      {
        code: "smw",
        label: "SMW",
        name: "Select Missing Word",
        faName: "انتخاب کلمه یا عبارت جایگزین بوق",
        duration: "45s • 1–2 items",
        href: "/practice/pte-core/listening/smw",
        icon: HelpCircle,
        tone: "slate",
      },
      {
        code: "hiw",
        label: "HIW",
        name: "Highlight Incorrect Words",
        faName: "یافتن کلمات مغایر با متن صوتی",
        duration: "1 min • 2–3 items",
        href: "/practice/pte-core/listening/hiw",
        icon: Highlighter,
        tone: "violet",
      },
      {
        code: "wfd",
        label: "WFD",
        name: "Write from Dictation",
        faName: "املا و نگارش جمله از فایل صوتی",
        duration: "30s • 3–4 items",
        href: "/practice/pte-core/listening/wfd",
        icon: Keyboard,
        tone: "indigo",
      },
    ],
  },
];

function PteCoreDashboardContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname() || "";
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
  const [skillMenuOpen, setSkillMenuOpen] = useState<boolean>(false);
  const skillMenuRef = useRef<HTMLDivElement>(null);
  const [liveCounts, setLiveCounts] = useState<Record<string, number> | null>(
    null
  );
  const lastSyncedUrlModeRef = useRef<string | null>(null);

  useEffect(() => {
    if (!skillMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        skillMenuRef.current &&
        !skillMenuRef.current.contains(event.target as Node)
      ) {
        setSkillMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSkillMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [skillMenuOpen]);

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

  const handleSkillSelect = (
    next: "speaking" | "writing" | "reading" | "listening"
  ) => {
    setActiveSkill(next);
    setSkillMenuOpen(false);
    if (pathname) {
      const params = new URLSearchParams(searchParams?.toString() || "");
      params.set("skill", next);
      params.set("mode", platformMode);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    }
  };

  const orderedDropdownSkills = (
    ["listening", "reading", "writing", "speaking"] as const
  )
    .map((id) => PTE_SKILLS.find((s) => s.id === id))
    .filter((s): s is PteSkillSection => Boolean(s));

  const currentSection =
    PTE_SKILLS.find((s) => s.id === activeSkill) || PTE_SKILLS[0];
  const ActiveIcon = currentSection.icon;

  return (
    <div
      data-exam="pte-core"
      className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-4 space-y-6"
    >
      {/* Airy Unboxed Hero Row — Interactive Skill Switcher Dropdown + Royal Indigo Mock CTA */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="relative min-w-0" ref={skillMenuRef}>
          <button
            type="button"
            onClick={() => setSkillMenuOpen((prev) => !prev)}
            aria-expanded={skillMenuOpen}
            aria-haspopup="menu"
            aria-label="تغییر مهارت PTE Core"
            className="group inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-2.5 py-1.5 -mx-2.5 hover:bg-white/75 dark:hover:bg-slate-900/70 hover:backdrop-blur-md border border-transparent hover:border-slate-200/80 dark:hover:border-slate-700/70 hover:shadow-2xs transition-all cursor-pointer text-start"
          >
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-2xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm shrink-0 group-hover:scale-105 transition-transform">
                <ActiveIcon className="w-4.5 h-4.5" />
              </span>
              <span>{currentSection.faTitle}</span>
            </h1>
            <span
              dir="ltr"
              className="font-en text-sm sm:text-base font-bold text-slate-400 dark:text-slate-500 tracking-tight"
            >
              {currentSection.title} Hub
            </span>
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-white/75 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/70 text-slate-500 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white transition-colors shrink-0">
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-200 ${
                  skillMenuOpen ? "rotate-180" : ""
                }`}
              />
            </span>
          </button>

          {skillMenuOpen && (
            <div
              role="menu"
              aria-label="انتخاب مهارت PTE Core"
              className="absolute start-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-white/90 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/80 dark:border-slate-700/80 shadow-xl p-2 space-y-1 z-50"
            >
              <div className="px-3 pt-1 pb-1.5 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  انتخاب مهارت PTE Core
                </span>
                <span
                  dir="ltr"
                  className="font-en text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700"
                >
                  Esc
                </span>
              </div>

              {orderedDropdownSkills.map((skill) => {
                const SkillIcon = skill.icon;
                const isActive = skill.id === activeSkill;
                return (
                  <button
                    key={skill.id}
                    type="button"
                    role="menuitem"
                    onClick={() => handleSkillSelect(skill.id)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-start transition cursor-pointer ${
                      isActive
                        ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-xs"
                        : "text-slate-800 dark:text-slate-100 hover:bg-slate-100/85 dark:hover:bg-slate-800/80"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          isActive
                            ? "bg-white/15 text-white dark:bg-slate-900/15 dark:text-slate-950"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        <SkillIcon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold leading-tight truncate">
                          {skill.faTitle}
                        </div>
                        <div
                          dir="ltr"
                          className={`text-[11px] font-en font-semibold leading-tight text-end ${
                            isActive
                              ? "text-slate-300 dark:text-slate-600"
                              : "text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          {skill.title}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        dir="ltr"
                        className={`px-2 py-0.5 rounded-full text-[11px] font-en font-bold ${
                          isActive
                            ? "bg-white/15 text-white dark:bg-slate-900/15 dark:text-slate-950"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {skill.tasks.length}
                      </span>
                      {isActive && <Check className="w-4 h-4 shrink-0" />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <Link
            href="/practice/pte-core/mocks"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-sm shadow-indigo-500/20 transition-colors whitespace-nowrap"
          >
            <Target className="w-4 h-4 shrink-0" />
            <span>آزمون کامل ماک PTE</span>
          </Link>

          <ExamGuideModal
            examKey="pte-core"
            trigger={(open) => (
              <button
                type="button"
                onClick={open}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white bg-white/75 dark:bg-slate-900/75 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/70 backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap"
                title="راهنما و ساختار رسمی آزمون PTE Core"
              >
                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>راهنما</span>
              </button>
            )}
          />
        </div>
      </header>

      {/* Centered Vertical Bento Task Grid — Unified Glass × Obsidian (Royal Indigo Accent) */}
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
          const TaskIcon = task.icon;
          const tileStyle = PTE_TILE_STYLES[task.tone];

          return (
            <div
              key={task.code}
              className="glass-card group relative overflow-hidden rounded-3xl p-5 flex flex-col items-center text-center gap-3.5"
            >
              {/* Gradient Icon Tile */}
              <div
                className={`w-16 h-16 rounded-2xl border flex items-center justify-center shrink-0 shadow-xs transition-transform duration-200 group-hover:scale-105 ${tileStyle}`}
              >
                <TaskIcon className="w-8 h-8" />
              </div>

              {/* Acronym & Question Count Pills */}
              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                <span
                  dir="ltr"
                  className="px-2.5 py-0.5 rounded-full bg-slate-900/6 dark:bg-white/10 font-mono font-extrabold text-[11px] text-slate-800 dark:text-slate-200 tracking-tight"
                >
                  {task.label}
                </span>
                <span
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 font-bold text-[11px] border border-slate-200/70 dark:border-slate-700/60"
                  dir="rtl"
                >
                  <span
                    className="font-mono font-black text-slate-900 dark:text-white"
                    suppressHydrationWarning
                  >
                    {questionCount}
                  </span>{" "}
                  تمرین
                </span>
              </div>

              {/* Title & Persian Subtitle */}
              <div className="space-y-1">
                <h3
                  dir="ltr"
                  className="text-base font-black text-slate-900 dark:text-white font-en leading-snug transition-colors group-hover:text-indigo-600 dark:group-hover:text-indigo-400"
                >
                  {task.name}
                </h3>
                <div
                  className="text-xs font-semibold text-slate-500 dark:text-slate-400 leading-relaxed"
                  dir="rtl"
                >
                  {task.faName}
                </div>
              </div>

              {/* Single-Line Timing */}
              <span
                dir="ltr"
                className="inline-flex items-center justify-center gap-1.5 text-[11px] font-en font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap tracking-tight"
              >
                <Clock className="w-3.5 h-3.5 shrink-0 text-indigo-500 dark:text-indigo-400" />
                {task.duration}
              </span>

              {/* Dual Action Buttons Row: Practice (Obsidian) + Simulator (Outline) */}
              <div
                className="mt-auto w-full pt-2 flex items-center gap-2"
                dir="rtl"
              >
                <Link
                  href={`${task.href}?mode=practice`}
                  onClick={() => {
                    setPracticeMode("practice");
                    setExamMode("practice");
                  }}
                  className="flex-1 inline-flex items-center justify-center rounded-xl py-2.5 px-3 text-xs sm:text-sm font-semibold bg-slate-900 text-white hover:bg-indigo-600 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-indigo-500 dark:hover:text-white shadow-sm transition-colors whitespace-nowrap"
                >
                  تمرین آزاد
                </Link>
                <Link
                  href={`${task.href}?mode=simulation`}
                  onClick={() => {
                    setPracticeMode("simulator");
                    setExamMode("simulation");
                  }}
                  title="شبیه‌ساز رسمی: تایمر واقعی Pearson و قفل راهنما تا ثبت پاسخ"
                  className="inline-flex items-center justify-center rounded-xl py-2.5 px-3.5 text-xs sm:text-sm font-medium bg-white/80 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300 border border-slate-200/80 dark:border-slate-700/70 transition-colors whitespace-nowrap shrink-0"
                >
                  شبیه‌ساز
                </Link>
              </div>
            </div>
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
