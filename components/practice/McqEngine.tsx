"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { ExamQuestion, McqItem } from "@/lib/questionsRepo";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { recordLocalQuestionAttempt } from "@/lib/submissionsRepo";
import {
  hasPteNegativeMarking,
  pteCoreScoreToClb,
  type PteCoreSkill,
} from "@/data/pteCoreOfficialSpec";
import { CARD, TtsButton, langFor } from "./shared";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

function toArray(v: string | string[] | undefined): string[] {
  if (v === undefined) return [];
  return Array.isArray(v) ? v : [v];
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

  useEffect(() => {
    setPicked({});
    setLocked({});
    setShowScript(false);
  }, [q.id, mode]);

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
        toArray(it.correct_answer),
        nextPicked[idx] ?? [],
        applyNegativeMarking
      );
      totalEarned += s.earned;
      totalMax += s.max;
    });
    markQuestionAsSolved(q.id);
    const pct = totalMax > 0 ? Math.round((totalEarned / totalMax) * 100) : 0;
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
      score: scaled90,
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
      toArray(it.correct_answer),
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
    } else {
      const nextPicked = { ...picked, [qi]: [opt] };
      const nextLocked = { ...locked, [qi]: true };
      setPicked(nextPicked);
      setLocked(nextLocked);
      recordIfAllLocked(nextLocked, nextPicked);
    }
  };

  const imageUrl = c.image_url || q.metadata?.image_url;
  const hasSource = Boolean(c.passage_text || c.document_2 || c.audio_script || imageUrl);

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
        {items.map((it, qi) => {
          const want = toArray(it.correct_answer);
          const multi = want.length > 1;
          const sel = picked[qi] ?? [];
          const isLocked = Boolean(locked[qi]);
          return (
            <div key={qi} className={`${CARD} space-y-3`}>
              {it.prompt && (
                <p className="ltr-box text-base font-semibold leading-relaxed">
                  {items.length > 1 && <span className="text-slate-400 me-2">{qi + 1}.</span>}
                  {it.prompt}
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
                      ? "border-indigo-500 bg-indigo-50"
                      : "border-slate-200 dark:border-slate-700 hover:border-indigo-300";
                  return (
                    <button
                      key={oi}
                      type="button"
                      onClick={() => choose(qi, o, multi)}
                      className={`w-full flex items-start gap-3 text-start p-3 rounded-xl border text-sm transition cursor-pointer ${tone}`}
                    >
                      <span className="w-6 h-6 rounded-md bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {LETTERS[oi]}
                      </span>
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
              {multi && !isLocked && (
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
              )}
              {isLocked && it.explanation_fa && (
                <p className="p-3 rounded-xl bg-[var(--theme-surface)] text-sm whitespace-pre-line">
                  💡 {it.explanation_fa}
                </p>
              )}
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

