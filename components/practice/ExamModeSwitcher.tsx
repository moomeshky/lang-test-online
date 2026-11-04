"use client";

import React from "react";
import { usePlatform, type ExamMode } from "@/components/PlatformContext";
import { BookOpen, Trophy, Clock, ShieldCheck, Sparkles, AlertCircle } from "lucide-react";

interface ExamModeSwitcherProps {
    className?: string;
    isFrench?: boolean;
    onChange?: (mode: ExamMode) => void;
}

export default function ExamModeSwitcher({
    className = "",
    isFrench = false,
    onChange,
}: ExamModeSwitcherProps) {
    const { examMode, setExamMode, activeLanguage, activeExam } = usePlatform();

    const isFr = isFrench || activeLanguage === "fr" || activeExam === "TCF" || activeExam === "TEF";

    const handleSelect = (mode: ExamMode) => {
        setExamMode(mode);
        onChange?.(mode);
    };

    return (
        <div className={`w-full max-w-3xl mx-auto ${className}`}>
            {/* Segmented Switcher Control */}
            <div className="bg-slate-200/80 dark:bg-slate-800/80 p-1.5 rounded-2xl border border-slate-300/80 dark:border-slate-700/80 shadow-inner flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 transition-all">
                {/* Practice Mode Button */}
                <button
                    type="button"
                    onClick={() => handleSelect("practice")}
                    className={`flex-1 py-3 px-4 min-h-[44px] rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2.5 transition-all duration-200 cursor-pointer touch-manipulation ${
                        examMode === "practice"
                            ? "bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-md border border-slate-200/60 dark:border-slate-700 scale-[1.01]"
                            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/40 dark:hover:bg-slate-700/40"
                    }`}
                >
                    <BookOpen className={`w-4 h-4 shrink-0 ${examMode === "practice" ? "text-indigo-600 dark:text-indigo-400" : "text-slate-400"}`} />
                    <span className="flex items-center gap-1.5 flex-wrap justify-center">
                        <span>{isFr ? "📚 Entraînement Libre" : "📚 Practice Mode"}</span>
                        <span className="text-[11px] font-medium opacity-80" dir="rtl">(تمرین خودخوان)</span>
                    </span>
                    {examMode === "practice" && (
                        <span className="hidden md:inline-block w-2 h-2 rounded-full bg-indigo-500 animate-pulse ml-1" />
                    )}
                </button>

                {/* Simulation Mode Button */}
                <button
                    type="button"
                    onClick={() => handleSelect("simulation")}
                    className={`flex-1 py-3 px-4 min-h-[44px] rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2.5 transition-all duration-200 cursor-pointer touch-manipulation ${
                        examMode === "simulation"
                            ? "bg-[#1A365D] text-white shadow-md border border-[#2B6CB0] scale-[1.01]"
                            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/40 dark:hover:bg-slate-700/40"
                    }`}
                >
                    <Trophy className={`w-4 h-4 shrink-0 ${examMode === "simulation" ? "text-amber-400" : "text-slate-400"}`} />
                    <span className="flex items-center gap-1.5 flex-wrap justify-center">
                        <span>{isFr ? "🏆 Examen Blanc Officiel" : "🏆 Official Simulation"}</span>
                        <span className="text-[11px] font-medium opacity-80" dir="rtl">(شبیه‌ساز رسمی)</span>
                    </span>
                    {examMode === "simulation" && (
                        <span className="hidden md:inline-block w-2 h-2 rounded-full bg-amber-400 animate-pulse ml-1" />
                    )}
                </button>
            </div>

            {/* Contextual Subtitle & Feature Highlights */}
            <div className="mt-2.5 px-2">
                {examMode === "practice" ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] sm:text-xs text-indigo-700 dark:text-indigo-300 bg-indigo-50/80 dark:bg-indigo-950/40 px-3.5 py-2 rounded-xl border border-indigo-200/70 dark:border-indigo-800/50">
                        <div className="flex items-center gap-2">
                            <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                            <span>
                                {isFr
                                    ? "Mode Apprentissage : Chronomètre pausable, indices et réécoute audio autorisée."
                                    : "Self-Paced Practice: Pauseable timer, instant hints, sample answers & audio replay enabled."}
                            </span>
                        </div>
                        <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-300 self-end sm:self-auto" dir="rtl">
                            تمرین آزاد: تایمر قابل مکث، پاسخ‌های نمونه و پخش آزاد صدا
                        </span>
                    </div>
                ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] sm:text-xs text-amber-900 dark:text-amber-200 bg-amber-50/90 dark:bg-amber-950/40 px-3.5 py-2 rounded-xl border border-amber-300/70 dark:border-amber-800/50">
                        <div className="flex items-center gap-2">
                            <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span>
                                {isFr
                                    ? "Conditions Officielles : Décompte continu non pausable, écoute unique (1-play), sans assistance."
                                    : "Strict Exam Conditions: Continuous non-pauseable timer, strict 1-play audio, locked sample answers."}
                            </span>
                        </div>
                        <span className="text-[11px] font-medium text-amber-800 dark:text-amber-300 self-end sm:self-auto" dir="rtl">
                            شرایط رسمی آزمون: زمان‌سنج بدون توقف و یک‌بار پخش صوت
                        </span>
                    </div>
                )}
            </div>
        </div>
    );
}

