"use client";

import React, { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { Monitor, AlertTriangle, ArrowRight, X } from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";

interface DesktopExamWarningProps {
  hubHref?: string;
  examTitle?: string;
  forceShow?: boolean;
}

export default function DesktopExamWarning({
  hubHref,
  examTitle,
  forceShow = false,
}: DesktopExamWarningProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { examMode, practiceMode } = usePlatform();

  const [dismissed, setDismissed] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);

  useEffect(() => {
    setMounted(true);

    const checkViewport = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };

    checkViewport();
    window.addEventListener("resize", checkViewport);

    try {
      const isDismissed = sessionStorage.getItem("desktop_exam_warning_dismissed");
      if (isDismissed === "true") {
        setDismissed(true);
      }
    } catch {}

    return () => window.removeEventListener("resize", checkViewport);
  }, []);

  // Strictly hidden on desktop/laptop screens (< 768px only) or if dismissed / not mounted
  if (!mounted || dismissed || !isMobileViewport) return null;

  // Only show warning in Official Simulation / Mock mode (or if forceShow is set)
  const isSimulation = examMode === "simulation" || practiceMode === "simulator" || forceShow;
  if (!isSimulation) return null;

  // Only warn when candidate enters an actual simulation session (avoid interrupting hub browsing)
  const isHubPage =
    pathname === "/practice/tcf-canada" ||
    pathname === "/practice/tef-canada" ||
    pathname === "/practice/celpip" ||
    pathname === "/practice/pte-core";
  if (isHubPage && !forceShow) return null;

  // Detect which hub to return to based on current path if not explicitly provided
  const targetHubHref =
    hubHref ||
    (pathname.includes("/tcf-canada")
      ? "/practice/tcf-canada"
      : pathname.includes("/tef-canada")
        ? "/practice/tef-canada"
        : pathname.includes("/pte-core")
          ? "/practice/pte-core"
          : pathname.includes("/celpip")
            ? "/practice/celpip"
            : "/dashboard");

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem("desktop_exam_warning_dismissed", "true");
    } catch {}
  };

  const handleBackToHub = () => {
    if (!mounted) return;
    router.push(targetHubHref);
  };

  return (
    <div
      role="alert"
      aria-live="polite"
      dir="rtl"
      className="block md:hidden w-full mb-4 animate-in fade-in slide-in-from-top-2 duration-200"
    >
      <div className="rounded-2xl bg-amber-500/10 dark:bg-amber-950/40 border-2 border-amber-500/30 p-4 sm:p-5 shadow-sm text-slate-900 dark:text-slate-100">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Monitor className="w-5 h-5" />
          </div>

          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                <span>پیشنهاد: استفاده در لپ‌تاپ یا کامپیوتر • شبیه‌ساز رسمی آزمون</span>
                {examTitle && <span className="opacity-70 text-[11px] font-normal">({examTitle})</span>}
              </h3>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="بستن هشدار"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              برای شبیه‌سازی دقیق شرایط مرکز آزمون (صفحه دو بخشی و تایپ با کیبورد فیزیکی)، توصیه می‌شود از لپ‌تاپ یا کامپیوتر استفاده کنید.
            </p>

            <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                type="button"
                onClick={handleDismiss}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs transition flex items-center justify-center cursor-pointer shadow-xs active:scale-98"
              >
                ادامه به هر حال
              </button>

              <button
                type="button"
                onClick={handleBackToHub}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-750 font-semibold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-98"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>بازگشت به فهرست تمرین‌ها</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
