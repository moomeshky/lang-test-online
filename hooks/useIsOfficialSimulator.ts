"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { usePlatform } from "@/components/PlatformContext";

/**
 * True when the learner is in Official Exam Simulator mode (شبیه‌ساز رسمی).
 * Syncs an explicit `?mode=` URL query parameter into PlatformContext when it changes,
 * while returning reactive PlatformContext state so in-page/TopNav switches update immediately.
 * Must be used inside a <Suspense> boundary (uses useSearchParams).
 */
export function useIsOfficialSimulator(): boolean {
  const search = useSearchParams();
  const { practiceMode, examMode, setPracticeMode, setExamMode } = usePlatform();
  const urlMode = search?.get("mode");
  const lastSyncedUrlModeRef = useRef<string | null>(null);

  useEffect(() => {
    if (!urlMode || urlMode === lastSyncedUrlModeRef.current) return;
    lastSyncedUrlModeRef.current = urlMode;
    if (urlMode === "simulator" || urlMode === "simulation") {
      setPracticeMode("simulator");
      setExamMode("simulation");
    } else if (urlMode === "practice") {
      setPracticeMode("practice");
      setExamMode("practice");
    }
  }, [urlMode, setPracticeMode, setExamMode]);

  return practiceMode === "simulator" || examMode === "simulation";
}
