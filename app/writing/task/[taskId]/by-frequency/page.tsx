"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { usePlatform } from "@/components/PlatformContext";
import {
  HIGH_FREQUENCY_TOPICS,
  type FrequencyTopic,
  type PracticeStatus,
} from "@/components/frequencyTopicsData";
import { loadAllQuestions, normTaskCode, type ExamQuestion } from "@/lib/questionsRepo";
import SubjectFilters, {
  type SubjectFiltersState,
} from "@/components/SubjectFilters";
import StrategyCalculator from "@/components/StrategyCalculator";
import FrequencyTopicCard from "@/components/FrequencyTopicCard";

const DEFAULT_FILTERS: SubjectFiltersState = {
  searchQuery: "",
  searchMode: "keyword",
  timePeriod: "all",
  mergeSimilarEnabled: false,
  mergeSimilarityThreshold: 80,
  practiceStatus: "all",
  structure: "all",
  ambiguityMax: "all",
  category: "all",
  showPersianTranslation: true,
  showEnglishTranslation: false,
};

function ByFrequencyInner() {
  const params = useParams<{ taskId: string }>();
  const taskId = params?.taskId || "1";
  const { activeExam } = usePlatform();

  const [examScope, setExamScope] = useState<"ACTIVE" | "ALL">("ACTIVE");
  const [filters, setFilters] = useState<SubjectFiltersState>(DEFAULT_FILTERS);
  const [statusMap, setStatusMap] = useState<Record<string, PracticeStatus>>(
    {}
  );
  const [liveQuestions, setLiveQuestions] = useState<ExamQuestion[]>([]);

  // Load questions from Supabase
  useEffect(() => {
    let alive = true;
    loadAllQuestions().then((q) => {
      if (alive && q.length > 0) setLiveQuestions(q);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Load persisted topic statuses from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem("lang_topic_status_map");
      if (stored) {
        setStatusMap(JSON.parse(stored));
      }
    } catch {}
  }, []);

  const handleStatusChange = (topicId: string, nextStatus: PracticeStatus) => {
    setStatusMap((prev) => {
      const updated = { ...prev, [topicId]: nextStatus };
      try {
        localStorage.setItem("lang_topic_status_map", JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const isFrenchExam = activeExam === "TCF" || activeExam === "TEF";

  const allAvailableTopics = useMemo(() => {
    // If live questions from Supabase exist for writing, convert them to FrequencyTopic
    const matchingLive = liveQuestions.filter((q) => {
      const isFr = q.exam_type === "tcf" || q.exam_type === "tef";
      const isTargetLang = isFrenchExam ? isFr : !isFr;
      return normTaskCode(q.skill) === "writing" && isTargetLang;
    });

    if (matchingLive.length > 0) {
      const converted: FrequencyTopic[] = matchingLive.map((q, idx) => ({
        id: q.id,
        examGroup: (q.exam_type === "tcf" || q.exam_type === "tef" ? "FR" : "EN") as "FR" | "EN",
        title: q.title || `Question ${q.question_number || idx + 1}`,
        promptText: q.content?.prompt_text || q.content?.passage_text || q.title,
        translationFa: q.content?.fa_translation || q.title,
        translationEn: q.title,
        frequency: q.is_prediction ? 9 : 5,
        monthsAgo: 1,
        structure: "inviter",
        ambiguityLevel: q.difficulty === "Hard" ? 7 : q.difficulty === "Medium" ? 4 : 2,
        category: "Work",
        semanticTags: [q.task_code],
        similarToId: undefined,
        similarityScore: undefined,
      }));
      return converted;
    }

    return HIGH_FREQUENCY_TOPICS;
  }, [liveQuestions, isFrenchExam]);

  const filteredTopics = useMemo(() => {
    return allAvailableTopics.filter((topic) => {
      // Exam scope filter (default shows active exam language, with toggle to show all 16+)
      if (examScope === "ACTIVE") {
        if (isFrenchExam && topic.examGroup !== "FR") return false;
        if (!isFrenchExam && topic.examGroup !== "EN") return false;
      }

      // 1) Time Period Filter
      if (filters.timePeriod === "this_month" && topic.monthsAgo > 1)
        return false;
      if (filters.timePeriod === "1_month" && topic.monthsAgo > 1) return false;
      if (filters.timePeriod === "6_months" && topic.monthsAgo > 6)
        return false;
      if (filters.timePeriod === "1_year" && topic.monthsAgo > 12) return false;
      if (filters.timePeriod === "3_years" && topic.monthsAgo > 36)
        return false;

      // 2) Merge Similar Topics Filter
      if (
        filters.mergeSimilarEnabled &&
        topic.similarToId &&
        (topic.similarityScore || 0) >= filters.mergeSimilarityThreshold
      ) {
        return false;
      }

      // 3) Practice Status Filter
      const currentStatus = statusMap[topic.id] || "none";
      if (
        filters.practiceStatus !== "all" &&
        currentStatus !== filters.practiceStatus
      ) {
        return false;
      }

      // 4) Structure Filter
      if (filters.structure !== "all" && topic.structure !== filters.structure)
        return false;

      // 5) Ambiguity Level Filter
      if (
        filters.ambiguityMax !== "all" &&
        topic.ambiguityLevel > filters.ambiguityMax
      ) {
        return false;
      }

      // 6) Category Filter
      if (filters.category !== "all" && topic.category !== filters.category)
        return false;

      // Search Query (Keyword vs Semantic AI)
      const q = filters.searchQuery.trim().toLowerCase();
      if (q) {
        const directMatch =
          topic.title.toLowerCase().includes(q) ||
          topic.promptText.toLowerCase().includes(q) ||
          topic.translationFa.toLowerCase().includes(q) ||
          topic.translationEn.toLowerCase().includes(q);

        if (filters.searchMode === "keyword") {
          return directMatch;
        } else {
          // Semantic mode also matches conceptual tags, category, and structure themes
          const semanticMatch =
            directMatch ||
            topic.category.toLowerCase().includes(q) ||
            topic.structure.toLowerCase().includes(q) ||
            topic.semanticTags.some(
              (tag) =>
                tag.toLowerCase().includes(q) || q.includes(tag.toLowerCase())
            );
          return semanticMatch;
        }
      }

      return true;
    }).sort((a, b) => b.frequency - a.frequency);
  }, [examScope, isFrenchExam, filters, statusMap]);

  const handleCopyVisiblePrompts = () => {
    const text = filteredTopics
      .map(
        (t, idx) =>
          `${idx + 1}. [${t.frequency}x] ${t.title}\n${t.promptText}\nFA: ${
            t.translationFa
          }`
      )
      .join("\n\n---\n\n");
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
  };

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Header & Breadcrumb */}
      <div
        dir="rtl"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4 text-end"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Link href="/" className="hover:text-sky-600 font-bold">
              داشبورد
            </Link>
            <span>/</span>
            <Link
              href={`/writing/task/${taskId}`}
              className="hover:text-sky-600 font-bold"
            >
              مرور تسک {taskId} ({activeExam})
            </Link>
            <span>/</span>
            <span className="font-bold text-[#1e3c72] dark:text-sky-400">
              سوژه‌های پرتکرار
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            🔥 High-Frequency Topics / سوژه‌های پرتکرار آزمون ({activeExam})
          </h1>
        </div>

        {/* Toggle between Active Exam Topics vs All Bilingual Archive (EN + FR) */}
        <div className="inline-flex p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
          <button
            type="button"
            onClick={() => setExamScope("ACTIVE")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              examScope === "ACTIVE"
                ? "bg-[#1e3c72] text-white"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            سوژه‌های {activeExam}
          </button>
          <button
            type="button"
            onClick={() => setExamScope("ALL")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              examScope === "ALL"
                ? "bg-[#1e3c72] text-white"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            همه سوژه‌ها (CELPIP + TCF)
          </button>
        </div>
      </div>

      {/* 1 & 2. Search Bar (Keyword / AI Semantic) + 6-Facet Subject Filters */}
      <SubjectFilters
        filters={filters}
        onChange={setFilters}
        onReset={() => setFilters(DEFAULT_FILTERS)}
        filteredCount={filteredTopics.length}
        onCopyVisiblePrompts={handleCopyVisiblePrompts}
      />

      {/* 3. Collapsible "Statistical Strategy" Calculator & Cumulative Coverage Chart */}
      <StrategyCalculator topics={filteredTopics} />

      {/* 4. High-Frequency Topic Cards List */}
      <section className="space-y-4">
        <div
          dir="rtl"
          className="flex items-center justify-between text-xs font-bold text-slate-500"
        >
          <span>
            لیست سوالات به ترتیب بیشترین تکرار در آزمون‌های واقعی ({filteredTopics.length}{" "}
            مورد):
          </span>
          <span>برای تمرین هر سوال، روی کارت کلیک کنید</span>
        </div>

        {filteredTopics.length === 0 ? (
          <div
            dir="rtl"
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3"
          >
            <div className="text-3xl">🔎</div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              هیچ سوژه‌ای با فیلترهای انتخابی یافت نشد
            </h3>
            <button
              type="button"
              onClick={() => setFilters(DEFAULT_FILTERS)}
              className="px-4 py-2 rounded-xl bg-[#1e3c72] text-white text-xs font-bold cursor-pointer"
            >
              بازنشانی فیلترها
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredTopics.map((topic, index) => (
              <FrequencyTopicCard
                key={topic.id}
                topic={topic}
                rank={index + 1}
                taskId={taskId}
                status={statusMap[topic.id] || "none"}
                onStatusChange={handleStatusChange}
                showPersian={filters.showPersianTranslation}
                showEnglish={filters.showEnglishTranslation}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function ByFrequencyPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl w-full mx-auto px-4 py-12 text-center text-sm text-slate-500">
          در حال بارگذاری سوژه‌های پرتکرار و محاسبه‌گر آماری...
        </div>
      }
    >
      <ByFrequencyInner />
    </Suspense>
  );
}

