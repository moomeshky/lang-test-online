"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Lock } from "lucide-react";
import CelpipFullMockRunner from "@/components/celpip/CelpipFullMockRunner";
import { usePlatform } from "@/components/PlatformContext";
import { getSupabaseClient } from "@/lib/supabase";
import type { CelpipMockTest } from "@/lib/celpipMockTypes";

function CelpipMockRunnerPageContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const { setActiveExam, openAuthModal } = usePlatform();

  const mockId = String(params?.mockId || "mock-01").toLowerCase();
  const startMod = searchParams?.get("start") || "";

  const [mockData, setMockData] = useState<CelpipMockTest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lockedInfo, setLockedInfo] = useState<{ requiresAuth: boolean; message: string } | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setActiveExam("CELPIP");
  }, [setActiveExam]);

  useEffect(() => {
    let alive = true;
    setIsLoading(true);
    setError(null);
    setLockedInfo(null);

    (async () => {
      try {
        const headers: Record<string, string> = {};
        const sb = getSupabaseClient();
        if (sb) {
          try {
            const { data: { session } } = await sb.auth.getSession();
            if (session?.access_token) {
              headers.Authorization = `Bearer ${session.access_token}`;
            }
          } catch {}
        }

        const res = await fetch(`/api/celpip-mocks/${encodeURIComponent(mockId)}`, {
          headers,
          cache: "no-store",
        });
        const json = await res.json();
        if (res.status === 403 && json?.error === "MOCK_LOCKED") {
          if (alive) {
            setLockedInfo({
              requiresAuth: Boolean(json?.requiresAuth),
              message: json?.message || "این آزمون ماک ویژه کاربران نسخه Pro است.",
            });
          }
          return;
        }
        if (!res.ok || !json?.mock) {
          throw new Error(json?.error || "آزمون ماک پیدا نشد");
        }
        if (alive) setMockData(json.mock as CelpipMockTest);
      } catch (err: any) {
        if (alive) setError(err?.message || "خطا در بارگذاری آزمون ماک");
      } finally {
        if (alive) setIsLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [mockId]);

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto p-12 text-center space-y-3" dir="rtl">
        <div className="w-10 h-10 border-4 border-[var(--theme-primary)] border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm font-bold text-text-main">در حال آماده‌سازی آزمون کامل ماک {mockId.replace(/^mock-0?/, "CELPIP Mock Test ")}...</p>
      </div>
    );
  }

  if (lockedInfo) {
    return (
      <div className="max-w-xl mx-auto my-12 p-6 ui-card rounded-2xl border border-amber-300/70 dark:border-amber-800/70 text-center space-y-4 shadow-sm" dir="rtl">
        <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-base sm:text-lg font-black text-text-main">
          {lockedInfo.requiresAuth ? "ورود رایگان برای دسترسی به آزمون ماک ۱" : "ویژه اشتراک Pro"}
        </h2>
        <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
          {lockedInfo.message}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          {lockedInfo.requiresAuth && (
            <button
              type="button"
              onClick={() => openAuthModal("general_convert")}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white text-xs font-bold cursor-pointer transition"
            >
              ورود / ثبت‌نام رایگان
            </button>
          )}
          <Link
            href="/practice/celpip/mocks"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-card-border bg-surface text-text-main text-xs font-bold hover:bg-card transition"
          >
            بازگشت به لیست ۲۸ آزمون ماک
          </Link>
        </div>
      </div>
    );
  }

  if (error || !mockData) {
    return (
      <div className="max-w-xl mx-auto my-12 p-6 ui-card rounded-2xl border border-card-border text-center space-y-4" dir="rtl">
        <p className="text-base font-bold text-rose-600">{error || "آزمون ماک در دسترس نیست."}</p>
        <Link
          href="/practice/celpip/mocks"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--theme-primary)] text-white text-xs font-bold"
        >
          بازگشت به لیست ۲۸ آزمون ماک
        </Link>
      </div>
    );
  }

  return <CelpipFullMockRunner mock={mockData} initialModule={startMod} />;
}

export default function CelpipMockRunnerPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-400">Loading CELPIP Mock Exam...</div>}>
      <CelpipMockRunnerPageContent />
    </Suspense>
  );
}
