"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Sparkles, Loader2 } from "lucide-react";
import type { ExamQuestion, McqItem } from "@/lib/questionsRepo";
import { getSupabaseClient } from "@/lib/supabase";
import { usePlatform } from "@/components/PlatformContext";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { recordLocalQuestionAttempt } from "@/lib/submissionsRepo";
import {
  hasPteNegativeMarking,
  pteCoreScoreToClb,
  type PteCoreSkill,
} from "@/data/pteCoreOfficialSpec";
import PteCoreMediaPlayer from "./PteCoreMediaPlayer";
import { CARD, TtsButton, langFor } from "./shared";

const PTE_MCQ_INSTRUCTIONS: Record<string, string> = {
  mcm_r:
    "Read the text and answer the question by selecting all the correct responses. More than one response is correct.",
  mcs_r:
    "Read the text and answer the multiple-choice question by selecting the correct response. Only one response is correct.",
  mcm_l:
    "Listen to the recording and answer the question by selecting all the correct responses. You will need to select more than one response.",
  mcs_l:
    "Listen to the recording and answer the multiple-choice question by selecting the correct response. Only one response is correct.",
  smw: "You will hear a recording. At the end of the recording the last word or group of words has been replaced by a beep. Select the correct option to complete the recording.",
};

const LETTERS = ["A", "B", "C", "D", "E", "F", "G"];

function toArray(v: string | string[] | undefined): string[] {
  if (v === undefined) return [];
  return Array.isArray(v) ? v : [v];
}

function normalizeMcqText(s: string): string {
  return String(s || "")
    .trim()
    .replace(/^\(?\s*[A-G]\s*[).:\-–—]\s+/i, "")
    .replace(/^\(?\s*[1-9]\s*[).:\-–—]\s+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Resolves raw correct_answer values ("B", "B) true", "true", "2", etc.) into the exact
 * matching strings from `options` so grading and highlighting never mismatch on prefixes or letters.
 */
function resolveCorrectOptionValues(
  options: string[],
  rawAnswers: string | string[] | undefined
): string[] {
  const rawList = toArray(rawAnswers)
    .map((x) => String(x || "").trim())
    .filter(Boolean);
  if (rawList.length === 0 || options.length === 0) return rawList;

  const resolved = new Set<string>();
  const normOptions = options.map((o) => normalizeMcqText(o));

  for (const ans of rawList) {
    // 1. Exact string match
    if (options.includes(ans)) {
      resolved.add(ans);
      continue;
    }

    // 2. Single-letter answer ("A".."G", optionally with ")" or ".")
    const letterMatch = ans.match(/^\(?([A-G])\)?[).:\-]?$/i);
    if (letterMatch) {
      const idx = LETTERS.indexOf(letterMatch[1].toUpperCase());
      if (idx >= 0 && idx < options.length) {
        resolved.add(options[idx]);
        continue;
      }
    }

    // 3. 1-based numeric index ("1".."7")
    if (/^[1-7]$/.test(ans)) {
      const idx = parseInt(ans, 10) - 1;
      if (idx >= 0 && idx < options.length) {
        resolved.add(options[idx]);
        continue;
      }
    }

    // 4. Normalized text match (strips "A) " / "B. " / case / whitespace)
    const normAns = normalizeMcqText(ans);
    if (normAns) {
      const matchedIdx = normOptions.findIndex((no) => no === normAns);
      if (matchedIdx >= 0) {
        resolved.add(options[matchedIdx]);
        continue;
      }
    }

    // Fallback: keep raw answer
    resolved.add(ans);
  }

  return Array.from(resolved);
}

function normWords(s: string): string[] {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4);
}

/**
 * Strips duplicated passage_text from the right-hand question prompt when both
 * left passage and right prompt contain the same body text before the actual question sentence(s).
 */
