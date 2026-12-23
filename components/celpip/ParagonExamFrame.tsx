"use client";

import React from "react";

export interface ParagonInstructionHeaderProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Official Paragon CELPIP instruction header with circular blue-grey info icon `i`
 * and deep CELPIP navy blue (#1d557e) bold typography.
 */
function dedupeTaskHeader(raw?: string): string {
  if (!raw) return "";
  let t = String(raw).replace(/\s+/g, " ").trim();
  t = t.replace(/\b((?:Task|Part)\s*\d+)\s*[:\-–]\s*\1\s*[:\-–]\s*/gi, "$1: ");
  t = t.replace(/\b((?:Speaking|Writing|Reading|Listening)\s+(?:Task|Part)\s*\d+)\s*[:\-–]\s*(?:Task|Part)\s*\d+\s*[:\-–]\s*/gi, "$1: ");
  return t.replace(/\s{2,}/g, " ").replace(/[:\-–]\s*[:\-–]/g, ":").trim();
}

export function ParagonInstructionHeader({
  children,
  className = "",
}: ParagonInstructionHeaderProps) {
  return (
    <div
      dir="ltr"
      className={`flex items-start gap-2 text-[14px] sm:text-[15px] font-bold text-[#1d557e] font-en leading-snug ${className}`}
    >
      <span className="w-5 h-5 rounded-full bg-[#4e79a7] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-0.5 font-serif">
        i
      </span>
      <span>{children}</span>
    </div>
  );
}

export interface ParagonExamFrameProps {
  title: string;
  rightHeaderContent?: React.ReactNode;
  leftFooterContent?: React.ReactNode;
  rightFooterContent?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Authentic Paragon CELPIP-General desktop exam window:
 * - Centered 980px max-width, crisp 1px #cccccc border, sharp 0px corners
 * - 44px silver-grey gradient top header bar (#eeeef3 -> #d7dbe0)
 * - 44px silver-grey gradient bottom footer bar
 */
export function ParagonExamFrame({
  title,
  rightHeaderContent,
  leftFooterContent,
  rightFooterContent,
  children,
  className = "",
}: ParagonExamFrameProps) {
  return (
    <div
      style={{ colorScheme: "light" }}
      className={`max-w-7xl w-full mx-auto bg-white text-[#333333] border border-[#cccccc] shadow-sm flex flex-col ${className}`}
    >
      {/* Official Top Silver-Grey Header Bar */}
      <div
        dir="ltr"
        className="min-h-[44px] px-4 py-1.5 bg-gradient-to-b from-[#eeeef3] to-[#d7dbe0] border-b border-[#c6cbd1] flex flex-wrap items-center justify-between gap-2 select-none"
      >
        <div className="text-[13px] sm:text-[14px] font-semibold text-[#53565a] font-en truncate">
          {dedupeTaskHeader(title)}
        </div>
        {rightHeaderContent && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {rightHeaderContent}
          </div>
        )}
      </div>

      {/* Exam Viewport */}
      <div className="flex-1 bg-white text-[#333333]">{children}</div>

      {/* Official Bottom Silver-Grey Footer Bar */}
      {(leftFooterContent || rightFooterContent) && (
        <div
          dir="ltr"
          className="min-h-[44px] px-4 py-1.5 bg-gradient-to-b from-[#eeeef3] to-[#d7dbe0] border-t border-[#c6cbd1] flex flex-wrap items-center justify-between gap-2 select-none"
        >
          <div className="flex items-center gap-2">{leftFooterContent}</div>
          <div className="flex items-center gap-2">{rightFooterContent}</div>
        </div>
      )}
    </div>
  );
}
