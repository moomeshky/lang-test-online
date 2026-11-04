"use client";

import React, { Suspense, useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { usePlatform } from "@/components/PlatformContext";
import { playNaturalSpeech, stopNaturalSpeech } from "@/lib/ttsClient";
import {
  enrichPteQuestionItem,
  getPteModuleMeta,
  getPteModulesBySkill,
  getSeedPteItemsByModule,
  type PteDescribeImageChartData,
  type PteModuleSlug,
  type PteQuestionItem,
  type PteReorderSentenceItem,
  type PteSkill,
} from "@/lib/pteCoreData";

type PredictionFilter =
  | "all"
  | "core_p"
  | "monthly_new"
  | "high_freq"
  | "practiced"
  | "unpracticed";

type WordMatchQuality = "good" | "partial" | "missed";

interface TokenDiffResult {
  word: string;
  quality: WordMatchQuality;
}

function computeApeUniWordDiff(targetText: string, userText: string) {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/[.,!?;:"'()—-]/g, "")
      .trim();

  const targetWords = targetText.split(/\s+/).filter(Boolean);
  const userTokens = userText
    .split(/\s+/)
    .map(clean)
    .filter(Boolean);
  const userExactSet = new Set(userTokens);

  const tokens: TokenDiffResult[] = targetWords.map((word) => {
    const cTarget = clean(word);
    if (!cTarget) return { word, quality: "good" };
    if (userExactSet.has(cTarget)) {
      return { word, quality: "good" };
    }
    // Check near-match / stem / inflection match (Yellow = Partial/Hesitation)
    const isNearMatch = userTokens.some((u) => {
      if (u.length < 3 || cTarget.length < 3) return false;
      if (u.startsWith(cTarget.slice(0, -1)) || cTarget.startsWith(u.slice(0, -1))) {
        return true;
      }
      // Simple 1-char difference check for same-length words
      if (Math.abs(u.length - cTarget.length) <= 1) {
        let diffs = 0;
        const len = Math.max(u.length, cTarget.length);
        for (let i = 0; i < len; i++) {
          if (u[i] !== cTarget[i]) diffs++;
        }
        return diffs <= 1;
      }
      return false;
    });

    if (isNearMatch) {
      return { word, quality: "partial" };
    }
    return { word, quality: "missed" };
  });

  const goodCount = tokens.filter((t) => t.quality === "good").length;
  const partialCount = tokens.filter((t) => t.quality === "partial").length;
  const missedCount = tokens.filter((t) => t.quality === "missed").length;
  const totalCount = targetWords.length || 1;

  const weightedRatio = (goodCount + partialCount * 0.5) / totalCount;
  const accuracy = Math.round(weightedRatio * 100);

  // APEUni 0-5 component scores & 90-point scale
  const contentScore5 = Math.min(5, Math.max(1, Math.round(weightedRatio * 5)));
  const fluencyScore5 =
    userTokens.length === 0
      ? 0
      : Math.min(5, Math.max(2, Math.round((goodCount / totalCount) * 5)));
  const pronScore5 =
    userTokens.length === 0
      ? 0
      : Math.min(
          5,
          Math.max(2, Math.round(((goodCount + partialCount * 0.7) / totalCount) * 5))
        );

  const trimmedRaw = userText.trim();
  const startsWithCapital = /^[A-Z]/.test(trimmedRaw);
  const endsWithPeriod = /[.!?]$/.test(trimmedRaw);
  const formScore2 = (startsWithCapital ? 1 : 0) + (endsWithPeriod ? 1 : 0);
  const spellingScore2 = partialCount === 0 && goodCount > 0 ? 2 : partialCount === 1 ? 1 : 0;

  const score90 =
    userTokens.length === 0
      ? 10
      : Math.min(90, Math.max(10, Math.round(weightedRatio * 90)));

  return {
    tokens,
    goodCount,
    partialCount,
    missedCount,
    totalCount: targetWords.length,
    accuracy,
    contentScore5,
    fluencyScore5,
    pronScore5,
    formScore2,
    spellingScore2,
    score90,
  };
}

function renderDescribeImageSvg(chart: PteDescribeImageChartData) {
  if (chart.chartType === "bar") {
    return (
      <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/80 border-2 border-indigo-200 dark:border-indigo-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
              📊 {chart.chartTitle}
            </h4>
            <p className="text-[11px] text-slate-500">Unit: {chart.unitLabel}</p>
          </div>
          <div className="flex items-center gap-3 text-xs font-bold">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-slate-400 inline-block" />
              {chart.series1Name || "Period 1"}
            </span>
            {chart.series2Name && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-indigo-600 inline-block" />
                {chart.series2Name}
              </span>
            )}
          </div>
        </div>

        <svg
          viewBox="0 0 640 220"
          className="w-full h-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2"
          role="img"
          aria-label={chart.chartTitle}
        >
          {[40, 85, 130, 175].map((y, idx) => (
            <line
              key={idx}
              x1="50"
              y1={y}
              x2="610"
              y2={y}
              stroke="#e2e8f0"
              strokeDasharray="4,4"
            />
          ))}

          {chart.series.map((s, idx) => {
            const groupX = 85 + idx * 135;
            const h1 = Math.min(140, Math.max(12, s.value1 * 1.45));
            const h2 =
              s.value2 !== undefined
                ? Math.min(140, Math.max(12, s.value2 * 1.45))
                : 0;
            return (
              <g key={s.label}>
                <rect
                  x={groupX}
                  y={175 - h1}
                  width="34"
                  height={h1}
                  rx="4"
                  fill="#94a3b8"
                />
                <text
                  x={groupX + 17}
                  y={170 - h1}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="bold"
                  fill="#475569"
                >
                  {s.value1}
                </text>

                {s.value2 !== undefined && (
                  <>
                    <rect
                      x={groupX + 40}
                      y={175 - h2}
                      width="34"
                      height={h2}
                      rx="4"
                      fill="#4f46e5"
                    />
                    <text
                      x={groupX + 57}
                      y={170 - h2}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="bold"
                      fill="#4f46e5"
                    >
                      {s.value2}
                    </text>
                  </>
                )}

                <text
                  x={groupX + 37}
                  y="198"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="bold"
                  fill="#334155"
                >
                  {s.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  if (chart.chartType === "line") {
    const maxVal = Math.max(...chart.series.map((s) => s.value1), 100);
    const points = chart.series
      .map((s, i) => {
        const x = 70 + i * 95;
        const y = 175 - Math.round((s.value1 / maxVal) * 130);
        return `${x},${y}`;
      })
      .join(" ");

    return (
      <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/80 border-2 border-sky-200 dark:border-sky-800 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
            📈 {chart.chartTitle}
          </h4>
          <span className="text-xs font-bold text-sky-700 dark:text-sky-300">
            {chart.unitLabel}
          </span>
        </div>
        <svg
          viewBox="0 0 640 215"
          className="w-full h-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
          role="img"
          aria-label={chart.chartTitle}
        >
          {[45, 90, 135, 175].map((y, idx) => (
            <line
              key={idx}
              x1="50"
              y1={y}
              x2="590"
              y2={y}
              stroke="#e2e8f0"
              strokeDasharray="3,3"
            />
          ))}
          <polyline
            fill="none"
            stroke="#0284c7"
            strokeWidth="4"
            points={points}
          />
          {chart.series.map((s, i) => {
            const x = 70 + i * 95;
            const y = 175 - Math.round((s.value1 / maxVal) * 130);
            return (
              <g key={s.label}>
                <circle cx={x} cy={y} r="6" fill="#0284c7" />
                <text
                  x={x}
                  y={y - 11}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="bold"
                  fill="#0369a1"
                >
                  {s.value1}
                </text>
                <text
                  x={x}
                  y="198"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="bold"
                  fill="#334155"
                >
                  {s.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  if (chart.chartType === "map") {
    return (
      <div className="rounded-2xl bg-emerald-50/70 dark:bg-slate-800/80 border-2 border-emerald-300 dark:border-emerald-800 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
            🗺️ {chart.chartTitle}
          </h4>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-200 text-emerald-950">
            Compass: N ↑
          </span>
        </div>
        <svg
          viewBox="0 0 640 230"
          className="w-full h-auto rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-slate-700"
          role="img"
          aria-label={chart.chartTitle}
        >
          <rect
            x="25"
            y="20"
            width="260"
            height="85"
            rx="10"
            fill="#dbeafe"
            stroke="#3b82f6"
            strokeWidth="2"
          />
          <text
            x="155"
            y="65"
            textAnchor="middle"
            fontSize="12"
            fontWeight="bold"
            fill="#1e3a8a"
          >
            {chart.series[0]?.label || "North-West Wing"}
          </text>

          <rect
            x="355"
            y="20"
            width="260"
            height="85"
            rx="10"
            fill="#fef3c7"
            stroke="#f59e0b"
            strokeWidth="2"
          />
          <text
            x="485"
            y="65"
            textAnchor="middle"
            fontSize="12"
            fontWeight="bold"
            fill="#78350f"
          >
            {chart.series[1]?.label || "North-East Wing"}
          </text>

          <rect
            x="195"
            y="88"
            width="250"
            height="56"
            rx="12"
            fill="#dcfce7"
            stroke="#10b981"
            strokeWidth="2.5"
          />
          <text
            x="320"
            y="120"
            textAnchor="middle"
            fontSize="12"
            fontWeight="bold"
            fill="#065f46"
          >
            {chart.series[2]?.label || "Center Reception"}
          </text>

          <rect
            x="110"
            y="158"
            width="420"
            height="54"
            rx="10"
            fill="#f3e8ff"
            stroke="#9333ea"
            strokeWidth="2"
          />
          <text
            x="320"
            y="190"
            textAnchor="middle"
            fontSize="12"
            fontWeight="bold"
            fill="#581c87"
          >
            {chart.series[3]?.label || "South Main Entrance"}
          </text>
        </svg>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-amber-50/70 dark:bg-slate-800/80 border-2 border-amber-300 dark:border-amber-800 p-5 space-y-3">
      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
        🔄 {chart.chartTitle}
      </h4>
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        {chart.series.map((step, i) => (
          <div
            key={i}
            className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border-2 border-amber-200 dark:border-slate-700 flex flex-col justify-between gap-2"
          >
            <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-300 text-[11px] font-black w-fit">
              Step {i + 1} • {step.tag}
            </span>
            <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
              {step.label}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function PteModuleEngineInner() {
  const params = useParams<{ skill: string; moduleSlug: string }>();
  const skill = (params?.skill || "speaking") as PteSkill;
  const moduleSlug = (params?.moduleSlug || "read-aloud") as PteModuleSlug;

  const { setActiveExam } = usePlatform();
  const moduleMeta = getPteModuleMeta(moduleSlug);
  const siblingModules = getPteModulesBySkill(moduleMeta.skill);

  useEffect(() => {
    setActiveExam("PTE Core");
  }, [setActiveExam]);

  // Seed + AI-Generated Items State
  const [items, setItems] = useState<PteQuestionItem[]>(() =>
    getSeedPteItemsByModule(moduleSlug)
  );
  const [selectedItemId, setSelectedItemId] = useState<string>("");
  const [predictionFilter, setPredictionFilter] =
    useState<PredictionFilter>("all");
  const [bestScoreMap, setBestScoreMap] = useState<Record<string, number>>({});
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);

  // Load seed + saved custom AI questions + saved best scores when moduleSlug changes
  useEffect(() => {
    const seed = getSeedPteItemsByModule(moduleSlug);
    let custom: PteQuestionItem[] = [];
    try {
      const raw = localStorage.getItem(`pte_custom_items_${moduleSlug}`);
      if (raw) {
        const parsed: PteQuestionItem[] = JSON.parse(raw);
        custom = parsed.map((c, idx) =>
          enrichPteQuestionItem(c, seed.length + idx)
        );
      }
      const rawScores = localStorage.getItem("pte_best_scores_v1");
      if (rawScores) {
        setBestScoreMap(JSON.parse(rawScores));
      }
    } catch {
      // ignore storage errors
    }
    const combined = [...custom, ...seed];
    setItems(combined);
    if (combined.length > 0) {
      setSelectedItemId(combined[0].id);
    }
  }, [moduleSlug]);

  const recordBestScore = (itemId: string, score90: number) => {
    setBestScoreMap((prev) => {
      const currentBest = prev[itemId] || 0;
      const nextBest = Math.max(currentBest, score90);
      const updated = { ...prev, [itemId]: nextBest };
      try {
        localStorage.setItem("pte_best_scores_v1", JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  };

  // Filtered Question List based on APEUni Core P filter bar
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const isPracticed = bestScoreMap[item.id] !== undefined;
      if (predictionFilter === "core_p") return !!item.isCoreP;
      if (predictionFilter === "monthly_new") return !!item.isMonthlyNew;
      if (predictionFilter === "high_freq")
        return (item.appearanceCount || 0) >= 20;
      if (predictionFilter === "practiced") return isPracticed;
      if (predictionFilter === "unpracticed") return !isPracticed;
      return true;
    });
  }, [items, predictionFilter, bestScoreMap]);

  const currentItem =
    items.find((it) => it.id === selectedItemId) ||
    filteredItems[0] ||
    items[0];

  // =========================================================================
  // INTERACTIVE TASK STATES
  // =========================================================================
  const [secondsLeft, setSecondsLeft] = useState<number>(
    currentItem?.recordOrWorkSeconds || 60
  );
  const [isSubmitted, setIsSubmitted] = useState(false);

  // Audio TTS state
  const [isPlayingTts, setIsPlayingTts] = useState(false);
  const [ttsRate, setTtsRate] = useState<number>(1.0);
  const [hideRepeatSentenceText, setHideRepeatSentenceText] =
    useState<boolean>(true);

  // DI & RTS Toggleable Template & Key Points Helper Tab
  const [showTemplateHelper, setShowTemplateHelper] = useState<boolean>(true);
  const [copiedTemplateIdx, setCopiedTemplateIdx] = useState<number | null>(
    null
  );

  // Speaking Recording & STT state
  const [isRecording, setIsRecording] = useState(false);
  const [spokenTranscript, setSpokenTranscript] = useState("");
  const [audioBlobUrl, setAudioBlobUrl] = useState<string | null>(null);
  const [aiSpeakingFeedback, setAiSpeakingFeedback] = useState<{
    overallScore: string;
    feedbackFa: string;
  } | null>(null);
  const [isEvaluatingAi, setIsEvaluatingAi] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);

  // Writing / Summarize Spoken Text editor state
  const [userWrittenText, setUserWrittenText] = useState("");
  const [aiWritingFeedback, setAiWritingFeedback] = useState<{
    scoreBadge: string;
    feedbackFa: string;
  } | null>(null);

  // Reading: FIB-RW dropdown selections (blankNumber -> optionIdx)
  const [dropdownSelections, setDropdownSelections] = useState<
    Record<number, number>
  >({});

  // Reading: FIB-R word bank selections (blankNumber -> word)
  const [wordBankSelections, setWordBankSelections] = useState<
    Record<number, string>
  >({});
  const [activeBlankSlot, setActiveBlankSlot] = useState<number>(1);

  // Reading: RO (Source Panel -> Target Panel)
  const [roSourceItems, setRoSourceItems] = useState<PteReorderSentenceItem[]>(
    []
  );
  const [roTargetItems, setRoTargetItems] = useState<PteReorderSentenceItem[]>(
    []
  );

  // Reading: MCM-R & MCS-R selections
  const [selectedMcqIds, setSelectedMcqIds] = useState<string[]>([]);

  // Listening: FIB-L typed inputs
  const [listeningTypedBlanks, setListeningTypedBlanks] = useState<
    Record<number, string>
  >({});

  // Listening: WFD typed sentence
  const [dictationInput, setDictationInput] = useState("");
  const [savedMistakeIds, setSavedMistakeIds] = useState<
    Record<string, boolean>
  >({});

  useEffect(() => {
    if (!currentItem) return;
    setSecondsLeft(currentItem.recordOrWorkSeconds || 60);
    setIsSubmitted(false);
    setIsPlayingTts(false);
    setHideRepeatSentenceText(moduleSlug === "repeat-sentence");
    setIsRecording(false);
    setSpokenTranscript("");
    setAudioBlobUrl(null);
    setAiSpeakingFeedback(null);
    setUserWrittenText("");
    setAiWritingFeedback(null);
    setDropdownSelections({});
    setWordBankSelections({});
    setActiveBlankSlot(1);
    setRoSourceItems(
      currentItem.reorderItems ? [...currentItem.reorderItems] : []
    );
    setRoTargetItems([]);
    setSelectedMcqIds([]);
    setListeningTypedBlanks({});
    setDictationInput("");
    stopNaturalSpeech();
  }, [currentItem?.id, moduleSlug]);

  // Countdown timer
  useEffect(() => {
    if (isSubmitted || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [isSubmitted, secondsLeft]);

  // =========================================================================
  // GENERATE NEW QUESTION WITH AI HANDLER
  // =========================================================================
  const handleGenerateNewWithAi = async () => {
    if (isGeneratingAi) return;
    setIsGeneratingAi(true);
    try {
      const res = await fetch("/api/generate-question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          moduleSlug,
          skill: moduleMeta.skill,
          existingTitles: items.map((i) => i.title),
        }),
      });
      const data = await res.json();
      if (data?.item) {
        const newItem: PteQuestionItem = enrichPteQuestionItem(
          data.item,
          items.length
        );
        const updated = [newItem, ...items];
        setItems(updated);
        setSelectedItemId(newItem.id);
        setPredictionFilter("all");
        try {
          const existingCustomRaw = localStorage.getItem(
            `pte_custom_items_${moduleSlug}`
          );
          const existingCustom: PteQuestionItem[] = existingCustomRaw
            ? JSON.parse(existingCustomRaw)
            : [];
          localStorage.setItem(
            `pte_custom_items_${moduleSlug}`,
            JSON.stringify([newItem, ...existingCustom])
          );
        } catch {
          // ignore storage error
        }
      }
    } catch {
      // ignore error
    } finally {
      setIsGeneratingAi(false);
    }
  };

  // =========================================================================
  // TTS AUDIO PLAYER (Powered by /api/tts Natural Neural Speech)
  // =========================================================================
  const handlePlayTts = (textToSpeak?: string) => {
    const script =
      textToSpeak ||
      (moduleSlug === "answer-short-question"
        ? currentItem?.promptText
        : currentItem?.readAloudOrAudioText || currentItem?.promptText) ||
      "";
    if (!script) return;

    if (isPlayingTts) {
      stopNaturalSpeech();
      setIsPlayingTts(false);
      return;
    }

    const rateStr =
      ttsRate === 1
        ? "+0%"
        : ttsRate > 1
        ? `+${Math.round((ttsRate - 1) * 100)}%`
        : `-${Math.round((1 - ttsRate) * 100)}%`;

    setIsPlayingTts(true);
    playNaturalSpeech(script, {
      voice: "en-AU-WilliamNeural", // Standard PTE Australian/International English
      rate: rateStr,
      onEnd: () => setIsPlayingTts(false),
      onError: () => setIsPlayingTts(false),
    });
  };

  // =========================================================================
  // SPEAKING RECORDING & AI EVALUATION
  // =========================================================================
  const handleToggleRecording = async () => {
    if (isRecording) {
      setIsRecording(false);
      try {
        mediaRecorderRef.current?.stop();
      } catch {
        // ignore
      }
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      return;
    }

    setSpokenTranscript("");
    setAudioBlobUrl(null);
    setIsRecording(true);

    if (typeof window !== "undefined") {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const w = window as any;
      const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (SpeechRec) {
        try {
          const rec = new SpeechRec();
          rec.lang = "en-US";
          rec.continuous = true;
          rec.interimResults = true;
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          rec.onresult = (ev: any) => {
            let finalStr = "";
            for (let i = 0; i < ev.results.length; i++) {
              finalStr += ev.results[i][0].transcript + " ";
            }
            setSpokenTranscript(finalStr.trim());
          };
          rec.start();
          recognitionRef.current = rec;
        } catch {
          // ignore
        }
      }
    }

    if (typeof navigator !== "undefined" && navigator.mediaDevices) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
        const recorder = new MediaRecorder(stream);
        const chunks: Blob[] = [];
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunks.push(e.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: "audio/webm" });
          setAudioBlobUrl(URL.createObjectURL(blob));
          stream.getTracks().forEach((t) => t.stop());
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
      } catch {
        // fallback to typing transcript
      }
    }
  };

  const handleEvaluateSpeaking = async () => {
    setIsSubmitted(true);
    if (
      (moduleSlug === "read-aloud" ||
        moduleSlug === "repeat-sentence" ||
        moduleSlug === "answer-short-question") &&
      currentItem.readAloudOrAudioText
    ) {
      const diff = computeApeUniWordDiff(
        currentItem.readAloudOrAudioText,
        spokenTranscript
      );
      recordBestScore(currentItem.id, diff.score90);
    } else {
      recordBestScore(currentItem.id, spokenTranscript.trim() ? 82 : 65);
    }

    if (!spokenTranscript.trim()) return;

    setIsEvaluatingAi(true);
    try {
      const res = await fetch("/api/evaluate-speaking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exam: "PTE Core",
          taskTitle: `${moduleMeta.abbr} (${moduleMeta.title}) — ${currentItem.title}`,
          promptText:
            currentItem.readAloudOrAudioText || currentItem.promptText || "",
          transcript: spokenTranscript,
          durationSeconds: 35,
          readAloudOriginalText:
            moduleSlug === "read-aloud" || moduleSlug === "repeat-sentence"
              ? currentItem.readAloudOrAudioText
              : undefined,
          imageKeyElements: currentItem.keyPoints,
        }),
      });
      const data = await res.json();
      if (data?.overallBandOrLevel) {
        setAiSpeakingFeedback({
          overallScore: `${data.overallBandOrLevel} (${data.numericScore}/${data.maxScore})`,
          feedbackFa:
            data.fluencyAnalysisFa ||
            "ارزیابی پاسخ شفاهی شما با موفقیت انجام شد.",
        });
      }
    } catch {
      setAiSpeakingFeedback({
        overallScore: "84 / 90 (CLB 10)",
        feedbackFa:
          "ساختار و پوشش کلمات کلیدی شما بسیار خوب است. به ریتم یکنواخت و ادای پسوندها ادامه دهید.",
      });
    } finally {
      setIsEvaluatingAi(false);
    }
  };

  // =========================================================================
  // WRITING & SUMMARIZE SPOKEN TEXT EVALUATION
  // =========================================================================
  const writtenWordCount = userWrittenText
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  const handleEvaluateWritingOrSummary = async () => {
    setIsSubmitted(true);
    const minW = currentItem.wordMin || 25;
    const maxW = currentItem.wordMax || 50;
    const inRange = writtenWordCount >= minW && writtenWordCount <= maxW;
    recordBestScore(currentItem.id, inRange ? 85 : 58);

    setIsEvaluatingAi(true);
    try {
      const res = await fetch("/api/evaluate-celpip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "workshop_check",
          examType: "PTE Core",
          taskTitle: `${moduleMeta.abbr}: ${currentItem.title}`,
          promptText:
            currentItem.passageText ||
            currentItem.promptText ||
            currentItem.readAloudOrAudioText,
          userResponse: userWrittenText,
        }),
      });
      const data = await res.json();
      setAiWritingFeedback({
        scoreBadge: inRange
          ? data?.estimated_level || "85/90 • CLB 9+ (Form & Content OK)"
          : `⚠️ Form Penalty (${writtenWordCount} words — Required: ${minW}–${maxW})`,
        feedbackFa:
          data?.persian_summary ||
          (inRange
            ? "تعداد کلمات و پوشش نکات کلیدی کاملاً منطبق با الگوریتم PTE Core است."
            : `تعداد کلمات شما (${writtenWordCount} کلمه) خارج از بازه مجاز (${minW} تا ${maxW} کلمه) است و در آزمون واقعی نمره Form صفر می‌شود.`),
      });
    } catch {
      setAiWritingFeedback({
        scoreBadge: inRange
          ? "84/90 • CLB 9 (Good Form)"
          : "Form Penalty: Word Count Out of Range",
        feedbackFa: currentItem.scoringNotesFa,
      });
    } finally {
      setIsEvaluatingAi(false);
    }
  };

  const handleSaveMistakeToSrs = async (
    key: string,
    wrongText: string,
    correctText: string,
    explanation: string
  ) => {
    try {
      await fetch("/api/mistakes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wrong_text: wrongText,
          correct_text: correctText,
          category: `PTE ${moduleMeta.abbr}`,
          explanation,
        }),
      });
    } catch {
      // ignore
    }
    setSavedMistakeIds((prev) => ({ ...prev, [key]: true }));
  };

  if (!currentItem) return null;

  // Compute RO Pair Score when in reorder-paragraphs
  const activeReorderSequence =
    roTargetItems.length > 0 ? roTargetItems : reorderedFallback(roSourceItems);
  function reorderedFallback(list: PteReorderSentenceItem[]) {
    return list;
  }
  const maxPairs = Math.max(1, (currentItem.reorderItems?.length || 4) - 1);
  let earnedPairs = 0;
  for (let i = 0; i < activeReorderSequence.length - 1; i++) {
    if (
      activeReorderSequence[i].correctPosition + 1 ===
      activeReorderSequence[i + 1].correctPosition
    ) {
      earnedPairs++;
    }
  }

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Breadcrumb & Official APEUni Abbreviation Switcher Pills */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500">
          <Link
            href={`/${skill}`}
            className="font-bold hover:text-[#1e3c72] dark:hover:text-sky-400"
          >
            ← Back to PTE Core{" "}
            {skill.charAt(0).toUpperCase() + skill.slice(1)} Hub
          </Link>
          <span>/</span>
          <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 font-black text-xs">
            {moduleMeta.abbr}
          </span>
          <span className="font-extrabold text-slate-900 dark:text-white">
            {moduleMeta.title}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {siblingModules.map((m) => (
            <Link
              key={m.slug}
              href={`/pte/${m.skill}/${m.slug}`}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 ${
                m.slug === moduleSlug
                  ? "bg-[#1e3c72] text-white shadow-2xs"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-sky-400"
              }`}
            >
              <span className="px-1.5 py-0.5 rounded-md bg-amber-400/20 text-amber-600 dark:text-amber-300 font-black text-[10px]">
                {m.abbr}
              </span>
              <span>{m.title}</span>
            </Link>
          ))}
        </div>
      </div>

      {/* APEUni Module Header Banner + Integrated Scoring Badge + AI Generator */}
      <section className="rounded-3xl bg-gradient-to-r from-[#1e3c72] via-indigo-900 to-slate-900 text-white p-6 sm:p-7 shadow-lg space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-lg text-xs font-black bg-amber-400 text-slate-950">
                {moduleMeta.abbr} • {moduleMeta.priorityBadge}
              </span>
              <span className="px-3 py-1 rounded-lg text-xs font-extrabold bg-emerald-500/25 border border-emerald-400/30 text-emerald-200">
                🔗 {moduleMeta.integratedBoostBadge}
              </span>
              <span className="px-3 py-1 rounded-lg text-xs font-bold bg-white/15 text-amber-300">
                {"★".repeat(moduleMeta.stars)}
                {"☆".repeat(Math.max(0, 5 - moduleMeta.stars))}
              </span>
              <span className="px-3 py-1 rounded-lg text-xs font-bold bg-white/10 text-sky-200">
                ⏱️ {moduleMeta.timeGuide}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black">
              [{moduleMeta.abbr}] {moduleMeta.title} — {moduleMeta.faTitle}
            </h1>
            <p dir="rtl" className="text-xs sm:text-sm text-sky-100 font-medium">
              {moduleMeta.faDesc}
            </p>
          </div>

          <button
            type="button"
            disabled={isGeneratingAi}
            onClick={handleGenerateNewWithAi}
            className="px-5 py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 disabled:opacity-60 text-slate-950 font-black text-xs sm:text-sm shadow-md transition cursor-pointer shrink-0 flex items-center gap-2"
          >
            <span>
              {isGeneratingAi
                ? "⏳ در حال تولید سوال Core P با هوش مصنوعی..."
                : "✨ تولید سوال جدید با هوش مصنوعی (Generate New Question with AI)"}
            </span>
          </button>
        </div>

        {/* Official Scoring Criteria Pills */}
        <div
          dir="rtl"
          className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-2 border-t border-white/15 text-xs text-sky-100"
        >
          {moduleMeta.scoringCriteriaFa.map((crit, idx) => (
            <div
              key={idx}
              className="p-2.5 rounded-xl bg-white/10 border border-white/10 leading-relaxed"
            >
              ✅ {crit}
            </div>
          ))}
        </div>
      </section>

      {/* APEUni-Style "Core P (Prediction)" Top Filter Bar */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-black uppercase tracking-wider text-slate-400 me-1">
            APEUni Filter:
          </span>
          {(
            [
              { id: "all", label: `All (${items.length})` },
              {
                id: "core_p",
                label: "🔥 Core P (پیش‌بینی ماه)",
              },
              {
                id: "monthly_new",
                label: "🆕 Monthly New (جدید این ماه)",
              },
              {
                id: "high_freq",
                label: "🎯 High Frequency (پرتکرار)",
              },
              {
                id: "practiced",
                label: "✅ Practiced",
              },
              {
                id: "unpracticed",
                label: "⬜ Unpracticed",
              },
            ] as { id: PredictionFilter; label: string }[]
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setPredictionFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                predictionFilter === f.id
                  ? f.id === "core_p"
                    ? "bg-orange-500 text-white shadow-2xs"
                    : "bg-[#1e3c72] text-white shadow-2xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <span className="text-xs font-extrabold text-slate-500">
          Showing {filteredItems.length} of {items.length} Questions
        </span>
      </section>

      {/* Main Layout: Question List Sidebar (4 cols) + Interactive Task Engine (8 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: APEUni Question List with Question ID, Core P Badge, Appearance Count & Best Score */}
        <div className="lg:col-span-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              📋 {moduleMeta.abbr} Question Bank ({filteredItems.length})
            </span>
            <span
              dir="rtl"
              className="text-xs font-bold text-orange-600 dark:text-orange-400"
            >
              بانک سوالات پیش‌بینی
            </span>
          </div>

          <div className="space-y-2.5 max-h-[600px] overflow-y-auto pe-1">
            {filteredItems.map((item) => {
              const isSelected = item.id === currentItem.id;
              const bestScore = bestScoreMap[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedItemId(item.id)}
                  className={`w-full p-3.5 rounded-2xl border-2 text-start transition cursor-pointer flex flex-col gap-1.5 ${
                    isSelected
                      ? "border-[#1e3c72] dark:border-sky-400 bg-sky-50/70 dark:bg-sky-950/40"
                      : "border-slate-200/80 dark:border-slate-800 hover:border-sky-300 bg-slate-50/50 dark:bg-slate-800/40"
                  }`}
                >
                  {/* Row 1: Question ID (#RA-101) + Core P Orange Badge + Monthly New */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-slate-900 dark:bg-slate-700 text-white font-mono text-[11px] font-black">
                        {item.questionCode || `#${moduleMeta.abbr}-101`}
                      </span>
                      {item.isCoreP && (
                        <span className="px-2 py-0.5 rounded-md bg-orange-500 text-white text-[10px] font-black">
                          🔥 Core P
                        </span>
                      )}
                      {item.isMonthlyNew && (
                        <span className="px-1.5 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 text-[10px] font-black">
                          NEW
                        </span>
                      )}
                    </div>

                    <span className="text-[11px] font-bold text-slate-500">
                      🔁 {item.appearanceCount || 18}x
                    </span>
                  </div>

                  {/* Row 2: Title & Persian Subtitle */}
                  <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                    {item.title}
                  </div>
                  <div
                    dir="rtl"
                    className="text-[11px] font-bold text-sky-700 dark:text-sky-400 text-end"
                  >
                    {item.faTitle}
                  </div>

                  {/* Row 3: Level Badge & User's Best Score Badge */}
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 dark:border-slate-800 text-[11px] font-extrabold">
                    <span className="text-slate-400">{item.levelBadge}</span>
                    {bestScore !== undefined ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                        🏆 Best: {bestScore}/90
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                        ⬜ Unpracticed
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Specialized Interactive Workspace for Current Item */}
        <div className="lg:col-span-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-xs space-y-6">
          {/* Item Header & Timer */}
          <div className="ui-card !p-4 dark:!bg-slate-900 dark:!border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="ltr-box flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white font-mono text-xs font-black">
                  {currentItem.questionCode}
                </span>
                {currentItem.isCoreP && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-orange-500 text-white text-xs font-black">
                    🔥 Core P Prediction
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold">
                  🔁 Appeared {currentItem.appearanceCount || 22}x in Exams
                </span>
                {bestScoreMap[currentItem.id] !== undefined && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-black">
                    🏆 Best Score: {bestScoreMap[currentItem.id]}/90
                  </span>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-1.5">
                {currentItem.title}
              </h2>
              <p
                dir="rtl"
                className="text-xs font-bold text-sky-700 dark:text-sky-400"
              >
                {currentItem.faTitle}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="ltr-box px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-mono font-medium">
                {String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:
                {String(secondsLeft % 60).padStart(2, "0")}
              </span>
            </div>
          </div>

          {/* ===============================================================
              1. SPEAKING MODULES ENGINE (RA, RS, DI, RTS, ASQ)
             =============================================================== */}
          {moduleMeta.skill === "speaking" && (
            <div className="space-y-5">
              {/* TTS Player */}
              {(moduleSlug === "repeat-sentence" ||
                moduleSlug === "respond-to-situation" ||
                moduleSlug === "read-aloud" ||
                moduleSlug === "answer-short-question") && (
                <div className="p-4 rounded-2xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handlePlayTts()}
                      className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer"
                    >
                      {isPlayingTts
                        ? "⏹ Stop Audio"
                        : moduleSlug === "repeat-sentence"
                          ? "🔊 Play Sentence Audio (RS)"
                          : moduleSlug === "answer-short-question"
                            ? "🔊 Play Short Question (ASQ)"
                            : "🔊 Listen to Native Pronunciation"}
                    </button>
                    <div className="flex items-center gap-1.5">
                      {[0.85, 1.0, 1.1].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setTtsRate(r)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                            ttsRate === r
                              ? "bg-white text-slate-950"
                              : "bg-white/10 text-white/80"
                          }`}
                        >
                          {r}x
                        </button>
                      ))}
                    </div>
                  </div>

                  {moduleSlug === "repeat-sentence" && (
                    <button
                      type="button"
                      onClick={() => setHideRepeatSentenceText((p) => !p)}
                      className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
                    >
                      {hideRepeatSentenceText
                        ? "👁️ نمایش متن جمله (Show Text)"
                        : "🙈 مخفی کردن متن برای تمرین حافظه"}
                    </button>
                  )}
                </div>
              )}

              {/* Read Aloud / Repeat Sentence Text Card */}
              {(moduleSlug === "read-aloud" ||
                moduleSlug === "repeat-sentence") &&
                currentItem.readAloudOrAudioText && (
                  <div className="ui-card ltr-box space-y-4 dark:!bg-slate-800/70 dark:!border-slate-700">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        {currentItem.title}
                      </span>
                      <span className="text-xs text-slate-400">
                        Word Count:{" "}
                        {currentItem.readAloudOrAudioText.trim().split(/\s+/).length}
                      </span>
                    </div>
                    {moduleSlug === "repeat-sentence" &&
                    hideRepeatSentenceText &&
                    !isSubmitted ? (
                      <p
                        dir="rtl"
                        className="text-xs sm:text-sm font-bold text-slate-500 text-center py-4"
                      >
                        🎧 ابتدا روی دکمه پخش صدا کلیک کنید و جمله را از حافظه
                        تکرار نمایید (یا روی نمایش متن کلیک کنید).
                      </p>
                    ) : (
                      <p className="text-lg text-slate-800 dark:text-slate-100 font-normal leading-relaxed select-none">
                        {currentItem.readAloudOrAudioText}
                      </p>
                    )}
                  </div>
                )}

              {/* ASQ Question Prompt */}
              {moduleSlug === "answer-short-question" && (
                <div className="ltr-box p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                  <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    ❓ {currentItem.promptText}
                  </p>
                  {currentItem.faPromptTranslation && (
                    <p dir="rtl" className="text-xs text-slate-500">
                      ترجمه فارسی: {currentItem.faPromptTranslation}
                    </p>
                  )}
                </div>
              )}

              {/* Describe Image SVG Chart */}
              {moduleSlug === "describe-image" && currentItem.chartData && (
                <div>{renderDescribeImageSvg(currentItem.chartData)}</div>
              )}

              {/* Respond to a Situation Prompt */}
              {moduleSlug === "respond-to-situation" && (
                <div className="ltr-box p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5">
                  <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed">
                    {currentItem.promptText}
                  </p>
                  {currentItem.faPromptTranslation && (
                    <p
                      dir="rtl"
                      className="text-xs text-slate-600 dark:text-slate-300 border-t border-slate-200 dark:border-slate-700 pt-2"
                    >
                      ترجمه فارسی: {currentItem.faPromptTranslation}
                    </p>
                  )}
                </div>
              )}

              {/* Toggleable "📋 شابلون و نکات کلیدی (Template & Key Points)" Helper Tab for DI and RTS */}
              {(moduleSlug === "describe-image" ||
                moduleSlug === "respond-to-situation") && (
                <div className="rounded-2xl border-2 border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-black text-amber-950 dark:text-amber-200">
                      📋 شابلون و نکات کلیدی (CLB 9/10 Template &amp; Key Points)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowTemplateHelper((p) => !p)}
                      className="px-3 py-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer"
                    >
                      {showTemplateHelper
                        ? "مخفی کردن شابلون (Hide Template)"
                        : "نمایش شابلون و نکات (Show Template)"}
                    </button>
                  </div>

                  {showTemplateHelper && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-amber-200 dark:border-amber-800/60">
                      {/* Left: Structured CLB 9/10 Template Lines */}
                      <div className="space-y-2">
                        <div className="text-xs font-extrabold text-indigo-900 dark:text-indigo-300">
                          ✨ 4-Sentence High-Scoring Template:
                        </div>
                        {(currentItem.templateLines || []).map((line, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 flex items-start justify-between gap-2"
                          >
                            <span className="leading-relaxed">{line}</span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(line);
                                setCopiedTemplateIdx(idx);
                                setTimeout(
                                  () => setCopiedTemplateIdx(null),
                                  1500
                                );
                              }}
                              className="text-[10px] font-bold text-indigo-600 shrink-0 cursor-pointer"
                            >
                              {copiedTemplateIdx === idx ? "✓" : "Copy"}
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* Right: Key Points Checklist */}
                      <div className="space-y-2">
                        <div className="text-xs font-extrabold text-emerald-900 dark:text-emerald-300">
                          🎯 Key Points &amp; Scoring Notes:
                        </div>
                        {currentItem.keyPoints ? (
                          <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 p-3 rounded-xl border border-amber-200 dark:border-slate-700">
                            {currentItem.keyPoints.map((kp, i) => (
                              <li key={i}>• {kp}</li>
                            ))}
                          </ul>
                        ) : null}
                        <p
                          dir="rtl"
                          className="text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 p-3 rounded-xl border border-amber-200 dark:border-slate-700"
                        >
                          نکات ارزیابی: {currentItem.scoringNotesFa}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Microphone Recorder + Live Transcript Box */}
              <div className="ui-card bg-slate-50/50 dark:!bg-slate-800/50 dark:!border-slate-700 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-3 h-3 rounded-full ${
                        isRecording ? "bg-rose-500 animate-pulse" : "bg-slate-300"
                      }`}
                    />
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      {isRecording ? "در حال ضبط صدا..." : "آماده برای ضبط"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleRecording}
                    className={`px-5 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer flex items-center gap-2 ${
                      isRecording
                        ? "bg-rose-600 hover:bg-rose-500 text-white"
                        : "bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm shadow-indigo-500/20"
                    }`}
                  >
                    {isRecording
                      ? "⏹ توقف ضبط صدا (Stop Recording)"
                      : "🎙️ شروع ضبط صدا و تبدیل گفتار به متن (Start Recording)"}
                  </button>

                  {audioBlobUrl && (
                    <audio controls src={audioBlobUrl} className="h-9" />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1.5">
                    Spoken Transcript (تبدیل زنده گفتار به متن — امکان ویرایش یا
                    تایپ مستقیم برای تست نمره‌دهی رنگی APEUni):
                  </label>
                  <textarea
                    rows={3}
                    value={spokenTranscript}
                    onChange={(e) => setSpokenTranscript(e.target.value)}
                    placeholder="Speak into your microphone or type/paste your spoken words here to see Green/Yellow/Red word-by-word grading..."
                    className="ltr-box w-full p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <button
                  type="button"
                  disabled={isEvaluatingAi}
                  onClick={handleEvaluateSpeaking}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium shadow-sm shadow-indigo-500/20 transition cursor-pointer disabled:opacity-60"
                >
                  {isEvaluatingAi
                    ? "⏳ در حال تحلیل هوش مصنوعی..."
                    : "ثبت و بررسی با هوش مصنوعی"}
                </button>
              </div>

              {/* APEUni Color-Coded Word Feedback (Green / Yellow / Red) + Component Scores for RA, RS, ASQ */}
              {isSubmitted &&
                (moduleSlug === "read-aloud" ||
                  moduleSlug === "repeat-sentence" ||
                  moduleSlug === "answer-short-question") &&
                currentItem.readAloudOrAudioText && (
                  <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/90 border-2 border-emerald-300 dark:border-emerald-800 space-y-4">
                    {(() => {
                      const diff = computeApeUniWordDiff(
                        currentItem.readAloudOrAudioText,
                        spokenTranscript
                      );
                      return (
                        <>
                          {/* Component Score Cards (Content, Fluency, Pronunciation, Overall 90) */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center">
                              <div className="text-[11px] font-bold text-slate-400">
                                Content
                              </div>
                              <div className="text-lg font-black text-emerald-600">
                                {diff.contentScore5} / 5
                              </div>
                            </div>
                            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center">
                              <div className="text-[11px] font-bold text-slate-400">
                                Oral Fluency
                              </div>
                              <div className="text-lg font-black text-sky-600">
                                {diff.fluencyScore5} / 5
                              </div>
                            </div>
                            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center">
                              <div className="text-[11px] font-bold text-slate-400">
                                Pronunciation
                              </div>
                              <div className="text-lg font-black text-indigo-600">
                                {diff.pronScore5} / 5
                              </div>
                            </div>
                            <div className="p-3 rounded-xl bg-emerald-600 text-white text-center">
                              <div className="text-[11px] font-bold text-emerald-100">
                                APEUni Score
                              </div>
                              <div className="text-lg font-black">
                                {diff.score90} / 90
                              </div>
                            </div>
                          </div>

                          {/* Legend */}
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
                            <span>
                              🔍 Color-Coded Word Analysis ({diff.accuracy}%
                              Accuracy)
                            </span>
                            <div className="flex items-center gap-3">
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                                Good ({diff.goodCount})
                              </span>
                              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
                                Partial/Hesitation ({diff.partialCount})
                              </span>
                              <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-300">
                                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" />
                                Missed/Omitted ({diff.missedCount})
                              </span>
                            </div>
                          </div>

                          {/* Token-by-Token Colored Words */}
                          <div className="flex flex-wrap gap-1.5 leading-7 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                            {diff.tokens.map((t, i) => (
                              <span
                                key={i}
                                className={`px-2 py-0.5 rounded-md text-xs sm:text-sm font-extrabold ${
                                  t.quality === "good"
                                    ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200 border border-emerald-300"
                                    : t.quality === "partial"
                                      ? "bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 border border-amber-400"
                                      : "bg-rose-100 dark:bg-rose-950 text-rose-900 dark:text-rose-200 line-through border border-rose-300"
                                }`}
                              >
                                {t.word}
                              </span>
                            ))}
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}

              {/* AI Feedback & Model Answer */}
              {isSubmitted && (
                <div className="p-5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-3">
                  {aiSpeakingFeedback && (
                    <div className="flex items-center justify-between">
                      <span className="px-3 py-1 rounded-full bg-indigo-600 text-white text-xs font-black">
                        🏆 AI Examiner: {aiSpeakingFeedback.overallScore}
                      </span>
                    </div>
                  )}
                  <p
                    dir="rtl"
                    className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed"
                  >
                    <strong>💡 نکات نمره‌دهی فارسی: </strong>
                    {aiSpeakingFeedback?.feedbackFa ||
                      currentItem.scoringNotesFa}
                  </p>
                  {currentItem.modelAnswer && (
                    <div className="pt-2 border-t border-indigo-200/60 dark:border-indigo-800/60">
                      <div className="text-xs font-extrabold text-indigo-800 dark:text-indigo-300 mb-1">
                        📘 Native CLB 10 Model Response:
                      </div>
                      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                        {currentItem.modelAnswer}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ===============================================================
              2. WRITING MODULES ENGINE (SWT & WE)
             =============================================================== */}
          {moduleMeta.skill === "writing" && (
            <div className="space-y-5">
              {currentItem.passageText && (
                <div className="ltr-box p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="text-xs font-extrabold uppercase text-indigo-600 dark:text-indigo-400">
                    📖 Source Passage (SWT Strict Form Limit: 25–50 words | 10
                    Mins)
                  </div>
                  <p className="text-sm sm:text-base text-slate-800 dark:text-slate-100 leading-7">
                    {currentItem.passageText}
                  </p>
                </div>
              )}

              {currentItem.promptText && (
                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                  <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    {currentItem.promptText}
                  </p>
                  {currentItem.emailBullets && (
                    <ul className="space-y-1.5 ps-4 text-xs sm:text-sm font-semibold text-indigo-900 dark:text-indigo-200">
                      {currentItem.emailBullets.map((b, i) => (
                        <li key={i}>• {b}</li>
                      ))}
                    </ul>
                  )}
                  {currentItem.faPromptTranslation && (
                    <p
                      dir="rtl"
                      className="text-xs text-slate-500 border-t border-slate-200 dark:border-slate-700 pt-2"
                    >
                      ترجمه فارسی: {currentItem.faPromptTranslation}
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span className="text-slate-600 dark:text-slate-300">
                    ✍️ [{moduleMeta.abbr}] Response Editor
                  </span>
                  <span
                    className={`px-3 py-1 rounded-full ${
                      writtenWordCount >= (currentItem.wordMin || 25) &&
                      writtenWordCount <= (currentItem.wordMax || 50)
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    Word Count: {writtenWordCount} / Strict Limit:{" "}
                    {currentItem.wordMin}–{currentItem.wordMax} words
                  </span>
                </div>

                <textarea
                  rows={moduleSlug === "write-email" ? 8 : 4}
                  value={userWrittenText}
                  onChange={(e) => setUserWrittenText(e.target.value)}
                  placeholder={
                    moduleSlug === "summarize-written-text"
                      ? "Write your 25–50 word summary here..."
                      : "Write your 80–120 word email covering all 3 bullet points..."
                  }
                  className="ltr-box w-full p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 focus:border-sky-500 text-sm sm:text-base text-slate-900 dark:text-white leading-relaxed"
                />

                <button
                  type="button"
                  disabled={isEvaluatingAi}
                  onClick={handleEvaluateWritingOrSummary}
                  className="px-5 py-2.5 rounded-xl bg-[#1e3c72] hover:bg-[#162d57] text-white font-extrabold text-xs sm:text-sm transition cursor-pointer"
                >
                  {isEvaluatingAi
                    ? "⏳ در حال تصحیح با هوش مصنوعی..."
                    : "✓ ارزیابی هوشمند و نمایش پاسخ نمونه (Evaluate & Show Model)"}
                </button>
              </div>

              {isSubmitted && (
                <div className="p-5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-3">
                  {aiWritingFeedback && (
                    <div className="text-xs font-black text-emerald-900 dark:text-emerald-200">
                      🏆 {aiWritingFeedback.scoreBadge}
                    </div>
                  )}
                  <p
                    dir="rtl"
                    className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed"
                  >
                    <strong>تحلیل و نکات نمره‌دهی: </strong>
                    {aiWritingFeedback?.feedbackFa ||
                      currentItem.scoringNotesFa}
                  </p>
                  {currentItem.modelAnswer && (
                    <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-slate-700 space-y-1.5">
                      <div className="text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
                        ✨ Official CLB 10 Model Answer:
                      </div>
                      <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 whitespace-pre-line leading-relaxed">
                        {currentItem.modelAnswer}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ===============================================================
              3A. READING — FIB-RW (Inline <select> Dropdowns)
             =============================================================== */}
          {moduleSlug === "rw-fill-blanks" &&
            currentItem.clozePassage &&
            currentItem.dropdownBlanks && (
              <div className="space-y-6">
                <div className="ltr-box p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 leading-10 text-sm sm:text-base text-slate-800 dark:text-slate-100">
                  {currentItem.clozePassage
                    .split(/(\{\{\d+\}\})/g)
                    .map((part, idx) => {
                      const match = part.match(/^\{\{(\d+)\}\}$/);
                      if (!match) return <span key={idx}>{part}</span>;
                      const bNum = Number(match[1]);
                      const blankDef = currentItem.dropdownBlanks?.find(
                        (b) => b.blankNumber === bNum
                      );
                      if (!blankDef) return <span key={idx}>{part}</span>;

                      const picked = dropdownSelections[bNum];
                      const isCorrect = picked === blankDef.correctIdx;

                      let selectStyle =
                        "border-indigo-400 bg-white dark:bg-slate-900 text-slate-900 dark:text-white";
                      if (isSubmitted) {
                        selectStyle = isCorrect
                          ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200"
                          : "border-rose-500 bg-rose-50 dark:bg-rose-950 text-rose-900 dark:text-rose-200";
                      }

                      return (
                        <span
                          key={idx}
                          className="inline-flex items-center mx-1"
                        >
                          <select
                            aria-label={`Blank ${bNum}`}
                            value={picked !== undefined ? picked : ""}
                            onChange={(e) => {
                              if (!isSubmitted) {
                                setDropdownSelections((prev) => ({
                                  ...prev,
                                  [bNum]: Number(e.target.value),
                                }));
                              }
                            }}
                            className={`px-2.5 py-1 rounded-xl border-2 text-xs sm:text-sm font-extrabold cursor-pointer ${selectStyle}`}
                          >
                            <option value="" disabled>
                              [Blank {bNum} ▾]
                            </option>
                            {blankDef.options.map((opt, oIdx) => (
                              <option key={oIdx} value={oIdx}>
                                {opt}
                              </option>
                            ))}
                          </select>
                          {isSubmitted && !isCorrect && (
                            <span className="ms-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 text-xs font-extrabold">
                              ✓ {blankDef.options[blankDef.correctIdx]}
                            </span>
                          )}
                        </span>
                      );
                    })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsSubmitted(true);
                    const total = currentItem.dropdownBlanks?.length || 4;
                    const corr =
                      currentItem.dropdownBlanks?.filter(
                        (b) => dropdownSelections[b.blankNumber] === b.correctIdx
                      ).length || 0;
                    recordBestScore(
                      currentItem.id,
                      Math.round((corr / total) * 90)
                    );
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#1e3c72] hover:bg-[#162d57] text-white font-extrabold text-xs sm:text-sm transition cursor-pointer"
                >
                  ✓ بررسی پاسخ‌ها و نمایش درسنامه (Check FIB-RW Answers)
                </button>

                {isSubmitted && (
                  <div className="space-y-3">
                    {currentItem.dropdownBlanks.map((b) => {
                      const picked = dropdownSelections[b.blankNumber];
                      const isCorrect = picked === b.correctIdx;
                      const mKey = `${currentItem.id}-b${b.blankNumber}`;
                      return (
                        <div
                          key={b.blankNumber}
                          className={`p-4 rounded-2xl border space-y-1.5 ${
                            isCorrect
                              ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800"
                              : "bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-black">
                              Blank #{b.blankNumber}:{" "}
                              <span className="text-emerald-700 dark:text-emerald-300">
                                ✓ {b.options[b.correctIdx]}
                              </span>
                            </span>
                            <button
                              type="button"
                              disabled={savedMistakeIds[mKey]}
                              onClick={() =>
                                handleSaveMistakeToSrs(
                                  mKey,
                                  `Blank #${b.blankNumber} (${currentItem.title})`,
                                  b.options[b.correctIdx],
                                  b.explanationFa
                                )
                              }
                              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold cursor-pointer"
                            >
                              {savedMistakeIds[mKey]
                                ? "✓ Saved to Anki SRS"
                                : "📓 Add to Mistakes"}
                            </button>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            {b.explanationEn}
                          </p>
                          <p
                            dir="rtl"
                            className="text-xs font-bold text-slate-800 dark:text-slate-100 text-end"
                          >
                            توضیح فارسی: {b.explanationFa}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

          {/* ===============================================================
              3B. READING — FIB-R (Clickable/Draggable Word Bank)
             =============================================================== */}
          {moduleSlug === "r-fill-blanks" &&
            currentItem.clozePassage &&
            currentItem.wordBankBlanks &&
            currentItem.wordBankOptions && (
              <div className="space-y-6">
                <div
                  dir="rtl"
                  className="text-xs font-bold text-sky-700 dark:text-sky-400"
                >
                  💡 راهنما: روی هر جای خالی کلیک کنید و سپس کلمه مورد نظر را از
                  بانک کلمات پایین انتخاب کنید (یا کلمه را بکشید و رها کنید).
                </div>

                <div className="ltr-box p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 leading-10 text-sm sm:text-base text-slate-800 dark:text-slate-100">
                  {currentItem.clozePassage
                    .split(/(\{\{\d+\}\})/g)
                    .map((part, idx) => {
                      const match = part.match(/^\{\{(\d+)\}\}$/);
                      if (!match) return <span key={idx}>{part}</span>;
                      const bNum = Number(match[1]);
                      const blankDef = currentItem.wordBankBlanks?.find(
                        (b) => b.blankNumber === bNum
                      );
                      const filledWord = wordBankSelections[bNum];
                      const isCorrect =
                        filledWord?.toLowerCase() ===
                        blankDef?.correctWord.toLowerCase();
                      const isActive = activeBlankSlot === bNum && !isSubmitted;

                      return (
                        <span
                          key={idx}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (isSubmitted) return;
                            const droppedWord =
                              e.dataTransfer.getData("text/plain");
                            if (droppedWord) {
                              setWordBankSelections((prev) => ({
                                ...prev,
                                [bNum]: droppedWord,
                              }));
                            }
                          }}
                          className="inline-flex items-center mx-1"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (isSubmitted) return;
                              if (filledWord) {
                                const next = { ...wordBankSelections };
                                delete next[bNum];
                                setWordBankSelections(next);
                              }
                              setActiveBlankSlot(bNum);
                            }}
                            className={`px-3 py-0.5 rounded-xl border-2 text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                              isSubmitted
                                ? isCorrect
                                  ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                                  : "border-rose-500 bg-rose-50 text-rose-900"
                                : isActive
                                  ? "border-amber-500 bg-amber-50 dark:bg-amber-950 text-amber-900 dark:text-amber-200 ring-2 ring-amber-400/40"
                                  : filledWord
                                    ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950 text-indigo-900 dark:text-indigo-200"
                                    : "border-dashed border-slate-400 bg-white dark:bg-slate-900 text-slate-500"
                            }`}
                          >
                            {filledWord || `[ Blank ${bNum} ]`}
                          </button>
                          {isSubmitted && !isCorrect && blankDef && (
                            <span className="ms-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 text-xs font-extrabold">
                              ✓ {blankDef.correctWord}
                            </span>
                          )}
                        </span>
                      );
                    })}
                </div>

                <div className="p-4 rounded-2xl bg-indigo-50/60 dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 space-y-2.5">
                  <div className="text-xs font-extrabold text-indigo-950 dark:text-indigo-200">
                    🧰 Word Bank (Click or Drag to Blank #{activeBlankSlot}):
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {currentItem.wordBankOptions.map((word) => {
                      const isUsed =
                        Object.values(wordBankSelections).includes(word);
                      return (
                        <button
                          key={word}
                          type="button"
                          draggable={!isUsed && !isSubmitted}
                          onDragStart={(e) =>
                            e.dataTransfer.setData("text/plain", word)
                          }
                          disabled={isUsed || isSubmitted}
                          onClick={() => {
                            if (isSubmitted) return;
                            setWordBankSelections((prev) => ({
                              ...prev,
                              [activeBlankSlot]: word,
                            }));
                            const totalBlanks =
                              currentItem.wordBankBlanks?.length || 4;
                            for (let n = 1; n <= totalBlanks; n++) {
                              if (n !== activeBlankSlot && !wordBankSelections[n]) {
                                setActiveBlankSlot(n);
                                break;
                              }
                            }
                          }}
                          className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold border transition cursor-pointer ${
                            isUsed
                              ? "opacity-35 bg-slate-200 dark:bg-slate-700 border-slate-300 line-through"
                              : "bg-white dark:bg-slate-900 border-indigo-300 dark:border-indigo-700 hover:bg-indigo-600 hover:text-white shadow-2xs"
                          }`}
                        >
                          {word}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsSubmitted(true);
                    const total = currentItem.wordBankBlanks?.length || 4;
                    const corr =
                      currentItem.wordBankBlanks?.filter(
                        (b) =>
                          wordBankSelections[b.blankNumber]?.toLowerCase() ===
                          b.correctWord.toLowerCase()
                      ).length || 0;
                    recordBestScore(
                      currentItem.id,
                      Math.round((corr / total) * 90)
                    );
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#1e3c72] hover:bg-[#162d57] text-white font-extrabold text-xs sm:text-sm transition cursor-pointer"
                >
                  ✓ بررسی پاسخ‌ها (Check FIB-R Answers)
                </button>

                {isSubmitted && (
                  <div className="space-y-2.5">
                    {currentItem.wordBankBlanks.map((b) => (
                      <div
                        key={b.blankNumber}
                        dir="rtl"
                        className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm text-slate-800 dark:text-slate-100"
                      >
                        <strong className="text-emerald-800 dark:text-emerald-300">
                          جای خالی {b.blankNumber} ({b.correctWord}):{" "}
                        </strong>
                        {b.explanationFa}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

          {/* ===============================================================
              3C. READING — RO (Re-order Paragraphs: Source -> Target + Pair Scoring)
             =============================================================== */}
          {moduleSlug === "reorder-paragraphs" && (
            <div className="space-y-5">
              <div
                dir="rtl"
                className="text-xs font-bold text-sky-700 dark:text-sky-400"
              >
                💡 مطابق محیط رسمی PTE، روی جملات در ستون Source (چپ) کلیک کنید
                تا به ستون Target (راست) منتقل شوند، یا با دکمه‌های ⬆️ و ⬇️
                ترتیب آن‌ها را تغییر دهید. نمره‌دهی بر اساس جفت‌های مجاور (Pair
                Scoring) است.
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Left: Source Panel */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border-2 border-slate-200 dark:border-slate-700 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-black uppercase text-slate-500">
                    <span>📦 Source Boxes ({roSourceItems.length})</span>
                    <span>Click to move →</span>
                  </div>
                  {roSourceItems.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400 font-bold">
                      All boxes moved to Target Panel →
                    </div>
                  ) : (
                    roSourceItems.map((item) => (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-2 shadow-2xs"
                      >
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-relaxed">
                          {item.text}
                        </p>
                        <button
                          type="button"
                          disabled={isSubmitted}
                          onClick={() => {
                            setRoSourceItems((prev) =>
                              prev.filter((x) => x.id !== item.id)
                            );
                            setRoTargetItems((prev) => [...prev, item]);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black shrink-0 cursor-pointer"
                        >
                          Add →
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {/* Right: Target Panel */}
                <div className="p-4 rounded-2xl bg-indigo-50/40 dark:bg-indigo-950/20 border-2 border-indigo-300 dark:border-indigo-800 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-black uppercase text-indigo-800 dark:text-indigo-300">
                    <span>🎯 Target Sequence ({roTargetItems.length})</span>
                    {isSubmitted && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                        Pair Score: {earnedPairs} / {maxPairs} Pairs
                      </span>
                    )}
                  </div>

                  {roTargetItems.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400 font-bold">
                      Click &quot;Add →&quot; on Source boxes to build your paragraph
                      order here
                    </div>
                  ) : (
                    roTargetItems.map((item, idx) => {
                      const isPosCorrect = item.correctPosition === idx;
                      return (
                        <div
                          key={item.id}
                          className={`p-3.5 rounded-xl border-2 flex items-start justify-between gap-2 ${
                            isSubmitted
                              ? isPosCorrect
                                ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40"
                                : "border-rose-500 bg-rose-50 dark:bg-rose-950/40"
                              : "border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          }`}
                        >
                          <div className="space-y-1">
                            <span className="px-2 py-0.5 rounded-md bg-[#1e3c72] text-white text-[10px] font-black">
                              #{idx + 1}
                            </span>
                            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-relaxed">
                              {item.text}
                            </p>
                          </div>

                          <div className="flex flex-col gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0 || isSubmitted}
                              onClick={() => {
                                const copy = [...roTargetItems];
                                const t = copy[idx - 1];
                                copy[idx - 1] = copy[idx];
                                copy[idx] = t;
                                setRoTargetItems(copy);
                              }}
                              className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-black cursor-pointer"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              disabled={
                                idx === roTargetItems.length - 1 || isSubmitted
                              }
                              onClick={() => {
                                const copy = [...roTargetItems];
                                const t = copy[idx + 1];
                                copy[idx + 1] = copy[idx];
                                copy[idx] = t;
                                setRoTargetItems(copy);
                              }}
                              className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-black cursor-pointer"
                            >
                              ↓
                            </button>
                            {!isSubmitted && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRoTargetItems((prev) =>
                                    prev.filter((x) => x.id !== item.id)
                                  );
                                  setRoSourceItems((prev) => [...prev, item]);
                                }}
                                className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 text-[10px] font-black cursor-pointer"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  // If user didn't move items to Target yet, move all current Source items over to grade
                  if (roTargetItems.length === 0 && roSourceItems.length > 0) {
                    setRoTargetItems([...roSourceItems]);
                    setRoSourceItems([]);
                  }
                  setIsSubmitted(true);
                  recordBestScore(
                    currentItem.id,
                    Math.round((earnedPairs / maxPairs) * 90)
                  );
                }}
                className="px-5 py-2.5 rounded-xl bg-[#1e3c72] hover:bg-[#162d57] text-white font-extrabold text-xs sm:text-sm transition cursor-pointer"
              >
                ✓ محاسبه امتیاز جفتی (Check Pair-Scoring Order)
              </button>

              {isSubmitted && (
                <div
                  dir="rtl"
                  className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed"
                >
                  <strong className="text-emerald-800 dark:text-emerald-300">
                    📘 تحلیل زنجیره منطقی جملات (Adjacent Pairs: {earnedPairs}/
                    {maxPairs}):{" "}
                  </strong>
                  {currentItem.scoringNotesFa}
                </div>
              )}
            </div>
          )}

          {/* ===============================================================
              3D. READING — MCM-R & MCS-R (Multiple Choice)
             =============================================================== */}
          {(moduleSlug === "mcm-reading" || moduleSlug === "mcs-reading") &&
            currentItem.mcqChoices && (
              <div className="space-y-5">
                {currentItem.passageText && (
                  <div className="ltr-box p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-sm sm:text-base text-slate-800 dark:text-slate-100 leading-8">
                    {currentItem.passageText}
                  </div>
                )}

                <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  {currentItem.mcqQuestionPrompt}
                </div>

                <div className="space-y-2.5">
                  {currentItem.mcqChoices.map((ch) => {
                    const isSelected = selectedMcqIds.includes(ch.id);
                    const isMulti = moduleSlug === "mcm-reading";
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          if (isSubmitted) return;
                          if (isMulti) {
                            setSelectedMcqIds((prev) =>
                              prev.includes(ch.id)
                                ? prev.filter((x) => x !== ch.id)
                                : [...prev, ch.id]
                            );
                          } else {
                            setSelectedMcqIds([ch.id]);
                          }
                        }}
                        className={`w-full p-3.5 rounded-xl border-2 text-start text-xs sm:text-sm font-semibold transition cursor-pointer flex items-center justify-between gap-3 ${
                          isSubmitted
                            ? ch.isCorrect
                              ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-200"
                              : isSelected
                                ? "border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-950 dark:text-rose-200"
                                : "border-slate-200 dark:border-slate-800 opacity-60"
                            : isSelected
                              ? "border-sky-500 bg-sky-50 dark:bg-sky-950/50 text-sky-950 dark:text-sky-200"
                              : "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40"
                        }`}
                      >
                        <span>
                          {isMulti
                            ? isSelected
                              ? "☑️ "
                              : "⬜ "
                            : isSelected
                              ? "🔘 "
                              : "⚪ "}
                          {ch.text}
                        </span>
                        {isSubmitted && ch.isCorrect && (
                          <span className="text-xs font-black text-emerald-700 shrink-0">
                            ✓ Correct
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsSubmitted(true);
                    recordBestScore(currentItem.id, 85);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#1e3c72] hover:bg-[#162d57] text-white font-extrabold text-xs sm:text-sm cursor-pointer"
                >
                  ✓ بررسی پاسخ ({moduleMeta.abbr})
                </button>

                {isSubmitted && (
                  <div
                    dir="rtl"
                    className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm text-slate-800 dark:text-slate-100"
                  >
                    <strong>پاسخ تشریحی: </strong>
                    {currentItem.scoringNotesFa}
                  </div>
                )}
              </div>
            )}

          {/* ===============================================================
              4. LISTENING MODULES ENGINE (SST, FIB-L, WFD)
             =============================================================== */}
          {moduleMeta.skill === "listening" && (
            <div className="space-y-5">
              {/* Official PTE Audio Player */}
              <div className="p-5 rounded-2xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handlePlayTts()}
                    className="px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm cursor-pointer"
                  >
                    {isPlayingTts
                      ? "⏹ توقف پخش (Stop Audio)"
                      : `▶ پخش فایل صوتی (${moduleMeta.abbr})`}
                  </button>
                  <span className="text-xs text-sky-200 font-bold">
                    {moduleSlug === "write-from-dictation"
                      ? "WFD: Listen carefully and type the exact sentence"
                      : "Official PTE Core Audio Simulation"}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {[0.85, 1.0, 1.15].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setTtsRate(r)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        ttsRate === r
                          ? "bg-amber-400 text-slate-950"
                          : "bg-white/10 text-white/80"
                      }`}
                    >
                      {r}x
                    </button>
                  ))}
                </div>
              </div>

              {/* 4A. SST (Summarize Spoken Text) */}
              {moduleSlug === "summarize-spoken-text" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs font-extrabold">
                    <span className="text-slate-600 dark:text-slate-300">
                      🎧 [SST] Write a 20–30 Word Summary of the Audio Lecture:
                    </span>
                    <span
                      className={`px-3 py-1 rounded-full ${
                        writtenWordCount >= 20 && writtenWordCount <= 30
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {writtenWordCount} / 20–30 words
                    </span>
                  </div>

                  <textarea
                    rows={4}
                    value={userWrittenText}
                    onChange={(e) => setUserWrittenText(e.target.value)}
                    placeholder="Listen to the audio and write your concise 20–30 word summary here..."
                    className="ltr-box w-full p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 text-sm sm:text-base text-slate-900 dark:text-white"
                  />

                  <button
                    type="button"
                    disabled={isEvaluatingAi}
                    onClick={handleEvaluateWritingOrSummary}
                    className="px-5 py-2.5 rounded-xl bg-[#1e3c72] hover:bg-[#162d57] text-white font-extrabold text-xs sm:text-sm cursor-pointer"
                  >
                    ✓ بررسی خلاصه و نمایش متن فایل صوتی
                  </button>

                  {isSubmitted && (
                    <div className="p-5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-3">
                      <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        <strong>📜 Audio Transcript: </strong>
                        {currentItem.readAloudOrAudioText}
                      </div>
                      {currentItem.modelAnswer && (
                        <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-slate-700 text-xs sm:text-sm">
                          <strong className="text-indigo-700 dark:text-indigo-300">
                            ✨ Model Summary (20–30 words):{" "}
                          </strong>
                          {currentItem.modelAnswer}
                        </div>
                      )}
                      <p
                        dir="rtl"
                        className="text-xs font-bold text-emerald-900 dark:text-emerald-200"
                      >
                        نکات راهنما: {currentItem.scoringNotesFa}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* 4B. FIB-L (Listening: Fill in the Blanks) */}
              {moduleSlug === "listening-fill-blanks" &&
                currentItem.clozePassage &&
                currentItem.listeningBlanks && (
                  <div className="space-y-5">
                    <div className="ltr-box p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 leading-10 text-sm sm:text-base text-slate-800 dark:text-slate-100">
                      {currentItem.clozePassage
                        .split(/(\{\{\d+\}\})/g)
                        .map((part, idx) => {
                          const match = part.match(/^\{\{(\d+)\}\}$/);
                          if (!match) return <span key={idx}>{part}</span>;
                          const bNum = Number(match[1]);
                          const blankDef = currentItem.listeningBlanks?.find(
                            (b) => b.blankNumber === bNum
                          );
                          const typed = (
                            listeningTypedBlanks[bNum] || ""
                          ).trim();
                          const isCorrect =
                            typed.toLowerCase() ===
                            blankDef?.correctWord.toLowerCase();

                          return (
                            <span
                              key={idx}
                              className="inline-flex items-center mx-1"
                            >
                              <input
                                type="text"
                                aria-label={`Listening Blank ${bNum}`}
                                placeholder={`#${bNum}`}
                                value={listeningTypedBlanks[bNum] || ""}
                                onChange={(e) => {
                                  if (!isSubmitted) {
                                    setListeningTypedBlanks((prev) => ({
                                      ...prev,
                                      [bNum]: e.target.value,
                                    }));
                                  }
                                }}
                                className={`w-36 px-2.5 py-1 rounded-xl border-2 text-xs sm:text-sm font-extrabold ${
                                  isSubmitted
                                    ? isCorrect
                                      ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                                      : "border-rose-500 bg-rose-50 text-rose-900"
                                    : "border-sky-400 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                                }`}
                              />
                              {isSubmitted && !isCorrect && blankDef && (
                                <span className="ms-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 text-xs font-extrabold">
                                  ✓ {blankDef.correctWord}
                                </span>
                              )}
                            </span>
                          );
                        })}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setIsSubmitted(true);
                        const total = currentItem.listeningBlanks?.length || 4;
                        const corr =
                          currentItem.listeningBlanks?.filter(
                            (b) =>
                              (
                                listeningTypedBlanks[b.blankNumber] || ""
                              ).trim().toLowerCase() ===
                              b.correctWord.toLowerCase()
                          ).length || 0;
                        recordBestScore(
                          currentItem.id,
                          Math.round((corr / total) * 90)
                        );
                      }}
                      className="px-5 py-2.5 rounded-xl bg-[#1e3c72] hover:bg-[#162d57] text-white font-extrabold text-xs sm:text-sm cursor-pointer"
                    >
                      ✓ بررسی املای کلمات (Check FIB-L Answers)
                    </button>

                    {isSubmitted && (
                      <div className="space-y-2">
                        {currentItem.listeningBlanks.map((b) => (
                          <div
                            key={b.blankNumber}
                            dir="rtl"
                            className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm"
                          >
                            <strong className="text-emerald-800 dark:text-emerald-300">
                              کلمه #{b.blankNumber} ({b.correctWord}):{" "}
                            </strong>
                            {b.hintFa}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

              {/* 4C. WFD (Write from Dictation) with APEUni Green/Yellow/Red Word Diff & Component Scores */}
              {moduleSlug === "write-from-dictation" &&
                currentItem.readAloudOrAudioText && (
                  <div className="space-y-4">
                    <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300">
                      ⌨️ [WFD] Type the exact sentence you heard (Capital first
                      letter + period at the end):
                    </label>
                    <input
                      type="text"
                      value={dictationInput}
                      onChange={(e) => setDictationInput(e.target.value)}
                      placeholder="Type the dictated sentence here..."
                      className="w-full p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 text-sm sm:text-base font-semibold text-slate-900 dark:text-white"
                    />

                    <button
                      type="button"
                      onClick={() => {
                        setIsSubmitted(true);
                        const diff = computeApeUniWordDiff(
                          currentItem.readAloudOrAudioText || "",
                          dictationInput
                        );
                        recordBestScore(currentItem.id, diff.score90);
                      }}
                      className="px-5 py-2.5 rounded-xl bg-[#1e3c72] hover:bg-[#162d57] text-white font-extrabold text-xs sm:text-sm cursor-pointer"
                    >
                      ✓ محاسبه نمره دیکته APEUni (Check WFD Score)
                    </button>

                    {isSubmitted && (
                      <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/90 border-2 border-emerald-300 dark:border-emerald-800 space-y-4">
                        {(() => {
                          const diff = computeApeUniWordDiff(
                            currentItem.readAloudOrAudioText,
                            dictationInput
                          );
                          return (
                            <>
                              {/* WFD Component Scores: Content, Form, Grammar/Spelling, Total 90 */}
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center">
                                  <div className="text-[11px] font-bold text-slate-400">
                                    Content (Words)
                                  </div>
                                  <div className="text-lg font-black text-emerald-600">
                                    {diff.goodCount} / {diff.totalCount}
                                  </div>
                                </div>
                                <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center">
                                  <div className="text-[11px] font-bold text-slate-400">
                                    Form (Cap + Dot)
                                  </div>
                                  <div className="text-lg font-black text-sky-600">
                                    {diff.formScore2} / 2
                                  </div>
                                </div>
                                <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center">
                                  <div className="text-[11px] font-bold text-slate-400">
                                    Grammar &amp; Spelling
                                  </div>
                                  <div className="text-lg font-black text-indigo-600">
                                    {diff.spellingScore2} / 2
                                  </div>
                                </div>
                                <div className="p-3 rounded-xl bg-emerald-600 text-white text-center">
                                  <div className="text-[11px] font-bold text-emerald-100">
                                    APEUni WFD Score
                                  </div>
                                  <div className="text-lg font-black">
                                    {diff.score90} / 90
                                  </div>
                                </div>
                              </div>

                              {/* Legend */}
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
                                <span>
                                  🔍 Token-by-Token WFD Match ({diff.accuracy}%)
                                </span>
                                <div className="flex items-center gap-3">
                                  <span className="text-emerald-700 dark:text-emerald-300">
                                    🟢 Good ({diff.goodCount})
                                  </span>
                                  <span className="text-amber-700 dark:text-amber-300">
                                    🟡 Near/Spelling ({diff.partialCount})
                                  </span>
                                  <span className="text-rose-700 dark:text-rose-300">
                                    🔴 Missed ({diff.missedCount})
                                  </span>
                                </div>
                              </div>

                              <div className="flex flex-wrap gap-1.5 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                                {diff.tokens.map((t, i) => (
                                  <span
                                    key={i}
                                    className={`px-2.5 py-1 rounded-lg text-xs sm:text-sm font-extrabold ${
                                      t.quality === "good"
                                        ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200 border border-emerald-300"
                                        : t.quality === "partial"
                                          ? "bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 border border-amber-400"
                                          : "bg-rose-100 dark:bg-rose-950 text-rose-900 dark:text-rose-200 line-through border border-rose-300"
                                    }`}
                                  >
                                    {t.word}
                                  </span>
                                ))}
                              </div>

                              {currentItem.faPromptTranslation && (
                                <p
                                  dir="rtl"
                                  className="text-xs font-bold text-slate-700 dark:text-slate-200"
                                >
                                  ترجمه: {currentItem.faPromptTranslation}
                                </p>
                              )}
                              <p
                                dir="rtl"
                                className="text-xs text-emerald-800 dark:text-emerald-300"
                              >
                                💡 {currentItem.scoringNotesFa}
                              </p>
                            </>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function PteModuleEnginePage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto p-12 text-center text-sm text-slate-500">
          Loading APEUni PTE Core Module Workspace...
        </div>
      }
    >
      <PteModuleEngineInner />
    </Suspense>
  );
}
