"use client";

import React, { useRef, useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { normTaskCode } from "@/lib/questionsRepo";

export interface ExamTaskItem {
  id?: string;
  code?: string;
  title: string;
  titleFa?: string;
  fa?: string;
  badge?: string;
  count?: number;
  href?: string;
}

export interface ExamTaskBarProps {
  items: ExamTaskItem[];
  activeId: string;
  onSelect?: (id: string) => void;
  basePath?: string;
  counts?: Record<string, number>;
  loading?: boolean;
  className?: string;
}

/**
 * Intelligent parser that extracts standard acronyms and concise labels
 * for PTE Core, CELPIP, TCF Canada, TEF Canada, and custom tasks.
 */
export function parseTaskDisplay(
  taskCode: string,
  rawTitle: string
): { acronym: string; label: string } {
  let acronym = "";
  let label = "";

  // 1. PTE-style dash separator: e.g. "RA — Read Aloud"
  if (rawTitle.includes(" — ")) {
    const [left, ...rest] = rawTitle.split(" — ");
    acronym = left.trim();
    label = rest.join(" — ").trim() || left.trim();
  }
  // 2. Colon / Hyphen separator: e.g. "Task 1: Giving Advice", "Part 1: Reading Correspondence", "Tâche 1: Entretien dirigé"
  else {
    const colonMatch = rawTitle.match(
      /^(Task\s*\d+|Part\s*\d+|Tâche\s*\d+|Section\s*[A-Z])[:\s-]+(.*)$/i
    );
    if (colonMatch) {
      const rawPrefix = colonMatch[1].trim();
      let prefix = rawPrefix;
      const normalizedCode = taskCode.toLowerCase().replace(/[-_]/g, "");

      // CELPIP short codes: S1..S8, W1..W2, R1..R4, L1..L6
      if (normalizedCode.startsWith("celpips")) {
        prefix = `S${normalizedCode.replace("celpips", "")}`;
      } else if (normalizedCode.startsWith("celpipw")) {
        prefix = `W${normalizedCode.replace("celpipw", "")}`;
      } else if (normalizedCode.startsWith("celpipr")) {
        prefix = `R${normalizedCode.replace("celpipr", "")}`;
      } else if (normalizedCode.startsWith("celpipl")) {
        prefix = `L${normalizedCode.replace("celpipl", "")}`;
      }
      // TCF short codes: T1..T3
      else if (
        normalizedCode.startsWith("tcfeo") ||
        normalizedCode.startsWith("tcfee")
      ) {
        prefix = `T${normalizedCode.slice(-1)}`;
      }
      // TEF short codes: Sec A / Sec B
      else if (normalizedCode.startsWith("tef")) {
        if (normalizedCode.includes("eo1") || normalizedCode.endsWith("a")) {
          prefix = "Sec A";
        } else if (
          normalizedCode.includes("eo2") ||
          normalizedCode.endsWith("b")
        ) {
          prefix = "Sec B";
        }
      }

      let restLabel = colonMatch[2].trim();
      // Strip trailing word counts like "(60–120 mots)" or "(150 to 200 words)"
      restLabel = restLabel
        .replace(/\s*\([^)]*(mots?|words?|کلمه)[^)]*\)/gi, "")
        .trim();

      acronym = prefix;
      label = restLabel || rawTitle;
    } else {
      // 3. Fallback checks based on taskCode
      const codeUpper = taskCode.toUpperCase().replace(/[-_]/g, "");
      if (codeUpper.length <= 4) {
        acronym = codeUpper;
        label = rawTitle;
      } else if (codeUpper.includes("CE")) {
        acronym = "CE";
        label = rawTitle;
      } else if (codeUpper.includes("CO")) {
        acronym = "CO";
        label = rawTitle;
      } else {
        acronym = rawTitle.slice(0, 3).toUpperCase();
        label = rawTitle;
      }
    }
  }

  // Abbreviate overly long labels to prevent text crowding & clipping
  const lowerLabel = label.toLowerCase();
  if (lowerLabel === "answer short question") {
    label = "Short Question";
  } else if (lowerLabel === "respond to a situation") {
    label = "Situation";
  } else if (lowerLabel.includes("summarize written text")) {
    label = "Summarize Text";
  } else if (lowerLabel.includes("write an email") || lowerLabel.includes("writing an email")) {
    label = "Write Email";
  } else if (lowerLabel.includes("responding to survey")) {
    label = "Survey";
  } else if (lowerLabel.includes("listening to problem solving")) {
    label = "Problem Solving";
  } else if (lowerLabel.includes("listening to a daily life")) {
    label = "Daily Life";
  } else if (lowerLabel.includes("listening for information")) {
    label = "Information";
  } else if (lowerLabel.includes("listening to a news item")) {
    label = "News Item";
  } else if (lowerLabel.includes("listening to a discussion")) {
    label = "Discussion";
  } else if (lowerLabel.includes("listening for viewpoints")) {
    label = "Viewpoints";
  } else if (lowerLabel.includes("reading correspondence")) {
    label = "Correspondence";
  } else if (lowerLabel.includes("reading to apply a diagram")) {
    label = "Apply Diagram";
  } else if (lowerLabel.includes("reading for information")) {
    label = "Information";
  } else if (lowerLabel.includes("reading for viewpoints")) {
    label = "Viewpoints";
  } else if (lowerLabel.includes("reading & writing: fill in the blanks")) {
    label = "Fill Blanks (RW)";
  } else if (lowerLabel.includes("reading: fill in the blanks")) {
    label = "Fill Blanks (R)";
  } else if (lowerLabel.includes("listening: fill in the blanks")) {
    label = "Fill Blanks (L)";
  } else if (lowerLabel.includes("multiple choice, multiple answers")) {
    label = "Multiple Choice";
  } else if (lowerLabel.includes("multiple choice, single answer")) {
    label = "Single Choice";
  } else if (lowerLabel.includes("re-order paragraphs")) {
    label = "Re-order";
  } else if (lowerLabel.includes("highlight incorrect words")) {
    label = "Incorrect Words";
  } else if (lowerLabel.includes("write from dictation")) {
    label = "Dictation";
  } else if (lowerLabel.includes("summarize spoken text")) {
    label = "Summarize Spoken";
  }

  return { acronym, label };
}

