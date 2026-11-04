"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import SignUpForm from "@/components/auth/SignUpForm";

function SignUpContent() {
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo");

  return (
    <div className="w-full max-w-md mx-auto">
      {/* Branding Header */}
      <div className="text-center mb-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 mb-3 group focus:outline-none"
        >
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-indigo-700 flex items-center justify-center font-black text-white text-xl shadow-lg shadow-indigo-500/25 group-hover:scale-105 transition-transform">
            L
          </div>
          <span className="font-extrabold text-2xl tracking-tight text-slate-900 dark:text-white">
            LinguaPrep AI
          </span>
        </Link>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
          ثبت‌نام و عضویت داوطلب
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
          سامانه هوشمند ارزیابی و شبیه‌ساز آزمون‌های زبان کانادا (CELPIP, PTE Core, TCF & TEF)
        </p>
      </div>

      {/* Form Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl p-6 sm:p-8 transition-all">
        <SignUpForm returnTo={returnTo} />

        <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
          <span>قبلاً ثبت‌نام کرده‌اید؟ </span>
          <Link
            href="/auth/login"
            className="font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 underline"
          >
            ورود به حساب کاربری
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function SignUpPage() {
  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-10" dir="rtl">
      <Suspense
        fallback={
          <div className="w-full max-w-md mx-auto h-96 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse flex items-center justify-center">
            <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <SignUpContent />
      </Suspense>
    </div>
  );
}

