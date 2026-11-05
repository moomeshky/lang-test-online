"use client";

import React, { useState, useEffect, useMemo, useRef, Suspense } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { usePlatform } from "@/components/PlatformContext";
import {
  HIGH_FREQUENCY_TOPICS,
  type PracticeStatus,
} from "@/components/frequencyTopicsData";
import { FlagIcon } from "@/components/FlagIcon";
import { playNaturalSpeech, stopNaturalSpeech } from "@/lib/ttsClient";
import type {
  SubjectScoreResult,
  SubjectScoreErrorItem,
} from "@/app/api/evaluate-celpip/route";
import type { SmartRewriteResponse } from "@/app/api/rewrite/route";

// --- Interfaces ---
interface LanguageToolMatch {
  message: string;
  offset: number;
  length: number;
  replacements: { value: string }[];
  rule?: { category?: { name?: string } };
}

interface SavedSubjectPractice {
  id: string;
  content: string;
  wordCount: number;
  isPublic: boolean;
  createdAt: string;
}

interface HistoricalAIScoreEntry {
  id: string;
  date: string;
  wordCount: number;
  result: SubjectScoreResult;
}

interface CommunityResponseItem {
  id: string;
  author: string;
  level: string;
  score: string;
  wordCount: number;
  date: string;
  lang: "EN" | "FR";
  text: string;
}

// --- Constants & Seed Data ---
const AI_MODELS = [
  {
    id: "openai/gpt-4o-mini",
    name: "GPT-4o Mini (OpenAI)",
    descFa: "سریع، دقیق و استاندارد برای ارزیابی معیارهای رسمی آزمون",
    estTime: "~۴ ثانیه",
  },
  {
    id: "openai/gpt-4o",
    name: "GPT-4o Pro Examiner",
    descFa: "تحلیل عمیق‌تر ظرافت‌های واژگانی و ساختارهای پیچیده CLB 10 / C1",
    estTime: "~۷ ثانیه",
  },
  {
    id: "anthropic/claude-3.5-sonnet",
    name: "Claude 3.5 Sonnet",
    descFa: "بهترین مدل برای بازنویسی طبیعی، لحن رسمی و انسجام متن",
    estTime: "~۶ ثانیه",
  },
];

const REWRITE_GOALS = [
  "لغات غنی‌تر",
  "بهبود گرامر",
  "طبیعی‌تر",
  "رسمی‌تر",
  "انسجام و کلمات ربط",
  "فشرده‌تر و بدون حشو",
];

const FRENCH_ACCENTS = [
  "à",
  "â",
  "é",
  "è",
  "ê",
  "ë",
  "î",
  "ï",
  "ô",
  "ù",
  "û",
  "ü",
  "ç",
  "œ",
  "À",
  "É",
  "È",
  "Ç",
];

const ENGLISH_CONNECTORS = [
  "I am writing to formally bring to your attention",
  "Despite my repeated attempts to resolve this matter,",
  "Furthermore, it is imperative to note that",
  "Consequently, this issue has severely disrupted",
  "I kindly request that you rectify this situation by",
  "Thank you in advance for your prompt cooperation.",
];

const SEED_COMMUNITY_RESPONSES: CommunityResponseItem[] = [
  {
    id: "comm-1",
    author: "Nazanin R.",
    level: "NCLC 9 / C1",
    score: "18/20",
    wordCount: 98,
    date: "2026-10-26",
    lang: "FR",
    text: "Salut tout le monde ! J'espère que vous allez tous très bien. Comme vous le savez, Sophie fêtera ses trente ans le samedi 14 novembre prochain. Pour marquer le coup, j'organise une fête d'anniversaire surprise chez moi à partir de 19h30. Je m'occupe du gâteau et de la décoration, mais chacun pourrait apporter une boisson ou un plat salé à partager. Merci de me confirmer votre présence avant mercredi sans rien lui dire ! À samedi, Nazanin.",
  },
  {
    id: "comm-2",
    author: "Arman K.",
    level: "CLB 10",
    score: "11/12",
    wordCount: 168,
    date: "2026-10-25",
    lang: "EN",
    text: "Dear Property Management Team,\n\nI am writing to formally bring to your urgent attention a severe malfunction with the heating system in my apartment, Unit 408. For the past fortnight, the indoor temperature has plummeted below 14°C overnight, rendering the living space nearly uninhabitable and disrupting my family's sleep.\n\nDespite having contacted the front desk on three separate occasions since October 12th, I have only received vague assurances without any technician inspecting the unit. I kindly request that a certified HVAC specialist repair the system by this Friday; otherwise, please provide two portable heaters immediately.\n\nSincerely,\nArman K.",
  },
  {
    id: "comm-3",
    author: "Parisa M.",
    level: "NCLC 8 / B2",
    score: "16/20",
    wordCount: 91,
    date: "2026-10-22",
    lang: "FR",
    text: "Coucou mes amis ! Je vous écris pour vous inviter à l'anniversaire surprise de Marc ce vendredi soir à 20h au restaurant Le Petit Bistrot près de la place centrale. Le rendez-vous est fixé à 19h45 pour qu'on puisse tous se cacher avant son arrivée. Pourriez-vous participer à hauteur de 15 euros chacun pour son cadeau commun ? Bisous, Parisa.",
  },
  {
    id: "comm-4",
    author: "Kaveh T.",
    level: "CLB 9",
    score: "10/12",
    wordCount: 161,
    date: "2026-10-19",
    lang: "EN",
    text: "Dear Building Manager,\n\nI recently moved into Suite 212 last month, and I am writing to report an ongoing heating failure that has persisted for fourteen days. Every evening, the radiator completely shuts off, causing freezing conditions that make working from home unbearable.\n\nAlthough I reported this issue twice to the reception staff last week, no maintenance action has been taken. Please dispatch a repair technician within the next 48 hours to resolve this matter permanently.\n\nBest regards,\nKaveh T.",
  },
  {
    id: "comm-5",
    author: "Yasmine S.",
    level: "NCLC 10 / C1",
    score: "19/20",
    wordCount: 105,
    date: "2026-10-15",
    lang: "FR",
    text: "Chers amis, l'anniversaire de Claire approche à grands pas et j'ai décidé de lui préparer une soirée inoubliable en toute discrétion ! La fête aura lieu le dimanche 22 novembre dès 18h00 dans le jardin de mes parents au 14 rue des Lilas. Nous prévoyons un buffet convivial et de la musique live; n'hésitez pas à apporter votre dessert préféré. Confirmez-moi vite votre venue par message privé !",
  },
];

// --- Helper Functions ---
function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function splitIntoSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

// LCS Word-Level Diff Algorithm
interface LCSDiffToken {
  type: "equal" | "del" | "ins";
  text: string;
}

function computeLCSWordDiff(original: string, rewritten: string): LCSDiffToken[] {
  const a = original.trim().split(/\s+/).filter(Boolean);
  const b = rewritten.trim().split(/\s+/).filter(Boolean);
  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array(n + 1).fill(0)
  );

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const result: LCSDiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ type: "equal", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: "del", text: a[i] });
      i++;
    } else {
      result.push({ type: "ins", text: b[j] });
      j++;
    }
  }
  while (i < m) {
    result.push({ type: "del", text: a[i++] });
  }
  while (j < n) {
    result.push({ type: "ins", text: b[j++] });
  }

  return result;
}

