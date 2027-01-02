"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  Mic,
  PenTool,
  BookOpen,
  Headphones,
  Target,
  Compass,
  LayoutGrid,
} from "lucide-react";
import {
  ADMIN_EXAM_REGISTRY,
  type AdminExamKey,
  type AdminTaskCapability,
} from "@/lib/adminExamRegistry";

const PTE_ROUTE_SLUGS: Record<string, string> = {
  ra: "read_aloud",
  rs: "repeat_sentence",
  di: "describe_image",
  rts: "respond_situation",
  asq: "answer_short_question",
  swt: "summarize_written_text",
  we: "write_email",
};

const SKILL_COLUMNS: Array<{
  key: "speaking" | "writing" | "reading" | "listening";
  title: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: "speaking", title: "Speaking", icon: Mic },
  { key: "writing", title: "Writing", icon: PenTool },
  { key: "reading", title: "Reading", icon: BookOpen },
  { key: "listening", title: "Listening", icon: Headphones },
];

function buildTaskPracticeHref(examKey: AdminExamKey, task: AdminTaskCapability): string {
  if (examKey === "celpip") {
    const m = task.code.match(/(\d+)$/);
    const num = m ? m[1] : "1";
    return `/practice/celpip/${task.skill}/${num}`;
  }
  if (examKey === "pte") {
    const slug = PTE_ROUTE_SLUGS[task.code] || task.code;
    return `/practice/pte-core/${task.skill}/${slug}`;
  }
  // TCF Canada
  const m = task.code.match(/(\d+)$/);
  const num = m ? m[1] : "1";
  return `/practice/tcf-canada/${task.skill}/${num}`;
}

const CONCISE_TASK_NAMES: Record<string, string> = {
  fib_rw: "FIB (R&W)",
  fib_r: "FIB (Reading)",
  fib_l: "FIB (Listening)",
  mcm_r: "Multiple Choice (Multi)",
  mcs_r: "Multiple Choice (Single)",
  mcm_l: "Multiple Choice (Multi)",
  mcs_l: "Multiple Choice (Single)",
  celpip_s3: "Describing a Scene",
};

function getCleanTaskName(task: AdminTaskCapability): string {
  if (CONCISE_TASK_NAMES[task.code]) return CONCISE_TASK_NAMES[task.code];
  const parts = task.label.split("—");
  if (parts.length > 1) return parts.slice(1).join("—").trim();
  return task.label;
}

function getExamLinks(examKey: AdminExamKey): {
  hubHref: string;
  mockHref: string | null;
  mockLabel: string;
  accentText: string;
  accentPill: string;
  accentHover: string;
} {
  if (examKey === "celpip") {
    return {
      hubHref: "/practice/celpip",
      mockHref: "/practice/celpip/mocks",
      mockLabel: "Full Mock Tests (1–28)",
      accentText: "text-rose-600 dark:text-rose-400",
      accentPill:
        "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70",
      accentHover: "hover:bg-rose-50/70 dark:hover:bg-rose-950/40",
    };
  }
  if (examKey === "tcf") {
    return {
      hubHref: "/practice/tcf-canada",
      mockHref: null,
      mockLabel: "",
      accentText: "text-blue-600 dark:text-blue-400",
      accentPill:
        "bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800/70",
      accentHover: "hover:bg-blue-50/70 dark:hover:bg-blue-950/40",
    };
  }
  return {
    hubHref: "/practice/pte-core",
    mockHref: "/mock/pte-core",
    mockLabel: "Full Mock Tests (65 Items)",
    accentText: "text-indigo-600 dark:text-indigo-400",
    accentPill:
      "bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/70",
    accentHover: "hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40",
  };
}

export interface PracticeMegaMenuProps {
  examKey: AdminExamKey;
}

