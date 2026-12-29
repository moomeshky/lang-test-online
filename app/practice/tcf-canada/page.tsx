"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Headphones,
  BookOpen,
  PenTool,
  Mic,
  ChevronDown,
  Check,
  Clock,
  Target,
  Info,
  Volume2,
  Radio,
  GraduationCap,
  Mail,
  Newspaper,
  BookMarked,
  FileText,
  Scale,
  MessageCircle,
  MessagesSquare,
  Megaphone,
} from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import StudyPaceWidget from "@/src/components/dashboard/StudyPaceWidget";
import ExamGuideModal from "@/components/common/ExamGuideModal";
import { getQuestionCountForTask } from "@/lib/questionsRepo";

type TcfTileTone = "blue" | "sky" | "indigo" | "emerald" | "slate";

interface TcfTask {
  code: string;
  title: string;
  faTitle: string;
  badge: string;
  faBadge: string;
  duration: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: TcfTileTone;
}

interface TcfSkillSection {
  id: "listening" | "reading" | "writing" | "speaking";
  title: string;
  faTitle: string;
  durationBadge: string;
  totalTasks: string;
  icon: React.ComponentType<{ className?: string }>;
  tasks: TcfTask[];
}

const TCF_TILE_STYLES: Record<TcfTileTone, string> = {
  blue:
    "bg-gradient-to-br from-blue-500/18 via-blue-500/10 to-sky-500/15 text-blue-600 border-blue-200/80 dark:from-blue-500/25 dark:to-sky-500/20 dark:text-blue-300 dark:border-blue-400/30",
  sky:
    "bg-gradient-to-br from-sky-500/18 via-cyan-500/10 to-blue-500/15 text-sky-600 border-sky-200/80 dark:from-sky-500/25 dark:to-blue-500/20 dark:text-sky-300 dark:border-sky-400/30",
  indigo:
    "bg-gradient-to-br from-indigo-500/16 via-blue-500/10 to-violet-500/14 text-indigo-600 border-indigo-200/80 dark:from-indigo-500/24 dark:to-violet-500/18 dark:text-indigo-300 dark:border-indigo-400/30",
  emerald:
    "bg-gradient-to-br from-emerald-500/16 via-teal-500/10 to-sky-500/14 text-emerald-600 border-emerald-200/80 dark:from-emerald-500/24 dark:to-sky-500/18 dark:text-emerald-300 dark:border-emerald-400/30",
  slate:
    "bg-gradient-to-br from-slate-500/16 via-slate-500/10 to-blue-500/14 text-slate-700 border-slate-200/80 dark:from-slate-500/24 dark:to-blue-500/18 dark:text-slate-200 dark:border-slate-500/30",
};

