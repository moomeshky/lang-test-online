"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  BarChart3,
  BookOpen,
  Users,
  Compass,
  Layers,
  Sparkles,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Target,
  FileText,
  Flame,
  Globe,
} from "lucide-react";
import AdminLayout from "@/components/admin/AdminLayout";
import { loadAllQuestions, type ExamQuestion } from "@/lib/questionsRepo";
import { getSupabaseClient } from "@/lib/supabase";
import { getAdminAuthHeaders } from "@/lib/adminAuth";
import { FlagIcon } from "@/components/FlagIcon";

interface AnalyticsData {
  totalQuestions: number;
  byExam: {
    celpip: number;
    pte: number;
    tcf: number;
    tef: number;
  };
  bySkill: {
    speaking: number;
    writing: number;
    reading: number;
    listening: number;
  };
  totalPredictions: number;
  stagedScrapedCount: number;
  totalCandidates: number;
  activeStudyPlans: number;
}

export default function AdminOverviewPage() {
  const [loading, setLoading] = useState(true);
  const [analytics, setAnalytics] = useState<AnalyticsData>({
    totalQuestions: 0,
    byExam: { celpip: 0, pte: 0, tcf: 0, tef: 0 },
    bySkill: { speaking: 0, writing: 0, reading: 0, listening: 0 },
    totalPredictions: 0,
    stagedScrapedCount: 0,
    totalCandidates: 1,
    activeStudyPlans: 1,
  });
  const [recentPlans, setRecentPlans] = useState<any[]>([]);

  useEffect(() => {
    async function loadData() {
      try {
        // 1. Load questions repository count
        const allQuestions = await loadAllQuestions();

        const byExam = { celpip: 0, pte: 0, tcf: 0, tef: 0 };
        const bySkill = { speaking: 0, writing: 0, reading: 0, listening: 0 };
        let predictions = 0;

        allQuestions.forEach((q) => {
          if (byExam[q.exam_type] !== undefined) byExam[q.exam_type]++;
          if (bySkill[q.skill] !== undefined) bySkill[q.skill]++;
          if (q.is_prediction || q.metadata?.frequency === "high") predictions++;
        });

        // 2. Fetch staged scraper items count
        let stagedCount = 0;
        try {
          const authHeaders = await getAdminAuthHeaders();
          const res = await fetch("/api/admin/scraper-queue", { headers: authHeaders });
          if (res.ok) {
            const data = await res.json();
            stagedCount = data.totalStaged || 0;
          }
        } catch {
          // Fallback
        }

        // 3. Fetch candidates & study plans from Supabase if active
        let candidatesCount = 1;
        let studyPlansCount = 1;
        let loadedPlans: any[] = [];

        const supabase = getSupabaseClient();
        if (supabase) {
          try {
            const { count: plansCount, data: plansData } = await supabase
              .from("user_study_plans")
              .select("*", { count: "exact" })
              .limit(5);

            if (plansCount !== null) studyPlansCount = Math.max(plansCount, 1);
            if (plansData) loadedPlans = plansData;

            const { count: profilesCount } = await supabase
              .from("profiles")
              .select("*", { count: "exact", head: true });

            if (profilesCount !== null) candidatesCount = Math.max(profilesCount, 1);
          } catch {
            // Table might not exist yet
          }
        }

        // Fallback demo recent plans if empty
        if (loadedPlans.length === 0) {
          loadedPlans = [
            {
              id: "demo-1",
              target_exam: "celpip",
              target_clb: "CLB 9",
              daily_minutes: 60,
              target_date: "2026-12-15",
              created_at: new Date().toISOString(),
            },
            {
              id: "demo-2",
              target_exam: "pte-core",
              target_clb: "CLB 8",
              daily_minutes: 90,
              target_date: "2026-11-28",
              created_at: new Date().toISOString(),
            },
            {
              id: "demo-3",
              target_exam: "tcf-canada",
              target_clb: "NCLC 7",
              daily_minutes: 60,
              target_date: "2027-01-20",
              created_at: new Date().toISOString(),
            },
          ];
        }

        setRecentPlans(loadedPlans);
        setAnalytics({
          totalQuestions: allQuestions.length,
          byExam,
          bySkill,
          totalPredictions: predictions,
          stagedScrapedCount: stagedCount,
          totalCandidates: candidatesCount,
          activeStudyPlans: studyPlansCount,
        });
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  return (
    <AdminLayout activeTab="overview">
      <div className="space-y-6">
        {/* Welcome Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              داشبورد مدیریت و راهبری پلتفرم
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              نظارت بر بانک سوالات، فرآیند خزش خودکار، آمار داوطلبان و برنامه‌های مطالعاتی
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/admin/questions"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>مدیریت سوالات</span>
            </Link>
            <Link
              href="/admin/scraper-review"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold shadow-md shadow-amber-500/20 transition"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>صف بازبینی ({analytics.stagedScrapedCount})</span>
            </Link>
          </div>
        </div>

        {/* 4 Key Metrics Overview Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Metric 1: Total Questions */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xs flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                کل سوالات فعال در پلتفرم
              </span>
              <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <BookOpen className="w-4 h-4" />
              </div>
            </div>
            <div>
              <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                {loading ? "..." : analytics.totalQuestions.toLocaleString("fa-IR")}
              </span>
              <span className="text-xs text-slate-400 ms-1.5">سوال</span>
            </div>
            <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>شامل {analytics.totalPredictions} سوال پرتکرار (Real Exam)</span>
            </div>
          </div>

          {/* Metric 2: Scraper Queue Pending */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xs flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                در انتظار تایید خزشگر
              </span>
              <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Layers className="w-4 h-4" />
              </div>
            </div>
            <div>
              <span className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400">
                {loading ? "..." : analytics.stagedScrapedCount.toLocaleString("fa-IR")}
              </span>
              <span className="text-xs text-slate-400 ms-1.5">مورد در صف</span>
            </div>
            <Link
              href="/admin/scraper-review"
              className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline font-bold flex items-center gap-1"
            >
              <span>بررسی و انتشار به بانک سوالات</span>
              <ArrowLeft className="w-3 h-3" />
            </Link>
          </div>

          {/* Metric 3: Total Candidates */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xs flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                داوطلبان ثبت‌نام‌شده
              </span>
              <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div>
              <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                {loading ? "..." : analytics.totalCandidates.toLocaleString("fa-IR")}
              </span>
              <span className="text-xs text-slate-400 ms-1.5">کاربر فعال</span>
            </div>
            <div className="text-[11px] text-slate-400 flex items-center gap-1">
              <span>مدیریت هویت با Supabase Auth</span>
            </div>
          </div>

          {/* Metric 4: Active Study Plans */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xs flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                برنامه‌های مطالعاتی فعال
              </span>
              <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/80 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                <Compass className="w-4 h-4" />
              </div>
            </div>
            <div>
              <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                {loading ? "..." : analytics.activeStudyPlans.toLocaleString("fa-IR")}
              </span>
              <span className="text-xs text-slate-400 ms-1.5">پلن هوشمند</span>
            </div>
            <div className="text-[11px] text-purple-600 dark:text-purple-400 font-semibold flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>منتور هوش مصنوعی و شمارش معکوس</span>
            </div>
          </div>
        </div>

        {/* Questions Distribution Breakdown Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Questions by Exam */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-indigo-500" />
                <span>توزیع سوالات بر حسب آزمون هدف</span>
              </h2>
              <Link
                href="/admin/questions"
                className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold hover:underline"
              >
                مشاهده همه
              </Link>
            </div>

            <div className="space-y-3">
              {[
                { key: "celpip", title: "CELPIP General", fa: "سلپیپ کانادا", flag: "ca", count: analytics.byExam.celpip, color: "bg-red-500" },
                { key: "pte", title: "PTE Core™", fa: "پی‌تی‌ای پیرسون", flag: "gb", count: analytics.byExam.pte, color: "bg-teal-500" },
                { key: "tcf", title: "TCF Canada", fa: "تی‌سی‌اف فرانسه", flag: "fr", count: analytics.byExam.tcf, color: "bg-blue-500" },
                { key: "tef", title: "TEF Canada", fa: "تف کانادا", flag: "fr", count: analytics.byExam.tef, color: "bg-rose-500" },
              ].map((item) => {
                const percent = analytics.totalQuestions > 0 ? Math.round((item.count / analytics.totalQuestions) * 100) : 0;
                return (
                  <div key={item.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <FlagIcon country={item.flag as any} className="w-4 h-2.5 rounded-xs" />
                        <span className="font-extrabold text-slate-900 dark:text-white" dir="ltr">
                          {item.title}
                        </span>
                        <span className="text-slate-400">({item.fa})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-700 dark:text-slate-200">
                          {item.count} سوال
                        </span>
                        <span className="text-[10px] text-slate-400 w-8 text-end">
                          ({percent}%)
                        </span>
                      </div>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className={`h-full rounded-full ${item.color} transition-all duration-500`} style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Questions by Skill */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-purple-500" />
                <span>توزیع سوالات بر حسب مهارت‌های زبانی</span>
              </h2>
              <span className="text-xs text-slate-400">۴ مهارت اصلی</span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              {[
                { id: "speaking", title: "Speaking", fa: "مکالمه و گفتار", icon: "🎙️", count: analytics.bySkill.speaking, bg: "bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900/50" },
                { id: "writing", title: "Writing", fa: "نگارش و ایمیل", icon: "✍️", count: analytics.bySkill.writing, bg: "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/50" },
                { id: "reading", title: "Reading", fa: "درک مطلب و متون", icon: "📖", count: analytics.bySkill.reading, bg: "bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 border-teal-200 dark:border-teal-900/50" },
                { id: "listening", title: "Listening", fa: "شنیداری و صوتی", icon: "🎧", count: analytics.bySkill.listening, bg: "bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-900/50" },
              ].map((skill) => (
                <div key={skill.id} className={`p-4 rounded-2xl border ${skill.bg} flex flex-col justify-between gap-2`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xl">{skill.icon}</span>
                    <span className="text-lg font-black">{skill.count}</span>
                  </div>
                  <div>
                    <h3 className="font-extrabold text-xs" dir="ltr">{skill.title}</h3>
                    <p className="text-[10px] opacity-80">{skill.fa}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Recent Study Plans / Candidate Activity Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Compass className="w-4 h-4 text-indigo-500" />
                <span>برنامه‌های مطالعاتی اخیر داوطلبان (Active Study Plans)</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                داوطلبانی که فرآیند آنبوردینگ هوشمند را تکمیل کرده‌اند
              </p>
            </div>
            <Link
              href="/onboarding"
              className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold hover:underline"
            >
              نمایش ویزارد آنبوردینگ
            </Link>
          </div>

          <div className="overflow-x-auto no-scrollbar">
            <table className="w-full text-xs text-start">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400">
                  <th className="py-2.5 px-3 font-semibold text-start">آزمون هدف</th>
                  <th className="py-2.5 px-3 font-semibold text-start">نمره معیار</th>
                  <th className="py-2.5 px-3 font-semibold text-start">زمان مطالعه روزانه</th>
                  <th className="py-2.5 px-3 font-semibold text-start">تاریخ آزمون</th>
                  <th className="py-2.5 px-3 font-semibold text-start">وضعیت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {recentPlans.map((plan, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                    <td className="py-3 px-3 font-bold text-slate-900 dark:text-white uppercase">
                      {plan.target_exam}
                    </td>
                    <td className="py-3 px-3 font-semibold text-indigo-600 dark:text-indigo-400">
                      {plan.target_clb || "CLB 9"}
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                      {plan.daily_minutes || 60} دقیقه در روز
                    </td>
                    <td className="py-3 px-3 text-slate-500 font-mono" dir="ltr">
                      {plan.target_date || "ثبت‌نشده"}
                    </td>
                    <td className="py-3 px-3">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>فعال</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

function ArrowLeft(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
    </svg>
  );
}

