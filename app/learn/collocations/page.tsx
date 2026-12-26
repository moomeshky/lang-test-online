"use client";

import React from "react";
import { usePlatform } from "@/components/PlatformContext";
import { examKeyFromType } from "@/lib/questionsRepo";
import ActiveCardRunner from "@/components/learning/ActiveCardRunner";
import { CELPIP_COLLOCATION_CARDS } from "@/data/learning/celpipCollocations";

export default function LearnCollocationsPage() {
  const { activeExam } = usePlatform();
  const exam = examKeyFromType(activeExam) === "pte" ? "pte_core" : "celpip";

  return (
    <ActiveCardRunner
      titleFa="کالوکیشن‌های نمره‌ساز"
      subtitleFa="۲۴ ترکیب طلایی و رفع تله‌های ترجمه فارسی در موضوعات Workplace، مسکن، خدمات مشتریان، شهر، سفر و فناوری"
      icon="💎"
      exam={exam}
      moduleId="collocations"
      cards={CELPIP_COLLOCATION_CARDS}
    />
  );
}
