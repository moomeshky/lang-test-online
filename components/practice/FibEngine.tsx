"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { ExamQuestion } from "@/lib/questionsRepo";
import {
  CARD,
  TtsButton,
  diffWords,
  langFor,
  normalizeToken,
} from "./shared";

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

function GapEngine({ q }: { q: ExamQuestion }) {
  const c = q.content;
  const code = q.task_code;
  const gaps = c.dropdown_gaps ?? [];
  const lang = langFor(q.exam_type);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [active, setActive] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    setAnswers({});
    setActive(null);
    setChecked(false);
  }, [q.id]);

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
        <div className={CARD}>
          <TtsButton text={c.audio_script} lang={lang} label="🔊 پخش متن شنیداری" />
        </div>
      )}

      <div className={`${CARD} ltr-box`}>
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
          <button
            type="button"
            onClick={() => setChecked(true)}
            className="px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:opacity-90 text-white text-sm font-medium shadow-sm cursor-pointer"
          >
            ✓ بررسی پاسخ (Check Answer)
          </button>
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
      {checked && <Explanation q={q} />}
    </div>
  );
}

/* ---------------- Re-order Paragraphs ---------------- */

function ReorderEngine({ q }: { q: ExamQuestion }) {
  const correct = q.content.reorder_items ?? [];
  const [order, setOrder] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let s = shuffle(correct);
    if (correct.length > 1 && s.join() === correct.join()) s = shuffle(correct);
    setOrder(s);
    setChecked(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.id]);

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

  const pairs = order.slice(0, -1).filter((t, i) => {
    const pos = correct.indexOf(t);
    return pos >= 0 && correct[pos + 1] === order[i + 1];
  }).length;

  return (
    <div className="space-y-5">
      <ol className="space-y-3">
        {order.map((t, i) => {
          const ok = checked && correct[i] === t;
          const bad = checked && correct[i] !== t;
          return (
            <li
              key={t}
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
              <p className="ltr-box flex-1 text-base leading-relaxed">
                <span className="font-mono text-xs text-slate-400 me-2">{i + 1}.</span>
                {t}
              </p>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-3">
        {!checked ? (
          <button
            type="button"
            onClick={() => setChecked(true)}
            className="px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:opacity-90 text-white text-sm font-medium shadow-sm cursor-pointer"
          >
            ✓ بررسی پاسخ (Check Answer)
          </button>
        ) : (
          <>
            <ScoreBar right={pairs} total={correct.length - 1} />
            <span className="text-xs text-slate-500">Adjacent pairs</span>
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

function DictationEngine({ q }: { q: ExamQuestion }) {
  const c = q.content;
  const lang = langFor(q.exam_type);
  const reference =
    (typeof c.correct_answer === "string" ? c.correct_answer : undefined) ??
    c.audio_script ??
    "";
  const [text, setText] = useState("");
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    setText("");
    setChecked(false);
  }, [q.id]);

  const diff = checked ? diffWords(reference, text) : null;
  const hit = diff ? diff.tokens.filter((t) => t.ok).length : 0;

  return (
    <div className="space-y-5">
      <div className={CARD}>
        {c.audio_script ? (
          <TtsButton text={c.audio_script} lang={lang} label="🔊 پخش جمله" />
        ) : (
          <p className="text-sm text-slate-500">متن صوتی ثبت نشده است.</p>
        )}
      </div>
      <div className={`${CARD} space-y-3`}>
        <textarea
          dir="ltr"
          rows={3}
          value={text}
          disabled={checked}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type what you hear…"
          className="ltr-box w-full p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-base"
        />
        <div className="flex flex-wrap items-center gap-3">
          {!checked ? (
            <button
              type="button"
              onClick={() => setChecked(true)}
              className="px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:opacity-90 text-white text-sm font-medium shadow-sm cursor-pointer"
            >
              ✓ بررسی پاسخ (Check Answer)
            </button>
          ) : (
            <>
              <ScoreBar right={hit} total={diff?.tokens.length ?? 0} />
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
              <span key={i} className={t.ok ? "text-emerald-600" : "text-rose-600 line-through"}>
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

export default function FibEngine({
  q,
  mode = "practice",
}: {
  q: ExamQuestion;
  mode?: "simulator" | "practice";
}) {
  if (q.task_code === "ro") return <ReorderEngine q={q} />;
  if (q.task_code === "wfd") return <DictationEngine q={q} />;
  return <GapEngine q={q} />;
}

