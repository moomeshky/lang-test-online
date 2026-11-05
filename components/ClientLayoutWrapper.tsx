"use client";

import React, { useEffect, useState, Suspense } from "react";
import { usePathname } from "next/navigation";
import { usePlatform, type ExamSlug } from "@/components/PlatformContext";

function extractSlugFromPath(pathname: string): ExamSlug | null {
  const lower = pathname.toLowerCase();
  if (lower.includes("/pte-core") || lower.includes("/pte")) return "pte-core";
  if (lower.includes("/celpip")) return "celpip";
  if (lower.includes("/tcf-canada") || lower.includes("/tcf")) return "tcf-canada";
  if (lower.includes("/tef-canada") || lower.includes("/tef")) return "tef-canada";
  return null;
}

function RouteListener({
  onSlugChange,
}: {
  onSlugChange: (slug: ExamSlug | null) => void;
}) {
  const pathname = usePathname() || "";

  useEffect(() => {
    const slug = extractSlugFromPath(pathname);
    onSlugChange(slug);
  }, [pathname, onSlugChange]);

  return null;
}

export default function ClientLayoutWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const { currentExamSlug } = usePlatform();
  const [routeSlug, setRouteSlug] = useState<ExamSlug | null>(() => {
    if (typeof window !== "undefined") {
      return extractSlugFromPath(window.location.pathname);
    }
    return null;
  });

  const effectiveSlug = routeSlug || currentExamSlug;

  // همگام‌سازی سراسری data-exam روی تگ html و body برای دسترسی TopNav و تمام پورتال‌ها
  useEffect(() => {
    if (typeof document !== "undefined" && effectiveSlug) {
      document.documentElement.setAttribute("data-exam", effectiveSlug);
      document.body.setAttribute("data-exam", effectiveSlug);
    }
  }, [effectiveSlug]);

  return (
    <div
      data-exam={effectiveSlug}
      className="flex-1 flex flex-col w-full min-h-[calc(100vh-4rem)] bg-background text-foreground transition-colors duration-200"
    >
      <Suspense fallback={null}>
        <RouteListener onSlugChange={setRouteSlug} />
      </Suspense>
      <main
        data-exam={effectiveSlug}
        className="flex-1 flex flex-col w-full overflow-x-hidden"
      >
        {children}
      </main>
    </div>
  );
}