function stripDuplicatedPassageFromPrompt(prompt: string, passage?: string): string {
  const p = String(prompt || "").trim();
  const src = String(passage || "").trim();
  if (!p || !src || src.length < 40 || p.length < 40) return p;

  // 1. Exact or normalized prefix match
  const normP = p.replace(/\s+/g, " ");
  const normSrc = src.replace(/\s+/g, " ");
  if (normP.toLowerCase().startsWith(normSrc.toLowerCase())) {
    const rest = normP.slice(normSrc.length).replace(/^[\s\-–—:]+/, "").trim();
    if (rest.length >= 12) return rest;
  }

  // 2. Sentence-level overlap stripping from the front of prompt
  const srcWordSet = new Set(normWords(src));
  if (srcWordSet.size < 6) return p;

  const sentences = p
    .split(/(?<=[.!?؟])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length <= 1) return p;

  let firstKeepIdx = 0;
  for (let i = 0; i < sentences.length - 1; i++) {
    const sent = sentences[i];
    if (sent.endsWith("?")) break;
    const words = normWords(sent);
    if (words.length < 3) {
      firstKeepIdx = i + 1;
      continue;
    }
    const matched = words.filter((w) => srcWordSet.has(w)).length;
    if (matched / words.length >= 0.6) {
      firstKeepIdx = i + 1;
    } else {
      break;
    }
  }

  if (firstKeepIdx > 0 && firstKeepIdx < sentences.length) {
    const remaining = sentences.slice(firstKeepIdx).join(" ").trim();
    if (remaining.length >= 12) return remaining;
  }
  return p;
}

function scoreMcqItem(
  want: string[],
  selected: string[],
  negativeMarking: boolean
) {
  const multi = want.length > 1;
  if (!multi) {
    const ok = selected.length === 1 && want.includes(selected[0]);
    return { earned: ok ? 1 : 0, max: 1, rightHits: ok ? 1 : 0, wrongHits: ok ? 0 : selected.length };
  }
  const rightHits = selected.filter((s) => want.includes(s)).length;
  const wrongHits = selected.filter((s) => !want.includes(s)).length;
  const earned = negativeMarking
    ? Math.max(0, rightHits - wrongHits)
    : rightHits;
  return { earned, max: want.length, rightHits, wrongHits };
}

