"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Copy, Scissors, ClipboardPaste } from "lucide-react";
import type { ExamQuestion } from "@/lib/questionsRepo";
import type { AssembledMockSlot, MockItemAnswer } from "@/lib/mockEngine";
import PteCoreMediaPlayer from "@/components/practice/PteCoreMediaPlayer";
import ExamAudioRecorder from "@/components/common/ExamAudioRecorder";
import PteChartVisual from "@/components/practice/PteChartVisual";
import { PTE_SPEAKING_SILENCE_AUTO_STOP_SECONDS } from "@/data/pteCoreOfficialSpec";

export interface MockItemRendererProps {
  slot: AssembledMockSlot;
  question: ExamQuestion | undefined;
  initialAnswer?: MockItemAnswer;
  onAnswerChange: (answer: MockItemAnswer) => void;
}

const TASK_INSTRUCTIONS: Record<string, string> = {
  ra: "Look at the text below. In 35 seconds, you must read this text aloud as naturally and clearly as possible. You have 40 seconds to read aloud.",
  rs: "You will hear a sentence. Please repeat the sentence exactly as you hear it. You will hear the sentence only once.",
  di: "Look at the chart/diagram below. In 25 seconds, please speak into the microphone and describe in detail what the image is showing. You will have 40 seconds to give your response.",
  rts: "Listen to and read a description of a situation. You will have 20 seconds to think about your answer. Then you will hear a beep. You will have 40 seconds to answer.",
  asq: "You will hear a question. Please give a simple and short answer. Often just one or a few words is enough.",
  swt: "Read the passage below and summarize it using between 25 and 50 words. You may write one or more complete sentences. You have 10 minutes to finish this task.",
  we: "Read the prompt below and write an email of 80–120 words addressing all bullet points. You have 9 minutes to finish this task.",
  fib_rw: "Below is a text with blanks. Click on each blank, a list of choices will appear. Select the appropriate answer choice for each blank.",
  mcm_r: "Read the text and answer the question by selecting all the correct responses. More than one response is correct.",
  ro: "The text boxes in the left panel have been placed in a random order. Restore the original order by dragging the text boxes from the left panel to the right panel.",
  fib_r: "In the text below some words are missing. Drag words from the box below to the appropriate place in the text. To undo an answer choice, drag the word back to the box below the text.",
  mcs_r: "Read the text and answer the multiple-choice question by selecting the correct response. Only one response is correct.",
  sst: "You will hear a short report. Write a summary for a fellow student who was not present. You should write 20–30 words. You have 8 minutes to finish this task.",
  mcm_l: "Listen to the recording and answer the question by selecting all the correct responses. You will need to select more than one response.",
  fib_l: "You will hear a recording. Type the missing words in each blank.",
  mcs_l: "Listen to the recording and answer the multiple-choice question by selecting the correct response. Only one response is correct.",
  smw: "You will hear a recording. At the end of the recording the last word or group of words has been replaced by a beep. Select the correct option to complete the recording.",
  hiw: "You will hear a recording. Below is a transcription of the recording. Some words in the transcription differ from what the speaker said. Click on the words that are different.",
  wfd: "You will hear a sentence. Type the sentence in the box below exactly as you hear it. Write as much of the sentence as you can. You will hear the sentence only once.",
};

