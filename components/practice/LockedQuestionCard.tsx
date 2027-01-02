"use client";

import React from "react";
import { Lock, ArrowRight, Sparkles } from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import {
  formatAllowedExamsRestrictionFa,
  type AllowedExamKey,
  type EffectiveAccessTier,
} from "@/lib/accessPolicy";

export interface LockedQuestionCardProps {
  effectiveExamTier: EffectiveAccessTier;
  examRestrictedByPlan?: boolean;
  allowedExams?: readonly AllowedExamKey[] | null;
  questionTitle?: string;
  onBackToList?: () => void;
}

export default function LockedQuestionCard({
  effectiveExamTier,
  examRestrictedByPlan = false,
  allowedExams,
  questionTitle,
  onBackToList,
}: LockedQuestionCardProps) {
  const { openAuthModal } = usePlatform();
  const isGuest = effectiveExamTier === "guest";

  return (
    <div
      dir="rtl"
      className="rounded-2xl border border-amber-300/80 dark:border-amber-800/70 bg-white/95 dark:bg-slate-900/95 shadow-sm p-6 sm:p-8 text-center max-w-xl mx-auto my-6 space-y-4"
    >
      <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center mx-auto text-amber-600 dark:text-amber-400">
        <Lock className="w-6 h-6" />
      </div>

      <div className="space-y-1.5">
        <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
          {isGuest
            ? "این تمرین نیاز به ورود رایگان دارد"
            : examRestrictedByPlan
            ? "خارج از آزمون‌های اشتراک شما"
            : "این تمرین ویژه نسخه Pro است"}
        </h2>
        {questionTitle && (
          <p dir="ltr" className="text-xs font-en font-semibold text-slate-500 dark:text-slate-400 truncate">
            {questionTitle}
          </p>
        )}
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-md mx-auto">
          {isGuest
            ? "۲ نمونه اول برای مهمان باز است؛ برای باز شدن نمونه‌های بیشتر رایگان وارد شوید."
            : examRestrictedByPlan
            ? `${formatAllowedExamsRestrictionFa(allowedExams)} نمونه‌های رایگان این بخش برای شما باز است.`
            : "نمونه‌های رایگان این تسک باز هستند؛ برای دسترسی به کل بانک سوالات، نسخه Pro را فعال کنید."}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
        {isGuest ? (
          <button
            type="button"
            onClick={() => openAuthModal("general_convert")}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-indigo-600 dark:bg-white dark:text-slate-950 dark:hover:bg-indigo-500 dark:hover:text-white text-white text-xs sm:text-sm font-bold transition cursor-pointer shadow-xs"
          >
            <Lock className="w-4 h-4" />
            <span>ورود / عضویت رایگان</span>
          </button>
        ) : (
          <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300/80 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs sm:text-sm font-bold">
            <Sparkles className="w-4 h-4" />
            <span>{examRestrictedByPlan ? "به‌زودی" : "بانک کامل Pro"}</span>
          </span>
        )}

        {onBackToList && (
          <button
            type="button"
            onClick={onBackToList}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold transition cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>بازگشت به کاتالوگ تمرین‌ها</span>
          </button>
        )}
      </div>
    </div>
  );
}
