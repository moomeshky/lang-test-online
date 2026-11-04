"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { usePlatform } from "@/components/PlatformContext";
import { examKeyFromType } from "@/lib/questionsRepo";

export default function SpeakingRedirectPage() {
  const router = useRouter();
  const { activeExam } = usePlatform();
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isMounted) return;
    router.replace(`/practice/${examKeyFromType(activeExam)}/speaking`);
  }, [isMounted, activeExam, router]);

  return null;
}
