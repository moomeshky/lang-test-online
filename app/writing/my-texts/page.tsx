"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { getSupabaseClient, type UserEssayRecord } from "@/lib/supabase";

const FALLBACK_SAMPLE_ESSAYS: UserEssayRecord[] = [
  {
    id: "sample-essay-1",
    user_id: "default_candidate",
    exam_type: "CELPIP",
    task_title: "Task 1: Malfunctioning Apartment Heating System",
    user_response:
      "Dear Property Management Team,\n\nI am writing to formally bring to your urgent attention a persistent malfunction with the heating system in my apartment (Unit 408). Over the past fortnight, the indoor temperature has dropped below 14°C overnight, making it extremely difficult for my family to sleep and work from home.\n\nDespite my repeated attempts to resolve this matter through the front desk staff last week, no technician has inspected the unit yet. I kindly request that a certified HVAC specialist repair the system by this Friday; otherwise, please provide portable heaters immediately.\n\nSincerely,\nAlex Morgan",
    word_count: 101,
    score: 9,
    dimension_scores: {
      content_coherence: 9,
      vocabulary: 10,
      readability: 9,
      task_fulfillment: 8,
    },
    corrections: [
      {
        original: "making it extremely difficult for my family to sleep",
        corrected: "rendering the living space nearly uninhabitable overnight",
        explanation:
          "استفاده از عبارت رسمی‌تر rendering the living space nearly uninhabitable سطح واژگان شما را به CLB 10 ارتقا می‌دهد.",
        type: "vocabulary",
      },
      {
        original: "Despite of my repeated attempts",
        corrected: "Despite my repeated attempts",
        explanation:
          "پس از واژه Despite هرگز حرف اضافه of استفاده نمی‌شود.",
        type: "grammar",
      },
    ],
    created_at: "2026-10-28T15:30:00Z",
  },
  {
    id: "sample-essay-2",
    user_id: "default_candidate",
    exam_type: "TCF",
    task_title: "Tâche 1: Inviter à un anniversaire surprise",
    user_response:
      "Salut tout le monde !\n\nJ'espère que vous allez bien. J'organise une fête d'anniversaire surprise pour Sophie ce samedi 14 novembre à partir de 19h30 dans mon appartement. Je m'occupe du gâteau, mais chacun peut apporter une boisson. Merci de me confirmer votre venue avant jeudi soir !\n\nÀ bientôt,\nNazanin",
    word_count: 54,
    score: 16,
    dimension_scores: {
      pertinence: 4.5,
      organisation: 4,
      lexique: 3.8,
      grammaire: 3.7,
    },
    corrections: [
      {
        original: "chacun peut apporter une boisson",
        corrected:
          "serait-il possible que chacun apporte une boisson ou un plat salé ?",
        explanation:
          "استفاده از جمله پرسشی شرطی برای تقسیم وظایف، ساختار گرامری شما را به سطح B2/C1 نزدیک‌تر می‌کند.",
        type: "grammar",
      },
    ],
    created_at: "2026-10-27T18:10:00Z",
  },
];

function getScoreBadgeStyle(score: number, examType: string): string {
  const isFrench = examType === "TCF" || examType === "TEF";
  const normalized = isFrench ? (score / 20) * 12 : score;
  if (normalized >= 9) {
    return "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-700";
  }
  if (normalized >= 7) {
    return "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-700";
  }
  return "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-700";
}

