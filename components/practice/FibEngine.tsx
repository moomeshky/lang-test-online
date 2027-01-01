"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Sparkles, Loader2 } from "lucide-react";
import type { ExamQuestion } from "@/lib/questionsRepo";
import { getSupabaseClient } from "@/lib/supabase";
import { usePlatform } from "@/components/PlatformContext";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { recordLocalQuestionAttempt } from "@/lib/submissionsRepo";
import PteCoreMediaPlayer from "./PteCoreMediaPlayer";
import {
  CARD,
  TtsButton,
  countWords,
  diffWords,
  langFor,
  normalizeToken,
} from "./shared";

const PTE_FIB_INSTRUCTIONS: Record<string, string> = {
  fib_rw:
    "Below is a text with blanks. Click on each blank, a list of choices will appear. Select the appropriate answer choice for each blank.",
  fib_r:
    "In the text below some words are missing. Drag words from the box below to the appropriate place in the text. To undo an answer choice, drag the word back to the box below the text.",
  ro: "The text boxes in the left panel have been placed in a random order. Restore the original order by dragging the text boxes from the left panel to the right panel.",
  fib_l:
    "You will hear a recording. Type the missing words in each blank.",
  hiw: "You will hear a recording. Below is a transcription of the recording. Some words in the transcription differ from what the speaker said. Please click on the words that are different.",
  wfd: "You will hear a sentence. Type the sentence in the box below exactly as you hear it. Write as much of the sentence as you can. You will hear the sentence only once.",
};

