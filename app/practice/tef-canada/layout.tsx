"use client";

import React, { ReactNode, Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clock, Award, AlertTriangle, ArrowLeft } from "lucide-react";
import ExamStatusBadge from "@/components/practice/ExamStatusBadge";
import DesktopExamWarning from "@/src/components/common/DesktopExamWarning";
import TaskContextBanner from "@/components/practice/TaskContextBanner";

function TefSectionTitle() {
    const pathname = usePathname();
    const getTitle = () => {
        if (pathname.includes("/speaking")) return "Expression Orale (Sections A et B)";
        if (pathname.includes("/writing")) return "Expression Écrite (Sections A et B)";
        if (pathname.includes("/reading")) return "Compréhension Écrite (50 items)";
        if (pathname.includes("/listening")) return "Compréhension Orale (60 items)";
        return "Simulateur Officiel TEF Canada";
    };

    return <h1 className="text-sm font-semibold tracking-wide text-white">{getTitle()}</h1>;
}

export default function TefCanadaLayout({ children }: { children: ReactNode }) {
    return (
        <div className="min-h-screen bg-[#F8FAFC] text-slate-800 flex flex-col font-sans" dir="ltr">
            {/* Header officiel CCIP Paris (Navy + Red accent) */}
            <header className="bg-[#0F2042] text-white px-4 sm:px-6 py-3 flex items-center justify-between shadow-md border-b-2 border-[#D32F2F] select-none">
                <div className="flex items-center gap-3">
                    <div className="bg-[#D32F2F] text-white font-extrabold px-2.5 py-1 rounded text-xs tracking-wider uppercase">
                        TEF
                    </div>
                    <div>
                        <Suspense fallback={<h1 className="text-sm font-semibold text-white">TEF Canada</h1>}>
                            <TefSectionTitle />
                        </Suspense>
                        <p className="text-[11px] text-red-200">
                            CCI Paris Île-de-France • Test d'évaluation de français (IRCC)
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3 sm:gap-5">
                    {/* Read-Only Status Badge */}
                    <div className="hidden sm:block">
                        <ExamStatusBadge isFrench />
                    </div>

                    {/* Badge Benchmark NCLC */}
                    <div className="hidden md:flex items-center gap-1.5 text-xs text-red-200 bg-[#1A2E56] px-3 py-1.5 rounded-lg border border-red-400/40">
                        <Award className="w-3.5 h-3.5 text-red-300" />
                        <span className="font-semibold">NCLC 7 / NCLC 9</span>
                    </div>

                    {/* Chronomètre de section */}
                    <div className="flex items-center gap-2 bg-[#0A1630] px-3 py-1.5 rounded-lg border border-red-900/60">
                        <Clock className="w-3.5 h-3.5 text-amber-400" />
                        <span className="text-xs text-slate-300">Temps :</span>
                        <span className="text-sm font-mono font-bold text-white tracking-wider">
                            00:00
                        </span>
                    </div>
                </div>
            </header>

            {/* Avertissement barème officiel CCIP (Negative marking warning) */}
            <div className="bg-red-950/20 border-b border-red-300/40 px-4 py-1.5 text-[11px] text-red-800 dark:text-red-300 flex items-center justify-center gap-2 select-none">
                <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                <span>
                    Barème officiel CCIP : Réponse correcte = +3 points | Réponse incorrecte = -1 point | Absence de réponse = 0 point
                </span>
            </div>

            {/* Contenu principal */}
            <main className="flex-1 flex flex-col p-4 sm:p-6 max-w-7xl w-full mx-auto">
                <Suspense fallback={null}>
                    <DesktopExamWarning examTitle="Simulateur Officiel TEF Canada" hubHref="/practice/tef-canada" />
                </Suspense>
                <TaskContextBanner defaultExamKey="tef-canada" />
                {children}
            </main>

            {/* Footer officiel */}
            <footer className="bg-white border-t border-slate-200 px-6 py-2.5 flex items-center justify-between text-xs select-none">
                <Link
                    href="/practice/tef-canada"
                    className="text-slate-600 hover:text-slate-900 font-medium flex items-center gap-1 transition"
                >
                    <ArrowLeft className="w-3.5 h-3.5" /> Retour au sommaire TEF
                </Link>
                <div className="text-slate-400 hidden md:block">
                    Chambre de commerce et d'industrie de région Paris Île-de-France
                </div>
                <div>
                    <ExamStatusBadge isFrench />
                </div>
            </footer>
        </div>
    );
}