export default function McqEngine({
  q,
  mode = "practice",
}: {
  q: ExamQuestion;
  mode?: "simulator" | "practice";
}) {
  const c = q.content;
  const lang = langFor(q.exam_type);

  const items: McqItem[] = useMemo(() => {
    if (c.mcq_items && c.mcq_items.length) return c.mcq_items;
    if (c.options && c.options.length) {
      return [
        {
          prompt: c.prompt_text ?? "",
          options: c.options,
          correct_answer: c.correct_answer ?? [],
          explanation_fa: c.explanation_fa,
        },
      ];
    }
    return [];
  }, [c]);

  const isSimulator = mode === "simulator";
  const isSmw = q.task_code === "smw";
  const isPte = q.exam_type === "pte";
  // Official Jan 2026 PTE Core rule: +1 / -1 (min 0) applies strictly to mcm_r and mcm_l
  const applyNegativeMarking = isPte ? hasPteNegativeMarking(q.task_code) : false;

  const [picked, setPicked] = useState<Record<number, string[]>>({});
  const [locked, setLocked] = useState<Record<number, boolean>>({});
  const [showScript, setShowScript] = useState(false);
  const [explanations, setExplanations] = useState<Record<number, string>>({});
  const [explainLoading, setExplainLoading] = useState<Record<number, boolean>>({});
  const [explainError, setExplainError] = useState<Record<number, string>>({});
  const { openAuthModal } = usePlatform();

  useEffect(() => {
    setPicked({});
    setLocked({});
    setShowScript(false);
    setExplanations({});
    setExplainLoading({});
    setExplainError({});
  }, [q.id, mode]);

  const handleRequestExplanation = async (qi: number) => {
    setExplainLoading((p) => ({ ...p, [qi]: true }));
    setExplainError((p) => ({ ...p, [qi]: "" }));
    try {
      const sb = getSupabaseClient();
      const token = (await sb?.auth.getSession())?.data.session?.access_token;
      if (!token) {
        openAuthModal?.();
        setExplainError((p) => ({
          ...p,
          [qi]: "برای مشاهده توضیح فارسی پاسخ لطفاً ابتدا وارد حساب کاربری شوید.",
        }));
        return;
      }
      const res = await fetch("/api/ai/explain-question", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ questionId: q.id, itemIndex: qi }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.explanation_fa) {
        throw new Error(data?.error || "خطا در دریافت توضیح فارسی");
      }
      setExplanations((p) => ({ ...p, [qi]: String(data.explanation_fa) }));
    } catch (err) {
      setExplainError((p) => ({
        ...p,
        [qi]: err instanceof Error ? err.message : "خطا در دریافت توضیح فارسی",
      }));
    } finally {
      setExplainLoading((p) => ({ ...p, [qi]: false }));
    }
  };

  const renderExplanationBlock = (qi: number, existingExplanation?: string) => {
    const resolved = (explanations[qi] || existingExplanation || "").trim();
    if (resolved) {
      return (
        <div
          dir="rtl"
          className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200/80 dark:border-indigo-800/60 text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-line space-y-1"
        >
          <div className="font-extrabold text-indigo-700 dark:text-indigo-300">
            💡 توضیح فارسی پاسخ:
          </div>
          <p>{resolved}</p>
        </div>
      );
    }
    return (
      <div dir="rtl" className="pt-1 space-y-1.5">
        <button
          type="button"
          disabled={Boolean(explainLoading[qi])}
          onClick={() => handleRequestExplanation(qi)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/70 text-xs font-bold transition cursor-pointer disabled:opacity-60"
        >
          {explainLoading[qi] ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>در حال تولید توضیح فارسی...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>توضیح فارسی پاسخ</span>
            </>
          )}
        </button>
        {explainError[qi] && (
          <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
            {explainError[qi]}
          </p>
        )}
      </div>
    );
  };

  if (items.length === 0) {
    return (
      <div className={CARD}>
        <p className="text-sm text-slate-500">
          این سوال گزینه‌ای ندارد؛ آن را در «مدیریت سوالات» ویرایش کنید.
        </p>
      </div>
    );
  }

  const recordIfAllLocked = (
    nextLocked: Record<number, boolean>,
    nextPicked: Record<number, string[]>
  ) => {
    const allDone = items.every((_, idx) => Boolean(nextLocked[idx]));
    if (!allDone) return;
    let totalEarned = 0;
    let totalMax = 0;
    items.forEach((it, idx) => {
      const s = scoreMcqItem(
        resolveCorrectOptionValues(it.options, it.correct_answer),
        nextPicked[idx] ?? [],
        applyNegativeMarking
      );
      totalEarned += s.earned;
      totalMax += s.max;
    });
    markQuestionAsSolved(q.id);
    const pct = totalMax > 0 ? Math.round((totalEarned / totalMax) * 100) : 0;
    const isPteObjective =
      isPte &&
      ["mcm_r", "mcm_l", "mcs_r", "mcs_l", "smw"].includes(
        String(q.task_code || "").toLowerCase().replace(/-/g, "_")
      );
    const scaled90 = Math.max(10, Math.round(10 + (pct / 100) * 80));
    let clb: string;
    if (isPte) {
      const pteSkill: PteCoreSkill =
        q.skill === "listening" ? "listening" : "reading";
      const mapped = pteCoreScoreToClb(pteSkill, scaled90);
      clb = mapped === null ? "Below CLB 3" : `CLB ${mapped}`;
    } else {
      clb =
        pct >= 90 ? "CLB 10" : pct >= 80 ? "CLB 9" : pct >= 65 ? "CLB 8" : pct >= 50 ? "CLB 7" : "CLB 6";
    }
    recordLocalQuestionAttempt({
      questionId: q.id,
      score: isPteObjective ? pct : scaled90,
      correctCount: totalEarned,
      totalCount: totalMax,
      benchmarkLevel: clb,
      exam: q.exam_type,
    });
  };

  const answered = items.filter((_, i) => locked[i]).length;
  let totalEarnedPoints = 0;
  let totalMaxPoints = 0;
  items.forEach((it, i) => {
    const s = scoreMcqItem(
      resolveCorrectOptionValues(it.options, it.correct_answer),
      picked[i] ?? [],
      applyNegativeMarking
    );
    totalMaxPoints += s.max;
    if (locked[i]) totalEarnedPoints += s.earned;
  });

  const choose = (qi: number, opt: string, multi: boolean) => {
    if (locked[qi]) return;
    if (multi) {
      setPicked((p) => {
        const cur = p[qi] ?? [];
        return {
          ...p,
          [qi]: cur.includes(opt) ? cur.filter((x) => x !== opt) : [...cur, opt],
        };
      });
    } else if (isPte) {
      // Official Pearson PTE Core single-choice: clicking selected option again deselects it
      setPicked((p) => {
        const cur = p[qi] ?? [];
        return {
          ...p,
          [qi]: cur.includes(opt) ? [] : [opt],
        };
      });
    } else {
      const nextPicked = { ...picked, [qi]: [opt] };
      const nextLocked = { ...locked, [qi]: true };
      setPicked(nextPicked);
      setLocked(nextLocked);
      recordIfAllLocked(nextLocked, nextPicked);
    }
  };

  const imageUrl = c.image_url || q.metadata?.image_url;
  const isPteListeningMcq =
    isPte && (q.task_code === "mcm_l" || q.task_code === "mcs_l" || q.task_code === "smw");
  const isPteReadingMcq = isPte && (q.task_code === "mcm_r" || q.task_code === "mcs_r");
  const pteInstruction = isPte ? PTE_MCQ_INSTRUCTIONS[q.task_code] : undefined;
  const hasSource = Boolean(
    c.passage_text || c.document_2 || c.audio_script || imageUrl || isPteListeningMcq
  );

  // Official Pearson PTE Core Listening 2-column layout: Options LEFT, Media Player RIGHT
  if (isPteListeningMcq) {
    const countdownSec =
      q.task_code === "mcm_l" ? 7 : q.task_code === "mcs_l" ? 5 : 3;
    return (
      <div dir="ltr" className="space-y-4">
        {pteInstruction && (
          <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 leading-relaxed">
            {pteInstruction}
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: Question + Checkboxes/Radios */}
          <div className="lg:col-span-7 space-y-4">
            {items.map((it, qi) => {
              const want = resolveCorrectOptionValues(it.options, it.correct_answer);
              const multi = q.task_code === "mcm_l" || want.length > 1;
              const sel = picked[qi] ?? [];
              const isLocked = Boolean(locked[qi]);
              return (
                <div key={qi} className={`${CARD} space-y-3`}>
                  {it.prompt && (
                    <p className="ltr-box text-base font-bold text-slate-900 dark:text-white leading-relaxed">
                      {items.length > 1 && <span className="text-slate-400 me-2">{qi + 1}.</span>}
                      {it.prompt}
                    </p>
                  )}
                  <div className="ltr-box space-y-2">
                    {it.options.map((o, oi) => {
                      const isSel = sel.includes(o);
                      const isRight = want.includes(o);
                      const tone = isLocked
                        ? isRight
                          ? "border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
                          : isSel
                            ? "border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
                            : "border-slate-200 dark:border-slate-700 opacity-70"
                        : isSel
                          ? "border-amber-400 bg-amber-100/90 text-slate-900 dark:bg-amber-900/50 dark:text-amber-50 dark:border-amber-500"
                          : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60";
                      return (
                        <button
                          key={oi}
                          type="button"
                          onClick={() => choose(qi, o, multi)}
                          className={`w-full flex items-start gap-3 text-start p-3 rounded-lg border text-sm transition cursor-pointer ${tone}`}
                        >
                          <span
                            className={`mt-0.5 w-4 h-4 shrink-0 border-2 flex items-center justify-center ${
                              multi ? "rounded" : "rounded-full"
                            } ${
                              isSel
                                ? "border-amber-600 bg-amber-500 text-white"
                                : "border-slate-400 dark:border-slate-500 bg-white dark:bg-slate-900"
                            }`}
                          >
                            {isSel && (
                              multi ? (
                                <span className="text-[10px] font-black leading-none">✓</span>
                              ) : (
                                <span className="w-1.5 h-1.5 rounded-full bg-white" />
                              )
                            )}
                          </span>
                          <span className="leading-relaxed flex-1">{o}</span>
                          {isLocked && isRight && (
                            <span className="text-xs font-bold text-emerald-700 shrink-0">
                              {isSel ? "✓ (+1)" : "✓ Correct"}
                            </span>
                          )}
                          {isLocked && !isRight && isSel && (
                            <span className="text-xs font-bold text-rose-700 shrink-0">
                              ✗ ({multi && applyNegativeMarking ? "-1" : "0"})
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {!isLocked && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-slate-500">
                        {multi
                          ? "Select all correct options (+1 / -1, min 0)"
                          : "Click a selected option again to deselect"}
                      </span>
                      <button
                        type="button"
                        disabled={sel.length === 0}
                        onClick={() => {
                          const nextLocked = { ...locked, [qi]: true };
                          setLocked(nextLocked);
                          recordIfAllLocked(nextLocked, picked);
                        }}
                        className="px-4 py-2 rounded-xl bg-[var(--theme-primary)] hover:opacity-90 text-white text-xs sm:text-sm font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        ✓ بررسی پاسخ
                      </button>
                    </div>
                  )}
                  {isLocked && renderExplanationBlock(qi, it.explanation_fa)}
                </div>
              );
            })}

            {answered === items.length && (
              <div dir="rtl" className="ui-card dark:!bg-slate-900 !p-4 flex flex-wrap items-center justify-between gap-3 text-sm font-semibold">
                <div>
                  امتیاز کسب‌شده:{" "}
                  <span className="ltr-box inline-block px-2.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    {totalEarnedPoints} / {totalMaxPoints}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPicked({});
                    setLocked({});
                  }}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  ↺ تلاش مجدد
                </button>
              </div>
            )}
          </div>

          {/* RIGHT: Official Pearson Media Player (Optional Video/Image + Status + Volume + Green Bar) */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-3">
            <PteCoreMediaPlayer
              text={c.audio_script || ""}
              audioUrl={c.audio_url}
              imageUrl={imageUrl}
              lang={lang}
              singlePlay={isSimulator}
              countdownSeconds={countdownSec}
              playBeepAtEnd={isSmw}
              resetKey={`${q.id}-${mode}`}
            />
            {c.audio_script && (!isSimulator || answered === items.length) && (
              <div dir="rtl" className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowScript((p) => !p)}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  {showScript ? "👁️ پنهان کردن متن صوتی (Transcript)" : "👁️ نمایش متن صوتی (Transcript)"}
                </button>
                {showScript && (
                  <div
                    dir="ltr"
                    data-selectable-study-text="true"
                    data-study-unlocked="true"
                    className="ltr-box p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line"
                  >
                    {c.audio_script}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div dir="ltr" className={`grid grid-cols-1 ${hasSource ? "lg:grid-cols-2" : ""} gap-5 items-start`}>
      {hasSource && (
        <div className={`${CARD} ltr-box space-y-4 lg:sticky lg:top-20 max-h-[75vh] overflow-y-auto`}>
          {imageUrl && (
            <div className="w-full flex flex-col items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageUrl}
                alt={q.title || "Question Visual"}
                className="max-h-[420px] w-auto object-contain rounded-lg"
              />
            </div>
          )}
          {c.audio_script && (
            <div dir="rtl" className="space-y-3">
              <TtsButton
                text={c.audio_script}
                lang={lang}
                singlePlay={isSimulator}
                hideSpeed={isSimulator}
                playBeepAtEnd={isSmw}
                label={
                  isSimulator
                    ? isSmw
                      ? "🔊 Play Official Recording (Ends with BEEP · Plays Once)"
                      : "🔊 Play Official Audio (Plays Once)"
                    : isSmw
                      ? "🔊 پخش فایل صوتی (همراه با صدای بوق پایانی)"
                      : "🔊 پخش فایل شنیداری"
                }
              />
              {(!isSimulator || answered === items.length) && (
                <button
                  type="button"
                  onClick={() => setShowScript((p) => !p)}
                  className="text-xs text-[var(--theme-primary)] font-medium cursor-pointer"
                >
                  {showScript ? "پنهان کردن متن" : "👁️ نمایش متن فایل صوتی (Transcript)"}
                </button>
              )}
            </div>
          )}
          {c.audio_script && showScript && (
            <p
              data-selectable-study-text="true"
              data-study-unlocked="true"
              className="text-base leading-relaxed whitespace-pre-line text-slate-600 dark:text-slate-300"
            >
              {c.audio_script}
            </p>
          )}
          {c.passage_text && (
            <p
              data-selectable-study-text="true"
              data-study-unlocked={answered === items.length ? "true" : undefined}
              className="text-base leading-relaxed whitespace-pre-line"
            >
              {c.passage_text}
            </p>
          )}
          {c.document_2 && (
            <pre
              data-selectable-study-text="true"
              data-study-unlocked={answered === items.length ? "true" : undefined}
              className="text-sm whitespace-pre-wrap p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-sans"
            >
              {c.document_2}
            </pre>
          )}
        </div>
      )}

      <div className="space-y-4">
        {isPteReadingMcq && pteInstruction && (
          <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-relaxed">
            {pteInstruction}
          </div>
        )}
        {items.map((it, qi) => {
          const want = resolveCorrectOptionValues(it.options, it.correct_answer);
          const multi = isPteReadingMcq
            ? q.task_code === "mcm_r"
            : want.length > 1;
          const sel = picked[qi] ?? [];
          const isLocked = Boolean(locked[qi]);
          const displayPrompt = stripDuplicatedPassageFromPrompt(it.prompt, c.passage_text);
          return (
            <div key={qi} className={`${CARD} space-y-3`}>
              {displayPrompt && (
                <p className="ltr-box text-base font-semibold leading-relaxed">
                  {items.length > 1 && <span className="text-slate-400 me-2">{qi + 1}.</span>}
                  {displayPrompt}
                </p>
              )}
              {multi && !isLocked && (
                <p className="text-xs text-slate-500">
                  چند پاسخ درست انتخاب کنید.{" "}
                  {applyNegativeMarking && (
                    <strong>(نمره‌دهی رسمی Pearson: هر انتخاب درست ۱+ و هر انتخاب غلط ۱- امتیاز، حداقل ۰)</strong>
                  )}
                </p>
              )}
              <div className="ltr-box space-y-2">
                {it.options.map((o, oi) => {
                  const isSel = sel.includes(o);
                  const isRight = want.includes(o);
                  const tone = isLocked
                    ? isRight
                      ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                      : isSel
                        ? "border-rose-500 bg-rose-50 text-rose-900"
                        : "border-slate-200 opacity-70"
                    : isSel
                      ? isPteReadingMcq
                        ? "border-amber-400 bg-amber-100/90 text-slate-900 dark:bg-amber-900/50 dark:text-amber-50 dark:border-amber-500"
                        : "border-indigo-500 bg-indigo-50"
                      : "border-slate-200 dark:border-slate-700 hover:border-indigo-300";
                  return (
                    <button
                      key={oi}
                      type="button"
                      onClick={() => choose(qi, o, multi)}
                      className={`w-full flex items-start gap-3 text-start p-3 rounded-xl border text-sm transition cursor-pointer ${tone}`}
                    >
                      {isPteReadingMcq ? (
                        <span
                          className={`mt-0.5 w-4 h-4 shrink-0 border-2 flex items-center justify-center ${
                            multi ? "rounded" : "rounded-full"
                          } ${
                            isSel
                              ? "border-amber-600 bg-amber-500 text-white"
                              : "border-slate-400 dark:border-slate-500 bg-white dark:bg-slate-900"
                          }`}
                        >
                          {isSel && (
                            multi ? (
                              <span className="text-[10px] font-black leading-none">✓</span>
                            ) : (
                              <span className="w-1.5 h-1.5 rounded-full bg-white" />
                            )
                          )}
                        </span>
                      ) : (
                        <span className="w-6 h-6 rounded-md bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                          {LETTERS[oi]}
                        </span>
                      )}
                      <span className="leading-relaxed flex-1">{o}</span>
                      {isLocked && isRight && (
                        <span className="text-xs font-bold text-emerald-700 shrink-0">
                          {isSel ? "✓ انتخاب درست (+1)" : "✓ گزینه صحیح"}
                        </span>
                      )}
                      {isLocked && !isRight && isSel && (
                        <span className="text-xs font-bold text-rose-700 shrink-0">
                          ✗ انتخاب نادرست ({multi && applyNegativeMarking ? "-1" : "0"})
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {(multi || isPteReadingMcq) && !isLocked && (
                <div className="flex items-center justify-between gap-2">
                  {isPteReadingMcq && !multi && (
                    <span className="text-[11px] text-slate-500">
                      Click a selected option again to deselect
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={sel.length === 0}
                    onClick={() => {
                      const nextLocked = { ...locked, [qi]: true };
                      setLocked(nextLocked);
                      recordIfAllLocked(nextLocked, picked);
                    }}
                    className="px-4 py-2 rounded-xl bg-[var(--theme-primary)] hover:opacity-90 text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
                  >
                    ✓ بررسی پاسخ
                  </button>
                </div>
              )}
              {isLocked && renderExplanationBlock(qi, it.explanation_fa)}
            </div>
          );
        })}

        {answered === items.length && (
          <div className="ui-card dark:!bg-slate-900 !p-4 flex flex-wrap items-center justify-between gap-3 text-sm font-semibold">
            <div>
              امتیاز کسب‌شده:{" "}
              <span className="ltr-box inline-block px-2.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                {totalEarnedPoints} / {totalMaxPoints}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setPicked({});
                setLocked({});
              }}
              className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              ↺ تلاش مجدد
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