export default function PracticeMegaMenu({ examKey }: PracticeMegaMenuProps) {
  const pathname = usePathname() || "";
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const examMeta = ADMIN_EXAM_REGISTRY[examKey];
  const links = getExamLinks(examKey);

  const grouped = useMemo(() => {
    const map: Record<"speaking" | "writing" | "reading" | "listening", AdminTaskCapability[]> = {
      speaking: [],
      writing: [],
      reading: [],
      listening: [],
    };
    for (const t of examMeta.tasks) {
      map[t.skill].push(t);
    }
    return map;
  }, [examMeta]);

  // Auto-close on route change
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Auto-close on Escape or outside click
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onMouseDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onMouseDown);
    };
  }, [open]);

  const handleMouseEnter = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setOpen(true);
  };

  const handleMouseLeave = () => {
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 140);
  };

  const isPracticeRoute = pathname.startsWith("/practice/") || pathname.startsWith("/mock/");

  return (
    <div
      ref={containerRef}
      className="relative hidden md:block shrink-0"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((p) => !p)}
        className={`inline-flex items-center gap-1.5 h-10 px-3 rounded-xl text-xs font-bold transition border whitespace-nowrap cursor-pointer ${
          open || isPracticeRoute
            ? `${links.accentPill} shadow-2xs`
            : "bg-surface hover:bg-surface/80 text-text-main border-card-border"
        }`}
      >
        <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
        <span>تمرین‌ها</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={`${examMeta.label} Practice Menu`}
          className="fixed inset-x-0 top-[70px] mx-auto w-[min(96vw,1080px)] rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden z-[90]"
        >
          {/* 4-Column Task Grid (dir="ltr" for clean English task names & codes) */}
          <div
            dir="ltr"
            className="grid grid-cols-2 lg:grid-cols-4 gap-5 p-5 sm:p-6"
          >
            {SKILL_COLUMNS.map((col) => {
              const Icon = col.icon;
              const items = grouped[col.key];
              return (
                <div key={col.key} className="space-y-2.5 min-w-0">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                    <div className="flex items-center gap-1.5 font-en font-extrabold text-xs text-slate-900 dark:text-white">
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${links.accentText}`} />
                      <span>{col.title}</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400">
                      {items.length}
                    </span>
                  </div>

                  <ul className="space-y-1">
                    {items.map((task) => {
                      const href = buildTaskPracticeHref(examKey, task);
                      const active = pathname === href || pathname.startsWith(`${href}?`);
                      return (
                        <li key={task.code}>
                          <Link
                            href={href}
                            role="menuitem"
                            onClick={() => setOpen(false)}
                            className={`group flex items-center gap-2 px-2 py-1.5 rounded-xl text-xs transition ${
                              active
                                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-bold"
                                : `text-slate-700 dark:text-slate-200 ${links.accentHover}`
                            }`}
                          >
                            <span
                              className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-extrabold border shrink-0 ${
                                active
                                  ? "bg-white/15 border-white/20 text-white dark:bg-slate-900/15 dark:text-slate-950 dark:border-slate-900/20"
                                  : links.accentPill
                              }`}
                            >
                              {task.short}
                            </span>
                            <span className="font-en font-medium leading-tight whitespace-nowrap">
                              {getCleanTaskName(task)}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>

          {/* Sleek Bottom Footer Strip */}
          <div
            dir="ltr"
            className="px-5 sm:px-6 py-3 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 font-en font-semibold">
              <span>Active Exam:</span>
              <span className={`font-extrabold ${links.accentText}`}>
                {examMeta.label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href={links.hubHref}
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-en font-bold transition"
              >
                <Compass className="w-3.5 h-3.5 shrink-0" />
                <span>Exam Hub</span>
              </Link>

              {links.mockHref && (
                <Link
                  href={links.mockHref}
                  onClick={() => setOpen(false)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl font-en font-bold text-white shadow-xs transition ${
                    examKey === "celpip"
                      ? "bg-rose-600 hover:bg-rose-700"
                      : "bg-indigo-600 hover:bg-indigo-700"
                  }`}
                >
                  <Target className="w-3.5 h-3.5 shrink-0" />
                  <span>{links.mockLabel}</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Collapsible Mobile Practice Accordion for the TopNav mobile drawer (< 640px safe).
 */
export function MobilePracticeAccordion({
  examKey,
  onNavigate,
}: {
  examKey: AdminExamKey;
  onNavigate: () => void;
}) {
  const [expandedSkill, setExpandedSkill] = useState<string | null>(null);
  const examMeta = ADMIN_EXAM_REGISTRY[examKey];
  const links = getExamLinks(examKey);

  const grouped = useMemo(() => {
    const map: Record<"speaking" | "writing" | "reading" | "listening", AdminTaskCapability[]> = {
      speaking: [],
      writing: [],
      reading: [],
      listening: [],
    };
    for (const t of examMeta.tasks) {
      map[t.skill].push(t);
    }
    return map;
  }, [examMeta]);

  return (
    <div className="col-span-2 pt-2 mt-1 border-t border-card-border space-y-1.5">
      <div className="text-[11px] font-extrabold text-text-muted px-1">
        📚 دسترسی سریع به تسک‌ها ({examMeta.shortLabel})
      </div>

      {SKILL_COLUMNS.map((col) => {
        const Icon = col.icon;
        const items = grouped[col.key];
        const isOpen = expandedSkill === col.key;
        return (
          <div
            key={col.key}
            className="rounded-xl border border-card-border bg-surface/60 overflow-hidden"
          >
            <button
              type="button"
              onClick={() => setExpandedSkill(isOpen ? null : col.key)}
              dir="ltr"
              className="w-full px-3 py-2 flex items-center justify-between text-xs font-en font-bold text-text-main cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Icon className={`w-3.5 h-3.5 shrink-0 ${links.accentText}`} />
                <span>{col.title}</span>
                <span className="text-[10px] font-mono text-text-muted">({items.length})</span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-text-muted transition-transform ${
                  isOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {isOpen && (
              <div dir="ltr" className="px-2 pb-2 space-y-1 border-t border-card-border/60 pt-1.5">
                {items.map((task) => (
                  <Link
                    key={task.code}
                    href={buildTaskPracticeHref(examKey, task)}
                    onClick={onNavigate}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-text-main hover:bg-card transition"
                  >
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold border shrink-0 ${links.accentPill}`}
                    >
                      {task.short}
                    </span>
                    <span className="truncate font-en">{getCleanTaskName(task)}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
