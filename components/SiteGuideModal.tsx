"use client";

import React, { useEffect } from "react";
import {
  X,
  BookOpen,
  Trophy,
  Sparkles,
  ShieldCheck,
  Compass,
} from "lucide-react";

export interface SiteGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const GUIDE_CARDS = [
  {
    icon: BookOpen,
    accent:
      "bg-emerald-500/12 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30",
    title: "تمرین آزاد در برابر شبیه‌ساز تسک",
    body: "در «تمرین آزاد» می‌توانید تایمر را متوقف یا ریست کنید، متن مکالمه و راهنماها را ببینید و با آرامش یاد بگیرید. در «شبیه‌ساز تسک» تایمر رسمی اجرا می‌شود و راهنما تا ثبت پاسخ قفل می‌ماند تا شرایط واقعی آزمون را تجربه کنید.",
  },
  {
    icon: Trophy,
    accent:
      "bg-rose-500/12 text-rose-700 border-rose-200/80 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30",
    title: "آزمون‌های کامل ماک (۲۸ ماک)",
    body: "شبیه‌سازی کامل هر ۴ مهارت (Listening، Reading، Writing و Speaking) با زمان‌بندی رسمی و ارزیابی هوشمند؛ کارنامه و نمره CLB هر آزمون به‌صورت دائمی در تاریخچه حساب شما ذخیره می‌شود.",
  },
  {
    icon: Sparkles,
    accent:
      "bg-indigo-500/12 text-indigo-700 border-indigo-200/80 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/30",
    title: "سایه‌نویسی و نوار ترجمه هوشمند",
    body: "در بخش Writing می‌توانید با حالت «سایه‌نویسی»، الگوهای استاندارد سیستم، بازنویسی طلایی یا متن دلخواه خود را با هایلایت زنده کلمات تمرین کنید. همچنین با انتخاب هر کلمه انگلیسی در صفحه، ترجمه و کاربرد آن فوراً نمایش داده می‌شود.",
  },
  {
    icon: ShieldCheck,
    accent:
      "bg-amber-500/12 text-amber-700 border-amber-200/80 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30",
    title: "سهمیه و پلن‌ها",
    body: "مهمان: ۲ ارزیابی تست • رایگان: ۵ ارزیابی روزانه / ۲۰ ماهانه + ماک ۱ + ۳ نمونه رسمی، ۳ تالیفی و ۳ تجربه قبلی از هر تسک • پرو و بتا: ۳۰ ارزیابی روزانه / ۳۵۰ ماهانه + دسترسی کامل به هر ۲۸ ماک و کل بانک سوالات.",
  },
];

export default function SiteGuideModal({
  isOpen,
  onClose,
}: SiteGuideModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="site-guide-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl my-auto max-h-[90vh] overflow-y-auto rounded-3xl bg-white/92 dark:bg-slate-900/95 backdrop-blur-xl border border-white/80 dark:border-slate-700/80 shadow-2xl p-5 sm:p-6 space-y-5"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200/75 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-slate-900 text-white dark:bg-white dark:text-slate-950 flex items-center justify-center shadow-sm shrink-0">
              <Compass className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2
                id="site-guide-modal-title"
                className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight"
              >
                راهنمای سریع CLBTrack
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                همه ابزارهایی که برای رسیدن به نمره هدف خود در سایت دارید
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن راهنمای سایت"
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Scannable Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {GUIDE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="rounded-2xl bg-white/75 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 p-4 space-y-2.5 shadow-2xs"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${card.accent}`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                    {card.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {card.body}
                </p>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="pt-2 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-rose-600 text-white dark:bg-white dark:text-slate-950 dark:hover:bg-rose-500 dark:hover:text-white text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer"
          >
            متوجه شدم
          </button>
        </div>
      </div>
    </div>
  );
}
