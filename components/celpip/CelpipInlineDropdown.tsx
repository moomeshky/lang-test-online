"use client";

import React from "react";
import { ChevronDown } from "lucide-react";

export interface CelpipInlineDropdownProps {
  value: number | undefined;
  options: string[];
  disabled?: boolean;
  isRevealed?: boolean;
  correctIndex?: number | null;
  onChange: (idx: number) => void;
  placeholder?: string;
  compact?: boolean;
  paragon?: boolean;
  className?: string;
}

export function CelpipInlineDropdown({
  value,
  options,
  disabled = false,
  isRevealed = false,
  correctIndex = null,
  onChange,
  placeholder,
  compact = false,
  paragon = false,
  className = "",
}: CelpipInlineDropdownProps) {
  const isAnswered = typeof value === "number" && value >= 0;
  const isCorrect =
    isRevealed &&
    correctIndex !== null &&
    correctIndex !== undefined &&
    value === correctIndex;
  const isWrong =
    isRevealed &&
    correctIndex !== null &&
    correctIndex !== undefined &&
    isAnswered &&
    value !== correctIndex;

  let selectStyle = paragon
    ? "bg-white text-[#333333] border-[#a8b5bf] focus:border-[#337ab7] focus:ring-1 focus:ring-[#337ab7]/30"
    : "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-slate-300 dark:border-slate-600 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/20";
  if (isAnswered && !isRevealed) {
    selectStyle = paragon
      ? "bg-white text-[#1d557e] border-[#337ab7] font-semibold"
      : "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-950 dark:text-indigo-100 border-indigo-500 font-semibold";
  }
  if (isCorrect) {
    selectStyle =
      "bg-emerald-50 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 border-emerald-500 font-bold";
  } else if (isWrong) {
    selectStyle =
      "bg-rose-50 dark:bg-rose-950/70 text-rose-900 dark:text-rose-200 border-rose-500 font-bold";
  }

  const defaultLabel = placeholder ?? (compact ? "—" : "Select an answer…");
  const correctLetter =
    correctIndex !== null && correctIndex !== undefined && correctIndex >= 0
      ? options[correctIndex] || String(correctIndex + 1)
      : null;

  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 align-middle ${className}`} dir="ltr">
      <span className={`relative inline-flex items-center ${compact ? "" : "max-w-full"}`}>
        <select
          disabled={disabled}
          value={isAnswered ? String(value) : ""}
          onChange={(e) => {
            const v = e.target.value;
            if (v !== "") onChange(parseInt(v, 10));
          }}
          aria-label="Drop-down answer selector"
          className={`appearance-none transition outline-none cursor-pointer disabled:cursor-not-allowed ${
            paragon
              ? compact
                ? "rounded-[2px] border pl-2 pr-6 py-0.5 text-[13px] font-semibold min-w-[68px]"
                : "rounded-[2px] border pl-2.5 pr-7 py-0.5 text-[13px] min-w-[150px] max-w-full"
              : compact
              ? "rounded-lg border-2 shadow-2xs pl-2.5 pr-7 py-1 text-xs font-bold min-w-[82px]"
              : "rounded-lg border-2 shadow-2xs pl-3 pr-8 py-1.5 text-xs sm:text-sm min-w-[200px] max-w-full"
          } ${selectStyle}`}
        >
          <option value="" disabled>
            {defaultLabel}
          </option>
          {options.map((opt, idx) => (
            <option key={idx} value={String(idx)}>
              {compact ? opt : `${String.fromCharCode(65 + idx)}. ${opt}`}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none w-4 h-4 text-slate-500 dark:text-slate-400 absolute right-2 top-1/2 -translate-y-1/2"
          aria-hidden="true"
        />
      </span>

      {isRevealed && correctLetter && !isCorrect && (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold border border-emerald-300 dark:border-emerald-700">
          ✓ {correctLetter}
        </span>
      )}
    </span>
  );
}

export interface CelpipClozeItemRef {
  id: string;
  options: string[];
  correctIndex: number | null;
}

export interface CelpipClozeTextProps {
  text: string;
  itemsByNumber: Record<number, CelpipClozeItemRef>;
  selectedAnswers: Record<string, number>;
  disabled?: boolean;
  isRevealed?: boolean;
  onSelect: (itemId: string, optIdx: number) => void;
  className?: string;
}

export function CelpipClozeText({
  text,
  itemsByNumber,
  selectedAnswers,
  disabled = false,
  isRevealed = false,
  onSelect,
  className = "",
}: CelpipClozeTextProps) {
  const tokens = String(text || "").split(/(\[\[BLANK:\d+\]\])/g);

  return (
    <div
      dir="ltr"
      className={`text-xs sm:text-sm leading-8 text-slate-800 dark:text-slate-100 whitespace-pre-line ${className}`}
    >
      {tokens.map((tok, idx) => {
        const m = tok.match(/^\[\[BLANK:(\d+)\]\]$/);
        if (!m) {
          return <React.Fragment key={idx}>{tok}</React.Fragment>;
        }
        const blankNum = parseInt(m[1], 10);
        const item = itemsByNumber[blankNum];
        if (!item) {
          return (
            <span key={idx} className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800">
              [{blankNum}]
            </span>
          );
        }
        return (
          <span key={idx} className="inline-flex items-center gap-1 mx-1 align-middle">
            <span className="px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 font-mono text-[10px] font-bold">
              {blankNum}
            </span>
            <CelpipInlineDropdown
              value={selectedAnswers[item.id]}
              options={item.options}
              disabled={disabled}
              isRevealed={isRevealed}
              correctIndex={item.correctIndex}
              onChange={(optIdx) => onSelect(item.id, optIdx)}
              placeholder={`#${blankNum} Select…`}
            />
          </span>
        );
      })}
    </div>
  );
}
