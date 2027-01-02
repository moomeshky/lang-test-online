"use client";

import React, { useState, useEffect, Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import ExamModeSwitcher from "@/components/practice/ExamModeSwitcher";
import SelectableTextPopover from "@/components/common/SelectableTextPopover";

export { default as ExamModeSwitcher } from "@/components/practice/ExamModeSwitcher";

function UniversalPracticeBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [currentPath, setCurrentPath] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return window.location.pathname;
    }
    return "";
  });
  const [liveSearch, setLiveSearch] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return window.location.search;
    }
    return "";
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncUrl = () => {
      setCurrentPath(window.location.pathname);
      setLiveSearch(window.location.search);
    };
    syncUrl();

    // Observe pushState / replaceState / popstate so CELPIP & PTE runners using history API
    // immediately update ?q= / ?qid= visibility without needing a full router navigation.
    const origPush = window.history.pushState;
    const origReplace = window.history.replaceState;
    window.history.pushState = function (...args) {
      const ret = origPush.apply(this, args);
      queueMicrotask(syncUrl);
      return ret;
    };
    window.history.replaceState = function (...args) {
      const ret = origReplace.apply(this, args);
      queueMicrotask(syncUrl);
      return ret;
    };
    window.addEventListener("popstate", syncUrl);
    return () => {
      window.history.pushState = origPush;
      window.history.replaceState = origReplace;
      window.removeEventListener("popstate", syncUrl);
    };
  }, [pathname, searchParams]);

  const effectivePath = pathname || currentPath;
  const activeSearchParams = new URLSearchParams(
    liveSearch || (searchParams ? searchParams.toString() : "")
  );

  // عدم نمایش نوار در صفحه انتخاب حالت آزمون، هاب‌های اصلی آزمون‌ها، صفحات کاتالوگ تسک‌های CELPIP، و داخل محیط فعال اجرای یک آزمون ماک
  const isInsideActiveMockRunner =
    /^\/practice\/(celpip|pte-core)\/mocks\/[^/]+/.test(effectivePath) ||
    /^\/mock\/[^/]+\/[^/]+$/.test(effectivePath);
  const isMainExamHub = /^\/practice\/(celpip|pte-core|tcf-canada)\/?$/.test(effectivePath);
  const isCelpipTaskCatalog =
    /^\/practice\/celpip\/(speaking|writing|reading|listening)\/\d+\/?$/.test(effectivePath) &&
    !activeSearchParams.has("q") &&
    !activeSearchParams.has("qid");
  if (
    effectivePath.includes("/mode-select") ||
    isInsideActiveMockRunner ||
    isMainExamHub ||
    isCelpipTaskCatalog
  ) {
    return null;
  }

  const isPractice =
    effectivePath.startsWith("/practice") ||
    effectivePath.startsWith("/pte");

  if (!isPractice) return null;

  return (
    <div className="w-full bg-card border-b border-card-border py-2 px-3 sm:px-6 transition-colors shadow-2xs">
      <div className="max-w-7xl mx-auto">
        <ExamModeSwitcher />
      </div>
    </div>
  );
}

export default function SelectionToolbar() {
  return (
    <>
      <Suspense fallback={null}>
        <UniversalPracticeBar />
      </Suspense>
      <Suspense fallback={null}>
        <SelectableTextPopover />
      </Suspense>
    </>
  );
}
