"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Volume2,
  Mic,
  Square,
  Keyboard,
  UserCheck,
  CheckCircle2,
  ArrowRight,
  SkipForward,
  Play,
} from "lucide-react";
import { playOfficialStartBeep } from "@/components/common/ExamAudioRecorder";

export interface PreTestSetupFlowProps {
  mockTitle: string;
  onComplete: () => void;
  onExit: () => void;
}

type SetupStep = 1 | 2 | 3 | 4 | 5;

export default function PreTestSetupFlow({
  mockTitle,
  onComplete,
  onExit,
}: PreTestSetupFlowProps) {
  const [step, setStep] = useState<SetupStep>(1);

  // Step 2: Audio check
  const [volume, setVolume] = useState(0.8);
  const [audioTested, setAudioTested] = useState(false);

  // Step 3: Mic check
  const [micRecording, setMicRecording] = useState(false);
  const [micAudioUrl, setMicAudioUrl] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // Step 4: Keyboard check
  const [keyboardText, setKeyboardText] = useState("");

  // Step 5: Personal Introduction (25s prep, 30s rec, unscored, optional skip)
  const [introPhase, setIntroPhase] = useState<"prep" | "recording" | "done">("prep");
  const [introSec, setIntroSec] = useState(25);
  const introRecRef = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    return () => {
      try {
        mediaRecRef.current?.stop();
        introRecRef.current?.stop();
      } catch {}
    };
  }, []);

  // Step 5 countdown
  useEffect(() => {
    if (step !== 5 || introPhase === "done") return;
    if (introSec <= 0) {
      if (introPhase === "prep") {
        void playOfficialStartBeep();
        setIntroPhase("recording");
        setIntroSec(30);
        // Start optional unscored recording quietly
        navigator.mediaDevices
          ?.getUserMedia({ audio: true })
          .then((stream) => {
            const rec = new MediaRecorder(stream);
            introRecRef.current = rec;
            rec.onstop = () => stream.getTracks().forEach((t) => t.stop());
            rec.start();
          })
          .catch(() => {});
      } else {
        try {
          introRecRef.current?.stop();
        } catch {}
        setIntroPhase("done");
      }
      return;
    }
    const t = setTimeout(() => setIntroSec((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [step, introPhase, introSec]);

  const handlePlayTestTone = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      osc.frequency.setValueAtTime(660, ctx.currentTime + 0.25);
      gain.gain.setValueAtTime(Math.max(0.05, volume * 0.25), ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
      setAudioTested(true);
    } catch {
      setAudioTested(true);
    }
  };

  const handleStartMicTest = async () => {
    setMicError(null);
    setMicAudioUrl(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        setMicAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecRef.current = rec;
      rec.start();
      setMicRecording(true);
    } catch {
      setMicError("Microphone access was denied or unavailable. Please allow microphone permission in your browser.");
    }
  };

  const handleStopMicTest = () => {
    try {
      mediaRecRef.current?.stop();
    } catch {}
    setMicRecording(false);
  };

  const stepLabels = [
    "1. Exam Overview",
    "2. Audio Check",
    "3. Microphone",
    "4. Keyboard",
    "5. Personal Intro",
  ];

  return (
    <div dir="ltr" className="min-h-screen bg-slate-100 dark:bg-slate-950 flex flex-col">
      {/* Top Bar */}
      <header className="w-full bg-[#0f2942] text-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div className="font-bold text-sm sm:text-base tracking-tight">{mockTitle} — Pre-Test Setup</div>
        <div className="text-xs text-sky-200 font-mono">Step {step} of 5</div>
      </header>

      {/* Progress Pills */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center gap-2">
          {stepLabels.map((lbl, idx) => {
            const num = (idx + 1) as SetupStep;
            const active = step === num;
            const done = step > num;
            return (
              <span
                key={lbl}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition ${
                  active
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : done
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                    : "bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700"
                }`}
              >
                {lbl}
              </span>
            );
          })}
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-8 shadow-sm space-y-6">
          {/* Step 1: Exam Overview */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                  PTE Core Full Mock Test Overview
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  This timed simulation follows the official Pearson PTE Core 3-part format (65 scored items, approximately 1 hour 40 minutes). You can pause and resume anytime using <strong>Save and Exit</strong>.
                </p>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-xs sm:text-sm text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300">
                    <tr className="border-b border-slate-200 dark:border-slate-700">
                      <th className="py-3 px-4 font-bold">Section</th>
                      <th className="py-3 px-4 font-bold">Tasks Included</th>
                      <th className="py-3 px-4 font-bold text-center">Items</th>
                      <th className="py-3 px-4 font-bold text-right">Time Allowed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                    <tr>
                      <td className="py-3 px-4 font-bold">Part 1: Speaking &amp; Writing</td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400">
                        RA (7), RS (11), DI (4), RTS (2), ASQ (6) + SWT (2), WE (2)
                      </td>
                      <td className="py-3 px-4 text-center font-bold">34</td>
                      <td className="py-3 px-4 text-right font-mono">30:00 + 38:00</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-bold">Part 2: Reading</td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400">
                        FIB-RW (5), MCM-R (2), RO (2), FIB-R (5), MCS-R (2)
                      </td>
                      <td className="py-3 px-4 text-center font-bold">16</td>
                      <td className="py-3 px-4 text-right font-mono">30:00</td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-bold">Part 3: Listening</td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400">
                        SST (1) + MCM-L (2), FIB-L (3), MCS-L (1), SMW (2), HIW (2), WFD (4)
                      </td>
                      <td className="py-3 px-4 text-center font-bold">15</td>
                      <td className="py-3 px-4 text-right font-mono">08:00 + 23:00</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Step 2: Headset / Audio Check */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Volume2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-slate-900 dark:text-white">
                    Headset &amp; Audio Check
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Put on your headphones, click Play Test Sound, and adjust the volume slider to a comfortable level.
                  </p>
                </div>
              </div>

              <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4">
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={handlePlayTestTone}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    <span>Play Test Sound</span>
                  </button>
                  {audioTested && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      Sound played
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 max-w-sm">
                  <Volume2 className="w-4 h-4 text-slate-500 shrink-0" />
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    className="w-full accent-indigo-600"
                    aria-label="Audio output volume"
                  />
                  <span className="text-xs font-mono text-slate-500 w-10 text-right">
                    {Math.round(volume * 100)}%
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Microphone Check */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <Mic className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-slate-900 dark:text-white">
                    Microphone Check
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Record a short phrase (e.g., &quot;Testing one, two, three&quot;) and play it back to confirm your microphone works clearly.
                  </p>
                </div>
              </div>

              <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  {!micRecording ? (
                    <button
                      type="button"
                      onClick={handleStartMicTest}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold transition cursor-pointer"
                    >
                      <Mic className="w-4 h-4" />
                      <span>Record Test Clip</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStopMicTest}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition cursor-pointer"
                    >
                      <Square className="w-4 h-4 fill-current" />
                      <span>Stop Recording</span>
                    </button>
                  )}
                  {micRecording && (
                    <span className="text-xs font-bold text-rose-600 animate-pulse">
                      ● Recording...
                    </span>
                  )}
                </div>

                {micError && (
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    {micError}
                  </p>
                )}

                {micAudioUrl && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Playback your test recording:</span>
                    </div>
                    <audio controls src={micAudioUrl} className="w-full max-w-md" />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Step 4: Keyboard Check */}
          {step === 4 && (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <Keyboard className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-slate-900 dark:text-white">
                    Keyboard Check
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Type a short sentence below to confirm your English keyboard layout is active before Writing and Listening tasks begin.
                  </p>
                </div>
              </div>

              <input
                type="text"
                value={keyboardText}
                onChange={(e) => setKeyboardText(e.target.value)}
                placeholder="Type here to test your keyboard (e.g. I am ready for PTE Core)"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          )}

          {/* Step 5: Personal Introduction */}
          {step === 5 && (
            <div className="space-y-5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <UserCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-black text-slate-900 dark:text-white">
                      Personal Introduction (Unscored)
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                      Read the prompt and introduce yourself. You have 25 seconds to prepare and 30 seconds to record. This section is unscored and optional.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      introRecRef.current?.stop();
                    } catch {}
                    onComplete();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>Skip Intro &amp; Start Part 1</span>
                </button>
              </div>

              <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4">
                <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  Please introduce yourself. For example, you could talk about your interests, your plans for future study or work, why you are taking PTE Core, or why you chose Canada.
                </p>

                <div className="max-w-sm rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-4 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Recorded Answer
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {introPhase === "prep" && `Beginning in ${introSec} seconds`}
                    {introPhase === "recording" && (
                      <span className="text-rose-600">● Recording ({introSec}s remaining)</span>
                    )}
                    {introPhase === "done" && (
                      <span className="text-emerald-600">✓ Completed — Click Start Exam below</span>
                    )}
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${
                        introPhase === "recording"
                          ? "bg-rose-500"
                          : introPhase === "done"
                          ? "bg-emerald-500"
                          : "bg-indigo-500"
                      }`}
                      style={{
                        width:
                          introPhase === "prep"
                            ? `${((25 - introSec) / 25) * 100}%`
                            : introPhase === "recording"
                            ? `${((30 - introSec) / 30) * 100}%`
                            : "100%",
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Bottom Bar */}
      <footer className="w-full bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExit}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            Exit to Mock Catalog
          </button>

          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s - 1) as SetupStep)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Back
              </button>
            )}
            {step < 5 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s + 1) as SetupStep)}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  try {
                    introRecRef.current?.stop();
                  } catch {}
                  onComplete();
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer"
              >
                <span>Begin Part 1</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
