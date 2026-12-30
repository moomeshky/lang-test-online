"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Compass,
  Laptop,
} from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import { checkHasStudyPlan, loadStudyPlan } from "@/lib/studyPlanStorage";
import { isWhitelistedAdminEmail } from "@/lib/adminAuth";
import BrandLogoMark from "@/components/BrandLogoMark";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo");

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Check if user is already authenticated
  useEffect(() => {
    if (!isMounted) return;
    async function checkExistingAuth() {
      const supabase = getSupabaseClient();
      if (!supabase) return;
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          if (session.user) {
            const email = session.user.email || "";
            const isAdmin = session.user.app_metadata?.role === "admin" || isWhitelistedAdminEmail(email);
            try {
              localStorage.setItem(
                "lang_auth_user",
                JSON.stringify({
                  id: session.user.id,
                  email,
                  name: session.user.user_metadata?.full_name || session.user.user_metadata?.name || email.split("@")[0],
                  role: isAdmin ? "admin" : "candidate",
                })
              );
            } catch {}
          }
          handlePostAuthRedirect();
        }
      } catch {
        // Ignore session read error
      }
    }
    checkExistingAuth();
  }, [isMounted]);

  const handlePostAuthRedirect = async () => {
    if (!isMounted) return;
    if (returnTo) {
      router.push(returnTo);
      return;
    }
    const hasPlan = await checkHasStudyPlan();
    if (hasPlan) {
      router.push("/dashboard");
    } else {
      router.push("/onboarding");
    }
  };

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
    if (lower.includes("invalid login credentials")) {
      return "ایمیل یا رمز عبور وارد شده نادرست است.";
    }
    if (lower.includes("email not confirmed")) {
      return "ایمیل شما هنوز تأیید نشده است. لطفاً صندوق ورودی یا پوشه Spam ایمیل خود را بررسی کنید.";
    }
    if (
      lower.includes("user already registered") ||
      lower.includes("already been registered") ||
      lower.includes("already exists")
    ) {
      return "این ایمیل قبلاً ثبت‌نام شده است. لطفاً از تب ورود وارد حساب خود شوید.";
    }
    if (lower.includes("password should be at least") || lower.includes("weak_password")) {
      return "رمز عبور باید حداقل ۶ کاراکتر باشد.";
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
    return raw || "خطای غیرمنتظره در فرآیند احراز هویت";
  };

  // Google OAuth sign-in
  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setErrorMessage(null);
    const supabase = getSupabaseClient();

    if (!supabase) {
      setGoogleLoading(false);
      localStorage.setItem("lang_auth_user", JSON.stringify({ email: "google.candidate@example.com", name: "Google Candidate" }));
      await handlePostAuthRedirect();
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
      console.error("[LoginPage] Google OAuth failed:", err);
      setErrorMessage(mapAuthErrorToFa(err));
      setGoogleLoading(false);
    }
  };

  // Resend confirmation email when sign-in reports unconfirmed email
  const handleResendConfirmation = async () => {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setErrorMessage("لطفاً یک آدرس ایمیل معتبر وارد نمایید.");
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
            emailRedirectTo: `${origin}/auth/callback${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ""}`,
          },
        }),
        "resend_confirmation"
      );
      if (error) throw error;
      setUnconfirmedEmail(false);
      setErrorMessage(null);
      setSuccessMessage("ایمیل تایید دوباره ارسال شد. صندوق ورودی و Spam را چک کنید.");
    } catch (err: unknown) {
      console.error("[LoginPage] Resend confirmation failed:", err);
      setErrorMessage(mapAuthErrorToFa(err));
    } finally {
      setResendLoading(false);
    }
  };

  // Email / Password submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setUnconfirmedEmail(false);
    setSuccessMessage(null);

    if (!email || !password) {
      setErrorMessage("لطفاً ایمیل و رمز عبور خود را وارد نمایید.");
      return;
    }

    if (mode === "signup") {
      if (!fullName.trim()) {
        setErrorMessage("لطفاً نام و نام خانوادگی خود را وارد کنید.");
        return;
      }
      if (password.length < 6) {
        setErrorMessage("رمز عبور باید حداقل ۶ کاراکتر باشد.");
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage("تکرار رمز عبور با رمز عبور اصلی مطابقت ندارد.");
        return;
      }
    }

    setIsLoading(true);
    const supabase = getSupabaseClient();

    // Local fallback when Supabase is not configured
    if (!supabase) {
      setTimeout(async () => {
        setIsLoading(false);
        localStorage.setItem(
          "lang_auth_user",
          JSON.stringify({ email: email.trim(), name: fullName.trim() || email.split("@")[0] })
        );
        if (mode === "signup") {
          router.push(`/auth/verify-email?email=${encodeURIComponent(email.trim())}`);
        } else {
          await handlePostAuthRedirect();
        }
      }, 500);
      return;
    }

    try {
      if (mode === "signin") {
        const { data, error } = await withAuthTimeout(
          supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          }),
          "email_signin"
        );

        if (error) throw error;

        if (!data.session) {
          setErrorMessage("نشست کاربری ایجاد نشد. لطفاً ایمیل خود را تأیید کرده یا دوباره تلاش کنید.");
          return;
        }

        await handlePostAuthRedirect();
      } else {
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        const trimmedEmail = email.trim();
        const trimmedName = fullName.trim();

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
          await handlePostAuthRedirect();
        } else {
          setSuccessMessage(
            "ثبت‌نام انجام شد! لینک تأیید به ایمیل شما ارسال گردید. لطفاً صندوق ورودی یا پوشه Spam را بررسی کنید."
          );
          router.push(`/auth/verify-email?email=${encodeURIComponent(trimmedEmail)}`);
        }
      }
    } catch (err: unknown) {
      console.error(`[LoginPage] ${mode} failed:`, err);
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

  // Fast Demo / Guest Login for Instant Practice
  const handleGuestLogin = async () => {
    localStorage.setItem("lang_auth_user", JSON.stringify({ email: "guest@clbtrack.com", name: "Guest Candidate" }));
    await handlePostAuthRedirect();
  };

  return (
    <div className="w-full max-w-md mx-auto">
      {/* Branding Header */}
      <div className="text-center mb-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 mb-3 group focus:outline-none"
        >
          <BrandLogoMark
            size={44}
            className="shrink-0 group-hover:scale-105 transition-transform"
          />
          <span className="font-extrabold text-2xl tracking-tight text-slate-900 dark:text-white">
            CLBTrack
          </span>
        </Link>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
          {mode === "signin" ? "ورود به حساب کاربری" : "ایجاد حساب کاربری جدید"}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
          سامانه هوشمند سنجش و شبیه‌ساز آزمون‌های زبان کانادا (CELPIP, PTE Core, TCF & TEF)
        </p>
      </div>

      {/* Main Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl p-6 sm:p-8 transition-all">
        {/* Sign In / Sign Up Mode Switcher Tabs */}
        <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 mb-6 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setErrorMessage(null);
              setSuccessMessage(null);
            }}
            className={`flex-1 py-2 rounded-lg transition-all cursor-pointer ${
              mode === "signin"
                ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            ورود (Sign In)
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setErrorMessage(null);
              setSuccessMessage(null);
            }}
            className={`flex-1 py-2 rounded-lg transition-all cursor-pointer ${
              mode === "signup"
                ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            ثبت‌نام جدید (Sign Up)
          </button>
        </div>

        {/* 1. Google OAuth Button */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={googleLoading || isLoading}
          className="w-full py-3 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-sm shadow-xs flex items-center justify-center gap-3 transition-all cursor-pointer disabled:opacity-60 mb-5"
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
          <span>ورود سریع با گوگل (Sign in with Google)</span>
        </button>

        {/* Divider */}
        <div className="relative flex items-center justify-center my-5">
          <div className="border-t border-slate-200 dark:border-slate-800 w-full" />
          <span className="bg-white dark:bg-slate-900 px-3 text-xs text-slate-400 font-medium shrink-0">
            یا با ایمیل و گذرواژه
          </span>
        </div>

        {/* Error / Success Feedback */}
        {errorMessage && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-xs space-y-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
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
        {successMessage && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Email & Password Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "signup" && (
            <div className="animate-in fade-in duration-150">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                نام و نام خانوادگی (Full Name) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  required={mode === "signup"}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="مثال: علی رضایی"
                  className="w-full px-3.5 py-2.5 ps-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white text-xs placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all"
                />
                <User className="w-4 h-4 text-slate-400 absolute start-3 top-3 pointer-events-none" />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              آدرس ایمیل (Email Address)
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

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              گذرواژه (Password)
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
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

          {mode === "signup" && (
            <div className="animate-in fade-in duration-150">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                تکرار گذرواژه (Confirm Password)
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  dir="ltr"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 ps-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white text-xs placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute start-3 top-3 pointer-events-none" />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading || googleLoading}
            className="w-full py-3 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm shadow-md shadow-indigo-600/20 transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60 mt-2"
          >
            {isLoading ? (
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>{mode === "signin" ? "ورود به حساب کاربری" : "ایجاد حساب کاربری و ادامه"}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Guest Demo Bypass */}
        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 text-center">
          <button
            type="button"
            onClick={handleGuestLogin}
            className="text-xs font-semibold text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 transition inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>ورود آزمایشی سریع (Guest / Demo Mode)</span>
          </button>
        </div>
      </div>

      {/* Security & Feature Badges */}
      <div className="mt-6 grid grid-cols-2 gap-3 text-center text-[11px] text-slate-500 dark:text-slate-400">
        <div className="p-2.5 rounded-xl bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          <span>امنیت داده با Supabase Auth</span>
        </div>
        <div className="p-2.5 rounded-xl bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 flex items-center justify-center gap-1.5">
          <Compass className="w-4 h-4 text-indigo-500" />
          <span>پلنر و منتور هوش مصنوعی</span>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-10" dir="rtl">
      <Suspense
        fallback={
          <div className="w-full max-w-md mx-auto h-96 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse flex items-center justify-center">
            <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </div>
  );
}

