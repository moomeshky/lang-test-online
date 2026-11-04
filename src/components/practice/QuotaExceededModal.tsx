"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle, Clock, Sparkles, BookOpen, CheckCircle, X } from "lucide-react";
import type { QuotaStatus } from "@/lib/quota/dailyQuota";

export interface QuotaExceededModalProps {
  isOpen: boolean;
  onClose: () => void;
  quota?: QuotaStatus | null;
}

export function QuotaExceededModal({
  isOpen,
  onClose,
  quota,
}: QuotaExceededModalProps) {
  if (!isOpen) return null;

  const resetAtDate = quota?.reset_at ? new Date(quota.reset_at) : null;
  const resetTimeString = resetAtDate
    ? resetAtDate.toLocaleTimeString("fa-IR", {
        timeZone: "UTC",
        hour: "2-digit",
        minute: "2-digit",
      }) + " UTC"
    : "۰۰:۰۰ UTC";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200"
      dir="rtl"
    >
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-7 space-y-5 overflow-hidden">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 left-4 p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Decorative Header Icon */}
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-amber-500 to-rose-500 text-white flex items-center justify-center mx-auto shadow-lg shadow-rose-500/25">
          <AlertCircle className="w-8 h-8" />
        </div>

        {/* Text Content */}
        <div className="text-center space-y-2">
          <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
            پایان سهمیه ارزیابی هوش مصنوعی امروز
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            شما از تمام <strong className="text-indigo-600 dark:text-indigo-400 font-bold">{quota?.limit || 5} سهمیه رایگان روزانه</strong> خود برای تحلیل گفتار و نگارش استفاده کرده‌اید.
          </p>
        </div>

        {/* Reset Info Box */}
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 space-y-2 text-start">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
            <span>زمان شارژ مجدد سهمیه:</span>
          </div>
          <p className="text-[12px] text-amber-700 dark:text-amber-400 leading-relaxed">
            سهمیه ارزیابی‌ها هر شب در ساعت <strong>{resetTimeString} (نیمه‌شب گرینویچ)</strong> مجدداً به صورت خودکار تا ۵ اعتبار رایگان شارژ خواهد شد.
          </p>
        </div>

        {/* Productive Next Steps */}
        <div className="space-y-2 pt-1">
          <Link
            href="/dashboard"
            onClick={onClose}
            className="w-full py-3 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm shadow-md shadow-indigo-600/25 flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span>مشاهده گزارش تحلیل عملکرد و پیشرفت</span>
          </Link>

          <Link
            href="/workshop/mistakes"
            onClick={onClose}
            className="w-full py-2.5 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-indigo-500" />
            <span>مرور بانک اشتباهات (Mistake Vault)</span>
          </Link>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 text-center text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 font-medium cursor-pointer"
          >
            ادامه تمرین در حالت خودخوان (بدون ارزیابی)
          </button>
        </div>
      </div>
    </div>
  );
}

