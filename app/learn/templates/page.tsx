"use client";

import React from "react";
import { usePlatform } from "@/components/PlatformContext";
import { examKeyFromType } from "@/lib/questionsRepo";
import ActiveCardRunner from "@/components/learning/ActiveCardRunner";
import { CELPIP_TEMPLATE_CARDS } from "@/data/learning/celpipTemplates";

export default function LearnTemplatesPage() {
  const { activeExam } = usePlatform();
  const exam = examKeyFromType(activeExam) === "pte" ? "pte_core" : "celpip";

  return (
    <ActiveCardRunner
      titleFa="قالب‌های پاسخ (CLB 7 vs 10)"
      subtitleFa="تمرین فعال ساختارهای نمره‌ساز برای Writing (W1–W2) و Speaking (S1–S8) همراه با مقایسه CLB 7 و CLB 10"
      icon="🧩"
      exam={exam}
      moduleId="templates"
      cards={CELPIP_TEMPLATE_CARDS}
    />
  );
}
