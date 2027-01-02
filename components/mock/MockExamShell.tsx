"use client";

import React, { useState } from "react";
import { Clock, Save, ArrowRight, AlertTriangle } from "lucide-react";
import { formatMmSs } from "@/lib/mockEngine";

export interface MockExamShellProps {
  mockTitle: string;
  partLabel: string;
  remainingSec: number;
  totalBlockSec: number;
  itemIndex: number;
  itemTotal: number;
  isSaving?: boolean;
  isLastItem?: boolean;
  onSaveAndExit: () => void;
  onConfirmNext: () => void;
  children: React.ReactNode;
}

export default function MockExamShell({
  mockTitle,
  partLabel,
  remainingSec,
  totalBlockSec,
  itemIndex,
  itemTotal,
  isSaving = false,
  isLastItem = false,
  onSaveAndExit,
  onConfirmNext,
  children,
}: MockExamShellProps) {
  const [showConfirm, setShowConfirm] = useState(false);

  const isLowTime = remainingSec <= 60;

  return (
    <div dir="ltr" className="min-h-screen bg-slate-100 dark:bg-slate-950 flex flex-col">
      {/* Top Bar: Mock Title (left) | MM:SS / MM:SS timer + X of Y counter (right) */}
      <header className="sticky top-0 z-30 w-full bg-[#0f2942] text-white px-4 sm:px-6 py-2.5 shadow-sm">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="font-bold text-xs sm:text-sm tracking-tight truncate">
              {mockTitle}
            </span>
            <span className="hidden sm:inline text-sky-300/60">|</span>
            <span className="text-[11px] sm:text-xs text-sky-200 font-medium truncate">
              {partLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs sm:text-sm shrink-0">
            <div
              className={`inline-flex items-center gap-1.5 font-mono font-bold px-2.5 py-1 rounded-lg ${
                isLowTime
                  ? "bg-rose-600 text-white animate-pulse"
                  : "bg-white/10 text-sky-100"
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {formatMmSs(remainingSec)} / {formatMmSs(totalBlockSec)}
              </span>
            </div>

            <div className="font-mono font-bold text-xs sm:text-sm bg-white/10 px-2.5 py-1 rounded-lg text-white">
              {itemIndex} of {itemTotal}
            </div>
          </div>
        </div>
      </header>

      {/* Exam Content Body (always dir="ltr") */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 py-5 sm:py-7">
        {children}
      </main>

      {/* Bottom Bar: Save and Exit (left) | Next (right) */}
      <footer className="sticky bottom-0 z-30 w-full bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 shadow-[0_-4px_16px_-8px_rgba(15,23,42,0.1)]">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={isSaving}
            onClick={onSaveAndExit}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold transition cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>{isSaving ? "Saving..." : "Save and Exit"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowConfirm(true)}
            className="inline-flex items-center gap-1.5 px-6 py-2 rounded-xl bg-[#0073b1] hover:bg-[#005f94] text-white text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer"
          >
            <span>{isLastItem ? "Finish & Submit Mock" : "Next"}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </footer>

      {/* Official Pearson-style Confirm Modal (YES / NO) */}
      {showConfirm && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mock-confirm-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
            <div className="bg-[#0f2942] text-white px-5 py-3 flex items-center gap-2 font-bold text-sm">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
              <span id="mock-confirm-title">Confirmation</span>
            </div>
            <div className="p-5 sm:p-6 space-y-5">
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {isLastItem
                  ? "Are you sure you want to submit your final answer and finish the Full Mock Test? You will not be able to return to any questions."
                  : "Are you sure you want to submit this answer and move to the next question? You cannot return to previous questions."}
              </p>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowConfirm(false)}
                  className="px-5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  NO
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowConfirm(false);
                    onConfirmNext();
                  }}
                  className="px-5 py-2 rounded-xl bg-[#0073b1] hover:bg-[#005f94] text-white text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer"
                >
                  YES
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
