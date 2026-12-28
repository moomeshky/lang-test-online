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
    ? "bg-white text-[#222222] border-[#8f9ea8] hover:border-[#337ab7] focus:border-[#337ab7] focus:ring-1 focus:ring-[#337ab7]/30"
    : "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-slate-300 dark:border-slate-600 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/20";
  if (isAnswered && !isRevealed) {
    selectStyle = paragon
      ? "bg-[#f4f9fd] text-[#0d4a7a] border-[#337ab7] font-semibold"
      : "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-950 dark:text-indigo-100 border-indigo-500 font-semibold";
  }
  if (isCorrect) {
    selectStyle = paragon
      ? "bg-emerald-50 text-emerald-900 border-emerald-600 font-bold"
      : "bg-emerald-50 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 border-emerald-500 font-bold";
  } else if (isWrong) {
    selectStyle = paragon
      ? "bg-rose-50 text-rose-900 border-rose-600 font-bold"
      : "bg-rose-50 dark:bg-rose-950/70 text-rose-900 dark:text-rose-200 border-rose-500 font-bold";
  }

  const defaultLabel = placeholder ?? "";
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
          className={`appearance-none transition outline-none cursor-pointer disabled:cursor-not-allowed truncate ${
            paragon
              ? compact
                ? "rounded-[3px] border pl-2 pr-6 py-0.5 text-[13px] font-semibold min-w-[68px] shadow-2xs"
                : "rounded-[3px] border pl-2.5 pr-7 py-1 text-[13px] min-w-[148px] max-w-[270px] sm:max-w-[340px] shadow-2xs"
              : compact
              ? "rounded-lg border-2 shadow-2xs pl-2.5 pr-7 py-1 text-xs font-bold min-w-[82px]"
              : "rounded-lg border-2 shadow-2xs pl-3 pr-8 py-1.5 text-xs sm:text-sm min-w-[180px] max-w-[300px] sm:max-w-[360px]"
          } ${selectStyle}`}
        >
          <option value="" disabled className="bg-white text-slate-900">
            {defaultLabel}
          </option>
          {options.map((opt, idx) => (
            <option key={idx} value={String(idx)} className="bg-white text-[#222222]">
              {compact || paragon ? opt : `${String.fromCharCode(65 + idx)}. ${opt}`}
            </option>
          ))}
        </select>
        <span
          className={`pointer-events-none absolute right-0 top-0 bottom-0 flex items-center justify-center ${
            paragon ? "w-6 border-l border-[#c5d0d8] bg-[#f2f5f8]/80 rounded-r-[2px]" : "w-7"
          }`}
          aria-hidden="true"
        >
          <ChevronDown className="w-3.5 h-3.5 text-[#4a5568]" />
        </span>
      </span>

      {isRevealed && correctLetter && !isCorrect && (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 text-[11px] font-bold border border-emerald-400">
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
  revealedItemsMap?: Record<string, boolean>;
  paragon?: boolean;
  onSelect: (itemId: string, optIdx: number) => void;
  className?: string;
}

export function normalizeClozeBlankTokens(raw: string): string {
  return String(raw || "")
    .replace(/\{\{(\d+)\}\}/g, "[[BLANK:$1]]")
    .replace(/\[\s*(\d+)\s*_{2,}\s*\]/g, "[[BLANK:$1]]")
    .replace(/(?<!\[)\[BLANK[_\s:-]*(\d+)\](?!\])/gi, "[[BLANK:$1]]")
    .replace(/(?:^|\s)(\d+)\.\s*\[\[BLANK:\1\]\]/g, " [[BLANK:$1]]");
}

export function CelpipClozeText({
  text,
  itemsByNumber,
  selectedAnswers,
  disabled = false,
  isRevealed = false,
  revealedItemsMap,
  paragon = true,
  onSelect,
  className = "",
}: CelpipClozeTextProps) {
  const normalizedText = normalizeClozeBlankTokens(text).replace(/\r\n/g, "\n").trim();
  const paragraphs = normalizedText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div
      dir="ltr"
      className={`text-[15px] sm:text-[15.5px] leading-[2.15] font-en space-y-3.5 ${
        paragon ? "text-[#222222]" : "text-slate-800 dark:text-slate-100"
      } ${className}`}
    >
      {paragraphs.map((para, pIdx) => {
        const tokens = para.split(/(\[\[BLANK:\d+\]\])/g);
        return (
          <p key={pIdx} className="whitespace-pre-line">
            {tokens.map((tok, idx) => {
              const m = tok.match(/^\[\[BLANK:(\d+)\]\]$/);
              if (!m) {
                return <React.Fragment key={idx}>{tok}</React.Fragment>;
              }
              const blankNum = parseInt(m[1], 10);
              const item = itemsByNumber[blankNum];
              if (!item) {
                return (
                  <span
                    key={idx}
                    className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-200 text-slate-700"
                  >
                    [{blankNum}]
                  </span>
                );
              }
              const itemRevealed = isRevealed || Boolean(revealedItemsMap?.[item.id]);
              return (
                <span key={idx} className="inline-flex items-center gap-1 mx-1 align-middle">
                  <span className="font-semibold text-[#1d557e] text-[13px]">
                    {blankNum}.
                  </span>
                  <CelpipInlineDropdown
                    paragon={paragon}
                    value={selectedAnswers[item.id]}
                    options={item.options}
                    disabled={disabled}
                    isRevealed={itemRevealed}
                    correctIndex={item.correctIndex}
                    onChange={(optIdx) => onSelect(item.id, optIdx)}
                    placeholder=""
                  />
                </span>
              );
            })}
          </p>
        );
      })}
    </div>
  );
}
