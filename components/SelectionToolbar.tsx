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

  useEffect(() => {
    if (typeof window !== "undefined") {
      setCurrentPath(window.location.pathname);
    }
  }, [pathname]);

  const effectivePath = pathname || currentPath;

  // عدم نمایش نوار در صفحه انتخاب حالت آزمون، هاب‌های اصلی آزمون‌ها (CELPIP/PTE Core/TCF Canada)، صفحات کاتالوگ تسک‌های CELPIP، و داخل محیط فعال اجرای یک آزمون ماک
  const isInsideActiveMockRunner = /^\/practice\/(celpip|pte-core)\/mocks\/[^/]+/.test(effectivePath);
  const isMainExamHub = /^\/practice\/(celpip|pte-core|tcf-canada)\/?$/.test(effectivePath);
  const isCelpipTaskCatalog =
    /^\/practice\/celpip\/(speaking|writing|reading|listening)\/\d+\/?$/.test(effectivePath) &&
    !searchParams?.has("q") &&
    !searchParams?.has("qid");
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
