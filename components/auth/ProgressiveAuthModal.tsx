"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  Mail,
  Lock,
  User,
  ArrowLeft,
  AlertCircle,
  Cloud,
  FileCheck2,
  Zap,
} from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import { getGuestSummary, getGuestPendingCount } from "@/lib/guestStore";
import { syncGuestDataToAccount } from "@/lib/guestSyncService";

export type AuthTriggerReason =
  | "save_report"
  | "sync_progress"
  | "quota_limit"
  | "export_report"
  | "general_convert";

interface ProgressiveAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  triggerReason?: AuthTriggerReason;
  onSuccess?: () => void;
  customTitle?: string;
  customSubtitle?: string;
}

const AUTH_TIMEOUT_MS = 15000;

function withAuthTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`AUTH_TIMEOUT:${label}`));
    }, AUTH_TIMEOUT_MS);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function mapAuthErrorToFa(err: unknown): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === "object" && err !== null && "message" in err
      ? String((err as { message?: unknown }).message || "")
      : String(err || "");
  const lower = raw.toLowerCase();

  if (raw.startsWith("AUTH_TIMEOUT")) {
    return "پاسخ سرور بیش از حد طول کشید (۱۵ ثانیه). لطفاً اتصال اینترنت خود را بررسی کرده و دوباره تلاش کنید.";
  }
  if (lower.includes("invalid login credentials")) {
    return "ایمیل یا رمز عبور وارد شده صحیح نمی‌باشد.";
  }
  if (lower.includes("email not confirmed")) {
    return "ایمیل شما هنوز تأیید نشده است. لطفاً صندوق ورودی یا پوشه Spam ایمیل خود را بررسی کنید.";
  }
  if (
    lower.includes("user already registered") ||
    lower.includes("already been registered") ||
    lower.includes("already exists")
  ) {
    return "این ایمیل قبلاً ثبت‌نام شده است. لطفاً گزینه «ورود به حساب» را انتخاب کنید.";
  }
  if (lower.includes("password should be at least") || lower.includes("weak_password")) {
    return "گذرواژه ضعیف یا کوتاه است. لطفاً حداقل ۶ کاراکتر وارد کنید.";
  }
  if (
    lower.includes("rate limit") ||
    lower.includes("too many requests") ||
    lower.includes("for security purposes")
  ) {
    return "تعداد درخواست‌ها بیش از حد مجاز بوده است. لطفاً یک دقیقه دیگر دوباره تلاش کنید.";
  }
  if (
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("load failed") ||
    lower.includes("network")
  ) {
    return "خطا در برقراری ارتباط با سرور. لطفاً اتصال اینترنت خود را بررسی کنید.";
  }
  return raw || "خطا در پردازش درخواست ورود/ثبت‌نام. لطفاً دوباره تلاش کنید.";
}