export default function MockItemRenderer({
  slot,
  question,
  initialAnswer,
  onAnswerChange,
}: MockItemRendererProps) {
  const tc = slot.taskCode.toLowerCase();
  const c = (question?.content || {}) as Record<string, any>;
  const instruction = TASK_INSTRUCTIONS[tc] || String(c.prompt_text || "");

  // Shared answer state per slot
  const [textVal, setTextVal] = useState(initialAnswer?.text || "");
  const [selectedOpts, setSelectedOpts] = useState<string[]>(initialAnswer?.selectedOptions || []);
  const [blanksVal, setBlanksVal] = useState<Record<number, string>>(initialAnswer?.blanks || {});
  const [highlightedIndices, setHighlightedIndices] = useState<number[]>([]);
  const [draggingWord, setDraggingWord] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const clipboardRef = useRef<string>("");

  // RO panels
  const roItems = useMemo(() => {
    if (tc !== "ro") return [] as Array<{ id: string; text: string }>;
    const raw = Array.isArray(c.paragraphs) ? c.paragraphs : [];
    const list = raw.map((p: any, i: number) => ({
      id: String(p?.id ?? p?.label ?? i + 1),
      text: String(p?.text ?? p ?? ""),
    }));
    // Deterministic shuffle by questionId so order isn't trivially A,B,C,D
    const seeded = [...list].sort((a, b) =>
      `${slot.questionId}:${a.id}`.localeCompare(`${slot.questionId}:${b.id}`)
    );
    return seeded;
  }, [tc, c.paragraphs, slot.questionId]);

  const [roTargetIds, setRoTargetIds] = useState<string[]>(initialAnswer?.orderedIds || []);
  const [roSelectedId, setRoSelectedId] = useState<string | null>(null);

  // Reset local inputs whenever slot changes
  useEffect(() => {
    setTextVal(initialAnswer?.text || "");
    setSelectedOpts(initialAnswer?.selectedOptions || []);
    setBlanksVal(initialAnswer?.blanks || {});
    setRoTargetIds(initialAnswer?.orderedIds || []);
    setRoSelectedId(null);
    setHighlightedIndices([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slot.slotIndex, slot.questionId]);

  const emit = (patch: Partial<MockItemAnswer>) => {
    onAnswerChange({
      slotIndex: slot.slotIndex,
      questionId: slot.questionId,
      taskCode: tc,
      skill: slot.skill,
      submittedAt: new Date().toISOString(),
      ...patch,
    });
  };

  // Textarea Cut / Copy / Paste helpers (official Pearson toolbar)
  const doCopy = async () => {
    const ta = textareaRef.current;
    if (!ta) return;
    const sel = textVal.slice(ta.selectionStart ?? 0, ta.selectionEnd ?? 0);
    if (!sel) return;
    clipboardRef.current = sel;
    try {
      await navigator.clipboard?.writeText(sel);
    } catch {}
  };

  const doCut = async () => {
    const ta = textareaRef.current;
    if (!ta) return;
    const s = ta.selectionStart ?? 0;
    const e = ta.selectionEnd ?? 0;
    if (s === e) return;
    const sel = textVal.slice(s, e);
    clipboardRef.current = sel;
    try {
      await navigator.clipboard?.writeText(sel);
    } catch {}
    const next = textVal.slice(0, s) + textVal.slice(e);
    setTextVal(next);
    emit({ text: next, wordCount: next.trim() ? next.trim().split(/\s+/).length : 0 });
  };

  const doPaste = async () => {
    const ta = textareaRef.current;
    let clip = clipboardRef.current;
    try {
      const fromNav = await navigator.clipboard?.readText();
      if (fromNav) clip = fromNav;
    } catch {}
    if (!clip) return;
    const s = ta?.selectionStart ?? textVal.length;
    const e = ta?.selectionEnd ?? textVal.length;
    const next = textVal.slice(0, s) + clip + textVal.slice(e);
    setTextVal(next);
    emit({ text: next, wordCount: next.trim() ? next.trim().split(/\s+/).length : 0 });
  };

  if (!question) {
    return (
      <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-500">
        Loading exam item...
      </div>
    );
  }

  const cardCls =
    "rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-2xs";

  // =========================================================
  // 1. SPEAKING TASKS (ra, rs, di, rts, asq)
  // =========================================================
  if (tc === "ra" || tc === "rs" || tc === "di" || tc === "rts" || tc === "asq") {
    const prepSec = tc === "ra" ? 35 : tc === "di" ? 25 : tc === "rts" ? 20 : 0;
    const recSec = tc === "asq" ? 10 : 40;
    const playTone = tc === "ra" || tc === "di" || tc === "rts";
    const audioCountdown = tc === "rts" ? 10 : 3;
    const hasAudioPrompt = tc === "rs" || tc === "rts" || tc === "asq";
    const imageUrl = String(c.image_url || "").trim();

    return (
      <div className="space-y-5">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
          {instruction}
        </div>

        {tc === "di" ? (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-5 items-start">
            <div className={`${cardCls} flex items-center justify-center bg-white`}>
              {imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={imageUrl}
                  alt={question.title || "Chart"}
                  className="max-h-[420px] w-auto object-contain rounded-lg"
                />
              ) : c.chart_data ? (
                <PteChartVisual chart={c.chart_data} />
              ) : (
                <div className="p-6 text-xs text-slate-400">Visual prompt unavailable</div>
              )}
            </div>
            <div className={cardCls}>
              <div className="mb-2 text-xs font-semibold text-slate-500">
                Preparation: {prepSec}s • Recording: {recSec}s
              </div>
              <ExamAudioRecorder
                key={`${slot.slotIndex}-${slot.questionId}`}
                exam="pte"
                autoStopSeconds={recSec}
                maxDurationSeconds={recSec}
                playStartTone={playTone}
                silenceAutoStopSec={PTE_SPEAKING_SILENCE_AUTO_STOP_SECONDS}
                allowRetryRecording={false}
                onRecordingComplete={(_blob, audioUrl, _mime, liveTranscript, recordedSec) => {
                  emit({
                    transcript: liveTranscript || "",
                    audioUrl,
                    durationSec: recordedSec,
                  });
                }}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-5 max-w-3xl mx-auto">
            {tc === "rts" && (c.prompt_text || c.audio_script) && (
              <div className={`${cardCls} text-sm sm:text-base leading-relaxed text-slate-800 dark:text-slate-100`}>
                {String(c.audio_script || c.prompt_text)}
              </div>
            )}

            {hasAudioPrompt && (
              <PteCoreMediaPlayer
                text={String(c.audio_script || c.transcript || "")}
                audioUrl={c.audio_url || undefined}
                singlePlay={true}
                countdownSeconds={audioCountdown}
                centered={true}
                resetKey={`${slot.slotIndex}-${slot.questionId}`}
              />
            )}

            <div className={cardCls}>
              {prepSec > 0 && (
                <div className="mb-2 text-xs font-semibold text-slate-500">
                  Preparation: {prepSec}s • Recording: {recSec}s
                </div>
              )}
              <ExamAudioRecorder
                key={`${slot.slotIndex}-${slot.questionId}`}
                exam="pte"
                autoStopSeconds={recSec}
                maxDurationSeconds={recSec}
                playStartTone={playTone}
                silenceAutoStopSec={PTE_SPEAKING_SILENCE_AUTO_STOP_SECONDS}
                allowRetryRecording={false}
                onRecordingComplete={(_blob, audioUrl, _mime, liveTranscript, recordedSec) => {
                  emit({
                    transcript: liveTranscript || "",
                    audioUrl,
                    durationSec: recordedSec,
                  });
                }}
              />
            </div>

            {tc === "ra" && (
              <div className={`${cardCls} text-base sm:text-lg leading-8 text-slate-900 dark:text-slate-100`}>
                {String(c.passage_text || c.prompt_text || "")}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // =========================================================
  // 2. WRITING (swt, we) & SUMMARIZE SPOKEN TEXT (sst) & WFD
  // =========================================================
  if (tc === "swt" || tc === "we" || tc === "sst" || tc === "wfd") {
    const wc = textVal.trim() ? textVal.trim().split(/\s+/).filter(Boolean).length : 0;
    const bullets: string[] = Array.isArray(c.email_bullets)
      ? c.email_bullets.map((b: any) => String(b || "").trim()).filter(Boolean)
      : [];

    return (
      <div className="space-y-4 max-w-4xl mx-auto">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
          {instruction}
        </div>

        {(tc === "sst" || tc === "wfd") && (
          <PteCoreMediaPlayer
            text={String(c.audio_script || c.transcript || "")}
            audioUrl={c.audio_url || undefined}
            singlePlay={true}
            countdownSeconds={tc === "sst" ? 10 : 7}
            centered={true}
            resetKey={`${slot.slotIndex}-${slot.questionId}`}
          />
        )}

        {tc === "swt" && (
          <div className={`${cardCls} text-sm sm:text-base leading-relaxed whitespace-pre-line text-slate-800 dark:text-slate-100`}>
            {String(c.passage_text || c.prompt_text || "")}
          </div>
        )}

        {tc === "we" && (
          <div className={`${cardCls} space-y-3 text-sm sm:text-base leading-relaxed text-slate-800 dark:text-slate-100`}>
            <p className="whitespace-pre-line">{String(c.prompt_text || "")}</p>
            {bullets.length > 0 && (
              <ul className="list-disc pl-5 space-y-1 text-sm">
                {bullets.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className={`${cardCls} space-y-3`}>
          <textarea
            ref={textareaRef}
            rows={tc === "wfd" ? 4 : 8}
            value={textVal}
            onChange={(e) => {
              const v = e.target.value;
              setTextVal(v);
              emit({ text: v, wordCount: v.trim() ? v.trim().split(/\s+/).filter(Boolean).length : 0 });
            }}
            placeholder={
              tc === "wfd"
                ? "Type the exact sentence you hear..."
                : tc === "sst"
                ? "Write a 20–30 word summary..."
                : tc === "swt"
                ? "Write a 25–50 word summary..."
                : "Write your 80–120 word email..."
            }
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-sm sm:text-base leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {tc !== "wfd" && (
                <button
                  type="button"
                  onClick={doCut}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Scissors className="w-3.5 h-3.5" /> Cut
                </button>
              )}
              <button
                type="button"
                onClick={doCopy}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> Copy
              </button>
              <button
                type="button"
                onClick={doPaste}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" /> Paste
              </button>
            </div>

            <div className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300">
              Count: {wc}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================
  // 3. FILL IN THE BLANKS (fib_rw, fib_r, fib_l)
  // =========================================================
  if (tc === "fib_rw" || tc === "fib_r" || tc === "fib_l") {
    const passage = String(c.passage_text || "");
    const blanksArr: Array<{ index?: number; options?: string[]; correct_answer?: string }> =
      Array.isArray(c.blanks) ? c.blanks : [];
    const wordBank: string[] = Array.isArray(c.word_bank) ? c.word_bank : [];
    const usedWords = new Set(Object.values(blanksVal).filter(Boolean));
    const parts = passage.split(/(\[\[BLANK:\d+\]\]|\{\{\d+\}\})/g);

    const setBlank = (idx: number, val: string) => {
      const next = { ...blanksVal, [idx]: val };
      if (!val) delete next[idx];
      setBlanksVal(next);
      emit({ blanks: next });
    };

    return (
      <div className="space-y-4 max-w-4xl mx-auto">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
          {instruction}
        </div>

        {tc === "fib_l" && (
          <PteCoreMediaPlayer
            text={String(c.audio_script || c.transcript || "")}
            audioUrl={c.audio_url || undefined}
            singlePlay={true}
            countdownSeconds={7}
            centered={true}
            resetKey={`${slot.slotIndex}-${slot.questionId}`}
          />
        )}

        <div className={`${cardCls} text-base leading-9 text-slate-900 dark:text-slate-100`}>
          {parts.map((part, pIdx) => {
            const m = part.match(/\[\[BLANK:(\d+)\]\]|\{\{(\d+)\}\}/);
            if (!m) return <span key={pIdx}>{part}</span>;
            const bIdx = Number(m[1] || m[2]);
            const bSpec = blanksArr.find((b) => b.index === bIdx) || blanksArr[bIdx - 1];
            const val = blanksVal[bIdx] || "";

            if (tc === "fib_rw") {
              const opts = Array.isArray(bSpec?.options) ? bSpec.options : [];
              return (
                <select
                  key={pIdx}
                  value={val}
                  onChange={(e) => setBlank(bIdx, e.target.value)}
                  className="mx-1 px-2 py-0.5 rounded-md border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white align-baseline"
                >
                  <option value="">Select...</option>
                  {opts.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              );
            }

            if (tc === "fib_l") {
              return (
                <input
                  key={pIdx}
                  type="text"
                  value={val}
                  onChange={(e) => setBlank(bIdx, e.target.value)}
                  className="mx-1 w-28 sm:w-32 px-2 py-0.5 rounded-md border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white"
                />
              );
            }

            // fib_r drag-and-drop dropzone (click or drag back to clear)
            return (
              <span
                key={pIdx}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.getData("text/plain") || draggingWord;
                  if (dropped) {
                    setBlank(bIdx, dropped);
                    setDraggingWord(null);
                  }
                }}
                draggable={Boolean(val)}
                onDragStart={(e) => {
                  if (!val) return;
                  e.dataTransfer.setData("text/plain", val);
                  e.dataTransfer.setData("application/x-from-blank", String(bIdx));
                  setDraggingWord(val);
                }}
                onClick={() => {
                  if (val) setBlank(bIdx, "");
                }}
                title={val ? "Click or drag back to word bank to undo" : "Drop a word here"}
                className={`inline-flex items-center justify-center min-w-[96px] h-7 mx-1 px-2.5 rounded-md border-2 align-middle text-sm font-bold cursor-pointer transition ${
                  val
                    ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200"
                    : "border-dashed border-slate-400 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-400"
                }`}
              >
                {val || "______"}
              </span>
            );
          })}
        </div>

        {tc === "fib_r" && (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const fromBlank = e.dataTransfer.getData("application/x-from-blank");
              if (fromBlank) {
                setBlank(Number(fromBlank), "");
              }
              setDraggingWord(null);
            }}
            className={`${cardCls} bg-slate-50 dark:bg-slate-900/60 flex flex-wrap gap-2 min-h-[68px]`}
          >
            {wordBank.map((word) => {
              const isUsed = usedWords.has(word);
              return (
                <button
                  key={word}
                  type="button"
                  draggable={!isUsed}
                  disabled={isUsed}
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", word);
                    setDraggingWord(word);
                  }}
                  onClick={() => {
                    if (isUsed) return;
                    // Quick tap/click fills first empty blank for mobile friendliness
                    const firstEmpty = blanksArr.find(
                      (b, i) => !blanksVal[typeof b.index === "number" ? b.index : i + 1]
                    );
                    if (firstEmpty) {
                      const idx =
                        typeof firstEmpty.index === "number"
                          ? firstEmpty.index
                          : blanksArr.indexOf(firstEmpty) + 1;
                      setBlank(idx, word);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg border text-sm font-semibold transition ${
                    isUsed
                      ? "opacity-35 border-slate-200 dark:border-slate-700 cursor-not-allowed"
                      : "bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 hover:border-indigo-500 cursor-grab active:cursor-grabbing shadow-2xs"
                  }`}
                >
                  {word}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // =========================================================
  // 4. RE-ORDER PARAGRAPHS (ro)
  // =========================================================
  if (tc === "ro") {
    const sourceItems = roItems.filter((it) => !roTargetIds.includes(it.id));
    const targetItems = roTargetIds
      .map((id) => roItems.find((it) => it.id === id))
      .filter(Boolean) as Array<{ id: string; text: string }>;

    const updateTarget = (nextIds: string[]) => {
      setRoTargetIds(nextIds);
      emit({ orderedIds: nextIds });
    };

    const moveRight = () => {
      if (!roSelectedId || roTargetIds.includes(roSelectedId)) return;
      updateTarget([...roTargetIds, roSelectedId]);
    };

    const moveLeft = () => {
      if (!roSelectedId || !roTargetIds.includes(roSelectedId)) return;
      updateTarget(roTargetIds.filter((x) => x !== roSelectedId));
    };

    const moveUp = () => {
      if (!roSelectedId) return;
      const idx = roTargetIds.indexOf(roSelectedId);
      if (idx <= 0) return;
      const copy = [...roTargetIds];
      [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
      updateTarget(copy);
    };

    const moveDown = () => {
      if (!roSelectedId) return;
      const idx = roTargetIds.indexOf(roSelectedId);
      if (idx < 0 || idx >= roTargetIds.length - 1) return;
      const copy = [...roTargetIds];
      [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
      updateTarget(copy);
    };

    return (
      <div className="space-y-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
          {instruction}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr_auto] gap-3 items-stretch">
          {/* Source Panel */}
          <div className={`${cardCls} space-y-2.5 min-h-[260px]`}>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 dark:border-slate-800 pb-2">
              Source
            </div>
            {sourceItems.map((it) => (
              <div
                key={it.id}
                draggable
                onDragStart={(e) => e.dataTransfer.setData("text/plain", it.id)}
                onClick={() => setRoSelectedId(it.id)}
                onDoubleClick={() => updateTarget([...roTargetIds, it.id])}
                className={`p-3 rounded-xl border text-sm leading-relaxed cursor-pointer transition ${
                  roSelectedId === it.id
                    ? "border-amber-400 bg-amber-50 dark:bg-amber-950/40"
                    : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-indigo-300"
                }`}
              >
                {it.text}
              </div>
            ))}
          </div>

          {/* Center Move Arrows */}
          <div className="flex lg:flex-col items-center justify-center gap-2 py-2">
            <button
              type="button"
              onClick={moveRight}
              className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 cursor-pointer"
              aria-label="Move to Target"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={moveLeft}
              className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 cursor-pointer"
              aria-label="Move back to Source"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>

          {/* Target Panel */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const draggedId = e.dataTransfer.getData("text/plain");
              if (draggedId && !roTargetIds.includes(draggedId)) {
                updateTarget([...roTargetIds, draggedId]);
              }
            }}
            className={`${cardCls} space-y-2.5 min-h-[260px]`}
          >
            <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 border-b border-slate-100 dark:border-slate-800 pb-2">
              Target
            </div>
            {targetItems.length === 0 && (
              <p className="text-xs text-slate-400 italic py-8 text-center">
                Drag or move paragraphs here in the correct order
              </p>
            )}
            {targetItems.map((it) => (
              <div
                key={it.id}
                onClick={() => setRoSelectedId(it.id)}
                className={`p-3 rounded-xl border text-sm leading-relaxed cursor-pointer transition ${
                  roSelectedId === it.id
                    ? "border-amber-400 bg-amber-50 dark:bg-amber-950/40"
                    : "border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-800"
                }`}
              >
                {it.text}
              </div>
            ))}
          </div>

          {/* Far Right Up/Down Reorder Arrows */}
          <div className="flex lg:flex-col items-center justify-center gap-2 py-2">
            <button
              type="button"
              onClick={moveUp}
              className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 cursor-pointer"
              aria-label="Move Up"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={moveDown}
              className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 cursor-pointer"
              aria-label="Move Down"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================
  // 5. HIGHLIGHT INCORRECT WORDS (hiw)
  // =========================================================
  if (tc === "hiw") {
    const tokens = String(c.passage_text || "")
      .split(/\s+/)
      .filter(Boolean);

    const toggleWord = (idx: number) => {
      const next = highlightedIndices.includes(idx)
        ? highlightedIndices.filter((i) => i !== idx)
        : [...highlightedIndices, idx];
      setHighlightedIndices(next);
      emit({
        highlightedWords: next.map((i) => tokens[i]).filter(Boolean),
      });
    };

    return (
      <div className="space-y-4 max-w-4xl mx-auto">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
          {instruction}
        </div>

        <PteCoreMediaPlayer
          text={String(c.audio_script || c.transcript || "")}
          audioUrl={c.audio_url || undefined}
          singlePlay={true}
          countdownSeconds={10}
          centered={true}
          resetKey={`${slot.slotIndex}-${slot.questionId}`}
        />

        <div className={`${cardCls} text-base leading-9 flex flex-wrap gap-x-1.5 gap-y-1`}>
          {tokens.map((tok, i) => {
            const active = highlightedIndices.includes(i);
            return (
              <button
                key={i}
                type="button"
                onClick={() => toggleWord(i)}
                className={`px-1 rounded cursor-pointer transition ${
                  active
                    ? "bg-amber-300 text-slate-950 font-semibold"
                    : "hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100"
                }`}
              >
                {tok}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // =========================================================
  // 6. MCQ & SELECT MISSING WORD (mcm_r, mcs_r, mcm_l, mcs_l, smw)
  // =========================================================
  const firstMcq = Array.isArray(c.mcq_items) && c.mcq_items.length > 0 ? c.mcq_items[0] : null;
  const options: string[] = Array.isArray(firstMcq?.options)
    ? firstMcq.options
    : Array.isArray(c.options)
    ? c.options
    : [];
  const questionPrompt = String(firstMcq?.prompt || c.question || "").trim();
  const isMulti = tc === "mcm_r" || tc === "mcm_l";
  const isListeningMcq = tc === "mcm_l" || tc === "mcs_l" || tc === "smw";

  const toggleOption = (opt: string) => {
    let next: string[];
    if (isMulti) {
      next = selectedOpts.includes(opt)
        ? selectedOpts.filter((x) => x !== opt)
        : [...selectedOpts, opt];
    } else {
      next = selectedOpts.includes(opt) ? [] : [opt];
    }
    setSelectedOpts(next);
    emit({ selectedOptions: next });
  };

  const optionsBlock = (
    <div className={`${cardCls} space-y-3`}>
      {questionPrompt && (
        <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed">
          {questionPrompt}
        </p>
      )}
      <div className="space-y-2">
        {options.map((opt, idx) => {
          const isSel = selectedOpts.includes(opt);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => toggleOption(opt)}
              className={`w-full flex items-start gap-3 text-left p-3 rounded-xl border text-sm transition cursor-pointer ${
                isSel
                  ? "border-amber-400 bg-amber-100/90 text-slate-900 dark:bg-amber-900/50 dark:text-amber-50 dark:border-amber-500"
                  : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60"
              }`}
            >
              <span
                className={`mt-0.5 w-4 h-4 shrink-0 border-2 flex items-center justify-center ${
                  isMulti ? "rounded" : "rounded-full"
                } ${
                  isSel
                    ? "border-amber-600 bg-amber-500 text-white"
                    : "border-slate-400 bg-white dark:bg-slate-900"
                }`}
              >
                {isSel &&
                  (isMulti ? (
                    <span className="text-[10px] font-black leading-none">✓</span>
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  ))}
              </span>
              <span className="leading-relaxed flex-1">{opt}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
        {instruction}
      </div>

      {isListeningMcq ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7">{optionsBlock}</div>
          <div className="lg:col-span-5">
            <PteCoreMediaPlayer
              text={String(c.audio_script || c.transcript || "")}
              audioUrl={c.audio_url || undefined}
              singlePlay={true}
              countdownSeconds={tc === "mcm_l" ? 7 : tc === "mcs_l" ? 5 : 3}
              playBeepAtEnd={tc === "smw"}
              resetKey={`${slot.slotIndex}-${slot.questionId}`}
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <div className={`${cardCls} max-h-[65vh] overflow-y-auto text-sm sm:text-base leading-relaxed whitespace-pre-line text-slate-800 dark:text-slate-100`}>
            {String(c.passage_text || "")}
          </div>
          <div>{optionsBlock}</div>
        </div>
      )}
    </div>
  );
}
