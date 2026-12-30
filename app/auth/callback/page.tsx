"use client";

import React, { useEffect, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { EmailOtpType, Session } from "@supabase/supabase-js";
import { CheckCircle2, AlertCircle } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import { checkHasStudyPlan } from "@/lib/studyPlanStorage";
import { isWhitelistedAdminEmail } from "@/lib/adminAuth";
import { syncGuestDataToAccount } from "@/lib/guestSyncService";

const VALID_EMAIL_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);


function safeReturnPath(raw: string | null): string | null {
  if (!raw) return null;
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  try {
    const parsed = new URL(raw);
    if (typeof window !== "undefined" && parsed.origin === window.location.origin) {
      return parsed.pathname + parsed.search + parsed.hash;
    }
  } catch {}
  return null;
}

function CallbackHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = safeReturnPath(searchParams.get("returnTo"));
  const [status, setStatus] = useState("در حال تأیید ورود...");
  const [viewState, setViewState] = useState<"loading" | "success" | "error">("loading");
  const [isMounted, setIsMounted] = useState(false);
  const processedRef = useRef(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isMounted || processedRef.current) return;
    processedRef.current = true;

    async function processAuth() {
      const supabase = getSupabaseClient();
      if (!supabase) {
        router.push("/dashboard");
        return;
      }

      const syncSessionUser = (userSession: Session) => {
        if (!userSession?.user) return;
        const u = userSession.user;
        const email = u.email || "";
        const isAdmin = u.app_metadata?.role === "admin" || isWhitelistedAdminEmail(email);
        try {
          localStorage.setItem(
            "lang_auth_user",
            JSON.stringify({
              id: u.id,
              email,
              name: u.user_metadata?.full_name || u.user_metadata?.name || email.split("@")[0],
              role: isAdmin ? "admin" : "candidate",
            })
          );
        } catch {}
      };

      const finishWithSession = async (userSession: Session, successMsg: string) => {
        syncSessionUser(userSession);
        try {
          await Promise.race([
            syncGuestDataToAccount(userSession.user.id, userSession.access_token),
            new Promise<void>((resolve) => setTimeout(resolve, 4000)),
          ]);
        } catch {}
        setViewState("success");
        setStatus(successMsg);
        const target = returnTo || ((await checkHasStudyPlan()) ? "/dashboard" : "/onboarding");
        setTimeout(() => router.push(target), 700);
      };

      try {
        const oauthError = searchParams.get("error_description") || searchParams.get("error");
        if (oauthError) {
          console.error("[AuthCallback] OAuth returned error:", oauthError);
          setViewState("error");
          setStatus("لینک احراز هویت نامعتبر یا منقضی شده است. لطفاً دوباره وارد حساب خود شوید.");
          return;
        }

        // 1. Cross-device email verification via token_hash + verifyOtp
        const tokenHash = searchParams.get("token_hash");
        const rawType = searchParams.get("type");
        if (tokenHash) {
          const otpType: EmailOtpType =
            rawType && VALID_EMAIL_OTP_TYPES.has(rawType as EmailOtpType)
              ? (rawType as EmailOtpType)
              : "email";
          setStatus("در حال تأیید ایمیل...");
          const { data, error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: otpType,
          });
          if (error) {
            console.error("[AuthCallback] verifyOtp error:", error);
            setViewState("error");
            setStatus("لینک تأیید ایمیل نامعتبر یا منقضی شده است. لطفاً از صفحه ورود درخواست ارسال مجدد ایمیل تأیید دهید.");
            return;
          }
          if (data.session) {
            await finishWithSession(data.session, "ایمیل شما با موفقیت تأیید شد! در حال انتقال...");
            return;
          }
          setViewState("success");
          setStatus("ایمیل شما با موفقیت تأیید شد! اکنون می‌توانید وارد حساب کاربری خود شوید.");
          setTimeout(() => router.push("/auth/login"), 1400);
          return;
        }

        // 2. Fallback: PKCE code exchange (Google OAuth & legacy email links)
        const code = searchParams.get("code");
        if (code) {
          const { data: existing } = await supabase.auth.getSession();
          if (existing.session) {
            await finishWithSession(existing.session, "ورود با موفقیت انجام شد! در حال انتقال...");
            return;
          }
          const { data: exchanged, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) {
            // Re-check session in case detectSessionInUrl already consumed the code
            const { data: retryData } = await supabase.auth.getSession();
            if (retryData.session) {
              await finishWithSession(retryData.session, "ورود با موفقیت انجام شد! در حال انتقال...");
              return;
            }
            console.error("[AuthCallback] exchangeCodeForSession error:", exchangeError);
            setViewState("error");
            setStatus("لینک تأیید یا ورود منقضی شده است (یا در دستگاه دیگری باز شده است). لطفاً دوباره وارد حساب شوید.");
            return;
          }
          if (exchanged.session) {
            await finishWithSession(exchanged.session, "ورود با موفقیت انجام شد! در حال انتقال...");
            return;
          }
        }

        // 3. Default session check / implicit hash flow
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) {
          console.error("[AuthCallback] getSession error:", error);
          setViewState("error");
          setStatus("خطا در بازیابی نشست کاربر. لطفاً دوباره وارد شوید.");
          return;
        }

        if (session) {
          await finishWithSession(session, "ورود با موفقیت انجام شد! در حال انتقال...");
        } else {
          let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
          const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
            if (newSession) {
              if (fallbackTimer) clearTimeout(fallbackTimer);
              subscription.unsubscribe();
              await finishWithSession(newSession, "ورود با موفقیت انجام شد! در حال انتقال...");
            }
          });

          fallbackTimer = setTimeout(() => {
            subscription.unsubscribe();
            setViewState("error");
            setStatus("نشست کاربری یافت نشد یا لینک منقضی شده است. لطفاً دوباره وارد شوید.");
          }, 8000);
        }
      } catch (err) {
        console.error("[AuthCallback] Unexpected error:", err);
        setViewState("error");
        setStatus("خطایی در تأیید لینک رخ داد. لطفاً دوباره وارد حساب کاربری خود شوید.");
      }
    }

    processAuth();
  }, [isMounted, router, returnTo, searchParams]);

  return (
    <div className="flex flex-col items-center justify-center p-8 text-center space-y-4 max-w-md mx-auto">
      {viewState === "loading" && (
        <>
          <div className="w-10 h-10 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">{status}</p>
          <p className="text-xs text-slate-400">لطفاً چند لحظه شکیبا باشید...</p>
        </>
      )}

      {viewState === "success" && (
        <>
          <div className="w-14 h-14 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center">
            <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300">{status}</p>
        </>
      )}

      {viewState === "error" && (
        <>
          <div className="w-14 h-14 rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 flex items-center justify-center">
            <AlertCircle className="w-7 h-7 text-rose-600 dark:text-rose-400" />
          </div>
          <p className="text-sm font-bold text-rose-700 dark:text-rose-300 leading-relaxed">{status}</p>
          <Link
            href="/auth/login"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 text-xs font-bold shadow-sm transition"
          >
            بازگشت به صفحه ورود
          </Link>
        </>
      )}
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center" dir="rtl">
      <Suspense
        fallback={
          <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        }
      >
        <CallbackHandler />
      </Suspense>
    </div>
  );
}

