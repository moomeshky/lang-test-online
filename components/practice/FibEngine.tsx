"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { ExamQuestion } from "@/lib/questionsRepo";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { recordLocalQuestionAttempt } from "@/lib/submissionsRepo";
import {
  CARD,
  TtsButton,
  diffWords,
  langFor,
  normalizeToken,
} from "./shared";

function recordFibCompletion(q: ExamQuestion, right: number, total: number) {
  markQuestionAsSolved(q.id);
  const pct = total > 0 ? Math.round((right / total) * 100) : 0;
  const scaled90 = Math.max(10, Math.round(10 + (pct / 100) * 80));
  const clb =
    pct >= 90 ? "CLB 10" : pct >= 80 ? "CLB 9" : pct >= 65 ? "CLB 8" : pct >= 50 ? "CLB 7" : "CLB 6";
  recordLocalQuestionAttempt({
    questionId: q.id,
    score: scaled90,
    correctCount: right,
    totalCount: total,
    benchmarkLevel: clb,
    exam: q.exam_type,
  });
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function Explanation({ q }: { q: ExamQuestion }) {
  if (!q.content.explanation_fa) return null;
  return (
    <div className="p-4 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line">
      💡 {q.content.explanation_fa}
    </div>
  );
}

function ScoreBar({ right, total }: { right: number; total: number }) {
  const pct = total ? Math.round((right / total) * 100) : 0;
  return (
    <div className="flex items-center gap-3">
      <span
        className={`ltr-box px-3 py-1 rounded-lg text-sm font-semibold border ${
          pct >= 80
            ? "bg-emerald-50 text-emerald-700 border-emerald-100"
            : pct >= 50
              ? "bg-amber-50 text-amber-700 border-amber-100"
              : "bg-rose-50 text-rose-700 border-rose-100"
        }`}
      >
        {right}/{total} · {pct}%
      </span>
    </div>
  );
}

/* ---------------- Gap-based (FIB-RW, FIB-R, FIB-L) ---------------- */

function GapEngine({
  q,
  mode = "practice",
}: {
  q: ExamQuestion;
  mode?: "simulator" | "practice";
}) {
  const c = q.content;
  const code = q.task_code;
  const gaps = c.dropdown_gaps ?? [];
  const lang = langFor(q.exam_type);
  const isSimulator = mode === "simulator";
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [active, setActive] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    setAnswers({});
    setActive(null);
    setChecked(false);
    setShowHint(false);
  }, [q.id, mode]);

  const parts = useMemo(
    () => (c.passage_text ?? "").split(/(\{\{\d+\}\})/g),
    [c.passage_text]
  );

  if (!c.passage_text || gaps.length === 0) {
    return (
      <div className={CARD}>
        <p className="text-sm text-slate-500">
          این سوال متن همراه با جای‌خالی (<span className="ltr-box">{"{{1}}"}</span>) و پاسخ‌ها را ندارد؛ آن را در «مدیریت سوالات» ویرایش کنید.
        </p>
      </div>
    );
  }

  const isCorrect = (g: { index: number; answer: string }) =>
    normalizeToken(answers[g.index] ?? "") === normalizeToken(g.answer) &&
    Boolean(answers[g.index]);
  const right = gaps.filter(isCorrect).length;
  const used = new Set(Object.values(answers));

  const fillFromBank = (word: string) => {
    const target =
      active ?? gaps.find((g) => !answers[g.index])?.index ?? null;
    if (target === null) return;
    setAnswers((a) => ({ ...a, [target]: word }));
    setActive(null);
  };

  return (
    <div className="space-y-5">
      {code === "fib_l" && c.audio_script && (
        <div className={`${CARD} space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TtsButton
              text={c.audio_script}
              lang={lang}
              singlePlay={isSimulator}
              hideSpeed={isSimulator}
              label={
                isSimulator
                  ? "🔊 Play Official Audio (Plays Once)"
                  : "🔊 پخش متن شنیداری"
              }
            />
            {!isSimulator && (
              <button
                type="button"
                onClick={() => setShowHint((p) => !p)}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                {showHint ? "پنهان کردن راهنمای تمرین" : "💡 راهنمای تمرین آزاد"}
              </button>
            )}
          </div>
          {!isSimulator && showHint && (
            <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-slate-700 dark:text-slate-200 space-y-1">
              {c.fa_translation && <p>{c.fa_translation}</p>}
              {c.explanation_fa && <p className="whitespace-pre-line">{c.explanation_fa}</p>}
            </div>
          )}
        </div>
      )}

      {(c.image_url || q.metadata?.image_url) && (
        <div className={`${CARD} flex flex-col items-center justify-center`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={c.image_url || q.metadata?.image_url}
            alt={q.title || "Question Visual"}
            className="max-h-[420px] w-auto object-contain rounded-lg"
          />
        </div>
      )}

      <div
        data-selectable-study-text="true"
        data-study-unlocked={checked ? "true" : undefined}
        className={`${CARD} ltr-box`}
      >
        <p className="text-lg leading-[2.4]">
          {parts.map((p, i) => {
            const m = p.match(/^\{\{(\d+)\}\}$/);
            if (!m) return <span key={i}>{p}</span>;
            const idx = Number(m[1]);
            const g = gaps.find((x) => x.index === idx);
            if (!g) return <span key={i}>____</span>;
            const state = checked ? (isCorrect(g) ? "ok" : "bad") : "none";
            const border =
              state === "ok"
                ? "border-emerald-500 bg-emerald-50"
                : state === "bad"
                  ? "border-rose-500 bg-rose-50"
                  : active === idx
                    ? "border-indigo-500 bg-indigo-50"
                    : "border-slate-300 bg-white dark:bg-slate-950";

            let control: React.ReactNode;
            if (code === "fib_rw") {
              control = (
                <select
                  value={answers[idx] ?? ""}
                  disabled={checked}
                  onChange={(e) => setAnswers((a) => ({ ...a, [idx]: e.target.value }))}
                  className={`mx-1 px-2 py-1 rounded-lg border text-base ${border}`}
                >
                  <option value="">({idx}) —</option>
                  {g.options.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              );
            } else if (code === "fib_r") {
              control = (
                <button
                  type="button"
                  disabled={checked}
                  onClick={() =>
                    answers[idx]
                      ? setAnswers((a) => {
                          const n = { ...a };
                          delete n[idx];
                          return n;
                        })
                      : setActive(idx)
                  }
                  className={`mx-1 min-w-24 px-3 py-0.5 rounded-lg border text-base cursor-pointer ${border}`}
                >
                  {answers[idx] || `(${idx})`}
                </button>
              );
            } else {
              control = (
                <input
                  dir="ltr"
                  value={answers[idx] ?? ""}
                  disabled={checked}
                  onChange={(e) => setAnswers((a) => ({ ...a, [idx]: e.target.value }))}
                  placeholder={`(${idx})`}
                  className={`mx-1 w-32 px-2 py-0.5 rounded-lg border text-base ${border}`}
                />
              );
            }
            return (
              <span key={i} className="inline-flex items-center">
                {control}
                {checked && !isCorrect(g) && (
                  <span className="text-xs text-emerald-600 font-semibold">{g.answer}</span>
                )}
              </span>
            );
          })}
        </p>
      </div>

      {code === "fib_r" && c.options && (
        <div className={`${CARD} !p-4 ltr-box flex flex-wrap gap-2`}>
          {c.options.map((w) => (
            <button
              key={w}
              type="button"
              disabled={checked || used.has(w)}
              onClick={() => fillFromBank(w)}
              className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 text-sm font-medium bg-white dark:bg-slate-900 hover:border-indigo-400 disabled:opacity-35 cursor-pointer"
            >
              {w}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {!checked ? (
          <>
            <button
              type="button"
              onClick={() => {
                setChecked(true);
                recordFibCompletion(q, right, gaps.length);
              }}
              className="px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:opacity-90 text-white text-sm font-medium shadow-sm cursor-pointer"
            >
              ✓ بررسی پاسخ (Check Answer)
            </button>
            {!isSimulator && code !== "fib_l" && (c.explanation_fa || c.fa_translation) && (
              <button
                type="button"
                onClick={() => setShowHint((p) => !p)}
                className="px-3.5 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 text-xs font-semibold cursor-pointer"
              >
                {showHint ? "پنهان کردن راهنما" : "💡 نمایش راهنما (Practice Mode)"}
              </button>
            )}
          </>
        ) : (
          <>
            <ScoreBar right={right} total={gaps.length} />
            <button
              type="button"
              onClick={() => {
                setAnswers({});
                setChecked(false);
                setActive(null);
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm cursor-pointer"
            >
              ↺ تلاش مجدد
            </button>
          </>
        )}
      </div>
      {(checked || (!isSimulator && showHint && code !== "fib_l")) && <Explanation q={q} />}
    </div>
  );
}

/* ---------------- Re-order Paragraphs ---------------- */

function ReorderEngine({
  q,
  mode = "practice",
}: {
  q: ExamQuestion;
  mode?: "simulator" | "practice";
}) {
  const correct = q.content.reorder_items ?? [];
  const isSimulator = mode === "simulator";
  const [order, setOrder] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    let s = shuffle(correct);
    if (correct.length > 1 && s.join() === correct.join()) s = shuffle(correct);
    setOrder(s);
    setChecked(false);
    setShowHint(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.id, mode]);

  if (correct.length < 2) {
    return (
      <div className={CARD}>
        <p className="text-sm text-slate-500">این سوال پاراگراف‌های مرتب‌شده ندارد.</p>
      </div>
    );
  }

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    setOrder((o) => {
      const n = [...o];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  };

  const isPairCorrect = (i: number) => {
    if (i < 0 || i >= order.length - 1) return false;
    const pos = correct.indexOf(order[i]);
    return pos >= 0 && correct[pos + 1] === order[i + 1];
  };

  const pairs = order.slice(0, -1).filter((_, i) => isPairCorrect(i)).length;

  return (
    <div className="space-y-5">
      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
        <span>
          📌 <strong>معیار نمره‌دهی رسمی Pearson PTE Core (Re-order Paragraphs):</strong>{" "}
          به ازای هر <strong>جفت‌پاراگراف متوالی درست (Adjacent Pair)</strong> ۱ امتیاز دریافت می‌کنید (حداکثر {correct.length - 1} امتیاز در این سوال).
        </span>
        {!isSimulator && q.content.explanation_fa && (
          <button
            type="button"
            onClick={() => setShowHint((p) => !p)}
            className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
          >
            {showHint ? "پنهان کردن راهنمای منطقی" : "💡 راهنمای زنجیره منطقی (Practice)"}
          </button>
        )}
      </div>

      {!isSimulator && showHint && <Explanation q={q} />}

      <ol className="space-y-2">
        {order.map((t, i) => {
          const ok = checked && correct[i] === t;
          const bad = checked && correct[i] !== t;
          const pairOkWithNext = checked && i < order.length - 1 && isPairCorrect(i);
          return (
            <React.Fragment key={t}>
              <li
                className={`${CARD} !p-4 flex items-start gap-3 ${
                  ok ? "!border-emerald-400" : bad ? "!border-rose-400" : ""
                }`}
              >
                <div className="flex flex-col gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={checked || i === 0}
                    onClick={() => move(i, -1)}
                    className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    aria-label="Move up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={checked || i === order.length - 1}
                    onClick={() => move(i, 1)}
                    className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    aria-label="Move down"
                  >
                    ↓
                  </button>
                </div>
                <div className="ltr-box flex-1 space-y-1">
                  <p className="text-base leading-relaxed">
                    <span className="font-mono text-xs text-slate-400 me-2">{i + 1}.</span>
                    {t}
                  </p>
                  {checked && (
                    <p className="text-xs font-semibold text-slate-500">
                      {ok
                        ? "✓ جایگاه دقیق صحیح"
                        : `جایگاه اصلی در متن مرجع: پاراگراف ${correct.indexOf(t) + 1}`}
                    </p>
                  )}
                </div>
              </li>
              {checked && i < order.length - 1 && (
                <div className="flex justify-center">
                  <span
                    className={`px-3 py-0.5 rounded-full text-xs font-bold border ${
                      pairOkWithNext
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                        : "bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
                    }`}
                  >
                    {pairOkWithNext
                      ? "🔗 جفت متوالی صحیح (+1 Pair Point)"
                      : "⛓️‍💥 عدم اتصال متوالی (0 Pair Point)"}
                  </span>
                </div>
              )}
            </React.Fragment>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-3">
        {!checked ? (
          <button
            type="button"
            onClick={() => {
              setChecked(true);
              recordFibCompletion(q, pairs, correct.length - 1);
            }}
            className="px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:opacity-90 text-white text-sm font-medium shadow-sm cursor-pointer"
          >
            ✓ بررسی پاسخ (Check Answer)
          </button>
        ) : (
          <>
            <ScoreBar right={pairs} total={correct.length - 1} />
            <span className="text-xs text-slate-500">
              امتیاز جفت‌های متوالی (Adjacent Pairs: {pairs}/{correct.length - 1})
            </span>
            <button
              type="button"
              onClick={() => {
                setOrder(shuffle(correct));
                setChecked(false);
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm cursor-pointer"
            >
              ↺ تلاش مجدد
            </button>
          </>
        )}
      </div>
      {checked && <Explanation q={q} />}
    </div>
  );
}

/* ---------------- Write From Dictation ---------------- */

function DictationEngine({
  q,
  mode = "practice",
}: {
  q: ExamQuestion;
  mode?: "simulator" | "practice";
}) {
  const c = q.content;
  const lang = langFor(q.exam_type);
  const isSimulator = mode === "simulator";
  const reference =
    (typeof c.correct_answer === "string" ? c.correct_answer : undefined) ??
    c.audio_script ??
    "";
  const [text, setText] = useState("");
  const [checked, setChecked] = useState(false);
  const [showScriptHint, setShowScriptHint] = useState(false);

  useEffect(() => {
    setText("");
    setChecked(false);
    setShowScriptHint(false);
  }, [q.id, mode]);

  const diff = checked ? diffWords(reference, text) : null;
  const hit = diff ? diff.tokens.filter((t) => t.ok).length : 0;

  return (
    <div className="space-y-5">
      <div className={`${CARD} space-y-3`}>
        {c.audio_script ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TtsButton
              text={c.audio_script}
              lang={lang}
              singlePlay={isSimulator}
              hideSpeed={isSimulator}
              label={
                isSimulator
                  ? "🔊 Play Official Sentence (Plays Once)"
                  : "🔊 پخش جمله دیکته"
              }
            />
            {!isSimulator && (
              <button
                type="button"
                onClick={() => setShowScriptHint((p) => !p)}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                {showScriptHint
                  ? "👁️ پنهان کردن جمله اصلی"
                  : "👁️ نمایش متن جمله (Practice Mode)"}
              </button>
            )}
          </div>
        ) : (
          <p className="text-sm text-slate-500">متن صوتی ثبت نشده است.</p>
        )}
        {!isSimulator && showScriptHint && reference && (
          <div
            dir="ltr"
            className="ltr-box p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-sm text-slate-800 dark:text-slate-200"
          >
            {reference}
          </div>
        )}
      </div>
      <div className={`${CARD} space-y-3`}>
        <textarea
          dir="ltr"
          rows={3}
          value={text}
          disabled={checked}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type the sentence exactly as you hear it (1 point per correct word)…"
          className="ltr-box w-full p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-base"
        />
        <div className="flex flex-wrap items-center gap-3">
          {!checked ? (
            <button
              type="button"
              onClick={() => {
                const res = diffWords(reference, text);
                const okCount = res.tokens.filter((t) => t.ok).length;
                setChecked(true);
                recordFibCompletion(q, okCount, res.tokens.length);
              }}
              className="px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:opacity-90 text-white text-sm font-medium shadow-sm cursor-pointer"
            >
              ✓ بررسی پاسخ (Check Answer)
            </button>
          ) : (
            <>
              <ScoreBar right={hit} total={diff?.tokens.length ?? 0} />
              <span className="text-xs text-slate-500">
                ({hit} کلمه درست از {diff?.tokens.length ?? 0} کلمه)
              </span>
              <button
                type="button"
                onClick={() => {
                  setText("");
                  setChecked(false);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm cursor-pointer"
              >
                ↺ تلاش مجدد
              </button>
            </>
          )}
        </div>
        {diff && (
          <p className="ltr-box text-base leading-relaxed">
            {diff.tokens.map((t, i) => (
              <span key={i} className={t.ok ? "text-emerald-600 font-medium" : "text-rose-600 line-through"}>
                {t.word}{" "}
              </span>
            ))}
          </p>
        )}
      </div>
      {checked && <Explanation q={q} />}
    </div>
  );
}

/* ---------------- Highlight Incorrect Words (HIW) ---------------- */

function HiwEngine({
  q,
  mode = "practice",
}: {
  q: ExamQuestion;
  mode?: "simulator" | "practice";
}) {
  const c = q.content;
  const lang = langFor(q.exam_type);
  const isSimulator = mode === "simulator";
  const passage = c.passage_text ?? "";
  const audioScript = c.audio_script ?? "";

  const wrongWordsNormalized = useMemo(() => {
    const raw = Array.isArray(c.correct_answer)
      ? c.correct_answer
      : typeof c.correct_answer === "string"
        ? [c.correct_answer]
        : [];
    return new Set(raw.map((w) => normalizeToken(w)).filter(Boolean));
  }, [c.correct_answer]);

  const tokens = useMemo(
    () => passage.split(/\s+/).filter(Boolean),
    [passage]
  );

  const audioTokens = useMemo(
    () => audioScript.split(/\s+/).filter(Boolean),
    [audioScript]
  );

  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [checked, setChecked] = useState(false);
  const [showAudioScript, setShowAudioScript] = useState(false);

  useEffect(() => {
    setSelectedIndices(new Set());
    setChecked(false);
    setShowAudioScript(false);
  }, [q.id, mode]);

  if (!passage || wrongWordsNormalized.size === 0) {
    return (
      <div className={CARD}>
        <p className="text-sm text-slate-500">
          متن یا لیست کلمات نادرست برای این سوال ثبت نشده است.
        </p>
      </div>
    );
  }

  const toggleWord = (idx: number) => {
    if (checked) return;
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      return next;
    });
  };

  let correctHits = 0;
  let wrongClicks = 0;
  tokens.forEach((tok, idx) => {
    const isActuallyWrong = wrongWordsNormalized.has(normalizeToken(tok));
    const isPicked = selectedIndices.has(idx);
    if (isPicked && isActuallyWrong) correctHits++;
    if (isPicked && !isActuallyWrong) wrongClicks++;
  });

  const totalTargets = wrongWordsNormalized.size;
  const netScore = Math.max(0, correctHits - wrongClicks);

  return (
    <div className="space-y-5">
      <div className={`${CARD} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {audioScript ? (
            <TtsButton
              text={audioScript}
              lang={lang}
              singlePlay={isSimulator}
              hideSpeed={isSimulator}
              label={
                isSimulator
                  ? "🔊 Play Official Audio (Plays Once)"
                  : "🔊 پخش فایل صوتی (Highlight Incorrect Words)"
              }
            />
          ) : (
            <p className="text-sm text-slate-500">فایل صوتی یافت نشد.</p>
          )}
          {!isSimulator && (
            <button
              type="button"
              onClick={() => setShowAudioScript((p) => !p)}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              {showAudioScript
                ? "👁️ پنهان کردن متن صوتی اصلی"
                : "👁️ نمایش متن صوتی اصلی (Practice Mode)"}
            </button>
          )}
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          🎧 همزمان با گوش دادن به فایل صوتی، روی کلماتی از متن زیر که با صدای گوینده تفاوت دارند کلیک کنید تا هایلایت شوند.{" "}
          <strong>
            (نمره‌دهی رسمی Pearson: هر انتخاب درست ۱+ امتیاز، هر انتخاب اشتباه ۱- امتیاز، حداقل نمره ۰)
          </strong>
        </p>

        {!isSimulator && showAudioScript && audioScript && (
          <div
            data-selectable-study-text="true"
            data-study-unlocked="true"
            dir="ltr"
            className="ltr-box p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-sm text-slate-700 dark:text-slate-200 leading-relaxed"
          >
            <span className="font-bold text-amber-800 dark:text-amber-300 block mb-1">
              Spoken Audio Script:
            </span>
            {audioScript}
          </div>
        )}
      </div>

      <div className={`${CARD} ltr-box space-y-4`}>
        <div className="leading-[2.3] text-lg select-none">
          {tokens.map((tok, idx) => {
            const norm = normalizeToken(tok);
            const isTargetWrongWord = wrongWordsNormalized.has(norm);
            const isSelected = selectedIndices.has(idx);
            const spokenEquivalent =
              checked && isTargetWrongWord && audioTokens[idx] && normalizeToken(audioTokens[idx]) !== norm
                ? audioTokens[idx].replace(/[.,;!?]+$/g, "")
                : null;

            let chipClass =
              "px-1.5 py-0.5 mx-0.5 rounded-md transition cursor-pointer inline-block border border-transparent hover:bg-slate-100 dark:hover:bg-slate-800";

            if (!checked) {
              if (isSelected) {
                chipClass =
                  "px-1.5 py-0.5 mx-0.5 rounded-md bg-amber-200 dark:bg-amber-700/70 text-slate-900 dark:text-white font-semibold border border-amber-400 cursor-pointer inline-block shadow-xs";
              }
            } else {
              if (isSelected && isTargetWrongWord) {
                chipClass =
                  "px-1.5 py-0.5 mx-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 font-semibold border border-emerald-500 inline-block";
              } else if (isSelected && !isTargetWrongWord) {
                chipClass =
                  "px-1.5 py-0.5 mx-0.5 rounded-md bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 line-through border border-rose-500 inline-block";
              } else if (!isSelected && isTargetWrongWord) {
                chipClass =
                  "px-1.5 py-0.5 mx-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200 border border-dashed border-indigo-500 font-semibold inline-block";
              }
            }

            return (
              <span key={idx} className="inline-flex items-baseline">
                <button
                  type="button"
                  disabled={checked}
                  onClick={() => toggleWord(idx)}
                  className={chipClass}
                >
                  {tok}
                </button>
                {checked && isTargetWrongWord && spokenEquivalent && (
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 me-1">
                    ({spokenEquivalent})
                  </span>
                )}
              </span>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {!checked ? (
          <button
            type="button"
            onClick={() => {
              setChecked(true);
              recordFibCompletion(q, netScore, totalTargets);
            }}
            className="px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:opacity-90 text-white text-sm font-medium shadow-sm cursor-pointer"
          >
            ✓ بررسی پاسخ (Check Answer)
          </button>
        ) : (
          <>
            <ScoreBar right={netScore} total={totalTargets} />
            <span className="text-xs text-slate-600 dark:text-slate-300">
              صحیح: <strong>{correctHits}+</strong> | انتخاب اشتباه (نمره منفی):{" "}
              <strong className="text-rose-600">{wrongClicks}-</strong> | امتیاز نهایی:{" "}
              <strong>
                {netScore} از {totalTargets}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedIndices(new Set());
                setChecked(false);
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm cursor-pointer"
            >
              ↺ تلاش مجدد
            </button>
          </>
        )}
      </div>

      {checked && <Explanation q={q} />}
    </div>
  );
}

export default function FibEngine({
  q,
  mode = "practice",
}: {
  q: ExamQuestion;
  mode?: "simulator" | "practice";
}) {
  if (q.task_code === "hiw") return <HiwEngine q={q} mode={mode} />;
  if (q.task_code === "ro") return <ReorderEngine q={q} mode={mode} />;
  if (q.task_code === "wfd") return <DictationEngine q={q} mode={mode} />;
  return <GapEngine q={q} mode={mode} />;
}

