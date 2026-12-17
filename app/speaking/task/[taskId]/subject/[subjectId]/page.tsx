"use client";

import React, { Suspense, useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { usePlatform } from "@/components/PlatformContext";
import {
  getSpeakingQuestionById,
  SPEAKING_QUESTIONS_BANK,
  type SpeakingQuestion,
} from "@/lib/speakingQuestionsData";
import { playNaturalSpeech } from "@/lib/ttsClient";
import type {
  SpeakingEvaluationResult,
  SpokenErrorItem,
} from "@/app/api/evaluate-speaking/route";

type SimulatorPhase = "IDLE" | "PREPARATION" | "RECORDING" | "COMPLETED";
type SpeakingStudyMode = "practice" | "exam" | "mock";

function parseSpeakingStudyMode(raw: string | null): SpeakingStudyMode {
  const v = (raw || "").trim().toLowerCase();
  if (v === "mock") return "mock";
  if (v === "exam" || v === "auto" || v === "simulator" || v === "simulation") return "exam";
  return "practice";
}

const FILLER_REGEX =
  /\b(um+|uh+|er+|ah+|like|you know|i mean|basically|euh+|ben|bah|genre|du coup|en fait)\b/gi;

function playBeepTone(frequency = 880, durationMs = 320) {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(frequency, ctx.currentTime);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      ctx.currentTime + durationMs / 1000
    );
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
  } catch {
    // ignore audio context restrictions
  }
}

