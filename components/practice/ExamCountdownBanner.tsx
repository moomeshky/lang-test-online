"use client";

import React from "react";
import { usePlatform } from "@/components/PlatformContext";
import { Clock, Play, Pause, RotateCcw, AlertTriangle, ShieldCheck } from "lucide-react";

interface ExamCountdownBannerProps {
    seconds: number;
    isRunning: boolean;
    onTogglePause?: () => void;
    onReset?: () => void;
    examTitle?: string;
    className?: string;
}

export function formatTimeMMSS(sec: number): string {
    const s = Math.max(0, Math.floor(sec));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function ExamCountdownBanner({
    seconds,
    isRunning,
    onTogglePause,
    onReset,
    examTitle = "Standardized Task",
    className = "",
}: ExamCountdownBannerProps) {
    const { examMode, activeLanguage } = usePlatform();
    const isFrench = activeLanguage === "fr";
    const isCriticalTime = seconds <= 60 && seconds > 0;
    const isTimeExpired = seconds <= 0;

    if (examMode === "simulation") {
        // Strict Simulation Aesthetic: Crisp borders, unpauseable timer, shifts to red <60s
        return (
            <div
                className={`w-full transition-all duration-300 rounded-sm border select-none ${
                    isCriticalTime || isTimeExpired
                        ? "bg-rose-600 text-white border-rose-700 shadow-md animate-pulse"
                        : "bg-slate-900 text-white border-slate-700 shadow-sm"
                } p-3 flex flex-wrap items-center justify-between gap-3 ${className}`}
            >
                <div className="flex items-center gap-2.5">
                    <div
                        className={`p-1.5 rounded-sm ${
                            isCriticalTime || isTimeExpired
                                ? "bg-white/20 text-white"
                                : "bg-amber-500/20 text-amber-300"
                        }`}
                    >
                        {isCriticalTime || isTimeExpired ? (
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                        ) : (
                            <Clock className="w-4 h-4 shrink-0" />
                        )}
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="font-extrabold text-xs uppercase tracking-wider">
                                {isCriticalTime
                                    ? isFrench
                                        ? "TEMPS CRITIQUE - MOINS D'UNE MINUTE !"
                                        : "CRITICAL TIME - LESS THAN 60 SECONDS!"
                                    : isFrench
                                    ? "Chronomètre Officiel Non Pausable"
                                    : "Strict Non-Pauseable Exam Timer"}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-white/10 font-mono">
                                {isFrench ? "Mode Examen" : "Lockdown Mode"}
                            </span>
                        </div>
                        <p className="text-[11px] opacity-80 leading-tight">
                            {isFrench
                                ? "Le temps continue de s'écouler. L'assistance et les réponses types sont verrouillées."
                                : "Uninterrupted countdown. Hints, answers, and audio replay are strictly locked."}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <div className="text-right">
                        <span className="block text-[10px] uppercase font-bold tracking-wider opacity-75">
                            {isFrench ? "Temps Restant" : "Time Remaining"}
                        </span>
                        <span className="font-mono font-black text-xl sm:text-2xl tracking-wider">
                            {formatTimeMMSS(seconds)}
                        </span>
                    </div>
                </div>
            </div>
        );
    }

    // Practice Mode Aesthetic: Soft rounded corners (rounded-xl), relaxed padding, pause & reset allowed
    return (
        <div
            className={`w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3 ${className}`}
        >
            <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300">
                    <Clock className="w-5 h-5" />
                </div>
                <div>
                    <div className="flex items-center gap-2">
                        <h4 className="font-bold text-xs sm:text-sm text-slate-800 dark:text-slate-100">
                            {isFrench ? "Mode Entraînement Libre" : "Practice Session (Self-Paced)"}
                        </h4>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            {isFrench ? "Pausable" : "Pauseable"}
                        </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isFrench
                            ? "Entraînez-vous sans stress. Vous pouvez mettre le temps en pause ou le réinitialiser à tout moment."
                            : "Relaxed testing. You can pause, review sample answers, or reset the clock anytime."}
                    </p>
                </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
                <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center shadow-xs">
                    <span className="block text-[9px] uppercase font-bold tracking-wider text-slate-400">
                        {isFrench ? "Chrono" : "Timer"}
                    </span>
                    <span className="font-mono font-bold text-base sm:text-lg text-slate-900 dark:text-slate-100">
                        {formatTimeMMSS(seconds)}
                    </span>
                </div>

                {onTogglePause && (
                    <button
                        type="button"
                        onClick={onTogglePause}
                        className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                        title={isRunning ? "Pause Timer" : "Start Timer"}
                    >
                        {isRunning ? (
                            <>
                                <Pause className="w-3.5 h-3.5 text-amber-500" />
                                <span className="hidden sm:inline">{isFrench ? "Pause" : "Pause"}</span>
                            </>
                        ) : (
                            <>
                                <Play className="w-3.5 h-3.5 text-emerald-500" />
                                <span className="hidden sm:inline">{isFrench ? "Reprendre" : "Resume"}</span>
                            </>
                        )}
                    </button>
                )}

                {onReset && (
                    <button
                        type="button"
                        onClick={onReset}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white transition shadow-xs cursor-pointer"
                        title={isFrench ? "Réinitialiser" : "Reset Timer"}
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                )}
            </div>
        </div>
    );
}