function recordFibCompletion(q: ExamQuestion, right: number, total: number) {
  markQuestionAsSolved(q.id);
  const pct = total > 0 ? Math.round((right / total) * 100) : 0;
  const isPteObjective =
    q.exam_type === "pte" &&
    ["fib_rw", "fib_r", "fib_l", "ro", "hiw"].includes(
      String(q.task_code || "").toLowerCase().replace(/-/g, "_")
    );
  const storedScore = isPteObjective
    ? pct
    : Math.max(10, Math.round(10 + (pct / 100) * 80));
  const clb =
    pct >= 90 ? "CLB 10" : pct >= 80 ? "CLB 9" : pct >= 65 ? "CLB 8" : pct >= 50 ? "CLB 7" : "CLB 6";
  recordLocalQuestionAttempt({
    questionId: q.id,
    score: storedScore,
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

function Explanation({
  q,
  allowOnDemand = true,
}: {
  q: ExamQuestion;
  allowOnDemand?: boolean;
}) {
  const [generated, setGenerated] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState("");
  const { openAuthModal } = usePlatform();

  useEffect(() => {
    setGenerated("");
    setLoading(false);
    setErrMsg("");
  }, [q.id]);

  const resolved = (generated || q.content.explanation_fa || "").trim();

  if (resolved) {
    return (
      <div
        dir="rtl"
        className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200/80 dark:border-indigo-800/60 text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-line space-y-1"
      >
        <div className="font-extrabold text-indigo-700 dark:text-indigo-300">
          💡 توضیح فارسی پاسخ:
        </div>
        <p>{resolved}</p>
      </div>
    );
  }

  if (!allowOnDemand) return null;

  const handleRequest = async () => {
    setLoading(true);
    setErrMsg("");
    try {
      const sb = getSupabaseClient();
      const token = (await sb?.auth.getSession())?.data.session?.access_token;
      if (!token) {
        openAuthModal?.();
        setErrMsg("برای مشاهده توضیح فارسی پاسخ لطفاً ابتدا وارد حساب کاربری شوید.");
        return;
      }
      const res = await fetch("/api/ai/explain-question", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ questionId: q.id, itemIndex: 0 }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.explanation_fa) {
        throw new Error(data?.error || "خطا در دریافت توضیح فارسی");
      }
      setGenerated(String(data.explanation_fa));
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : "خطا در دریافت توضیح فارسی");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div dir="rtl" className="pt-1 space-y-1.5">
      <button
        type="button"
        disabled={loading}
        onClick={handleRequest}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/70 text-xs font-bold transition cursor-pointer disabled:opacity-60"
      >
        {loading ? (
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
      {errMsg && (
        <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
          {errMsg}
        </p>
      )}
    </div>
  );
}

function ScoreBar({
  right,
  total,
  hidePct = false,
}: {
  right: number;
  total: number;
  hidePct?: boolean;
}) {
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
        {hidePct ? `${right}/${total}` : `${right}/${total} · ${pct}%`}
      </span>
    </div>
  );
}

/**
 * Resolves the canonical ordered paragraph list for PTE Core Re-order Paragraphs (RO)
 * from any supported schema:
 *  - content.reorder_items: string[]
 *  - content.paragraphs: [{ label?: string, id?: string, text?: string }] + content.correct_order: string[]
 *  - content.items / content.sentences + content.correct_order / content.correct_answer
 */
function resolveReorderCorrectItems(content: Record<string, any>): string[] {
  if (Array.isArray(content.reorder_items) && content.reorder_items.length >= 2) {
    const cleaned = content.reorder_items.map((x: any) => String(x || "").trim()).filter(Boolean);
    if (cleaned.length >= 2) return cleaned;
  }

  const rawList: any[] = Array.isArray(content.paragraphs)
    ? content.paragraphs
    : Array.isArray(content.items)
    ? content.items
    : Array.isArray(content.sentences)
    ? content.sentences
    : [];

  if (rawList.length < 2) return [];

  const normalized = rawList
    .map((p: any, idx: number) => {
      if (typeof p === "string") {
        return { key: String(idx + 1), altKey: String.fromCharCode(65 + idx), text: p.trim() };
      }
      const text = String(p?.text ?? p?.content ?? "").trim();
      const key = String(p?.label ?? p?.id ?? idx + 1).trim();
      const altKey = String(p?.id ?? p?.label ?? String.fromCharCode(65 + idx)).trim();
      return { key, altKey, text };
    })
    .filter((x) => x.text.length > 0);

  if (normalized.length < 2) return [];

  const rawOrder: any[] = Array.isArray(content.correct_order)
    ? content.correct_order
    : Array.isArray(content.correct_answer)
    ? content.correct_answer
    : [];

  if (rawOrder.length >= 2) {
    const ordered: string[] = [];
    const usedIndices = new Set<number>();
    for (const token of rawOrder) {
      const t = String(token ?? "").trim();
      if (!t) continue;
      let matchIdx = normalized.findIndex(
        (item, i) =>
          !usedIndices.has(i) &&
          (item.key.toLowerCase() === t.toLowerCase() || item.altKey.toLowerCase() === t.toLowerCase())
      );
      if (matchIdx < 0 && /^\d+$/.test(t)) {
        const oneBased = Number(t) - 1;
        if (oneBased >= 0 && oneBased < normalized.length && !usedIndices.has(oneBased)) {
          matchIdx = oneBased;
        }
      }
      if (matchIdx >= 0) {
        usedIndices.add(matchIdx);
        ordered.push(normalized[matchIdx].text);
      }
    }
    if (ordered.length === normalized.length) {
      return ordered;
    }
  }

  return normalized.map((x) => x.text);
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
  const isPte = q.exam_type === "pte";
  const gaps = useMemo<Array<{ index: number; options: string[]; answer: string }>>(() => {
    if (Array.isArray(c.dropdown_gaps) && c.dropdown_gaps.length > 0) {
      return c.dropdown_gaps.map((g) => ({
        index: g.index,
        options: Array.isArray(g.options) ? g.options : [],
        answer: g.answer,
      }));
    }
    const rawBlanks = (c as any).blanks;
    if (Array.isArray(rawBlanks) && rawBlanks.length > 0) {
      return rawBlanks.map((b: any, i: number) => ({
        index: Number(b?.index ?? i + 1),
        options: Array.isArray(b?.options) ? b.options.map((x: any) => String(x || "")) : [],
        answer: String(b?.correct_answer ?? b?.answer ?? "").trim(),
      }));
    }
    return [];
  }, [c]);
  const lang = langFor(q.exam_type);
  const isSimulator = mode === "simulator";
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [active, setActive] = useState<number | null>(null);
  const [dragOverGap, setDragOverGap] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    setAnswers({});
    setActive(null);
    setDragOverGap(null);
    setChecked(false);
    setShowHint(false);
  }, [q.id, mode]);

  const normalizedPassage = useMemo(
    () => (c.passage_text ?? "").replace(/\[\[BLANK:(\d+)\]\]/gi, "{{$1}}"),
    [c.passage_text]
  );

  const parts = useMemo(
    () => normalizedPassage.split(/(\{\{\d+\}\})/g),
    [normalizedPassage]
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

  const fillFromBank = (word: string, targetIdx?: number) => {
    const target =
      targetIdx ?? active ?? gaps.find((g) => !answers[g.index])?.index ?? null;
    if (target === null) return;
    setAnswers((a) => {
      const next = { ...a };
      // If word was already placed in another gap, clear that old gap
      for (const [k, v] of Object.entries(next)) {
        if (v === word) delete next[Number(k)];
      }
      next[target] = word;
      return next;
    });
    setActive(null);
  };

  const removeFromGap = (gapIdx: number) => {
    setAnswers((a) => {
      const next = { ...a };
      delete next[gapIdx];
      return next;
    });
  };

  const pteInstruction = isPte ? PTE_FIB_INSTRUCTIONS[code] : undefined;

  return (
    <div className="space-y-5">
      {pteInstruction && (
        <div
          dir="ltr"
          className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 leading-relaxed"
        >
          {pteInstruction}
        </div>
      )}

      {code === "fib_l" && c.audio_script && (
        isPte ? (
          <div className="space-y-3">
            <PteCoreMediaPlayer
              text={c.audio_script}
              audioUrl={c.audio_url}
              lang={lang}
              singlePlay={isSimulator}
              countdownSeconds={5}
              centered
              resetKey={`${q.id}-${mode}`}
            />
            {!isSimulator && (c.fa_translation || c.explanation_fa) && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setShowHint((p) => !p)}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  {showHint ? "پنهان کردن راهنمای تمرین" : "💡 راهنمای تمرین آزاد"}
                </button>
              </div>
            )}
            {!isSimulator && showHint && (
              <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-slate-700 dark:text-slate-200 space-y-1">
                {c.fa_translation && <p>{c.fa_translation}</p>}
                {c.explanation_fa && <p className="whitespace-pre-line">{c.explanation_fa}</p>}
              </div>
            )}
          </div>
        ) : (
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
        )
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
              const filledWord = answers[idx];
              control = (
                <button
                  type="button"
                  disabled={checked}
                  draggable={isPte && Boolean(filledWord) && !checked}
                  onDragStart={(e) => {
                    if (!filledWord || checked) return;
                    e.dataTransfer.setData("text/plain", JSON.stringify({ word: filledWord, fromGap: idx }));
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => {
                    if (!isPte || checked) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (dragOverGap !== idx) setDragOverGap(idx);
                  }}
                  onDragLeave={() => {
                    if (dragOverGap === idx) setDragOverGap(null);
                  }}
                  onDrop={(e) => {
                    if (!isPte || checked) return;
                    e.preventDefault();
                    setDragOverGap(null);
                    try {
                      const raw = e.dataTransfer.getData("text/plain");
                      const parsed = JSON.parse(raw) as { word?: string };
                      if (parsed?.word) fillFromBank(parsed.word, idx);
                    } catch {}
                  }}
                  onClick={() =>
                    filledWord ? removeFromGap(idx) : setActive(idx)
                  }
                  className={`mx-1 min-w-28 h-9 px-3 rounded-md border-2 text-base font-medium cursor-pointer transition ${
                    dragOverGap === idx
                      ? "border-amber-500 bg-amber-100/80 dark:bg-amber-900/40"
                      : filledWord
                      ? `${border} shadow-2xs`
                      : `${border} border-dashed`
                  }`}
                >
                  {filledWord || (isPte ? "\u00A0" : `(${idx})`)}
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
        isPte ? (
          <div
            dir="ltr"
            onDragOver={(e) => {
              if (checked) return;
              e.preventDefault();
            }}
            onDrop={(e) => {
              if (checked) return;
              e.preventDefault();
              try {
                const raw = e.dataTransfer.getData("text/plain");
                const parsed = JSON.parse(raw) as { fromGap?: number };
                if (typeof parsed?.fromGap === "number") {
                  removeFromGap(parsed.fromGap);
                }
              } catch {}
            }}
            className={`${CARD} !p-4 ltr-box bg-slate-50/80 dark:bg-slate-900/80 border-2 border-slate-300 dark:border-slate-700`}
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {c.options.map((w) => {
                const isUsed = used.has(w);
                return (
                  <button
                    key={w}
                    type="button"
                    disabled={checked || isUsed}
                    draggable={!checked && !isUsed}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", JSON.stringify({ word: w }));
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onClick={() => fillFromBank(w)}
                    className={`px-3 py-2 rounded-md border text-sm font-medium text-center transition ${
                      isUsed
                        ? "border-dashed border-slate-300 dark:border-slate-700 text-transparent bg-slate-100/60 dark:bg-slate-800/40 select-none cursor-default"
                        : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-2xs hover:border-indigo-400 hover:bg-indigo-50/40 cursor-grab active:cursor-grabbing"
                    }`}
                  >
                    {w}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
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
        )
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
  const correct = useMemo(() => resolveReorderCorrectItems(q.content as Record<string, any>), [q.content]);
  const isPte = q.exam_type === "pte";
  const isSimulator = mode === "simulator";
  const [order, setOrder] = useState<string[]>([]);
  // Official PTE Core 2-panel state (Source LEFT, Target RIGHT)
  const [sourceItems, setSourceItems] = useState<string[]>([]);
  const [targetItems, setTargetItems] = useState<string[]>([]);
  const [selectedPanel, setSelectedPanel] = useState<"source" | "target" | null>(null);
  const [selectedText, setSelectedText] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    let s = shuffle(correct);
    if (correct.length > 1 && s.join() === correct.join()) s = shuffle(correct);
    setOrder(s);
    setSourceItems(s);
    setTargetItems([]);
    setSelectedPanel(null);
    setSelectedText(null);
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

  // Official Pearson PTE Core 2-panel Source/Target Reorder UI
  if (isPte) {
    const moveToTarget = (item: string, insertAt?: number) => {
      if (checked) return;
      setSourceItems((prev) => prev.filter((x) => x !== item));
      setTargetItems((prev) => {
        const cleaned = prev.filter((x) => x !== item);
        if (typeof insertAt === "number" && insertAt >= 0 && insertAt <= cleaned.length) {
          const next = [...cleaned];
          next.splice(insertAt, 0, item);
          return next;
        }
        return [...cleaned, item];
      });
      setSelectedPanel("target");
      setSelectedText(item);
    };

    const moveToSource = (item: string) => {
      if (checked) return;
      setTargetItems((prev) => prev.filter((x) => x !== item));
      setSourceItems((prev) => (prev.includes(item) ? prev : [...prev, item]));
      setSelectedPanel("source");
      setSelectedText(item);
    };

    const moveTargetUpDown = (delta: -1 | 1) => {
      if (checked || selectedPanel !== "target" || !selectedText) return;
      setTargetItems((prev) => {
        const idx = prev.indexOf(selectedText);
        const nextIdx = idx + delta;
        if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
        const copy = [...prev];
        [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
        return copy;
      });
    };

    const isTargetPairCorrect = (i: number) => {
      if (i < 0 || i >= targetItems.length - 1) return false;
      const pos = correct.indexOf(targetItems[i]);
      return pos >= 0 && correct[pos + 1] === targetItems[i + 1];
    };

    const targetPairs = targetItems.slice(0, -1).filter((_, i) => isTargetPairCorrect(i)).length;
    const selectedTargetIdx =
      selectedPanel === "target" && selectedText ? targetItems.indexOf(selectedText) : -1;

    return (
      <div className="space-y-4">
        <div
          dir="ltr"
          className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 leading-relaxed"
        >
          {PTE_FIB_INSTRUCTIONS.ro}
        </div>

        {/* 2-Panel Source (LEFT) + Center Move Arrows + Target (RIGHT) + Far-Right Up/Down Arrows */}
        <div dir="ltr" className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr_auto] gap-3 items-stretch">
          {/* SOURCE PANEL (LEFT) */}
          <div
            onDragOver={(e) => {
              if (!checked) e.preventDefault();
            }}
            onDrop={(e) => {
              if (checked) return;
              e.preventDefault();
              try {
                const payload = JSON.parse(e.dataTransfer.getData("text/plain")) as { item?: string };
                if (payload?.item) moveToSource(payload.item);
              } catch {}
            }}
            className="rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/80 p-3 flex flex-col gap-2.5 min-h-[280px]"
          >
            <div className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700 pb-1.5">
              Source
            </div>
            {sourceItems.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400 italic">
                All paragraphs moved to Target
              </div>
            ) : (
              sourceItems.map((item) => {
                const isSel = selectedPanel === "source" && selectedText === item;
                return (
                  <div
                    key={item}
                    draggable={!checked}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", JSON.stringify({ item, from: "source" }));
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onClick={() => {
                      if (checked) return;
                      setSelectedPanel("source");
                      setSelectedText(item);
                    }}
                    onDoubleClick={() => moveToTarget(item)}
                    className={`p-3 rounded-lg border text-sm leading-relaxed transition cursor-grab active:cursor-grabbing ${
                      isSel
                        ? "border-amber-400 bg-amber-100/90 dark:bg-amber-900/50 text-slate-900 dark:text-amber-50 shadow-xs"
                        : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 hover:border-indigo-300"
                    }`}
                  >
                    {item}
                  </div>
                );
              })
            )}
          </div>

          {/* CENTER LEFT/RIGHT ARROWS */}
          <div className="flex lg:flex-col items-center justify-center gap-2 py-1">
            <button
              type="button"
              disabled={checked || selectedPanel !== "source" || !selectedText}
              onClick={() => selectedText && moveToTarget(selectedText)}
              aria-label="Move selected paragraph to Target"
              title="Move to Target"
              className="w-10 h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold disabled:opacity-35 cursor-pointer"
            >
              →
            </button>
            <button
              type="button"
              disabled={checked || selectedPanel !== "target" || !selectedText}
              onClick={() => selectedText && moveToSource(selectedText)}
              aria-label="Move selected paragraph back to Source"
              title="Move to Source"
              className="w-10 h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold disabled:opacity-35 cursor-pointer"
            >
              ←
            </button>
          </div>

          {/* TARGET PANEL (RIGHT) */}
          <div
            onDragOver={(e) => {
              if (!checked) e.preventDefault();
            }}
            onDrop={(e) => {
              if (checked) return;
              e.preventDefault();
              try {
                const payload = JSON.parse(e.dataTransfer.getData("text/plain")) as { item?: string };
                if (payload?.item) moveToTarget(payload.item);
              } catch {}
            }}
            className="rounded-xl border-2 border-indigo-300/80 dark:border-indigo-700/70 bg-white dark:bg-slate-900/90 p-3 flex flex-col gap-2.5 min-h-[280px]"
          >
            <div className="text-xs font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-300 border-b border-slate-200 dark:border-slate-700 pb-1.5">
              Target
            </div>
            {targetItems.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400 italic text-center px-4">
                Drag paragraphs here or select from Source and click →
              </div>
            ) : (
              targetItems.map((item, idx) => {
                const isSel = selectedPanel === "target" && selectedText === item;
                const ok = checked && correct[idx] === item;
                const bad = checked && correct[idx] !== item;
                const pairOkWithNext =
                  checked && idx < targetItems.length - 1 && isTargetPairCorrect(idx);
                return (
                  <React.Fragment key={item}>
                    <div
                      draggable={!checked}
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/plain", JSON.stringify({ item, from: "target" }));
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onDragOver={(e) => {
                        if (!checked) e.preventDefault();
                      }}
                      onDrop={(e) => {
                        if (checked) return;
                        e.preventDefault();
                        e.stopPropagation();
                        try {
                          const payload = JSON.parse(e.dataTransfer.getData("text/plain")) as { item?: string };
                          if (payload?.item && payload.item !== item) {
                            moveToTarget(payload.item, idx);
                          }
                        } catch {}
                      }}
                      onClick={() => {
                        if (checked) return;
                        setSelectedPanel("target");
                        setSelectedText(item);
                      }}
                      className={`p-3 rounded-lg border text-sm leading-relaxed transition cursor-grab active:cursor-grabbing ${
                        ok
                          ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40"
                          : bad
                          ? "border-rose-400 bg-rose-50/60 dark:bg-rose-950/30"
                          : isSel
                          ? "border-amber-400 bg-amber-100/90 dark:bg-amber-900/50 text-slate-900 dark:text-amber-50 shadow-xs"
                          : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 hover:border-indigo-300"
                      }`}
                    >
                      <span className="font-mono text-xs text-slate-400 me-2">{idx + 1}.</span>
                      {item}
                      {checked && (
                        <p className="text-[11px] font-semibold text-slate-500 mt-1">
                          {ok
                            ? "✓ Exact position"
                            : `Original position: #${correct.indexOf(item) + 1}`}
                        </p>
                      )}
                    </div>
                    {checked && idx < targetItems.length - 1 && (
                      <div className="flex justify-center">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            pairOkWithNext
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                              : "bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
                          }`}
                        >
                          {pairOkWithNext ? "🔗 Adjacent Pair (+1)" : "⛓️‍💥 Not Adjacent (0)"}
                        </span>
                      </div>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </div>

          {/* FAR-RIGHT UP/DOWN REORDER ARROWS FOR TARGET */}
          <div className="flex lg:flex-col items-center justify-center gap-2 py-1">
            <button
              type="button"
              disabled={checked || selectedTargetIdx <= 0}
              onClick={() => moveTargetUpDown(-1)}
              aria-label="Move Target item up"
              title="Move Up"
              className="w-10 h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold disabled:opacity-35 cursor-pointer"
            >
              ↑
            </button>
            <button
              type="button"
              disabled={checked || selectedTargetIdx < 0 || selectedTargetIdx >= targetItems.length - 1}
              onClick={() => moveTargetUpDown(1)}
              aria-label="Move Target item down"
              title="Move Down"
              className="w-10 h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold disabled:opacity-35 cursor-pointer"
            >
              ↓
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!checked ? (
            <>
              <button
                type="button"
                disabled={targetItems.length < 2}
                onClick={() => {
                  setChecked(true);
                  recordFibCompletion(q, targetPairs, correct.length - 1);
                }}
                className="px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:opacity-90 text-white text-sm font-medium shadow-sm disabled:opacity-50 cursor-pointer"
              >
                ✓ بررسی پاسخ (Check Answer)
              </button>
              {!isSimulator && q.content.explanation_fa && (
                <button
                  type="button"
                  onClick={() => setShowHint((p) => !p)}
                  className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
                >
                  {showHint ? "پنهان کردن راهنمای منطقی" : "💡 راهنمای زنجیره منطقی (Practice)"}
                </button>
              )}
            </>
          ) : (
            <>
              <ScoreBar right={targetPairs} total={correct.length - 1} hidePct />
              <span className="text-xs text-slate-500">
                امتیاز جفت‌های متوالی (Adjacent Pairs: {targetPairs}/{correct.length - 1})
              </span>
              <button
                type="button"
                onClick={() => {
                  const s = shuffle(correct);
                  setSourceItems(s);
                  setTargetItems([]);
                  setSelectedPanel(null);
                  setSelectedText(null);
                  setChecked(false);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm cursor-pointer"
              >
                ↺ تلاش مجدد
              </button>
            </>
          )}
        </div>
        {checked && (
          <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/60 space-y-2.5">
            <div dir="rtl" className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
              ✓ ترتیب صحیح پاراگراف‌ها (Correct Order):
            </div>
            <ol dir="ltr" className="space-y-2 text-xs sm:text-sm text-slate-800 dark:text-slate-100">
              {correct.map((para, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 p-2.5 rounded-lg bg-white/85 dark:bg-slate-900/70 border border-emerald-200/70 dark:border-emerald-900/60"
                >
                  <span className="w-5 h-5 rounded-md bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span className="leading-relaxed">{para}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
        {(checked || (!isSimulator && showHint)) && (
          <Explanation q={q} allowOnDemand={checked} />
        )}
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
            <ScoreBar right={pairs} total={correct.length - 1} hidePct />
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
  const isPte = q.exam_type === "pte";
  const lang = langFor(q.exam_type);
  const isSimulator = mode === "simulator";
  const reference =
    (typeof c.correct_answer === "string" ? c.correct_answer : undefined) ??
    c.audio_script ??
    "";
  const [text, setText] = useState("");
  const [checked, setChecked] = useState(false);
  const [showScriptHint, setShowScriptHint] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const clipFallbackRef = useRef<string>("");

  useEffect(() => {
    setText("");
    setChecked(false);
    setShowScriptHint(false);
  }, [q.id, mode]);

  const handleCut = async () => {
    const ta = textareaRef.current;
    if (!ta || checked) return;
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    if (start === end) return;
    const selected = text.slice(start, end);
    clipFallbackRef.current = selected;
    try {
      await navigator.clipboard?.writeText(selected);
    } catch {}
    setText(text.slice(0, start) + text.slice(end));
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(start, start);
    });
  };

  const handleCopy = async () => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    if (start === end) return;
    const selected = text.slice(start, end);
    clipFallbackRef.current = selected;
    try {
      await navigator.clipboard?.writeText(selected);
    } catch {}
    ta.focus();
  };

  const handlePaste = async () => {
    const ta = textareaRef.current;
    if (checked) return;
    let clip = clipFallbackRef.current;
    try {
      const fromNav = await navigator.clipboard?.readText();
      if (typeof fromNav === "string" && fromNav.length > 0) clip = fromNav;
    } catch {}
    if (!clip) return;
    if (!ta) {
      setText((prev) => prev + clip);
      return;
    }
    const start = ta.selectionStart ?? text.length;
    const end = ta.selectionEnd ?? text.length;
    setText(text.slice(0, start) + clip + text.slice(end));
    const caret = start + clip.length;
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(caret, caret);
    });
  };

  const diff = checked ? diffWords(reference, text) : null;
  const hit = diff ? diff.tokens.filter((t) => t.ok).length : 0;
  const totalWordCount = countWords(text);

  return (
    <div className="space-y-5">
      {isPte && (
        <div
          dir="ltr"
          className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 leading-relaxed"
        >
          {PTE_FIB_INSTRUCTIONS.wfd}
        </div>
      )}

      {isPte ? (
        <div className="space-y-3">
          {c.audio_script ? (
            <>
              <PteCoreMediaPlayer
                text={c.audio_script}
                audioUrl={c.audio_url}
                lang={lang}
                singlePlay={isSimulator}
                countdownSeconds={4}
                centered
                resetKey={`${q.id}-${mode}`}
              />
              {!isSimulator && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setShowScriptHint((p) => !p)}
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    {showScriptHint
                      ? "👁️ پنهان کردن جمله اصلی"
                      : "👁️ نمایش متن جمله (Practice Mode)"}
                  </button>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-500 text-center">متن صوتی ثبت نشده است.</p>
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
      ) : (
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
      )}

      <div className={`${CARD} space-y-3`}>
        <textarea
          ref={textareaRef}
          dir="ltr"
          rows={4}
          value={text}
          disabled={checked}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type the sentence exactly as you hear it (1 point per correct word)…"
          className="ltr-box w-full p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-base"
        />
        {isPte && (
          <div dir="ltr" className="space-y-2">
            {/* Official Pearson Cut (left) / Copy (center) / Paste (right) */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs">
              <button
                type="button"
                disabled={checked}
                onClick={handleCut}
                className="px-4 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition cursor-pointer"
              >
                Cut
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="px-4 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Copy
              </button>
              <button
                type="button"
                disabled={checked}
                onClick={handlePaste}
                className="px-4 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition cursor-pointer"
              >
                Paste
              </button>
            </div>
            <div className="text-left text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums px-1">
              Total Word Count: <span className="font-extrabold text-indigo-600 dark:text-indigo-400">{totalWordCount}</span>
            </div>
          </div>
        )}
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
  const isPte = q.exam_type === "pte";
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
      {isPte && (
        <div
          dir="ltr"
          className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 leading-relaxed"
        >
          {PTE_FIB_INSTRUCTIONS.hiw}
        </div>
      )}

      {isPte ? (
        <div className="space-y-3">
          {audioScript ? (
            <PteCoreMediaPlayer
              text={audioScript}
              audioUrl={c.audio_url}
              lang={lang}
              singlePlay={isSimulator}
              countdownSeconds={5}
              centered
              resetKey={`${q.id}-${mode}`}
            />
          ) : (
            <p className="text-sm text-slate-500 text-center">فایل صوتی یافت نشد.</p>
          )}
          {!isSimulator && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setShowAudioScript((p) => !p)}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                {showAudioScript
                  ? "👁️ پنهان کردن متن صوتی اصلی"
                  : "👁️ نمایش متن صوتی اصلی (Practice Mode)"}
              </button>
            </div>
          )}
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
      ) : (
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
      )}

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

