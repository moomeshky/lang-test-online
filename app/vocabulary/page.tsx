"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePlatform, type ExamType } from "@/components/PlatformContext";
import { playNaturalSpeech } from "@/lib/ttsClient";
import {
  loadSavedStudyVocab,
  removeStudyVocabItem,
  saveStudyVocabItem,
  type SavedStudyVocabItem,
} from "@/lib/studyVocabStore";
import { getVisibleExamConfigs, isExamTypeVisible } from "@/lib/examConfig";
import { examKeyFromType } from "@/lib/questionsRepo";
import { EXAM_ROOT_HUBS } from "@/components/TopNav";

interface UnifiedVocabEntry {
  id: string;
  platformId?: string;
  studyId?: string;
  text: string;
  translation: string;
  exam: string;
  contextSentence?: string;
  synonyms?: string[];
  grammarNote?: string;
  taskCode?: string;
}

function normalizeExamLabel(raw: string): ExamType {
  const low = (raw || "").toLowerCase();
  if (low.includes("pte")) return "PTE Core";
  if (low.includes("tcf")) return "TCF";
  if (low.includes("tef")) return "TEF";
  return "CELPIP";
}

export default function VocabularyFlashcardsPage() {
  const {
    activeExam,
    savedVocab,
    addVocabItem,
    removeVocabItem,
  } = usePlatform();

  const visibleExams = getVisibleExamConfigs();
  const [studyItems, setStudyItems] = useState<SavedStudyVocabItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [newWord, setNewWord] = useState("");
  const [newTranslation, setNewTranslation] = useState("");
  const [newContext, setNewContext] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [examFilter, setExamFilter] = useState<string>("ALL");

  useEffect(() => {
    const sync = () => setStudyItems(loadSavedStudyVocab());
    sync();
    window.addEventListener("study-vocab-updated", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("study-vocab-updated", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);

  // Merge rich studyVocabStore items with PlatformContext savedVocab, hiding disabled exams
  const mergedVocab = useMemo<UnifiedVocabEntry[]>(() => {
    const map = new Map<string, UnifiedVocabEntry>();

    for (const st of studyItems) {
      const exType = normalizeExamLabel(st.exam);
      if (!isExamTypeVisible(exType)) continue;
      const key = st.text.trim().toLowerCase();
      if (!key) continue;
      map.set(key, {
        id: st.id,
        studyId: st.id,
        text: st.text,
        translation: st.translation,
        exam: exType,
        contextSentence: st.contextSentence || undefined,
        synonyms: st.synonyms && st.synonyms.length > 0 ? st.synonyms : undefined,
        grammarNote: st.grammarNote || undefined,
        taskCode: st.taskCode || undefined,
      });
    }

    for (const pv of savedVocab) {
      const exType = normalizeExamLabel(pv.exam);
      if (!isExamTypeVisible(exType)) continue;
      const key = pv.text.trim().toLowerCase();
      if (!key) continue;
      const existing = map.get(key);
      if (existing) {
        existing.platformId = pv.id;
        if (!existing.translation && pv.translation) {
          existing.translation = pv.translation;
        }
      } else {
        map.set(key, {
          id: pv.id,
          platformId: pv.id,
          text: pv.text,
          translation: pv.translation,
          exam: exType,
        });
      }
    }

    return Array.from(map.values());
  }, [studyItems, savedVocab]);

  const filteredVocab = useMemo(() => {
    return mergedVocab.filter((item) => {
      if (examFilter !== "ALL" && item.exam !== examFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        item.text.toLowerCase().includes(q) ||
        item.translation.toLowerCase().includes(q) ||
        (item.contextSentence || "").toLowerCase().includes(q) ||
        (item.synonyms || []).some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [mergedVocab, examFilter, searchQuery]);

  const safeIdx =
    filteredVocab.length > 0 ? currentIndex % filteredVocab.length : 0;
  const activeCard = filteredVocab[safeIdx] || null;

  const speakWord = (text: string, examLabel?: string) => {
    const isFr = examLabel === "TCF" || examLabel === "TEF";
    const voice = isFr ? "fr-CA-JeanNeural" : "en-CA-LiamNeural";
    playNaturalSpeech(text, { voice, rate: "-5%" });
  };

  const handleAddWord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWord.trim()) return;
    const translation = newTranslation.trim() || "ترجمه فارسی ثبت‌شده";
    const targetExam = isExamTypeVisible(activeExam) ? activeExam : "CELPIP";
    addVocabItem(newWord.trim(), translation);
    saveStudyVocabItem({
      text: newWord.trim(),
      translation,
      contextSentence: newContext.trim(),
      exam: targetExam,
      taskCode: "manual",
      mode: "practice",
    });
    setNewWord("");
    setNewTranslation("");
    setNewContext("");
  };

  const handleRemoveEntry = (entry: UnifiedVocabEntry) => {
    if (entry.platformId) removeVocabItem(entry.platformId);
    removeStudyVocabItem(entry.studyId || entry.text);
    setStudyItems(loadSavedStudyVocab());
  };

  const examHubHref = EXAM_ROOT_HUBS[examKeyFromType(activeExam)] ?? "/practice/celpip";

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-text-muted">
          <Link
            href={examHubHref}
            className="font-bold hover:text-primary transition"
          >
            → بازگشت به داشبورد
          </Link>
          <span>/</span>
          <span className="font-extrabold text-text-main">
            بانک لغات، مترادف‌ها و فلش‌کارت هوشمند
          </span>
        </div>

        <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
          📚 {mergedVocab.length} لغت و عبارت ذخیره‌شده
        </span>
      </div>

      {/* Interactive Flashcard Deck + Manual Add Form */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-3xl bg-card border border-card-border p-6 sm:p-8 shadow-sm flex flex-col justify-between space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-amber-600 dark:text-amber-400">
              🗂️ مرور فلش‌کارت (Leitner Flashcards)
            </span>
            <span className="text-xs font-bold text-text-muted">
              روی کارت کلیک کنید تا ترجمه، مترادف‌ها و نکته گرامری نمایش داده شود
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
              className="min-h-[240px] rounded-2xl bg-gradient-to-br from-slate-900 via-[#1e3c72] to-indigo-950 text-white p-7 sm:p-8 flex flex-col items-center justify-center text-center cursor-pointer shadow-lg hover:scale-[1.005] transition-all select-none space-y-3"
            >
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-white/15 text-sky-200 font-en">
                  {activeCard.exam}
                </span>
                {activeCard.taskCode && activeCard.taskCode !== "manual" && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-amber-400/20 text-amber-200">
                    {activeCard.taskCode}
                  </span>
                )}
              </div>

              {!isFlipped ? (
                <>
                  <div
                    dir="ltr"
                    className="text-2xl sm:text-3xl font-black tracking-tight font-en"
                  >
                    {activeCard.text}
                  </div>
                  {activeCard.contextSentence && (
                    <p
                      dir="ltr"
                      className="text-xs sm:text-sm text-sky-100/90 italic max-w-xl leading-relaxed font-en bg-white/5 px-3.5 py-2 rounded-xl border border-white/10"
                    >
                      &ldquo;{activeCard.contextSentence}&rdquo;
                    </p>
                  )}
                  <p className="text-[11px] text-sky-200/75 pt-1">
                    برای مشاهده معنی فارسی، مترادف‌ها و نکته کاربردی کلیک کنید
                  </p>
                </>
              ) : (
                <>
                  <div
                    dir="rtl"
                    className="text-xl sm:text-2xl font-black tracking-tight text-emerald-300"
                  >
                    {activeCard.translation}
                  </div>
                  <div dir="ltr" className="text-xs font-bold text-white/85 font-en">
                    {activeCard.text}
                  </div>
                  {activeCard.synonyms && activeCard.synonyms.length > 0 && (
                    <div dir="ltr" className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                      {activeCard.synonyms.map((syn, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-0.5 rounded-full bg-white/15 text-sky-100 text-[11px] font-semibold font-en"
                        >
                          ≈ {syn}
                        </span>
                      ))}
                    </div>
                  )}
                  {activeCard.grammarNote && (
                    <p
                      dir="rtl"
                      className="text-xs text-amber-100/95 max-w-xl leading-relaxed bg-white/10 px-3.5 py-2 rounded-xl"
                    >
                      💡 {activeCard.grammarNote}
                    </p>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="min-h-[240px] rounded-2xl bg-surface border border-dashed border-card-border flex items-center justify-center p-6 text-center text-xs sm:text-sm text-text-muted leading-relaxed">
              لغتی با این فیلتر یافت نشد. در حالت «تمرین آزاد» هر کلمه یا عبارت را داخل متن سوالات انتخاب کنید تا با ترجمه متنی و مترادف‌های آزمون اینجا ذخیره شود!
            </div>
          )}

          {activeCard && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsFlipped(false);
                    setCurrentIndex((prev) =>
                      prev > 0 ? prev - 1 : filteredVocab.length - 1
                    );
                  }}
                  className="px-3.5 py-2 rounded-xl bg-surface border border-card-border text-xs font-bold text-text-main hover:bg-surface/80 transition cursor-pointer"
                >
                  → قبلی
                </button>
                <span dir="ltr" className="text-xs font-bold font-mono text-text-muted px-2">
                  {safeIdx + 1} / {filteredVocab.length}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIsFlipped(false);
                    setCurrentIndex((prev) => (prev + 1) % filteredVocab.length);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-surface border border-card-border text-xs font-bold text-text-main hover:bg-surface/80 transition cursor-pointer"
                >
                  بعدی ←
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => speakWord(activeCard.text, activeCard.exam)}
                  className="px-3.5 py-2 rounded-xl bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/25 text-xs font-extrabold hover:bg-sky-500/25 transition cursor-pointer"
                >
                  🔊 تلفظ صوتی
                </button>
                <button
                  type="button"
                  onClick={() => setIsFlipped((prev) => !prev)}
                  className="px-3.5 py-2 rounded-xl bg-primary text-white text-xs font-extrabold cursor-pointer"
                >
                  🔄 برگرداندن کارت
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Add Word Manually Form */}
        <form
          onSubmit={handleAddWord}
          className="rounded-3xl bg-card border border-card-border p-6 shadow-sm space-y-4"
        >
          <h2 className="text-base font-extrabold text-text-main">
            ➕ افزودن دستی لغت جدید
          </h2>
          <p className="text-xs text-text-muted leading-relaxed">
            علاوه بر انتخاب کلمات در متن تمرین‌ها با نوار ابزار هوشمند، می‌توانید لغات و اصطلاحات مهم آزمون را دستی هم ثبت کنید.
          </p>

          <div>
            <label className="block text-xs font-bold text-text-main mb-1">
              لغت یا اصطلاح انگلیسی (Word / Phrase)
            </label>
            <input
              type="text"
              dir="ltr"
              value={newWord}
              onChange={(e) => setNewWord(e.target.value)}
              placeholder="e.g. ubiquitous / mitigate"
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-card-border text-xs sm:text-sm text-start font-en"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-text-main mb-1">
              معنی و توضیح فارسی
            </label>
            <input
              type="text"
              dir="rtl"
              value={newTranslation}
              onChange={(e) => setNewTranslation(e.target.value)}
              placeholder="مثلاً: فراگیر / کاهش دادن شدت مشکل"
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-card-border text-xs sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-text-main mb-1">
              جمله نمونه در متن (اختیاری)
            </label>
            <input
              type="text"
              dir="ltr"
              value={newContext}
              onChange={(e) => setNewContext(e.target.value)}
              placeholder="e.g. Strict policies help mitigate noise pollution."
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-card-border text-xs text-start font-en"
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

      {/* Full Saved Words List with Context Sentences & Synonyms */}
      <section className="rounded-3xl bg-card border border-card-border p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-extrabold text-text-main">
              فهرست کامل لغات ذخیره‌شده ({filteredVocab.length})
            </h3>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-surface border border-card-border text-xs">
              <button
                type="button"
                onClick={() => setExamFilter("ALL")}
                className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition ${
                  examFilter === "ALL"
                    ? "bg-primary text-white"
                    : "text-text-muted hover:text-text-main"
                }`}
              >
                همه
              </button>
              {visibleExams.map((cfg) => (
                <button
                  key={cfg.slug}
                  type="button"
                  onClick={() => setExamFilter(cfg.examType)}
                  className={`px-2.5 py-1 rounded-lg font-bold font-en cursor-pointer transition ${
                    examFilter === cfg.examType
                      ? "bg-primary text-white"
                      : "text-text-muted hover:text-text-main"
                  }`}
                >
                  {cfg.label}
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجوی لغت، معنی یا مترادف..."
            className="px-3.5 py-2 rounded-xl bg-surface border border-card-border text-xs sm:w-72"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredVocab.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-2xl bg-surface/70 border border-card-border flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      dir="ltr"
                      className="font-extrabold text-sm text-text-main font-en truncate"
                    >
                      {item.text}
                    </span>
                    <button
                      type="button"
                      onClick={() => speakWord(item.text, item.exam)}
                      className="text-xs text-sky-600 hover:text-sky-500 cursor-pointer shrink-0"
                      title="تلفظ"
                    >
                      🔊
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      dir="ltr"
                      className="px-2 py-0.5 rounded-md bg-card border border-card-border text-[10px] font-bold font-en text-text-muted"
                    >
                      {item.exam}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveEntry(item)}
                      className="text-xs font-bold text-rose-500 hover:text-rose-700 cursor-pointer px-1"
                      title="حذف لغت"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  {item.translation}
                </div>

                {item.synonyms && item.synonyms.length > 0 && (
                  <div dir="ltr" className="flex flex-wrap gap-1 pt-0.5">
                    {item.synonyms.slice(0, 4).map((syn, sIdx) => (
                      <span
                        key={sIdx}
                        className="px-2 py-0.5 rounded-md bg-sky-500/10 border border-sky-500/20 text-[10px] font-semibold font-en text-sky-700 dark:text-sky-300"
                      >
                        ≈ {syn}
                      </span>
                    ))}
                  </div>
                )}

                {item.contextSentence && (
                  <p
                    dir="ltr"
                    className="text-[11px] text-text-muted italic leading-relaxed font-en border-s-2 border-primary/40 ps-2 line-clamp-2"
                  >
                    &ldquo;{item.contextSentence}&rdquo;
                  </p>
                )}

                {item.grammarNote && (
                  <p className="text-[11px] text-text-muted leading-relaxed bg-card/80 p-2 rounded-lg border border-card-border">
                    💡 {item.grammarNote}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
