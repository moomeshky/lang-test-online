"use client";

import React, { useState } from "react";
import {
    Sparkles,
    BarChart3,
    ShieldAlert,
    Compass,
    Award,
    TrendingUp,
    Lightbulb,
} from "lucide-react";
import DiagnosticReportCard from "./DiagnosticReportCard";
import MistakeVault from "./MistakeVault";
import ExamReadinessGauge from "./ExamReadinessGauge";

export default function AIMentorHub() {
    const [activeTab, setActiveTab] = useState<"readiness" | "diagnostic" | "vault">("diagnostic");

    return (
        <div className="space-y-6 max-w-5xl w-full mx-auto select-none" dir="rtl">
            {/* Top Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                <div className="space-y-1">
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white flex items-center justify-center font-bold shadow-md shadow-indigo-500/20">
                            <Sparkles className="w-4 h-4" />
                        </div>
                        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                            منتور هوش مصنوعی و مرکز تشخیصی آزمون
                        </h1>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                        تحلیل نقاط قوت و ضعف، شاخص آمادگی رسمی، بانک اشتباهات و برنامه جهش به نمره هدف
                    </p>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto">
                    <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                        AI Diagnostic Engine v2.4
                    </span>
                </div>
            </div>

            {/* Always-visible top Readiness Gauge summary */}
            <ExamReadinessGauge />

            {/* Sleek Segmented Tab Switcher */}
            <div className="bg-slate-100 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <button
                    type="button"
                    onClick={() => setActiveTab("diagnostic")}
                    className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                        activeTab === "diagnostic"
                            ? "bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-md border border-slate-200/80 dark:border-slate-700 scale-[1.01]"
                            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/40"
                    }`}
                >
                    <BarChart3 className="w-4 h-4 shrink-0" />
                    <span>تحلیل تشخیصی آخرین آزمون (Diagnostic Report)</span>
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab("vault")}
                    className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                        activeTab === "vault"
                            ? "bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-300 shadow-md border border-slate-200/80 dark:border-slate-700 scale-[1.01]"
                            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/40"
                    }`}
                >
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>بانک اشتباهات و بازبینی آزاد (Mistake Vault)</span>
                </button>
            </div>

            {/* Active Tab Panel */}
            {activeTab === "diagnostic" && <DiagnosticReportCard />}
            {activeTab === "vault" && <MistakeVault />}
        </div>
    );
}

