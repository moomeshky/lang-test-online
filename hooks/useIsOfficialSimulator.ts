"use client";

import { useSearchParams } from "next/navigation";
import { usePlatform } from "@/components/PlatformContext";

/**
 * True when the learner is in Official Exam Simulator mode (شبیه‌ساز رسمی).
 * Precedence: explicit `?mode=` URL param, then platform practiceMode / examMode.
 * Must be used inside a <Suspense> boundary (uses useSearchParams).
 */
export function useIsOfficialSimulator(): boolean {
  const search = useSearchParams();
  const { practiceMode, examMode } = usePlatform();
  const urlMode = search?.get("mode");
  if (urlMode === "simulator") return true;
  if (urlMode === "practice") return false;
  return practiceMode === "simulator" || examMode === "simulation";
}