export default function ProgressiveAuthModal({
  isOpen,
  onClose,
  triggerReason = "general_convert",
  onSuccess,
  customTitle,
  customSubtitle,
}: ProgressiveAuthModalProps) {
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const [autoCloseSeconds, setAutoCloseSeconds] = useState<number>(10);

  // Read guest state metrics for dynamic personalization
  const [guestSummary, setGuestSummary] = useState<{
    submissionCount: number;
    latestScore: number | null;
    latestBenchmark: string | null;
  }>({ submissionCount: 0, latestScore: null, latestBenchmark: null });

  useEffect(() => {
    if (isOpen) {
      const summary = getGuestSummary();
      setGuestSummary({
        submissionCount: getGuestPendingCount(),
        latestScore: summary.latestScore,
        latestBenchmark: summary.latestBenchmark,
      });
      setIsLoading(false);
      setGoogleLoading(false);
      setErrorMessage(null);
      setUnconfirmedEmail(false);
      setResendLoading(false);
      setSuccessNotice(null);
      setConfirmationEmail(null);
      setAutoCloseSeconds(10);
    } else {
      setConfirmationEmail(null);
      setAutoCloseSeconds(10);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !confirmationEmail) return;
    setAutoCloseSeconds(10);
    const interval = setInterval(() => {
      setAutoCloseSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          onClose();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isOpen, confirmationEmail, onClose]);

  if (!isOpen) return null;

  // Contextual copy tailored to the exact milestone
  const triggerCopy: Record<
    AuthTriggerReason,
    { title: string; subtitle: string; icon: React.ReactNode; badgeText?: string }
  > = {
    save_report: {
      title: customTitle || "ذخیره دائمی کارنامه و تحلیل صوتی",
      subtitle:
        customSubtitle ||
        "ارزیابی شما آماده است! با ساخت رایگان حساب، این نتیجه همراه با پاسخ نمونه مدل تراز اول و بانک اشتباهات در پرونده تحلیلی شما ثبت می‌گردد.",
      icon: <FileCheck2 className="w-6 h-6 text-emerald-500" />,
      badgeText: guestSummary.latestBenchmark
        ? `نمره ارزیابی‌شده شما: ${guestSummary.latestBenchmark}`
        : "کارنامه اختصاصی هوش مصنوعی آماده اتصال",
    },
    sync_progress: {
      title: customTitle || "همگام‌سازی ابری و دسترسی چنددستگاهی",
      subtitle:
        customSubtitle ||
        "پیشرفت مطالعاتی، واژگان برگزیده و زنجیره مطالعه خود را ذخیره کنید تا در تلفن همراه، تبلت و رایانه به طور یکپارچه در دسترس باشند.",
      icon: <Cloud className="w-6 h-6 text-sky-500" />,
      badgeText: "همگام‌سازی نامحدود پیشرفت",
    },
    quota_limit: {
      title: customTitle || "فعال‌سازی سهمیه رایگان ارزیابی هوشمند",
      subtitle:
        customSubtitle ||
        "برای ادامه آزمون‌ها با موتور تبدیل صوت Whisper و تصحیح‌کننده هوش مصنوعی، وارد حساب کاربری شوید تا سهمیه روزانه شما فوراً شارژ گردد.",
      icon: <Zap className="w-6 h-6 text-amber-500" />,
      badgeText: "شارژ فوری سهمیه هوش مصنوعی",
    },
    export_report: {
      title: customTitle || "دریافت و استخراج کارنامه رسمی",
      subtitle:
        customSubtitle ||
        "برای خروجی گرفتن از فایل گزارش جامع مهارت‌ها و برآورد نمره CLB/NCLC، لطفاً حساب کاربری خود را متصل کنید.",
      icon: <Sparkles className="w-6 h-6 text-indigo-500" />,
      badgeText: "گزارش تحلیلی استاندارد",
    },
    general_convert: {
      title: customTitle || "عضویت در پلتفرم جامع آزمون‌های زبان",
      subtitle:
        customSubtitle ||
        "سوابق تمرینات شما به رایگان حفظ می‌شود و به شبیه‌ساز رسمی، پلنر هوشمند و بانک سوالات پرتکرار دسترسی پیدا خواهید کرد.",
      icon: <Sparkles className="w-6 h-6 text-indigo-500" />,
      badgeText: "دسترسی کامل داوطلب",
    },
  };

  const currentCopy = triggerCopy[triggerReason] || triggerCopy.save_report;
  const displayedTitle =
    mode === "signin" ? "ورود به حساب کاربری" : currentCopy.title;
  const displayedSubtitle =
    mode === "signin"
      ? "برای دسترسی به سوابق تمرین‌ها، کارنامه‌ها و همگام‌سازی در تمام دستگاه‌ها وارد شوید."
      : currentCopy.subtitle;
  const displayedBadge =
    mode === "signin" && triggerReason === "general_convert"
      ? "ورود داوطلب"
      : currentCopy.badgeText;

  // Complete post-auth actions: run guest sync non-blocking and close immediately
  const handleAuthComplete = (userId: string, token?: string) => {
    void Promise.race([
      syncGuestDataToAccount(userId, token),
      new Promise<void>((resolve) => setTimeout(resolve, 4000)),
    ]).catch((e) => {
      console.warn("[ProgressiveAuthModal] Auto-sync notice:", e);
    });
    if (onSuccess) onSuccess();
    onClose();
  };

  // 1-Click Google OAuth Sign-In
  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setErrorMessage(null);
    setSuccessNotice(null);
    const supabase = getSupabaseClient();

    if (!supabase) {
      setTimeout(() => {
        setGoogleLoading(false);
        try {
          localStorage.setItem(
            "lang_auth_user",
            JSON.stringify({
              id: "google-demo-user",
              email: "candidate@demo.com",
              name: "داوطلب گرامی",
              role: "candidate",
            })
          );
        } catch {}
        void handleAuthComplete("google-demo-user");
      }, 700);
      return;
    }

    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const returnUrl =
        typeof window !== "undefined"
          ? window.location.pathname + window.location.search
          : "/dashboard";
      const { error } = await withAuthTimeout(
        supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: `${origin}/auth/callback?returnTo=${encodeURIComponent(
              returnUrl
            )}`,
          },
        }),
        "google_oauth"
      );

      if (error) throw error;
    } catch (err: unknown) {
      console.error("[ProgressiveAuthModal] Google OAuth failed:", err);
      setErrorMessage(mapAuthErrorToFa(err));
      setGoogleLoading(false);
    }
  };

  // Resend confirmation email when sign-in reports unconfirmed email
  const handleResendConfirmation = async () => {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setErrorMessage("لطفاً یک آدرس ایمیل معتبر وارد فرمایید.");
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setResendLoading(true);
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const { error } = await withAuthTimeout(
        supabase.auth.resend({
          type: "signup",
          email: trimmed,
          options: {
            emailRedirectTo: `${origin}/auth/callback`,
          },
        }),
        "resend_confirmation"
      );
      if (error) throw error;
      setUnconfirmedEmail(false);
      setErrorMessage(null);
      setSuccessNotice("ایمیل تایید دوباره ارسال شد. صندوق ورودی و Spam را چک کنید.");
    } catch (err: unknown) {
      console.error("[ProgressiveAuthModal] Resend confirmation failed:", err);
      setErrorMessage(mapAuthErrorToFa(err));
    } finally {
      setResendLoading(false);
    }
  };

  // Email/Password Submit
  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setUnconfirmedEmail(false);
    setSuccessNotice(null);

    if (!email.trim() || !email.includes("@")) {
      setErrorMessage("لطفاً یک آدرس ایمیل معتبر وارد فرمایید.");
      return;
    }

    if (password.length < 6) {
      setErrorMessage("رمز عبور باید حداقل شامل ۶ کاراکتر باشد.");
      return;
    }

    if (mode === "signup" && !fullName.trim()) {
      setErrorMessage("لطفاً نام خود را وارد فرمایید.");
      return;
    }

    setIsLoading(true);
    const supabase = getSupabaseClient();

    if (!supabase) {
      setTimeout(() => {
        setIsLoading(false);
        const demoId = `user_${Date.now()}`;
        try {
          localStorage.setItem(
            "lang_auth_user",
            JSON.stringify({
              id: demoId,
              email: email.trim(),
              name: fullName.trim() || email.split("@")[0],
              role: "candidate",
            })
          );
        } catch {}
        void handleAuthComplete(demoId);
      }, 600);
      return;
    }

    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      if (mode === "signup") {
        const { data, error } = await withAuthTimeout(
          supabase.auth.signUp({
            email: email.trim(),
            password,
            options: {
              emailRedirectTo: `${origin}/auth/callback`,
              data: {
                full_name: fullName.trim(),
                name: fullName.trim(),
              },
            },
          }),
          "email_signup"
        );

        if (error) throw error;

        if (
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          setErrorMessage(
            "این ایمیل قبلاً ثبت شده است. لطفاً وارد حساب شوید یا از فراموشی رمز استفاده کنید."
          );
          return;
        }

        if (data.session) {
          handleAuthComplete(data.session.user.id, data.session.access_token);
        } else if (data.user) {
          setErrorMessage(null);
          setSuccessNotice(null);
          setConfirmationEmail(email.trim());
          setAutoCloseSeconds(10);
        } else {
          setErrorMessage("پاسخ معتبری از سرور دریافت نشد. لطفاً دوباره تلاش کنید.");
        }
      } else {
        const { data, error } = await withAuthTimeout(
          supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          }),
          "email_signin"
        );

        if (error) throw error;

        if (data.session) {
          handleAuthComplete(data.session.user.id, data.session.access_token);
        } else if (data.user) {
          handleAuthComplete(data.user.id);
        } else {
          setErrorMessage("نشست کاربری ایجاد نشد. لطفاً ایمیل خود را تأیید کرده یا دوباره تلاش کنید.");
        }
      }
    } catch (err: unknown) {
      console.error(`[ProgressiveAuthModal] ${mode} failed:`, err);
      const rawMsg =
        err instanceof Error
          ? err.message
          : typeof err === "object" && err !== null && "message" in err
          ? String((err as { message?: unknown }).message || "")
          : String(err || "");
      if (rawMsg.toLowerCase().includes("email not confirmed")) {
        setUnconfirmedEmail(true);
      }
      setErrorMessage(mapAuthErrorToFa(err));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto"
      dir="rtl"
    >
      <div
        className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto my-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-5 sm:p-6 space-y-3.5"
        role="dialog"
        aria-modal="true"
      >
        {/* Always-visible Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 left-4 z-10 p-2 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700/80 transition cursor-pointer"
          aria-label="بستن پنجره"
          title="بستن"
        >
          <X className="w-4 h-4" />
        </button>

        {confirmationEmail ? (
          <div className="py-4 px-2 text-center space-y-5 clear-both">
            <div className="w-16 h-16 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center mx-auto shadow-sm">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
            </div>

            <div className="space-y-2">
              <h2 className="text-xl font-black text-slate-900 dark:text-white">
                لینک تأیید ارسال شد
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-sm mx-auto">
                ایمیل فعال‌سازی به نشانی{" "}
                <bdi dir="ltr" className="font-en font-bold text-slate-900 dark:text-white">
                  {confirmationEmail}
                </bdi>{" "}
                ارسال گردید. لطفاً صندوق ورودی (Inbox) یا پوشه Spam خود را بررسی کرده و روی لینک تأیید کلیک کنید.
              </p>
            </div>

            <div className="space-y-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 font-bold text-xs sm:text-sm shadow-sm transition cursor-pointer"
              >
                متوجه شدم، بستن
              </button>

              <button
                type="button"
                onClick={() => {
                  setConfirmationEmail(null);
                  setErrorMessage(null);
                  setSuccessNotice(null);
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:underline transition cursor-pointer"
              >
                تغییر ایمیل / بازگشت به فرم
              </button>

              <p className="text-[11px] text-slate-400 dark:text-slate-500">
                بستن خودکار در <span className="font-mono font-bold">{autoCloseSeconds}</span> ثانیه
              </p>
            </div>
          </div>
        ) : (
        <>
        {/* Dynamic Earned Value Highlight */}
        <div className="flex items-center gap-3 pl-9">
          <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/80 border border-indigo-200/80 dark:border-indigo-800/80 flex items-center justify-center shrink-0">
            {currentCopy.icon}
          </div>
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300">
              <Sparkles className="w-3 h-3 text-indigo-500" />
              <span>{displayedBadge}</span>
            </span>
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-0.5">
              {displayedTitle}
            </h2>
          </div>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {displayedSubtitle}
        </p>

        {/* Clear Segmented Mode Toggle for Returning Users */}
        <div
          role="tablist"
          aria-label="حالت احراز هویت"
          className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signup"}
            onClick={() => {
              setMode("signup");
              setErrorMessage(null);
            }}
            className={`py-2 px-3 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              mode === "signup"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            عضویت رایگان
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signin"}
            onClick={() => {
              setMode("signin");
              setErrorMessage(null);
            }}
            className={`py-2 px-3 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              mode === "signin"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            ورود به حساب
          </button>
        </div>

        {/* Alert / Feedback messages */}
        {errorMessage && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs space-y-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            {unconfirmedEmail && email.trim() && (
              <button
                type="button"
                onClick={handleResendConfirmation}
                disabled={resendLoading}
                className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] transition cursor-pointer disabled:opacity-60"
              >
                {resendLoading ? "در حال ارسال..." : "ارسال مجدد ایمیل تایید"}
              </button>
            )}
          </div>
        )}

        {successNotice && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successNotice}</span>
          </div>
        )}

        {/* Primary Frictionless Action: 1-Click Google OAuth */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={googleLoading || isLoading}
          className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-800 dark:text-slate-100 font-bold text-xs sm:text-sm shadow-xs hover:shadow-md transition active:scale-[0.99] cursor-pointer disabled:opacity-50"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          <span>
            {googleLoading ? "در حال اتصال به حساب گوگل..." : "ورود مستقیم با گوگل (۱ کلیک و سریع)"}
          </span>
        </button>

        {/* Divider */}
        <div className="relative flex items-center justify-center">
          <div className="border-t border-slate-200 dark:border-slate-800 w-full" />
          <span className="bg-white dark:bg-slate-900 px-3 text-[11px] text-slate-400 absolute">
            یا با آدرس ایمیل
          </span>
        </div>

        {/* Email / Password Form */}
        <form onSubmit={handleEmailAuth} className="space-y-2.5">
          {mode === "signup" && (
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute right-3 top-3.5" />
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="نام و نام خانوادگی"
                className="w-full pr-9 pl-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 transition"
              />
            </div>
          )}

          <div className="relative">
            <Mail className="w-4 h-4 text-slate-400 absolute right-3 top-3.5" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="آدرس ایمیل شما"
              dir="ltr"
              className="w-full pr-9 pl-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 transition text-left"
            />
          </div>

          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-3.5" />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="رمز عبور (حداقل ۶ کاراکتر)"
              dir="ltr"
              className="w-full pr-9 pl-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 transition text-left"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading || googleLoading}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md shadow-indigo-600/20 transition active:scale-[0.99] cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
          >
            <span>
              {isLoading
                ? "در حال پردازش..."
                : mode === "signup"
                ? triggerReason === "save_report"
                  ? "ایجاد حساب و ذخیره کارنامه"
                  : "ایجاد حساب رایگان"
                : "ورود به حساب و همگام‌سازی"}
            </span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </form>

        {/* Switch Mode & Low-Friction Non-blocking Continuation */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <button
            type="button"
            onClick={() => {
              setMode(mode === "signup" ? "signin" : "signup");
              setErrorMessage(null);
            }}
            className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800 font-bold transition cursor-pointer"
          >
            {mode === "signup"
              ? "قبلاً حساب داشته‌اید؟ ورود به حساب"
              : "حساب کاربری ندارید؟ عضویت رایگان"}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition text-[11px]"
          >
            فعلاً به عنوان مهمان ادامه می‌دهم ›
          </button>
        </div>
        </>
        )}
      </div>
    </div>
  );
}

