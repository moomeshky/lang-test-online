"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { usePlatform } from "@/components/PlatformContext";

export default function MockExamRedirectPage() {
  const router = useRouter();
  const { activeExam } = usePlatform();

  useEffect(() => {
    if (activeExam === "PTE Core") {
      router.replace("/practice/pte-core/mocks");
    } else {
      router.replace("/practice/celpip/mocks");
    }
  }, [activeExam, router]);

  return null;
}
