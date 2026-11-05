"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { ExamQuestion, McqItem } from "@/lib/questionsRepo";
import { CARD, TtsButton, langFor } from "./shared";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

function toArray(v: string | string[] | undefined): string[] {
  if (v === undefined) return [];
  return Array.isArray(v) ? v : [v];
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

  const [picked, setPicked] = useState<Record<number, string[]>>({});
  const [locked, setLocked] = useState<Record<number, boolean>>({});
  const [showScript, setShowScript] = useState(false);

  useEffect(() => {
    setPicked({});
    setLocked({});
    setShowScript(false);
  }, [q.id]);

  if (items.length === 0) {
    return (
      <div className={CARD}>
        <p className="text-sm text-slate-500">
          این سوال گزینه‌ای ندارد؛ آن را در «مدیریت سوالات» ویرایش کنید.
        </p>
      </div>
    );
  }

  const answered = items.filter((_, i) => locked[i]).length;
  const right = items.filter((it, i) => {
    if (!locked[i]) return false;
    const want = toArray(it.correct_answer).slice().sort().join("|");
    return (picked[i] ?? []).slice().sort().join("|") === want;
  }).length;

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
      setPicked((p) => ({ ...p, [qi]: [opt] }));
      setLocked((l) => ({ ...l, [qi]: true }));
    }
  };

  const hasSource = Boolean(c.passage_text || c.document_2 || c.audio_script);

  return (
    <div className={`grid grid-cols-1 ${hasSource ? "lg:grid-cols-2" : ""} gap-5 items-start`}>
      {hasSource && (
        <div className={`${CARD} ltr-box space-y-4 lg:sticky lg:top-20 max-h-[75vh] overflow-y-auto`}>
          {c.audio_script && (
            <div dir="rtl" className="space-y-3">
              <TtsButton text={c.audio_script} lang={lang} label="🔊 پخش فایل شنیداری" />
              {mode !== "simulator" && (
                <button
                  type="button"
                  onClick={() => setShowScript((p) => !p)}
                  className="text-xs text-[var(--theme-primary)] font-medium cursor-pointer"
                >
                  {showScript ? "پنهان کردن متن" : "نمایش متن (Transcript)"}
                </button>
              )}
            </div>
          )}
          {c.audio_script && showScript && (
            <p className="text-base leading-relaxed whitespace-pre-line text-slate-600 dark:text-slate-300">
              {c.audio_script}
            </p>
          )}
          {c.passage_text && (
            <p className="text-base leading-relaxed whitespace-pre-line">{c.passage_text}</p>
          )}
          {c.document_2 && (
            <pre className="text-sm whitespace-pre-wrap p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-sans">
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
                <p className="text-xs text-slate-500">چند پاسخ درست انتخاب کنید.</p>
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
                      <span className="leading-relaxed">{o}</span>
                    </button>
                  );
                })}
              </div>
              {multi && !isLocked && (
                <button
                  type="button"
                  disabled={sel.length === 0}
                  onClick={() => setLocked((l) => ({ ...l, [qi]: true }))}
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
          <div className="ui-card dark:!bg-slate-900 !p-4 text-sm font-semibold">
            <span className="ltr-box inline-block">
              {right}/{items.length}
            </span>{" "}
            پاسخ درست
          </div>
        )}
      </div>
    </div>
  );
}

