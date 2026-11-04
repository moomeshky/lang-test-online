"use client";

import React, { ReactNode, Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clock, ArrowRight, ArrowLeft } from "lucide-react";
import ExamStatusBadge from "@/components/practice/ExamStatusBadge";
import DesktopExamWarning from "@/src/components/common/DesktopExamWarning";
import TaskContextBanner from "@/components/practice/TaskContextBanner";

function CelpipModuleTitle() {
    const pathname = usePathname();
    const getModuleTitle = () => {
        if (pathname.includes("/speaking")) return "CELPIP Speaking Test";
        if (pathname.includes("/writing")) return "CELPIP Writing Test";
        if (pathname.includes("/reading")) return "CELPIP Reading Test";
        if (pathname.includes("/listening")) return "CELPIP Listening Test";
        return "CELPIP General Simulator";
    };

    return <h1 className="text-base font-semibold">{getModuleTitle()}</h1>;
}

export default function CelpipLayout({ children }: { children: ReactNode }) {
    return (
        <div className="min-h-screen bg-[#F4F6F9] text-slate-800 flex flex-col font-sans" dir="ltr">
            {/* نوار رسمی بالای آزمون */}
            <header className="bg-[#1A365D] text-white px-6 py-3 flex items-center justify-between shadow-md select-none">
                <div className="flex items-center gap-3">
                    <div className="bg-[#2B6CB0] p-1.5 rounded text-white font-bold tracking-wider text-sm">
                        CELPIP
                    </div>
                    <div>
                        <Suspense fallback={<h1 className="text-base font-semibold">CELPIP Simulator</h1>}>
                            <CelpipModuleTitle />
                        </Suspense>
                        <p className="text-xs text-blue-200">Paragon Standardized Testing System</p>
                    </div>
                </div>

                <div className="flex items-center gap-4 sm:gap-6">
                    {/* Read-Only Status Badge indicating Practice vs. Simulation */}
                    <div className="hidden sm:block">
                        <ExamStatusBadge />
                    </div>

                    <div className="flex items-center gap-2 bg-[#0F2942] px-3 py-1.5 rounded border border-blue-900/50">
                        <Clock className="w-4 h-4 text-amber-400" />
                        <span className="text-xs text-slate-300">Section Time:</span>
                        <span className="text-sm font-mono font-bold text-white tracking-widest">
                            00:00
                        </span>
                    </div>
                </div>
            </header>

            {/* محتوای صفحات */}
            <main className="flex-1 flex flex-col p-4 md:p-6 max-w-7xl w-full mx-auto">
                <Suspense fallback={null}>
                    <DesktopExamWarning examTitle="CELPIP Official Simulator" hubHref="/practice/celpip" />
                </Suspense>
                <TaskContextBanner defaultExamKey="celpip" />
                {children}
            </main>

            {/* فوتر رسمی ناوبری */}
            <footer className="bg-white border-t border-slate-200 px-6 py-3 flex items-center justify-between text-sm select-none">
                <Link
                    href="/practice/celpip"
                    className="text-slate-500 hover:text-slate-800 text-xs font-medium flex items-center gap-1"
                >
                    <ArrowLeft className="w-3.5 h-3.5" /> Return to Menu
                </Link>
                <div className="flex items-center gap-3">
                    <span className="text-xs text-slate-400 hidden md:inline">
                        Paragon Testing Standard Interface • Canadian English
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold">
                        Target: CLB 9 (Express Entry)
                    </span>
                </div>
                <div className="sm:hidden">
                    <ExamStatusBadge />
                </div>
            </footer>
        </div>
    );
}
