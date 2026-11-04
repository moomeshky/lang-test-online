"use client";

import React from "react";
import { Zap, AlertTriangle, ShieldCheck, Clock, Info } from "lucide-react";
import type { QuotaStatus } from "@/lib/quota/dailyQuota";

export interface AIQuotaBadgeProps {
  quota: QuotaStatus | null;
  isLoading?: boolean;
  className?: string;
  onClick?: () => void;
}

export function AIQuotaBadge({
  quota,
  isLoading,
  className = "",
  onClick,
}: AIQuotaBadgeProps) {
  if (isLoading && !quota) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-400 animate-pulse ${className}`}
      >
        <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-600" />
        <span>در حال بررسی سهمیه روزانه…</span>
      </div>
    );
  }

  if (!quota) return null;

  // 1. Admin Unlimited Access
  if (quota.is_admin || quota.tier === "admin") {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 shadow-2xs select-none ${className}`}
        title="حساب کاربری مدیریت با دسترسی ارزیابی نامحدود"
      >
        <ShieldCheck className="w-3.5 h-3.5 text-amber-500 shrink-0" />
        <span>دسترسی مدیریت (نامحدود)</span>
      </div>
    );
  }

  const { remaining, limit } = quota;

  // 2. Quota Depleted (0 remaining)
  if (remaining <= 0) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 shadow-2xs transition-all hover:bg-rose-100 dark:hover:bg-rose-900/50 cursor-pointer ${className}`}
        title="کلیک برای مشاهده جزئیات شارژ مجدد سهمیه"
      >
        <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
        <span>سهمیه ارزیابی امروز: ۰ از {limit}</span>
        <Clock className="w-3 h-3 opacity-70" />
      </button>
    );
  }

  // 3. Normal / Available Quota
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
        remaining === 1
          ? "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 hover:bg-amber-100"
          : "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/40"
      } shadow-2xs ${className}`}
      title={`سهمیه ارزیابی امروز: ${remaining} از ${limit} باقی‌مانده (ریست در ۰۰:۰۰ UTC)`}
    >
      <Zap className={`w-3.5 h-3.5 ${remaining === 1 ? "text-amber-500" : "text-indigo-600 dark:text-indigo-400"} shrink-0`} />
      <span>سهمیه ارزیابی امروز: {remaining} از {limit}</span>
    </button>
  );
}

