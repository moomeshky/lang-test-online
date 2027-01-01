"use client";

import React, { useState, useEffect, useCallback } from "react";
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
  Activity,
  RefreshCw,
  AlertCircle,
  MailCheck,
  MailWarning,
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

interface UserActivityKpis {
  totalUsers: number;
  activeUsers7d: number;
  totalSubmissions: number;
  submissions7d: number;
}

interface RecentUserRow {
  id: string;
  email: string;
  plan_tier: string;
  allowed_exams: string[];
  email_confirmed_at: string | null;
  last_sign_in_at: string | null;
  created_at: string | null;
  submission_count: number;
  ai_quota_today: number;
  ai_quota_month: number;
}

interface RecentPracticeRow {
  id: string;
  user_id: string | null;
  email: string;
  exam_type: string;
  skill: string;
  task_code: string;
  score: number | null;
  benchmark_level: string | null;
  created_at: string | null;
}

interface UserActivityResponse {
  ok: boolean;
  kpis: UserActivityKpis;
  recentUsers: RecentUserRow[];
  recentActivity: RecentPracticeRow[];
  warnings?: string[];
  generatedAt?: string;
  error?: string;
}

function formatRelativeFa(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 60) return "لحظاتی پیش";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin.toLocaleString("fa-IR")} دقیقه پیش`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr.toLocaleString("fa-IR")} ساعت پیش`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 14) return `${diffDay.toLocaleString("fa-IR")} روز پیش`;
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(d);
  } catch {
    return iso.slice(0, 10);
  }
}

function formatExamLabel(examType: string): { label: string; cls: string } {
  const key = (examType || "").toLowerCase();
  if (key === "celpip") {
    return {
      label: "CELPIP",
      cls: "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900/60",
    };
  }
  if (key === "pte" || key === "pte_core" || key === "pte-core") {
    return {
      label: "PTE Core",
      cls: "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-900/60",
    };
  }
  if (key === "tcf" || key === "tcf_canada" || key === "tcf-canada") {
    return {
      label: "TCF Canada",
      cls: "bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900/60",
    };
  }
  return {
    label: examType || "—",
    cls: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700",
  };
}

