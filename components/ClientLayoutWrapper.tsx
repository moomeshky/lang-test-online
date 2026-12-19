"use client";

import React, { Suspense, useEffect, useState } from "react";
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

function RouteSlugSync({
  onSlugChange,
}: {
  onSlugChange: (slug: ExamSlug | null) => void;
}) {
  const pathname = usePathname() || "";

  useEffect(() => {
    onSlugChange(extractSlugFromPath(pathname));
  }, [pathname, onSlugChange]);

  return null;
}

export default function ClientLayoutWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const { currentExamSlug } = usePlatform();
  const [routeSlug, setRouteSlug] = useState<ExamSlug | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const effectiveSlug: ExamSlug = mounted
    ? (routeSlug ?? currentExamSlug)
    : "pte-core";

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
        <RouteSlugSync onSlugChange={setRouteSlug} />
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
