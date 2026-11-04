"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Flame,
  Target,
  Trophy,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  Filter,
  Search,
  Sparkles,
  BookOpen,
  Mic,
  PenTool,
  Headphones,
  RotateCcw,
  Eye,
  AlertTriangle,
  ChevronLeft,
  Calendar,
  Layers,
  BarChart3,
  Compass,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from "recharts";
import { useCandidateAnalytics, type MistakeBankItem } from "@/src/hooks/useCandidateAnalytics";
import type { PracticeSubmissionRecord } from "@/lib/submissionsRepo";
import SubmissionFeedbackModal from "@/components/dashboard/SubmissionFeedbackModal";
import { FlagIcon } from "@/components/FlagIcon";
import { loadStudyPlan } from "@/lib/studyPlanStorage";

interface AnalyticsOverviewProps {
  className?: string;
}

export default function AnalyticsOverview({ className = "" }: AnalyticsOverviewProps) {
  const { data, isLoading, refetch } = useCandidateAnalytics();
  const [mounted, setMounted] = useState(false);
  const [chartType, setChartType] = useState<"bar" | "radar">("bar");
  const [activeTab, setActiveTab] = useState<"history" | "mistakes">("history");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSubmission, setSelectedSubmission] = useState<PracticeSubmissionRecord | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Filtered mistakes from deduplicated mistakeBank
  const filteredMistakes = useMemo(() => {
    return data.mistakeBank.filter((m) => {
      const matchCat =
        selectedCategory === "all" ||
        m.type.toLowerCase() === selectedCategory.toLowerCase();
      const matchSearch =
        !searchQuery.trim() ||
        m.original.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.corrected.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.explanation.includes(searchQuery);
      return matchCat && matchSearch;
    });
  }, [data.mistakeBank, selectedCategory, searchQuery]);

  const categories = [
    { id: "all", label: "همه" },
    { id: "grammar", label: "دستور زبان (Grammar)" },
    { id: "vocabulary", label: "دایره واژگان (Vocabulary)" },
    { id: "spelling", label: "املا (Spelling)" },
    { id: "fluency", label: "روانی کلام (Fluency)" },
  ];

  const getExamDisplay = (rawExam?: string) => {
    const exam = (rawExam || "celpip").toLowerCase();
    if (exam.includes("celpip")) {
      return {
        name: "CELPIP",
        sub: "General",
        country: "ca" as const,
        classes: "text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/40",
      };
    }
    if (exam.includes("pte")) {
      return {
        name: "PTE Core",
        sub: "Pearson",
        country: "gb" as const,
        classes: "text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-900/40",
      };
    }
    if (exam.includes("tcf")) {
      return {
        name: "TCF Canada",
        sub: "France Éduc.",
        country: "fr" as const,
        classes: "text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-900/40",
      };
    }
    return {
      name: "TEF Canada",
      sub: "CCI Paris",
      country: "fr" as const,
      classes: "text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/40",
    };
  };

  const getSkillIcon = (skill: string) => {
    switch (skill) {
      case "speaking":
        return <Mic className="w-3.5 h-3.5 text-emerald-500" />;
      case "writing":
        return <PenTool className="w-3.5 h-3.5 text-indigo-500" />;
      case "reading":
        return <BookOpen className="w-3.5 h-3.5 text-amber-500" />;
      case "listening":
        return <Headphones className="w-3.5 h-3.5 text-purple-500" />;
      default:
        return <Layers className="w-3.5 h-3.5 text-slate-500" />;
    }
  };

  const formatRelativeDate = (dateStr?: string) => {
    if (!dateStr) return "به تازگی";
    try {
      const date = new Date(dateStr);
      const diffDays = Math.round((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays <= 0) return "امروز";
      if (diffDays === 1) return "دیروز";
      if (diffDays < 7) return `${diffDays} روز پیش`;
      return date.toLocaleDateString("fa-IR");
    } catch {
      return "به تازگی";
    }
  };

  // Custom Recharts Tooltip Component
  const CustomChartTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div
          className="p-3.5 rounded-2xl bg-slate-900/95 dark:bg-slate-950/95 border border-slate-700 text-white shadow-xl text-xs space-y-1.5 backdrop-blur-md"
          dir="rtl"
        >
          <p className="font-bold text-sm text-indigo-300">{label}</p>
          <div className="space-y-1 pt-1 border-t border-slate-800">
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-300 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
                <span>میانگین عملکرد شما:</span>
              </span>
              <span className="font-mono font-bold text-white">
                {payload[0]?.value}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-300 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                <span>هدف رسمی آزمون:</span>
              </span>
              <span className="font-mono font-bold text-emerald-300">
                {payload[1]?.value}
              </span>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  const getExamInfo = () => {
    try {
      const plan = typeof window !== "undefined" ? loadStudyPlan() : null;
      const targetExam = plan?.targetExam || "celpip";
      if (targetExam.includes("pte")) return { href: "/practice/pte-core", title: "PTE Core" };
      if (targetExam.includes("tcf")) return { href: "/practice/tcf-canada", title: "TCF Canada" };
      if (targetExam.includes("tef")) return { href: "/practice/tef-canada", title: "TEF Canada" };
      return { href: "/practice/celpip", title: "CELPIP General" };
    } catch {
      return { href: "/practice/celpip", title: "CELPIP General" };
    }
  };

  const totalPractices = data.totalCompletedPractices ?? 0;
  const examInfo = getExamInfo();

  if (isLoading) {
    return (
      <div className={`space-y-6 ${className}`} dir="rtl">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-36 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
        <div className="h-80 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
      </div>
    );
  }

  // 0-Submission Empty State (friendly, encouraging empty-state banner/card)
  if (totalPractices === 0) {
    return (
      <div className={`space-y-6 ${className}`} dir="rtl">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-8 sm:p-12 text-center space-y-6 shadow-sm relative overflow-hidden">
          {/* Decorative ambient background glow */}
          <div className="absolute top-0 right-1/2 translate-x-1/2 w-72 h-72 bg-gradient-to-b from-indigo-500/10 via-purple-500/5 to-transparent rounded-full blur-3xl pointer-events-none" />

          {/* Encouraging Icon */}
          <div className="relative w-20 h-20 mx-auto">
            <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-indigo-500 via-indigo-600 to-purple-600 text-white flex items-center justify-center shadow-xl shadow-indigo-500/25">
              <Compass className="w-10 h-10 animate-pulse" />
            </div>
            <div className="absolute -bottom-1 -left-1 w-7 h-7 rounded-full bg-amber-400 border-2 border-white dark:border-slate-900 flex items-center justify-center text-slate-950 shadow-xs">
              <Sparkles className="w-4 h-4 text-amber-900" />
            </div>
          </div>

          {/* Heading & Subtitle */}
          <div className="space-y-2 max-w-lg mx-auto">
            <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              هنوز تمرینی ثبت نشده است
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              برای محاسبه سطح اولیه، تخمین نمره و رسم نمودار تسلط بر مهارت‌ها، اولین تمرین خود را انجام دهید.
            </p>
          </div>

          {/* Primary Action Button */}
          <div className="pt-2">
            <Link
              href={examInfo.href}
              className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm shadow-lg shadow-indigo-600/30 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>شروع اولین تمرین ({examInfo.title})</span>
              <ChevronLeft className="w-4 h-4" />
            </Link>
          </div>

          {/* Direct Skill Quick Start */}
          <div className="pt-6 border-t border-slate-100 dark:border-slate-800/80 max-w-2xl mx-auto">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-4">
              یا مستقیماً یکی از مهارت‌های زیر را برای سنجش سریع انتخاب کنید:
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Link
                href={examInfo.href}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/40 transition flex flex-col items-center gap-2 group cursor-pointer"
              >
                <span className="text-2xl group-hover:scale-110 transition-transform">🎙️</span>
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">مهارت گفتاری</span>
                <span className="text-[10px] text-slate-400 font-mono">Speaking</span>
              </Link>

              <Link
                href={examInfo.href}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/40 transition flex flex-col items-center gap-2 group cursor-pointer"
              >
                <span className="text-2xl group-hover:scale-110 transition-transform">✍️</span>
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">مهارت نگارش</span>
                <span className="text-[10px] text-slate-400 font-mono">Writing</span>
              </Link>

              <Link
                href={examInfo.href}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/40 transition flex flex-col items-center gap-2 group cursor-pointer"
              >
                <span className="text-2xl group-hover:scale-110 transition-transform">📖</span>
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">مهارت خواندن</span>
                <span className="text-[10px] text-slate-400 font-mono">Reading</span>
              </Link>

              <Link
                href={examInfo.href}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/40 transition flex flex-col items-center gap-2 group cursor-pointer"
              >
                <span className="text-2xl group-hover:scale-110 transition-transform">🎧</span>
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">مهارت شنیدار</span>
                <span className="text-[10px] text-slate-400 font-mono">Listening</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`space-y-6 ${className}`} dir="rtl">
      {/* 1. Top KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* KPI 1: Target vs Current Benchmark */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              شاخص هدف در برابر نمره فعلی
            </span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Target className="w-4 h-4" />
            </div>
          </div>

          <div className="my-3 space-y-1">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white font-mono">
                {data.currentEstimatedBenchmark || "—"}
              </span>
              <span className="text-xs font-semibold text-slate-400">
                (برآورد فعلی)
              </span>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                <span>تارگت هدف: {data.targetBenchmark}</span>
              </span>
            </div>
          </div>

          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 border-t border-slate-100 dark:border-slate-800/80 pt-2.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>محاسبه شده بر مبنای جدول انطباق رسمی IRCC</span>
          </div>
        </div>

        {/* KPI 2: Total Completed Practices */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              تعداد کل تمرین‌های انجام‌شده
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>

          <div className="my-3">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white font-mono">
                {data.totalCompletedPractices}
              </span>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                تمرین تکمیل‌شده
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              تصحیح هوشمند خط‌به‌خط و بازخورد اختصاصی سنجه‌ها
            </p>
          </div>

          <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1 border-t border-slate-100 dark:border-slate-800/80 pt-2.5">
            <Trophy className="w-3.5 h-3.5 shrink-0" />
            <span>رشد مداوم حجم تمرین در مقایسه با هفته گذشته</span>
          </div>
        </div>

        {/* KPI 3: Active Study Streak */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              زنجیره تمرین مستمر (Streak)
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Flame className="w-4 h-4" />
            </div>
          </div>

          <div className="my-3">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400 font-mono flex items-center gap-1">
                <span>🔥</span>
                <span>{data.studyStreakDays}</span>
              </span>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                روز متوالی
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              استمرار روزانه ضامن موفقیت در Express Entry
            </p>
          </div>

          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 border-t border-slate-100 dark:border-slate-800/80 pt-2.5">
            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>یک تمرین دیگر امروز برای ارتقای زنجیره انجام دهید</span>
          </div>
        </div>
      </div>

      {/* 2. Interactive Recharts Visual Progress Dashboard (Bar vs Radar) */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>نمودار تحلیلی مقایسه عملکرد با تارگت هدف (Recharts)</span>
              <span className="text-xs font-normal px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                هدف: {data.targetBenchmark}
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              مقایسه میانگین واقعی نمرات کسب‌شده در چهار مهارت در برابر نمره هدف
            </p>
          </div>

          {/* Chart Type Toggle & Refresh */}
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setChartType("bar")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  chartType === "bar"
                    ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>نمودار ستونی</span>
              </button>
              <button
                type="button"
                onClick={() => setChartType("radar")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  chartType === "radar"
                    ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>نمودار راداری</span>
              </button>
            </div>

            <button
              type="button"
              onClick={refetch}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
              title="به‌روزرسانی نمودارها"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Chart Canvas (SSR-Safe) */}
        <div className="w-full h-[320px] relative select-none">
          {!mounted ? (
            <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
              در حال آماده‌سازی نمودار تحلیلی...
            </div>
          ) : chartType === "bar" ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.chartData}
                margin={{ top: 20, right: 20, left: -10, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.6} />
                <XAxis
                  dataKey="skillFa"
                  tick={{ fill: "#64748b", fontSize: 12, fontWeight: 600 }}
                  axisLine={{ stroke: "#cbd5e1" }}
                />
                <YAxis
                  domain={[0, 12]}
                  tick={{ fill: "#64748b", fontSize: 11, fontFamily: "monospace" }}
                  axisLine={{ stroke: "#cbd5e1" }}
                />
                <Tooltip content={<CustomChartTooltip />} />
                <Legend
                  wrapperStyle={{ paddingTop: 10, fontSize: 12, fontWeight: 600 }}
                />
                <Bar
                  dataKey="currentScore"
                  name="نمره میانگین شما"
                  fill="#6366f1"
                  radius={[8, 8, 0, 0]}
                  maxBarSize={55}
                />
                <Bar
                  dataKey="targetScore"
                  name="نمره هدف رسمی"
                  fill="#10b981"
                  radius={[8, 8, 0, 0]}
                  opacity={0.6}
                  maxBarSize={55}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={data.chartData} outerRadius="75%">
                <PolarGrid stroke="#cbd5e1" opacity={0.6} />
                <PolarAngleAxis
                  dataKey="skillFa"
                  tick={{ fill: "#64748b", fontSize: 12, fontWeight: 600 }}
                />
                <PolarRadiusAxis
                  angle={30}
                  domain={[0, 12]}
                  tick={{ fill: "#94a3b8", fontSize: 10, fontFamily: "monospace" }}
                />
                <Radar
                  name="نمره میانگین شما"
                  dataKey="currentScore"
                  stroke="#6366f1"
                  fill="#6366f1"
                  fillOpacity={0.45}
                />
                <Radar
                  name="نمره هدف رسمی"
                  dataKey="targetScore"
                  stroke="#10b981"
                  fill="#10b981"
                  fillOpacity={0.2}
                />
                <Legend wrapperStyle={{ paddingTop: 10, fontSize: 12 }} />
                <Tooltip content={<CustomChartTooltip />} />
              </RadarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* 4 Skill Cards Quick Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
          {(["speaking", "writing", "reading", "listening"] as const).map((skillKey) => {
            const skill = data.skillBreakdown[skillKey];
            if (!skill) return null;

            const isNeedsWork = skill.status === "needs_work";
            const isMastered = skill.status === "mastered";

            return (
              <div
                key={skillKey}
                className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/60 space-y-2 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{skill.icon}</span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {skill.labelFa}
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      isMastered
                        ? "bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                        : isNeedsWork
                        ? "bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
                        : "bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
                    }`}
                  >
                    {isMastered ? "تسلط عالی" : isNeedsWork ? "نیاز به تمرین" : "در مسیر هدف"}
                  </span>
                </div>

                <div className="flex items-baseline justify-between text-xs pt-1">
                  <span className="font-mono font-bold text-slate-900 dark:text-white text-base">
                    {skill.averageScore > 0 ? skill.averageScore : "—"}
                    <span className="text-xs text-slate-400 font-sans">
                      {" "}
                      / {skill.maxScore}
                    </span>
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {skill.completedCount} تمرین انجام‌شده
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Tabbed Sections: Mistake Bank & Recent Submissions History */}
      <div className="space-y-4">
        {/* Tab Switcher */}
        <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer flex items-center gap-2 ${
              activeTab === "history"
                ? "bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>تاریخچه ارزیابی‌ها ({data.recentSubmissions.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("mistakes")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer flex items-center gap-2 ${
              activeTab === "mistakes"
                ? "bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            <span>بانک اشتباهات من ({data.mistakeBank.length})</span>
          </button>
        </div>

        {/* Tab Content A: Recent Activity & Scorecards History */}
        {activeTab === "history" && (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
              <div>
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  سوابق و کارنامه‌های ثبت‌شده
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  برای بازگشایی ارزیابی دقیق، تحلیل خط‌به‌خط و بازنویسی‌های هوش مصنوعی روی «مشاهده کارنامه» کلیک کنید.
                </p>
              </div>
            </div>

            {data.recentSubmissions.length === 0 ? (
              <div className="p-12 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                  <PenTool className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h5 className="text-sm font-bold text-slate-900 dark:text-white">
                    هنوز تمرینی در تاریخچه ثبت نشده است
                  </h5>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    با تکمیل اولین تمرین نگارش یا گفتار، کارنامه‌های تحلیلی شما در این جدول بایگانی خواهد شد.
                  </p>
                </div>
                <Link
                  href="/practice/celpip"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition"
                >
                  <span>شروع تمرین جدید</span>
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 text-xs font-bold">
                      <th className="py-3.5 px-4 text-start">زمان ثبت</th>
                      <th className="py-3.5 px-4 text-start">آزمون</th>
                      <th className="py-3.5 px-4 text-start">مهارت</th>
                      <th className="py-3.5 px-4 text-start">شناسه تسک</th>
                      <th className="py-3.5 px-4 text-start">نمره و سطح</th>
                      <th className="py-3.5 px-4 text-end">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-sans">
                    {data.recentSubmissions.map((sub, idx) => {
                      const examInfo = getExamDisplay(sub.exam);
                      return (
                        <tr
                          key={sub.id || idx}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                        >
                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap text-xs">
                            {formatRelativeDate(sub.created_at)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${examInfo.classes}`}
                            >
                              <FlagIcon country={examInfo.country} className="w-3.5 h-2.5 rounded-2xs" />
                              <span>{examInfo.name}</span>
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                              {getSkillIcon(sub.skill)}
                              <span className="capitalize">{sub.skill}</span>
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-800 dark:text-slate-200 font-mono text-xs max-w-xs truncate">
                            {sub.task_id}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-slate-900 dark:text-white">
                                {sub.overall_score}
                              </span>
                              {sub.benchmark_level && (
                                <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-bold">
                                  {sub.benchmark_level}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-end whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setSelectedSubmission(sub)}
                              className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-xs font-bold inline-flex items-center gap-1.5 border border-indigo-200 dark:border-indigo-800 transition cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>مشاهده کارنامه</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab Content B: Mistake Bank Section ("بانک اشتباهات من") */}
        {activeTab === "mistakes" && (
          <div className="space-y-4">
            {/* Filter Bar & Search */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {/* Category Filter Pills: All, Grammar, Vocabulary, Spelling */}
              <div className="flex flex-wrap items-center gap-1.5">
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCategory(c.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      selectedCategory === c.id
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              {/* Keyword Search */}
              <div className="relative min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="جستجو در خطاهای استخراج‌شده..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-3 pr-9 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            {/* Deduplicated Mistakes Cards */}
            {filteredMistakes.length === 0 ? (
              <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                <h5 className="text-sm font-bold text-slate-900 dark:text-white">
                  هیچ خطایی در این دسته‌بندی یافت نشد
                </h5>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  فیلتر دسته‌بندی را تغییر دهید یا واژه جستجو را پاک کنید.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredMistakes.map((m) => (
                  <div
                    key={m.id}
                    className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3.5 flex flex-col justify-between hover:border-indigo-400/80 transition-colors"
                  >
                    <div className="space-y-2.5">
                      {/* Top Badges */}
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[10px] font-bold uppercase tracking-wider">
                            {m.type}
                          </span>
                          <span className="text-[11px] text-slate-400 font-mono truncate max-w-[180px]">
                            {m.task_name}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {formatRelativeDate(m.date)}
                        </span>
                      </div>

                      {/* Visual Comparison: Red Strike-through -> Green Fix */}
                      <div className="space-y-2 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800" dir="ltr">
                        {/* Original error */}
                        <div className="flex items-start gap-2 text-rose-600 dark:text-rose-400 line-through text-xs sm:text-sm font-mono font-medium">
                          <span className="shrink-0 select-none font-bold">✗</span>
                          <span className="break-words">{m.original}</span>
                        </div>

                        {/* Suggested fix */}
                        <div className="flex items-start gap-2 text-emerald-600 dark:text-emerald-400 text-xs sm:text-sm font-mono font-bold">
                          <span className="shrink-0 select-none font-bold">✓</span>
                          <span className="break-words">{m.corrected}</span>
                        </div>
                      </div>

                      {/* Rule Explanation */}
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-sans" dir="rtl">
                        💡 {m.explanation}
                      </p>
                    </div>

                    {/* Bottom Action Footer */}
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between text-xs">
                      <span className="text-[11px] text-slate-400">
                        {m.exam ? `آزمون ${m.exam.toUpperCase()}` : "ارزیابی هوشمند"}
                      </span>
                      <Link
                        href={`/practice/${(m.exam || "celpip").toLowerCase().includes("pte") ? "pte-core" : "celpip"}/${m.skill || "writing"}`}
                        className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 inline-flex items-center gap-1"
                      >
                        <span>تکرار و تسلط بر تسک</span>
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Reusable Modal: Detailed Feedback */}
      <SubmissionFeedbackModal
        submission={selectedSubmission}
        onClose={() => setSelectedSubmission(null)}
      />
    </div>
  );
}
