"use client";

import React, { ReactNode, Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clock, Award, ArrowLeft } from "lucide-react";
import ExamStatusBadge from "@/components/practice/ExamStatusBadge";
import DesktopExamWarning from "@/src/components/common/DesktopExamWarning";
import TaskContextBanner from "@/components/practice/TaskContextBanner";

function TcfSectionTitle() {
    const pathname = usePathname();
    const getTitle = () => {
        if (pathname.includes("/speaking")) return "Expression Orale (3 tâches)";
        if (pathname.includes("/writing")) return "Expression Écrite (3 tâches)";
        if (pathname.includes("/reading")) return "Compréhension Écrite (39 questions)";
        if (pathname.includes("/listening")) return "Compréhension Orale (39 questions)";
        return "Simulateur Officiel TCF Canada";
    };

    return <h1 className="text-sm font-semibold tracking-wide text-white">{getTitle()}</h1>;
}

export default function TcfCanadaLayout({ children }: { children: ReactNode }) {
    return (
        <div className="min-h-screen bg-[#F8FAFC] text-slate-800 flex flex-col font-sans" dir="ltr">
            {/* Header officiel style France Éducation international */}
            <header className="bg-[#1B365D] text-white px-4 sm:px-6 py-3 flex items-center justify-between shadow-md border-b-2 border-[#C5A059] select-none">
                <div className="flex items-center gap-3">
                    <div className="bg-[#C5A059] text-[#1B365D] font-extrabold px-2.5 py-1 rounded text-xs tracking-wider uppercase">
                        TCF
                    </div>
                    <div>
                        <Suspense fallback={<h1 className="text-sm font-semibold text-white">TCF Canada</h1>}>
                            <TcfSectionTitle />
                        </Suspense>
                        <p className="text-[11px] text-blue-200">
                            France Éducation international • Épreuve conforme IRCC
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3 sm:gap-5">
                    {/* Read-Only Status Badge */}
                    <div className="hidden sm:block">
                        <ExamStatusBadge isFrench />
                    </div>

                    {/* Badge Benchmark NCLC */}
                    <div className="hidden md:flex items-center gap-1.5 text-xs text-[#E5B842] bg-[#0E2038] px-3 py-1.5 rounded-lg border border-[#C5A059]/40">
                        <Award className="w-3.5 h-3.5 text-[#E5B842]" />
                        <span className="font-semibold">NCLC 7 / NCLC 9</span>
                    </div>

                    {/* Chronomètre de section */}
                    <div className="flex items-center gap-2 bg-[#0D233A] px-3 py-1.5 rounded-lg border border-blue-900/60">
                        <Clock className="w-3.5 h-3.5 text-amber-400" />
                        <span className="text-xs text-slate-300">Temps :</span>
                        <span className="text-sm font-mono font-bold text-white tracking-wider">
                            00:00
                        </span>
                    </div>
                </div>
            </header>

            {/* Contenu principal de l'épreuve */}
            <main className="flex-1 flex flex-col p-4 sm:p-6 max-w-7xl w-full mx-auto">
                <Suspense fallback={null}>
                    <DesktopExamWarning examTitle="Simulateur Officiel TCF Canada" hubHref="/practice/tcf-canada" />
                </Suspense>
                <TaskContextBanner defaultExamKey="tcf-canada" />
                {children}
            </main>

            {/* Pied de page officiel FEI */}
            <footer className="bg-white border-t border-slate-200 px-6 py-2.5 flex items-center justify-between text-xs select-none">
                <Link
                    href="/practice/tcf-canada"
                    className="text-slate-600 hover:text-slate-900 font-medium flex items-center gap-1 transition"
                >
                    <ArrowLeft className="w-3.5 h-3.5" /> Retour au sommaire TCF
                </Link>
                <div className="text-slate-400 hidden md:block">
                    Standard France Éducation international • Immersion Francophone Canada
                </div>
                <div>
                    <ExamStatusBadge isFrench />
                </div>
            </footer>
        </div>
    );
}