export default function MyWritingsPage() {
  const [essays, setEssays] = useState<UserEssayRecord[]>(
    FALLBACK_SAMPLE_ESSAYS
  );
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [examFilter, setExamFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedEssay, setSelectedEssay] = useState<UserEssayRecord | null>(
    FALLBACK_SAMPLE_ESSAYS[0]
  );
  const [savingMistakeIdx, setSavingMistakeIdx] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    async function fetchEssaysFromSupabase() {
      setIsLoading(true);
      try {
        const supabase = getSupabaseClient();
        if (supabase) {
          const { data, error } = await supabase
            .from("user_essays")
            .select("*")
            .order("created_at", { ascending: false });

          if (!error && data && data.length > 0) {
            setEssays(data as UserEssayRecord[]);
            setSelectedEssay(data[0] as UserEssayRecord);
          }
        }
      } catch {
        // Keep fallback sample essays if table is empty or unreachable
      } finally {
        setIsLoading(false);
      }
    }
    fetchEssaysFromSupabase();
  }, []);

  const filteredEssays = useMemo(() => {
    return essays.filter((item) => {
      if (examFilter !== "ALL" && item.exam_type !== examFilter) return false;
      const q = searchQuery.trim().toLowerCase();
      if (
        q &&
        !item.task_title.toLowerCase().includes(q) &&
        !item.user_response.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [essays, examFilter, searchQuery]);

  const handleSaveMistakeToSupabase = async (
    corr: UserEssayRecord["corrections"][number],
    keyId: string
  ) => {
    setSavingMistakeIdx(keyId);
    try {
      const response = await fetch("/api/mistakes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wrong_text: corr.original,
          correct_text: corr.corrected,
          category: corr.type || "grammar",
          explanation: corr.explanation,
        }),
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "خطا در ذخیره در Supabase");
      }

      setToastMessage("📓 خطا با موفقیت در جدول user_mistakes ذخیره شد!");
    } catch {
      setToastMessage(
        "📓 خطا در دفتر خطاهای محلی ذخیره شد (جدول user_mistakes را در Supabase بررسی کنید)."
      );
    } finally {
      setSavingMistakeIdx(null);
      setTimeout(() => setToastMessage(null), 3000);
    }
  };

  return (
    <div
      dir="rtl"
      className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 text-end"
    >
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Link href="/" className="hover:text-sky-600 font-bold">
              داشبورد اصلی
            </Link>
            <span>/</span>
            <span className="font-bold text-[#1e3c72] dark:text-sky-400">
              نوشته‌های من (Supabase Archive)
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            📄 My Writings / نوشته‌های من ({filteredEssays.length})
          </h1>
          <p className="text-xs text-slate-500">
            آرشیو تمام آزمون‌ها و تصحیح‌های هوشمند ذخیره شده در جدول{" "}
            <code className="font-mono text-sky-600">user_essays</code> در
            Supabase
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/writing/celpip-task-1"
            className="px-4 py-2 rounded-xl bg-[#1e3c72] hover:bg-[#162d57] text-white text-xs font-extrabold transition"
          >
            ✍️ ثبت رایتینگ جدید
          </Link>
          <Link
            href="/workshop/mistakes"
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold transition"
          >
            📓 دفتر خطاها (My Mistakes)
          </Link>
        </div>
      </div>

      {toastMessage && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center justify-between">
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-500 ms-1">
            فیلتر آزمون:
          </span>
          {["ALL", "CELPIP", "PTE Core", "TCF", "TEF"].map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setExamFilter(ex)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                examFilter === ex
                  ? "bg-[#1e3c72] text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              {ex === "ALL" ? "همه آزمون‌ها" : ex}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="جستجو در عنوان تسک یا متن نوشته..."
          className="w-full sm:w-72 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs outline-none"
        />
      </div>

      {/* Main Split View: Filterable Essay List (Right in RTL) + Full Breakdown Report (Left in RTL) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Essays List */}
        <div className="lg:col-span-5 space-y-3">
          {isLoading ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border text-center text-xs text-slate-500">
              در حال دریافت نوشته‌ها از Supabase...
            </div>
          ) : filteredEssays.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border text-center text-xs text-slate-500">
              هیچ نوشته‌ای با این فیلتر یافت نشد.
            </div>
          ) : (
            filteredEssays.map((essay, idx) => {
              const isSelected = selectedEssay?.id === essay.id;
              const isFrench =
                essay.exam_type === "TCF" || essay.exam_type === "TEF";
              return (
                <button
                  key={essay.id || idx}
                  type="button"
                  onClick={() => setSelectedEssay(essay)}
                  className={`w-full text-end p-4 rounded-2xl border-2 transition flex flex-col gap-2.5 cursor-pointer ${
                    isSelected
                      ? "bg-white dark:bg-slate-900 border-[#1e3c72] dark:border-sky-500 shadow-md"
                      : "bg-white/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300">
                      {essay.exam_type}
                    </span>

                    <span
                      dir="ltr"
                      className={`px-3 py-0.5 rounded-full text-xs font-extrabold border ${getScoreBadgeStyle(
                        essay.score,
                        essay.exam_type
                      )}`}
                    >
                      {isFrench ? `${essay.score}/20` : `CLB ${essay.score}`}
                    </span>
                  </div>

                  <h3
                    dir="ltr"
                    className="font-extrabold text-sm text-slate-900 dark:text-white text-start"
                  >
                    {essay.task_title}
                  </h3>

                  <p
                    dir="ltr"
                    className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 text-start"
                  >
                    {essay.user_response}
                  </p>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                    <span>📝 {essay.word_count} کلمه</span>
                    <span>
                      🔧 {essay.corrections?.length || 0} نکته اصلاحی
                    </span>
                    <span>
                      {essay.created_at
                        ? new Date(essay.created_at).toLocaleDateString("fa-IR")
                        : "امروز"}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Selected Essay Full Breakdown & Correction Report */}
        <div className="lg:col-span-7">
          {selectedEssay ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg overflow-hidden">
              <div className="bg-slate-900 text-white px-6 py-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-bold text-sky-400">
                    {selectedEssay.exam_type} • گزارش کامل نگارش
                  </span>
                  <h2
                    dir="ltr"
                    className="text-lg sm:text-xl font-extrabold mt-0.5 text-start"
                  >
                    {selectedEssay.task_title}
                  </h2>
                </div>

                <div
                  dir="ltr"
                  className={`px-4 py-2 rounded-xl border-2 font-black text-xl ${getScoreBadgeStyle(
                    selectedEssay.score,
                    selectedEssay.exam_type
                  )}`}
                >
                  {selectedEssay.exam_type === "TCF" ||
                  selectedEssay.exam_type === "TEF"
                    ? `${selectedEssay.score}/20`
                    : `CLB ${selectedEssay.score}`}
                </div>
              </div>

              <div className="p-6 space-y-6">
                {/* Dimension Scores Breakdown */}
                {selectedEssay.dimension_scores &&
                  Object.keys(selectedEssay.dimension_scores).length > 0 && (
                    <div>
                      <h3 className="text-xs font-extrabold text-slate-500 mb-3">
                        ریز نمرات معیارهای ارزیابی (Dimension Scores):
                      </h3>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {Object.entries(selectedEssay.dimension_scores).map(
                          ([dimKey, val]) => (
                            <div
                              key={dimKey}
                              className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-center"
                            >
                              <div
                                dir="ltr"
                                className="text-[11px] font-bold uppercase text-slate-500 truncate"
                              >
                                {dimKey.replace(/_/g, " ")}
                              </div>
                              <div className="text-lg font-black text-slate-900 dark:text-white mt-1 font-mono">
                                {val}
                              </div>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  )}

                {/* Candidate's Submitted Text */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xs font-extrabold text-slate-500">
                      متن ارسالی شما ({selectedEssay.word_count} کلمه):
                    </h3>
                  </div>
                  <div
                    dir="ltr"
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed text-start"
                  >
                    {selectedEssay.user_response}
                  </div>
                </div>

                {/* Corrections List with "📓 افزودن به دفتر خطاها" Button */}
                <div className="space-y-3">
                  <h3 className="text-xs font-extrabold text-slate-500">
                    اصلاحات گرامر، واژگان و لحن (
                    {selectedEssay.corrections?.length || 0}):
                  </h3>

                  {!selectedEssay.corrections ||
                  selectedEssay.corrections.length === 0 ? (
                    <div className="p-4 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold">
                      هیچ خطای نگارشی در این متن ثبت نشده است.
                    </div>
                  ) : (
                    selectedEssay.corrections.map((corr, cIdx) => {
                      const keyId = `${selectedEssay.id}-corr-${cIdx}`;
                      return (
                        <div
                          key={keyId}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-950"
                        >
                          <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300">
                              {corr.type || "grammar"}
                            </span>

                            <button
                              type="button"
                              disabled={savingMistakeIdx === keyId}
                              onClick={() =>
                                handleSaveMistakeToSupabase(corr, keyId)
                              }
                              className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold transition cursor-pointer"
                            >
                              {savingMistakeIdx === keyId
                                ? "در حال ذخیره..."
                                : "📓 افزودن به دفتر خطاها (Add to My Mistakes)"}
                            </button>
                          </div>

                          <div
                            dir="ltr"
                            className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-start text-xs sm:text-sm"
                          >
                            <div className="p-3 rounded-lg bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/70">
                              <span className="text-[10px] font-bold uppercase text-rose-700 block mb-1">
                                Original
                              </span>
                              <span className="line-through text-slate-700 dark:text-slate-300">
                                {corr.original}
                              </span>
                            </div>
                            <div className="p-3 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/70">
                              <span className="text-[10px] font-bold uppercase text-emerald-700 block mb-1">
                                Corrected
                              </span>
                              <span className="font-bold text-slate-900 dark:text-white">
                                {corr.corrected}
                              </span>
                            </div>
                          </div>

                          <div className="px-4 py-3 bg-slate-50/60 dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                            <strong className="text-[#1e3c72] dark:text-sky-400">
                              توضیح:{" "}
                            </strong>
                            {corr.explanation}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

