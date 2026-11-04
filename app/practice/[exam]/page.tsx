"use client";

import React, { Suspense } from "react";
import { useParams } from "next/navigation";
import ExamModeSwitcher from "@/components/practice/ExamModeSwitcher";
import CelpipDashboard from "./celpip/page";
import PteCoreDashboard from "./pte-core/page";
import TcfCanadaHubPage from "../tcf-canada/page";
import TefCanadaHubPage from "../tef-canada/page";

function ExamDynamicHubInner() {
    const params = useParams();
    const examParam = ((params?.exam as string) || "").toLowerCase();

    if (examParam === "celpip") {
        return <CelpipDashboard />;
    }

    if (examParam === "pte-core" || examParam === "pte") {
        return <PteCoreDashboard />;
    }

    if (examParam === "tcf-canada" || examParam === "tcf") {
        return <TcfCanadaHubPage />;
    }

    if (examParam === "tef-canada" || examParam === "tef") {
        return <TefCanadaHubPage />;
    }

    // Default: Return CELPIP if unmatched or redirect
    return <CelpipDashboard />;
}

export default function ExamDynamicHubPage() {
    return (
        <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading Exam Hub...</div>}>
            <ExamDynamicHubInner />
        </Suspense>
    );
}

