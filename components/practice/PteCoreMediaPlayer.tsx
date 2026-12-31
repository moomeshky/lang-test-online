"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { playNaturalSpeech, stopNaturalSpeech } from "@/lib/ttsClient";
import type { AudioVoice } from "@/components/common/NaturalAudioPlayer";
import { playOfficialStartBeep } from "@/components/common/ExamAudioRecorder";

export interface PteCoreMediaPlayerProps {
  /** Spoken transcript text (for TTS playback) */
  text?: string;
  /** Optional direct audio URL */
  audioUrl?: string;
  /** Optional visual / video frame shown above the player controls (mcm_l, mcs_l, smw) */
  imageUrl?: string;
  /** Language code (default en-US) */
  lang?: string;
  /** Simulator mode: auto-plays once after countdown, locks replay */
  singlePlay?: boolean;
  /** Auto-start countdown before playback (e.g. 4s for wfd, 5s for mcs_l, 7s for mcm_l) */
  countdownSeconds?: number;
  /** Play a beep at the end (e.g. Select Missing Word) */
  playBeepAtEnd?: boolean;
  /** Center the player card (single-column tasks: sst, fib_l, hiw, wfd) */
  centered?: boolean;
  /** Unique reset key when question changes */
  resetKey?: string;
}

export default function PteCoreMediaPlayer({
  text = "",
  audioUrl,
  imageUrl,
  lang = "en-US",
  singlePlay = false,
  countdownSeconds = 0,
  playBeepAtEnd = false,
  centered = false,
  resetKey,
}: PteCoreMediaPlayerProps) {
  const [status, setStatus] = useState<"idle" | "countdown" | "playing" | "completed">("idle");
  const [countdown, setCountdown] = useState<number>(countdownSeconds);
  const [progress, setProgress] = useState<number>(0);
  const [volume, setVolume] = useState<number>(0.85);
  const [playCount, setPlayCount] = useState<number>(0);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const progressTimerRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const playSessionRef = useRef<number>(0);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const clearTimers = useCallback(() => {
    if (progressTimerRef.current !== null) {
      window.clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }, []);

  const stopPlayback = useCallback(() => {
    playSessionRef.current += 1;
    clearTimers();
    stopNaturalSpeech();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    if (audioElRef.current) {
      try {
        audioElRef.current.onended = null;
        audioElRef.current.ontimeupdate = null;
        audioElRef.current.onerror = null;
        audioElRef.current.pause();
        audioElRef.current.currentTime = 0;
      } catch {}
      audioElRef.current = null;
    }
  }, [clearTimers]);

  const startPlayback = useCallback(() => {
    if (singlePlay && playCount >= 1) return;
    stopPlayback();
    const mySession = playSessionRef.current;
    const isStale = () => !mountedRef.current || playSessionRef.current !== mySession;
    setStatus("playing");
    setProgress(2);

    const finish = () => {
      if (isStale()) return;
      clearTimers();
      setProgress(100);
      setStatus("completed");
      setPlayCount((c) => c + 1);
      if (playBeepAtEnd) {
        void playOfficialStartBeep();
      }
    };

    if (audioUrl) {
      const el = new Audio(audioUrl);
      el.volume = volume;
      audioElRef.current = el;
      el.ontimeupdate = () => {
        if (isStale()) return;
        if (el.duration && Number.isFinite(el.duration) && el.duration > 0) {
          setProgress(Math.min(99, Math.round((el.currentTime / el.duration) * 100)));
        }
      };
      el.onended = finish;
      el.onerror = finish;
      el.play().catch(finish);
      return;
    }

    const cleanText = text.replace(/\[BEEP\]/gi, "").trim();
    if (!cleanText) {
      finish();
      return;
    }

    // Estimate TTS duration (~2.4 words/sec) for smooth green progress bar
    const wordCount = Math.max(4, cleanText.split(/\s+/).filter(Boolean).length);
    const estMs = Math.max(2500, Math.round((wordCount / 2.4) * 1000));
    const startedAt = Date.now();
    progressTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(96, Math.round((elapsed / estMs) * 100));
      setProgress(pct);
    }, 120);

    const voice: AudioVoice = lang.toLowerCase().startsWith("fr")
      ? "fr-CA-JeanNeural"
      : "en-CA-LiamNeural";

    playNaturalSpeech(cleanText, {
      voice,
      rate: "+0%",
      onEnd: finish,
      onError: finish,
    });
  }, [audioUrl, clearTimers, lang, playBeepAtEnd, playCount, singlePlay, stopPlayback, text, volume]);

  // Reset on question / mode change; auto-start countdown in simulator mode (or when countdownSeconds > 0 in simulator)
  useEffect(() => {
    stopPlayback();
    setPlayCount(0);
    setProgress(0);

    if (singlePlay) {
      const initialCd = Math.max(1, countdownSeconds || 3);
      setCountdown(initialCd);
      setStatus("countdown");
      countdownTimerRef.current = window.setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            if (countdownTimerRef.current !== null) {
              window.clearInterval(countdownTimerRef.current);
              countdownTimerRef.current = null;
            }
            window.setTimeout(() => startPlayback(), 0);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      setCountdown(countdownSeconds);
      setStatus("idle");
    }

    return () => {
      stopPlayback();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey, text, audioUrl, singlePlay, countdownSeconds]);

  useEffect(() => {
    if (audioElRef.current) {
      audioElRef.current.volume = volume;
    }
  }, [volume]);

  const isLocked = singlePlay && (status === "completed" || status === "playing" || status === "countdown");

  const statusText =
    status === "countdown"
      ? `Beginning in ${countdown} second${countdown === 1 ? "" : "s"}...`
      : status === "playing"
      ? "Playing..."
      : status === "completed"
      ? "Completed"
      : countdownSeconds > 0
      ? `Ready (${countdownSeconds}s intro in exam)`
      : "Ready to play";

  return (
    <div
      dir="ltr"
      className={`rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-900/90 shadow-xs overflow-hidden ${
        centered ? "w-full max-w-md mx-auto" : "w-full"
      }`}
    >
      {imageUrl && (
        <div className="bg-slate-900/95 p-2 flex items-center justify-center border-b border-slate-300 dark:border-slate-700">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt="Media frame"
            className="max-h-52 w-auto object-contain rounded"
          />
        </div>
      )}

      <div className="px-4 py-2 bg-slate-200/80 dark:bg-slate-800/90 border-b border-slate-300/80 dark:border-slate-700 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
        <span>{imageUrl ? "Media Player" : "Audio Player"}</span>
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {singlePlay ? "Single Play" : "Practice Mode"}
        </span>
      </div>

      <div className="p-4 space-y-3">
        {/* Status Row */}
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-500 dark:text-slate-400">Status:</span>
            <span
              className={`font-bold ${
                status === "playing"
                  ? "text-emerald-700 dark:text-emerald-400"
                  : status === "completed"
                  ? "text-slate-700 dark:text-slate-200"
                  : "text-indigo-700 dark:text-indigo-300"
              }`}
            >
              {statusText}
            </span>
          </div>

          {!singlePlay && (
            <button
              type="button"
              onClick={() => {
                if (status === "playing") {
                  stopPlayback();
                  setStatus("idle");
                  setProgress(0);
                } else {
                  startPlayback();
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-900 hover:bg-indigo-600 text-white text-xs font-semibold transition cursor-pointer"
            >
              {status === "playing" ? (
                <span>Stop</span>
              ) : status === "completed" ? (
                <>
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Replay</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Play Audio</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Volume Row */}
        <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-500 dark:text-slate-400 w-12">Volume:</span>
          {volume === 0 ? (
            <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <Volume2 className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
          )}
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Audio volume"
            className="w-full h-1.5 accent-emerald-600 cursor-pointer"
          />
        </div>

        {/* Official Green Progress Bar */}
        <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden border border-slate-300/70 dark:border-slate-600">
          <div
            className="h-full bg-emerald-500 transition-all duration-150 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>

        {isLocked && status === "completed" && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
            Audio completed (plays once in official exam mode).
          </p>
        )}
      </div>
    </div>
  );
}