function formatTierBadge(tier: string): { label: string; cls: string } {
  const key = (tier || "free").toLowerCase();
  if (key === "admin") {
    return {
      label: "Admin",
      cls: "bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800",
    };
  }
  if (key === "pro") {
    return {
      label: "Pro",
      cls: "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
    };
  }
  if (key === "beta") {
    return {
      label: "Beta",
      cls: "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
    };
  }
  return {
    label: "Free",
    cls: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700",
  };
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
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [userActivity, setUserActivity] = useState<UserActivityResponse | null>(null);

  const fetchUserActivity = useCallback(async () => {
    setActivityLoading(true);
    setActivityError(null);
    try {
      const authHeaders = await getAdminAuthHeaders();
      const res = await fetch("/api/admin/user-activity", {
        headers: authHeaders,
        cache: "no-store",
      });
      const json: UserActivityResponse = await res.json().catch(() => ({
        ok: false,
        kpis: { totalUsers: 0, activeUsers7d: 0, totalSubmissions: 0, submissions7d: 0 },
        recentUsers: [],
        recentActivity: [],
        error: "پاسخ نامعتبر از سرور دریافت شد.",
      }));

      if (!res.ok || !json.ok) {
        setActivityError(
          res.status === 401 || res.status === 403
            ? "دسترسی ادمین تایید نشد. لطفاً دوباره وارد شوید."
            : json.error || "خطا در دریافت اطلاعات فعالیت کاربران."
        );
        return;
      }

      setUserActivity(json);
      if (typeof json.kpis?.totalUsers === "number" && json.kpis.totalUsers > 0) {
        setAnalytics((prev) => ({ ...prev, totalCandidates: json.kpis.totalUsers }));
      }
    } catch {
      setActivityError("خطا در برقراری ارتباط با سرور برای دریافت فعالیت کاربران.");
    } finally {
      setActivityLoading(false);
    }
  }, []);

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
    fetchUserActivity();
  }, [fetchUserActivity]);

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
                { key: "celpip", title: "CELPIP General", fa: "سلپیپ کانادا", flag: "ca", count: analytics.byExam.celpip, color: "bg-rose-600" },
                { key: "pte", title: "PTE Core", fa: "پی‌تی‌ای پیرسون", flag: "gb", count: analytics.byExam.pte, color: "bg-indigo-600" },
                { key: "tcf", title: "TCF Canada", fa: "تی‌سی‌اف فرانسه", flag: "fr", count: analytics.byExam.tcf, color: "bg-blue-600" },
              ].map((item) => {
                const activeTotal = analytics.byExam.celpip + analytics.byExam.pte + analytics.byExam.tcf;
                const percent = activeTotal > 0 ? Math.round((item.count / activeTotal) * 100) : 0;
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

        {/* User Activity Section (Read-Only) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-indigo-500" />
                <span>فعالیت کاربران</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                نمای زنده کاربران ثبت‌نام‌شده، سهمیه ارزیابی AI و آخرین تمرین‌های ثبت‌شده (فقط خواندنی)
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              {userActivity?.generatedAt && !activityLoading && (
                <span className="text-[11px] text-slate-400">
                  آخرین بروزرسانی: {formatRelativeFa(userActivity.generatedAt)}
                </span>
              )}
              <button
                type="button"
                onClick={fetchUserActivity}
                disabled={activityLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${activityLoading ? "animate-spin" : ""}`} />
                <span>به‌روزرسانی</span>
              </button>
            </div>
          </div>

          {activityError && (
            <div className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{activityError}</span>
              </div>
              <button
                type="button"
                onClick={fetchUserActivity}
                className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] transition shrink-0"
              >
                تلاش مجدد
              </button>
            </div>
          )}

          {/* 4 Activity KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                label: "کل کاربران ثبت‌نام‌شده",
                value: userActivity?.kpis.totalUsers,
                icon: Users,
                accent: "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400",
              },
              {
                label: "کاربران فعال ۷ روز اخیر",
                value: userActivity?.kpis.activeUsers7d,
                icon: Flame,
                accent: "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400",
              },
              {
                label: "کل تمرین‌های ثبت‌شده",
                value: userActivity?.kpis.totalSubmissions,
                icon: FileText,
                accent: "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400",
              },
              {
                label: "تمرین‌های ۷ روز اخیر",
                value: userActivity?.kpis.submissions7d,
                icon: Sparkles,
                accent: "bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400",
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {card.label}
                    </span>
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${card.accent}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                  </div>
                  <div className="text-2xl font-black text-slate-900 dark:text-white">
                    {activityLoading && !userActivity
                      ? "..."
                      : (card.value ?? 0).toLocaleString("fa-IR")}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Two-column or stacked tables: Recent Users + Recent Practice Activity */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Recent Users Table (latest 30) */}
            <div className="xl:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-indigo-500" />
                  <span>کاربران اخیر (۳۰ کاربر آخر)</span>
                </h3>
                <span className="text-[11px] text-slate-400">
                  {(userActivity?.recentUsers.length ?? 0).toLocaleString("fa-IR")} کاربر
                </span>
              </div>

              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 sticky top-0 z-10">
                      <tr className="border-b border-slate-200/70 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-3 font-semibold text-start">ایمیل</th>
                        <th className="py-2.5 px-3 font-semibold text-start">پلن و دسترسی</th>
                        <th className="py-2.5 px-3 font-semibold text-start">وضعیت ایمیل</th>
                        <th className="py-2.5 px-3 font-semibold text-start">آخرین ورود</th>
                        <th className="py-2.5 px-3 font-semibold text-center">تمرین</th>
                        <th className="py-2.5 px-3 font-semibold text-center">AI (امروز/ماه)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {activityLoading && !userActivity ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-400">
                            در حال بارگذاری لیست کاربران...
                          </td>
                        </tr>
                      ) : !userActivity || userActivity.recentUsers.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-400">
                            هنوز کاربری ثبت‌نام نکرده است.
                          </td>
                        </tr>
                      ) : (
                        userActivity.recentUsers.map((u) => {
                          const tier = formatTierBadge(u.plan_tier);
                          const confirmed = Boolean(u.email_confirmed_at);
                          return (
                            <tr
                              key={u.id}
                              className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition"
                            >
                              <td className="py-2.5 px-3 font-medium text-slate-800 dark:text-slate-100 max-w-[190px] truncate" dir="ltr" title={u.email}>
                                {u.email}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex flex-wrap items-center gap-1" dir="ltr">
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${tier.cls}`}>
                                    {tier.label}
                                  </span>
                                  {u.allowed_exams.map((ex) => {
                                    const badge = formatExamLabel(ex);
                                    return (
                                      <span
                                        key={ex}
                                        className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${badge.cls}`}
                                      >
                                        {badge.label}
                                      </span>
                                    );
                                  })}
                                </div>
                              </td>
                              <td className="py-2.5 px-3">
                                {confirmed ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                    <MailCheck className="w-3 h-3" />
                                    <span>تأیید شده</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                    <MailWarning className="w-3 h-3" />
                                    <span>در انتظار تأیید</span>
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                {formatRelativeFa(u.last_sign_in_at)}
                              </td>
                              <td className="py-2.5 px-3 text-center font-bold text-slate-700 dark:text-slate-200">
                                {u.submission_count.toLocaleString("fa-IR")}
                              </td>
                              <td className="py-2.5 px-3 text-center text-slate-600 dark:text-slate-300 whitespace-nowrap" dir="ltr">
                                <span className="font-bold text-indigo-600 dark:text-indigo-400">
                                  {u.ai_quota_today}
                                </span>
                                <span className="text-slate-400"> / {u.ai_quota_month}</span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Recent Practice Activity Feed (latest 25) */}
            <div className="xl:col-span-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-emerald-500" />
                  <span>آخرین فعالیت‌های تمرینی (۲۵ مورد اخیر)</span>
                </h3>
                <span className="text-[11px] text-slate-400">
                  {(
                    userActivity?.recentActivity.filter(
                      (row) => row.exam_type !== "tef_canada" && row.exam_type !== "tef"
                    ).length ?? 0
                  ).toLocaleString("fa-IR")}{" "}
                  تمرین
                </span>
              </div>

              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
                  {activityLoading && !userActivity ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      در حال بارگذاری آخرین تمرین‌ها...
                    </div>
                  ) : !userActivity ||
                    userActivity.recentActivity.filter(
                      (row) => row.exam_type !== "tef_canada" && row.exam_type !== "tef"
                    ).length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      هنوز تمرینی توسط کاربران ثبت نشده است.
                    </div>
                  ) : (
                    userActivity.recentActivity
                      .filter((row) => row.exam_type !== "tef_canada" && row.exam_type !== "tef")
                      .map((item) => {
                        const examBadge = formatExamLabel(item.exam_type);
                        return (
                          <div
                            key={item.id}
                            className="p-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate" dir="ltr" title={item.email}>
                                {item.email}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5" dir="ltr">
                                <span className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${examBadge.cls}`}>
                                  {examBadge.label}
                                </span>
                                {item.task_code && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                    {item.task_code}
                                  </span>
                                )}
                                {item.benchmark_level && (
                                  <span className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                                    {item.benchmark_level}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="text-end shrink-0 space-y-1">
                              <div className="text-xs font-black text-slate-900 dark:text-white" dir="ltr">
                                {item.score !== null ? item.score : "—"}
                              </div>
                              <div className="text-[10px] text-slate-400 whitespace-nowrap">
                                {formatRelativeFa(item.created_at)}
                              </div>
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>
              </div>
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