const TCF_SKILLS: TcfSkillSection[] = [
  {
    id: "listening",
    title: "Compréhension Orale (CO)",
    faTitle: "درک شنیداری فرانسوی",
    durationBadge: "35 min",
    totalTasks: "3 Niveaux • 39 QCM",
    icon: Headphones,
    tasks: [
      {
        code: "co-p1",
        title: "Situations de la vie quotidienne",
        faTitle: "موقعیت‌های روزمره و اعلانات (سوالات ۱ تا ۱۰)",
        badge: "Niveau A1/A2",
        faBadge: "سطح پایه",
        duration: "10 min • Q1 à Q10",
        href: "/practice/tcf-canada/listening/1",
        icon: Volume2,
        tone: "sky",
      },
      {
        code: "co-p2",
        title: "Émissions et discussions publiques",
        faTitle: "برنامه‌های رادیویی و مصاحبه‌های تخصصی (۱۱ تا ۲۹)",
        badge: "Niveau B1/B2",
        faBadge: "سطح متوسط",
        duration: "15 min • Q11 à Q29",
        href: "/practice/tcf-canada/listening/2",
        icon: Radio,
        tone: "blue",
      },
      {
        code: "co-p3",
        title: "Conférences et débats complexes",
        faTitle: "سخنرانی‌ها و مباحث تخصصی پیشرفته (۳۰ تا ۳۹)",
        badge: "Niveau C1/C2",
        faBadge: "سطح پیشرفته",
        duration: "10 min • Q30 à Q39",
        href: "/practice/tcf-canada/listening/3",
        icon: GraduationCap,
        tone: "indigo",
      },
    ],
  },
  {
    id: "reading",
    title: "Compréhension Écrite (CE)",
    faTitle: "درک مطلب کتبی فرانسوی",
    durationBadge: "60 min",
    totalTasks: "3 Niveaux • 39 QCM",
    icon: BookOpen,
    tasks: [
      {
        code: "ce-p1",
        title: "Messages courts et annonces",
        faTitle: "پیام‌های کوتاه، ایمیل‌ها و تابلوهای راهنما (۱ تا ۱۰)",
        badge: "Niveau A1/A2",
        faBadge: "سطح پایه",
        duration: "15 min • Q1 à Q10",
        href: "/practice/tcf-canada/reading/1",
        icon: Mail,
        tone: "sky",
      },
      {
        code: "ce-p2",
        title: "Articles de presse et rapports",
        faTitle: "مقالات مطبوعاتی و گزارش‌های تحلیلی (۱۱ تا ۲۹)",
        badge: "Niveau B1/B2",
        faBadge: "سطح متوسط",
        duration: "25 min • Q11 à Q29",
        href: "/practice/tcf-canada/reading/2",
        icon: Newspaper,
        tone: "blue",
      },
      {
        code: "ce-p3",
        title: "Analyses critiques et synthèses",
        faTitle: "مقالات تحلیلی، انتقادی و آکادمیک (۳۰ تا ۳۹)",
        badge: "Niveau C1/C2",
        faBadge: "سطح پیشرفته",
        duration: "20 min • Q30 à Q39",
        href: "/practice/tcf-canada/reading/3",
        icon: BookMarked,
        tone: "indigo",
      },
    ],
  },
  {
    id: "writing",
    title: "Expression Écrite (EE)",
    faTitle: "مهارت نگارش فرانسوی",
    durationBadge: "60 min",
    totalTasks: "3 Tâches",
    icon: PenTool,
    tasks: [
      {
        code: "1",
        title: "Message court ou invitation",
        faTitle: "پیام کوتاه اطلاع‌رسانی یا دعوت‌نامه",
        badge: "Tâche 1",
        faBadge: "تسک ۱ از ۳",
        duration: "15 min • 60 à 120 mots",
        href: "/practice/tcf-canada/writing/1",
        icon: Mail,
        tone: "sky",
      },
      {
        code: "2",
        title: "Article de blog ou récit",
        faTitle: "مقاله وبلاگ یا گزارش تجربه شخصی",
        badge: "Tâche 2",
        faBadge: "تسک ۲ از ۳",
        duration: "20 min • 120 à 150 mots",
        href: "/practice/tcf-canada/writing/2",
        icon: FileText,
        tone: "blue",
      },
      {
        code: "3",
        title: "Synthèse et argumentation",
        faTitle: "خلاصه دو سند متضاد و بیان دیدگاه مستدل",
        badge: "Tâche 3",
        faBadge: "تسک ۳ از ۳",
        duration: "25 min • 120 à 180 mots",
        href: "/practice/tcf-canada/writing/3",
        icon: Scale,
        tone: "indigo",
      },
    ],
  },
  {
    id: "speaking",
    title: "Expression Orale (EO)",
    faTitle: "مهارت مکالمه فرانسوی",
    durationBadge: "12 min",
    totalTasks: "3 Tâches",
    icon: Mic,
    tasks: [
      {
        code: "1",
        title: "Entretien dirigé",
        faTitle: "مصاحبه هدایت‌شده بدون زمان آمادگی",
        badge: "Tâche 1",
        faBadge: "تسک ۱ از ۳",
        duration: "2 min • Sans prép.",
        href: "/practice/tcf-canada/speaking/1",
        icon: MessageCircle,
        tone: "sky",
      },
      {
        code: "2",
        title: "Exercice en interaction",
        faTitle: "ایفای نقش و پرسش‌گری از ممتحن",
        badge: "Tâche 2",
        faBadge: "تسک ۲ از ۳",
        duration: "2m prép • 3m30 échange",
        href: "/practice/tcf-canada/speaking/2",
        icon: MessagesSquare,
        tone: "blue",
      },
      {
        code: "3",
        title: "Expression d'un point de vue",
        faTitle: "بیان دیدگاه و مونولوگ استدلالی بدون آمادگی",
        badge: "Tâche 3",
        faBadge: "تسک ۳ از ۳",
        duration: "4m30 • Sans prép.",
        href: "/practice/tcf-canada/speaking/3",
        icon: Megaphone,
        tone: "indigo",
      },
    ],
  },
];

function TcfCanadaHubContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { examMode, setExamMode, setPracticeMode, setActiveExam } =
    usePlatform();

  const urlSkill = searchParams?.get("skill") as
    | "listening"
    | "reading"
    | "writing"
    | "speaking"
    | null;
  const urlMode = searchParams?.get("mode");

  const [activeSkill, setActiveSkill] = useState<
    "listening" | "reading" | "writing" | "speaking"
  >(
    urlSkill &&
      ["listening", "reading", "writing", "speaking"].includes(urlSkill)
      ? urlSkill
      : "listening"
  );
  const [skillMenuOpen, setSkillMenuOpen] = useState<boolean>(false);
  const skillMenuRef = useRef<HTMLDivElement>(null);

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
    setActiveExam("TCF");
  }, [setActiveExam]);

  useEffect(() => {
    if (
      urlSkill &&
      ["listening", "reading", "writing", "speaking"].includes(urlSkill)
    ) {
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

  const handleSelectSkill = (
    skillId: "listening" | "reading" | "writing" | "speaking"
  ) => {
    setActiveSkill(skillId);
    setSkillMenuOpen(false);
    const params = new URLSearchParams(searchParams?.toString() || "");
    params.set("skill", skillId);
    params.set("mode", modeQueryValue);
    router.replace(`/practice/tcf-canada?${params.toString()}`, {
      scroll: false,
    });
  };

  const currentSection =
    TCF_SKILLS.find((s) => s.id === activeSkill) || TCF_SKILLS[0];
  const ActiveIcon = currentSection.icon;

  return (
    <div
      data-exam="tcf-canada"
      className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-4 space-y-6"
    >
      {/* Airy Unboxed Hero Row — Interactive Skill Switcher Dropdown + Cobalt Blue CTA */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="relative min-w-0" ref={skillMenuRef}>
          <button
            type="button"
            onClick={() => setSkillMenuOpen((prev) => !prev)}
            aria-expanded={skillMenuOpen}
            aria-haspopup="menu"
            aria-label="تغییر مهارت TCF Canada"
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
              {currentSection.title}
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
              aria-label="انتخاب مهارت TCF Canada"
              className="absolute start-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-white/90 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/80 dark:border-slate-700/80 shadow-xl p-2 space-y-1 z-50"
            >
              <div className="px-3 pt-1 pb-1.5 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  انتخاب مهارت TCF Canada
                </span>
                <span
                  dir="ltr"
                  className="font-en text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700"
                >
                  Esc
                </span>
              </div>

              {TCF_SKILLS.map((skill) => {
                const SkillIcon = skill.icon;
                const isActive = skill.id === activeSkill;
                return (
                  <button
                    key={skill.id}
                    type="button"
                    role="menuitem"
                    onClick={() => handleSelectSkill(skill.id)}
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
                          className={`text-[11px] font-en font-semibold leading-tight text-end truncate ${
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
            href="/practice/tcf-canada/listening/1?mode=simulation"
            onClick={() => {
              setPracticeMode("simulator");
              setExamMode("simulation");
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-sm shadow-blue-500/20 transition-colors whitespace-nowrap"
          >
            <Target className="w-4 h-4 shrink-0" />
            <span>شبیه‌ساز رسمی TCF</span>
          </Link>

          <ExamGuideModal
            examKey="tcf-canada"
            trigger={(open) => (
              <button
                type="button"
                onClick={open}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white bg-white/75 dark:bg-slate-900/75 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/70 backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap"
                title="راهنما و ساختار رسمی آزمون TCF Canada"
              >
                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>راهنما</span>
              </button>
            )}
          />
        </div>
      </header>

      {/* Centered Vertical Bento Task Grid — Unified Glass × Obsidian (Cobalt Blue Accent) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {currentSection.tasks.map((task) => {
          const taskKey = task.href.split("/").pop() || task.code;
          const questionCount = getQuestionCountForTask(
            "tcf",
            currentSection.id,
            taskKey
          );
          const TaskIcon = task.icon;
          const tileStyle = TCF_TILE_STYLES[task.tone];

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

              {/* Level/Task & Question Count Pills */}
              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                <span
                  dir="ltr"
                  className="px-2.5 py-0.5 rounded-full bg-slate-900/6 dark:bg-white/10 font-en font-extrabold text-[11px] text-slate-800 dark:text-slate-200 tracking-tight"
                >
                  {task.badge}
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
                  className="text-base font-black text-slate-900 dark:text-white font-en leading-snug transition-colors group-hover:text-blue-600 dark:group-hover:text-blue-400"
                >
                  {task.title}
                </h3>
                <div
                  className="text-xs font-semibold text-slate-500 dark:text-slate-400 leading-relaxed"
                  dir="rtl"
                >
                  {task.faTitle}
                </div>
              </div>

              {/* Single-Line Timing */}
              <span
                dir="ltr"
                className="inline-flex items-center justify-center gap-1.5 text-[11px] font-en font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap tracking-tight"
              >
                <Clock className="w-3.5 h-3.5 shrink-0 text-blue-500 dark:text-blue-400" />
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
                  className="flex-1 inline-flex items-center justify-center rounded-xl py-2.5 px-3 text-xs sm:text-sm font-semibold bg-slate-900 text-white hover:bg-blue-600 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-blue-500 dark:hover:text-white shadow-sm transition-colors whitespace-nowrap"
                >
                  تمرین آزاد
                </Link>
                <Link
                  href={`${task.href}?mode=simulation`}
                  onClick={() => {
                    setPracticeMode("simulator");
                    setExamMode("simulation");
                  }}
                  title="شبیه‌ساز رسمی FEI: تایمر واقعی و قوانین آزمون رسمی TCF Canada"
                  className="inline-flex items-center justify-center rounded-xl py-2.5 px-3.5 text-xs sm:text-sm font-medium bg-white/80 hover:bg-blue-50 text-slate-700 hover:text-blue-700 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-blue-950/60 dark:hover:text-blue-300 border border-slate-200/80 dark:border-slate-700/70 transition-colors whitespace-nowrap shrink-0"
                >
                  شبیه‌ساز
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      <div className="pt-2">
        <StudyPaceWidget overrideExam="tcf-canada" />
      </div>
    </div>
  );
}

export default function TcfCanadaHubPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-slate-400">
          Chargement TCF Canada...
        </div>
      }
    >
      <TcfCanadaHubContent />
    </Suspense>
  );
}
