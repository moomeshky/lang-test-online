"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePlatform } from "@/components/PlatformContext";
import { playNaturalSpeech } from "@/lib/ttsClient";

export default function VocabularyFlashcardsPage() {
  const {
    activeExam,
    activeLanguage,
    savedVocab,
    addVocabItem,
    removeVocabItem,
  } = usePlatform();

  const isFrench =
    activeLanguage === "fr" || activeExam === "TCF" || activeExam === "TEF";

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [newWord, setNewWord] = useState("");
  const [newTranslation, setNewTranslation] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const filteredVocab = savedVocab.filter((item) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      item.text.toLowerCase().includes(q) || item.translation.includes(q)
    );
  });

  const activeCard =
    filteredVocab[currentIndex] || filteredVocab[0] || null;

  const speakWord = (text: string) => {
    const voice = isFrench ? "fr-CA-JeanNeural" : "en-CA-LiamNeural";
    playNaturalSpeech(text, { voice, rate: "-5%" });
  };

  const handleAddWord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWord.trim()) return;
    addVocabItem(
      newWord.trim(),
      newTranslation.trim() || "معنی فارسی هنوز ثبت نشده است"
    );
    setNewWord("");
    setNewTranslation("");
  };

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500">
          <Link
            href="/dashboard"
            className="font-bold hover:text-[#1e3c72] dark:hover:text-sky-400"
          >
            ← Dashboard (داشبورد)
          </Link>
          <span>/</span>
          <span className="font-extrabold text-slate-900 dark:text-white">
            Saved Vocabulary Flashcards (جعبه لایتنر و فلش‌کارت لغات)
          </span>
        </div>

        <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
          📚 {savedVocab.length} Saved Words (ذخیره شده با نوار ابزار)
        </span>
      </div>

      {/* Interactive Flashcard Deck */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm flex flex-col justify-between space-y-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              Interactive Flashcard Deck
            </span>
            <span dir="rtl" className="text-xs font-bold text-slate-500">
              روی کارت کلیک کنید تا ترجمه فارسی نمایش داده شود
            </span>
          </div>

          {activeCard ? (
            <div
              onClick={() => setIsFlipped((prev) => !prev)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setIsFlipped((prev) => !prev);
                }
              }}
              className="min-h-[220px] rounded-2xl bg-gradient-to-br from-slate-900 via-[#1e3c72] to-indigo-950 text-white p-8 flex flex-col items-center justify-center text-center cursor-pointer shadow-lg hover:scale-[1.01] transition-all select-none"
            >
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-white/15 text-sky-200 mb-3">
                {isFlipped ? "Persian Meaning (معنی فارسی)" : `${activeCard.exam} Vocabulary`}
              </span>
              <div
                dir={isFlipped ? "rtl" : "ltr"}
                className="text-2xl sm:text-3xl font-black tracking-tight"
              >
                {isFlipped ? activeCard.translation : activeCard.text}
              </div>
              <p
                dir={isFlipped ? "ltr" : "rtl"}
                className="text-xs text-sky-200/80 mt-4"
              >
                {isFlipped
                  ? `Word: ${activeCard.text}`
                  : "برای مشاهده ترجمه کلیک کنید"}
              </p>
            </div>
          ) : (
            <div className="min-h-[220px] rounded-2xl bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-sm text-slate-500">
              No saved words match your filter. Highlight any text on the
              platform or add a word on the right!
            </div>
          )}

          {activeCard && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div dir="ltr" className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsFlipped(false);
                    setCurrentIndex((prev) =>
                      prev > 0 ? prev - 1 : filteredVocab.length - 1
                    );
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition cursor-pointer"
                >
                  ← Previous
                </button>
                <span dir="ltr" className="text-xs font-bold text-slate-500 dark:text-slate-300 px-2 font-mono">
                  {(currentIndex % filteredVocab.length) + 1} / {filteredVocab.length}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIsFlipped(false);
                    setCurrentIndex(
                      (prev) => (prev + 1) % filteredVocab.length
                    );
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition cursor-pointer"
                >
                  Next →
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => speakWord(activeCard.text)}
                  className="px-3.5 py-2 rounded-xl bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 text-xs font-extrabold hover:bg-sky-200 transition cursor-pointer"
                >
                  🔊 Pronounce
                </button>
                <button
                  type="button"
                  onClick={() => setIsFlipped((prev) => !prev)}
                  className="px-3.5 py-2 rounded-xl bg-[#1e3c72] text-white text-xs font-extrabold cursor-pointer"
                >
                  🔄 Flip Card
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Add Word Manually Form */}
        <form
          onSubmit={handleAddWord}
          dir="rtl"
          className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4 text-end"
        >
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            ➕ افزودن دستی لغت جدید به فلش‌کارت
          </h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            علاوه بر هایلایت کردن کلمات در صفحات آزمون و زدن دکمه{" "}
            <strong dir="ltr" className="font-en">+ Vocab</strong> روی نوار ابزار شناور، می‌توانید از این فرم
            نیز لغات جدید اضافه کنید.
          </p>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              لغت یا اصطلاح (<span dir="ltr" className="font-en">English</span>)
            </label>
            <input
              type="text"
              dir="ltr"
              value={newWord}
              onChange={(e) => setNewWord(e.target.value)}
              placeholder="e.g. ubiquitous"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-start"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              معنی و توضیح فارسی
            </label>
            <input
              type="text"
              dir="rtl"
              value={newTranslation}
              onChange={(e) => setNewTranslation(e.target.value)}
              placeholder="مثلاً: همه‌جاحاضر"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-end"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs sm:text-sm transition cursor-pointer"
          >
            ذخیره در بانک لغات
          </button>
        </form>
      </div>

      {/* Full Saved Words List */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            All Saved Vocabulary ({filteredVocab.length})
          </h3>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search saved vocabulary..."
            className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:w-72"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredVocab.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-2"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span dir="ltr" className="font-extrabold text-sm text-slate-900 dark:text-white">
                    {item.text}
                  </span>
                  <button
                    type="button"
                    onClick={() => speakWord(item.text)}
                    className="text-xs text-sky-600 hover:text-sky-500 cursor-pointer"
                    title="Pronounce"
                  >
                    🔊
                  </button>
                </div>
                <div
                  dir="rtl"
                  className="text-xs font-bold text-emerald-700 dark:text-emerald-300 mt-1 text-end"
                >
                  {item.translation}
                </div>
              </div>
              <button
                type="button"
                onClick={() => removeVocabItem(item.id)}
                className="text-xs font-bold text-rose-500 hover:text-rose-700 cursor-pointer"
                title="Remove word"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
