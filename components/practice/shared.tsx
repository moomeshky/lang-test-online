"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ExamKey } from "@/lib/questionsRepo";
import { playNaturalSpeech, stopNaturalSpeech } from "@/lib/ttsClient";
import type { AudioVoice } from "@/components/common/NaturalAudioPlayer";
import { playOfficialStartBeep } from "@/components/common/ExamAudioRecorder";

export function langFor(exam: ExamKey): string {
  return exam === "tcf" || exam === "tef" ? "fr-FR" : "en-US";
}

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function normalizeToken(w: string): string {
  return w
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9']/g, "");
}

/** Token-by-token comparison of a reference text against what the user typed/said. */
export function diffWords(reference: string, attempt: string) {
  const ref = reference.split(/\s+/).filter(Boolean);
  const got = new Set(attempt.split(/\s+/).map(normalizeToken).filter(Boolean));
  const tokens = ref.map((w) => ({ word: w, ok: got.has(normalizeToken(w)) }));
  const hit = tokens.filter((t) => t.ok).length;
  return {
    tokens,
    accuracy: ref.length ? Math.round((hit / ref.length) * 100) : 0,
  };
}

export function useCountdown() {
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(false);
  const endRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSeconds((s) => {
        if (s <= 1) {
          window.clearInterval(id);
          setRunning(false);
          const cb = endRef.current;
          endRef.current = null;
          if (cb) window.setTimeout(cb, 0);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const start = useCallback((sec: number, onEnd?: () => void) => {
    endRef.current = onEnd ?? null;
    setSeconds(sec);
    setRunning(sec > 0);
    if (sec <= 0 && onEnd) window.setTimeout(onEnd, 0);
  }, []);

  const stop = useCallback(() => {
    endRef.current = null;
    setRunning(false);
  }, []);

  const reset = useCallback((sec: number) => {
    endRef.current = null;
    setRunning(false);
    setSeconds(sec);
  }, []);

  return { seconds, running, start, stop, reset, setSeconds };
}

export function useTts(lang: string) {
  const [playing, setPlaying] = useState(false);

  useEffect(() => () => {
    stopNaturalSpeech();
  }, []);

  const stop = useCallback(() => {
    stopNaturalSpeech();
    setPlaying(false);
  }, []);

  const speak = useCallback(
    (text: string, rate = 1, onComplete?: () => void) => {
      const hasBeepTag = /\[BEEP\]/i.test(text);
      const cleanText = text.replace(/\[BEEP\]/gi, "").trim();
      const voice: AudioVoice = lang.toLowerCase().startsWith("fr")
        ? "fr-CA-JeanNeural"
        : "en-CA-LiamNeural";
      const rateStr =
        rate === 1
          ? "+0%"
          : rate > 1
          ? `+${Math.round((rate - 1) * 100)}%`
          : `-${Math.round((1 - rate) * 100)}%`;
      setPlaying(true);
      playNaturalSpeech(cleanText, {
        voice,
        rate: rateStr,
        onEnd: () => {
          setPlaying(false);
          if (hasBeepTag) {
            void playOfficialStartBeep();
          }
          onComplete?.();
        },
        onError: () => {
          setPlaying(false);
          onComplete?.();
        },
      });
    },
    [lang]
  );

  return { playing, speak, stop };
}

export function TtsButton({
  text,
  lang,
  label = "🔊 پخش صدا",
  singlePlay = false,
  hideSpeed = false,
  playBeepAtEnd = false,
}: {
  text: string;
  lang: string;
  label?: string;
  singlePlay?: boolean;
  hideSpeed?: boolean;
  playBeepAtEnd?: boolean;
}) {
  const { playing, speak, stop } = useTts(lang);
  const [rate, setRate] = useState(1);
  const [playCount, setPlayCount] = useState(0);

  useEffect(() => {
    setPlayCount(0);
    stop();
  }, [text, singlePlay, stop]);

  const lockedAfterSinglePlay = singlePlay && playCount >= 1 && !playing;

  const handleClick = () => {
    if (playing) {
      if (!singlePlay) stop();
      return;
    }
    if (lockedAfterSinglePlay) return;
    const effectiveRate = singlePlay || hideSpeed ? 1 : rate;
    const textWithBeep =
      playBeepAtEnd && !/\[BEEP\]/i.test(text) ? `${text} [BEEP]` : text;
    speak(textWithBeep, effectiveRate, () => {
      setPlayCount((c) => c + 1);
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={lockedAfterSinglePlay}
        onClick={handleClick}
        className={`px-4 py-2.5 rounded-xl text-sm font-medium transition ${
          lockedAfterSinglePlay
            ? "bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-not-allowed"
            : "bg-slate-900 text-white cursor-pointer hover:bg-slate-800"
        }`}
      >
        {playing
          ? singlePlay
            ? "🔊 در حال پخش رسمی (بدون توقف)..."
            : "⏹ توقف"
          : lockedAfterSinglePlay
            ? "🔒 فایل صوتی پخش شد (فقط ۱ بار در حالت شبیه‌ساز)"
            : label}
      </button>
      {!singlePlay && !hideSpeed && (
        <div className="ltr-box flex items-center gap-1">
          {[0.85, 1, 1.15].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRate(r)}
              className={`px-2 py-1 rounded-lg text-xs font-semibold cursor-pointer border ${
                rate === r
                  ? "bg-[var(--theme-primary)] text-white border-[var(--theme-primary)]"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
              }`}
            >
              {r}x
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function TabBar<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { id: T; label: string }[];
  value: T;
  onChange: (t: T) => void;
}) {
  return (
    <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 gap-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          className={`px-4 py-1.5 rounded-lg text-sm font-medium cursor-pointer transition ${
            value === t.id
              ? "bg-white dark:bg-slate-900 text-[var(--theme-primary)] shadow-sm"
              : "text-slate-500"
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export const CARD =
  "ui-card dark:!bg-slate-900 dark:!border-slate-800";

