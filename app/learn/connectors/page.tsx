"use client";

import React from "react";
import { usePlatform } from "@/components/PlatformContext";
import { examKeyFromType } from "@/lib/questionsRepo";
import ActiveCardRunner from "@/components/learning/ActiveCardRunner";
import { CELPIP_CONNECTOR_CARDS } from "@/data/learning/celpipConnectors";

export default function LearnConnectorsPage() {
  const { activeExam } = usePlatform();
  const exam = examKeyFromType(activeExam) === "pte" ? "pte_core" : "celpip";

  return (
    <ActiveCardRunner
      titleFa="اتصال جملات بدون ارور"
      subtitleFa="اصلاح سریع Comma Splice، Run-on، تله Although...but و نشانه‌گذاری دقیق ; however, در CELPIP"
      icon="🔗"
      exam={exam}
      moduleId="connectors"
      cards={CELPIP_CONNECTOR_CARDS}
    />
  );
}
