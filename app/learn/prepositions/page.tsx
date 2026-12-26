"use client";

import React from "react";
import { usePlatform } from "@/components/PlatformContext";
import { examKeyFromType } from "@/lib/questionsRepo";
import ActiveCardRunner from "@/components/learning/ActiveCardRunner";
import { CELPIP_PREPOSITION_CARDS } from "@/data/learning/celpipPrepositions";

export default function LearnPrepositionsPage() {
  const { activeExam } = usePlatform();
  const exam = examKeyFromType(activeExam) === "pte" ? "pte_core" : "celpip";

  return (
    <ActiveCardRunner
      titleFa="حروف اضافه کاربردی"
      subtitleFa="تسلط بر in/on/at، فعل + حرف اضافه، صفت + حرف اضافه و تله‌های کلاسیک فارسی‌زبانان (married to، discuss بدون about)"
      icon="🎯"
      exam={exam}
      moduleId="prepositions"
      cards={CELPIP_PREPOSITION_CARDS}
    />
  );
}
