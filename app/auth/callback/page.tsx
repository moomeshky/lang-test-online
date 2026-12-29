"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getSupabaseClient } from "@/lib/supabase";
import { checkHasStudyPlan } from "@/lib/studyPlanStorage";
import { isWhitelistedAdminEmail } from "@/lib/adminAuth";
import { syncGuestDataToAccount } from "@/lib/guestSyncService";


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
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isMounted) return;
    async function processAuth() {
      const supabase = getSupabaseClient();
      if (!supabase) {
        router.push("/dashboard");
        return;
      }

      try {
        const oauthError = searchParams.get("error_description") || searchParams.get("error");
        if (oauthError) {
          console.error("[AuthCallback] OAuth returned error:", oauthError);
          setStatus("خطا در احراز هویت: " + oauthError);
          setTimeout(() => router.push("/auth/login"), 2500);
          return;
        }

        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) {
          console.error("[AuthCallback] getSession error:", error);
          setStatus("خطا در بازیابی نشست کاربر: " + error.message);
          setTimeout(() => router.push("/auth/login"), 2000);
          return;
        }

        const syncSessionUser = (userSession: any) => {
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

        if (session) {
          syncSessionUser(session);
          try {
            await syncGuestDataToAccount(session.user.id, session.access_token);
          } catch {}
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
        } else {
          // If no session yet, wait briefly or listen for onAuthStateChange
          let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
          const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
            if (newSession) {
              if (fallbackTimer) clearTimeout(fallbackTimer);
              subscription.unsubscribe();
              syncSessionUser(newSession);
              try {
                await syncGuestDataToAccount(newSession.user.id, newSession.access_token);
              } catch {}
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
            }
          });

          // Timeout fallback
          fallbackTimer = setTimeout(() => {
            subscription.unsubscribe();
            router.push("/auth/login");
          }, 8000);
        }
      } catch {
        router.push("/dashboard");
      }
    }

    processAuth();
  }, [isMounted, router, returnTo]);

  return (
    <div className="flex flex-col items-center justify-center p-8 text-center space-y-4">
      <div className="w-10 h-10 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
      <p className="text-sm font-bold text-slate-700 dark:text-slate-300">{status}</p>
      <p className="text-xs text-slate-400">لطفاً چند لحظه شکیبا باشید...</p>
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

