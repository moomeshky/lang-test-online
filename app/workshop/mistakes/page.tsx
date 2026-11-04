"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import { getSupabaseClient, type UserMistakeRecord } from "@/lib/supabase";

const FALLBACK_MISTAKES: UserMistakeRecord[] = [
  {
    id: "seed-mistake-1",
    wrong_text: "Despite of my repeated phone calls to the front desk",
    correct_text: "Despite my repeated phone calls / In spite of my repeated phone calls",
    category: "Grammar",
    explanation:
      "بعد از کلمه Despite هرگز از حرف اضافه of استفاده نمی‌شود؛ یا فقط Despite بیاورید یا از عبارت In spite of استفاده کنید.",
    next_review_at: "2026-10-28T00:00:00.000Z",
    created_at: "2026-10-27T12:00:00.000Z",
  },
  {
    id: "seed-mistake-2",
    wrong_text: "I look forward to hear from you soon",
    correct_text: "I look forward to hearing from you soon",
    category: "Grammar",
    explanation:
      "در عبارت look forward to، واژه to حرف اضافه است نه علامت مصدری، بنابراین فعل بعد از آن باید به صورت اسم مصدر (V-ing) بیاید.",
    next_review_at: "2026-10-28T00:00:00.000Z",
    created_at: "2026-10-27T14:00:00.000Z",
  },
  {
    id: "seed-mistake-3",
    wrong_text: "accomodation",
    correct_text: "accommodation",
    category: "Spelling",
    explanation:
      "واژه accommodation دارای دو حرف c و دو حرف m است؛ یکی از پرتکرارترین خطاهای املایی در آزمون‌های رایتینگ.",
    next_review_at: "2026-10-28T00:00:00.000Z",
    created_at: "2026-10-26T16:00:00.000Z",
  },
  {
    id: "seed-mistake-4",
    wrong_text: "Je vous écris pour vous demander des informations",
    correct_text: "Je vous écris afin de solliciter des renseignements",
    category: "Vocabulary",
    explanation:
      "برای ارتقای سطح از B1 به B2/C1 در آزمون‌های TCF/TEF، استفاده از afin de solliciter des renseignements بسیار رسمی‌تر و امتیازآورتر است.",
    next_review_at: "2026-10-28T00:00:00.000Z",
    created_at: "2026-10-25T10:00:00.000Z",
  },
];

function getCategoryBadgeStyle(category: string): string {
  const lower = (category || "").toLowerCase();
  if (lower.includes("gram")) {
    return "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800";
  }
  if (lower.includes("spell") || lower.includes("ortho")) {
    return "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800";
  }
  if (lower.includes("vocab") || lower.includes("lexi")) {
    return "bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-800";
  }
  return "bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950 dark:text-sky-300 dark:border-sky-800";
}