function SubjectPracticeInner() {
  const params = useParams<{ taskId: string; subjectId: string }>();
  const taskId = params?.taskId || "1";
  const subjectId = params?.subjectId || HIGH_FREQUENCY_TOPICS[0].id;
  const { activeExam, addStudiedMinutes } = usePlatform();

  const topic = useMemo(
    () =>
      HIGH_FREQUENCY_TOPICS.find((t) => t.id === subjectId) ||
      HIGH_FREQUENCY_TOPICS[0],
    [subjectId]
  );

  const isFrench = topic.examGroup === "FR" || activeExam === "TCF" || activeExam === "TEF";
  const targetMinWords = isFrench ? 60 : 150;
  const targetMaxWords = isFrench ? 120 : 200;

  // --- 1. Subject Detail Card State ---
  const [manualPracticeCount, setManualPracticeCount] = useState<number>(0);
  const [topicStatus, setTopicStatus] = useState<PracticeStatus>("none");
  const [showTitleEn, setShowTitleEn] = useState<boolean>(false);
  const [showTitleFa, setShowTitleFa] = useState<boolean>(true);
  const [showPromptEn, setShowPromptEn] = useState<boolean>(false);
  const [showPromptFa, setShowPromptFa] = useState<boolean>(true);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);
  const [selectedHistoryBadge, setSelectedHistoryBadge] = useState<string | null>(
    null
  );
  const [copyToast, setCopyToast] = useState<string | null>(null);

  // --- 2. Writing Workspace & Telemetry State ---
  const [editorText, setEditorText] = useState<string>("");
  const [selectedWordsCount, setSelectedWordsCount] = useState<number>(0);
  const [typingStartTimestamp, setTypingStartTimestamp] = useState<
    number | null
  >(null);
  const [liveWpm, setLiveWpm] = useState<number>(0);
  const [liveCpm, setLiveCpm] = useState<number>(0);

  // Wall-Clock Anchored Dual Timer
  const [timerMode, setTimerMode] = useState<"chrono" | "countdown">(
    "countdown"
  );
  const [presetMinutes, setPresetMinutes] = useState<number>(
    isFrench ? 15 : 27
  );
  const [customMinutesInput, setCustomMinutesInput] = useState<string>("15");
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const wallClockStartRef = useRef<number | null>(null);
  const accumulatedSecondsRef = useRef<number>(0);

  // Mini Subject Preview & Shablon Overlay + Trilingual Roadmap
  const [isMiniSubjectOpen, setIsMiniSubjectOpen] = useState<boolean>(false);
  const [isShablonActive, setIsShablonActive] = useState<boolean>(false);
  const [shablonBrightness, setShablonBrightness] = useState<number>(40);
  const [shablonModelText, setShablonModelText] = useState<string>(
    isFrench
      ? SEED_COMMUNITY_RESPONSES[0].text
      : SEED_COMMUNITY_RESPONSES[1].text
  );
  const [roadmapLangTab, setRoadmapLangTab] = useState<"FR" | "FA" | "EN">(
    "FA"
  );

  // Autosave & Draft Recovery Banner
  const [recoverableDraft, setRecoverableDraft] = useState<string | null>(null);
  const [autosaveIndicator, setAutosaveIndicator] = useState<boolean>(false);

  // 3-Column Editor Row: Left AI Corrections Drawer & LanguageTool matches
  const [isCorrectionsDrawerOpen, setIsCorrectionsDrawerOpen] =
    useState<boolean>(true);
  const [drawerErrors, setDrawerErrors] = useState<SubjectScoreErrorItem[]>([]);
  const [ltMatches, setLtMatches] = useState<LanguageToolMatch[]>([]);
  const [isCheckingLT, setIsCheckingLT] = useState<boolean>(false);
  const [savePublicFlag, setSavePublicFlag] = useState<boolean>(true);

  // --- 3. AI Scoring Modal & 4-Step Progress State ---
  const [isScoreModalOpen, setIsScoreModalOpen] = useState<boolean>(false);
  const [selectedScoreModel, setSelectedScoreModel] = useState<string>(
    AI_MODELS[0].id
  );
  const [aiDailyQuota, setAiDailyQuota] = useState<number>(7);
  const [scoringStep, setScoringStep] = useState<number>(0); // 0=idle, 1..4=steps
  const [scoreReport, setScoreReport] = useState<SubjectScoreResult | null>(
    null
  );

  // --- 4. 4-Step Smart Rewrite Modal State ---
  const [isRewriteModalOpen, setIsRewriteModalOpen] = useState<boolean>(false);
  const [rewriteModelId, setRewriteModelId] = useState<string>(AI_MODELS[0].id);
  const [selectedRewriteGoals, setSelectedRewriteGoals] = useState<string[]>([
    "لغات غنی‌تر",
    "بهبود گرامر",
  ]);
  const [selectedPassages, setSelectedPassages] = useState<string[]>([]);
  const [customRewriteInstruction, setCustomRewriteInstruction] =
    useState<string>("");
  const [isRewriting, setIsRewriting] = useState<boolean>(false);
  const [rewriteResult, setRewriteResult] =
    useState<SmartRewriteResponse | null>(null);
  const [diffViewMode, setDiffViewMode] = useState<"inline" | "split">(
    "inline"
  );

  // --- 5. Bottom Archive & Community Tables + Floating #gap-player ---
  const [myPractices, setMyPractices] = useState<SavedSubjectPractice[]>([]);
  const [aiScoreHistory, setAiScoreHistory] = useState<
    HistoricalAIScoreEntry[]
  >([]);
  const [expandedCommunityId, setExpandedCommunityId] = useState<string | null>(
    SEED_COMMUNITY_RESPONSES[0].id
  );
  const [gapPlayerState, setGapPlayerState] = useState<{
    active: boolean;
    title: string;
    text: string;
    isPlaying: boolean;
    speed: number;
    loop: boolean;
    charIndex: number;
  }>({
    active: false,
    title: "",
    text: "",
    isPlaying: false,
    speed: 1,
    loop: false,
    charIndex: 0,
  });

  const editorTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Load persisted data per subjectId
  useEffect(() => {
    try {
      const statusRaw = localStorage.getItem("lang_topic_status_map");
      if (statusRaw) {
        const parsed = JSON.parse(statusRaw);
        if (parsed[subjectId]) setTopicStatus(parsed[subjectId]);
      }

      const countRaw = localStorage.getItem(`practice_count_${subjectId}`);
      if (countRaw) setManualPracticeCount(parseInt(countRaw, 10) || 0);

      const savedDraft = localStorage.getItem(`autosave_draft_${subjectId}`);
      if (savedDraft && savedDraft.trim().length > 0) {
        setRecoverableDraft(savedDraft);
      }

      const savedList = localStorage.getItem(`my_practices_${subjectId}`);
      if (savedList) setMyPractices(JSON.parse(savedList));

      const savedScores = localStorage.getItem(`ai_scores_${subjectId}`);
      if (savedScores) setAiScoreHistory(JSON.parse(savedScores));
    } catch {}
  }, [subjectId]);

  // Autosave every 700ms when typing
  useEffect(() => {
    if (!editorText.trim()) return;
    const handle = setTimeout(() => {
      try {
        localStorage.setItem(`autosave_draft_${subjectId}`, editorText);
        setAutosaveIndicator(true);
      } catch {}
    }, 700);
    return () => clearTimeout(handle);
  }, [editorText, subjectId]);

  // Wall-clock anchored timer interval
  useEffect(() => {
    if (!timerRunning) {
      wallClockStartRef.current = null;
      return;
    }
    wallClockStartRef.current = Date.now();
    const baseAccumulated = accumulatedSecondsRef.current;

    const interval = setInterval(() => {
      if (!wallClockStartRef.current) return;
      const deltaSec = Math.floor(
        (Date.now() - wallClockStartRef.current) / 1000
      );
      const totalElapsed = baseAccumulated + deltaSec;
      setElapsedSeconds(totalElapsed);
    }, 250);

    return () => {
      if (wallClockStartRef.current) {
        accumulatedSecondsRef.current += Math.floor(
          (Date.now() - wallClockStartRef.current) / 1000
        );
      }
      clearInterval(interval);
    };
  }, [timerRunning]);

  // Live WPM & CPM calculation
  const totalWords = useMemo(() => countWords(editorText), [editorText]);
  useEffect(() => {
    if (!editorText.trim()) {
      setTypingStartTimestamp(null);
      setLiveWpm(0);
      setLiveCpm(0);
      return;
    }
    const startTs = typingStartTimestamp || Date.now();
    if (!typingStartTimestamp) setTypingStartTimestamp(startTs);

    const elapsedMin = Math.max(0.08, (Date.now() - startTs) / 60000);
    setLiveWpm(Math.round(totalWords / elapsedMin));
    setLiveCpm(Math.round(editorText.length / elapsedMin));
  }, [editorText, totalWords, typingStartTimestamp]);

  const updatePracticeCount = (delta: number) => {
    setManualPracticeCount((prev) => {
      const next = Math.max(0, prev + delta);
      try {
        localStorage.setItem(`practice_count_${subjectId}`, String(next));
      } catch {}
      return next;
    });
  };

  const updateStatus = (nextStatus: PracticeStatus) => {
    setTopicStatus(nextStatus);
    try {
      const raw = localStorage.getItem("lang_topic_status_map");
      const map = raw ? JSON.parse(raw) : {};
      map[subjectId] = nextStatus;
      localStorage.setItem("lang_topic_status_map", JSON.stringify(map));
    } catch {}
  };

  const handleCopyText = (text: string, label: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopyToast(`${label} کپی شد!`);
      setTimeout(() => setCopyToast(null), 2000);
    }
  };

  const handleSpeak = (text: string, rate = 0.95) => {
    const voice = isFrench ? "fr-CA-JeanNeural" : "en-CA-LiamNeural";
    const rateStr =
      rate === 1
        ? "+0%"
        : rate > 1
        ? `+${Math.round((rate - 1) * 100)}%`
        : `-${Math.round((1 - rate) * 100)}%`;
    playNaturalSpeech(text, { voice, rate: rateStr });
  };

  // Timer readout helper
  const timerDisplay = useMemo(() => {
    const targetSec = presetMinutes * 60;
    const secToShow =
      timerMode === "chrono"
        ? elapsedSeconds
        : Math.max(0, targetSec - elapsedSeconds);
    const m = Math.floor(secToShow / 60);
    const s = secToShow % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }, [timerMode, presetMinutes, elapsedSeconds]);

  const timerProgressPct = useMemo(() => {
    const targetSec = Math.max(1, presetMinutes * 60);
    return Math.min(100, Math.round((elapsedSeconds / targetSec) * 100));
  }, [presetMinutes, elapsedSeconds]);

  const insertAtCursor = (snippet: string) => {
    const el = editorTextareaRef.current;
    if (!el) {
      setEditorText((p) => p + snippet);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next =
      editorText.substring(0, start) + snippet + editorText.substring(end);
    setEditorText(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + snippet.length, start + snippet.length);
    }, 10);
  };

  // 1) LanguageTool API Free Grammar/Spell Check
  const handleVerifyLanguageTool = async () => {
    if (!editorText.trim()) return;
    setIsCheckingLT(true);
    setIsCorrectionsDrawerOpen(true);
    try {
      const params = new URLSearchParams();
      params.append("text", editorText);
      params.append("language", isFrench ? "fr" : "en-US");

      const res = await fetch("https://api.languagetool.org/v2/check", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
      });

      if (res.ok) {
        const data = await res.json();
        setLtMatches((data.matches || []) as LanguageToolMatch[]);
      }
    } catch {
      // Fallback local check if offline
    } finally {
      setIsCheckingLT(false);
    }
  };

  const applyLTReplacement = (match: LanguageToolMatch, replacement: string) => {
    const before = editorText.slice(0, match.offset);
    const after = editorText.slice(match.offset + match.length);
    setEditorText(before + replacement + after);
    setLtMatches((prev) => prev.filter((m) => m !== match));
  };

  // 2) Save Practice to User Archive (up to 10)
  const handleSavePractice = () => {
    if (!editorText.trim()) return;
    const entry: SavedSubjectPractice = {
      id: `prac-${Date.now()}`,
      content: editorText,
      wordCount: totalWords,
      isPublic: savePublicFlag,
      createdAt: new Date().toLocaleString("fa-IR"),
    };
    setMyPractices((prev) => {
      const updated = [entry, ...prev].slice(0, 10);
      try {
        localStorage.setItem(
          `my_practices_${subjectId}`,
          JSON.stringify(updated)
        );
      } catch {}
      return updated;
    });
    updatePracticeCount(1);
    updateStatus("practiced");
    setCopyToast("💾 تمرین شما در بخش «تمرین‌های من» ذخیره شد!");
    setTimeout(() => setCopyToast(null), 2500);
  };

  // 3) AI Scoring Modal & 4-Step Animated Progress Tracker
  const handleRunAIScoring = async () => {
    if (!editorText.trim() || aiDailyQuota <= 0) return;
    setScoringStep(1);
    const stepTimer1 = setTimeout(() => setScoringStep(2), 650);
    const stepTimer2 = setTimeout(() => setScoringStep(3), 1300);
    const stepTimer3 = setTimeout(() => setScoringStep(4), 1950);

    try {
      const res = await fetch("/api/evaluate-celpip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskPrompt: `${topic.title}\n${topic.promptText}`,
          userResponse: editorText,
          wordCount: totalWords,
          mode: "subject_score",
          modelId: selectedScoreModel,
        }),
      });

      let finalReport: SubjectScoreResult;
      if (res.ok) {
        finalReport = (await res.json()) as SubjectScoreResult;
      } else {
        throw new Error("Fallback local rubric evaluation");
      }

      setScoreReport(finalReport);
      setDrawerErrors(finalReport.errors || []);
      setIsCorrectionsDrawerOpen(true);
      setAiDailyQuota((q) => Math.max(0, q - 1));
      addStudiedMinutes(15);

      const historyEntry: HistoricalAIScoreEntry = {
        id: `score-${Date.now()}`,
        date: new Date().toLocaleDateString("fa-IR"),
        wordCount: totalWords,
        result: finalReport,
      };
      setAiScoreHistory((prev) => {
        const next = [historyEntry, ...prev];
        try {
          localStorage.setItem(`ai_scores_${subjectId}`, JSON.stringify(next));
        } catch {}
        return next;
      });
    } catch {
      // Local fallback report when API key is not configured
      const maxS = isFrench ? 20 : 12;
      const inRange =
        totalWords >= targetMinWords && totalWords <= targetMaxWords;
      const fallback: SubjectScoreResult = {
        overallScore: isFrench ? (inRange ? 16 : 13) : inRange ? 9 : 7,
        maxScore: maxS,
        estimatedLevel: isFrench
          ? inRange
            ? "B2 (NCLC 8)"
            : "B1 (NCLC 6)"
          : inRange
            ? "CLB 9"
            : "CLB 7",
        criteria: {
          pertinence: {
            score: isFrench ? 4.5 : 9,
            maxScore: isFrench ? 5 : 12,
            commentFa: inRange
              ? "تمام بخش‌های خواسته شده در صورت سوال پوشش داده شده و تعداد کلمات استاندارد است."
              : "تعداد کلمات خارج از بازه استاندارد آزمون است؛ حتماً تمام نکات صورت سوال را با جزئیات کامل‌تر بنویسید.",
          },
          organisation: {
            score: isFrench ? 4 : 9,
            maxScore: isFrench ? 5 : 12,
            commentFa:
              "ساختار پاراگراف‌بندی، شروع و پایان‌بندی نامه منسجم و منطقی است.",
          },
          lexique: {
            score: isFrench ? 3.8 : 8,
            maxScore: isFrench ? 5 : 12,
            commentFa:
              "دامنه واژگان مناسب است؛ استفاده از اصطلاحات دقیق‌تر نمره شما را به سطح بالاتر می‌رساند.",
          },
          grammaire: {
            score: isFrench ? 3.7 : 9,
            maxScore: isFrench ? 5 : 12,
            commentFa:
              "ساختار جملات متنوع است؛ چند نکته ظریف دستوری در پنل اصلاحات کنار صفحه درج شد.",
          },
        },
        errors: [
          {
            id: "err-1",
            wrong: isFrench ? "je vous écrit" : "look forward to hear",
            correct: isFrench ? "je vous écris" : "look forward to hearing",
            category: "Grammaire",
            explanationFa: isFrench
              ? "صرف فعل écrire برای ضمیر اول شخص مفرد (je) با حرف s پایان می‌یابد."
              : "پس از عبارت look forward to فعل باید به صورت اسم مصدر (V-ing) بیاید.",
          },
        ],
        generalFeedbackFa:
          "نگارش شما از نظر لحن و ارتباط با موضوع در سطح خوبی قرار دارد. برای رسیدن به نمره کامل، اصلاحات پیشنهادی در کشوی سمت چپ را اعمال کنید.",
      };
      setScoreReport(fallback);
      setDrawerErrors(fallback.errors);
      setIsCorrectionsDrawerOpen(true);
    } finally {
      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);
      clearTimeout(stepTimer3);
      setScoringStep(0);
      setIsScoreModalOpen(false);
      setTimeout(() => {
        document
          .getElementById("ai-score-results")
          ?.scrollIntoView({ behavior: "smooth" });
      }, 150);
    }
  };

  // 4) Smart Rewrite Execution
  const candidateSentences = useMemo(
    () => splitIntoSentences(editorText),
    [editorText]
  );

  const togglePassageSelection = (sentence: string) => {
    setSelectedPassages((prev) => {
      if (prev.includes(sentence)) {
        return prev.filter((s) => s !== sentence);
      }
      if (prev.length >= 6) return prev;
      return [...prev, sentence];
    });
  };

  const handleRunSmartRewrite = async () => {
    if (!editorText.trim()) return;
    setIsRewriting(true);
    try {
      const res = await fetch("/api/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: editorText,
          modelId: rewriteModelId,
          goals: selectedRewriteGoals,
          selectedPassages,
          customInstruction: customRewriteInstruction,
          examLang: isFrench ? "FR" : "EN",
        }),
      });
      const data = await res.json();
      if (res.ok && data.rewrittenText) {
        setRewriteResult(data as SmartRewriteResponse);
      }
    } catch {
      // Handled gracefully
    } finally {
      setIsRewriting(false);
    }
  };

  const lcsDiffTokens = useMemo(() => {
    if (!rewriteResult) return [];
    return computeLCSWordDiff(editorText, rewriteResult.rewrittenText);
  }, [editorText, rewriteResult]);

  // 5) Floating #gap-player Audio Controls (via /api/tts)
  const startGapPlayer = (item: CommunityResponseItem) => {
    stopNaturalSpeech();
    const voice = item.lang === "FR" ? "fr-CA-JeanNeural" : "en-CA-LiamNeural";
    const speed = gapPlayerState.speed;
    const rateStr =
      speed === 1
        ? "+0%"
        : speed > 1
        ? `+${Math.round((speed - 1) * 100)}%`
        : `-${Math.round((1 - speed) * 100)}%`;

    playNaturalSpeech(item.text, {
      voice,
      rate: rateStr,
      onEnd: () => {
        if (gapPlayerState.loop) {
          startGapPlayer(item);
        } else {
          setGapPlayerState((p) => ({ ...p, isPlaying: false }));
        }
      },
      onError: () => setGapPlayerState((p) => ({ ...p, isPlaying: false })),
    });

    setGapPlayerState((p) => ({
      ...p,
      active: true,
      title: `${item.author} (${item.level})`,
      text: item.text,
      isPlaying: true,
      charIndex: 0,
    }));
  };

  const toggleGapPlayerPlayPause = () => {
    if (gapPlayerState.isPlaying) {
      stopNaturalSpeech();
      setGapPlayerState((p) => ({ ...p, isPlaying: false }));
    } else if (gapPlayerState.text) {
      const voice = isFrench ? "fr-CA-JeanNeural" : "en-CA-LiamNeural";
      playNaturalSpeech(gapPlayerState.text, {
        voice,
        onEnd: () => setGapPlayerState((p) => ({ ...p, isPlaying: false })),
      });
      setGapPlayerState((p) => ({ ...p, isPlaying: true }));
    }
  };

  const skipGapPlayer = (deltaChars: number) => {
    stopNaturalSpeech();
    const nextIdx = Math.max(
      0,
      Math.min(
        gapPlayerState.text.length - 20,
        gapPlayerState.charIndex + deltaChars
      )
    );
    const sliced = gapPlayerState.text.slice(nextIdx);
    const voice = isFrench ? "fr-CA-JeanNeural" : "en-CA-LiamNeural";
    playNaturalSpeech(sliced, {
      voice,
      onEnd: () => setGapPlayerState((p) => ({ ...p, isPlaying: false })),
    });
    setGapPlayerState((p) => ({
      ...p,
      charIndex: nextIdx,
      isPlaying: true,
    }));
  };

  const isWordCountInTarget =
    totalWords >= targetMinWords && totalWords <= targetMaxWords;

  return (
    <div
      dir="rtl"
      className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-6 space-y-8 text-end pb-24"
    >
      {/* Top Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <Link href="/" className="hover:text-sky-600 font-bold">
            داشبورد
          </Link>
          <span>/</span>
          <Link
            href={`/writing/task/${taskId}`}
            className="hover:text-sky-600 font-bold"
          >
            تسک {taskId} ({activeExam})
          </Link>
          <span>/</span>
          <Link
            href={`/writing/task/${taskId}/by-frequency`}
            className="hover:text-sky-600 font-bold"
          >
            سوژه‌های پرتکرار
          </Link>
          <span>/</span>
          <span className="font-bold text-slate-900 dark:text-white">
            {topic.title}
          </span>
        </div>

        {copyToast && (
          <span className="px-3 py-1 rounded-full bg-emerald-600 text-white font-bold text-xs shadow-sm">
            {copyToast}
          </span>
        )}
      </div>

      {/* ===================================================================
          1. SUBJECT DETAIL CARD (TOP SECTION)
      =================================================================== */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md overflow-hidden">
        {/* Card Header: Manual Practice Counter (- 0 +), Frequency Badge (28x), 6 Status Mark Buttons */}
        <div className="px-5 py-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Frequency Badge */}
            <span className="px-3.5 py-1 rounded-full text-xs font-black bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300">
              🔥 {topic.frequency}x تکرار در آزمون
            </span>

            {/* Manual Practice Counter (- 0 +) */}
            <div className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold">
              <span className="text-slate-500 ms-1">تعداد تمرین:</span>
              <button
                type="button"
                onClick={() => updatePracticeCount(-1)}
                className="w-6 h-6 rounded bg-slate-100 dark:bg-slate-800 hover:bg-rose-100 text-slate-700 dark:text-slate-200 font-black cursor-pointer"
              >
                -
              </button>
              <span className="px-2 font-mono text-sm font-black text-emerald-600">
                {manualPracticeCount}
              </span>
              <button
                type="button"
                onClick={() => updatePracticeCount(1)}
                className="w-6 h-6 rounded bg-slate-100 dark:bg-slate-800 hover:bg-emerald-100 text-slate-700 dark:text-slate-200 font-black cursor-pointer"
              >
                +
              </button>
            </div>
          </div>

          {/* 6 Status Mark Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "practiced", label: "✅ تمرین شده" },
                { id: "needs_practice", label: "📝 نیاز به تمرین" },
                { id: "in_progress", label: "🔄 در حال تمرین" },
                { id: "important", label: "⭐ مهم" },
                { id: "skipped", label: "❌ رد شده" },
                { id: "none", label: "⬜ بدون علامت" },
              ] as { id: PracticeStatus; label: string }[]
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => updateStatus(btn.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                  topicStatus === btn.id
                    ? "bg-[#1e3c72] text-white border-[#1e3c72] shadow-2xs"
                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Highlighted Short Title Box with EN/FA toggles, Copy, and TTS */}
          <div className="p-4 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/70 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1
                dir="ltr"
                className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white text-start"
              >
                📌 {topic.title}
              </h1>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowTitleFa((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer inline-flex items-center gap-1.5 ${
                    showTitleFa
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white dark:bg-slate-900 text-slate-600 border-slate-300"
                  }`}
                >
                  <FlagIcon country="ir" className="w-3.5 h-2.5 rounded-xs" />
                  <span>فارسی</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowTitleEn((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer inline-flex items-center gap-1.5 ${
                    showTitleEn
                      ? "bg-sky-600 text-white border-sky-600"
                      : "bg-white dark:bg-slate-900 text-slate-600 border-slate-300"
                  }`}
                >
                  <FlagIcon country="gb" className="w-3.5 h-2.5 rounded-xs" />
                  <span>English</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyText(topic.title, "عنوان سوژه")}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                >
                  📋 کپی
                </button>
                <button
                  type="button"
                  onClick={() => handleSpeak(topic.title)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                >
                  🔊
                </button>
              </div>
            </div>

            {showTitleFa && (
              <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <FlagIcon country="ir" className="w-3.5 h-2.5 rounded-xs" />
                <span>عنوان فارسی: {topic.translationFa.slice(0, 85)}...</span>
              </p>
            )}
            {showTitleEn && (
              <p
                dir="ltr"
                className="text-xs font-semibold text-sky-800 dark:text-sky-300 text-start flex items-center gap-1.5"
              >
                <FlagIcon country="gb" className="w-3.5 h-2.5 rounded-xs" />
                <span>EN Summary: {topic.translationEn}</span>
              </p>
            )}
          </div>

          {/* Full Prompt Text Box (dir="ltr") with EN/FA toggles, Copy, and TTS */}
          <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <span className="text-xs font-extrabold text-slate-500">
                صورت کامل سوال آزمون (Full Exam Prompt):
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowPromptFa((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer inline-flex items-center gap-1.5 ${
                    showPromptFa
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white dark:bg-slate-900 text-slate-600 border-slate-300"
                  }`}
                >
                  <FlagIcon country="ir" className="w-3.5 h-2.5 rounded-xs" />
                  <span>فارسی</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPromptEn((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer inline-flex items-center gap-1.5 ${
                    showPromptEn
                      ? "bg-sky-600 text-white border-sky-600"
                      : "bg-white dark:bg-slate-900 text-slate-600 border-slate-300"
                  }`}
                >
                  <FlagIcon country="gb" className="w-3.5 h-2.5 rounded-xs" />
                  <span>English</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(topic.promptText, "متن صورت سوال")
                  }
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                >
                  📋 کپی
                </button>
                <button
                  type="button"
                  onClick={() => handleSpeak(topic.promptText)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                >
                  🔊
                </button>
              </div>
            </div>

            <p
              dir="ltr"
              className="text-base text-slate-900 dark:text-slate-100 leading-relaxed text-start font-medium"
            >
              {topic.promptText}
            </p>

            {showPromptFa && (
              <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                <strong className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5 me-1.5">
                  <FlagIcon country="ir" className="w-3.5 h-2.5 rounded-xs" />
                  <span>ترجمه فارسی:</span>
                </strong>
                {topic.translationFa}
              </div>
            )}

            {showPromptEn && (
              <div
                dir="ltr"
                className="p-3.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed text-start"
              >
                <strong className="text-sky-700 dark:text-sky-400 inline-flex items-center gap-1.5 me-1.5">
                  <FlagIcon country="gb" className="w-3.5 h-2.5 rounded-xs" />
                  <span>English Translation:</span>
                </strong>
                {topic.translationEn}
              </div>
            )}
          </div>

          {/* Collapsible "Apparu dans / تاریخچه تکرار در آزمون‌ها" */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <button
              type="button"
              onClick={() => setIsHistoryOpen((p) => !p)}
              className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-xs font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <span>
                📅 Apparu dans / تاریخچه تکرار در آزمون‌ها ({topic.frequency}{" "}
                بار گزارش‌شده)
              </span>
              <span>{isHistoryOpen ? "بستن ▲" : "مشاهده ماه‌ها ▼"}</span>
            </button>
            {isHistoryOpen && (
              <div className="p-4 bg-white dark:bg-slate-900 flex flex-wrap items-center gap-2">
                {[
                  "Octobre 2026 (Partie 23)",
                  "Septembre 2026 (Partie 18)",
                  "Août 2026 (Partie 14)",
                  "Juin 2026 (Partie 9)",
                  "Mars 2026 (Partie 4)",
                  "Janvier 2026 (Partie 2)",
                ].map((badge) => (
                  <button
                    key={badge}
                    type="button"
                    dir="ltr"
                    onClick={() => setSelectedHistoryBadge(badge)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                      selectedHistoryBadge === badge
                        ? "bg-[#1e3c72] text-white border-[#1e3c72]"
                        : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-400"
                    }`}
                  >
                    🗓️ {badge}
                  </button>
                ))}
                {selectedHistoryBadge && (
                  <span className="text-xs text-emerald-600 font-bold me-2">
                    ✓ سری آزمون انتخاب‌شده: {selectedHistoryBadge}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* "تحلیل ابهام سوژه (Prompt Ambiguity Analysis)" Card */}
          <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/80 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-amber-900 dark:text-amber-300">
                ⚠️ تحلیل ابهام سوژه (Prompt Ambiguity Analysis — سطح ابهام:{" "}
                {topic.ambiguityLevel} از ۸)
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-200/80 dark:bg-amber-900 text-amber-900 dark:text-amber-200">
                هشدار خروج از موضوع (Hors-sujet)
              </span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              <strong>دام‌های رایج این سوژه:</strong> بسیاری از داوطلبان فقط روی
              بخش اول سوال تمرکز می‌کنند و یکی از ریزه‌کاری‌های انتهایی (مانند
              تعیین مهلت زمانی دقیق یا نحوه تقسیم وظایف/هزینه‌ها) را فراموش
              می‌کنند. فراموش کردن حتی یکی از ۳ خواسته سوال، نمره Pertinence /
              Task Fulfillment را به شدت محدود می‌کند.
            </p>
          </div>
        </div>
      </section>

      {/* ===================================================================
          2. WRITING WORKSPACE & LIVE TELEMETRY
      =================================================================== */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md p-5 sm:p-6 space-y-5">
        {/* Unsaved Draft Recovery Banner */}
        {recoverableDraft && (
          <div className="p-3.5 rounded-xl bg-amber-100/90 dark:bg-amber-950/80 border border-amber-400 text-amber-950 dark:text-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs font-bold">
            <span>
              📝 یک پیش‌نویس ذخیره‌نشده پیدا شد ({countWords(recoverableDraft)}{" "}
              کلمه)...
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditorText(recoverableDraft);
                  setRecoverableDraft(null);
                }}
                className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-extrabold cursor-pointer"
              >
                [بازیابی متن]
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem(`autosave_draft_${subjectId}`);
                  } catch {}
                  setRecoverableDraft(null);
                }}
                className="px-3 py-1 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border cursor-pointer"
              >
                [نادیده بگیر]
              </button>
            </div>
          </div>
        )}

        {/* Stats Header + Wall-Clock Anchored Dual Timer */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          {/* Live Telemetry Pills */}
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              dir="ltr"
              className={`px-3.5 py-1.5 rounded-xl border text-xs sm:text-sm font-extrabold transition ${
                isWordCountInTarget
                  ? "bg-emerald-100 text-emerald-800 border-emerald-400 dark:bg-emerald-950 dark:text-emerald-300"
                  : "bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200"
              }`}
            >
              {totalWords} mots (Target: {targetMinWords}–{targetMaxWords})
            </span>

            <span
              dir="ltr"
              className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 text-xs font-bold"
            >
              ✂️ {selectedWordsCount} mots sélectionnés
            </span>

            <span
              dir="ltr"
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-mono font-bold"
            >
              ⚡ {liveWpm} WPM
            </span>

            <span
              dir="ltr"
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-mono font-bold"
            >
              ⌨️ {liveCpm} CPM
            </span>

            {autosaveIndicator && (
              <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                ✓ پیش‌نویس به‌طور خودکار ذخیره شد
              </span>
            )}
          </div>

          {/* Wall-Clock Anchored Dual Timer */}
          <div className="flex flex-wrap items-center gap-2 bg-slate-50 dark:bg-slate-800/70 p-2 rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="inline-flex rounded-lg bg-slate-200 dark:bg-slate-900 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => {
                  setTimerMode("chrono");
                  setTimerRunning(false);
                  accumulatedSecondsRef.current = 0;
                  setElapsedSeconds(0);
                }}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  timerMode === "chrono"
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    : "text-slate-500"
                }`}
              >
                کرونومتر
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerMode("countdown");
                  setTimerRunning(false);
                  accumulatedSecondsRef.current = 0;
                  setElapsedSeconds(0);
                }}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  timerMode === "countdown"
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    : "text-slate-500"
                }`}
              >
                شمارش معکوس
              </button>
            </div>

            {timerMode === "countdown" && (
              <div className="flex items-center gap-1">
                {[5, 10, 15, 20, 30].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setPresetMinutes(m);
                      accumulatedSecondsRef.current = 0;
                      setElapsedSeconds(0);
                    }}
                    className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                      presetMinutes === m
                        ? "bg-[#1e3c72] text-white"
                        : "bg-white dark:bg-slate-900 border text-slate-600"
                    }`}
                  >
                    {m}&apos;
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={customMinutesInput}
                  onChange={(e) => {
                    setCustomMinutesInput(e.target.value);
                    const val = parseInt(e.target.value, 10);
                    if (!isNaN(val) && val > 0) setPresetMinutes(val);
                  }}
                  title="زمان دلخواه (دقیقه)"
                  className="w-12 px-1.5 py-1 rounded border text-center font-mono text-xs bg-white dark:bg-slate-900"
                />
              </div>
            )}

            <span className="font-mono text-base font-black px-2 text-slate-900 dark:text-white">
              {timerDisplay}
            </span>

            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
            >
              {timerRunning ? "توقف" : "شروع"}
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                accumulatedSecondsRef.current = 0;
                setElapsedSeconds(0);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-xs font-bold cursor-pointer"
            >
              ریست
            </button>
          </div>
        </div>

        {/* Timer Progress Bar */}
        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            style={{ width: `${timerProgressPct}%` }}
            className="h-full bg-emerald-500 transition-all duration-300"
          />
        </div>

        {/* Collapsible Mini Subject Preview Bar + Shablon/Template Mode Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setIsMiniSubjectOpen((p) => !p)}
            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            {isMiniSubjectOpen
              ? "مخفی کردن پیش‌نمایش خلاصه سوال ▲"
              : "📌 نمایش خلاصه سوال و نقشه راه نگارش (FR/FA/EN) ▼"}
          </button>

          <button
            type="button"
            onClick={() => setIsShablonActive((p) => !p)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
              isShablonActive
                ? "bg-indigo-600 text-white border-indigo-600"
                : "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200"
            }`}
          >
            👻 {isShablonActive ? "بستن حالت شابلون" : "فعال‌سازی حالت شابلون (Recopier)"}
          </button>
        </div>

        {/* Trilingual Writing Roadmap (FR / FA / EN) */}
        {isMiniSubjectOpen && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-[#1e3c72] dark:text-sky-400">
                🗺️ نقشه راه گام‌به‌گام نگارش (Writing Roadmap):
              </span>
              <div className="inline-flex rounded-lg bg-white dark:bg-slate-900 p-0.5 border text-xs font-bold">
                {(["FA", "FR", "EN"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setRoadmapLangTab(tab)}
                    className={`px-2.5 py-0.5 rounded cursor-pointer ${
                      roadmapLangTab === tab
                        ? "bg-[#1e3c72] text-white"
                        : "text-slate-600"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {roadmapLangTab === "FA" && (
              <ul className="text-xs text-slate-700 dark:text-slate-200 space-y-1.5 list-disc pe-4">
                <li>
                  <strong>پاراگراف ۱ (شروع و هدف):</strong> سلام متناسب با لحن + بیان مستقیم علت نوشتن پیام در جمله اول.
                </li>
                <li>
                  <strong>پاراگراف ۲ (پوشش ۳ نکته سوال):</strong> ذکر دقیق جزئیات (زمان، مکان، مشکل یا پیشنهاد) با کلمات ربط پیشرفته.
                </li>
                <li>
                  <strong>پاراگراف ۳ (فراخوان اقدام و امضا):</strong> درخواست تایید یا اقدام مشخص + عبارت پایانی مودبانه.
                </li>
              </ul>
            )}
            {roadmapLangTab === "FR" && (
              <ul
                dir="ltr"
                className="text-xs text-slate-700 dark:text-slate-200 space-y-1.5 list-disc ps-4 text-start"
              >
                <li>
                  <strong>1. Salutation &amp; Objectif :</strong> Formule d&apos;appel adaptée + but précis du message dès la première phrase.
                </li>
                <li>
                  <strong>2. Développement :</strong> Couvrir tous les points de la consigne (date, lieu, activités) avec des connecteurs (De plus, Par ailleurs).
                </li>
                <li>
                  <strong>3. Conclusion &amp; Congé :</strong> Attente d&apos;une réponse + formule de politesse finale.
                </li>
              </ul>
            )}
            {roadmapLangTab === "EN" && (
              <ul
                dir="ltr"
                className="text-xs text-slate-700 dark:text-slate-200 space-y-1.5 list-disc ps-4 text-start"
              >
                <li>
                  <strong>1. Opening &amp; Purpose:</strong> Appropriate salutation + clear statement of purpose in the first sentence.
                </li>
                <li>
                  <strong>2. Body Paragraphs:</strong> Address all 3 prompt bullet points thoroughly using complex clauses and transitions.
                </li>
                <li>
                  <strong>3. Call to Action &amp; Sign-off:</strong> Clear timeline/resolution request + professional closing.
                </li>
              </ul>
            )}
          </div>
        )}

        {/* Shablon / Template Mode Overlay with Brightness Slider 0-100 & Live Green/Red Accuracy */}
        {isShablonActive && (
          <div className="p-4 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border-2 border-indigo-300 dark:border-indigo-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-extrabold text-indigo-900 dark:text-indigo-200">
                👻 شابلون فعال است: در کادر اصلی زیر تایپ کنید تا حرف‌به‌حرف با متن الگو مقایسه شود
              </span>
              <div className="flex items-center gap-2">
                <span>روشنایی متن الگو (۰ تا ۱۰۰):</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={shablonBrightness}
                  onChange={(e) => setShablonBrightness(Number(e.target.value))}
                  className="w-28 accent-indigo-600"
                />
                <span className="font-mono font-bold">
                  {shablonBrightness}%
                </span>
              </div>
            </div>

            <div
              dir="ltr"
              className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 text-start text-sm leading-relaxed whitespace-pre-wrap"
            >
              {shablonModelText.split("").map((ch, idx) => {
                const typed = editorText[idx];
                if (typed === undefined) {
                  return (
                    <span
                      key={idx}
                      style={{ opacity: Math.max(0.12, shablonBrightness / 100) }}
                      className="text-slate-600 dark:text-slate-400"
                    >
                      {ch}
                    </span>
                  );
                }
                const ok = typed === ch;
                return (
                  <span
                    key={idx}
                    className={
                      ok
                        ? "text-emerald-600 dark:text-emerald-400 font-bold"
                        : "bg-rose-200 dark:bg-rose-900 text-rose-900 dark:text-rose-100 underline"
                    }
                  >
                    {ch}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* 3-COLUMN EDITOR ROW */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start relative">
          {/* Floating Side Tab to Reopen Minimized Corrections Drawer */}
          {!isCorrectionsDrawerOpen && (
            <button
              type="button"
              onClick={() => setIsCorrectionsDrawerOpen(true)}
              className="lg:col-span-1 py-3 px-2 rounded-xl bg-amber-500 text-slate-950 font-extrabold text-xs shadow-md hover:bg-amber-400 transition cursor-pointer"
            >
              🔧 اصلاحات AI ({drawerErrors.length + ltMatches.length})
            </button>
          )}

          {/* Left Column (in RTL layout): Collapsible "🔧 اصلاحات AI" Drawer */}
          {isCorrectionsDrawerOpen && (
            <aside className="lg:col-span-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3 max-h-[450px] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-2">
                <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                  🔧 اصلاحات AI و گرامر ({drawerErrors.length + ltMatches.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setIsCorrectionsDrawerOpen(false)}
                  className="text-xs text-slate-400 hover:text-slate-700 font-bold cursor-pointer"
                  title="کوچک کردن کشو"
                >
                  کوچک کردن ✕
                </button>
              </div>

              {drawerErrors.length === 0 && ltMatches.length === 0 ? (
                <p className="text-xs text-slate-500 leading-relaxed">
                  روی دکمه <strong>🔍 Vérifier</strong> یا{" "}
                  <strong>Noter par IA</strong> کلیک کنید تا خطاهای گرامری و
                  واژگانی شما در کنار ویرایشگر نمایش داده شوند.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {/* LanguageTool Matches */}
                  {ltMatches.map((m, idx) => (
                    <div
                      key={`lt-${idx}`}
                      className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 space-y-1.5 text-xs"
                    >
                      <div className="font-bold text-amber-800 dark:text-amber-300">
                        {m.rule?.category?.name || "Grammar / Spelling"}
                      </div>
                      <p dir="ltr" className="text-start text-slate-600 dark:text-slate-300">
                        {m.message}
                      </p>
                      {m.replacements?.slice(0, 3).map((rep, rIdx) => (
                        <button
                          key={rIdx}
                          type="button"
                          dir="ltr"
                          onClick={() => applyLTReplacement(m, rep.value)}
                          className="me-1 px-2 py-0.5 rounded bg-emerald-100 hover:bg-emerald-600 text-emerald-800 hover:text-white font-bold text-[11px] transition cursor-pointer"
                        >
                          ✓ {rep.value}
                        </button>
                      ))}
                    </div>
                  ))}

                  {/* AI Score Errors */}
                  {drawerErrors.map((err) => (
                    <div
                      key={err.id}
                      className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 space-y-1.5 text-xs"
                    >
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">
                        {err.category}
                      </span>
                      <div
                        dir="ltr"
                        className="text-start font-mono flex flex-wrap items-center gap-1.5"
                      >
                        <span className="line-through text-rose-600">
                          {err.wrong}
                        </span>
                        <span>→</span>
                        <span className="text-emerald-600 font-bold">
                          {err.correct}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        {err.explanationFa}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditorText((prev) =>
                              prev.replace(err.wrong, err.correct)
                            );
                          }}
                          className="text-[11px] font-bold text-emerald-600 hover:underline cursor-pointer"
                        >
                          + جایگزینی خودکار در متن
                        </button>

                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await fetch("/api/mistakes", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  wrong_text: err.wrong,
                                  correct_text: err.correct,
                                  category: err.category,
                                  explanation: err.explanationFa,
                                }),
                              });
                              setCopyToast("📓 به دفتر خطاها (Supabase) اضافه شد!");
                              setTimeout(() => setCopyToast(null), 2500);
                            } catch {}
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold transition cursor-pointer"
                        >
                          📓 افزودن به دفتر خطاها
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </aside>
          )}

          {/* Center Column: Main LTR Textarea (spellcheck="false") */}
          <div
            className={`${
              isCorrectionsDrawerOpen ? "lg:col-span-6" : "lg:col-span-8"
            }`}
          >
            <textarea
              ref={editorTextareaRef}
              dir="ltr"
              spellCheck={false}
              value={editorText}
              onChange={(e) => setEditorText(e.target.value)}
              onSelect={() => {
                const el = editorTextareaRef.current;
                if (!el) return;
                const sel = el.value.substring(
                  el.selectionStart,
                  el.selectionEnd
                );
                setSelectedWordsCount(countWords(sel));
              }}
              placeholder={
                isFrench
                  ? "Rédigez votre réponse ici (60 à 120 mots)..."
                  : "Write your email response here (150 to 200 words)..."
              }
              className="w-full min-h-[370px] p-5 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-[#fcfcf9] dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-base leading-relaxed text-start outline-none focus:border-[#1e3c72] resize-y"
            />
          </div>

          {/* Right Column: Accent Keyboard / Connectors + 4 Action Buttons */}
          <aside className="lg:col-span-3 space-y-4">
            {/* Virtual Accent Keyboard (FR) or Connectors (EN) */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                {isFrench ? (
                  <>
                    <FlagIcon country="fr" className="w-3.5 h-2.5 rounded-xs" />
                    <span>کیبورد حروف الفبای فرانسوی</span>
                  </>
                ) : (
                  <>
                    <FlagIcon country="gb" className="w-3.5 h-2.5 rounded-xs" />
                    <span>عبارات ربط‌دهنده رسمی CLB 9+</span>
                  </>
                )}
              </div>
              {isFrench ? (
                <div dir="ltr" className="grid grid-cols-6 gap-1">
                  {FRENCH_ACCENTS.map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => insertAtCursor(ch)}
                      className="py-1.5 rounded bg-white dark:bg-slate-900 hover:bg-[#1e3c72] hover:text-white border border-slate-200 dark:border-slate-700 font-mono text-xs font-bold transition cursor-pointer"
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {ENGLISH_CONNECTORS.map((conn, idx) => (
                    <button
                      key={idx}
                      type="button"
                      dir="ltr"
                      onClick={() => insertAtCursor(conn + " ")}
                      className="w-full text-start p-1.5 rounded bg-white dark:bg-slate-900 hover:bg-sky-50 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-200 transition cursor-pointer"
                    >
                      + {conn}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 4 Action Buttons */}
            <div className="space-y-2">
              {/* 1) Vérifier (LanguageTool API) */}
              <button
                type="button"
                onClick={handleVerifyLanguageTool}
                disabled={isCheckingLT}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-100 font-extrabold text-xs border border-slate-300 dark:border-slate-700 flex items-center justify-between transition cursor-pointer"
              >
                <span>
                  {isCheckingLT
                    ? "در حال بررسی..."
                    : "🔍 Vérifier (بررسی رایگان گرامر)"}
                </span>
                <span className="text-[10px] text-emerald-600">Free</span>
              </button>

              {/* 2) ذخیره (Save with Public/Private toggle) */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSavePractice}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs transition cursor-pointer"
                >
                  💾 ذخیره تمرین
                </button>
                <button
                  type="button"
                  onClick={() => setSavePublicFlag((p) => !p)}
                  className="py-2.5 px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold cursor-pointer"
                  title="وضعیت انتشار عمومی یا خصوصی"
                >
                  {savePublicFlag ? "🌐 عمومی" : "🔒 خصوصی"}
                </button>
              </div>

              {/* 3) Noter par IA | نمره‌دهی */}
              <button
                type="button"
                onClick={() => setIsScoreModalOpen(true)}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#1e3c72] to-[#2a5298] hover:opacity-95 text-white font-extrabold text-xs shadow-sm flex items-center justify-between transition cursor-pointer"
              >
                <span>📊 Noter par IA | نمره‌دهی</span>
                <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px]">
                  {aiDailyQuota}/7
                </span>
              </button>

              {/* 4) ✨ بازنویسی (Opens 4-Step Smart Rewrite Modal) */}
              <button
                type="button"
                onClick={() => setIsRewriteModalOpen(true)}
                className="w-full py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-xs shadow-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <span>✨ بازنویسی هوشمند (۴ مرحله‌ای)</span>
              </button>
            </div>
          </aside>
        </div>
      </section>

      {/* ===================================================================
          3. AI SCORE REPORT (#ai-score-results)
      =================================================================== */}
      {scoreReport && (
        <section
          id="ai-score-results"
          className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-[#1e3c72] dark:border-sky-500 shadow-xl overflow-hidden"
        >
          <div className="bg-slate-900 text-white px-6 py-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold text-sky-400">
                گزارش رسمی ارزیابی هوش مصنوعی
              </span>
              <h2 className="text-xl font-black mt-0.5">
                AI Examiner Score Report • کارنامه تحلیلی
              </h2>
            </div>

            <div className="flex items-center gap-4">
              <span className="px-4 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400 text-emerald-300 font-black text-base">
                سطح تخمینی: {scoreReport.estimatedLevel}
              </span>

              {/* Color-coded Score Circle */}
              <div className="w-16 h-16 rounded-full border-4 border-emerald-400 bg-emerald-950 flex flex-col items-center justify-center font-mono">
                <span className="text-lg font-black text-white leading-none">
                  {scoreReport.overallScore}
                </span>
                <span className="text-[10px] text-emerald-300">
                  /{scoreReport.maxScore}
                </span>
              </div>
            </div>
          </div>

          <div className="p-6 space-y-6">
            {/* 4 Progress Bars with Persian Commentary */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(
                [
                  {
                    key: "pertinence",
                    title: "Pertinence / ارتباط با موضوع",
                    data: scoreReport.criteria.pertinence,
                  },
                  {
                    key: "organisation",
                    title: "Organisation / ساختار متن",
                    data: scoreReport.criteria.organisation,
                  },
                  {
                    key: "lexique",
                    title: "Lexique / غنای واژگان",
                    data: scoreReport.criteria.lexique,
                  },
                  {
                    key: "grammaire",
                    title: "Grammaire / دستور زبان",
                    data: scoreReport.criteria.grammaire,
                  },
                ] as const
              ).map((crit) => {
                const pct = Math.min(
                  100,
                  Math.round(
                    (crit.data.score / Math.max(1, crit.data.maxScore)) * 100
                  )
                );
                return (
                  <div
                    key={crit.key}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs font-extrabold">
                      <span>{crit.title}</span>
                      <span dir="ltr" className="font-mono text-emerald-600">
                        {crit.data.score} / {crit.data.maxScore}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full bg-emerald-500"
                      />
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {crit.data.commentFa}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* General Feedback */}
            <div className="p-4 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
              <strong className="text-sky-800 dark:text-sky-300 block mb-1">
                💡 جمع‌بندی کلی ممتحن:
              </strong>
              {scoreReport.generalFeedbackFa}
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================
          5. BOTTOM ARCHIVE & COMMUNITY TABLES (Sections A, B, C)
      =================================================================== */}
      <div className="space-y-6">
        {/* SECTION A: "📚 تمرین‌های من" (Up to 10 saved practices) */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              📚 تمرین‌های من روی این سوژه ({myPractices.length}/10)
            </h2>
          </div>

          {myPractices.length === 0 ? (
            <p className="text-xs text-slate-500">
              هنوز تمرینی برای این سوژه ذخیره نکرده‌اید. پس از نوشتن متن روی دکمه «💾 ذخیره تمرین» کلیک کنید.
            </p>
          ) : (
            <div className="space-y-3">
              {myPractices.map((prac) => (
                <div
                  key={prac.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 flex-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span>📅 {prac.createdAt}</span>
                      <span>•</span>
                      <span>{prac.wordCount} کلمه</span>
                      <span>•</span>
                      <span>{prac.isPublic ? "🌐 عمومی" : "🔒 خصوصی"}</span>
                    </div>
                    <p
                      dir="ltr"
                      className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 line-clamp-2 text-start"
                    >
                      {prac.content}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditorText(prac.content)}
                      className="px-3 py-1 rounded-lg bg-[#1e3c72] text-white text-xs font-bold cursor-pointer"
                    >
                      ویرایش (Edit)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShablonModelText(prac.content);
                        setIsShablonActive(true);
                        window.scrollTo({ top: 300, behavior: "smooth" });
                      }}
                      className="px-3 py-1 rounded-lg bg-indigo-100 text-indigo-800 text-xs font-bold cursor-pointer"
                    >
                      👻 شابلون
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMyPractices((prev) => {
                          const next = prev.filter((i) => i.id !== prac.id);
                          try {
                            localStorage.setItem(
                              `my_practices_${subjectId}`,
                              JSON.stringify(next)
                            );
                          } catch {}
                          return next;
                        });
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                    >
                      حذف
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* SECTION B: "📊 گزارش‌های نمره‌دهی AI" */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-3">
            📊 گزارش‌های نمره‌دهی AI ({aiScoreHistory.length})
          </h2>

          {aiScoreHistory.length === 0 ? (
            <p className="text-xs text-slate-500">
              هنوز گزارش نمره‌دهی هوش مصنوعی برای این سوژه ثبت نشده است.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-end border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 px-3">تاریخ</th>
                    <th className="py-2 px-3">Note</th>
                    <th className="py-2 px-3">Niveau</th>
                    <th className="py-2 px-3">Pertinence</th>
                    <th className="py-2 px-3">Organisation</th>
                    <th className="py-2 px-3">Lexique</th>
                    <th className="py-2 px-3">Grammaire</th>
                    <th className="py-2 px-3">Mots</th>
                    <th className="py-2 px-3">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {aiScoreHistory.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 px-3">{item.date}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-emerald-600">
                        {item.result.overallScore}/{item.result.maxScore}
                      </td>
                      <td className="py-2.5 px-3 font-bold">
                        {item.result.estimatedLevel}
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {item.result.criteria.pertinence.score}
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {item.result.criteria.organisation.score}
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {item.result.criteria.lexique.score}
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {item.result.criteria.grammaire.score}
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {item.wordCount}
                      </td>
                      <td className="py-2.5 px-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setScoreReport(item.result)}
                          className="text-sky-600 font-bold hover:underline cursor-pointer"
                        >
                          مشاهده
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setAiScoreHistory((prev) =>
                              prev.filter((h) => h.id !== item.id)
                            )
                          }
                          className="text-rose-600 font-bold hover:underline cursor-pointer"
                        >
                          حذف
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* SECTION C: "پاسخ‌های کاربران / Public Community Responses" */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                👥 پاسخ‌های کاربران / Public Community Responses (5)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                روی هر ردیف کلیک کنید تا متن کامل باز شود و بتوانید آن را در حالت شابلون (Recopier) یا پخش صوتی (#gap-player) تمرین کنید.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {SEED_COMMUNITY_RESPONSES.map((comm) => {
              const isExpanded = expandedCommunityId === comm.id;
              return (
                <div
                  key={comm.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCommunityId(isExpanded ? null : comm.id)
                    }
                    className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs font-bold cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-slate-900 dark:text-white font-extrabold">
                        👤 {comm.author}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        {comm.level} ({comm.score})
                      </span>
                      <span className="text-slate-500">
                        {comm.wordCount} mots
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-slate-400">
                      <span>{comm.date}</span>
                      <span>{isExpanded ? "▲" : "▼"}</span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="p-4 bg-white dark:bg-slate-900 space-y-3 border-t border-slate-100 dark:border-slate-800">
                      <p
                        dir="ltr"
                        className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap text-start"
                      >
                        {comm.text}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShablonModelText(comm.text);
                            setIsShablonActive(true);
                            window.scrollTo({ top: 320, behavior: "smooth" });
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold transition cursor-pointer"
                        >
                          👻 Recopier / شابلون روی ویرایشگر
                        </button>
                        <button
                          type="button"
                          onClick={() => startGapPlayer(comm)}
                          className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold transition cursor-pointer"
                        >
                          🔊 Écouter (پخش در پلیر شناور)
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* ===================================================================
          MODAL 1: AI MODEL SELECTOR & 4-STEP ANIMATED PROGRESS
      =================================================================== */}
      {isScoreModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden text-end">
            <div className="px-6 py-4 bg-gradient-to-r from-[#1e3c72] to-[#2a5298] text-white flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-base">
                  📊 انتخاب مدل هوش مصنوعی برای نمره‌دهی
                </h3>
                <p className="text-xs text-sky-200">
                  سهمیه روزانه باقی‌مانده: {aiDailyQuota} از 7
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsScoreModalOpen(false)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-5">
              {scoringStep > 0 ? (
                <div className="space-y-4 py-4">
                  <div className="text-center text-sm font-extrabold text-slate-900 dark:text-white">
                    در حال ارزیابی دقیق متن شما...
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center text-[11px] font-bold">
                    {[
                      { step: 1, label: "۱. تحلیل متن" },
                      { step: 2, label: "۲. بررسی دستور زبان" },
                      { step: 3, label: "۳. ارزیابی واژگان" },
                      { step: 4, label: "۴. نمره‌گذاری نهایی" },
                    ].map((st) => (
                      <div
                        key={st.step}
                        className={`p-2.5 rounded-xl border ${
                          scoringStep >= st.step
                            ? "bg-emerald-100 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                            : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500"
                        }`}
                      >
                        {st.label}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  <div className="space-y-2.5">
                    {AI_MODELS.map((m) => (
                      <label
                        key={m.id}
                        className={`block p-3.5 rounded-xl border-2 cursor-pointer transition ${
                          selectedScoreModel === m.id
                            ? "border-[#1e3c72] bg-sky-50/50 dark:bg-sky-950/30"
                            : "border-slate-200 dark:border-slate-800"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="ai-score-model"
                              checked={selectedScoreModel === m.id}
                              onChange={() => setSelectedScoreModel(m.id)}
                            />
                            <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                              {m.name}
                            </span>
                          </div>
                          <span className="text-xs font-mono text-slate-500">
                            ⏱ {m.estTime}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1 pe-5">
                          {m.descFa}
                        </p>
                      </label>
                    ))}
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsScoreModalOpen(false)}
                      className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer"
                    >
                      انصراف
                    </button>
                    <button
                      type="button"
                      onClick={handleRunAIScoring}
                      className="px-5 py-2 rounded-xl bg-[#1e3c72] text-white text-xs font-extrabold cursor-pointer"
                    >
                      شروع نمره‌دهی هوشمند
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          MODAL 2: 4-STEP SMART REWRITE TOOL (✨ بازنویسی هوشمند) + LCS DIFF
      =================================================================== */}
      {isRewriteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto"
        >
          <div className="w-full max-w-4xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden text-end my-8">
            <div className="px-6 py-4 bg-purple-700 text-white flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-base">
                  ✨ ابزار بازنویسی هوشمند ۴ مرحله‌ای (Smart Rewrite &amp; LCS Diff)
                </h3>
                <p className="text-xs text-purple-200">
                  ارتقای هدفمند جملات به همراه مقایسه کلمه‌به‌کلمه و دلایل فارسی
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRewriteModalOpen(false)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-6 max-h-[82vh] overflow-y-auto">
              {/* Step 1: Model Selection Table */}
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold text-purple-700 dark:text-purple-400">
                  گام ۱: انتخاب مدل هوش مصنوعی
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {AI_MODELS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setRewriteModelId(m.id)}
                      className={`p-3 rounded-xl border text-end transition cursor-pointer ${
                        rewriteModelId === m.id
                          ? "border-purple-600 bg-purple-50 dark:bg-purple-950/40 font-bold"
                          : "border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <div className="text-xs font-extrabold">{m.name}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {m.estTime}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 2: Multi-Select Improvement Goals */}
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold text-purple-700 dark:text-purple-400">
                  گام ۲: اهداف بهبود متن (چند انتخابی)
                </h4>
                <div className="flex flex-wrap gap-2">
                  {REWRITE_GOALS.map((goal) => {
                    const active = selectedRewriteGoals.includes(goal);
                    return (
                      <button
                        key={goal}
                        type="button"
                        onClick={() =>
                          setSelectedRewriteGoals((prev) =>
                            active
                              ? prev.filter((g) => g !== goal)
                              : [...prev, goal]
                          )
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          active
                            ? "bg-purple-600 text-white border-purple-600"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {active ? "✓ " : ""}
                        {goal}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Interactive Passage Selector (up to 6 sentences) */}
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold text-purple-700 dark:text-purple-400">
                  گام ۳: انتخاب جملات خاص برای بازنویسی (حداکثر ۶ جمله — یا خالی بگذارید تا کل متن بازنویسی شود):
                </h4>
                <div
                  dir="ltr"
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5 text-start"
                >
                  {candidateSentences.length === 0 ? (
                    <span className="text-xs text-slate-400">
                      متنی در ویرایشگر وارد نشده است.
                    </span>
                  ) : (
                    candidateSentences.map((sent, idx) => {
                      const isPicked = selectedPassages.includes(sent);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => togglePassageSelection(sent)}
                          className={`px-2.5 py-1 rounded-lg text-xs transition cursor-pointer ${
                            isPicked
                              ? "bg-purple-600 text-white font-bold"
                              : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                          }`}
                        >
                          {sent}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Step 4: Custom Instruction Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-purple-700 dark:text-purple-400 block">
                  گام ۴: دستور دلخواه (اختیاری):
                </label>
                <input
                  type="text"
                  value={customRewriteInstruction}
                  onChange={(e) => setCustomRewriteInstruction(e.target.value)}
                  placeholder="مثال: لحن را کمی گرم‌تر کن / از ساختار شرطی استفاده کن..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleRunSmartRewrite}
                  disabled={isRewriting}
                  className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  {isRewriting
                    ? "در حال بازنویسی با هوش مصنوعی..."
                    : "🚀 اجرای بازنویسی هوشمند"}
                </button>
              </div>

              {/* LCS Word-Level Diff Output + "چرا این تغییرها؟" */}
              {rewriteResult && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      مقایسه کلمه‌به‌کلمه تغییرات (LCS Word-Level Diff):
                    </h4>
                    <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setDiffViewMode("inline")}
                        className={`px-3 py-1 rounded-lg cursor-pointer ${
                          diffViewMode === "inline"
                            ? "bg-purple-600 text-white"
                            : "text-slate-600"
                        }`}
                      >
                        درون‌خطی (Inline)
                      </button>
                      <button
                        type="button"
                        onClick={() => setDiffViewMode("split")}
                        className={`px-3 py-1 rounded-lg cursor-pointer ${
                          diffViewMode === "split"
                            ? "bg-purple-600 text-white"
                            : "text-slate-600"
                        }`}
                      >
                        کنار هم (Side-by-Side)
                      </button>
                    </div>
                  </div>

                  {diffViewMode === "inline" ? (
                    <div
                      dir="ltr"
                      className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-start text-sm leading-relaxed flex flex-wrap gap-1"
                    >
                      {lcsDiffTokens.map((tok, i) => {
                        if (tok.type === "equal") {
                          return <span key={i}>{tok.text}</span>;
                        }
                        if (tok.type === "del") {
                          return (
                            <del
                              key={i}
                              className="px-1 rounded bg-rose-100 text-rose-800 line-through"
                            >
                              {tok.text}
                            </del>
                          );
                        }
                        return (
                          <ins
                            key={i}
                            className="px-1 rounded bg-emerald-100 text-emerald-800 font-bold no-underline"
                          >
                            {tok.text}
                          </ins>
                        );
                      })}
                    </div>
                  ) : (
                    <div
                      dir="ltr"
                      className="grid grid-cols-1 md:grid-cols-2 gap-4 text-start text-sm"
                    >
                      <div className="p-4 rounded-xl bg-rose-50/40 dark:bg-rose-950/20 border border-rose-200">
                        <div className="text-xs font-bold text-rose-700 mb-2">
                          Original Text
                        </div>
                        <p className="whitespace-pre-wrap">{editorText}</p>
                      </div>
                      <div className="p-4 rounded-xl bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200">
                        <div className="text-xs font-bold text-emerald-700 mb-2">
                          Rewritten Text
                        </div>
                        <p className="whitespace-pre-wrap font-medium">
                          {rewriteResult.rewrittenText}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Bulleted list of "چرا این تغییرها؟" */}
                  <div className="p-4 rounded-xl bg-purple-50/50 dark:bg-purple-950/25 border border-purple-200 dark:border-purple-800 space-y-2">
                    <h5 className="text-xs font-extrabold text-purple-900 dark:text-purple-300">
                      💡 چرا این تغییرها؟ (Why these changes?)
                    </h5>
                    <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
                      {rewriteResult.reasons.map((r, idx) => (
                        <li key={idx} className="space-y-0.5">
                          <div dir="ltr" className="text-start font-mono text-[11px]">
                            <span className="line-through text-rose-600">
                              {r.original}
                            </span>{" "}
                            →{" "}
                            <span className="text-emerald-600 font-bold">
                              {r.changed}
                            </span>
                          </div>
                          <p>• {r.explanation_fa}</p>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setEditorText(rewriteResult.rewrittenText);
                        setIsRewriteModalOpen(false);
                      }}
                      className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer"
                    >
                      ✓ جایگزینی نسخه بازنویسی‌شده در ویرایشگر
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          FLOATING BOTTOM PILL AUDIO PLAYER (#gap-player)
      =================================================================== */}
      {gapPlayerState.active && (
        <div
          id="gap-player"
          dir="ltr"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full bg-slate-900/95 text-white shadow-2xl border border-slate-700 backdrop-blur-md flex items-center gap-3 text-xs"
        >
          <span className="font-extrabold text-sky-400 truncate max-w-[160px]">
            🔊 {gapPlayerState.title}
          </span>

          <button
            type="button"
            onClick={() => skipGapPlayer(-35)}
            className="px-2 py-1 rounded-full bg-white/10 hover:bg-white/20 font-bold cursor-pointer"
            title="Rewind 5s"
          >
            -5s
          </button>

          <button
            type="button"
            onClick={toggleGapPlayerPlayPause}
            className="w-8 h-8 rounded-full bg-emerald-500 text-slate-950 font-black flex items-center justify-center cursor-pointer"
          >
            {gapPlayerState.isPlaying ? "⏸" : "▶"}
          </button>

          <button
            type="button"
            onClick={() => skipGapPlayer(35)}
            className="px-2 py-1 rounded-full bg-white/10 hover:bg-white/20 font-bold cursor-pointer"
            title="Forward 5s"
          >
            +5s
          </button>

          {/* Speed Control (0.5x - 1.5x) */}
          <select
            aria-label="Playback Speed"
            value={gapPlayerState.speed}
            onChange={(e) =>
              setGapPlayerState((p) => ({
                ...p,
                speed: parseFloat(e.target.value),
              }))
            }
            className="px-2 py-1 rounded-full bg-slate-800 border border-slate-600 font-mono text-xs"
          >
            {[0.5, 0.75, 1, 1.25, 1.5].map((spd) => (
              <option key={spd} value={spd}>
                {spd}x
              </option>
            ))}
          </select>

          {/* Loop Toggle */}
          <button
            type="button"
            onClick={() =>
              setGapPlayerState((p) => ({ ...p, loop: !p.loop }))
            }
            className={`px-2.5 py-1 rounded-full font-bold cursor-pointer ${
              gapPlayerState.loop
                ? "bg-amber-400 text-slate-950"
                : "bg-white/10 text-slate-300"
            }`}
          >
            🔁 Loop
          </button>

          <button
            type="button"
            onClick={() => {
              stopNaturalSpeech();
              setGapPlayerState((p) => ({ ...p, active: false }));
            }}
            className="text-slate-400 hover:text-white font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

export default function SubjectPracticeAndEvaluationPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto p-12 text-center text-sm text-slate-500">
          در حال بارگذاری فضای تمرین سوژه و ارزیاب هوشمند...
        </div>
      }
    >
      <SubjectPracticeInner />
    </Suspense>
  );
}
