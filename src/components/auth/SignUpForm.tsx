"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";

interface SignUpFormProps {
  onSuccess?: (email: string) => void;
  className?: string;
  returnTo?: string | null;
}

export default function SignUpForm({
  onSuccess,
  className = "",
  returnTo,
}: SignUpFormProps) {
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const withAuthTimeout = <T,>(promise: Promise<T>, label: string): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`AUTH_TIMEOUT:${label}`)), 15000);
      promise.then(
        (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        (e) => {
          clearTimeout(timer);
          reject(e);
        }
      );
    });

  const mapAuthErrorToFa = (err: unknown): string => {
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
    if (
      lower.includes("user already registered") ||
      lower.includes("already been registered") ||
      lower.includes("already exists")
    ) {
      return "این ایمیل قبلاً ثبت‌نام شده است. لطفاً وارد حساب خود شوید.";
    }
    if (lower.includes("password should be at least") || lower.includes("weak_password")) {
      return "گذرواژه باید حداقل شامل ۶ کاراکتر باشد.";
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
    return raw || "خطای غیرمنتظره در ثبت‌نام";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    // 1. Validation
    if (!fullName.trim()) {
      setErrorMessage("لطفاً نام و نام خانوادگی خود را وارد کنید.");
      return;
    }

    if (!email.trim() || !email.includes("@")) {
      setErrorMessage("لطفاً یک آدرس ایمیل معتبر وارد کنید.");
      return;
    }

    if (password.length < 6) {
      setErrorMessage("گذرواژه باید حداقل شامل ۶ کاراکتر باشد.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("گذرواژه و تکرار آن با یکدیگر مطابقت ندارند.");
      return;
    }

    setIsLoading(true);
    const supabase = getSupabaseClient();

    // Development/Fallback bypass if Supabase is unconfigured
    if (!supabase) {
      setIsLoading(false);
      try {
        localStorage.setItem(
          "lang_auth_user",
          JSON.stringify({
            email: email.trim(),
            name: fullName.trim(),
            role: "candidate",
          })
        );
      } catch {}
      if (onSuccess) {
        onSuccess(email.trim());
      } else {
        router.push(`/auth/verify-email?email=${encodeURIComponent(email.trim())}`);
      }
      return;
    }

    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const trimmedEmail = email.trim();
      const trimmedName = fullName.trim();

      // Sign up with full_name metadata
      const { data, error } = await withAuthTimeout(
        supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            data: {
              full_name: trimmedName,
              name: trimmedName,
            },
            emailRedirectTo: `${origin}/auth/callback${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ""}`,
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

      // Sync to localStorage for instant local experience
      try {
        localStorage.setItem(
          "lang_auth_user",
          JSON.stringify({
            id: data?.user?.id,
            email: trimmedEmail,
            name: trimmedName,
            role: "candidate",
          })
        );
      } catch {}

      if (data.session) {
        router.push(returnTo || "/dashboard");
      } else {
        setSuccessMessage(
          "حساب کاربری ایجاد شد! لینک تأیید به ایمیل شما ارسال گردید. لطفاً صندوق ورودی (Inbox) یا پوشه Spam را بررسی کنید."
        );
        if (onSuccess) {
          onSuccess(trimmedEmail);
        } else {
          router.push(`/auth/verify-email?email=${encodeURIComponent(trimmedEmail)}`);
        }
      }
    } catch (err: unknown) {
      console.error("[SignUpForm] Sign up failed:", err);
      setErrorMessage(mapAuthErrorToFa(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setGoogleLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    const supabase = getSupabaseClient();

    if (!supabase) {
      setGoogleLoading(false);
      router.push("/dashboard");
      return;
    }

    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const { error } = await withAuthTimeout(
        supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: `${origin}/auth/callback${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ""}`,
          },
        }),
        "google_oauth"
      );
      if (error) throw error;
    } catch (err: unknown) {
      console.error("[SignUpForm] Google OAuth failed:", err);
      setErrorMessage(mapAuthErrorToFa(err));
      setGoogleLoading(false);
    }
  };

  return (
    <div className={`space-y-5 ${className}`} dir="rtl">
      {/* Google OAuth Quick Button */}
      <button
        type="button"
        onClick={handleGoogleSignUp}
        disabled={googleLoading || isLoading}
        className="w-full py-3 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs sm:text-sm shadow-xs flex items-center justify-center gap-3 transition-all cursor-pointer disabled:opacity-60"
      >
        {googleLoading ? (
          <div className="w-5 h-5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        ) : (
          <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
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
        )}
        <span>ثبت‌نام سریع با گوگل (Sign up with Google)</span>
      </button>

      {/* Divider */}
      <div className="relative flex items-center justify-center my-3">
        <div className="border-t border-slate-200 dark:border-slate-800 w-full" />
        <span className="bg-white dark:bg-slate-900 px-3 text-xs text-slate-400 font-medium shrink-0">
          یا تکمیل اطلاعات داوطلب
        </span>
      </div>

      {/* Error / Success Feedback */}
      {errorMessage && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{errorMessage}</span>
        </div>
      )}
      {successMessage && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Full Name field */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            نام و نام خانوادگی (Full Name) <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="مثال: علی رضایی"
              className="w-full px-3.5 py-2.5 ps-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white text-xs placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all"
            />
            <User className="w-4 h-4 text-slate-400 absolute start-3 top-3 pointer-events-none" />
          </div>
        </div>

        {/* Email Address */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            آدرس ایمیل (Email Address) <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <input
              type="email"
              required
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-3.5 py-2.5 ps-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white text-xs placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all"
            />
            <Mail className="w-4 h-4 text-slate-400 absolute start-3 top-3 pointer-events-none" />
          </div>
        </div>

        {/* Password */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            گذرواژه (Password) <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              required
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="حداقل ۶ کاراکتر"
              className="w-full px-3.5 py-2.5 ps-10 pe-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white text-xs placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all"
            />
            <Lock className="w-4 h-4 text-slate-400 absolute start-3 top-3 pointer-events-none" />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute end-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
              title={showPassword ? "مخفی کردن گذرواژه" : "نمایش گذرواژه"}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Confirm Password */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            تکرار گذرواژه (Confirm Password) <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              required
              dir="ltr"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="تکرار رمز عبور"
              className="w-full px-3.5 py-2.5 ps-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white text-xs placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all"
            />
            <Lock className="w-4 h-4 text-slate-400 absolute start-3 top-3 pointer-events-none" />
          </div>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isLoading || googleLoading}
          className="w-full py-3.5 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm shadow-md shadow-indigo-600/25 transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60 pt-3"
        >
          {isLoading ? (
            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            <>
              <span>ایجاد حساب کاربری و تأیید ایمیل</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </form>

      {/* Security note */}
      <div className="pt-2 text-center text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
        <span>اطلاعات شما با رمزنگاری پیشرفته Supabase محافظت می‌شود.</span>
      </div>
    </div>
  );
}