/**
 * ExamTaskBar: Centralized source-of-truth task navigation bar across PTE, CELPIP, TCF, and TEF.
 * Enforces clean LTR ordering inside each tab and prevents overly narrow truncation.
 */
export default function ExamTaskBar({
  items,
  activeId,
  onSelect,
  basePath,
  counts = {},
  loading = false,
  className = "",
}: ExamTaskBarProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const activeBtnRef = useRef<HTMLAnchorElement | HTMLButtonElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  // Check scroll positions when bar overflows horizontally
  const checkScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    const maxScroll = scrollWidth - clientWidth;
    if (maxScroll <= 4) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    setCanScrollLeft(scrollLeft > 5);
    setCanScrollRight(scrollLeft < maxScroll - 5);
  }, []);

  useEffect(() => {
    checkScroll();
    const el = scrollRef.current;
    if (!el) return;

    el.addEventListener("scroll", checkScroll, { passive: true });
    window.addEventListener("resize", checkScroll);
    return () => {
      el.removeEventListener("scroll", checkScroll);
      window.removeEventListener("resize", checkScroll);
    };
  }, [checkScroll, items]);

  // Auto-scroll active item into view when overflowing
  useEffect(() => {
    if (activeBtnRef.current) {
      activeBtnRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "nearest",
      });
    }
  }, [activeId]);

  const handleScroll = (direction: "left" | "right") => {
    const el = scrollRef.current;
    if (!el) return;
    const scrollAmount = 220;
    el.scrollBy({
      left: direction === "left" ? -scrollAmount : scrollAmount,
      behavior: "smooth",
    });
  };

  if (!items || items.length === 0) return null;

  return (
    <div
      dir="ltr"
      className={`relative w-full border-y border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-1 sm:p-1.5 rounded-2xl ${className}`}
    >
      {/* Scroll Left Button */}
      {canScrollLeft && (
        <button
          type="button"
          aria-label="Scroll left"
          onClick={() => handleScroll("left")}
          className="absolute left-1.5 top-1/2 -translate-y-1/2 z-10 flex items-center justify-center w-6 h-6 rounded-full bg-white/95 dark:bg-slate-800/95 border border-slate-200 dark:border-slate-700 shadow-md text-slate-700 dark:text-slate-200 transition cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Fluid LTR row: wraps cleanly or scrolls without truncating English titles */}
      <div
        ref={scrollRef}
        dir="ltr"
        className="w-full flex items-center gap-1.5 md:gap-2 overflow-x-auto no-scrollbar py-0.5 px-0.5 scroll-smooth"
      >
        {items.map((t) => {
          const itemKey = t.id || t.code || "";
          const isActive = normTaskCode(itemKey) === normTaskCode(activeId);
          const count = t.count ?? counts[itemKey] ?? counts[normTaskCode(itemKey)];
          const { acronym, label } = parseTaskDisplay(itemKey, t.title);

          const innerContent = (
            <>
              {/* Bold Acronym */}
              <span
                className={`font-mono font-black text-xs md:text-sm tracking-tight shrink-0 ${
                  isActive ? "text-white" : "text-slate-900 dark:text-slate-100"
                }`}
              >
                {acronym}
              </span>

              {/* Dot Separator */}
              <span
                className={`text-[10px] shrink-0 opacity-40 select-none ${
                  isActive ? "text-white" : "text-slate-400"
                }`}
              >
                ·
              </span>

              {/* Clean Concise Label */}
              <span
                className={`font-medium tracking-tight whitespace-nowrap ${
                  isActive
                    ? "text-white font-semibold"
                    : "text-slate-600 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white"
                }`}
              >
                {label}
              </span>

              {/* Numeric Counter Badge */}
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] md:text-[11px] font-mono font-bold shrink-0 transition-colors ${
                  isActive
                    ? "bg-white/25 text-white"
                    : "bg-[var(--theme-surface)] text-[var(--theme-primary)] dark:text-[var(--theme-accent)] border border-[var(--theme-accent)]/20 group-hover:bg-[var(--theme-accent)]/15"
                }`}
              >
                {loading ? "…" : count !== undefined ? count : "—"}
              </span>
            </>
          );

          const sharedClasses = `group flex-1 shrink-0 min-w-fit h-10 md:h-11 px-3 py-1.5 md:py-2 inline-flex items-center justify-center gap-1.5 rounded-xl text-xs md:text-sm transition-all whitespace-nowrap cursor-pointer select-none border ${
            isActive
              ? "bg-[var(--theme-primary)] text-white border-[var(--theme-primary)] shadow-sm ring-1 ring-[var(--theme-accent)]/30"
              : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-[var(--theme-primary)]/50 hover:bg-slate-50 dark:hover:bg-slate-800/80 shadow-2xs"
          }`;

          const resolvedHref = t.href || (basePath ? `${basePath}?task=${itemKey}` : undefined);

          if (resolvedHref) {
            return (
              <Link
                key={itemKey}
                ref={isActive ? (activeBtnRef as any) : undefined}
                dir="ltr"
                href={resolvedHref}
                onClick={() => onSelect?.(itemKey)}
                className={sharedClasses}
                title={t.titleFa || t.fa || t.title}
              >
                {innerContent}
              </Link>
            );
          }

          return (
            <button
              key={itemKey}
              ref={isActive ? (activeBtnRef as any) : undefined}
              dir="ltr"
              type="button"
              onClick={() => onSelect?.(itemKey)}
              className={sharedClasses}
              title={t.titleFa || t.fa || t.title}
            >
              {innerContent}
            </button>
          );
        })}
      </div>

      {/* Scroll Right Button */}
      {canScrollRight && (
        <button
          type="button"
          aria-label="Scroll right"
          onClick={() => handleScroll("right")}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 z-10 flex items-center justify-center w-6 h-6 rounded-full bg-white/95 dark:bg-slate-800/95 border border-slate-200 dark:border-slate-700 shadow-md text-slate-700 dark:text-slate-200 transition cursor-pointer"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
