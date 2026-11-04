"use client";

import React, { ReactNode, Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clock, ArrowLeft } from "lucide-react";
import ExamStatusBadge from "@/components/practice/ExamStatusBadge";
import DesktopExamWarning from "@/src/components/common/DesktopExamWarning";
import TaskContextBanner from "@/components/practice/TaskContextBanner";

function PteSectionSubtitle() {
    const pathname = usePathname();
    const getSectionTitle = () => {
        if (pathname.includes("/speaking")) return "Part 1: Speaking";
        if (pathname.includes("/writing")) return "Part 2: Writing";
        if (pathname.includes("/reading")) return "Part 3: Reading";
        if (pathname.includes("/listening")) return "Part 4: Listening";
        return "PTE Core Practice";
    };

    return <p className="text-[11px] text-teal-100">{getSectionTitle()}</p>;
}

export default function PteCoreLayoutClient({ children }: { children: ReactNode }) {
    return (
        <div className="min-h-screen bg-[#F0F2F5] text-slate-800 flex flex-col font-sans" dir="ltr">
            {/* هدر تم رسمی پیرسون */}
            <header className="bg-[#005A70] text-white px-6 py-2.5 flex items-center justify-between shadow-sm select-none">
                <div className="flex items-center gap-3">
                    <div className="bg-white text-[#005A70] font-black px-2 py-0.5 rounded text-xs tracking-wider">
                        PEARSON
                    </div>
                    <div>
                        <h1 className="text-sm font-semibold tracking-wide">PTE Core™ Official Simulator</h1>
                        <Suspense fallback={<p className="text-[11px] text-teal-100">PTE Core Practice</p>}>
                            <PteSectionSubtitle />
                        </Suspense>
                    </div>
                </div>

                <div className="flex items-center gap-3 sm:gap-4">
                    {/* Read-Only Status Badge indicating Practice vs. Simulation */}
                    <div className="hidden sm:block">
                        <ExamStatusBadge />
                    </div>

                    <div className="flex items-center gap-2 bg-[#004354] px-3 py-1 rounded text-xs border border-teal-700/50">
                        <Clock className="w-3.5 h-3.5 text-amber-300" />
                        <span className="text-teal-200">Time Remaining:</span>
                        <span className="font-mono font-bold tracking-wider text-white">00:00</span>
                    </div>
                </div>
            </header>

            {/* بدنه محتوا */}
            <main className="flex-1 flex flex-col p-4 md:p-6 max-w-6xl w-full mx-auto">
                <Suspense fallback={null}>
                    <DesktopExamWarning examTitle="PTE Core™ Official Simulator" hubHref="/practice/pte-core" />
                </Suspense>
                <TaskContextBanner defaultExamKey="pte-core" />
                {children}
            </main>

            {/* فوتر ناوبری استاندارد Pearson */}
            <footer className="bg-white border-t border-slate-200 px-6 py-2.5 flex items-center justify-between text-xs select-none">
                <Link
                    href="/practice/pte-core"
                    className="text-slate-500 hover:text-slate-800 font-medium flex items-center gap-1"
                >
                    <ArrowLeft className="w-3.5 h-3.5" /> Back to Task List
                </Link>
                <div className="flex items-center gap-3">
                    <span className="text-slate-400 hidden md:inline">
                        Pearson Test of English Core Simulation
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-bold">
                        Target: CLB 9 (Express Entry Max Points)
                    </span>
                </div>
                <div className="sm:hidden">
                    <ExamStatusBadge />
                </div>
            </footer>
        </div>
    );
}

