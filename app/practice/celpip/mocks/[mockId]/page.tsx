"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import CelpipFullMockRunner from "@/components/celpip/CelpipFullMockRunner";
import { usePlatform } from "@/components/PlatformContext";
import type { CelpipMockTest } from "@/lib/celpipMockTypes";

function CelpipMockRunnerPageContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const { setActiveExam } = usePlatform();

  const mockId = String(params?.mockId || "mock-01").toLowerCase();
  const startMod = searchParams?.get("start") || "";

  const [mockData, setMockData] = useState<CelpipMockTest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setActiveExam("CELPIP");
  }, [setActiveExam]);

  useEffect(() => {
    let alive = true;
    setIsLoading(true);
    setError(null);
    fetch(`/api/celpip-mocks/${encodeURIComponent(mockId)}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json?.mock) {
          throw new Error(json?.error || "آزمون ماک پیدا نشد");
        }
        if (alive) setMockData(json.mock as CelpipMockTest);
      })
      .catch((err) => {
        if (alive) setError(err?.message || "خطا در بارگذاری آزمون ماک");
      })
      .finally(() => {
        if (alive) setIsLoading(false);
      });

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
