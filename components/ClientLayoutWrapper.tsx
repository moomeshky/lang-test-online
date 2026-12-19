"use client";

import React, { useEffect, useState } from "react";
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

export default function ClientLayoutWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const { currentExamSlug } = usePlatform();
  const pathname = usePathname() || "";
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Derive exam slug deterministically from usePathname() so SSR and client match identically.
  // Only fall back to PlatformContext's client-persisted slug after mount to prevent hydration mismatch.
  const routeSlug = extractSlugFromPath(pathname);
  const effectiveSlug: ExamSlug =
    routeSlug ?? (mounted ? currentExamSlug : "pte-core");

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
      <main
        data-exam={effectiveSlug}
        className="flex-1 flex flex-col w-full overflow-x-hidden"
      >
        {children}
      </main>
    </div>
  );
}