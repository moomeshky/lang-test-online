"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
    Trophy,
    CheckCircle2,
    AlertCircle,
    Flame,
    Target,
    TrendingUp,
    ShieldCheck,
    Calendar,
    ArrowLeft,
    Sparkles,
} from "lucide-react";

export interface ReadinessMetrics {
    percentage: number; // 0 to 100
    mockTestsCompleted: number;
    totalTargetMocks: number;
    projectedBand: string; // e.g. "CLB 8.5"
    targetBand: string; // e.g. "CLB 9"
    mistakeVaultClearancePercent: number;
    studyConsistencyDays: number;
    examName: string;
}

export const DEFAULT_READINESS_METRICS: ReadinessMetrics = {
    percentage: 78,
    mockTestsCompleted: 3,
    totalTargetMocks: 5,
    projectedBand: "CLB 8.5",
    targetBand: "CLB 9",
    mistakeVaultClearancePercent: 65,
    studyConsistencyDays: 14,
    examName: "CELPIP General",
};

interface ExamReadinessGaugeProps {
    metrics?: ReadinessMetrics;
    className?: string;
    onLaunchMock?: () => void;
}

export default function ExamReadinessGauge({
    metrics = DEFAULT_READINESS_METRICS,
    className = "",
    onLaunchMock,
}: ExamReadinessGaugeProps) {
    const { percentage } = metrics;

    // SVG Circular Ring setup
    const size = 160;
    const strokeWidth = 14;
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference - (percentage / 100) * circumference;

    // Status message and color based on percentage
    const statusData = useMemo(() => {
        if (percentage >= 85) {
            return {
                title: "آماده برای ثبت‌نام آزمون رسمی (Ready to Register)",
                subtitle: "نمره تخمینی شما در محدوده نمره هدف قرار دارد. با حفظ همین استمرار می‌توانید در آزمون رسمی ثبت‌نام کنید.",
                color: "text-emerald-500",
                strokeColor: "#10B981", // emerald-500
                bgBadge: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
                icon: Trophy,
            };
        } else if (percentage >= 70) {
            return {
                title: "نیاز به ۲ آزمون شبیه‌ساز کامل دیگر (Need 2 More Mock Tests)",
                subtitle: "تسلط کلی شما بسیار خوب است؛ برای اطمینان از دستیابی به نمره هدف، ۲ آزمون کامل دیگر را با رعایت زمان‌بندی دقیق انجام دهید.",
                color: "text-indigo-500",
                strokeColor: "#6366F1", // indigo-500
                bgBadge: "bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
                icon: TrendingUp,
            };
        } else if (percentage >= 50) {
            return {
                title: "در مسیر پیشرفت و تسلط (In Progress)",
                subtitle: "پیشنهاد می‌شود اشتباهات ذخیره شده در بانک خطاها را مرور کرده و تمرکز روزانه را بر تقویت مهارت‌های نیازمند کار بگذارید.",
                color: "text-amber-500",
                strokeColor: "#F59E0B", // amber-500
                bgBadge: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
                icon: AlertCircle,
            };
        } else {
            return {
                title: "ابتدای مسیر آماده‌سازی (Getting Started)",
                subtitle: "با تکمیل تسک‌های روزانه در چک‌لیست برنامه‌ریزی، درصد آمادگی و نمره تخمینی شما گام‌به‌گام افزایش خواهد یافت.",
                color: "text-rose-500",
                strokeColor: "#F43F5E", // rose-500
                bgBadge: "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
                icon: Flame,
            };
        }
    }, [percentage]);

    const StatusIcon = statusData.icon;

    return (
        <div
            className={`p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6 select-none ${className}`}
            dir="rtl"
        >
            <div className="flex flex-col lg:flex-row items-center justify-between gap-6">
                {/* Left: SVG Circular Gauge Ring */}
                <div className="relative flex items-center justify-center shrink-0">
                    <svg width={size} height={size} className="rotate-[-90deg]">
                        {/* Background track */}
                        <circle
                            cx={size / 2}
                            cy={size / 2}
                            r={radius}
                            stroke="currentColor"
                            strokeWidth={strokeWidth}
                            fill="transparent"
                            className="text-slate-100 dark:text-slate-800"
                        />
                        {/* Animated progress indicator */}
                        <circle
                            cx={size / 2}
                            cy={size / 2}
                            r={radius}
                            stroke={statusData.strokeColor}
                            strokeWidth={strokeWidth}
                            strokeDasharray={circumference}
                            strokeDashoffset={strokeDashoffset}
                            strokeLinecap="round"
                            fill="transparent"
                            className="transition-all duration-1000 ease-out"
                        />
                    </svg>

                    {/* Inner Center Label */}
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="text-3xl font-black font-mono tracking-tight text-slate-900 dark:text-white">
                            {percentage}%
                        </span>
                        <span className="text-[11px] font-semibold text-slate-400 mt-0.5">
                            آمادگی آزمون
                        </span>
                    </div>
                </div>

                {/* Center / Right: Dynamic Status & Guidance */}
                <div className="space-y-3 flex-1 text-center lg:text-start">
                    <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2">
                        <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${statusData.bgBadge}`}
                        >
                            <StatusIcon className="w-3.5 h-3.5" />
                            <span>{statusData.title}</span>
                        </span>
                        <span className="text-xs font-mono text-slate-400">
                            {metrics.examName}
                        </span>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                        {statusData.subtitle}
                    </p>

                    {/* Action buttons */}
                    <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5 pt-1">
                        <Link
                            href="/practice/celpip"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm shadow-indigo-600/20 transition cursor-pointer"
                        >
                            <span>شروع شبیه‌ساز رسمی بعدی</span>
                            <ArrowLeft className="w-3.5 h-3.5" />
                        </Link>
                        <Link
                            href="/workshop/mistakes"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 transition"
                        >
                            <span>مرور بانک اشتباهات ({metrics.mistakeVaultClearancePercent}٪)</span>
                        </Link>
                    </div>
                </div>
            </div>

            {/* Sub-Metrics Grid */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 block mb-1">شبیه‌سازهای تکمیل‌شده</span>
                    <span className="font-extrabold text-sm text-slate-800 dark:text-slate-100 font-mono">
                        {metrics.mockTestsCompleted} / {metrics.totalTargetMocks} آزمون
                    </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 block mb-1">نمره تخمینی فعلی</span>
                    <span className="font-extrabold text-sm text-amber-600 dark:text-amber-400 font-mono">
                        {metrics.projectedBand}
                    </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 block mb-1">نمره هدف نهایی</span>
                    <span className="font-extrabold text-sm text-emerald-600 dark:text-emerald-400 font-mono">
                        {metrics.targetBand}
                    </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
                    <span className="text-[10px] text-slate-400 block mb-1">استمرار تمرین پیاپی</span>
                    <span className="font-extrabold text-sm text-indigo-600 dark:text-indigo-400 font-mono">
                        🔥 {metrics.studyConsistencyDays} روز
                    </span>
                </div>
            </div>
        </div>
    );
}

