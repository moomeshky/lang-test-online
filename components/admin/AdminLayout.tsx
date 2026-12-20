"use client";

import React, { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ShieldCheck,
  BarChart3,
  BookOpen,
  Sparkles,
  ExternalLink,
  LogOut,
  Layers,
  Search,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
} from "lucide-react";
import { useAdminGuard, setLocalAdminMode } from "@/lib/adminAuth";
import { getSupabaseClient } from "@/lib/supabase";

interface AdminLayoutProps {
  children: React.ReactNode;
  activeTab?: "overview" | "questions" | "scraper" | "import" | "studio";
}

export default function AdminLayout({ children, activeTab }: AdminLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { isAdmin, user, isLoading } = useAdminGuard();
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center p-6 text-center space-y-4" dir="rtl">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-500 flex items-center justify-center animate-pulse">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
            در حال احراز هویت و بررسی دسترسی مدیریت...
          </h2>
          <p className="text-xs text-slate-400">
            بررسی مجوزهای Supabase Auth و نقش مدیر سیستم
          </p>
        </div>
        <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center space-y-4" dir="rtl">
        <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 flex items-center justify-center">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          دسترسی غیرمجاز
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
          این بخش تنها ویژه مدیران سیستم است. در حال انتقال به داشبورد داوطلبان...
        </p>
        <Link
          href="/dashboard"
          className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold shadow-md hover:bg-indigo-700 transition"
        >
          بازگشت به داشبورد
        </Link>
      </div>
    );
  }

  const handleSignOut = async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setLocalAdminMode(false);
    localStorage.removeItem("lang_auth_user");
    if (!isMounted) return;
    router.push("/auth/login");
  };

  const navLinks = [
    {
      id: "overview",
      href: "/admin",
      label: "داشبورد و آمار",
      icon: <BarChart3 className="w-4 h-4" />,
      active: pathname === "/admin",
    },
    {
      id: "questions",
      href: "/admin/questions",
      label: "مدیریت سوالات",
      icon: <BookOpen className="w-4 h-4" />,
      active: pathname.startsWith("/admin/questions"),
    },
    {
      id: "scraper",
      href: "/admin/scraper-review",
      label: "صف بازبینی خزشگر",
      icon: <Layers className="w-4 h-4" />,
      active: pathname.startsWith("/admin/scraper-review"),
    },
    { id: "studio", label: "استودیوی هوشمند", href: "/admin/studio", icon: <Sparkles className="w-4 h-4" /> },
  {
      id: "import",
      href: "/admin/import",
      label: "درون‌ریزی و هوش مصنوعی",
      icon: <Sparkles className="w-4 h-4" />,
      active: pathname.startsWith("/admin/import"),
    },
  ];

  return (
    <div className="w-full min-h-screen bg-slate-50 dark:bg-[#0B101B] text-slate-900 dark:text-slate-100" dir="rtl">
      {/* Top Admin Sticky Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand & Badge */}
          <div className="flex items-center gap-3">
            <Link href="/admin" className="flex items-center gap-2.5 group">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 to-amber-600 text-white flex items-center justify-center font-black shadow-md shadow-amber-500/25 group-hover:scale-105 transition-transform">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-sm sm:text-base tracking-tight text-slate-900 dark:text-white">
                    LinguaPrep Admin
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                    پنل مدیریت
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 hidden sm:block">
                  مدیریت آزمون‌ها، بانک سوالات و داده‌های استخراج شده
                </p>
              </div>
            </Link>
          </div>

          {/* Desktop Navigation Tabs */}
          <nav className="hidden md:flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-2xl border border-slate-200/80 dark:border-slate-700/80">
            {navLinks.map((tab) => (
              <Link
                key={tab.id}
                href={tab.href}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  tab.active
                    ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </Link>
            ))}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {user?.email && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-medium bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span dir="ltr" className="font-mono">{user.email}</span>
              </span>
            )}

            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition"
              title="مشاهده نمای داوطلبان"
            >
              <span>مشاهده پلتفرم</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>

            <button
              type="button"
              onClick={handleSignOut}
              className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
              title="خروج از حساب مدیریت"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile Sub-Navigation Bar */}
        <div className="md:hidden border-t border-slate-100 dark:border-slate-800 px-4 py-2 flex items-center justify-around gap-1 overflow-x-auto no-scrollbar">
          {navLinks.map((tab) => (
            <Link
              key={tab.id}
              href={tab.href}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${
                tab.active
                  ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </Link>
          ))}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <Suspense
          fallback={
            <div className="h-64 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse flex items-center justify-center">
              <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
            </div>
          }
        >
          {children}
        </Suspense>
      </main>
    </div>
  );
}