function renderVisualPrompt(question: SpeakingQuestion) {
  if (question.visualType === "scene_park") {
    return (
      <div className="rounded-2xl overflow-hidden border-2 border-sky-200 dark:border-sky-800 bg-gradient-to-b from-sky-100 via-sky-50 to-emerald-100 dark:from-slate-800 dark:via-slate-800 dark:to-emerald-950/50 p-4 space-y-3">
        <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
          <span>🖼️ Official Scene Illustration — Riverside Community Park</span>
          <span dir="rtl" className="text-sky-700 dark:text-sky-300">
            جزئیات صحنه را با عبارات مکانی توصیف کنید
          </span>
        </div>
        <svg
          viewBox="0 0 720 300"
          className="w-full h-auto rounded-xl bg-gradient-to-b from-sky-200 via-sky-100 to-emerald-200 border border-white/60 shadow-inner"
          role="img"
          aria-label="Community park scene with apple stall, children flying a red kite by a fountain, cyclist fixing tire, couple walking dog, and blue coffee truck"
        >
          {/* Sun & Clouds */}
          <circle cx="640" cy="48" r="26" fill="#fbbf24" />
          <ellipse cx="150" cy="45" rx="38" ry="16" fill="#ffffff" opacity="0.85" />
          <ellipse cx="175" cy="42" rx="28" ry="14" fill="#ffffff" opacity="0.85" />

          {/* Background Trees & Blue Coffee Truck */}
          <circle cx="480" cy="115" r="28" fill="#15803d" />
          <rect x="476" y="135" width="8" height="25" fill="#78350f" />
          <circle cx="530" cy="110" r="32" fill="#166534" />
          <rect x="526" y="135" width="8" height="25" fill="#78350f" />

          {/* Blue Coffee Food Truck (Background Right) */}
          <rect x="555" y="105" width="125" height="58" rx="8" fill="#0284c7" />
          <rect x="568" y="115" width="55" height="26" rx="4" fill="#e0f2fe" />
          <text x="630" y="132" fontSize="11" fontWeight="bold" fill="#ffffff">
            ☕ COFFEE
          </text>
          <circle cx="580" cy="165" r="10" fill="#1e293b" />
          <circle cx="655" cy="165" r="10" fill="#1e293b" />

          {/* Park Walking Path */}
          <path
            d="M 0 230 Q 350 185 720 235 L 720 265 Q 350 215 0 265 Z"
            fill="#e2e8f0"
          />

          {/* Center Stone Fountain */}
          <ellipse cx="345" cy="175" rx="52" ry="18" fill="#94a3b8" />
          <ellipse cx="345" cy="172" rx="44" ry="13" fill="#38bdf8" />
          <rect x="337" y="142" width="16" height="30" fill="#64748b" />
          <path
            d="M 345 142 Q 325 120 315 155 M 345 142 Q 365 120 375 155"
            stroke="#0284c7"
            strokeWidth="3"
            fill="none"
          />

          {/* Red Kite in the Sky + Two Children near Fountain */}
          <polygon points="275,45 292,62 275,85 258,62" fill="#ef4444" />
          <line
            x1="275"
            y1="85"
            x2="295"
            y2="185"
            stroke="#475569"
            strokeWidth="1.5"
            strokeDasharray="3,2"
          />
          <circle cx="295" cy="175" r="8" fill="#f97316" />
          <rect x="290" y="183" width="10" height="18" fill="#2563eb" />
          <circle cx="268" cy="180" r="8" fill="#ec4899" />
          <rect x="263" y="188" width="10" height="16" fill="#9333ea" />
          <text x="242" y="218" fontSize="10" fontWeight="bold" fill="#0f172a">
            2 Kids Flying Red Kite
          </text>

          {/* Left Foreground: Striped Canopy Farmers Stall (Organic Apples) */}
          <polygon points="30,145 165,145 150,115 45,115" fill="#dc2626" />
          <line x1="45" y1="145" x2="45" y2="215" stroke="#78350f" strokeWidth="4" />
          <line x1="150" y1="145" x2="150" y2="215" stroke="#78350f" strokeWidth="4" />
          <rect x="42" y="185" width="112" height="32" rx="4" fill="#b45309" />
          <circle cx="65" cy="180" r="6" fill="#ef4444" />
          <circle cx="78" cy="180" r="6" fill="#ef4444" />
          <circle cx="92" cy="180" r="6" fill="#ef4444" />
          <text x="52" y="205" fontSize="11" fontWeight="bold" fill="#ffffff">
            🍎 ORGANIC APPLES
          </text>

          {/* Elderly Couple Walking Golden Retriever on Path */}
          <circle cx="425" cy="212" r="8" fill="#475569" />
          <rect x="419" y="220" width="12" height="24" fill="#0f766e" />
          <circle cx="445" cy="214" r="8" fill="#64748b" />
          <rect x="439" y="222" width="12" height="22" fill="#be185d" />
          <ellipse cx="478" cy="238" rx="14" ry="8" fill="#d97706" />
          <circle cx="490" cy="232" r="6" fill="#b45309" />
          <line x1="451" y1="228" x2="485" y2="233" stroke="#1e293b" strokeWidth="1.5" />
          <text x="405" y="260" fontSize="10" fontWeight="bold" fill="#0f172a">
            Couple + Golden Retriever
          </text>

          {/* Right Foreground: Wooden Bench + Cyclist Fixing Flat Tire */}
          <rect x="545" y="205" width="65" height="10" fill="#92400e" />
          <rect x="545" y="215" width="65" height="6" fill="#78350f" />
          <circle cx="635" cy="235" r="16" stroke="#1e293b" strokeWidth="3" fill="none" />
          <circle cx="680" cy="235" r="16" stroke="#dc2626" strokeWidth="3" strokeDasharray="4,2" fill="none" />
          <line x1="635" y1="235" x2="658" y2="215" stroke="#2563eb" strokeWidth="3" />
          <line x1="658" y1="215" x2="680" y2="235" stroke="#2563eb" strokeWidth="3" />
          <circle cx="655" cy="202" r="8" fill="#eab308" />
          <text x="580" y="272" fontSize="10" fontWeight="bold" fill="#0f172a">
            Cyclist Fixing Flat Tire
          </text>
        </svg>
      </div>
    );
  }

  if (question.visualType === "compare_cards" && question.compareOptions) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {question.compareOptions.map((opt, idx) => (
          <div
            key={opt.id}
            className={`rounded-2xl p-5 border-2 ${
              idx === 0
                ? "bg-sky-50/70 dark:bg-sky-950/30 border-sky-400 dark:border-sky-700"
                : "bg-amber-50/70 dark:bg-amber-950/30 border-amber-400 dark:border-amber-700"
            } space-y-3`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 shadow-2xs">
                {opt.badge}
              </span>
              <span className="text-sm font-black text-emerald-700 dark:text-emerald-300">
                {opt.price}
              </span>
            </div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              {opt.name}
            </h3>
            <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
              {opt.specs.map((s, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <span className="text-sky-600 font-bold">•</span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    );
  }

  if (question.visualType === "bar_chart") {
    const rows = [
      { label: "Private Car", y2015: 62, y2025: 44 },
      { label: "Public Transit", y2015: 28, y2025: 41 },
      { label: "Cycling / E-Mobility", y2015: 5, y2025: 10 },
      { label: "Walking", y2015: 5, y2025: 5 },
    ];
    return (
      <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/80 border-2 border-indigo-200 dark:border-indigo-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              📊 Canadian Urban Commuter Modes (2015 vs. 2025)
            </h3>
            <p className="text-[11px] text-slate-500">
              Share of total daily metropolitan work trips (%)
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-bold">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-slate-400 inline-block" />
              2015
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-indigo-600 inline-block" />
              2025
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {rows.map((r) => (
            <div key={r.label} className="space-y-1">
              <div className="flex justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                <span>{r.label}</span>
                <span>
                  2015: <strong>{r.y2015}%</strong> → 2025:{" "}
                  <strong className="text-indigo-600 dark:text-indigo-400">
                    {r.y2025}%
                  </strong>
                </span>
              </div>
              <div className="space-y-1">
                <div className="w-full bg-slate-200 dark:bg-slate-700 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-slate-400 h-full rounded-full"
                    style={{ width: `${r.y2015}%` }}
                  />
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-700 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-indigo-600 h-full rounded-full"
                    style={{ width: `${r.y2025}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (question.visualType === "flyer_ad" && question.flyerDetails) {
    return (
      <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-teal-950/30 border-2 border-emerald-400 dark:border-emerald-700 p-5 space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
          📰 Document Officiel — Petite Annonce
        </div>
        <h3 className="text-lg font-black text-slate-900 dark:text-white">
          {question.flyerDetails.headline}
        </h3>
        <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
          {question.flyerDetails.subheadline}
        </p>
        <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200">
          {question.flyerDetails.bullets.map((b, i) => (
            <li key={i}>✓ {b}</li>
          ))}
        </ul>
        <div className="pt-2 border-t border-emerald-200 dark:border-emerald-800 text-xs font-bold text-slate-600 dark:text-slate-300">
          📞 {question.flyerDetails.contact}
        </div>
      </div>
    );
  }

  if (question.visualType === "unusual_item") {
    return (
      <div className="rounded-2xl overflow-hidden border-2 border-purple-200 dark:border-purple-800 bg-gradient-to-b from-slate-900 via-indigo-950 to-slate-900 p-4 space-y-3 text-white">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-amber-300">
            🛸 CELPIP Task 8 — Unusual Object Illustration (Futuristic Cat-Aquarium Coffee Table)
          </span>
          <span dir="rtl" className="text-sky-300">
            شکل هندسی، جنس شیشه/آکواریوم، رمپ گربه و امکانات جانبی را تلفنی توصیف کنید
          </span>
        </div>
        <svg
          viewBox="0 0 720 280"
          className="w-full h-auto rounded-xl bg-gradient-to-b from-slate-900 to-indigo-950 border border-white/15"
          role="img"
          aria-label="Unusual circular glass coffee table with a glowing blue cylindrical fish aquarium base, spiral wooden cat ramp, acrylic bubble dome on top, cat hammock, wireless charger, and mini bonsai"
        >
          {/* Floor Rug */}
          <ellipse cx="360" cy="245" rx="275" ry="26" fill="#1e293b" />

          {/* Glowing Cylindrical Aquarium Base */}
          <rect
            x="235"
            y="95"
            width="250"
            height="135"
            rx="22"
            fill="#0284c7"
            opacity="0.88"
            stroke="#38bdf8"
            strokeWidth="3"
          />
          {/* Water bubbles & Tropical Fish */}
          <circle cx="280" cy="140" r="5" fill="#bae6fd" opacity="0.7" />
          <circle cx="290" cy="122" r="3.5" fill="#bae6fd" opacity="0.7" />
          <polygon points="315,155 335,147 335,163" fill="#fb923c" />
          <ellipse cx="308" cy="155" rx="12" ry="7" fill="#f97316" />
          <polygon points="415,135 432,128 432,142" fill="#facc15" />
          <ellipse cx="408" cy="135" rx="11" ry="6" fill="#eab308" />

          {/* Spiral Wooden Cat Climbing Ramp wrapping around left */}
          <path
            d="M 175 225 Q 210 165 240 140"
            stroke="#d97706"
            strokeWidth="16"
            strokeLinecap="round"
            fill="none"
          />
          <text x="115" y="190" fontSize="11" fontWeight="bold" fill="#fcd34d">
            🪵 Spiral Cat Ramp
          </text>

          {/* Suspended Velvet Cat Hammock on Right */}
          <path
            d="M 485 135 Q 535 195 575 135"
            stroke="#c084fc"
            strokeWidth="12"
            fill="none"
          />
          <circle cx="530" cy="152" r="11" fill="#fb923c" />
          <text x="505" y="195" fontSize="11" fontWeight="bold" fill="#e9d5ff">
            🐈 Plush Cat Hammock
          </text>

          {/* Tempered Glass Circular Tabletop */}
          <ellipse
            cx="360"
            y="88"
            rx="235"
            ry="30"
            fill="#e0f2fe"
            opacity="0.35"
            stroke="#7dd3fc"
            strokeWidth="3"
          />

          {/* Transparent Acrylic Bubble Dome in Center with Cat Peeking Out */}
          <path
            d="M 320 85 A 40 38 0 0 1 400 85 Z"
            fill="#bae6fd"
            opacity="0.55"
            stroke="#ffffff"
            strokeWidth="2"
          />
          <circle cx="360" cy="70" r="12" fill="#f97316" />
          <polygon points="350,62 354,50 359,60" fill="#ea580c" />
          <polygon points="361,60 366,50 370,62" fill="#ea580c" />
          <text x="295" y="38" fontSize="11" fontWeight="bold" fill="#7dd3fc">
            🔮 Acrylic Cat Look-Out Dome
          </text>

          {/* Wireless Charging Pad on Left Rim & Mini Bonsai on Right Rim */}
          <ellipse cx="195" cy="86" rx="24" ry="8" fill="#10b981" />
          <text x="140" y="68" fontSize="10" fontWeight="bold" fill="#6ee7b7">
            ⚡ Wireless Charger
          </text>

          <rect x="515" y="72" width="22" height="14" rx="3" fill="#78350f" />
          <circle cx="526" cy="64" r="12" fill="#22c55e" />
          <text x="498" y="48" fontSize="10" fontWeight="bold" fill="#86efac">
            🌿 Mini Bonsai Planter
          </text>
        </svg>
      </div>
    );
  }

  return null;
}

function SpeakingSimulatorInner() {
  const params = useParams<{ taskId: string; subjectId: string }>();
  const searchParams = useSearchParams();
  const initialMode: SpeakingStudyMode = parseSpeakingStudyMode(
    searchParams?.get("mode") ?? null
  );

  const {
    activeExam,
    setActiveExam,
    addShablonItem,
    setPracticeMode: setGlobalPracticeMode,
    setExamMode: setGlobalExamMode,
  } = usePlatform();

  const subjectId = params?.subjectId || "celpip-t1-s1";
  const question = getSpeakingQuestionById(subjectId, activeExam);
  const isFrench = question.exam === "TCF" || question.exam === "TEF";

  const [studyMode, setStudyMode] = useState<SpeakingStudyMode>(initialMode);
  const isExamOrMock = studyMode === "exam" || studyMode === "mock";
  // Keep legacy alias for minimal diff across existing handlers
  const practiceMode: "auto" | "free" = isExamOrMock ? "auto" : "free";

  useEffect(() => {
    if (isExamOrMock) {
      setGlobalPracticeMode("simulator");
      setGlobalExamMode("simulation");
    } else {
      setGlobalPracticeMode("practice");
      setGlobalExamMode("practice");
    }
  }, [isExamOrMock, setGlobalPracticeMode, setGlobalExamMode]);
  const [phase, setPhase] = useState<SimulatorPhase>("IDLE");
  const [secondsLeft, setSecondsLeft] = useState<number>(
    question.prepSeconds > 0 ? question.prepSeconds : question.recordSeconds
  );
  const [recordedDuration, setRecordedDuration] = useState<number>(0);

  // Audio Recorder & Level Visualizer State
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState<number>(0);
  const [micWarning, setMicWarning] = useState<string | null>(null);

  // Speech-to-Text Transcript State
  const [transcript, setTranscript] = useState<string>("");
  const [interimTranscript, setInterimTranscript] = useState<string>("");
  const [sttSupported, setSttSupported] = useState<boolean>(true);

  // Free Practice Coaching Side-Panel & Roleplay State
  const [isCoachOpen, setIsCoachOpen] = useState<boolean>(true);
  const [revealedRoleplayIdx, setRevealedRoleplayIdx] = useState<number | null>(
    null
  );

  // AI Evaluation State
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [evaluation, setEvaluation] =
    useState<SpeakingEvaluationResult | null>(null);
  const [savedMistakeIds, setSavedMistakeIds] = useState<
    Record<number, boolean>
  >({});

  // Refs for MediaRecorder, Web Audio Analyser, and SpeechRecognition
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);
  const recordingStartTimestampRef = useRef<number>(0);

  // Sync activeExam if user opened a direct subject URL
  useEffect(() => {
    if (question.exam !== activeExam) {
      setActiveExam(question.exam);
    }
  }, [question.id]);

  // Reset simulator when question changes
  useEffect(() => {
    stopHardwareCapture();
    setPhase("IDLE");
    setSecondsLeft(
      question.prepSeconds > 0 ? question.prepSeconds : question.recordSeconds
    );
    setRecordedDuration(0);
    setAudioUrl(null);
    setTranscript("");
    setInterimTranscript("");
    setEvaluation(null);
    setEvalError(null);
    return () => {
      stopHardwareCapture();
    };
  }, [question.id]);

  const stopHardwareCapture = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setMicLevel(0);

    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
  };

  const startHardwareCapture = async () => {
    setMicWarning(null);
    setAudioUrl(null);
    audioChunksRef.current = [];
    recordingStartTimestampRef.current = Date.now();

    // 1. Start Microphone MediaRecorder + Audio Level Visualizer
    if (
      typeof navigator !== "undefined" &&
      navigator.mediaDevices &&
      navigator.mediaDevices.getUserMedia
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
        mediaStreamRef.current = stream;

        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            audioChunksRef.current.push(e.data);
          }
        };

        recorder.onstop = () => {
          if (audioChunksRef.current.length > 0) {
            const blob = new Blob(audioChunksRef.current, {
              type: "audio/webm",
            });
            const url = URL.createObjectURL(blob);
            setAudioUrl(url);
          }
        };

        recorder.start(250);

        // Live Audio Level Visualizer
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          const audioCtx = new AudioCtx();
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);

          const updateMeter = () => {
            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) {
              sum += dataArray[i];
            }
            const avg = sum / dataArray.length;
            setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
            rafRef.current = requestAnimationFrame(updateMeter);
          };
          rafRef.current = requestAnimationFrame(updateMeter);
        }
      } catch {
        setMicWarning(
          "دسترسی به میکروفون مسدود است یا میکروفونی یافت نشد. همچنان می‌توانید متن پاسخ خود را در کادر زیر تایپ یا ویرایش کنید."
        );
      }
    }

    // 2. Start Browser SpeechRecognition (STT)
    if (typeof window !== "undefined") {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const SpeechRec =
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (window as any).SpeechRecognition ||
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (window as any).webkitSpeechRecognition;

      if (SpeechRec) {
        try {
          const recognition = new SpeechRec();
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.lang = isFrench
            ? "fr-FR"
            : question.exam === "CELPIP"
              ? "en-CA"
              : "en-US";

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          recognition.onresult = (event: any) => {
            let finalChunk = "";
            let interimChunk = "";
            for (let i = event.resultIndex; i < event.results.length; i++) {
              const piece = event.results[i][0].transcript;
              if (event.results[i].isFinal) {
                finalChunk += piece + " ";
              } else {
                interimChunk += piece;
              }
            }
            if (finalChunk) {
              setTranscript((prev) => (prev + " " + finalChunk).trim());
            }
            setInterimTranscript(interimChunk);
          };

          recognition.onerror = () => {
            // Keep running or fallback gracefully to manual transcript
          };

          recognition.start();
          recognitionRef.current = recognition;
        } catch {
          setSttSupported(false);
        }
      } else {
        setSttSupported(false);
      }
    }
  };

  // State-Machine Countdown Effect
  useEffect(() => {
    if (phase !== "PREPARATION" && phase !== "RECORDING") return;

    if (secondsLeft <= 0) {
      if (phase === "PREPARATION") {
        // Prep reached 0 -> Play Beep Tone & Auto-Start Recording!
        playBeepTone(880, 360);
        setPhase("RECORDING");
        setSecondsLeft(question.recordSeconds);
        startHardwareCapture();
      } else if (phase === "RECORDING") {
        // Recording reached 0 -> Complete!
        playBeepTone(520, 400);
        stopHardwareCapture();
        setRecordedDuration(question.recordSeconds);
        setInterimTranscript("");
        setPhase("COMPLETED");
      }
      return;
    }

    const timer = setInterval(() => {
      setSecondsLeft((prev) => prev - 1);
      if (phase === "RECORDING") {
        setRecordedDuration((prev) => prev + 1);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [phase, secondsLeft, question]);

  // Actions
  const handleStartAutoSimulation = () => {
    setEvaluation(null);
    setEvalError(null);
    setTranscript("");
    setRecordedDuration(0);

    if (question.prepSeconds > 0) {
      setPhase("PREPARATION");
      setSecondsLeft(question.prepSeconds);
    } else {
      playBeepTone(880, 360);
      setPhase("RECORDING");
      setSecondsLeft(question.recordSeconds);
      startHardwareCapture();
    }
  };

  const handleStartRecordingImmediately = () => {
    setEvaluation(null);
    setEvalError(null);
    playBeepTone(880, 320);
    setPhase("RECORDING");
    setSecondsLeft(question.recordSeconds);
    setRecordedDuration(0);
    startHardwareCapture();
  };

  const handleStopRecordingEarly = () => {
    stopHardwareCapture();
    const elapsed = Math.max(
      1,
      recordedDuration ||
        Math.round((Date.now() - recordingStartTimestampRef.current) / 1000)
    );
    setRecordedDuration(elapsed);
    setInterimTranscript("");
    setPhase("COMPLETED");
  };

  // Speech Telemetry Metrics
  const telemetry = useMemo(() => {
    const fullText = `${transcript} ${interimTranscript}`.trim();
    const words = fullText ? fullText.split(/\s+/).filter(Boolean) : [];
    const wordCount = words.length;
    const effectiveSeconds = Math.max(
      recordedDuration,
      wordCount > 0 ? Math.min(question.recordSeconds, Math.round(wordCount / 2.2)) : 0
    );
    const wpm =
      effectiveSeconds > 0
        ? Math.round((wordCount / effectiveSeconds) * 60)
        : 0;
    const fillerMatches = fullText.match(FILLER_REGEX);
    const fillerCount = fillerMatches ? fillerMatches.length : 0;
    const timeUtilizationPercent = Math.min(
      100,
      Math.round((effectiveSeconds / question.recordSeconds) * 100)
    );

    return {
      wordCount,
      effectiveSeconds,
      wpm,
      fillerCount,
      timeUtilizationPercent,
    };
  }, [transcript, interimTranscript, recordedDuration, question.recordSeconds]);

  const handleEvaluateWithAI = async () => {
    const cleanTranscript = transcript.trim();
    if (!cleanTranscript) {
      setEvalError(
        "لطفاً ابتدا پاسخ خود را ضبط کنید یا متن گفتار خود را در کادر متن وارد نمایید."
      );
      return;
    }

    setIsEvaluating(true);
    setEvalError(null);

    try {
      const response = await fetch("/api/evaluate-speaking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          examType: question.exam,
          taskType: question.taskTitle,
          promptText: question.promptText,
          readAloudText: question.readAloudText,
          imageKeyElements: question.imageKeyElements,
          transcript: cleanTranscript,
          durationSeconds: telemetry.effectiveSeconds,
          targetSeconds: question.recordSeconds,
          wpm: telemetry.wpm,
          fillerCount: telemetry.fillerCount,
          timeUtilizationPercent: telemetry.timeUtilizationPercent,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to evaluate speaking response");
      }

      setEvaluation(data as SpeakingEvaluationResult);
      setPhase("COMPLETED");

      // Also save to local speaking archive for quick Hub preview
      try {
        const prevRaw = localStorage.getItem("lang_speaking_archive");
        const prev = prevRaw ? JSON.parse(prevRaw) : [];
        const nextEntry = {
          id: `spk-${Date.now()}`,
          subjectId: question.id,
          exam: question.exam,
          taskTitle: question.taskTitle,
          subjectTitle: question.subjectTitle,
          transcript: cleanTranscript,
          overallScore: data.overall_score,
          wpm: telemetry.wpm,
          durationSeconds: telemetry.effectiveSeconds,
          createdAt: new Date().toLocaleDateString(),
        };
        localStorage.setItem(
          "lang_speaking_archive",
          JSON.stringify([nextEntry, ...prev.slice(0, 19)])
        );
      } catch {}
    } catch (err) {
      setEvalError(
        err instanceof Error ? err.message : "خطا در ارتباط با مصحح هوش مصنوعی"
      );
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleSaveMistakeToAnki = async (
    errItem: SpokenErrorItem,
    idx: number
  ) => {
    try {
      await fetch("/api/mistakes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wrong_text: errItem.original_spoken,
          correct_text: errItem.natural_correction,
          category: errItem.category || "Speaking",
          explanation: errItem.explanation_fa,
        }),
      });
      setSavedMistakeIds((prev) => ({ ...prev, [idx]: true }));
    } catch {
      setSavedMistakeIds((prev) => ({ ...prev, [idx]: true }));
    }
  };

  const speakText = (text: string) => {
    const voice = isFrench ? "fr-CA-JeanNeural" : "en-CA-LiamNeural";
    playNaturalSpeech(text, { voice, rate: "-5%" });
  };

  const siblingQuestions = SPEAKING_QUESTIONS_BANK.filter(
    (q) => q.exam === question.exam
  );

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Breadcrumb & Sibling Task Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500">
          <Link
            href="/speaking"
            className="font-bold hover:text-[#1e3c72] dark:hover:text-sky-400"
          >
            ← Speaking Hub (مرکز مکالمه)
          </Link>
          <span>/</span>
          <span className="font-bold text-slate-700 dark:text-slate-200">
            {question.exam}
          </span>
          <span>/</span>
          <span className="font-extrabold text-[#1e3c72] dark:text-sky-400">
            {question.taskTitle}
          </span>
        </div>

        {/* Switch between tasks for this exam */}
        <div className="flex flex-wrap items-center gap-1.5">
          {siblingQuestions.map((sq) => (
            <Link
              key={sq.id}
              href={`/speaking/task/${sq.taskId}/subject/${sq.id}?mode=${studyMode}`}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                sq.id === question.id
                  ? "bg-[#1e3c72] text-white shadow-2xs"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-sky-400"
              }`}
            >
              {sq.taskBadge.split("•")[1]?.trim() || sq.taskTitle}
            </Link>
          ))}
        </div>
      </div>

      {/* 3-Mode Switcher Bar: Practice (default) | Exam | Mock */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="radiogroup"
          aria-label="Speaking Study Mode"
          className="inline-flex flex-wrap bg-slate-100 dark:bg-slate-800 p-1 rounded-xl gap-1"
        >
          {(
            [
              { id: "practice", label: "🛠️ تمرین آزاد (Practice)", activeCls: "bg-emerald-600 text-white shadow-2xs" },
              { id: "exam", label: "⏱️ حالت آزمون (Exam)", activeCls: "bg-rose-600 text-white shadow-2xs" },
              { id: "mock", label: "🏁 آزمون ماک (Mock)", activeCls: "bg-rose-900 text-white shadow-2xs" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={studyMode === m.id}
              onClick={() => setStudyMode(m.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
                studyMode === m.id
                  ? m.activeCls
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Phase Indicator Pill */}
        <div className="flex items-center gap-2 text-xs font-extrabold">
          <span className="text-slate-400">STATE:</span>
          <span
            className={`px-3 py-1 rounded-full ${
              phase === "IDLE"
                ? "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                : phase === "PREPARATION"
                  ? "bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 animate-pulse"
                  : phase === "RECORDING"
                    ? "bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 animate-pulse"
                    : "bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300"
            }`}
          >
            {phase === "IDLE" && "1. IDLE (آماده شروع)"}
            {phase === "PREPARATION" && "2. PREPARATION (در حال آمادگی)"}
            {phase === "RECORDING" && "3. RECORDING (در حال ضبط صدا 🔴)"}
            {phase === "COMPLETED" && "4. COMPLETED (پایان ضبط و آماده ارزیابی)"}
          </span>
        </div>
      </div>

      {/* Main Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left/Center Workspace (8 cols in Free mode with Coach open, or 12 cols) */}
        <div
          className={`${
            practiceMode === "free" && isCoachOpen
              ? "lg:col-span-8"
              : "lg:col-span-12"
          } space-y-6`}
        >
          {/* Prompt & Visual Card */}
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300">
                  {question.taskBadge}
                </span>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-2">
                  {question.subjectTitle}
                </h1>
                <p
                  dir="rtl"
                  className="text-xs sm:text-sm font-bold text-sky-700 dark:text-sky-400 mt-0.5"
                >
                  {question.faSubjectTitle}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {!isExamOrMock && (
                  <button
                    type="button"
                    onClick={() =>
                      speakText(question.readAloudText || question.promptText)
                    }
                    className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-sky-100 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    🔊 Listen Prompt
                  </button>
                )}
                {practiceMode === "free" && (
                  <button
                    type="button"
                    onClick={() => setIsCoachOpen((p) => !p)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold cursor-pointer"
                  >
                    {isCoachOpen ? "Hide Coach Panel" : "📖 پنل نکات و شابلون"}
                  </button>
                )}
              </div>
            </div>

            {/* Instructions Box */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
              <p
                data-selectable-study-text="true"
                data-study-unlocked={phase === "COMPLETED" ? "true" : undefined}
                dir="ltr"
                className="text-sm sm:text-base text-slate-800 dark:text-slate-100 leading-relaxed font-medium"
              >
                {question.promptText}
              </p>
              {(!isExamOrMock || phase === "COMPLETED") && (
                <p
                  dir="rtl"
                  className="text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200/70 dark:border-slate-700 pt-2 text-end"
                >
                  {question.faPromptTranslation}
                </p>
              )}
            </div>

            {/* PTE Read Aloud Target Paragraph */}
            {question.readAloudText && (
              <div className="p-5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border-2 border-indigo-300 dark:border-indigo-700 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    📖 Read Aloud Target Paragraph (Read this exact text aloud)
                  </span>
                  {!isExamOrMock && (
                    <button
                      type="button"
                      onClick={() => speakText(question.readAloudText!)}
                      className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      🔊 Hear Native Pacing
                    </button>
                  )}
                </div>
                <p
                  data-selectable-study-text="true"
                  data-study-unlocked={phase === "COMPLETED" ? "true" : undefined}
                  dir="ltr"
                  className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-8"
                >
                  {question.readAloudText}
                </p>
              </div>
            )}

            {/* Visual Prompt (Scene SVG, Bar Chart, Compare Cards, or Flyer Ad) */}
            {renderVisualPrompt(question)}

            {/* TCF Tâche 2 Interactive Examiner Role-Play Cards */}
            {question.examinerRoleplayReplies &&
              question.examinerRoleplayReplies.length > 0 && (
                <div className="p-4 rounded-2xl bg-purple-50/60 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-purple-800 dark:text-purple-300">
                      🎭 Interactive AI Examiner Role-Play (پاسخ‌های تعاملی ممتحن در Tâche 2)
                    </span>
                    <span dir="rtl" className="text-[11px] text-slate-500">
                      پس از پرسیدن سوال در هر موضوع، روی دکمه کلیک کنید تا پاسخ صوتی ممتحن را بشنوید
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {question.examinerRoleplayReplies.map((rp, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setRevealedRoleplayIdx(idx);
                          speakText(rp.examinerResponse);
                        }}
                        className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 hover:border-purple-500 text-start transition cursor-pointer"
                      >
                        <div className="text-xs font-extrabold text-purple-700 dark:text-purple-300">
                          🔊 {rp.questionTopic}
                        </div>
                        {revealedRoleplayIdx === idx && (
                          <div className="mt-2 space-y-1">
                            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                              « {rp.examinerResponse} »
                            </p>
                            <p
                              dir="rtl"
                              className="text-[11px] text-slate-500 text-end"
                            >
                              {rp.faTranslation}
                            </p>
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
          </section>

          {/* Recorder & State-Machine Control Deck */}
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              {/* Countdown Display & Visualizer */}
              <div className="flex items-center gap-5">
                <div
                  className={`w-24 h-24 rounded-2xl flex flex-col items-center justify-center font-mono border-2 ${
                    phase === "RECORDING"
                      ? "bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-600 dark:text-rose-300"
                      : phase === "PREPARATION"
                        ? "bg-amber-50 dark:bg-amber-950/60 border-amber-500 text-amber-700 dark:text-amber-300"
                        : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  }`}
                >
                  <span className="text-2xl font-black">
                    {Math.floor(secondsLeft / 60)}:
                    {String(secondsLeft % 60).padStart(2, "0")}
                  </span>
                  <span className="text-[10px] font-sans font-bold uppercase mt-0.5">
                    {phase === "PREPARATION"
                      ? "Prep Time"
                      : phase === "RECORDING"
                        ? "Recording"
                        : "Timer"}
                  </span>
                </div>

                <div className="space-y-2 flex-1">
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {phase === "IDLE" &&
                      "آماده شروع آزمون یا تمرین آزاد (Ready to Start)"}
                    {phase === "PREPARATION" &&
                      `زمان آمادگی (${question.prepSeconds} ثانیه) — پس از بوق، ضبط خودکار آغاز می‌شود`}
                    {phase === "RECORDING" &&
                      "🔴 میکروفون فعال است — با صدای رسا صحبت کنید"}
                    {phase === "COMPLETED" &&
                      "✅ ضبط به پایان رسید — می‌توانید صدای خود را بشنوید و ارزیابی هوشمند دریافت کنید"}
                  </div>

                  {/* Live Audio Level Bar */}
                  <div className="w-full max-w-md space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                      <span>Microphone Input Level</span>
                      <span>{phase === "RECORDING" ? `${micLevel}%` : "Standby"}</span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500 transition-all duration-75"
                        style={{
                          width: `${phase === "RECORDING" ? Math.max(8, micLevel) : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2.5">
                {phase === "IDLE" && (
                  <>
                    <button
                      type="button"
                      onClick={handleStartAutoSimulation}
                      className="px-5 py-3 rounded-xl bg-[#1e3c72] hover:bg-[#162d57] text-white font-extrabold text-xs sm:text-sm shadow-sm transition cursor-pointer"
                    >
                      ▶ شروع تست (Start Exam State-Machine)
                    </button>
                    <button
                      type="button"
                      onClick={handleStartRecordingImmediately}
                      className="px-4 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs sm:text-sm transition cursor-pointer"
                    >
                      🎙️ ضبط فوری بدون زمان آمادگی
                    </button>
                  </>
                )}

                {phase === "PREPARATION" && (
                  <button
                    type="button"
                    onClick={handleStartRecordingImmediately}
                    className="px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs sm:text-sm transition cursor-pointer"
                  >
                    ⏭️ رد کردن زمان آمادگی و شروع ضبط (Skip Prep)
                  </button>
                )}

                {phase === "RECORDING" && (
                  <button
                    type="button"
                    onClick={handleStopRecordingEarly}
                    className="px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs sm:text-sm shadow-md transition cursor-pointer"
                  >
                    ⏹ پایان ضبط (Stop Recording)
                  </button>
                )}

                {phase === "COMPLETED" && (
                  <button
                    type="button"
                    onClick={handleStartAutoSimulation}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer"
                  >
                    ↺ تلاش مجدد (Retry)
                  </button>
                )}
              </div>
            </div>

            {micWarning && (
              <div
                dir="rtl"
                className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200"
              >
                ⚠️ {micWarning}
              </div>
            )}

            {/* Audio Playback Player when recording is finished */}
            {audioUrl && (
              <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                  🎧 پخش صدای ضبط شده شما (Listen to Your Recording):
                </div>
                <audio controls src={audioUrl} className="h-9 w-full sm:w-80" />
              </div>
            )}

            {/* Live Speech Telemetry Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-center">
                <div className="text-lg font-black text-sky-600 dark:text-sky-400">
                  {telemetry.wpm} WPM
                </div>
                <div className="text-[11px] text-slate-500">
                  Speaking Rate (سرعت تکلم)
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-center">
                <div className="text-lg font-black text-indigo-600 dark:text-indigo-400">
                  {telemetry.wordCount}
                </div>
                <div className="text-[11px] text-slate-500">
                  Spoken Words (تعداد کلمات)
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-center">
                <div
                  className={`text-lg font-black ${
                    telemetry.fillerCount > 3
                      ? "text-rose-600"
                      : "text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  {telemetry.fillerCount}
                </div>
                <div className="text-[11px] text-slate-500">
                  Fillers / تپق (um, euh...)
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-center">
                <div className="text-lg font-black text-amber-600 dark:text-amber-400">
                  {telemetry.timeUtilizationPercent}%
                </div>
                <div className="text-[11px] text-slate-500">
                  Time Used ({telemetry.effectiveSeconds}s / {question.recordSeconds}s)
                </div>
              </div>
            </div>

            {/* Captured Speech-to-Text Transcript Area (with manual fallback / sample loader) */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                  📝 متن پیاده‌شده گفتار شما (Live Speech-to-Text Transcript — Editable):
                </label>
                <div className="flex items-center gap-2">
                  {!sttSupported && (
                    <span className="text-[11px] text-amber-600">
                      (مرورگر شما STT را پشتیبانی نمی‌کند؛ می‌توانید متن را تایپ کنید)
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setTranscript(question.nativeSampleTranscript);
                      setRecordedDuration(
                        Math.round(question.recordSeconds * 0.85)
                      );
                      setPhase("COMPLETED");
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-sky-100 dark:hover:bg-slate-700 text-[11px] font-bold text-sky-700 dark:text-sky-300 cursor-pointer"
                  >
                    ✨ بارگذاری نمونه پاسخ جهت تست مصحح AI
                  </button>
                </div>
              </div>

              <textarea
                rows={4}
                dir="ltr"
                value={
                  interimTranscript
                    ? `${transcript} ${interimTranscript}`
                    : transcript
                }
                onChange={(e) => {
                  setInterimTranscript("");
                  setTranscript(e.target.value);
                }}
                placeholder={
                  isFrench
                    ? "Votre transcription vocale apparaîtra ici en direct pendant l'enregistrement (vous pouvez aussi saisir ou modifier votre texte)..."
                    : "Your live speech-to-text transcript will appear here as you speak (you can also type or edit your transcript directly)..."
                }
                className="w-full p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            {/* Submit for AI Speaking Evaluation */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <p dir="rtl" className="text-xs text-slate-500">
                پس از اتمام صحبت، روی دکمه روبرو کلیک کنید تا نمره دقیق، تحلیل ۴
                معیار، بررسی تصویر و اصلاح جملات گفتاری را دریافت کنید.
              </p>
              <button
                type="button"
                disabled={isEvaluating}
                onClick={handleEvaluateWithAI}
                className="px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-extrabold text-xs sm:text-sm shadow-md transition cursor-pointer flex items-center gap-2"
              >
                {isEvaluating ? (
                  <span>⏳ در حال تحلیل گفتار توسط ممتحن هوشمند...</span>
                ) : (
                  <span>
                    ✨ دریافت نمره و تصحیح هوشمند اسپیکینگ (AI Speaking Grader)
                  </span>
                )}
              </button>
            </div>

            {evalError && (
              <div
                dir="rtl"
                className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300"
              >
                ❌ {evalError}
              </div>
            )}
          </section>

          {/* AI SPEAKING EVALUATION REPORT */}
          {evaluation && (
            <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-emerald-500/60 p-6 sm:p-8 shadow-xl space-y-6">
              {/* Top Score Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
                <div>
                  <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                    ✅ Official AI Speaking Evaluation ({question.exam})
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mt-2">
                    Overall Score: {evaluation.overall_score}
                  </h2>
                </div>
                <div className="flex items-center gap-3">
                  <div className="px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-center">
                    <div className="text-lg font-black text-sky-600 dark:text-sky-400">
                      {telemetry.wpm} WPM
                    </div>
                    <div className="text-[10px] text-slate-500">Pace</div>
                  </div>
                  <div className="px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-center">
                    <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                      {telemetry.timeUtilizationPercent}%
                    </div>
                    <div className="text-[10px] text-slate-500">Time Used</div>
                  </div>
                </div>
              </div>

              {/* 4 Speaking Dimension Scores */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    key: "coherence_fluency",
                    title: "Coherence & Fluency",
                    fa: "روانی کلام و انسجام",
                    data: evaluation.dimension_scores?.coherence_fluency,
                  },
                  {
                    key: "vocabulary",
                    title: "Lexical Precision",
                    fa: "دامنه واژگان",
                    data: evaluation.dimension_scores?.vocabulary,
                  },
                  {
                    key: "grammar_range",
                    title: "Grammar Range",
                    fa: "دقت و تنوع گرامری",
                    data: evaluation.dimension_scores?.grammar_range,
                  },
                  {
                    key: "task_fulfillment",
                    title: "Task Fulfillment",
                    fa: "انطباق با موضوع و زمان",
                    data: evaluation.dimension_scores?.task_fulfillment,
                  },
                ].map((dim) => (
                  <div
                    key={dim.key}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                        {dim.title}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 text-xs font-black">
                        {dim.data?.score ?? 0} / {dim.data?.maxScore ?? 12}
                      </span>
                    </div>
                    <div
                      dir="rtl"
                      className="text-[11px] font-bold text-sky-700 dark:text-sky-400"
                    >
                      {dim.fa}
                    </div>
                    <p
                      dir="rtl"
                      className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed text-end"
                    >
                      {dim.data?.commentFa}
                    </p>
                  </div>
                ))}
              </div>

              {/* PTE Read Aloud Word-by-Word Pronunciation/Fluency Diff */}
              {evaluation.read_aloud_diff &&
                evaluation.read_aloud_diff.length > 0 && (
                  <div className="p-5 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        🔍 PTE Read Aloud Word-by-Word Accuracy Diff
                      </h3>
                      <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                        Accuracy: {evaluation.read_aloud_accuracy_percent}%
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 leading-7 text-sm">
                      {evaluation.read_aloud_diff.map((tok, i) => {
                        if (tok.status === "correct") {
                          return (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/80 text-emerald-900 dark:text-emerald-200 font-semibold"
                            >
                              {tok.word}
                            </span>
                          );
                        }
                        if (tok.status === "omitted") {
                          return (
                            <span
                              key={i}
                              title="Omitted word (کلمه جا افتاده)"
                              className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 line-through font-bold"
                            >
                              {tok.word}
                            </span>
                          );
                        }
                        if (tok.status === "substituted") {
                          return (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200 font-bold"
                            >
                              <span className="line-through opacity-70 me-1">
                                {tok.word}
                              </span>
                              → {tok.spokenWord}
                            </span>
                          );
                        }
                        return (
                          <span
                            key={i}
                            title="Extra inserted word"
                            className="px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-300 font-semibold"
                          >
                            +{tok.word}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* Image Elements Verification Checklist (CELPIP Task 3 / PTE Describe Image) */}
              {evaluation.image_elements_verified &&
                evaluation.image_elements_verified.length > 0 && (
                  <div className="p-5 rounded-2xl bg-sky-50/60 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 space-y-3">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      🖼️ Visual Scene &amp; Chart Elements Verified by AI
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {evaluation.image_elements_verified.map((el, i) => (
                        <div
                          key={i}
                          className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-bold text-slate-800 dark:text-slate-100">
                              {el.mentioned ? "✅ " : "⚠️ "}
                              {el.element}
                            </div>
                            <div
                              dir="rtl"
                              className="text-slate-500 mt-1 text-end"
                            >
                              {el.commentFa}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* Persian Coaching Summary */}
              <div
                dir="rtl"
                className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed"
              >
                <strong className="text-emerald-800 dark:text-emerald-300 block mb-1">
                  💡 جمع‌بندی ممتحن و توصیه برای ارتقای نمره:
                </strong>
                {evaluation.persian_coaching_summary}
              </div>

              {/* Categorized Spoken Errors with "Add to My Mistakes (Anki SRS)" */}
              {evaluation.spoken_errors &&
                evaluation.spoken_errors.length > 0 && (
                  <div className="space-y-3">
                    <h3
                      dir="rtl"
                      className="text-base font-extrabold text-slate-900 dark:text-white text-end"
                    >
                      🛠️ اصلاحات جملات گفتاری شما ({evaluation.spoken_errors.length}{" "}
                      مورد)
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {evaluation.spoken_errors.map((err, idx) => (
                        <div
                          key={idx}
                          className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-2">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300">
                              {err.category}
                            </span>
                            <div className="text-xs line-through text-rose-600 dark:text-rose-400">
                              {err.original_spoken}
                            </div>
                            <div className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                              ✓ {err.natural_correction}
                            </div>
                            <p
                              dir="rtl"
                              className="text-xs text-slate-600 dark:text-slate-300 text-end"
                            >
                              {err.explanation_fa}
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={savedMistakeIds[idx]}
                            onClick={() => handleSaveMistakeToAnki(err, idx)}
                            className="self-end px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:bg-emerald-600 text-white text-xs font-bold transition cursor-pointer"
                          >
                            {savedMistakeIds[idx]
                              ? "✓ به دفتر خطاها اضافه شد"
                              : "📓 افزودن به دفتر خطاها"}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* High-Scoring Native Sample Transcript + TTS */}
              <div className="p-5 rounded-2xl bg-slate-900 text-white space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    🏅 High-Scoring Native Sample Transcript (CLB 10+ / C1)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      speakText(
                        evaluation.native_sample_transcript ||
                          question.nativeSampleTranscript
                      )
                    }
                    className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition cursor-pointer"
                  >
                    🔊 شنیدن تلفظ استاندارد (Listen Native Model)
                  </button>
                </div>
                <p className="text-sm text-sky-100 leading-7">
                  {evaluation.native_sample_transcript ||
                    question.nativeSampleTranscript}
                </p>
              </div>
            </section>
          )}
        </div>

        {/* Right Side-Panel in Mode B (Free Practice Coaching Panel) */}
        {practiceMode === "free" && isCoachOpen && (
          <aside
            dir="rtl"
            className="lg:col-span-4 space-y-5 text-end"
          >
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                💡 نکات کلیدی، قالب‌های جمله‌سازی و واژگان پیشنهادی
              </h2>

              {/* Persian Tips */}
              <div className="space-y-2">
                <div className="text-xs font-extrabold text-sky-700 dark:text-sky-400">
                  استراتژی پاسخ‌دهی:
                </div>
                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {question.tipsFa.map((tip, i) => (
                    <li
                      key={i}
                      className="p-2.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-800/60"
                    >
                      • {tip}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Shablons */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-extrabold text-indigo-700 dark:text-indigo-400">
                  ✨ قالب‌های جمله‌سازی (Speaking Shablons):
                </div>
                {question.shablons.map((sh, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                        {sh.label}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => speakText(sh.phrase)}
                          className="text-[11px] px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 font-bold cursor-pointer"
                        >
                          🔊
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setTranscript((prev) =>
                              `${prev} ${sh.phrase}`.trim()
                            )
                          }
                          className="text-[11px] px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold cursor-pointer"
                        >
                          + درج در پاسخ
                        </button>
                      </div>
                    </div>
                    <p
                      dir="ltr"
                      className="text-xs font-semibold text-slate-900 dark:text-white text-start"
                    >
                      {sh.phrase}
                    </p>
                    <p className="text-[11px] text-slate-500">{sh.fa}</p>
                  </div>
                ))}
              </div>

              {/* Suggested Vocabulary */}
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-extrabold text-amber-700 dark:text-amber-400">
                  📚 واژگان پیشنهادی سطح بالا:
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {question.suggestedVocab.map((v, i) => (
                    <div
                      key={i}
                      className="p-2.5 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/60 flex items-center justify-between text-xs"
                    >
                      <span className="text-slate-700 dark:text-slate-300 font-medium">
                        {v.fa}
                      </span>
                      <button
                        type="button"
                        dir="ltr"
                        onClick={() => speakText(v.word)}
                        className="font-extrabold text-slate-900 dark:text-white hover:text-sky-600 cursor-pointer"
                      >
                        🔊 {v.word}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

export default function SpeakingSubjectSimulatorPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto p-12 text-center text-sm text-slate-500">
          Loading Speaking Simulator &amp; Audio Engine...
        </div>
      }
    >
      <SpeakingSimulatorInner />
    </Suspense>
  );
}

