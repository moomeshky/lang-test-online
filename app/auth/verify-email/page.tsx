"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  MailCheck,
  RotateCcw,
  Clock,
  ArrowRight,
  ExternalLink,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Inbox,
  ShieldCheck,
} from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";

function InstagramIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
    </svg>
  );
}

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const emailParam = searchParams.get("email") || "";

  const [cooldown, setCooldown] = useState(60);
  const [isResending, setIsResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState(false);
  const [resendError, setResendError] = useState<string | null>(null);

  // 60-second cooldown timer
  useEffect(() => {
    if (cooldown <= 0) return;
    const interval = setInterval(() => {
      setCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldown]);

  const handleResendLink = async () => {
    if (cooldown > 0 || isResending) return;

    setIsResending(true);
    setResendError(null);
    setResendSuccess(false);

    const supabase = getSupabaseClient();

    // Fallback if Supabase credentials are in mock/demo mode
    if (!supabase || !emailParam) {
      setTimeout(() => {
        setIsResending(false);
        setResendSuccess(true);
        setCooldown(60);
      }, 700);
      return;
    }

    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: emailParam,
        options: {
          emailRedirectTo: `${origin}/auth/callback`,
        },
      });

      if (error) {
        setResendError(error.message);
      } else {
        setResendSuccess(true);
        setCooldown(60);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "خطا در ارسال مجدد ایمیل فعال‌سازی";
      setResendError(msg);
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="w-full max-w-lg mx-auto space-y-6">
      {/* 1. Main Verification Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl p-6 sm:p-8 text-center space-y-6 transition-all">
        {/* Animated Mail Check Icon */}
        <div className="relative w-20 h-20 mx-auto">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-purple-600 text-white flex items-center justify-center shadow-xl shadow-indigo-500/25">
            <MailCheck className="w-10 h-10" />
          </div>
          <div className="absolute -bottom-1 -left-1 w-6 h-6 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900 flex items-center justify-center text-white">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>

        {/* Messaging */}
        <div className="space-y-2">
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            ایمیل فعال‌سازی برای شما ارسال شد
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-md mx-auto">
            ایمیل فعال‌سازی برای شما ارسال شد. لطفاً صندوق ورودی (یا اسپم) خود را بررسی کنید و روی لینک تأیید بزنید.
          </p>
        </div>

        {/* Candidate Email Badge */}
        {emailParam && (
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 max-w-xs mx-auto">
            <div className="text-[11px] text-slate-400 font-semibold mb-0.5">
              آدرس ایمیل مقصد:
            </div>
            <div dir="ltr" className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400 truncate">
              {emailParam}
            </div>
          </div>
        )}

        {/* Resend Status Feedback */}
        {resendSuccess && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>لینک فعال‌سازی جدید با موفقیت به ایمیل شما ارسال گردید.</span>
          </div>
        )}

        {resendError && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{resendError}</span>
          </div>
        )}

        {/* Resend Button with 60-Second Cooldown */}
        <div className="pt-2">
          <button
            type="button"
            onClick={handleResendLink}
            disabled={cooldown > 0 || isResending}
            className={`w-full py-3 px-4 rounded-2xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
              cooldown > 0 || isResending
                ? "bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed border border-slate-200 dark:border-slate-700"
                : "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-indigo-200 dark:border-indigo-800 shadow-xs"
            }`}
          >
            {isResending ? (
              <>
                <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                <span>در حال ارسال مجدد...</span>
              </>
            ) : cooldown > 0 ? (
              <>
                <Clock className="w-4 h-4 text-slate-400 animate-pulse" />
                <span>ارسال مجدد لینک ({cooldown} ثانیه دیگر)</span>
              </>
            ) : (
              <>
                <RotateCcw className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>ارسال مجدد لینک تأیید (Resend Link)</span>
              </>
            )}
          </button>
        </div>

        {/* Helpful Tip */}
        <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/40 text-start space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
            <Inbox className="w-4 h-4 text-amber-600 shrink-0" />
            <span>ایمیل را در اینباکس پیدا نکردید؟</span>
          </div>
          <p className="text-[11px] text-amber-700 dark:text-amber-400 leading-relaxed">
            گاهی ممکن است ایمیل فعال‌سازی به اشتباه در پوشه <strong>Spam</strong> یا <strong>Junk</strong> قرار بگیرد. پس از کلیک روی لینک داخل ایمیل، حساب کاربری شما فوراً فعال می‌شود.
          </p>
        </div>

        {/* Navigation Shortcuts */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <Link
            href="/auth/login"
            className="font-bold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
          >
            ← بازگشت به صفحه ورود
          </Link>

          <Link
            href="/dashboard"
            className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
          >
            <span>ورود در حالت مهمان</span>
            <span>→</span>
          </Link>
        </div>
      </div>

      {/* 2. Instagram Community Callout Card */}
      <div className="relative overflow-hidden rounded-3xl p-6 bg-gradient-to-tr from-slate-900 via-indigo-950 to-slate-900 text-white shadow-xl border border-white/10">
        {/* Decorative background glow */}
        <div className="absolute top-0 right-0 w-48 h-48 bg-gradient-to-bl from-rose-500/20 via-fuchsia-500/20 to-transparent rounded-full blur-2xl pointer-events-none" />

        <div className="relative space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#833AB4] via-[#FD1D1D] to-[#F77737] text-white flex items-center justify-center shadow-lg shadow-rose-500/30 shrink-0">
              <InstagramIcon className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/25 border border-rose-400/30 text-rose-200">
                جامعه رسمی داوطلبان کانادا
              </span>
              <h3 className="text-base sm:text-lg font-black text-white mt-1">
                در اینستاگرام به جامعه داوطلبان بپیوندید
              </h3>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            تجربیات آزمون، نمونه پاسخ‌های تحلیلی و پیشنهادات خود را با ما در میان بگذارید.
          </p>

          <a
            href="https://instagram.com/linguaprep.ai"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-rose-600 via-pink-600 to-amber-500 hover:opacity-95 text-white font-bold text-xs sm:text-sm shadow-md shadow-rose-600/30 flex items-center justify-center gap-2 transition-transform hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
          >
            <InstagramIcon className="w-4 h-4 shrink-0" />
            <span>دنبال کردن در اینستاگرام (@linguaprep.ai)</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-80" />
          </a>
        </div>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-10" dir="rtl">
      <Suspense
        fallback={
          <div className="w-full max-w-lg mx-auto h-96 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse flex items-center justify-center">
            <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <VerifyEmailContent />
      </Suspense>
    </div>
  );
}