export default function MyMistakesSRSPage() {
  const [activeTab, setActiveTab] = useState<"review" | "manage">("review");

  // Mistakes state (all mistakes & due mistakes)
  const [allMistakes, setAllMistakes] =
    useState<UserMistakeRecord[]>(FALLBACK_MISTAKES);
  const [dueMistakes, setDueMistakes] =
    useState<UserMistakeRecord[]>(FALLBACK_MISTAKES);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  // Tab 1: Review Mode state
  const [currentCardIdx, setCurrentCardIdx] = useState<number>(0);
  const [isAnswerRevealed, setIsAnswerRevealed] = useState<boolean>(false);
  const [isUpdatingSRS, setIsUpdatingSRS] = useState<boolean>(false);

  // Tab 2: Manage & Add state
  const [wrongInput, setWrongInput] = useState<string>("");
  const [correctInput, setCorrectInput] = useState<string>("");
  const [categoryInput, setCategoryInput] = useState<string>("Grammar");
  const [explanationInput, setExplanationInput] = useState<string>("");
  const [isSubmittingNew, setIsSubmittingNew] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  const showToast = (msg: string) => {
    setStatusToast(msg);
    setTimeout(() => setStatusToast(null), 2800);
  };

  // Fetch due mistakes (next_review_at <= now()) and all mistakes from Supabase
  const loadMistakesFromSupabase = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = getSupabaseClient();
      const nowIso = new Date().toISOString();

      if (supabase) {
        // 1. Fetch all mistakes
        const { data: allData, error: allErr } = await supabase
          .from("user_mistakes")
          .select("*")
          .order("created_at", { ascending: false });

        // 2. Fetch due mistakes where next_review_at <= now()
        const { data: dueData, error: dueErr } = await supabase
          .from("user_mistakes")
          .select("*")
          .lte("next_review_at", nowIso)
          .order("next_review_at", { ascending: true });

        if (!allErr && allData && allData.length > 0) {
          setAllMistakes(allData as UserMistakeRecord[]);
          if (!dueErr && dueData) {
            setDueMistakes(dueData as UserMistakeRecord[]);
          } else {
            // Filter client-side if next_review_at column is not migrated yet
            const filteredDue = (allData as UserMistakeRecord[]).filter(
              (m) => !m.next_review_at || m.next_review_at <= nowIso
            );
            setDueMistakes(filteredDue);
          }
          setIsLoading(false);
          return;
        }
      }

      // Fallback to localStorage if Supabase table is empty
      const localRaw = localStorage.getItem("srs_mistakes_backup");
      if (localRaw) {
        const parsed: UserMistakeRecord[] = JSON.parse(localRaw);
        setAllMistakes(parsed);
        setDueMistakes(
          parsed.filter((m) => !m.next_review_at || m.next_review_at <= nowIso)
        );
      }
    } catch {
      // Keep fallback data
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMistakesFromSupabase();
  }, [loadMistakesFromSupabase]);

  const currentDueCard = dueMistakes[currentCardIdx] || null;

  // Handle 4 SRS Rating Buttons: Again, Hard, Good, Easy
  const handleRateFlashcard = async (
    rating: "again" | "hard" | "good" | "easy"
  ) => {
    if (!currentDueCard) return;
    setIsUpdatingSRS(true);

    const now = new Date();
    let labelFa = "";
    if (rating === "again") {
      // Review again in 10 minutes
      now.setMinutes(now.getMinutes() + 10);
      labelFa = "دوباره (۱۰ دقیقه دیگر)";
    } else if (rating === "hard") {
      // Review in 1 day
      now.setDate(now.getDate() + 1);
      labelFa = "سخت (۱ روز دیگر)";
    } else if (rating === "good") {
      // Review in 3 days
      now.setDate(now.getDate() + 3);
      labelFa = "خوب (۳ روز دیگر)";
    } else {
      // Review in 7 days
      now.setDate(now.getDate() + 7);
      labelFa = "آسان (۷ روز دیگر)";
    }

    const nextReviewIso = now.toISOString();

    try {
      const supabase = getSupabaseClient();
      if (supabase && currentDueCard.id && !currentDueCard.id.startsWith("seed-")) {
        await supabase
          .from("user_mistakes")
          .update({ next_review_at: nextReviewIso })
          .eq("id", currentDueCard.id);
      } else {
        await fetch("/api/mistakes", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: currentDueCard.id,
            next_review_at: nextReviewIso,
          }),
        });
      }
    } catch {
      // Continue updating local state seamlessly
    }

    // Update local state
    setAllMistakes((prev) => {
      const updated = prev.map((item) =>
        item.id === currentDueCard.id
          ? { ...item, next_review_at: nextReviewIso }
          : item
      );
      try {
        localStorage.setItem("srs_mistakes_backup", JSON.stringify(updated));
      } catch {}
      return updated;
    });

    if (rating === "again") {
      // Keep in queue at the end for this session
      setDueMistakes((prev) => {
        const rest = prev.filter((_, i) => i !== currentCardIdx);
        return [...rest, { ...currentDueCard, next_review_at: nextReviewIso }];
      });
    } else {
      // Remove from today's due queue
      setDueMistakes((prev) => prev.filter((_, i) => i !== currentCardIdx));
    }

    setIsAnswerRevealed(false);
    setCurrentCardIdx(0);
    setIsUpdatingSRS(false);
    showToast(`✓ زمان مرور بعدی ثبت شد: ${labelFa}`);
  };

  // Handle Manual Add Mistake in Tab 2
  const handleAddMistake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wrongInput.trim() || !correctInput.trim()) return;
    setIsSubmittingNew(true);

    const nowIso = new Date().toISOString();
    const newRecord: UserMistakeRecord = {
      id: `local-${Date.now()}`,
      user_id: "default_candidate",
      wrong_text: wrongInput.trim(),
      correct_text: correctInput.trim(),
      category: categoryInput,
      explanation:
        explanationInput.trim() || "ثبت شده توسط زبان‌آموز در دفتر خطاها",
      next_review_at: nowIso,
      created_at: nowIso,
    };

    try {
      const res = await fetch("/api/mistakes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newRecord),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.mistake) {
          newRecord.id = data.mistake.id;
        }
      }
    } catch {}

    setAllMistakes((prev) => {
      const next = [newRecord, ...prev];
      try {
        localStorage.setItem("srs_mistakes_backup", JSON.stringify(next));
      } catch {}
      return next;
    });
    setDueMistakes((prev) => [newRecord, ...prev]);

    setWrongInput("");
    setCorrectInput("");
    setExplanationInput("");
    setIsSubmittingNew(false);
    showToast("📓 خطای جدید با موفقیت به دفتر خطاها (Supabase) اضافه شد!");
  };

  // Handle Delete Mistake in Tab 2
  const handleDeleteMistake = async (id?: string) => {
    if (!id) return;
    try {
      const supabase = getSupabaseClient();
      if (supabase && !id.startsWith("seed-") && !id.startsWith("local-")) {
        await supabase.from("user_mistakes").delete().eq("id", id);
      } else {
        await fetch(`/api/mistakes?id=${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
      }
    } catch {}

    setAllMistakes((prev) => {
      const next = prev.filter((m) => m.id !== id);
      try {
        localStorage.setItem("srs_mistakes_backup", JSON.stringify(next));
      } catch {}
      return next;
    });
    setDueMistakes((prev) => prev.filter((m) => m.id !== id));
    showToast("🗑️ مورد انتخابی از دفتر خطاها حذف شد.");
  };

  const filteredAllMistakes = useMemo(() => {
    return allMistakes.filter((item) => {
      if (
        categoryFilter !== "ALL" &&
        item.category.toLowerCase() !== categoryFilter.toLowerCase()
      ) {
        return false;
      }
      const q = searchQuery.trim().toLowerCase();
      if (
        q &&
        !item.wrong_text.toLowerCase().includes(q) &&
        !item.correct_text.toLowerCase().includes(q) &&
        !item.explanation.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allMistakes, categoryFilter, searchQuery]);

  return (
    <div
      dir="rtl"
      className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 text-end"
    >
      {/* Page Header & Two Sub-Tabs */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Link href="/" className="hover:text-sky-600 font-bold">
              داشبورد اصلی
            </Link>
            <span>/</span>
            <Link
              href="/workshop/writing"
              className="hover:text-sky-600 font-bold"
            >
              فضای تمرین (Workshop)
            </Link>
            <span>/</span>
            <span className="font-bold text-[#1e3c72] dark:text-sky-400">
              دفتر خطاها (Anki SRS)
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            📓 My Mistakes / دفتر خطاها (سیستم مرور هوشمند Anki SRS)
          </h1>
          <p className="text-xs text-slate-500">
            متصل به جدول <code className="font-mono text-sky-600">user_mistakes</code> در Supabase بر اساس الگوریتم تکرار فاصله‌دار (<code className="font-mono">next_review_at &lt;= now()</code>)
          </p>
        </div>

        {/* Sub-Tabs Switcher */}
        <div
          role="tablist"
          aria-label="Mistakes Notebook Sub-Tabs"
          className="inline-flex p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 gap-1 self-start md:self-center"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "review"}
            onClick={() => setActiveTab("review")}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold transition flex items-center gap-2 cursor-pointer ${
              activeTab === "review"
                ? "bg-[#1e3c72] text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
            }`}
          >
            <span>🔁 مرور (Review Mode)</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] bg-rose-500 text-white font-black">
              {dueMistakes.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "manage"}
            onClick={() => setActiveTab("manage")}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold transition flex items-center gap-2 cursor-pointer ${
              activeTab === "manage"
                ? "bg-[#1e3c72] text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
            }`}
          >
            <span>🗂️ مدیریت و افزودن دستی (Manage &amp; Add)</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold">
              {allMistakes.length}
            </span>
          </button>
        </div>
      </div>

      {statusToast && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center justify-between">
          <span>{statusToast}</span>
          <button
            type="button"
            onClick={() => setStatusToast(null)}
            className="font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* ===================================================================
          TAB 1: 🔁 مرور (Review Mode — Anki Spaced Repetition)
      =================================================================== */}
      {activeTab === "review" && (
        <section className="max-w-2xl mx-auto py-2">
          {isLoading ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
              در حال دریافت کارت‌های موعد مرور امروز از Supabase...
            </div>
          ) : !currentDueCard ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-emerald-300 dark:border-emerald-800 p-10 text-center space-y-4 shadow-md">
              <div className="text-4xl">🎉</div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                تبریک! تمام خطاهای موعد مرور امروز را کامل کردید
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-md mx-auto">
                هیچ کارتی با شرط{" "}
                <code className="font-mono">next_review_at &lt;= now()</code>{" "}
                باقی نمانده است. می‌توانید همه کارت‌ها را برای تمرین مجدد بارگذاری کنید یا خطای جدیدی اضافه نمایید.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setDueMistakes(allMistakes);
                    setCurrentCardIdx(0);
                    setIsAnswerRevealed(false);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#1e3c72] hover:bg-[#162d57] text-white text-xs font-extrabold transition cursor-pointer"
                >
                  🔄 مرور مجدد همه کارت‌ها ({allMistakes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("manage")}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold transition cursor-pointer"
                >
                  ＋ افزودن خطای جدید
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
              {/* Flashcard Top Bar */}
              <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-extrabold border ${getCategoryBadgeStyle(
                    currentDueCard.category
                  )}`}
                >
                  دسته‌بندی: {currentDueCard.category}
                </span>

                <span className="text-xs font-bold text-slate-500">
                  کارت‌های باقی‌مانده امروز: {dueMistakes.length}
                </span>
              </div>

              <div className="p-6 sm:p-8 space-y-6">
                {/* Front of Flashcard: Wrong Phrase (wrong_text) */}
                <div className="p-6 rounded-2xl bg-rose-50/60 dark:bg-rose-950/30 border-2 border-rose-200 dark:border-rose-800/80 text-center space-y-2.5">
                  <span className="text-xs font-extrabold text-rose-600 dark:text-rose-400 block">
                    ❌ عبارت یا جمله دارای خطا (شکل درست آن را به خاطر بیاورید):
                  </span>
                  <p
                    dir="ltr"
                    className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white line-through decoration-rose-500 leading-relaxed"
                  >
                    {currentDueCard.wrong_text}
                  </p>
                </div>

                {/* Reveal Answer Button OR Back of Flashcard + 4 SRS Rating Buttons */}
                {!isAnswerRevealed ? (
                  <button
                    type="button"
                    onClick={() => setIsAnswerRevealed(true)}
                    className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#1e3c72] to-[#2a5298] hover:opacity-95 text-white font-extrabold text-sm shadow-md transition cursor-pointer"
                  >
                    👁️ نمایش پاسخ (Reveal Answer)
                  </button>
                ) : (
                  <div className="space-y-6 animate-fadeIn">
                    {/* Unhidden Correct Form & Explanation */}
                    <div className="p-6 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border-2 border-emerald-300 dark:border-emerald-800 space-y-3">
                      <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                        ✅ شکل صحیح (Correct Form):
                      </div>
                      <p
                        dir="ltr"
                        className="text-lg sm:text-xl font-extrabold text-emerald-950 dark:text-emerald-200 text-start leading-relaxed"
                      >
                        {currentDueCard.correct_text}
                      </p>

                      {currentDueCard.explanation && (
                        <div className="pt-3 border-t border-emerald-200/80 dark:border-emerald-800/80 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                          <strong className="text-emerald-800 dark:text-emerald-300">
                            💡 توضیح و قانون آموزشی:{" "}
                          </strong>
                          {currentDueCard.explanation}
                        </div>
                      )}
                    </div>

                    {/* 4 SRS Rating Buttons */}
                    <div className="space-y-2">
                      <span className="text-xs font-bold text-slate-500 block text-center">
                        چقدر یادآوری این نکته برایتان آسان بود؟ (زمان مرور بعدی در Supabase ثبت می‌شود)
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <button
                          type="button"
                          disabled={isUpdatingSRS}
                          onClick={() => handleRateFlashcard("again")}
                          className="p-3 rounded-xl bg-rose-100 hover:bg-rose-600 text-rose-900 hover:text-white border border-rose-300 font-extrabold text-xs transition flex flex-col items-center gap-1 cursor-pointer"
                        >
                          <span>دوباره (Again)</span>
                          <span className="text-[10px] opacity-80 font-mono">
                            10m
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={isUpdatingSRS}
                          onClick={() => handleRateFlashcard("hard")}
                          className="p-3 rounded-xl bg-amber-100 hover:bg-amber-500 text-amber-900 hover:text-slate-950 border border-amber-300 font-extrabold text-xs transition flex flex-col items-center gap-1 cursor-pointer"
                        >
                          <span>سخت (Hard)</span>
                          <span className="text-[10px] opacity-80 font-mono">
                            1d
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={isUpdatingSRS}
                          onClick={() => handleRateFlashcard("good")}
                          className="p-3 rounded-xl bg-sky-100 hover:bg-sky-600 text-sky-900 hover:text-white border border-sky-300 font-extrabold text-xs transition flex flex-col items-center gap-1 cursor-pointer"
                        >
                          <span>خوب (Good)</span>
                          <span className="text-[10px] opacity-80 font-mono">
                            3d
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={isUpdatingSRS}
                          onClick={() => handleRateFlashcard("easy")}
                          className="p-3 rounded-xl bg-emerald-100 hover:bg-emerald-600 text-emerald-900 hover:text-white border border-emerald-300 font-extrabold text-xs transition flex flex-col items-center gap-1 cursor-pointer"
                        >
                          <span>آسان (Easy)</span>
                          <span className="text-[10px] opacity-80 font-mono">
                            7d
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ===================================================================
          TAB 2: 🗂️ مدیریت و افزودن دستی (Manage & Add)
      =================================================================== */}
      {activeTab === "manage" && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Manual Add Mistake Form */}
          <form
            onSubmit={handleAddMistake}
            className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-4"
          >
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                ＋ افزودن دستی خطای جدید
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                ثبت مستقیم در جدول <code className="font-mono">user_mistakes</code> برای مرور در فلش‌کارت‌ها
              </p>
            </div>

            <div>
              <label
                htmlFor="wrong-form-input"
                className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1.5"
              >
                شکل اشتباه (Wrong Form):
              </label>
              <input
                id="wrong-form-input"
                type="text"
                dir="ltr"
                required
                value={wrongInput}
                onChange={(e) => setWrongInput(e.target.value)}
                placeholder="e.g. I am agree with you / Je suis d'accord avec toi que..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm text-start outline-none focus:border-[#1e3c72]"
              />
            </div>

            <div>
              <label
                htmlFor="correct-form-input"
                className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1.5"
              >
                شکل صحیح (Correct Form):
              </label>
              <input
                id="correct-form-input"
                type="text"
                dir="ltr"
                required
                value={correctInput}
                onChange={(e) => setCorrectInput(e.target.value)}
                placeholder="e.g. I agree with you"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm text-start outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label
                htmlFor="mistake-category-select"
                className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1.5"
              >
                دسته‌بندی خطا (Category):
              </label>
              <select
                id="mistake-category-select"
                value={categoryInput}
                onChange={(e) => setCategoryInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-semibold outline-none"
              >
                <option value="Grammar">Grammar (گرامر و ساختار جمله)</option>
                <option value="Spelling">Spelling (املا و دیکته)</option>
                <option value="Vocabulary">Vocabulary (واژگان و هم‌آیی)</option>
                <option value="Punctuation">Punctuation (علائم نگارشی)</option>
                <option value="Tone">Tone / Register (لحن رسمی/غیررسمی)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="mistake-explanation-input"
                className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1.5"
              >
                توضیح و نکته آموزشی (Explanation):
              </label>
              <textarea
                id="mistake-explanation-input"
                value={explanationInput}
                onChange={(e) => setExplanationInput(e.target.value)}
                placeholder="توضیح فارسی درباره علت خطا یا قانون گرامری..."
                className="w-full h-24 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm outline-none resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmittingNew}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-400 text-white font-extrabold text-xs sm:text-sm shadow-sm transition cursor-pointer"
            >
              {isSubmittingNew
                ? "در حال ذخیره در Supabase..."
                : "💾 ذخیره در دفتر خطاها (Add to Notebook)"}
            </button>
          </form>

          {/* Searchable List of All Saved Mistakes with Delete Options */}
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                🗂️ لیست همه خطاهای ذخیره‌شده ({filteredAllMistakes.length})
              </h2>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold"
                >
                  <option value="ALL">همه دسته‌ها</option>
                  <option value="Grammar">Grammar</option>
                  <option value="Spelling">Spelling</option>
                  <option value="Vocabulary">Vocabulary</option>
                  <option value="Punctuation">Punctuation</option>
                  <option value="Tone">Tone</option>
                </select>

                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="جستجو در خطاها و توضیحات..."
                  className="px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs outline-none"
                />
              </div>
            </div>

            {filteredAllMistakes.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                هیچ موردی با عبارت جستجوشده یافت نشد.
              </div>
            ) : (
              <div className="space-y-3 max-h-[560px] overflow-y-auto ps-1">
                {filteredAllMistakes.map((item, idx) => {
                  const isDueNow =
                    !item.next_review_at ||
                    new Date(item.next_review_at).getTime() <= Date.now();
                  return (
                    <div
                      key={item.id || idx}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getCategoryBadgeStyle(
                              item.category
                            )}`}
                          >
                            {item.category}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              isDueNow
                                ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                                : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                            }`}
                          >
                            {isDueNow
                              ? "⏰ موعد مرور: اکنون"
                              : `📅 مرور بعدی: ${new Date(
                                  item.next_review_at!
                                ).toLocaleDateString("fa-IR")}`}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteMistake(item.id)}
                          className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-600 text-rose-700 hover:text-white text-xs font-bold transition cursor-pointer"
                        >
                          🗑️ حذف
                        </button>
                      </div>

                      <div
                        dir="ltr"
                        className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-start text-xs sm:text-sm font-mono flex flex-wrap items-center gap-2"
                      >
                        <span className="line-through text-rose-600">
                          {item.wrong_text}
                        </span>
                        <span className="text-slate-400">→</span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          {item.correct_text}
                        </span>
                      </div>

                      {item.explanation && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {item.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

