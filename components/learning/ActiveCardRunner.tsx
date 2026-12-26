"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  getDailyStreak,
  getDueCards,
  getMasteryStats,
  loadSrsMap,
  recordReview,
  type LearningCard,
  type LearningExam,
  type LearningModuleId,
  type SrsRating,
} from "@/lib/learningHub/srs";

interface ActiveCardRunnerProps {
  titleFa: string;
  subtitleFa: string;
  icon: string;
  exam: LearningExam;
  moduleId?: LearningModuleId; // omit for mixed "Today's Due Queue"
  cards: LearningCard[];
  initialMode?: "srs" | "all";
  onCompleteSession?: () => void;
}

interface ShuffledOption {
  text: string;
  isCorrect: boolean;
}

function deterministicShuffleOptions(card: LearningCard): ShuffledOption[] {
  const base: ShuffledOption[] = card.options.map((text, idx) => ({
    text,
    isCorrect: idx === card.correctIndex,
  }));
  // Deterministic Fisher-Yates seeded by card.id so correct option is evenly distributed across A..D
  let hash = 2166136261;
  for (let i = 0; i < card.id.length; i++) {
    hash ^= card.id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const out = [...base];
  for (let i = out.length - 1; i > 0; i--) {
    hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
    const j = Math.abs(hash) % (i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

const TR_CACHE_KEY = "lang_learning_hub_tr_cache_v2";
const OPT_FB_CACHE_KEY = "lang_learning_hub_opt_fb_cache_v1";
const trMemoryCache = new Map<string, string>();
const optFbMemoryCache = new Map<string, string>();

function isBogusStubTranslation(fa: string): boolean {
  return (
    !fa ||
    fa.includes("عبارت متنی در بافت جمله آزمون") ||
    fa.includes("اتصال کلید OpenRouter") ||
    fa.includes("خطا در دریافت ترجمه")
  );
}

function readCachedTranslation(cardId: string): string | null {
  if (trMemoryCache.has(cardId)) return trMemoryCache.get(cardId)!;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(TR_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, string>;
    if (
      parsed &&
      typeof parsed[cardId] === "string" &&
      !isBogusStubTranslation(parsed[cardId].trim())
    ) {
      trMemoryCache.set(cardId, parsed[cardId].trim());
      return parsed[cardId].trim();
    }
  } catch {}
  return null;
}

function writeCachedTranslation(cardId: string, fa: string): void {
  const clean = fa.trim();
  if (isBogusStubTranslation(clean)) return;
  trMemoryCache.set(cardId, clean);
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(TR_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    parsed[cardId] = clean;
    window.localStorage.setItem(TR_CACHE_KEY, JSON.stringify(parsed));
  } catch {}
}

function readCachedOptionFeedback(cacheKey: string): string | null {
  if (optFbMemoryCache.has(cacheKey)) return optFbMemoryCache.get(cacheKey)!;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(OPT_FB_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, string>;
    if (parsed && typeof parsed[cacheKey] === "string" && parsed[cacheKey].trim()) {
      optFbMemoryCache.set(cacheKey, parsed[cacheKey].trim());
      return parsed[cacheKey].trim();
    }
  } catch {}
  return null;
}

function writeCachedOptionFeedback(cacheKey: string, fa: string): void {
  const clean = fa.trim();
  if (!clean) return;
  optFbMemoryCache.set(cacheKey, clean);
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(OPT_FB_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    parsed[cacheKey] = clean;
    window.localStorage.setItem(OPT_FB_CACHE_KEY, JSON.stringify(parsed));
  } catch {}
}

export default function ActiveCardRunner({
  titleFa,
  subtitleFa,
  icon,
  exam,
  moduleId,
  cards,
  initialMode = "srs",
  onCompleteSession,
}: ActiveCardRunnerProps) {
  const [mounted, setMounted] = useState(false);
  const [studyMode, setStudyMode] = useState<"srs" | "all">(initialMode);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [queue, setQueue] = useState<LearningCard[]>([]);
  const [cursor, setCursor] = useState(0);
  const [pickedIndex, setPickedIndex] = useState<number | null>(null);
  const [sessionReviewed, setSessionReviewed] = useState(0);
  const [sessionCorrect, setSessionCorrect] = useState(0);
  const [srsTick, setSrsTick] = useState(0);
  const [practiceTrFa, setPracticeTrFa] = useState<string>("");
  const [practiceTrLoading, setPracticeTrLoading] = useState(false);
  const [wrongOptionFa, setWrongOptionFa] = useState<string>("");
  const [wrongOptionLoading, setWrongOptionLoading] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const examCards = useMemo(
    () => cards.filter((c) => c.exam === exam),
    [cards, exam]
  );

  const categories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const c of examCards) {
      if (!seen.has(c.category)) {
        seen.add(c.category);
        list.push(c.category);
      }
    }
    return list;
  }, [examCards]);

  // Build study queue when mode, category, or exam changes
  useEffect(() => {
    if (!mounted) return;
    const base =
      selectedCategory === "all"
        ? examCards
        : examCards.filter((c) => c.category === selectedCategory);
    const nextQueue =
      studyMode === "srs" ? getDueCards(base, moduleId) : base;
    setQueue(nextQueue);
    setCursor(0);
    setPickedIndex(null);
    setSessionReviewed(0);
    setSessionCorrect(0);
  }, [mounted, examCards, selectedCategory, studyMode, moduleId]);

  const srsMap = useMemo(() => (mounted ? loadSrsMap() : {}), [mounted, srsTick]);
  const daily = useMemo(() => (mounted ? getDailyStreak() : { streak: 0, reviewedToday: 0, lastDate: "" }), [mounted, srsTick]);
  const stats = useMemo(() => {
    if (!mounted) return { total: examCards.length, reviewed: 0, mastered: 0, dueCount: examCards.length, percent: 0 };
    if (moduleId) return getMasteryStats(moduleId, examCards);
    const total = examCards.length;
    const dueCount = getDueCards(examCards).length;
    let masterySum = 0;
    let reviewed = 0;
    let mastered = 0;
    for (const c of examCards) {
      const st = srsMap[c.id];
      if (!st) continue;
      reviewed++;
      masterySum += st.mastery;
      if (st.box === 3 || st.mastery >= 85) mastered++;
    }
    return {
      total,
      reviewed,
      mastered,
      dueCount,
      percent: total ? Math.round(masterySum / total) : 0,
    };
  }, [mounted, moduleId, examCards, srsMap]);

  const currentCard = queue[cursor] || null;
  const shuffledOptions = useMemo(
    () => (currentCard ? deterministicShuffleOptions(currentCard) : []),
    [currentCard]
  );

  const hasAnswered = pickedIndex !== null;
  const isCorrectPick =
    hasAnswered && shuffledOptions[pickedIndex]?.isCorrect === true;
  const selectedOptionText =
    hasAnswered && pickedIndex !== null
      ? shuffledOptions[pickedIndex]?.text || ""
      : "";
  const correctOptionText =
    shuffledOptions.find((o) => o.isCorrect)?.text ||
    (currentCard ? currentCard.options[currentCard.correctIndex] : "") ||
    "";

  // Load or fetch cached Persian translation for practiceFixEn when feedback opens
  useEffect(() => {
    if (!hasAnswered || !currentCard) {
      setPracticeTrFa("");
      setPracticeTrLoading(false);
      return;
    }
    if (currentCard.practiceFixFa && currentCard.practiceFixFa.trim()) {
      setPracticeTrFa(currentCard.practiceFixFa.trim());
      setPracticeTrLoading(false);
      return;
    }
    const cached = readCachedTranslation(currentCard.id);
    if (cached) {
      setPracticeTrFa(cached);
      setPracticeTrLoading(false);
      return;
    }

    let cancelled = false;
    setPracticeTrFa("");
    setPracticeTrLoading(true);
    fetch("/api/ai/study-lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: currentCard.practiceFixEn.slice(0, 320),
        contextSentence: currentCard.practiceFixEn.slice(0, 450),
        exam: exam === "pte_core" ? "PTE Core" : "CELPIP",
        language: "en",
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const fa = String(data?.translation_fa || "").trim();
        if (fa && !isBogusStubTranslation(fa)) {
          writeCachedTranslation(currentCard.id, fa);
          setPracticeTrFa(fa);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setPracticeTrLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [hasAnswered, currentCard, exam]);

  // Load or fetch option-specific Persian feedback when the user picks a wrong distractor
  useEffect(() => {
    if (!hasAnswered || isCorrectPick || !currentCard || !selectedOptionText) {
      setWrongOptionFa("");
      setWrongOptionLoading(false);
      return;
    }

    const preAuthored = currentCard.optionFeedbackFa?.[selectedOptionText]?.trim();
    if (preAuthored) {
      setWrongOptionFa(preAuthored);
      setWrongOptionLoading(false);
      return;
    }

    const cacheKey = `${currentCard.id}::${selectedOptionText}`;
    const cached = readCachedOptionFeedback(cacheKey);
    if (cached) {
      setWrongOptionFa(cached);
      setWrongOptionLoading(false);
      return;
    }

    let cancelled = false;
    setWrongOptionFa("");
    setWrongOptionLoading(true);
    fetch("/api/ai/study-lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "distractor_explain",
        challengeEn: currentCard.challengeEn,
        selectedOption: selectedOptionText,
        correctOption: correctOptionText,
        whyFa: currentCard.whyFa,
        category: currentCard.category,
        exam: exam === "pte_core" ? "PTE Core" : "CELPIP",
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const fa = String(data?.explanation_fa || "").trim();
        if (fa) {
          writeCachedOptionFeedback(cacheKey, fa);
          setWrongOptionFa(fa);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setWrongOptionLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [hasAnswered, isCorrectPick, currentCard, selectedOptionText, correctOptionText, exam]);

  const handlePick = (idx: number) => {
    if (hasAnswered) return;
    setPickedIndex(idx);
    if (shuffledOptions[idx]?.isCorrect) {
      setSessionCorrect((n) => n + 1);
    }
  };

  const handleRate = (rating: SrsRating) => {
    if (!currentCard) return;
    recordReview(currentCard.id, currentCard.module, rating);
    setSrsTick((t) => t + 1);
    setSessionReviewed((n) => n + 1);
    setPickedIndex(null);
    setCursor((i) => i + 1);
  };

  const speakEnglish = (text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-CA";
      u.rate = 0.96;
      window.speechSynthesis.speak(u);
    } catch {}
  };

  if (exam === "pte_core" && examCards.length === 0) {
    return (
      <div dir="rtl" className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-5">
        <div className="rounded-2xl border border-card-border bg-card p-6 text-center space-y-3">
          <div className="text-3xl">✨</div>
          <h1 className="text-lg font-extrabold text-text-main">
            ماژول‌های کمک آموزشی اختصاصی PTE Core در حال تکمیل است
          </h1>
          <p className="text-sm text-text-muted leading-relaxed">
            در حال حاضر بخش <strong>بانک لغات و فلش‌کارت</strong> برای PTE Core فعال است و ماژول‌های
            تخصصی گرامر و کالوکیشن آن به زودی اضافه می‌شوند.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <Link
              href="/vocabulary"
              className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:opacity-95 transition"
            >
              رفتن به بانک لغات
            </Link>
            <Link
              href="/practice/pte-core"
              className="px-4 py-2 rounded-xl border border-card-border bg-surface text-text-main text-xs font-bold hover:bg-surface/80 transition"
            >
              بازگشت به تمرین‌های PTE Core
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const cardState = currentCard ? srsMap[currentCard.id] : undefined;
  const progressPct = queue.length > 0 ? Math.min(100, Math.round((cursor / queue.length) * 100)) : 100;

  return (
    <div dir="rtl" className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-5 min-w-0">
      {/* Header & Back link */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-xs text-text-muted">
            <Link href="/learn" className="hover:text-primary font-bold transition">
              ← مرکز کمک آموزشی
            </Link>
            <span>•</span>
            <span dir="ltr" className="font-en font-bold uppercase text-primary">
              CELPIP Active Learning
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-text-main flex items-center gap-2">
            <span>{icon}</span>
            <span>{titleFa}</span>
          </h1>
          <p className="text-xs sm:text-sm text-text-muted">{subtitleFa}</p>
        </div>

        {/* Compact Mastery + Streak */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="px-3 py-1.5 rounded-xl bg-surface border border-card-border text-center">
            <div className="text-[10px] text-text-muted font-bold">تسلط</div>
            <div className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
              {stats.percent}%
            </div>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-surface border border-card-border text-center">
            <div className="text-[10px] text-text-muted font-bold">استریک روزانه</div>
            <div className="text-sm font-extrabold text-amber-600 dark:text-amber-400">
              🔥 {daily.streak}
            </div>
          </div>
        </div>
      </div>

      {/* Mode Switch + Category Filter Pills */}
      <div className="rounded-2xl border border-card-border bg-card p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-surface border border-card-border">
            <button
              type="button"
              onClick={() => setStudyMode("srs")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                studyMode === "srs"
                  ? "bg-primary text-white shadow-2xs"
                  : "text-text-muted hover:text-text-main"
              }`}
            >
              مرور هوشمند ({stats.dueCount})
            </button>
            <button
              type="button"
              onClick={() => setStudyMode("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                studyMode === "all"
                  ? "bg-primary text-white shadow-2xs"
                  : "text-text-muted hover:text-text-main"
              }`}
            >
              همه کارت‌ها ({examCards.length})
            </button>
          </div>

          <div className="text-xs font-bold text-text-muted">
            {queue.length > 0 && cursor < queue.length
              ? `کارت ${cursor + 1} از ${queue.length}`
              : `${stats.mastered} از ${stats.total} کارت مسلط‌شده`}
          </div>
        </div>

        {categories.length > 1 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                selectedCategory === "all"
                  ? "bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white"
                  : "bg-surface text-text-muted border-card-border hover:text-text-main"
              }`}
            >
              همه موضوعات
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                dir="ltr"
                className={`px-2.5 py-1 rounded-lg text-[11px] font-en font-bold border transition cursor-pointer ${
                  selectedCategory === cat
                    ? "bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white"
                    : "bg-surface text-text-muted border-card-border hover:text-text-main"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {/* Session Progress Bar */}
        <div className="h-1.5 w-full rounded-full bg-surface overflow-hidden">
          <div
            className="h-full bg-gradient-to-l from-primary to-emerald-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Main Active Card OR Session Done */}
      {!currentCard ? (
        <div className="rounded-2xl border border-emerald-300/70 dark:border-emerald-800 bg-card p-6 sm:p-8 text-center space-y-4 shadow-xs">
          <div className="text-4xl">🎉</div>
          <h2 className="text-lg sm:text-xl font-extrabold text-text-main">
            {sessionReviewed > 0
              ? "آفرین! مرور این بخش کامل شد"
              : "همه کارت‌های این بخش برای امروز مرور شده‌اند!"}
          </h2>
          <p className="text-xs sm:text-sm text-text-muted">
            {sessionReviewed > 0
              ? `در این جلسه ${sessionReviewed} کارت مرور کردی (${sessionCorrect} پاسخ درست در تلاش اول). کارت‌ها بر اساس الگوریتم تکرار فاصله‌دار (۱، ۳ یا ۷ روز آینده) دوباره می‌آیند.`
              : "می‌توانی حالت «همه کارت‌ها» را انتخاب کنی تا دوباره تمرین کنی، یا به ماژول بعدی بروی."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setStudyMode("all");
                setCursor(0);
                setPickedIndex(null);
              }}
              className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:opacity-95 transition cursor-pointer"
            >
              تمرین دوباره همه کارت‌ها
            </button>
            {onCompleteSession ? (
              <button
                type="button"
                onClick={onCompleteSession}
                className="px-4 py-2 rounded-xl border border-card-border bg-surface text-text-main text-xs font-bold hover:bg-surface/80 transition cursor-pointer"
              >
                بازگشت به نمای کلی
              </button>
            ) : (
              <Link
                href="/learn"
                className="px-4 py-2 rounded-xl border border-card-border bg-surface text-text-main text-xs font-bold hover:bg-surface/80 transition"
              >
                بازگشت به مرکز یادگیری
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-card-border bg-card p-4 sm:p-6 space-y-5 shadow-xs min-w-0">
          {/* Card Meta Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                dir="ltr"
                className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-[11px] font-en font-extrabold"
              >
                {currentCard.category}
              </span>
              {currentCard.categoryFa && (
                <span className="px-2.5 py-1 rounded-lg bg-surface text-text-muted text-[11px] font-bold">
                  {currentCard.categoryFa}
                </span>
              )}
            </div>
            <span className="text-[11px] font-bold text-text-muted">
              {cardState ? `جعبه لایتنر ${cardState.box} از ۳` : "کارت جدید"}
            </span>
          </div>

          {/* Step 1: Challenge (Active Recall BEFORE explanation) */}
          <div className="space-y-3">
            <p className="text-sm font-bold text-text-main leading-relaxed">
              {currentCard.promptFa}
            </p>
            <div
              dir="ltr"
              data-selectable-study-text="true"
              data-study-unlocked="true"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 p-4 text-left font-en text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 leading-relaxed select-text"
            >
              {currentCard.challengeEn}
            </div>
          </div>

          {/* 4 Interactive Choice Cards (div[role=button] so users can select English words for smart toolbar) */}
          <div
            dir="ltr"
            data-selectable-study-text="true"
            data-study-unlocked="true"
            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
          >
            {shuffledOptions.map((opt, idx) => {
              const letter = ["A", "B", "C", "D"][idx];
              const isPicked = pickedIndex === idx;
              let btnStyle =
                "border-card-border bg-surface hover:border-primary/60 hover:bg-primary/5 text-text-main";

              if (hasAnswered) {
                if (opt.isCorrect) {
                  btnStyle =
                    "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 ring-1 ring-emerald-500";
                } else if (isPicked && !opt.isCorrect) {
                  btnStyle =
                    "border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200 ring-1 ring-rose-500";
                } else {
                  btnStyle = "border-card-border bg-surface/50 text-text-muted opacity-65";
                }
              }

              return (
                <div
                  key={idx}
                  role="button"
                  tabIndex={hasAnswered ? -1 : 0}
                  aria-disabled={hasAnswered}
                  onClick={() => {
                    const sel = typeof window !== "undefined" ? window.getSelection()?.toString().trim() : "";
                    if (sel && sel.length >= 2) return;
                    handlePick(idx);
                  }}
                  onKeyDown={(e) => {
                    if (hasAnswered) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handlePick(idx);
                    }
                  }}
                  className={`w-full text-left px-3.5 py-3 rounded-xl border text-sm font-en font-semibold transition flex items-start gap-2.5 select-text ${btnStyle} ${
                    hasAnswered ? "cursor-text" : "cursor-pointer"
                  }`}
                >
                  <span className="w-6 h-6 rounded-lg bg-card border border-card-border flex items-center justify-center text-xs font-black shrink-0 mt-0.5 select-none">
                    {letter}
                  </span>
                  <span className="leading-snug break-words min-w-0">{opt.text}</span>
                </div>
              );
            })}
          </div>

          {/* Step 2 & 3: Instant Feedback + Persian Trap + Practice/Fix + 3 SRS Buttons */}
          {hasAnswered && (
            <div className="space-y-4 pt-2 border-t border-card-border animate-in fade-in duration-200">
              {/* Verdict + Option-Specific Feedback */}
              <div
                className={`rounded-xl p-3.5 border space-y-2.5 ${
                  isCorrectPick
                    ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800"
                    : "bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800"
                }`}
              >
                <div
                  className={`text-xs font-extrabold ${
                    isCorrectPick
                      ? "text-emerald-700 dark:text-emerald-300"
                      : "text-rose-700 dark:text-rose-300"
                  }`}
                >
                  {isCorrectPick
                    ? "✅ عالی! دقیقاً درست انتخاب کردی"
                    : "❌ انتخاب شما نادرست بود — دلیل هر دو گزینه را ببین:"}
                </div>

                {!isCorrectPick && selectedOptionText && (wrongOptionLoading || wrongOptionFa) && (
                  <div className="rounded-lg bg-card/80 border border-rose-200 dark:border-rose-900/70 p-2.5 space-y-1">
                    <p className="text-xs sm:text-sm text-text-main leading-relaxed">
                      <span className="font-extrabold text-rose-700 dark:text-rose-300">
                        چرا «
                        <bdi dir="ltr" className="font-en font-bold">
                          {selectedOptionText}
                        </bdi>
                        » اشتباه است؟{" "}
                      </span>
                      {wrongOptionLoading ? (
                        <span className="text-text-muted italic">
                          در حال تحلیل دقیق گزینه انتخابی شما...
                        </span>
                      ) : (
                        <span>{wrongOptionFa}</span>
                      )}
                    </p>
                  </div>
                )}

                <p className="text-xs sm:text-sm text-text-main leading-relaxed">
                  <span className="font-extrabold text-emerald-700 dark:text-emerald-300">
                    چرا «
                    <bdi dir="ltr" className="font-en font-bold">
                      {isCorrectPick ? selectedOptionText : correctOptionText}
                    </bdi>
                    » درست است؟{" "}
                  </span>
                  {currentCard.whyFa}
                </p>
              </div>

              {/* ❌ Persian-Speaker Common Mistake vs ✅ Natural English */}
              <div
                data-selectable-study-text="true"
                data-study-unlocked="true"
                className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
              >
                <div className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/50 dark:bg-rose-950/20 p-3 space-y-1">
                  <div className="text-[11px] font-extrabold text-rose-700 dark:text-rose-300 select-none">
                    ❌ غلط رایج فارسی‌زبان
                  </div>
                  <p dir="ltr" className="text-xs sm:text-sm font-en text-slate-800 dark:text-slate-200 line-through decoration-rose-400/70 select-text">
                    {currentCard.wrongTrapEn}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 space-y-1">
                  <div className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 select-none">
                    ✅ شکل طبیعی انگلیسی
                  </div>
                  <p dir="ltr" className="text-xs sm:text-sm font-en font-semibold text-slate-900 dark:text-slate-100 select-text">
                    {currentCard.naturalEn}
                  </p>
                </div>
              </div>

              {/* Optional CLB 7 vs CLB 10 Upgrade (for Templates) */}
              {currentCard.clbCompare && (
                <div
                  data-selectable-study-text="true"
                  data-study-unlocked="true"
                  className="rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/40 dark:bg-indigo-950/20 p-3.5 space-y-2.5"
                >
                  <div dir="rtl" className="text-xs font-extrabold text-indigo-800 dark:text-indigo-200 select-none">
                    📈 مقایسه نمره:{" "}
                    <bdi dir="ltr" className="font-en inline-block">
                      CLB 7
                    </bdi>{" "}
                    در برابر{" "}
                    <bdi dir="ltr" className="font-en inline-block">
                      CLB 10
                    </bdi>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="rounded-lg bg-card border border-card-border p-2.5 space-y-1">
                      <span dir="ltr" className="inline-block text-[10px] font-en font-black px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 select-none">
                        CLB 7
                      </span>
                      <p dir="ltr" className="text-xs font-en text-text-muted leading-relaxed select-text">
                        {currentCard.clbCompare.clb7}
                      </p>
                    </div>
                    <div className="rounded-lg bg-card border border-indigo-300 dark:border-indigo-700 p-2.5 space-y-1">
                      <span dir="ltr" className="inline-block text-[10px] font-en font-black px-2 py-0.5 rounded bg-indigo-600 text-white select-none">
                        CLB 10+
                      </span>
                      <p dir="ltr" className="text-xs font-en font-semibold text-text-main leading-relaxed select-text">
                        {currentCard.clbCompare.clb10}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Practice / Fix Reinforcement + RTL Persian Translation Box */}
              <div className="rounded-xl border border-card-border bg-surface p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div
                    data-selectable-study-text="true"
                    data-study-unlocked="true"
                    className="space-y-1.5 min-w-0 flex-1"
                  >
                    <div className="text-[11px] font-extrabold text-text-muted select-none">
                      🗣️ جمله کامل برای تکرار با صدای بلند:
                    </div>
                    <p dir="ltr" className="text-xs sm:text-sm font-en font-semibold text-text-main leading-relaxed select-text">
                      {currentCard.practiceFixEn}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakEnglish(currentCard.practiceFixEn)}
                    className="mt-2 sm:mt-0 px-3 py-1.5 rounded-lg border border-card-border bg-card hover:bg-primary/10 text-xs font-bold text-text-main transition cursor-pointer shrink-0"
                    title="پخش تلفظ انگلیسی"
                  >
                    🔊 تلفظ
                  </button>
                </div>

                {/* Clean RTL Persian Translation Box */}
                <div
                  dir="rtl"
                  className="pt-2.5 border-t border-card-border/70 text-xs sm:text-sm text-text-main leading-relaxed"
                >
                  <span className="font-extrabold text-primary ml-1.5">ترجمه فارسی:</span>
                  {practiceTrLoading ? (
                    <span className="text-text-muted italic">در حال ترجمه...</span>
                  ) : practiceTrFa ? (
                    <span>{practiceTrFa}</span>
                  ) : (
                    <span className="text-text-muted">
                      ترجمه در دسترس نبود — دوباره تلاش کنید.
                    </span>
                  )}
                </div>
              </div>

              {/* 3 SRS Rating Buttons */}
              <div className="space-y-2 pt-1">
                <div className="text-xs font-bold text-text-muted text-center">
                  این نکته چقدر برات راحت بود؟ (برنامه‌ریزی مرور بعدی)
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleRate("hard")}
                    className="px-2 sm:px-3 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-extrabold transition cursor-pointer shadow-xs"
                  >
                    سخته (فردا)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRate("good")}
                    className="px-2 sm:px-3 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs sm:text-sm font-extrabold transition cursor-pointer shadow-xs"
                  >
                    خوب (۳ روز)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRate("easy")}
                    className="px-2 sm:px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold transition cursor-pointer shadow-xs"
                  >
                    بلدم (۷ روز)
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
