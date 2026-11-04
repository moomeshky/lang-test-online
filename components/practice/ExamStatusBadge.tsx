"use client";

import React from "react";
import { usePlatform } from "@/components/PlatformContext";
import { Trophy, BookOpen, ShieldAlert } from "lucide-react";

interface ExamStatusBadgeProps {
    className?: string;
    isFrench?: boolean;
}

export default function ExamStatusBadge({
    className = "",
    isFrench = false,
}: ExamStatusBadgeProps) {
    const { examMode, activeLanguage, activeExam } = usePlatform();

    const isFr = isFrench || activeLanguage === "fr" || activeExam === "TCF" || activeExam === "TEF";

    if (examMode === "simulation") {
        return (
            <div
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-sm text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-400/40 shadow-xs tracking-tight select-none ${className}`}
                title={isFr ? "Mode Examen Officiel Actif (Chronométré)" : "Official Mock Simulation Active (Timed)"}
            >
                <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>{isFr ? "🏆 Simulation Officielle" : "🏆 Official Mock Simulation"}</span>
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping ml-0.5" />
            </div>
        );
    }

    return (
        <div
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-indigo-950/50 text-indigo-200 border border-indigo-700/60 shadow-xs tracking-tight select-none ${className}`}
            title={isFr ? "Mode Entraînement Libre (Non chronométré)" : "Practice Session Active (Self-Paced)"}
        >
            <BookOpen className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
            <span>{isFr ? "📚 Session Entraînement" : "📚 Practice Session"}</span>
            <span className="text-[10px] text-indigo-300/80 font-normal hidden sm:inline">
                {isFr ? "(Libre)" : "(Self-Paced)"}
            </span>
        </div>
    );
}

