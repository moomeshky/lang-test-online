"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Headphones,
  Image as ImageIcon,
  Lock,
  Mic,
  PenTool,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Video,
  Volume2,
  X,
} from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import { useIsOfficialSimulator } from "@/hooks/useIsOfficialSimulator";
import { checkIsAdmin } from "@/lib/adminAuth";
import StrictExamAudioPlayer from "@/components/common/StrictExamAudioPlayer";
import StrictExamVideoPlayer from "@/components/common/StrictExamVideoPlayer";
import FormattedListeningTranscript from "@/components/common/FormattedListeningTranscript";
import { CelpipInlineDropdown, CelpipClozeText, type CelpipClozeItemRef } from "@/components/celpip/CelpipInlineDropdown";
import { formatReadingPassage } from "@/lib/formatReadingPassage";
import {
  celpipListeningRawToClb,
  celpipReadingRawToClb,
  computeCelpipOverallClb,
  computeCelpipSpeakingAverage,
  computeCelpipWritingAverage,
} from "@/lib/celpipScoring";
import {
  clearCelpipMockCheckpoint,
  getCelpipMockCheckpoint,
  isEmptyZeroMockAttempt,
  persistCelpipMockAttemptToSupabase,
  saveCelpipMockAttempt,
  saveCelpipMockCheckpoint,
  type CelpipMockTest,
  type MockAttemptRecord,
  type MockInProgressCheckpoint,
  type MockListeningPart,
  type MockReadingPart,
  type MockSkillRubricItem,
  type MockSpeakingTask,
  type MockSpeakingTaskScore,
  type MockWritingTask,
  type MockWritingTaskScore,
} from "@/lib/celpipMockTypes";
import {
  CELPIP_LISTENING_PART_INSTRUCTIONS,
  CELPIP_LISTENING_PRACTICE_TASK,
  CELPIP_OFFICIAL_SKILL_INSTRUCTIONS,
  CELPIP_READING_PART_INSTRUCTIONS,
  CELPIP_READING_PRACTICE_TASK,
  CELPIP_SPEAKING_PRACTICE_TASK,
  type CelpipSkillKey,
} from "@/lib/celpipOfficialInstructions";

type MockStep =
  | { kind: "intro" }
  | { kind: "skill_instructions"; skill: CelpipSkillKey }
  | { kind: "part_instructions"; skill: "listening" | "reading"; partNumber: number; questionCount: number; durationSeconds: number }
  | { kind: "part_context"; part: MockListeningPart }
  | { kind: "practice_task"; skill: "listening" | "reading" | "speaking" }
  | { kind: "listening"; part: MockListeningPart; index: number }
  | { kind: "reading"; part: MockReadingPart; index: number }
  | { kind: "writing"; task: MockWritingTask; index: number }
  | { kind: "mic_check" }
  | { kind: "speaking_s5_instructions" }
  | { kind: "speaking"; task: MockSpeakingTask; index: number }
  | { kind: "report" };

interface CelpipFullMockRunnerProps {
  mock: CelpipMockTest;
  initialModule?: string;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// Official Paragon CELPIP-General Speaking Timings (hard-enforced, never overridden by stale DB/JSON fields)
const OFFICIAL_CELPIP_SPEAKING_TIMINGS: Record<
  number,
  { selectSeconds?: number; prepSeconds: number; recordSeconds: number }
> = {
  1: { prepSeconds: 30, recordSeconds: 90 },
  2: { prepSeconds: 30, recordSeconds: 60 },
  3: { prepSeconds: 30, recordSeconds: 60 },
  4: { prepSeconds: 30, recordSeconds: 60 },
  5: { selectSeconds: 60, prepSeconds: 60, recordSeconds: 60 },
  6: { prepSeconds: 60, recordSeconds: 60 },
  7: { prepSeconds: 30, recordSeconds: 90 },
  8: { prepSeconds: 30, recordSeconds: 60 },
};

function getOfficialSpeakingTiming(taskNumber: number): {
  selectSeconds?: number;
  prepSeconds: number;
  recordSeconds: number;
} {
  return OFFICIAL_CELPIP_SPEAKING_TIMINGS[taskNumber] ?? { prepSeconds: 30, recordSeconds: 60 };
}

function formatSectionHeading(prefix: string, num: number, rawTitle?: string): string {
  const cleaned = String(rawTitle || "")
    .replace(/^(?:Speaking|Writing|Reading|Listening)\s+(?:Task|Part)\s+\d+\s*[:\-—]?\s*/i, "")
    .replace(/^(?:Task|Part)\s+\d+\s*[:\-—]?\s*/i, "")
    .trim();
  const base = `${prefix} ${num}`;
  if (!cleaned || cleaned.toLowerCase() === `task ${num}` || cleaned.toLowerCase() === `part ${num}`) return base;
  return `${base}: ${cleaned}`;
}


function formatSpeakingPrompt(taskNum: number, raw?: string): string {
  const text = String(raw || "");
  if (taskNum !== 6) return text;
  if (!/Choose\s+ONE\s*:/i.test(text) || !/\bEITHER\b/.test(text) || !/\bOR\b/.test(text)) return text;
  return text
    .replace(/\s*Choose\s+ONE\s*:\s*/i, "\nChoose ONE:\n")
    .replace(/\s*\bEITHER\b\s*:?\s*/, "EITHER\n")
    .replace(/\s*\bOR\b\s*:?\s*/, "\nOR\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}


function formatWritingTask2LeftPrompt(raw: string): string {
  let s = String(raw || "").replace(/\r\n/g, "\n").trim();
  // Remove duplicate instructions + word count + Option A/B from left pane
  s = s.replace(/\n*Choose the option that you prefer[\s\S]*$/i, "");
  s = s.replace(/\n*Option\s*A\s*:[\s\S]*$/i, "");
  s = s.replace(/\n*Option\s*B\s*:[\s\S]*$/i, "");
  s = s.replace(/\s*Write\s+(?:about\s+)?\d+\s*[-–]\s*\d+\s+words\.?/gi, "");
  s = s.trim();
  // Separate opening title ending in "Survey" from the scenario paragraph
  s = s.replace(/^([A-Z][^\n.!?]{3,60}\bSurvey)\s+(?!\n)/, "$1\n\n");
  // Also ensure a clean break after a leading colon/header line if present
  s = s.replace(/^([^\n]{5,70}:)\s+(?!\n)/, "$1\n\n");
  return s.trim();
}


function renderFormattedSpeakingPrompt(taskNumber: number, raw: string) {
  let s = String(raw || "").replace(/\r\n/g, "\n").trim();
  if (taskNumber === 7) {
    const qMatch = s.match(/^([\s\S]*?)\bQuestion\s*:\s*([\s\S]+)$/i);
    if (qMatch) {
      const headerLine = qMatch[1].trim() || "Answer the following question.";
      const questionBody = qMatch[2].trim();
      const bodyParas = questionBody
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean);
      return (
        <div className="space-y-3.5">
          <p className="font-bold text-[#0d5692]">{headerLine}</p>
          <div className="space-y-3.5 font-semibold text-[#111827]">
            {bodyParas.map((para, pIdx) => (
              <p key={pIdx} className="whitespace-pre-line">
                {pIdx === 0 && <strong className="font-extrabold text-[#000000]">Question: </strong>}
                {para}
              </p>
            ))}
          </div>
        </div>
      );
    }
    return (
      <div className="space-y-3.5">
        {s
          .split(/\n{2,}/)
          .map((p) => p.trim())
          .filter(Boolean)
          .map((para, pIdx) => (
            <p key={pIdx} className="whitespace-pre-line">
              {para}
            </p>
          ))}
      </div>
    );
  }
  if (taskNumber === 6) {
    // Split Choose ONE:, EITHER, Option 1, OR, Option 2 onto their exact official lines
    s = s.replace(/\s*(Choose\s+ONE\s*:)/gi, "\n$1\n");
    s = s.replace(/\s*:?\s*(EITHER)\b\s*/gi, "\n$1\n");
    s = s.replace(/\s+(OR)\b\s*/gi, "\n$1\n");
    s = s.replace(/\n{2,}/g, "\n").trim();
    const lines = s.split("\n").map((l) => l.trim()).filter(Boolean);
    return (
      <div className="space-y-2 text-[#111827]">
        {lines.map((line, idx) => {
          const isLabel = /^(Choose\s+ONE\s*:?|EITHER|OR)$/i.test(line);
          return (
            <p
              key={idx}
              className={
                isLabel
                  ? "font-normal text-[#1f2937]"
                  : "font-bold text-[#111827]"
              }
            >
              {line}
            </p>
          );
        })}
      </div>
    );
  }
  return (
    <div className="space-y-3.5">
      {s
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((para, pIdx) => (
          <p key={pIdx} className="whitespace-pre-line">
            {para}
          </p>
        ))}
    </div>
  );
}


function splitS5PromptParagraphs(raw: string): string[] {
  if (!raw) return [];
  return raw
    .replace(/\s+(Using the pictures and information below)/gi, "\n\n$1")
    .replace(/\s+(If you do not choose)/gi, "\n\n$1")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}
function inferS5CounterBadge(prompt: string, existing?: string): string {
  const ex = String(existing || "").trim();
  if (ex && /choice|suggestion|preference|pick/i.test(ex) && !/^option\s*[abc]$/i.test(ex)) return ex;
  const t = String(prompt || "").toLowerCase();
  if (/\b(wife|husband|spouse|partner)\b/.test(t)) return /\bwife\b/.test(t) ? "Your Wife's Choice" : /\bhusband\b/.test(t) ? "Your Husband's Choice" : "Your Partner's Choice";
  if (/\b(mom|mother)\b/.test(t)) return "Your Mother's Choice";
  if (/\b(dad|father)\b/.test(t)) return "Your Father's Choice";
  if (/\b(family|parents)\b/.test(t)) return "Your Family's Choice";
  if (/\b(boss|manager|supervisor)\b/.test(t)) return "Your Boss's Choice";
  if (/\b(colleague|coworker|co-worker)\b/.test(t)) return "Your Colleague's Choice";
  if (/\b(sister|brother|sibling)\b/.test(t)) return /\bsister\b/.test(t) ? "Your Sister's Choice" : "Your Brother's Choice";
  if (/\b(niece|nephew|son|daughter|child)\b/.test(t)) return "Their Choice";
  if (/\b(neighbor|neighbour)\b/.test(t)) return "Your Neighbour's Choice";
  if (/\bfriend\b/.test(t)) return "Your Friend's Choice";
  return "Alternative Choice";
}

export default function CelpipFullMockRunner({
  mock,
}: CelpipFullMockRunnerProps) {
  const router = useRouter();
  const { setPracticeMode, setExamMode } = usePlatform();

  // Full Mock Exams run STRICTLY in Official Exam Simulator mode (no Practice Mode)
  const isSimulation = true;
  // Admin-only QA Navigation (Previous / Next / Jump across all mock steps — hidden from regular students)
  const [ENABLE_ADMIN_QA_NAV, setEnableAdminQaNav] = useState(false);
  const isAdmin = ENABLE_ADMIN_QA_NAV;
  const modeParam: "simulator" = "simulator";

  useEffect(() => {
    setPracticeMode("simulator");
    setExamMode("simulation");
    let alive = true;
    checkIsAdmin()
      .then((res) => {
        if (alive) setEnableAdminQaNav(Boolean(res?.isAdmin));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [setPracticeMode, setExamMode]);

  // Build ordered official CELPIP timeline:
  // Intro -> [Skill Instructions -> (Mic Check for Speaking) -> Unscored Practice Task -> Scored Parts/Tasks] x 4 -> Score Report
  const steps: MockStep[] = useMemo(() => {
    const arr: MockStep[] = [{ kind: "intro" }];
    if (mock.listening.length > 0) {
      arr.push({ kind: "skill_instructions", skill: "listening" });
      arr.push({ kind: "practice_task", skill: "listening" });
      mock.listening.forEach((part, index) => {
        arr.push({
          kind: "part_instructions",
          skill: "listening",
          partNumber: part.part_number,
          questionCount: part.items.length,
          durationSeconds: part.duration_seconds || 480,
        });
        if (part.context_intro || part.image_url) {
          arr.push({ kind: "part_context", part });
        }
        arr.push({ kind: "listening", part, index });
      });
    }
    if (mock.reading.length > 0) {
      arr.push({ kind: "skill_instructions", skill: "reading" });
      arr.push({ kind: "practice_task", skill: "reading" });
      mock.reading.forEach((part, index) => {
        arr.push({ kind: "reading", part, index });
      });
    }
    if (mock.writing.length > 0) {
      arr.push({ kind: "skill_instructions", skill: "writing" });
      mock.writing.forEach((task, index) => arr.push({ kind: "writing", task, index }));
    }
    if (mock.speaking.length > 0) {
      arr.push({ kind: "skill_instructions", skill: "speaking" });
      arr.push({ kind: "mic_check" });
      arr.push({ kind: "practice_task", skill: "speaking" });
      mock.speaking.forEach((task, index) => {
        if (task.task_number === 5) {
          arr.push({ kind: "speaking_s5_instructions" });
        }
        arr.push({ kind: "speaking", task, index });
      });
    }
    arr.push({ kind: "report" });
    return arr;
  }, [mock]);

  const [stepIdx, setStepIdx] = useState<number>(0);
  const [savedCheckpoint, setSavedCheckpoint] = useState<MockInProgressCheckpoint | null>(null);
  const [practiceListeningChoice, setPracticeListeningChoice] = useState<number | undefined>(undefined);
  const [practiceListeningAudioDone, setPracticeListeningAudioDone] = useState<boolean>(false);
  const [practiceReadingChoice, setPracticeReadingChoice] = useState<number | undefined>(undefined);
  const [practiceSpeakingPhase, setPracticeSpeakingPhase] = useState<"prep" | "recording" | "done">("prep");
  const [practiceSpeakingSec, setPracticeSpeakingSec] = useState<number>(CELPIP_SPEAKING_PRACTICE_TASK.prepSeconds);

  useEffect(() => {
    setSavedCheckpoint(getCelpipMockCheckpoint(mock.slug));
  }, [mock.slug]);

  const currentStep = steps[stepIdx] || steps[0];

  // Persistent exam-wide state
  const [listeningAnswers, setListeningAnswers] = useState<Record<string, Record<string, number>>>({});
  const [listeningSegByPart, setListeningSegByPart] = useState<Record<string, number>>({});
  const [listeningSimSegDone, setListeningSimSegDone] = useState<Record<string, Record<number, boolean>>>({});
  const [listeningSimQPos, setListeningSimQPos] = useState<Record<string, number>>({});
  const [listeningSimQTimer, setListeningSimQTimer] = useState<number>(30);
  const [listeningQAudioDone, setListeningQAudioDone] = useState<Record<string, boolean>>({});
  const [listeningChecked, setListeningChecked] = useState<Record<string, boolean>>({});
  const [showListeningTranscript, setShowListeningTranscript] = useState(false);
  const [revealedQText, setRevealedQText] = useState<Record<string, boolean>>({});
  const [micCheckUrl, setMicCheckUrl] = useState<string | null>(null);
  const [isMicCheckRecording, setIsMicCheckRecording] = useState<boolean>(false);

  const [readingAnswers, setReadingAnswers] = useState<Record<string, Record<string, number>>>({});
  const [readingChecked, setReadingChecked] = useState<Record<string, boolean>>({});
  const [mobileReadingTab, setMobileReadingTab] = useState<"passage" | "questions">("passage");
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

  const [writingTexts, setWritingTexts] = useState<Record<string, string>>({});
  const [writingSurveyChoice, setWritingSurveyChoice] = useState<"A" | "B" | null>(null);
  const [aiWritingEval, setAiWritingEval] = useState<
    Record<
      string,
      {
        score: string;
        numericScore?: number | null;
        estimatedClb?: string;
        subScores?: MockSkillRubricItem[];
        feedback: string;
        strengths?: string[];
        improvements?: string[];
        loading?: boolean;
        error?: string;
      }
    >
  >({});
  const [isBatchEvalWriting, setIsBatchEvalWriting] = useState(false);

  // Speaking state
  const [speakingPhase, setSpeakingPhase] = useState<"select" | "prep" | "recording" | "done">("prep");
  const [speakingSecondsLeft, setSpeakingSecondsLeft] = useState<number>(30);
  const [isStepImageReady, setIsStepImageReady] = useState<boolean>(true);
  const [speakingRecordings, setSpeakingRecordings] = useState<
    Record<string, { url: string; blob?: Blob; durationSec: number }>
  >({});
  const [aiSpeakingEval, setAiSpeakingEval] = useState<
    Record<
      string,
      {
        score: string;
        numericScore?: number | null;
        estimatedClb?: string;
        transcript?: string;
        wpm?: number;
        pauseCount?: number;
        subScores?: MockSkillRubricItem[];
        feedback?: string;
        strengths?: string[];
        improvements?: string[];
        loading?: boolean;
        stage?: "transcribing" | "evaluating";
        error?: string;
      }
    >
  >({});
  const [isBatchEvalSpeaking, setIsBatchEvalSpeaking] = useState(false);
  const [isBatchEvalAll, setIsBatchEvalAll] = useState(false);
  const supabaseSubmissionIdRef = useRef<string | null>(null);
  const aiWritingEvalRef = useRef(aiWritingEval);
  aiWritingEvalRef.current = aiWritingEval;
  const aiSpeakingEvalRef = useRef(aiSpeakingEval);
  aiSpeakingEvalRef.current = aiSpeakingEval;
  const persistChainRef = useRef<Promise<void>>(Promise.resolve());
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "local_only" | "error">("idle");
  const [saveErrorMsg, setSaveErrorMsg] = useState<string | null>(null);
  const [s5SelectedChoice, setS5SelectedChoice] = useState<number | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordStartTsRef = useRef<number>(0);
  const recordingSessionIdRef = useRef<number>(0);
  const recordHardStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onRecorderStopCallbackRef = useRef<(() => void) | null>(null);
  const instructionAudioRef = useRef<HTMLAudioElement | null>(null);

  // Module step countdown timer (Listening, Reading, Writing)
  const [stepTimerLeft, setStepTimerLeft] = useState<number>(0);
  const [timerSyncedStepIdx, setTimerSyncedStepIdx] = useState<number>(-1);
  const [isTimerPaused, setIsTimerPaused] = useState<boolean>(false);
  const [showPracticeNavigator, setShowPracticeNavigator] = useState<boolean>(true);
  const [savedReportSlug, setSavedReportSlug] = useState<string | null>(null);
  const [showUnansweredModal, setShowUnansweredModal] = useState<boolean>(false);

  const stopActiveRecording = (sectionKey?: string, onStopped?: () => void) => {
    recordingSessionIdRef.current += 1;
    if (recordHardStopTimerRef.current) {
      clearTimeout(recordHardStopTimerRef.current);
      recordHardStopTimerRef.current = null;
    }
    const rec = mediaRecorderRef.current;
    let waitingForStopEvent = false;
    if (rec && rec.state !== "inactive") {
      if (onStopped) {
        onRecorderStopCallbackRef.current = onStopped;
        waitingForStopEvent = true;
      }
      try {
        rec.stop();
      } catch {
        waitingForStopEvent = false;
        onRecorderStopCallbackRef.current = null;
      }
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (sectionKey) {
      setSpeakingPhase("done");
    }
    if (onStopped && !waitingForStopEvent) {
      onStopped();
    }
  };

  // Reset per-step timers when stepIdx changes
  useEffect(() => {
    setShowListeningTranscript(false);
    setIsTimerPaused(false);
    setMobileReadingTab("passage");

    // Preload next 2 steps' images/audio in the background for instant transitions
    if (typeof window !== "undefined") {
      for (const nxt of [steps[stepIdx + 1], steps[stepIdx + 2]]) {
        if (!nxt) continue;
        const imgUrls: string[] = [];
        const audioUrls: string[] = [];
        if (nxt.kind === "part_context" && nxt.part.image_url) imgUrls.push(nxt.part.image_url);
        if (nxt.kind === "listening") {
          if (nxt.part.image_url) imgUrls.push(nxt.part.image_url);
          if (nxt.part.audio_url) audioUrls.push(nxt.part.audio_url);
          for (const seg of nxt.part.audio_segments || []) {
            if (seg.image_url) imgUrls.push(seg.image_url);
            if (seg.audio_url) audioUrls.push(seg.audio_url);
          }
        }
        if (nxt.kind === "reading" && nxt.part.image_url) imgUrls.push(nxt.part.image_url);
        if (nxt.kind === "speaking") {
          if (nxt.task.image_url) imgUrls.push(nxt.task.image_url);
          for (const opt of nxt.task.compare_options || []) {
            if (opt.image_url) imgUrls.push(opt.image_url);
          }
          if (nxt.task.compare_counter_option?.image_url) {
            imgUrls.push(nxt.task.compare_counter_option.image_url);
          }
        }
        for (const u of imgUrls) {
          try {
            const preloadImg = new window.Image();
            preloadImg.src = u;
          } catch {}
        }
        for (const u of audioUrls.slice(0, 2)) {
          try {
            const preloadAud = new window.Audio();
            preloadAud.preload = "metadata";
            preloadAud.src = u;
          } catch {}
        }
      }
    }

    const activeStep = steps[stepIdx];
    const hasSpeakingImage =
      activeStep?.kind === "speaking" &&
      Boolean(
        activeStep.task.image_url ||
          (activeStep.task.task_number === 5 && activeStep.task.compare_options?.[0]?.image_url)
      );
    let imgFallbackTimer: ReturnType<typeof setTimeout> | null = null;
    if (hasSpeakingImage) {
      setIsStepImageReady(false);
      imgFallbackTimer = setTimeout(() => setIsStepImageReady(true), 2500);
    } else {
      setIsStepImageReady(true);
    }

    if (
      currentStep.kind === "practice_task" &&
      (currentStep.skill === "reading" || currentStep.skill === "listening")
    ) {
      if (autoAdvanceTimerRef.current) {
        clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
      stopActiveRecording();
      if (currentStep.skill === "listening") {
        setPracticeListeningAudioDone(false);
        setStepTimerLeft(45);
      } else {
        setStepTimerLeft(60);
      }
      setTimerSyncedStepIdx(stepIdx);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }

    setMicError(null);
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    stopActiveRecording();

    const s = steps[stepIdx];
    if (!s) return;
    if (s.kind === "listening" || s.kind === "reading") {
      const defaultDur =
        s.kind === "listening"
          ? s.part.part_number === 4
            ? 180
            : s.part.part_number === 5
            ? 300
            : s.part.part_number === 6
            ? 240
            : s.part.duration_seconds || 480
          : s.part.duration_seconds || 600;
      setStepTimerLeft(defaultDur);
      setTimerSyncedStepIdx(stepIdx);
      if (s.kind === "listening") {
        setListeningSimQTimer(30);
      }
    } else if (s.kind === "writing") {
      setStepTimerLeft(s.task.duration_seconds || 1560);
      setTimerSyncedStepIdx(stepIdx);
    } else if (s.kind === "practice_task" && s.skill === "speaking") {
      setTimerSyncedStepIdx(-1);
      setPracticeSpeakingPhase("prep");
      setPracticeSpeakingSec(CELPIP_SPEAKING_PRACTICE_TASK.prepSeconds);
    } else if (s.kind === "speaking") {
      setTimerSyncedStepIdx(-1);
      const timing = getOfficialSpeakingTiming(s.task.task_number);
      const hasS5Cards =
        s.task.task_number === 5 &&
        Array.isArray(s.task.compare_options) &&
        s.task.compare_options.length >= 2;
      if (hasS5Cards) {
        setSpeakingPhase("select");
        setSpeakingSecondsLeft(timing.selectSeconds ?? 60);
      } else {
        setSpeakingPhase("prep");
        setSpeakingSecondsLeft(timing.prepSeconds);
      }
    }

    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    return () => {
      if (imgFallbackTimer) clearTimeout(imgFallbackTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepIdx]);

  // Countdown effect for Practice Tasks (Listening after audio / Reading) & Scored Listening (L4-L6 after media) / Reading (R1-R4) / Writing (W1-W2)
  // Guarded by timerSyncedStepIdx so entering a new step NEVER auto-skips, and NEVER ticks while media plays!
  useEffect(() => {
    const isTimedPracticeTask =
      currentStep.kind === "practice_task" &&
      (currentStep.skill === "listening" || currentStep.skill === "reading");
    if (
      !isTimedPracticeTask &&
      currentStep.kind !== "listening" &&
      currentStep.kind !== "reading" &&
      currentStep.kind !== "writing"
    ) {
      return;
    }
    if (timerSyncedStepIdx !== stepIdx) return;
    if (!isSimulation && isTimerPaused) return;

    if (currentStep.kind === "practice_task" && currentStep.skill === "listening") {
      if (!practiceListeningAudioDone) return;
    }

    if (currentStep.kind === "listening") {
      const part = currentStep.part;
      // L1-L3 use per-question listeningSimQTimer, never section stepTimerLeft
      if (part.part_number <= 3) return;
      const segments = part.audio_segments || [];
      const activeSegIdx = listeningSegByPart[part.section] ?? 0;
      const currentSeg = segments.length > 1 ? segments[activeSegIdx] || segments[0] : segments[0];
      const activeAudioUrl = (segments.length > 1 ? currentSeg?.audio_url : part.audio_url) || part.audio_url || "";
      const hasMedia = Boolean(part.video_url || activeAudioUrl);
      const segDone = !hasMedia || Boolean(listeningSimSegDone[part.section]?.[activeSegIdx]);
      if (!segDone) return;
    }

    if (stepTimerLeft <= 0) {
      if ((isSimulation || isTimedPracticeTask) && stepIdx < steps.length - 1) {
        proceedNextStep();
      }
      return;
    }
    const id = setInterval(() => {
      setStepTimerLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [
    currentStep,
    isSimulation,
    isTimerPaused,
    stepTimerLeft,
    stepIdx,
    timerSyncedStepIdx,
    steps.length,
    listeningSegByPart,
    listeningSimSegDone,
    practiceListeningAudioDone,
  ]);

  // Speaking prep / select / recording countdown
  
  // celpip-mock-mic-unmount-cleanup: Always release microphone when leaving full mock runner
  useEffect(() => {
    return () => {
      recordingSessionIdRef.current += 1;
      if (recordHardStopTimerRef.current) {
        clearTimeout(recordHardStopTimerRef.current);
        recordHardStopTimerRef.current = null;
      }
      if (autoAdvanceTimerRef.current) {
        clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
      onRecorderStopCallbackRef.current = null;
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
          mediaRecorderRef.current.stop();
        }
      } catch {}
      try {
        mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      } catch {}
      mediaStreamRef.current = null;
      mediaRecorderRef.current = null;
      try {
        instructionAudioRef.current?.pause();
      } catch {}
    };
  }, []);

  const startSpeakingRecording = async (task: MockSpeakingTask) => {
    const { recordSeconds } = getOfficialSpeakingTiming(task.task_number);
    const sessionId = ++recordingSessionIdRef.current;
    if (recordHardStopTimerRef.current) {
      clearTimeout(recordHardStopTimerRef.current);
      recordHardStopTimerRef.current = null;
    }
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }

    setMicError(null);
    setSpeakingPhase("recording");
    setSpeakingSecondsLeft(recordSeconds);
    recordStartTsRef.current = Date.now();
    recordedChunksRef.current = [];

    // Hard-cap safety timer so recording can NEVER exceed official Paragon seconds even if tab throttles setInterval
    recordHardStopTimerRef.current = setTimeout(() => {
      if (recordingSessionIdRef.current === sessionId) {
        setSpeakingSecondsLeft(0);
      }
    }, recordSeconds * 1000 + 250);

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMicError("مرورگر از ضبط صدا پشتیبانی نمی‌کند (تایمر بدون ضبط ادامه می‌یابد).");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Abort & release stream if user navigated away or session changed while awaiting mic permission
      if (recordingSessionIdRef.current !== sessionId) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: "audio/webm" });
        const url = URL.createObjectURL(blob);
        const dur = Math.min(
          recordSeconds,
          Math.max(1, Math.round((Date.now() - recordStartTsRef.current) / 1000))
        );
        setSpeakingRecordings((prev) => ({
          ...prev,
          [task.section]: { url, blob, durationSec: dur },
        }));
        const cb = onRecorderStopCallbackRef.current;
        onRecorderStopCallbackRef.current = null;
        if (cb) cb();
      };
      recorder.start();
    } catch {
      setMicError("دسترسی میکروفون داده نشد؛ می‌توانید پاسخ را شفاهی تمرین کنید.");
    }
  };

  useEffect(() => {
    if (currentStep.kind !== "speaking") return;
    if (!isSimulation && isTimerPaused) return;
    if (speakingPhase === "done") return;
    if ((speakingPhase === "prep" || speakingPhase === "select") && !isStepImageReady) return;

    if (speakingSecondsLeft <= 0) {
      const timing = getOfficialSpeakingTiming(currentStep.task.task_number);
      if (speakingPhase === "select") {
        setS5SelectedChoice((prev) => (prev === null ? 0 : prev));
        setSpeakingPhase("prep");
        setSpeakingSecondsLeft(timing.prepSeconds);
      } else if (speakingPhase === "prep") {
        startSpeakingRecording(currentStep.task);
      } else if (speakingPhase === "recording") {
        const targetStepIdx = stepIdx;
        let advanced = false;
        const advanceOnce = () => {
          if (advanced) return;
          advanced = true;
          if (autoAdvanceTimerRef.current) {
            clearTimeout(autoAdvanceTimerRef.current);
            autoAdvanceTimerRef.current = null;
          }
          if (isSimulation && targetStepIdx < steps.length - 1) {
            setStepIdx((cur) => (cur === targetStepIdx ? Math.min(steps.length - 1, cur + 1) : cur));
          }
        };
        stopActiveRecording(currentStep.task.section, () => {
          // Small tick so React flushes speakingRecordings before moving to next step / report
          autoAdvanceTimerRef.current = setTimeout(advanceOnce, 120);
        });
        // Fallback auto-advance in case MediaRecorder never started (e.g. mic permission denied)
        if (!autoAdvanceTimerRef.current) {
          autoAdvanceTimerRef.current = setTimeout(advanceOnce, 450);
        }
      }
      return;
    }

    const id = setInterval(() => {
      setSpeakingSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStep, speakingPhase, speakingSecondsLeft, isSimulation, isTimerPaused, isStepImageReady]);

  // Score calculation & auto-save when reaching final report
  const scoreSummary = useMemo(() => {
    let lCorrect = 0;
    let lTotal = 0;
    for (const part of mock.listening) {
      const ansMap = listeningAnswers[part.section] || {};
      for (const item of part.items) {
        lTotal++;
        if (ansMap[item.id] === item.correct_index) lCorrect++;
      }
    }

    let rCorrect = 0;
    let rTotal = 0;
    for (const part of mock.reading) {
      const ansMap = readingAnswers[part.section] || {};
      for (const item of part.items) {
        if (item.correct_index === null) continue;
        rTotal++;
        if (ansMap[item.id] === item.correct_index) rCorrect++;
      }
    }

    const lEst = celpipListeningRawToClb(lCorrect, lTotal || 38);
    const rEst = celpipReadingRawToClb(rCorrect, rTotal || 38);
    const lClb = lEst.numericBand;
    const rClb = rEst.numericBand;
    const avgClb = Math.round(((lClb + rClb) / 2) * 10) / 10;

    const w1Words = (writingTexts["celpip_w_task1"] || "").trim().split(/\s+/).filter(Boolean).length;
    const w2Words = (writingTexts["celpip_w_task2"] || "").trim().split(/\s+/).filter(Boolean).length;
    const sRecorded = mock.speaking.filter((t) => Boolean(speakingRecordings[t.section])).length;

    const writingAvg = computeCelpipWritingAverage({
      w1: aiWritingEval["celpip_w_task1"]?.numericScore ?? null,
      w2: aiWritingEval["celpip_w_task2"]?.numericScore ?? null,
    });
    const speakingAvg = computeCelpipSpeakingAverage(
      mock.speaking.map((t) => aiSpeakingEval[t.section]?.numericScore ?? null),
      mock.speaking.length
    );
    const overallSummary = computeCelpipOverallClb({
      listening: lClb,
      reading: rClb,
      writing: writingAvg.clb,
      speaking: speakingAvg.clb,
    });

    return {
      lCorrect,
      lTotal,
      lClb,
      lEst,
      rCorrect,
      rTotal,
      rClb,
      rEst,
      avgClb,
      w1Words,
      w2Words,
      writingAvg,
      sRecorded,
      sTotal: mock.speaking.length,
      speakingAvg,
      overallSummary,
    };
  }, [mock, listeningAnswers, readingAnswers, writingTexts, speakingRecordings, aiWritingEval, aiSpeakingEval]);

  const scoreSummaryRef = useRef(scoreSummary);
  scoreSummaryRef.current = scoreSummary;

  const buildMockAttemptPayload = (
    wEvalOverride?: typeof aiWritingEval,
    sEvalOverride?: typeof aiSpeakingEval
  ): MockAttemptRecord => {
    const summary = scoreSummaryRef.current;
    const wMap = wEvalOverride ?? aiWritingEvalRef.current;
    const sMap = sEvalOverride ?? aiSpeakingEvalRef.current;

    const toWritingScore = (key: string): MockWritingTaskScore | null => {
      const e = wMap[key];
      if (!e || typeof e.numericScore !== "number") return null;
      return {
        overall_score: e.numericScore,
        estimated_clb: `CLB ${e.numericScore}`,
        sub_scores: e.subScores,
        feedback: e.feedback,
        strengths: e.strengths,
        improvements: e.improvements,
      };
    };

    const speakingScores: Record<string, MockSpeakingTaskScore> = {};
    const speakingNums: Array<number | null> = [];
    for (const st of mock.speaking) {
      const e = sMap[st.section];
      if (e && typeof e.numericScore === "number") {
        speakingNums.push(e.numericScore);
        speakingScores[st.section] = {
          overall_score: e.numericScore,
          estimated_clb: `CLB ${e.numericScore}`,
          transcript: e.transcript,
          wpm: e.wpm,
          pause_count: e.pauseCount,
          sub_scores: e.subScores,
          feedback: e.feedback,
          strengths: e.strengths,
          improvements: e.improvements,
        };
      } else {
        speakingNums.push(null);
      }
    }

    const w1Score = toWritingScore("celpip_w_task1");
    const w2Score = toWritingScore("celpip_w_task2");
    const wAvg = computeCelpipWritingAverage({
      w1: w1Score?.overall_score ?? null,
      w2: w2Score?.overall_score ?? null,
    });
    const sAvg = computeCelpipSpeakingAverage(speakingNums, mock.speaking.length);
    const overall = computeCelpipOverallClb({
      listening: summary.lClb,
      reading: summary.rClb,
      writing: wAvg.clb,
      speaking: sAvg.clb,
    });

    return {
      slug: mock.slug,
      completed_at: new Date().toISOString(),
      mode: "simulator",
      listening_correct: summary.lCorrect,
      listening_total: summary.lTotal,
      listening_clb: summary.lClb,
      reading_correct: summary.rCorrect,
      reading_total: summary.rTotal,
      reading_clb: summary.rClb,
      writing_words: [summary.w1Words, summary.w2Words],
      writing_clb: wAvg.clb,
      writing_scores: w1Score || w2Score ? { w1: w1Score, w2: w2Score } : undefined,
      speaking_recorded: summary.sRecorded,
      speaking_total: summary.sTotal,
      speaking_clb: sAvg.clb,
      speaking_scores: Object.keys(speakingScores).length > 0 ? speakingScores : undefined,
      average_objective_clb: summary.avgClb,
      overall_clb: overall.overallClb,
      lowest_clb: overall.lowestClb,
      lowest_skill: overall.lowestSkill,
      supabase_submission_id: supabaseSubmissionIdRef.current,
    };
  };

  const persistMockProgress = (
    wEvalOverride?: typeof aiWritingEval,
    sEvalOverride?: typeof aiSpeakingEval
  ): Promise<void> => {
    const payload = buildMockAttemptPayload(wEvalOverride, sEvalOverride);
    if (isEmptyZeroMockAttempt(payload)) {
      return Promise.resolve();
    }
    saveCelpipMockAttempt(mock.slug, payload);
    setSaveStatus("saving");
    setSaveErrorMsg(null);

    const nextChain = persistChainRef.current.then(async () => {
      try {
        const res = await persistCelpipMockAttemptToSupabase(
          payload,
          mock.title,
          supabaseSubmissionIdRef.current
        );
        if (res.skippedEmpty) return;
        if (res.guest) {
          setSaveStatus("local_only");
          return;
        }
        if (res.ok) {
          if (res.submissionId && res.submissionId !== supabaseSubmissionIdRef.current) {
            supabaseSubmissionIdRef.current = res.submissionId;
            saveCelpipMockAttempt(mock.slug, {
              ...payload,
              supabase_submission_id: res.submissionId,
            });
          }
          setSaveStatus("saved");
          setSaveErrorMsg(null);
        } else {
          console.error("[CELPIP Mock] Failed to persist report to Supabase:", res.error);
          setSaveStatus("error");
          setSaveErrorMsg(res.error || "خطا در ذخیره در حساب کاربری");
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error("[CELPIP Mock] Unexpected error persisting report:", err);
        setSaveStatus("error");
        setSaveErrorMsg(msg);
      }
    });

    persistChainRef.current = nextChain;
    return nextChain;
  };

  useEffect(() => {
    if (currentStep.kind === "report" && savedReportSlug !== mock.slug) {
      setSavedReportSlug(mock.slug);
      clearCelpipMockCheckpoint(mock.slug);
      setSavedCheckpoint(null);
      persistMockProgress();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStep.kind, savedReportSlug, mock.slug]);

  // Auto-save in-progress checkpoint (NEVER scores incomplete mocks!)
  useEffect(() => {
    if (stepIdx <= 0 || currentStep.kind === "intro" || currentStep.kind === "report") {
      return;
    }
    const stepLabel =
      currentStep.kind === "skill_instructions"
        ? `${currentStep.skill.toUpperCase()} Instructions`
        : currentStep.kind === "part_instructions"
        ? `${currentStep.skill.toUpperCase()} Part ${currentStep.partNumber} Instructions`
        : currentStep.kind === "part_context"
        ? `LISTENING Part ${currentStep.part.part_number} Context`
        : currentStep.kind === "practice_task"
        ? `${currentStep.skill.toUpperCase()} Practice Task`
        : currentStep.kind === "listening"
        ? `Listening Part ${currentStep.part.part_number}`
        : currentStep.kind === "reading"
        ? `Reading Part ${currentStep.part.part_number}`
        : currentStep.kind === "writing"
        ? `Writing Task ${currentStep.task.task_number}`
        : currentStep.kind === "mic_check"
        ? "Speaking Mic Check"
        : currentStep.kind === "speaking" ? `Speaking Task ${currentStep.task.task_number}` : "Speaking Task 5 Instructions";

    saveCelpipMockCheckpoint(mock.slug, {
      slug: mock.slug,
      stepIdx,
      stepLabel,
      stepTimerLeft,
      listeningAnswers,
      readingAnswers,
      writingTexts,
      writingSurveyChoice,
      savedAt: new Date().toISOString(),
    });
  }, [
    mock.slug,
    stepIdx,
    currentStep,
    listeningAnswers,
    readingAnswers,
    writingTexts,
    writingSurveyChoice,
    // intentionally omit stepTimerLeft from deps to avoid writing every second
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ]);

  // Speaking Practice Task countdown
  useEffect(() => {
    if (currentStep.kind !== "practice_task" || currentStep.skill !== "speaking") return;
    if (practiceSpeakingPhase === "done") return;
    if (practiceSpeakingSec <= 0) {
      if (practiceSpeakingPhase === "prep") {
        setPracticeSpeakingPhase("recording");
        setPracticeSpeakingSec(CELPIP_SPEAKING_PRACTICE_TASK.recordSeconds);
      } else {
        setPracticeSpeakingPhase("done");
      }
      return;
    }
    const id = setInterval(() => {
      setPracticeSpeakingSec((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [currentStep, practiceSpeakingPhase, practiceSpeakingSec]);

  const handleResumeFromCheckpoint = () => {
    if (!savedCheckpoint) return;
    setListeningAnswers(savedCheckpoint.listeningAnswers || {});
    setReadingAnswers(savedCheckpoint.readingAnswers || {});
    setWritingTexts(savedCheckpoint.writingTexts || {});
    setWritingSurveyChoice(savedCheckpoint.writingSurveyChoice ?? null);
    const safeIdx = Math.min(Math.max(1, savedCheckpoint.stepIdx), steps.length - 2);
    setStepIdx(safeIdx);
  };

  const handleSaveAndExit = () => {
    stopActiveRecording();
    if (stepIdx > 0 && currentStep.kind !== "intro" && currentStep.kind !== "report") {
      const stepLabel =
        currentStep.kind === "skill_instructions"
          ? `${currentStep.skill.toUpperCase()} Instructions`
          : currentStep.kind === "part_instructions"
          ? `${currentStep.skill.toUpperCase()} Part ${currentStep.partNumber} Instructions`
          : currentStep.kind === "part_context"
          ? `LISTENING Part ${currentStep.part.part_number} Context`
          : currentStep.kind === "practice_task"
          ? `${currentStep.skill.toUpperCase()} Practice Task`
          : currentStep.kind === "listening"
          ? `Listening Part ${currentStep.part.part_number}`
          : currentStep.kind === "reading"
          ? `Reading Part ${currentStep.part.part_number}`
          : currentStep.kind === "writing"
          ? `Writing Task ${currentStep.task.task_number}`
          : currentStep.kind === "mic_check"
          ? "Speaking Mic Check"
          : currentStep.kind === "speaking" ? `Speaking Task ${currentStep.task.task_number}` : "Speaking Task 5 Instructions";

      saveCelpipMockCheckpoint(mock.slug, {
        slug: mock.slug,
        stepIdx,
        stepLabel,
        stepTimerLeft,
        listeningAnswers,
        readingAnswers,
        writingTexts,
        writingSurveyChoice,
        savedAt: new Date().toISOString(),
      });
    }
    router.push("/practice/celpip/mocks");
  };

  const handleStartFresh = () => {
    clearCelpipMockCheckpoint(mock.slug);
    setSavedCheckpoint(null);
    setListeningAnswers({});
    setReadingAnswers({});
    setWritingTexts({});
    setWritingSurveyChoice(null);
    setS5SelectedChoice(null);
    setStepIdx(1);
  };

  const getAuthContextForAi = async (): Promise<{ headers: Record<string, string>; userId?: string }> => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    try {
      const { getSupabaseClient } = await import("@/lib/supabase");
      const sb = getSupabaseClient();
      if (sb) {
        const { data: { session } } = await sb.auth.getSession();
        if (session?.access_token) {
          headers.Authorization = `Bearer ${session.access_token}`;
        }
        return { headers, userId: session?.user?.id };
      }
    } catch {}
    return { headers };
  };

  const handleEvaluateWritingInReport = async (task: MockWritingTask) => {
    const text = (writingTexts[task.section] || "").trim();
    if (text.split(/\s+/).filter(Boolean).length < 10) {
      const msg = "حداقل ۱۰ کلمه نوشته شده باشد تا ارزیابی AI انجام شود.";
      setAiWritingEval((prev) => ({
        ...prev,
        [task.section]: { score: "—", feedback: msg, error: msg, loading: false },
      }));
      return;
    }
    setAiWritingEval((prev) => ({
      ...prev,
      [task.section]: { score: "...", feedback: "", loading: true },
    }));
    try {
      const { headers, userId } = await getAuthContextForAi();
      const res = await fetch("/api/ai/evaluate-writing", {
        method: "POST",
        headers,
        body: JSON.stringify({
          exam: "celpip",
          question_id: `${mock.slug}_${task.section}`,
          task_id: String(task.task_number),
          task_type: `CELPIP Writing ${task.title}`,
          prompt_text: task.prompt_text,
          user_response: text,
          sample_answer: task.sample_answer,
          user_id: userId,
        }),
      });
      const rawText = await res.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = { error: `HTTP ${res.status}`, detail: rawText.slice(0, 160) };
      }
      if (!res.ok) {
        const baseMsg = data?.message || data?.error || `خطا در ارزیابی رایتینگ (HTTP ${res.status})`;
        const detail = data?.detail ? ` — ${data.detail}` : "";
        throw new Error(`${baseMsg}${detail}`);
      }
      const rawNum = Number(data.overall_score);
      const numericScore = Number.isFinite(rawNum) && rawNum > 0 ? Math.max(1, Math.min(12, Math.round(rawNum))) : null;
      const subScores: MockSkillRubricItem[] = Array.isArray(data.sub_scores)
        ? data.sub_scores.map((s: any) => ({
            criterion: String(s?.criterion || ""),
            score: Number(s?.score || 0),
            max_score: Number(s?.max_score || 12),
            feedback: String(s?.feedback || ""),
          }))
        : [];
      const strengths = Array.isArray(data.strengths) ? data.strengths.map(String).filter(Boolean) : [];
      const improvements = Array.isArray(data.weaknesses) ? data.weaknesses.map(String).filter(Boolean) : [];
      const nextEntry = {
        score: numericScore ? `CLB ${numericScore} / 12` : `CLB ${data.overall_score ?? "-"} / 12`,
        numericScore,
        estimatedClb: numericScore ? `CLB ${numericScore}` : undefined,
        subScores,
        feedback: strengths[0] || "ارزیابی کامل ثبت شد.",
        strengths,
        improvements,
        loading: false,
      };
      const nextWritingMap = { ...aiWritingEvalRef.current, [task.section]: nextEntry };
      aiWritingEvalRef.current = nextWritingMap;
      setAiWritingEval(nextWritingMap);
      await persistMockProgress(nextWritingMap, aiSpeakingEvalRef.current);
    } catch (err: any) {
      setAiWritingEval((prev) => ({
        ...prev,
        [task.section]: {
          score: "خطا",
          feedback: err?.message || "خطا در ارتباط با سرور AI",
          error: err?.message || "خطا در ارتباط با سرور AI",
          loading: false,
        },
      }));
    }
  };

  const handleEvaluateAllWritingInReport = async () => {
    if (isBatchEvalWriting) return;
    setIsBatchEvalWriting(true);
    try {
      for (const wt of mock.writing) {
        await handleEvaluateWritingInReport(wt);
      }
    } finally {
      setIsBatchEvalWriting(false);
    }
  };

  const handleEvaluateSpeakingTaskInReport = async (task: MockSpeakingTask) => {
    const rec = speakingRecordings[task.section];
    if (!rec) {
      setAiSpeakingEval((prev) => ({
        ...prev,
        [task.section]: {
          score: "—",
          error: "فایل صوتی برای این تسک ضبط نشده است.",
          loading: false,
        },
      }));
      return;
    }

    setAiSpeakingEval((prev) => ({
      ...prev,
      [task.section]: { score: "...", loading: true, stage: "transcribing" },
    }));

    try {
      const fetchJsonWithTransientRetry = async (
        url: string,
        initFactory: () => RequestInit
      ): Promise<{ res: Response; data: any }> => {
        const RETRY_DELAYS_MS = [1500, 3000];
        let lastErr: unknown = null;
        for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
          try {
            const res = await fetch(url, initFactory());
            const raw = await res.text();
            let parsed: any = {};
            try {
              parsed = raw ? JSON.parse(raw) : {};
            } catch {
              parsed = { error: `HTTP ${res.status}`, detail: raw.slice(0, 160) };
            }

            if (res.ok) return { res, data: parsed };

            const errCode = String(parsed?.error || "").toUpperCase();
            const errMsg = String(parsed?.message || parsed?.error || "");
            const isUserQuotaExhausted =
              res.status === 429 &&
              (errCode === "QUOTA_EXCEEDED" ||
                errCode === "RATE_LIMIT_EXCEEDED" ||
                errMsg.includes("سهمیه") ||
                errMsg.includes("سقف"));

            // Never retry real user-quota 429 responses
            if (isUserQuotaExhausted) {
              return { res, data: parsed };
            }

            const isTransient = res.status === 503 || res.status === 429;
            if (isTransient && attempt < RETRY_DELAYS_MS.length) {
              await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
              continue;
            }
            return { res, data: parsed };
          } catch (netErr) {
            lastErr = netErr;
            if (attempt < RETRY_DELAYS_MS.length) {
              await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
              continue;
            }
            throw lastErr;
          }
        }
        throw lastErr || new Error("Request failed");
      };

      const { headers, userId } = await getAuthContextForAi();
      const transcribeHeaders: Record<string, string> = {};
      if (headers.Authorization) {
        transcribeHeaders.Authorization = headers.Authorization;
      }

      const audioBlob: Blob = rec.blob ?? (await fetch(rec.url).then((r) => r.blob()));
      const { res: trRes, data: trData } = await fetchJsonWithTransientRetry(
        "/api/ai/transcribe-audio",
        () => {
          const fd = new FormData();
          fd.append("file", audioBlob, `${task.section}.webm`);
          fd.append("duration", String(rec.durationSec || 1));
          fd.append("language", "en");
          return { method: "POST", headers: transcribeHeaders, body: fd };
        }
      );
      if (!trRes.ok) {
        throw new Error(trData?.message || trData?.error || `خطا در پیاده‌سازی متن صوتی (HTTP ${trRes.status})`);
      }
      const transcript = String(trData?.transcript || "").trim();
      if (transcript.split(/\s+/).filter(Boolean).length < 5) {
        throw new Error("متن قابل تشخیص کافی در فایل صوتی یافت نشد (حداقل ۵ کلمه صحبت کنید).");
      }

      setAiSpeakingEval((prev) => ({
        ...prev,
        [task.section]: {
          ...(prev[task.section] || { score: "..." }),
          transcript,
          wpm: Number(trData?.wpm || 0),
          pauseCount: Number(trData?.pause_count || 0),
          loading: true,
          stage: "evaluating",
        },
      }));

      const officialTiming = getOfficialSpeakingTiming(task.task_number);
      const evalBody = JSON.stringify({
        exam: "celpip",
        question_id: `${mock.slug}_${task.section}`,
        task_id: String(task.task_number),
        task_type: `CELPIP Speaking ${task.title}`,
        prompt_text: task.prompt_text,
        transcript,
        wpm: Number(trData?.wpm || 0),
        pause_count: Number(trData?.pause_count || 0),
        recorded_seconds: rec.durationSec || Number(trData?.duration || 30),
        target_duration_seconds: officialTiming.recordSeconds,
        is_visual_task: [3, 4, 5, 8].includes(task.task_number),
        user_id: userId,
      });
      const { res: evalRes, data: evalData } = await fetchJsonWithTransientRetry(
        "/api/ai/evaluate-speaking",
        () => ({
          method: "POST",
          headers,
          body: evalBody,
        })
      );
      if (!evalRes.ok) {
        const baseMsg = evalData?.message || evalData?.error || `خطا در ارزیابی اسپیکینگ (HTTP ${evalRes.status})`;
        const detail = evalData?.detail ? ` — ${evalData.detail}` : "";
        throw new Error(`${baseMsg}${detail}`);
      }

      const rawNum = Number(evalData.overall_score);
      const numericScore =
        Number.isFinite(rawNum) && rawNum > 0
          ? Math.max(1, Math.min(12, Math.round(rawNum)))
          : null;
      const subScores: MockSkillRubricItem[] = Array.isArray(evalData.sub_scores)
        ? evalData.sub_scores.map((s: any) => ({
            criterion: String(s?.criterion || ""),
            score: Number(s?.score || 0),
            max_score: Number(s?.max_score || 12),
            feedback: String(s?.feedback || ""),
          }))
        : [];
      const strengths = Array.isArray(evalData.strengths)
        ? evalData.strengths.map(String).filter(Boolean)
        : [];
      const improvements = Array.isArray(evalData.areas_for_improvement)
        ? evalData.areas_for_improvement.map(String).filter(Boolean)
        : [];

      const nextEntry = {
        score: numericScore ? `CLB ${numericScore} / 12` : `CLB ${evalData.overall_score ?? "-"} / 12`,
        numericScore,
        estimatedClb: numericScore ? `CLB ${numericScore}` : undefined,
        transcript,
        wpm: Number(trData?.wpm || 0),
        pauseCount: Number(trData?.pause_count || 0),
        subScores,
        feedback: strengths[0] || "ارزیابی اسپیکینگ ثبت شد.",
        strengths,
        improvements,
        loading: false,
      };
      const nextSpeakingMap = { ...aiSpeakingEvalRef.current, [task.section]: nextEntry };
      aiSpeakingEvalRef.current = nextSpeakingMap;
      setAiSpeakingEval(nextSpeakingMap);
      await persistMockProgress(aiWritingEvalRef.current, nextSpeakingMap);
    } catch (err: any) {
      setAiSpeakingEval((prev) => ({
        ...prev,
        [task.section]: {
          ...(prev[task.section] || {}),
          score: "خطا",
          error: err?.message || "خطا در ارزیابی اسپیکینگ",
          loading: false,
        },
      }));
    }
  };

  const handleEvaluateAllSpeakingInReport = async () => {
    if (isBatchEvalSpeaking) return;
    setIsBatchEvalSpeaking(true);
    try {
      for (const st of mock.speaking) {
        if (!speakingRecordings[st.section]) continue;
        if (typeof aiSpeakingEvalRef.current[st.section]?.numericScore === "number") continue;
        await handleEvaluateSpeakingTaskInReport(st);
      }
    } finally {
      setIsBatchEvalSpeaking(false);
    }
  };

  const handleEvaluateFullReportWithAi = async () => {
    if (isBatchEvalAll || isBatchEvalWriting || isBatchEvalSpeaking) return;
    setIsBatchEvalAll(true);
    setIsBatchEvalWriting(true);
    setIsBatchEvalSpeaking(true);
    try {
      for (const wt of mock.writing) {
        if (typeof aiWritingEvalRef.current[wt.section]?.numericScore === "number") continue;
        await handleEvaluateWritingInReport(wt);
      }
      setIsBatchEvalWriting(false);
      for (const st of mock.speaking) {
        if (!speakingRecordings[st.section]) continue;
        if (typeof aiSpeakingEvalRef.current[st.section]?.numericScore === "number") continue;
        await handleEvaluateSpeakingTaskInReport(st);
      }
    } finally {
      setIsBatchEvalWriting(false);
      setIsBatchEvalSpeaking(false);
      setIsBatchEvalAll(false);
    }
  };

  const handlePrevStep = () => {
    stopActiveRecording();
    if (currentStep.kind === "listening") {
      const part = currentStep.part;
      const segments = part.audio_segments || [];
      const hasMultiSeg = segments.length > 1;
      const activeSegIdx = listeningSegByPart[part.section] ?? 0;
      const segDone = Boolean(listeningSimSegDone[part.section]?.[activeSegIdx]);
      const qPos = listeningSimQPos[part.section] ?? 0;
      if (segDone) {
        if (part.part_number <= 3 && qPos > 0) {
          setListeningSimQPos((prev) => ({ ...prev, [part.section]: qPos - 1 }));
          setListeningSimQTimer(30);
          return;
        }
        setListeningSimSegDone((prev) => ({
          ...prev,
          [part.section]: { ...(prev[part.section] || {}), [activeSegIdx]: false },
        }));
        return;
      }
      if (hasMultiSeg && activeSegIdx > 0) {
        setListeningSegByPart((prev) => ({ ...prev, [part.section]: activeSegIdx - 1 }));
        setListeningSimQPos((prev) => ({ ...prev, [part.section]: 0 }));
        return;
      }
    }
    if (stepIdx > 0) {
      setStepIdx((i) => i - 1);
    }
  };

  const proceedNextStep = () => {
    stopActiveRecording();
    setShowUnansweredModal(false);
    if (currentStep.kind === "speaking" && speakingPhase === "select") {
      const timing = getOfficialSpeakingTiming(currentStep.task.task_number);
      setS5SelectedChoice((prev) => (prev === null ? 0 : prev));
      setSpeakingPhase("prep");
      setSpeakingSecondsLeft(timing.prepSeconds);
      return;
    }
    if (currentStep.kind === "listening") {
      const part = currentStep.part;
      const segments = part.audio_segments || [];
      const hasMultiSeg = segments.length > 1;
      const activeSegIdx = listeningSegByPart[part.section] ?? 0;
      const currentSeg = hasMultiSeg ? segments[activeSegIdx] || segments[0] : segments[0];
      const activeAudioUrl = (hasMultiSeg ? currentSeg?.audio_url : part.audio_url) || part.audio_url || "";
      const hasMedia = Boolean(part.video_url || activeAudioUrl);
      const segDone = !hasMedia || Boolean(listeningSimSegDone[part.section]?.[activeSegIdx]);

      if (!segDone) {
        setListeningSimSegDone((prev) => ({
          ...prev,
          [part.section]: { ...(prev[part.section] || {}), [activeSegIdx]: true },
        }));
        setListeningSimQPos((prev) => ({ ...prev, [part.section]: 0 }));
        setListeningSimQTimer(30);
        return;
      }

      if (part.part_number <= 3) {
        const segItems = part.items.filter((it) =>
          hasMultiSeg ? (it.segment_index ?? 0) === activeSegIdx : true
        );
        const qPos = listeningSimQPos[part.section] ?? 0;
        if (qPos < segItems.length - 1) {
          setListeningSimQPos((prev) => ({ ...prev, [part.section]: qPos + 1 }));
          setListeningSimQTimer(30);
          return;
        }
        if (hasMultiSeg && activeSegIdx < segments.length - 1) {
          setListeningSegByPart((prev) => ({ ...prev, [part.section]: activeSegIdx + 1 }));
          setListeningSimQPos((prev) => ({ ...prev, [part.section]: 0 }));
          setListeningSimQTimer(30);
          return;
        }
      } else if (hasMultiSeg && activeSegIdx < segments.length - 1) {
        setListeningSegByPart((prev) => ({ ...prev, [part.section]: activeSegIdx + 1 }));
        return;
      }
    }
    if (stepIdx < steps.length - 1) {
      setStepIdx((i) => i + 1);
    }
  };

  const hasUnansweredOnCurrentScreen = (): boolean => {
    if (currentStep.kind === "listening") {
      const part = currentStep.part;
      const segments = part.audio_segments || [];
      const hasMultiSeg = segments.length > 1;
      const activeSegIdx = listeningSegByPart[part.section] ?? 0;
      const currentSeg = hasMultiSeg ? segments[activeSegIdx] || segments[0] : segments[0];
      const activeAudioUrl = (hasMultiSeg ? currentSeg?.audio_url : part.audio_url) || part.audio_url || "";
      const hasMedia = Boolean(part.video_url || activeAudioUrl);
      const segDone = !hasMedia || Boolean(listeningSimSegDone[part.section]?.[activeSegIdx]);
      if (!segDone) return false;
      const partAns = listeningAnswers[part.section] || {};
      const segItems = part.items.filter((it) =>
        hasMultiSeg ? (it.segment_index ?? 0) === activeSegIdx : true
      );
      if (part.part_number <= 3) {
        const qPos = Math.min(listeningSimQPos[part.section] ?? 0, Math.max(0, segItems.length - 1));
        const activeIt = segItems[qPos];
        return Boolean(activeIt && partAns[activeIt.id] === undefined);
      }
      return segItems.some((it) => partAns[it.id] === undefined);
    }
    if (currentStep.kind === "reading") {
      const part = currentStep.part;
      const ans = readingAnswers[part.section] || {};
      return part.items.some((it) => ans[it.id] === undefined);
    }
    if (currentStep.kind === "writing") {
      const val = (writingTexts[currentStep.task.section] || "").trim();
      return val.length === 0;
    }
    return false;
  };

  const handleNextStep = () => {
    if (hasUnansweredOnCurrentScreen()) {
      setShowUnansweredModal(true);
      return;
    }
    proceedNextStep();
  };

  const optionLetters = ["A", "B", "C", "D", "E"];
  const activeModuleOrder = ["listening", "reading", "writing", "speaking"] as const;

  const runMicCheckRecord = async () => {
    setMicError(null);
    setMicCheckUrl(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMicError("مرورگر شما از ضبط میکروفون پشتیبانی نمی‌کند.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(stream);
      setIsMicCheckRecording(true);
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setIsMicCheckRecording(false);
        const blob = new Blob(chunks, { type: "audio/webm" });
        setMicCheckUrl(URL.createObjectURL(blob));
      };
      rec.start();
      setTimeout(() => {
        if (rec.state !== "inactive") rec.stop();
      }, 4500);
    } catch {
      setIsMicCheckRecording(false);
      setMicError("دسترسی میکروفون مسدود شد — لطفاً مجوز میکروفون مرورگر را فعال کنید.");
    }
  };

  // Per-question 30s countdown during Listening Parts 1-3 Simulator mode
  useEffect(() => {
    if (currentStep.kind !== "listening" || !isSimulation) return;
    const part = currentStep.part;
    if (part.part_number > 3) return;
    const segments = part.audio_segments || [];
    const segIdx = listeningSegByPart[part.section] ?? 0;
    const segDone = Boolean(listeningSimSegDone[part.section]?.[segIdx]);
    if (!segDone) return;

    const segItems = part.items.filter((it) =>
      segments.length > 1 ? (it.segment_index ?? 0) === segIdx : true
    );
    const qPos = listeningSimQPos[part.section] ?? 0;
    const activeItem = segItems[qPos];
    // Never decrement per-question 30s timer while the question narrator audio is still playing
    if (activeItem?.question_audio_url && !listeningQAudioDone[`${part.section}:${activeItem.id}`]) {
      return;
    }

    if (listeningSimQTimer <= 0) {
      if (qPos < segItems.length - 1) {
        setListeningSimQPos((prev) => ({ ...prev, [part.section]: qPos + 1 }));
        setListeningSimQTimer(30);
      } else if (segments.length > 1 && segIdx < segments.length - 1) {
        setListeningSegByPart((prev) => ({ ...prev, [part.section]: segIdx + 1 }));
        setListeningSimQPos((prev) => ({ ...prev, [part.section]: 0 }));
        setListeningSimQTimer(30);
      } else {
        proceedNextStep();
      }
      return;
    }

    const t = setInterval(() => {
      setListeningSimQTimer((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStep, isSimulation, listeningSegByPart, listeningSimSegDone, listeningSimQPos, listeningSimQTimer, listeningQAudioDone]);

  // Auto-narrate official Listening Part Instructions aloud (matching real CELPIP exam)
  useEffect(() => {
    const stopNarration = () => {
      if (instructionAudioRef.current) {
        try {
          instructionAudioRef.current.pause();
          instructionAudioRef.current.currentTime = 0;
        } catch {}
        instructionAudioRef.current = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
    };

    stopNarration();

    let narrationText = "";
    if (currentStep.kind === "part_instructions" && currentStep.skill === "listening") {
      const info = CELPIP_LISTENING_PART_INSTRUCTIONS[currentStep.partNumber];
      if (info) {
        narrationText = `${info.titleEn}. Instructions. ${info.bodyEn.join(" ")}`;
      }
    } else if (currentStep.kind === "part_context") {
      if (currentStep.part.context_intro) {
        narrationText = currentStep.part.context_intro;
      }
    }

    if (!narrationText) {
      return stopNarration;
    }
    let cancelled = false;

    const speakFallback = () => {
      if (cancelled || typeof window === "undefined" || !("speechSynthesis" in window)) return;
      try {
        const utter = new SpeechSynthesisUtterance(narrationText);
        utter.lang = "en-CA";
        utter.rate = 0.96;
        window.speechSynthesis.speak(utter);
      } catch {}
    };

    (async () => {
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: narrationText,
            lang: "en-CA",
            voice: "en-CA-ClaraNeural",
          }),
        });
        if (!res.ok || cancelled) {
          if (!cancelled) speakFallback();
          return;
        }
        const blob = await res.blob();
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        instructionAudioRef.current = audio;
        audio.onended = () => URL.revokeObjectURL(url);
        await audio.play().catch(() => {
          URL.revokeObjectURL(url);
          speakFallback();
        });
      } catch {
        if (!cancelled) speakFallback();
      }
    })();

    return () => {
      cancelled = true;
      stopNarration();
    };
  }, [currentStep]);

  const moduleProgressLabel = () => {
    if (currentStep.kind === "intro") return "معرفی و دستورالعمل کل آزمون";
    if (currentStep.kind === "skill_instructions")
      return CELPIP_OFFICIAL_SKILL_INSTRUCTIONS[currentStep.skill].titleEn;
    if (currentStep.kind === "part_instructions")
      return `${currentStep.skill === "listening" ? "Listening" : "Reading"} • Part ${currentStep.partNumber} Instructions`;
    if (currentStep.kind === "part_context")
      return `Listening`;
    if (currentStep.kind === "practice_task")
      return `${currentStep.skill.charAt(0).toUpperCase() + currentStep.skill.slice(1)} • Practice Task (Unscored)`;
    if (currentStep.kind === "listening")
      return `Listening • Part ${currentStep.part.part_number} of ${mock.listening.length}`;
    if (currentStep.kind === "reading")
      return `Reading • Part ${currentStep.part.part_number} of ${mock.reading.length}`;
    if (currentStep.kind === "writing")
      return `Writing • Task ${currentStep.task.task_number} of ${mock.writing.length}`;
    if (currentStep.kind === "mic_check") return "Speaking • Microphone Check";
    if (currentStep.kind === "speaking")
      return `Speaking • Task ${currentStep.task.task_number} of ${mock.speaking.length}`;
    return "کارنامه و تحلیل ۴ مهارت (Score Report)";
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] w-full bg-[#f4f5f7] dark:bg-slate-950 py-5 px-2 sm:px-4">
      {/* Official Paragon CELPIP-General Centered 980px Exam Window */}
      <div className="max-w-7xl w-full mx-auto bg-white border border-[#cccccc] shadow-sm flex flex-col">
        {/* Official Top Silver-Grey Header Bar (44px) */}
        <div
          dir="ltr"
          className="min-h-[44px] px-4 py-1.5 bg-gradient-to-b from-[#eeeef3] to-[#d7dbe0] border-b border-[#c6cbd1] flex flex-wrap items-center justify-between gap-2 select-none"
        >
          <div className="text-[13px] sm:text-[14px] font-semibold text-[#53565a] font-en truncate">
            {mock.title} — {moduleProgressLabel()}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {currentStep.kind === "listening" && (() => {
              const part = currentStep.part;
              const segments = part.audio_segments || [];
              const activeSegIdx = listeningSegByPart[part.section] ?? 0;
              const currentSeg = segments.length > 1 ? segments[activeSegIdx] || segments[0] : segments[0];
              const activeAudioUrl = (segments.length > 1 ? currentSeg?.audio_url : part.audio_url) || part.audio_url || "";
              const hasMedia = Boolean(part.video_url || activeAudioUrl);
              const segDone = !hasMedia || Boolean(listeningSimSegDone[part.section]?.[activeSegIdx]);
              if (!segDone) return null; // Official BenchPrep hides timer during audio/video playback
              if (part.part_number <= 3) {
                return (
                  <div className="text-[13px] font-en text-[#222222]">
                    <span>Time Remaining: </span>
                    <span
                      className={`font-mono font-semibold ${
                        listeningSimQTimer <= 0 ? "text-[#cc0000]" : "text-[#000000]"
                      }`}
                    >
                      {listeningSimQTimer <= 0 ? "None" : formatClock(listeningSimQTimer)}
                    </span>
                  </div>
                );
              }
              return (
                <div className="text-[13px] font-en text-[#222222]">
                  <span>Time Remaining: </span>
                  <span
                    className={`font-mono font-semibold ${
                      stepTimerLeft <= 0 ? "text-[#cc0000]" : "text-[#000000]"
                    }`}
                  >
                    {stepTimerLeft <= 0 ? "None" : formatClock(stepTimerLeft)}
                  </span>
                </div>
              );
            })()}

            {(currentStep.kind === "reading" ||
              currentStep.kind === "writing" ||
              (currentStep.kind === "practice_task" &&
                (currentStep.skill === "reading" || currentStep.skill === "listening"))) && (
              <div className="text-[13px] font-en text-[#222222]">
                <span>Time Remaining: </span>
                <span
                  className={`font-mono font-semibold ${
                    stepTimerLeft <= 0 ? "text-[#cc0000]" : "text-[#000000]"
                  }`}
                >
                  {stepTimerLeft <= 0 ? "None" : formatClock(stepTimerLeft)}
                </span>
              </div>
            )}

            {currentStep.kind === "speaking" && (() => {
              const timing = getOfficialSpeakingTiming(currentStep.task.task_number);
              const phaseLabel =
                speakingPhase === "select"
                  ? "Select Time"
                  : speakingPhase === "prep"
                  ? "Prep Time"
                  : speakingPhase === "recording"
                  ? "Recording"
                  : "Done";
              return (
                <div className="flex flex-wrap items-center gap-2.5 text-[12px] sm:text-[13px] font-en text-[#222222]">
                  {speakingPhase === "select" ? (
                    <span className="hidden sm:inline">
                      Selection: <strong className="font-semibold">{timing.selectSeconds ?? 60} seconds</strong>
                    </span>
                  ) : (
                    <span className="hidden sm:inline">
                      Preparation: <strong className="font-semibold">{timing.prepSeconds}s</strong>, Recording:{" "}
                      <strong className="font-semibold">{timing.recordSeconds}s</strong>
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[2px] border font-mono font-bold ${
                      speakingPhase === "recording"
                        ? speakingSecondsLeft <= 10
                          ? "bg-rose-600 text-white border-rose-700"
                          : "bg-rose-50 text-[#b91c1c] border-rose-300"
                        : speakingPhase === "done"
                        ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                        : "bg-white text-[#0d5692] border-[#b5bec7]"
                    }`}
                  >
                    {speakingPhase === "recording" && (
                      <span className="w-2 h-2 rounded-full bg-current animate-pulse" />
                    )}
                    <span className="font-sans text-[11px] font-semibold">{phaseLabel}:</span>
                    <span>{speakingPhase === "done" ? "00:00" : formatClock(speakingSecondsLeft)}</span>
                  </span>
                </div>
              );
            })()}

            {currentStep.kind !== "report" && (
              <button
                type="button"
                onClick={currentStep.kind === "intro" ? handleStartFresh : handleNextStep}
                className="px-4 py-1 bg-[#0d5bd9] hover:bg-[#0046b8] text-white border border-[#0a4ab5] rounded-[2px] text-[13px] font-medium cursor-pointer transition"
              >
                Next
              </button>
            )}
          </div>
        </div>

        {/* Admin QA Free-Jump Drawer (Toggled from bottom silver bar) */}
        {ENABLE_ADMIN_QA_NAV && showPracticeNavigator && (
          <div className="p-2.5 bg-[#eef1f5] border-b border-[#c6cbd1] flex flex-wrap gap-1" dir="ltr">
            {steps.map((s, idx) => {
              const lbl =
                s.kind === "intro"
                  ? "Intro"
                  : s.kind === "skill_instructions"
                  ? `${s.skill.charAt(0).toUpperCase()}-Info`
                  : s.kind === "part_instructions"
                  ? `${s.skill.charAt(0).toUpperCase()}${s.partNumber}-Inst`
                  : s.kind === "part_context"
                  ? `L${s.part.part_number}-Ctx`
                  : s.kind === "practice_task"
                  ? `${s.skill.charAt(0).toUpperCase()}-Prac`
                  : s.kind === "listening"
                  ? `L${s.part.part_number}`
                  : s.kind === "reading"
                  ? `R${s.part.part_number}`
                  : s.kind === "writing"
                  ? `W${s.task.task_number}`
                  : s.kind === "mic_check"
                  ? "Mic"
                  : s.kind === "speaking_s5_instructions"
                  ? "S5-Inst"
                  : s.kind === "speaking"
                  ? `S${s.task.task_number}`
                  : "Report";
              return (
                <button
                  key={`${lbl}-${idx}`}
                  type="button"
                  onClick={() => {
                    stopActiveRecording();
                    setStepIdx(idx);
                  }}
                  className={`px-2 py-0.5 rounded-[2px] text-[11px] font-mono font-bold cursor-pointer border transition ${
                    idx === stepIdx
                      ? "bg-[#337ab7] text-white border-[#2e6da4]"
                      : "bg-white text-[#53565a] border-[#c6cbd1] hover:bg-slate-50"
                  }`}
                >
                  {lbl}
                </button>
              );
            })}
          </div>
        )}

        {/* Main Official Exam Content Viewport */}
        <div className="flex-1 bg-white text-[#333333]">

      {/* ================= STEP: INTRO ================= */}
      {currentStep.kind === "intro" && (
        <div className="p-6 rounded-2xl ui-card border border-card-border shadow-xs space-y-5" dir="rtl">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--theme-surface)] text-[var(--theme-primary)] text-xs font-extrabold border border-[var(--theme-accent)]/25">
              {isSimulation ? <ShieldCheck className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>{isSimulation ? "حالت شبیه‌ساز رسمی آزمون ماک" : "حالت تمرین آزاد آزمون ماک"}</span>
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-text-main font-en" dir="ltr">
              {mock.title}
            </h1>
            <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
              این آزمون یک شبیه‌سازی کامل و پیوسته از ۴ مهارت CELPIP-General مطابق با مجموعه اصلی است. تمامی بخش‌ها به ترتیب استاندارد اجرا می‌شوند و در پایان کارنامه کامل شامل نمره CLB، پاسخ‌نامه و فایل‌های صوتی ضبط‌شده ارائه می‌شود.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl bg-surface border border-card-border space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-violet-600 dark:text-violet-400">
                <Headphones className="w-4 h-4" />
                <span>1. Listening</span>
              </div>
              <div className="text-sm font-bold text-text-main">{mock.listening.length} بخش کامل</div>
              <p className="text-[11px] text-text-muted">
                شامل تصویر صحنه Part 1، سوالات تماماً صوتی بخش‌های ۱–۳، فایل‌های صوتی چندگوینده و ویدیوی Part 5
              </p>
            </div>

            <div className="p-4 rounded-xl bg-surface border border-card-border space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-amber-600 dark:text-amber-400">
                <BookOpen className="w-4 h-4" />
                <span>2. Reading</span>
              </div>
              <div className="text-sm font-bold text-text-main">{mock.reading.length} بخش درک مطلب</div>
              <p className="text-[11px] text-text-muted">
                نامه‌نگاری، تطبیق نمودار و جدول، متن پاراگرافی A–E و تحلیل دیدگاه‌ها
              </p>
            </div>

            <div className="p-4 rounded-xl bg-surface border border-card-border space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                <PenTool className="w-4 h-4" />
                <span>3. Writing</span>
              </div>
              <div className="text-sm font-bold text-text-main">{mock.writing.length} تسک نگارش</div>
              <p className="text-[11px] text-text-muted">
                Task 1 نگارش ایمیل (رسمی/غیررسمی) و Task 2 پاسخ به نظرسنجی (۱۵۰–۲۰۰ کلمه)
              </p>
            </div>

            <div className="p-4 rounded-xl bg-surface border border-card-border space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-blue-600 dark:text-blue-400">
                <Mic className="w-4 h-4" />
                <span>4. Speaking</span>
              </div>
              <div className="text-sm font-bold text-text-main">{mock.speaking.length} تسک گفتاری</div>
              <p className="text-[11px] text-text-muted">
                شامل تایمر آمادگی و ضبط صدا، تصاویر تسک‌های ۳/۴/۸ و ساختار دو مرحله‌ای تسک ۵
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-card-border">
            <div className="text-xs text-text-muted">
              مدت استاندارد کل آزمون: حدود ۱۶۰ دقیقه • شامل دستورالعمل رسمی و سوال دستگرمی قبل از هر مهارت • ثبت نمره فقط پس از اتمام کامل
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {savedCheckpoint && (
                <button
                  type="button"
                  onClick={handleResumeFromCheckpoint}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold shadow-md cursor-pointer transition"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>ادامه از مرحله قبل ({savedCheckpoint.stepLabel})</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleStartFresh}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-rose-900 hover:bg-rose-800 text-white text-sm font-bold shadow-md cursor-pointer transition"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{savedCheckpoint ? "شروع مجدد از ابتدا" : "شروع رسمی آزمون (Listening Instructions)"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= STEP: OFFICIAL SKILL INSTRUCTIONS (EXACT BENCHPREP WHITE UI) ================= */}
      {currentStep.kind === "skill_instructions" && (() => {
        const info = CELPIP_OFFICIAL_SKILL_INSTRUCTIONS[currentStep.skill];
        return (
          <div dir="ltr" className="bg-white min-h-[580px] p-8 sm:p-10 space-y-6 font-en">
            <div className="border-b-2 border-[#004f4d] pb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[24px] sm:text-[26px] font-normal text-[#004f4d]">
                {info.titleEn}
              </h2>
              <span className="text-[13px] font-semibold text-[#53565a]">
                {info.approxTimeEn}
              </span>
            </div>

            <div className="flex items-start gap-2 text-[15px] font-bold text-[#0d5692]">
              <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-0.5 font-serif">
                i
              </span>
              <span>{info.partsSummaryEn}</span>
            </div>

            <ul className="list-disc pl-8 space-y-3 text-[15px] font-bold text-[#0d5692] leading-relaxed max-w-none">
              {info.bulletsEn.map((b, idx) => (
                <li key={idx}>{b}</li>
              ))}
            </ul>
          </div>
        );
      })()}

      {/* ================= STEP: PER-PART OFFICIAL INSTRUCTIONS (EXACT BENCHPREP SCREEN + AUTO-NARRATION) ================= */}
      {currentStep.kind === "part_instructions" && (() => {
        const map =
          currentStep.skill === "listening"
            ? CELPIP_LISTENING_PART_INSTRUCTIONS
            : CELPIP_READING_PART_INSTRUCTIONS;
        const info = map[currentStep.partNumber];
        return (
          <div dir="ltr" className="bg-white min-h-[580px] p-8 sm:p-10 space-y-6 font-en">
            <h2 className="text-[24px] sm:text-[26px] font-normal text-[#004f4d]">
              {info?.titleEn || `Part ${currentStep.partNumber}`}
            </h2>

            <div className="flex items-center gap-2 text-[15px] font-bold text-[#0d5692]">
              <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 font-serif">
                i
              </span>
              <span>Instructions</span>
            </div>

            {info && (
              <ul className="list-disc pl-8 space-y-3.5 text-[15px] font-bold text-[#0d5692] leading-relaxed max-w-none pt-2">
                {info.bodyEn.map((line, idx) => (
                  <li key={idx}>{line}</li>
                ))}
              </ul>
            )}
          </div>
        );
      })()}

      {/* ================= STEP: LISTENING SCENARIO CONTEXT + SCENE IMAGE (EXACT BENCHPREP IMAGE 1) ================= */}
      {currentStep.kind === "part_context" && (() => {
        const part = currentStep.part;
        const partTitle = part.title.replace(/^Part\s+\d+:\s*/i, "");
        return (
          <div dir="ltr" className="bg-white min-h-[580px] p-8 sm:p-10 space-y-6 font-en">
            <h2 className="text-[24px] sm:text-[26px] font-normal text-[#004f4d]">
              {formatSectionHeading("Listening Part", part.part_number, part.title)}
            </h2>

            <div className="flex items-center gap-2 text-[15px] font-bold text-[#0d5692]">
              <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 font-serif">
                i
              </span>
              <span>Instructions</span>
            </div>

            {part.context_intro && (
              <div className="text-[15px] sm:text-[15.5px] text-[#111111] leading-[1.85] space-y-3.5 max-w-none">
                {part.context_intro
                  .replace(/\r\n/g, "\n")
                  .split(/\n{2,}/)
                  .map((p) => p.trim())
                  .filter(Boolean)
                  .map((para, pIdx) => (
                    <p key={pIdx} className="whitespace-pre-line">
                      {para}
                    </p>
                  ))}
              </div>
            )}

            {part.image_url && (
              <div className="pt-2 flex justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={part.image_url}
                  alt={`Listening Part ${part.part_number} scene`}
                  onError={(e) => { e.currentTarget.style.display = "none"; }}
                  className="max-w-[520px] w-full max-h-[300px] object-contain"
                />
              </div>
            )}
          </div>
        );
      })()}

      {/* ================= STEP: UNSCORED PRACTICE TASK (LISTENING — BENCHPREP 50/50 SPLIT) ================= */}
      {currentStep.kind === "practice_task" && currentStep.skill === "listening" && (
        <div dir="ltr" className="grid grid-cols-1 lg:grid-cols-2 min-h-[580px] lg:h-[620px]">
          <div className="bg-[#f5f5f5] p-6 border-b lg:border-b-0 lg:border-r border-[#cccccc] flex flex-col space-y-4">
            <h2 className="text-[22px] font-normal text-[#004f4d] font-en">
              {CELPIP_LISTENING_PRACTICE_TASK.title}
            </h2>
            <div className="flex items-start gap-2 text-[14px] sm:text-[15px] font-bold text-[#0d5692] font-en">
              <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-0.5 font-serif">
                i
              </span>
              <span>{CELPIP_LISTENING_PRACTICE_TASK.instruction}</span>
            </div>

            <div className="flex-1 flex flex-col items-center justify-center py-4 space-y-3">
              <div className="w-full max-w-[380px] space-y-3">
                <StrictExamAudioPlayer
                  key="listening-practice-task"
                  textPrompt={CELPIP_LISTENING_PRACTICE_TASK.audioScript}
                  lang="en"
                  autoPlay
                  paragon
                  label="Playing..."
                  onPlaybackComplete={() => setPracticeListeningAudioDone(true)}
                  onPlaybackError={() => setPracticeListeningAudioDone(true)}
                />
                <div className="border border-[#000000] bg-white px-4 py-3 text-center text-[13px] text-[#222222] font-en">
                  You will not be able to replay the media in the official test.
                </div>
              </div>
            </div>
          </div>

          <div className="bg-[#eef8f9] p-6 overflow-y-auto space-y-4">
            <div className="text-[18px] font-normal text-[#111111] font-en">
              Practice Question
            </div>
            <div className="flex items-start gap-2 text-[14px] sm:text-[15px] font-bold text-[#0d5692] font-en">
              <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-0.5 font-serif">
                i
              </span>
              <span>{CELPIP_LISTENING_PRACTICE_TASK.question}</span>
            </div>
            <div className="divide-y divide-dashed divide-[#cccccc]">
              {CELPIP_LISTENING_PRACTICE_TASK.options.map((opt, idx) => {
                const chosen = practiceListeningChoice === idx;
                const isCorrect = idx === CELPIP_LISTENING_PRACTICE_TASK.correctIndex;
                const showResult = practiceListeningChoice !== undefined;
                return (
                  <label
                    key={idx}
                    className={`flex items-start gap-3 py-3.5 px-2 cursor-pointer text-[14px] font-en leading-snug transition ${
                      showResult && isCorrect
                        ? "bg-emerald-50 text-emerald-950 font-semibold"
                        : chosen && !isCorrect
                        ? "bg-rose-50 text-rose-950"
                        : "text-[#222222] hover:bg-[#e4f2f4]/70"
                    }`}
                  >
                    <input
                      type="radio"
                      name="listening-practice-q"
                      checked={chosen}
                      onChange={() => setPracticeListeningChoice(idx)}
                      className="mt-0.5 w-[18px] h-[18px] accent-[#0d5bd9] cursor-pointer shrink-0"
                    />
                    <span>{opt}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {currentStep.kind === "practice_task" && currentStep.skill === "reading" && (
        <div dir="ltr" className="grid grid-cols-1 lg:grid-cols-2 min-h-[620px] lg:h-[650px]">
          {/* Left Pane (50%, Official #f7f7f7) */}
          <div className="bg-[#f7f7f7] p-6 border-b lg:border-b-0 lg:border-r border-[#d9dee3] space-y-4 overflow-y-auto">
            <div className="flex items-center gap-2 text-[14px] sm:text-[15px] font-bold text-[#1d557e] font-en">
              <span className="w-5 h-5 rounded-full bg-[#4e79a7] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0">
                i
              </span>
              <span>Read the following message.</span>
            </div>
            <div className="text-[15px] sm:text-[15.5px] text-[#3d4145] leading-[1.85] font-en space-y-3.5">
              {CELPIP_READING_PRACTICE_TASK.passage
                .replace(/\r\n/g, "\n")
                .split(/\n{2,}/)
                .map((p) => p.trim())
                .filter(Boolean)
                .map((para, pIdx) => (
                  <p key={pIdx} className="whitespace-pre-line">
                    {para}
                  </p>
                ))}
            </div>
          </div>

          {/* Right Pane (50%, Official #eef5f8) */}
          <div className="bg-[#eef5f8] p-6 space-y-4 overflow-y-auto">
            <div className="flex items-start gap-2 text-[14px] font-bold text-[#1d557e] font-en leading-snug">
              <span className="w-5 h-5 rounded-full bg-[#4e79a7] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-0.5">
                i
              </span>
              <span>{CELPIP_READING_PRACTICE_TASK.instruction}</span>
            </div>

            <div className="border border-[#8f9ea8] rounded-[2px] p-4 bg-[#eef5f8] space-y-3">
              <div className="text-[14px] font-bold text-[#222222] font-en">
                {CELPIP_READING_PRACTICE_TASK.statementPrefix}
              </div>
              <div>
                <CelpipInlineDropdown
                  paragon
                  value={practiceReadingChoice}
                  options={CELPIP_READING_PRACTICE_TASK.options}
                  onChange={(idx) => setPracticeReadingChoice(idx)}
                  placeholder=""
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {currentStep.kind === "practice_task" && currentStep.skill === "speaking" && (
        <div dir="ltr" className="bg-white p-6 sm:p-8 min-h-[580px] space-y-6 font-en">
          <h2 className="text-[22px] sm:text-[24px] font-normal text-[#004f4d]">
            {CELPIP_SPEAKING_PRACTICE_TASK.title}
          </h2>
          <div className="flex items-start gap-2 text-[14px] sm:text-[15px] font-bold text-[#0d5692] pb-3 border-b border-[#e5e9ee] leading-snug">
            <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-0.5 font-serif">
              i
            </span>
            <span>{CELPIP_SPEAKING_PRACTICE_TASK.prompt}</span>
          </div>

          <div className="py-8 flex justify-center">
            <div className="w-full max-w-[480px] px-6 py-5 bg-[#dbdde0] rounded-[12px] flex items-center gap-5">
              <div className="w-16 h-16 rounded-[8px] bg-[#f2f3f5] border border-[#cfd4dc] flex items-center justify-center shrink-0">
                {practiceSpeakingPhase === "recording" ? (
                  <Mic className="w-8 h-8 text-[#53565a]" />
                ) : (
                  <Clock className="w-8 h-8 text-[#7c848e]" />
                )}
              </div>
              <div className="flex-1 text-center space-y-2 font-en">
                <div className="text-[15px] font-medium text-[#222222]">
                  {practiceSpeakingPhase === "prep"
                    ? "Preparation Time"
                    : practiceSpeakingPhase === "recording"
                    ? "Recording..."
                    : "Practice Complete"}
                </div>
                {practiceSpeakingPhase === "prep" ? (
                  <div className="text-[22px] font-normal text-[#0d5692] font-mono">
                    {practiceSpeakingSec}
                  </div>
                ) : practiceSpeakingPhase === "recording" ? (
                  <div className="w-full h-3.5 bg-[#e9eaec] border border-[#c6cbd1] overflow-hidden">
                    <div
                      className="h-full bg-[#0d1424] transition-all duration-300"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            0,
                            ((CELPIP_SPEAKING_PRACTICE_TASK.recordSeconds - practiceSpeakingSec) /
                              CELPIP_SPEAKING_PRACTICE_TASK.recordSeconds) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                ) : (
                  <div className="text-xs text-[#53565a]">Click &quot;Next&quot; to continue.</div>
                )}
              </div>
            </div>
          </div>

          <p className="text-[13px] text-[#333333] text-center font-en">
            *NOTE: This Practice Task is not scored. Click <strong>Next</strong> to begin Speaking Task 1.
          </p>
        </div>
      )}

      {/* ================= STEP: LISTENING (OFFICIAL 2-PHASE PARAGON FORMAT) ================= */}
      {currentStep.kind === "listening" && (() => {
        const part = currentStep.part;
        const segments = part.audio_segments || [];
        const hasMultiSeg = segments.length > 1;
        const isPart456 = part.part_number >= 4;
        const isPart123 = part.part_number <= 3;
        const activeSegIdx = listeningSegByPart[part.section] ?? 0;
        const currentSeg = hasMultiSeg ? segments[activeSegIdx] || segments[0] : segments[0];
        const activeAudioUrl = (hasMultiSeg ? currentSeg?.audio_url : part.audio_url) || part.audio_url || "";
        const activeImageUrl = currentSeg?.image_url || part.image_url || "";
        const partAnsMap = listeningAnswers[part.section] || {};
        const isPartChecked = !isSimulation && Boolean(listeningChecked[part.section]);

        const hasMedia = Boolean(part.video_url || activeAudioUrl);
        const isSegMediaDone = !hasMedia || Boolean(listeningSimSegDone[part.section]?.[activeSegIdx]);

        const segEntries = part.items
          .map((item, idx) => ({ item, idx }))
          .filter(({ item }) => {
            if (!hasMultiSeg) return true;
            return (item.segment_index ?? 0) === activeSegIdx;
          });

        const simQPos = Math.min(listeningSimQPos[part.section] ?? 0, Math.max(0, segEntries.length - 1));
        const activeEntry = segEntries[simQPos];

        const markMediaComplete = () => {
          setListeningSimSegDone((prev) => ({
            ...prev,
            [part.section]: { ...(prev[part.section] || {}), [activeSegIdx]: true },
          }));
          setListeningSimQPos((prev) => ({ ...prev, [part.section]: 0 }));
          setListeningSimQTimer(30);
          if (part.part_number >= 4) {
            const fullAnswerDur =
              part.part_number === 4 ? 180 : 240;
            setStepTimerLeft(fullAnswerDur);
          }
        };

        // ── PHASE A: FULL-WIDTH MEDIA SCREEN (Exact Official BenchPrep Images 2 & 3 — NO Scene Photo) ──
        if (!isSegMediaDone) {
          const mediaInstruction = part.video_url
            ? "Watch the discussion. You will watch the discussion only once. It is about 1.5 to 2 minutes long."
            : part.part_number === 4
            ? "Listen to the news item. You will hear the news item only once."
            : part.part_number === 6
            ? "Listen to the discussion. You will hear the discussion only once."
            : "Listen to the conversation. You will hear the conversation only once. It is about 1 to 1.5 minutes long.";
          const cleanPartTitle = part.title.replace(/^Part\s+\d+:\s*/i, "");

          return (
            <div dir="ltr" className="bg-white min-h-[580px] p-6 sm:p-10 flex flex-col space-y-6 font-en">
              <div className="space-y-3">
                <h2 className="text-[24px] sm:text-[26px] font-normal text-[#004f4d]">
                  {formatSectionHeading("Listening Part", part.part_number, part.title)}
                </h2>
                <div className="flex items-start gap-2 text-[14px] sm:text-[15px] font-bold text-[#0d5692]">
                  <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-0.5 font-serif">
                    i
                  </span>
                  <span>{mediaInstruction}</span>
                </div>
              </div>

              <div className="pt-4">
                {part.video_url ? (
                  <div className="w-full max-w-4xl mx-auto">
                    <StrictExamVideoPlayer
                      key={`${mock.slug}-${part.section}-vid`}
                      videoSrc={part.video_url}
                      isSimulation={isSimulation}
                      autoPlay
                      onPlaybackComplete={markMediaComplete}
                    />
                  </div>
                ) : activeAudioUrl ? (
                  <div className="w-full max-w-[420px] space-y-3">
                    <StrictExamAudioPlayer
                      key={`${mock.slug}-${part.section}-seg${activeSegIdx}-sim`}
                      audioSrc={activeAudioUrl}
                      lang="en"
                      autoPlay
                      paragon
                      label="Playing..."
                      onPlaybackComplete={markMediaComplete}
                    />
                    <div className="border border-[#000000] bg-white px-4 py-3 text-center text-[13px] text-[#222222] font-en">
                      You will not be able to replay the media in the official test.
                    </div>
                  </div>
                ) : null}

                {ENABLE_ADMIN_QA_NAV && (
                  <div className="pt-3">
                    <button
                      type="button"
                      onClick={markMediaComplete}
                      className="px-3 py-1.5 rounded bg-amber-100 hover:bg-amber-200 border border-amber-400 text-amber-900 text-xs font-bold cursor-pointer"
                    >
                      ⚡ رد کردن پخش مدیا و مشاهده سوالات (ویژه مدیر)
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        }

        // ── PHASE B (PARTS 1-3): 50/50 SPLIT ONE-QUESTION-AT-A-TIME (Exact Official BenchPrep Screenshot 63) ──
        if (isPart123 && activeEntry) {
          const { item, idx } = activeEntry;
          const selected = partAnsMap[item.id];
          return (
            <div dir="ltr" className="grid grid-cols-1 lg:grid-cols-2 min-h-[580px] lg:h-[620px]">
              {/* Left Pane (50%, #f5f5f5): Part Heading + Question Audio ONLY */}
              <div className="bg-[#f5f5f5] p-6 border-b lg:border-b-0 lg:border-r border-[#cccccc] flex flex-col space-y-4">
                <h2 className="text-[22px] font-normal text-[#004f4d] font-en">
                  {formatSectionHeading("Listening Part", part.part_number, part.title)}
                </h2>
                <div className="flex items-start gap-2 text-[14px] sm:text-[15px] font-bold text-[#0d5692] font-en">
                  <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-0.5 font-serif">
                    i
                  </span>
                  <span>Listen to the question. You will hear it only once.</span>
                </div>

                <div className="flex-1 flex flex-col items-center justify-center py-4 space-y-3">
                  {item.question_audio_url ? (
                    <div className="w-full max-w-[380px] space-y-3">
                      <StrictExamAudioPlayer
                        key={`${mock.slug}-${part.section}-${item.id}-qaudio`}
                        audioSrc={item.question_audio_url}
                        lang="en"
                        paragon
                        autoPlay
                        label={`Question ${idx + 1}`}
                        onPlaybackComplete={() =>
                          setListeningQAudioDone((prev) => ({
                            ...prev,
                            [`${part.section}:${item.id}`]: true,
                          }))
                        }
                        onPlaybackError={() =>
                          setListeningQAudioDone((prev) => ({
                            ...prev,
                            [`${part.section}:${item.id}`]: true,
                          }))
                        }
                      />
                      <div className="border border-[#000000] bg-white px-4 py-3 text-center text-[13px] text-[#222222] font-en">
                        You will not be able to replay the media in the official test.
                      </div>
                    </div>
                  ) : (
                    <p className="text-[15px] sm:text-[15.5px] leading-[1.85] font-semibold text-[#333333] font-en max-w-[380px] text-center">
                      {item.prompt}
                    </p>
                  )}
                </div>
              </div>

              {/* Right Pane (50%, #eef8f9): Vertical Radio Options */}
              <div className="bg-[#eef8f9] p-6 overflow-y-auto space-y-4">
                <div className="text-[18px] font-normal text-[#111111] font-en">
                  Question {idx + 1} of {part.items.length}
                </div>

                <div className="flex items-start gap-2 text-[14px] sm:text-[15px] font-bold text-[#0d5692] font-en">
                  <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-0.5 font-serif">
                    i
                  </span>
                  <span>Choose the best answer.</span>
                </div>

                {item.option_images && item.option_images.length > 0 ? (
                  <div className="divide-y divide-dashed divide-[#cccccc]">
                    {item.option_images.map((imgUrl, optIdx) => {
                      const isSel = selected === optIdx;
                      return (
                        <label
                          key={optIdx}
                          className="flex items-center gap-4 py-3 cursor-pointer hover:bg-[#e4f2f4]/70 transition px-2"
                        >
                          <input
                            type="radio"
                            name={`listening-q-${item.id}`}
                            checked={isSel}
                            onChange={() =>
                              setListeningAnswers((prev) => ({
                                ...prev,
                                [part.section]: { ...(prev[part.section] || {}), [item.id]: optIdx },
                              }))
                            }
                            className="w-[18px] h-[18px] accent-[#0d5bd9] cursor-pointer shrink-0"
                          />
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={imgUrl}
                            alt={`Choice ${optIdx + 1}`}
                            onError={(e) => { e.currentTarget.style.display = "none"; }}
                            className="w-[125px] h-[125px] object-cover border border-[#cccccc] bg-white"
                          />
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <div className="divide-y divide-dashed divide-[#cccccc]">
                    {item.options.map((opt, optIdx) => {
                      const isSel = selected === optIdx;
                      return (
                        <label
                          key={optIdx}
                          className="flex items-start gap-3 py-3.5 cursor-pointer hover:bg-[#e4f2f4]/70 transition px-2 text-[14px] text-[#222222] font-en leading-snug"
                        >
                          <input
                            type="radio"
                            name={`listening-q-${item.id}`}
                            checked={isSel}
                            onChange={() =>
                              setListeningAnswers((prev) => ({
                                ...prev,
                                [part.section]: { ...(prev[part.section] || {}), [item.id]: optIdx },
                              }))
                            }
                            className="mt-0.5 w-[18px] h-[18px] accent-[#0d5bd9] cursor-pointer shrink-0"
                          />
                          <span>{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        }

        // ── PHASE B (PARTS 4-6): FULL-WIDTH INLINE DROPDOWN PANE (Exact Official BenchPrep Screenshot 172) ──
        return (
          <div dir="ltr" className="bg-[#eef8f9] min-h-[580px] lg:h-[620px] p-6 sm:p-8 overflow-y-auto space-y-5">
            <div className="space-y-2.5">
              <h2 className="text-[22px] sm:text-[24px] font-normal text-[#004f4d] font-en">
                {formatSectionHeading("Listening Part", part.part_number, part.title)}
              </h2>
              <div className="flex items-start gap-2 text-[14px] sm:text-[15px] font-bold text-[#0d5692] font-en">
                <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-0.5 font-serif">
                  i
                </span>
                <span>Choose the best way to complete each statement from the drop-down menu.</span>
              </div>
            </div>

            <div className="space-y-4 max-w-none pt-1">
              {segEntries.map(({ item, idx }) => {
                const selected = partAnsMap[item.id];
                const hasInlineBlank = isPart456 && item.prompt.includes("_____");
                return (
                  <div
                    key={item.id}
                    className="text-[14px] leading-8 text-[#222222] font-en"
                  >
                    <span className="font-normal text-[#111111] mr-1.5">{idx + 1}.</span>
                    {hasInlineBlank ? (
                      item.prompt.split(/(_____)/).map((partStr, pIdx) =>
                        partStr === "_____" ? (
                          <CelpipInlineDropdown
                            key={pIdx}
                            paragon
                            value={selected}
                            options={item.options}
                            isRevealed={isPartChecked}
                            correctIndex={item.correct_index}
                            onChange={(optIdx) =>
                              setListeningAnswers((prev) => ({
                                ...prev,
                                [part.section]: { ...(prev[part.section] || {}), [item.id]: optIdx },
                              }))
                            }
                            className="mx-1"
                          />
                        ) : (
                          <React.Fragment key={pIdx}>{partStr}</React.Fragment>
                        )
                      )
                    ) : (
                      <span>
                        {item.prompt}{" "}
                        <span className="inline-block align-middle">
                          <CelpipInlineDropdown
                            paragon
                            value={selected}
                            options={item.options}
                            isRevealed={isPartChecked}
                            correctIndex={item.correct_index}
                            onChange={(optIdx) =>
                              setListeningAnswers((prev) => ({
                                ...prev,
                                [part.section]: { ...(prev[part.section] || {}), [item.id]: optIdx },
                              }))
                            }
                          />
                        </span>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* ================= STEP: READING ================= */}
      {currentStep.kind === "reading" && (() => {
        const part = currentStep.part;
        const ansMap = readingAnswers[part.section] || {};
        const isPartChecked = !isSimulation && Boolean(readingChecked[part.section]);
        const inlineCloze = part.inline_cloze_text || "";
        const clozeBlankSet = new Set<number>();
        let minClozeBlank = Infinity;
        for (const m of inlineCloze.matchAll(/\[\[BLANK:(\d+)\]\]/g)) {
          const bNum = parseInt(m[1], 10);
          clozeBlankSet.add(bNum);
          if (bNum < minClozeBlank) minClozeBlank = bNum;
        }
        const normalizedItems = part.items.map((it, idx) => {
          const hasDupOrUndefinedId =
            !it.id ||
            String(it.id).includes("undefined") ||
            part.items.filter((other) => other.id === it.id).length > 1;
          const hasDupOrInvalidNum =
            typeof it.number !== "number" ||
            it.number < 1 ||
            part.items.filter((other) => other.number === it.number).length > 1;
          return {
            ...it,
            id: hasDupOrUndefinedId ? `r${part.part_number}-q${idx + 1}` : it.id,
            number: hasDupOrInvalidNum ? idx + 1 : it.number,
          };
        });
        const itemsByNum: Record<number, CelpipClozeItemRef> = {};
        normalizedItems.forEach((it) => {
          itemsByNum[it.number] = {
            id: it.id,
            options: it.options,
            correctIndex: it.correct_index,
          };
        });
        const sortedItems = [...normalizedItems].sort((a, b) => a.number - b.number);
        const beforeClozeItems =
          inlineCloze && clozeBlankSet.size > 0
            ? sortedItems.filter((it) => !clozeBlankSet.has(it.number) && it.number < minClozeBlank)
            : sortedItems;
        const afterClozeItems =
          inlineCloze && clozeBlankSet.size > 0
            ? sortedItems.filter((it) => !clozeBlankSet.has(it.number) && it.number > minClozeBlank)
            : [];
        const isPart3 = part.part_number === 3;
        const formattedPassage = formatReadingPassage(part.passage_text, part.part_number);

        const renderStandaloneReadingCard = (item: (typeof part.items)[number]) => {
          const selected = ansMap[item.id];
          if (isPart3) {
            // Exact BenchPrep Reading Part 3: Dropdown FIRST on the left, then "- 1. [statement]"
            return (
              <div
                key={item.id}
                className="text-[14px] leading-7 text-[#222222] font-en flex items-start gap-2"
                dir="ltr"
              >
                <CelpipInlineDropdown
                  paragon
                  compact
                  value={selected}
                  options={item.options}
                  isRevealed={isPartChecked}
                  correctIndex={item.correct_index}
                  onChange={(optIdx) =>
                    setReadingAnswers((prev) => ({
                      ...prev,
                      [part.section]: { ...(prev[part.section] || {}), [item.id]: optIdx },
                    }))
                  }
                  placeholder=""
                  className="shrink-0 mt-0.5"
                />
                <span>
                  - {item.number}. {item.prompt}
                </span>
              </div>
            );
          }
          return (
            <div
              key={item.id}
              className="text-[14px] leading-7 text-[#222222] font-en grid grid-cols-[auto_1fr] items-baseline gap-x-1.5"
              dir="ltr"
            >
              <span className="font-normal text-[#111111] whitespace-nowrap">{item.number}.</span>
              <span>
                {item.prompt}{" "}
                <span className="inline-block align-middle">
                  <CelpipInlineDropdown
                    paragon
                    value={selected}
                    options={item.options}
                    isRevealed={isPartChecked}
                    correctIndex={item.correct_index}
                    onChange={(optIdx) =>
                      setReadingAnswers((prev) => ({
                        ...prev,
                        [part.section]: { ...(prev[part.section] || {}), [item.id]: optIdx },
                      }))
                    }
                    placeholder=""
                  />
                </span>
              </span>
            </div>
          );
        };

        const cleanReadingTitle = part.title.replace(/^Part\s+\d+:\s*/i, "");
        return (
          <div dir="ltr" className="flex flex-col">
            {/* Mobile Sticky Switcher: Passage vs Questions (md:hidden) */}
            <div className="md:hidden sticky top-0 z-20 grid grid-cols-2 bg-[#e8edf2] border-b border-[#c6cbd1] font-en text-xs font-bold">
              <button
                type="button"
                onClick={() => setMobileReadingTab("passage")}
                className={`py-2.5 px-3 text-center transition cursor-pointer ${
                  mobileReadingTab === "passage"
                    ? "bg-white text-[#004f4d] border-b-2 border-[#0d5692]"
                    : "text-[#53565a] hover:bg-white/50"
                }`}
              >
                📄 Reading Passage
              </button>
              <button
                type="button"
                onClick={() => setMobileReadingTab("questions")}
                className={`py-2.5 px-3 text-center transition cursor-pointer ${
                  mobileReadingTab === "questions"
                    ? "bg-[#eef8f9] text-[#0d5692] border-b-2 border-[#0d5692]"
                    : "text-[#53565a] hover:bg-white/50"
                }`}
              >
                ❓ Questions ({Object.keys(ansMap).length}/{part.items.length})
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 min-h-[560px] md:h-[650px]">
            {/* Left Pane (50%, Official #f5f5f5 + Independent Scroll) */}
            <div className={`${mobileReadingTab === "passage" ? "block" : "hidden"} md:block bg-[#f5f5f5] p-5 sm:p-6 border-b md:border-b-0 md:border-r border-[#cccccc] space-y-4 overflow-y-auto`}>
              <h2 className="text-[22px] font-normal text-[#004f4d] font-en">
                {formatSectionHeading("Reading Part", part.part_number, part.title)}
              </h2>
              {part.part_number !== 2 && (
                <div className="flex items-center gap-2 text-[14px] sm:text-[15px] font-bold text-[#0d5692] font-en">
                  <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 font-serif">
                    i
                  </span>
                  <span>
                    {part.part_number === 1
                      ? "Read the following message."
                      : part.part_number === 3
                      ? "Read the following passage."
                      : "Read the following article from a website."}
                  </span>
                </div>
              )}

              {part.image_url && (
                <div className="w-full flex flex-col items-center bg-white border border-[#d0d6dc] p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={part.image_url}
                    alt={`Reading Part ${part.part_number} diagram`}
                    onClick={() => setZoomImageUrl(part.image_url || null)}
                    onError={(e) => { e.currentTarget.style.display = "none"; }}
                    className="w-full h-auto object-contain cursor-zoom-in transition hover:opacity-95"
                  />
                  <span className="mt-1.5 text-[11px] text-[#53565a] font-medium">
                    🔍 Click image to enlarge (بزرگ‌نمایی کامل)
                  </span>
                </div>
              )}

              {formattedPassage && !(part.part_number === 2 && part.image_url && formattedPassage.startsWith("Examine the informational diagram")) && (
                <div
                  data-selectable-study-text="true"
                  className="text-[15px] sm:text-[15.5px] text-[#222222] leading-[1.85] font-en space-y-3.5"
                  dir="ltr"
                >
                  {formattedPassage
                    .split(/\n{2,}/)
                    .map((para) => para.trim())
                    .filter(Boolean)
                    .map((para, pIdx) => (
                      <p key={pIdx} className="whitespace-pre-line">
                        {para}
                      </p>
                    ))}
                </div>
              )}

              {!inlineCloze && part.secondary_passage && (
                <div
                  data-selectable-study-text="true"
                  className="text-[15px] sm:text-[15.5px] text-[#222222] leading-[1.85] bg-white p-4 border border-[#c6cbd1] font-en space-y-3.5"
                  dir="ltr"
                >
                  {formatReadingPassage(part.secondary_passage, part.part_number)
                    .split(/\n{2,}/)
                    .map((para) => para.trim())
                    .filter(Boolean)
                    .map((para, pIdx) => (
                      <p key={pIdx} className="whitespace-pre-line">
                        {para}
                      </p>
                    ))}
                </div>
              )}
            </div>

            {/* Right Pane (50%, Official #eef8f9 Pale Ice-Blue + Independent Scroll) */}
            <div className={`${mobileReadingTab === "questions" ? "block" : "hidden"} md:block bg-[#eef8f9] p-5 sm:p-6 space-y-5 overflow-y-auto`}>
              {beforeClozeItems.length > 0 && (
                <div className="space-y-4">
                  <div className="flex items-start gap-2 text-[14px] sm:text-[15px] font-bold text-[#0d5692] font-en leading-snug">
                    <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-0.5 font-serif">
                      i
                    </span>
                    <span>
                      {isPart3
                        ? "Decide which paragraph, A to D, has the information given in each statement below. Select E if the information is not given in any of the paragraphs."
                        : part.part_number === 4
                        ? "Using the drop-down menu, choose the best option according to the information given on the website."
                        : "Using the drop-down menu, choose the best option according to the information given in the message."}
                    </span>
                  </div>
                  <div className="space-y-3.5 pl-1">
                    {beforeClozeItems.map(renderStandaloneReadingCard)}
                  </div>
                </div>
              )}

              {inlineCloze && (
                <div className={`space-y-3.5 ${beforeClozeItems.length > 0 ? "pt-4 border-t border-[#d0dde4]" : ""}`}>
                  <div className="flex items-start gap-2 text-[14px] sm:text-[15px] font-bold text-[#0d5692] font-en leading-snug">
                    <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-0.5 font-serif">
                      i
                    </span>
                    <span>
                      {part.part_number === 2
                        ? "Read the following email message about the diagram on the left. Complete the email by filling in the blanks. Select the best choice for each blank from the drop-down menu."
                        : part.part_number === 4
                        ? "The following is a comment by a visitor to the website page. Complete the comment by choosing the best option to fill in each blank."
                        : "Here is a response to the message. Complete the response by filling in the blanks. Select the best choice for each blank from the drop-down menu."}
                    </span>
                  </div>
                  <div className="border border-[#8f9ea8] rounded-[2px] p-4 bg-white">
                    <CelpipClozeText
                      paragon
                      text={inlineCloze}
                      itemsByNumber={itemsByNum}
                      selectedAnswers={ansMap}
                      isRevealed={isPartChecked}
                      onSelect={(itemId, optIdx) =>
                        setReadingAnswers((prev) => ({
                          ...prev,
                          [part.section]: { ...(prev[part.section] || {}), [itemId]: optIdx },
                        }))
                      }
                    />
                  </div>
                </div>
              )}

              {afterClozeItems.length > 0 && (
                <div className="space-y-3.5 pt-4 border-t border-[#d0dde4]">
                  <div className="flex items-start gap-2 text-[14px] sm:text-[15px] font-bold text-[#0d5692] font-en leading-snug">
                    <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-0.5 font-serif">
                      i
                    </span>
                    <span>Using the drop-down menu, choose the best option.</span>
                  </div>
                  <div className="space-y-3.5 pl-1">
                    {afterClozeItems.map(renderStandaloneReadingCard)}
                  </div>
                </div>
              )}

              {!isSimulation && (
                <div className="pt-3 border-t border-[#d8e4ec] flex items-center justify-between gap-2" dir="rtl">
                  <button
                    type="button"
                    onClick={() => setReadingChecked((p) => ({ ...p, [part.section]: !p[part.section] }))}
                    className="px-3.5 py-1.5 bg-white border border-[#b5bec7] text-[#1d557e] text-xs font-bold cursor-pointer hover:bg-[#f2f4f7]"
                  >
                    {isPartChecked ? "بستن بررسی پاسخ‌ها" : "بررسی پاسخ‌های این بخش"}
                  </button>
                </div>
              )}
            </div>
            </div>
          </div>
        );
      })()}

      {/* ================= STEP: WRITING (EXACT BENCHPREP 50/50 SPLIT) ================= */}
      {currentStep.kind === "writing" && (() => {
        const task = currentStep.task;
        const val = writingTexts[task.section] || "";
        const wc = val.trim() ? val.trim().split(/\s+/).filter(Boolean).length : 0;

        return (
          <div dir="ltr" className="grid grid-cols-1 lg:grid-cols-2 min-h-[620px] lg:h-[650px]">
            {/* Left Pane (50%, Pure White #ffffff): Task Heading + Scenario */}
            <div className="bg-white p-6 border-b lg:border-b-0 lg:border-r border-[#cccccc] space-y-4 overflow-y-auto">
              <h2 className="text-[22px] font-normal text-[#004f4d] font-en">
                {formatSectionHeading("Writing Task", task.task_number, task.title)}
              </h2>
              <div className="flex items-center gap-2 text-[14px] sm:text-[15px] font-bold text-[#0d5692] font-en">
                <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 font-serif">
                  i
                </span>
                <span>Read the following information.</span>
              </div>

              <div
                data-selectable-study-text="true"
                className="text-[15px] sm:text-[15.5px] text-[#222222] leading-[1.85] font-en space-y-3.5"
                dir="ltr"
              >
                {(task.task_number === 2 ? formatWritingTask2LeftPrompt(task.prompt_text) : task.prompt_text)
                  .replace(/\r\n/g, "\n")
                  .split(/\n{2,}/)
                  .map((p) => p.trim())
                  .filter(Boolean)
                  .map((para, pIdx) => (
                    <p key={pIdx} className="whitespace-pre-line">
                      {para}
                    </p>
                  ))}
              </div>
            </div>

            {/* Right Pane (50%, Ice-Blue #eef8f9): Prompt Bullets / Survey Options ABOVE Textarea */}
            <div className="bg-[#eef8f9] p-6 flex flex-col space-y-4 overflow-y-auto">
              <div className="flex items-start gap-2 text-[14px] sm:text-[15px] font-bold text-[#0d5692] font-en leading-snug">
                <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-0.5 font-serif">
                  i
                </span>
                <span>
                  {task.task_number === 1
                    ? `Write an email in about ${task.min_words}-${task.max_words} words. Your email should do the following things:`
                    : `Choose the option that you prefer. Why do you prefer your choice? Explain the reasons for your choice. Write about ${task.min_words}-${task.max_words} words.`}
                </span>
              </div>

              {task.task_number === 1 && task.email_bullets && task.email_bullets.length > 0 && (
                <ul className="list-disc pl-6 space-y-2 text-[15px] sm:text-[15.5px] leading-[1.85] text-[#222222] font-en">
                  {task.email_bullets.map((b, bi) => (
                    <li key={bi}>{b}</li>
                  ))}
                </ul>
              )}

              {task.task_number === 2 && (
                <div className="space-y-2" dir="ltr">
                  {(["A", "B"] as const).map((opt) => {
                    const desc =
                      opt === "A"
                        ? task.option_a || "Option A as described in the survey prompt."
                        : task.option_b || "Option B as described in the survey prompt.";
                    return (
                      <label
                        key={opt}
                        className="flex items-start gap-2.5 text-[14px] text-[#222222] font-en cursor-pointer"
                      >
                        <input
                          type="radio"
                          name={`writing-survey-${task.section}`}
                          checked={writingSurveyChoice === opt}
                          onChange={() => setWritingSurveyChoice(opt)}
                          className="mt-1 w-4 h-4 accent-[#0d5bd9] cursor-pointer shrink-0"
                        />
                        <span>
                          <strong>Option {opt}.</strong> {desc}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              <textarea
                dir="ltr"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                {...({ writingSuggestions: "false" } as Record<string, string>)}
                data-gramm="false"
                value={val}
                onChange={(e) =>
                  setWritingTexts((prev) => ({ ...prev, [task.section]: e.target.value }))
                }
                onPaste={(e) => {
                  if (isSimulation && !isAdmin) {
                    e.preventDefault();
                    alert("Pasting is disabled in official simulation mode.");
                  }
                }}
                placeholder="Type your response here..."
                className="w-full min-h-[300px] flex-1 p-3 rounded-none border border-[#999999] bg-white text-[14px] text-[#222222] leading-relaxed font-en focus:outline-none focus:border-[#0d5bd9]"
              />

              <div className="text-[13px] text-[#222222] font-en" dir="ltr">
                {wc} {wc === 1 ? "word" : "words"}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================= STEP: SPEAKING MIC CHECK (CLEAN BENCHPREP WHITE UI) ================= */}
      {currentStep.kind === "mic_check" && (
        <div dir="ltr" className="bg-white min-h-[580px] p-8 sm:p-10 space-y-6 font-en">
          <h2 className="text-[24px] font-normal text-[#004f4d]">
            Speaking Microphone Check
          </h2>
          <div className="flex items-start gap-2 text-[15px] font-bold text-[#0d5692]">
            <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-0.5 font-serif">
              i
            </span>
            <span>
              Test your microphone before starting the Speaking section. Record a 4-second sample and play it back to verify your audio.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              disabled={isMicCheckRecording}
              onClick={runMicCheckRecord}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-[2px] text-xs font-bold text-white cursor-pointer transition border ${
                isMicCheckRecording
                  ? "bg-[#cc0000] border-[#a80000] animate-pulse"
                  : "bg-[#0d5bd9] hover:bg-[#0046b8] border-[#0a4ab5]"
              }`}
            >
              <Mic className="w-4 h-4" />
              <span>{isMicCheckRecording ? "Recording 4-second test..." : "Record Microphone Test (4s)"}</span>
            </button>

            {micCheckUrl && (
              <audio controls src={micCheckUrl} onError={(e) => { e.currentTarget.title = "Audio playback failed"; }} className="h-10 max-w-xs" />
            )}
          </div>

          {micError && (
            <div className="p-3 border border-amber-400 bg-amber-50 text-xs font-semibold text-amber-900 max-w-lg" dir="rtl">
              {micError}
            </div>
          )}
        </div>
      )}

      
      {/* ================= STEP: SPEAKING TASK 5 INSTRUCTIONS ================= */}
      {currentStep.kind === "speaking_s5_instructions" && (
        <div dir="ltr" className="bg-white min-h-[580px] p-8 sm:p-10 space-y-8 font-en">
          <div className="flex items-center gap-2.5 text-[#3f4458]">
            <span className="w-6 h-6 rounded-full bg-[#3f4458] text-white text-[13px] font-bold italic inline-flex items-center justify-center shrink-0 font-serif">
              i
            </span>
            <h2 className="text-[28px] font-normal tracking-tight">Instructions</h2>
          </div>

          <div className="space-y-1 text-[20px] font-semibold text-[#0d5692] leading-[1.6]">
            <p>This task is made up of THREE parts:</p>
            <p>1. Choose an option</p>
            <p>2. Preparation time</p>
            <p>3. Speaking</p>
          </div>

          <p className="text-[20px] font-semibold text-[#0d5692]">
            Click next to continue.
          </p>
        </div>
      )}


      {/* ================= STEP: SPEAKING ================= */}
      {currentStep.kind === "speaking" && (() => {
        const task = currentStep.task;
        const isS5TwoStage =
          task.task_number === 5 &&
          Array.isArray(task.compare_options) &&
          task.compare_options.length >= 2;
        const chosenCard = isS5TwoStage
          ? task.compare_options![s5SelectedChoice ?? 0]
          : null;
        const savedRec = speakingRecordings[task.section];

        const officialTiming = getOfficialSpeakingTiming(task.task_number);

        const renderBenchPrepSpeakingCard = (maxW = "max-w-[460px]") => (
          <div className={`w-full ${maxW} px-6 py-5 bg-[#dbdde0] rounded-[12px] flex items-center gap-5`}>
            <div className="w-16 h-16 rounded-[8px] bg-[#f2f3f5] border border-[#cfd4dc] flex items-center justify-center shrink-0">
              {speakingPhase === "recording" ? (
                <Mic className="w-8 h-8 text-[#cc0000] animate-pulse" />
              ) : (
                <Clock className="w-8 h-8 text-[#7c848e]" />
              )}
            </div>
            <div className="flex-1 text-center space-y-2 font-en">
              <div className="text-[15px] font-medium text-[#222222]">
                {speakingPhase === "select"
                  ? "Selection Time"
                  : speakingPhase === "prep"
                  ? "Preparation Time"
                  : speakingPhase === "recording"
                  ? "Recording..."
                  : "Recording Complete"}
              </div>
              {speakingPhase === "select" || speakingPhase === "prep" ? (
                <div className="text-[24px] font-bold text-[#0d5692] font-mono tabular-nums">
                  {!isStepImageReady ? (
                    <span className="text-xs font-sans text-[#53565a] animate-pulse">Loading visual...</span>
                  ) : (
                    formatClock(speakingSecondsLeft)
                  )}
                </div>
              ) : speakingPhase === "recording" ? (
                <div className="space-y-1.5">
                  <div
                    className={`text-[24px] font-bold font-mono tabular-nums ${
                      speakingSecondsLeft <= 10 ? "text-[#cc0000]" : "text-[#111827]"
                    }`}
                  >
                    {formatClock(speakingSecondsLeft)}
                  </div>
                  <div className="w-full h-3.5 bg-[#e9eaec] border border-[#c6cbd1] overflow-hidden">
                    <div
                      className="h-full bg-[#0d1424] transition-all duration-300"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            0,
                            ((officialTiming.recordSeconds - speakingSecondsLeft) /
                              Math.max(1, officialTiming.recordSeconds)) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div className="text-xs text-[#53565a]">Moving to next task...</div>
              )}
            </div>
          </div>
        );

        return (
          <div
            dir="ltr"
            className={`p-6 sm:p-8 min-h-[580px] space-y-5 ${
              isS5TwoStage && speakingPhase !== "select" ? "bg-[#eef8f9]" : "bg-white"
            }`}
          >
            <h2 className="text-[22px] sm:text-[24px] font-normal text-[#004f4d] font-en">
              {formatSectionHeading("Speaking Task", task.task_number, task.title)}
            </h2>

            {isS5TwoStage ? (
              speakingPhase === "select" ? (
                <div className="space-y-4">
                  <div
                    data-selectable-study-text="true"
                    className="flex items-start gap-2 text-[15px] sm:text-[15.5px] font-bold text-[#0d5692] font-en leading-[1.85]"
                  >
                    <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-1 font-serif">
                      i
                    </span>
                    <div className="space-y-3.5">
                      {splitS5PromptParagraphs(task.compare_step1_prompt || task.prompt_text).map((para, pi) => (
                        <p key={pi} className="whitespace-pre-line">{para}</p>
                      ))}
                    </div>
                  </div>
                  <p className="text-[13px] font-bold text-[#222222] font-en">
                    If you do not choose, the computer will choose one for you. You do not need to speak for this part.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 border border-[#cccccc] bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#cccccc]">
                    {task.compare_options!.map((opt, oi) => {
                      const rawSpecs = Array.isArray(opt.specs) ? opt.specs.filter(Boolean) : [];
                      const priceDigits = (opt.price || "").replace(/[^0-9]/g, "");
                      const hasPriceInSpecs = opt.price
                        ? rawSpecs.some((x) => {
                            const xDigits = x.replace(/[^0-9]/g, "");
                            return priceDigits ? xDigits.includes(priceDigits) : x.toLowerCase().includes(opt.price!.toLowerCase());
                          })
                        : true;
                      const combinedSpecs = !hasPriceInSpecs && opt.price ? [opt.price, ...rawSpecs] : rawSpecs;
                      const seenSpecKeys = new Set<string>();
                      const displaySpecs = combinedSpecs.filter((sp) => {
                        const key = sp.toLowerCase().replace(/[^a-z0-9]/g, "");
                        if (!key || seenSpecKeys.has(key)) return false;
                        seenSpecKeys.add(key);
                        return true;
                      });
                      return (
                      <label
                        key={oi}
                        className={`p-4 cursor-pointer space-y-3 transition flex flex-col ${
                          s5SelectedChoice === oi ? "bg-[#eef8f9]/60" : "bg-white hover:bg-[#f7f7f7]"
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="radio"
                            name={`s5-choice-${task.section}`}
                            checked={s5SelectedChoice === oi}
                            onChange={() => setS5SelectedChoice(oi)}
                            className="w-[18px] h-[18px] accent-[#0d5bd9] cursor-pointer shrink-0"
                          />
                          <span className="font-bold text-[16px] text-[#111111] font-en leading-snug">
                            {opt.name}
                          </span>
                        </div>
                        <div className="w-full h-[260px] sm:h-[340px] lg:h-[380px] flex items-center justify-center bg-white overflow-hidden">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={opt.image_url}
                            alt={opt.name}
                            onLoad={() => setIsStepImageReady(true)}
                            onError={() => setIsStepImageReady(true)}
                            className="w-full h-full object-contain"
                          />
                        </div>
                        {displaySpecs.length > 0 && (
                          <ul className="list-disc pl-6 space-y-1.5 text-[15px] leading-relaxed text-[#222222] font-en">
                            {displaySpecs.map((sp, si) => (
                              <li key={si}>{sp}</li>
                            ))}
                          </ul>
                        )}
                      </label>
                    );})}
                  </div>
                  <div className="pt-2 flex justify-center">{renderBenchPrepSpeakingCard()}</div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div
                    data-selectable-study-text="true"
                    className="flex items-start gap-2 text-[15px] sm:text-[15.5px] font-bold text-[#0d5692] font-en leading-[1.85]"
                  >
                    <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-1 font-serif">
                      i
                    </span>
                    <div className="space-y-3.5">
                      {splitS5PromptParagraphs(task.compare_step2_prompt || task.prompt_text).map((para, pi) => (
                        <p key={pi} className="whitespace-pre-line">{para}</p>
                      ))}
                    </div>
                  </div>
                  {/* Exact BenchPrep Order: LEFT = Counter/Family's Choice, RIGHT = Your Choice */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 border border-[#cccccc] bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#cccccc]">
                    {task.compare_counter_option && (
                      <div className="p-5 space-y-3">
                        <div className="space-y-0.5">
                          <div className="text-[13px] font-bold uppercase tracking-wide text-[#0d5692] font-en">
                            {inferS5CounterBadge(task.compare_step1_prompt || task.prompt_text, task.compare_counter_option.badge)}
                          </div>
                          <div className="font-bold text-[16px] text-[#111111] font-en leading-snug">
                            {task.compare_counter_option.name}
                          </div>
                        </div>
                        <div className="flex justify-center">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={task.compare_counter_option.image_url}
                            alt={task.compare_counter_option.name}
                            onError={(e) => { e.currentTarget.style.display = "none"; }}
                            className="w-full h-[260px] sm:h-[340px] lg:h-[380px] object-contain"
                          />
                        </div>

                        {(() => {
                          const rawSpecs = Array.isArray(task.compare_counter_option.specs)
                            ? task.compare_counter_option.specs.filter(Boolean)
                            : [];
                          const pDigits = (task.compare_counter_option.price || "").replace(/[^0-9]/g, "");
                          const hasPrice = task.compare_counter_option.price
                            ? rawSpecs.some((x) =>
                                pDigits
                                  ? x.replace(/[^0-9]/g, "").includes(pDigits)
                                  : x.toLowerCase().includes(task.compare_counter_option!.price!.toLowerCase())
                              )
                            : true;
                          const combined = !hasPrice && task.compare_counter_option.price
                            ? [task.compare_counter_option.price, ...rawSpecs]
                            : rawSpecs;
                          const seen = new Set<string>();
                          const deduped = combined.filter((sp) => {
                            const k = sp.toLowerCase().replace(/[^a-z0-9]/g, "");
                            if (!k || seen.has(k)) return false;
                            seen.add(k);
                            return true;
                          });
                          return deduped.length > 0 ? (
                            <ul className="list-disc pl-6 space-y-1.5 text-[15px] leading-relaxed text-[#222222] font-en">
                              {deduped.map((sp, si) => (
                                <li key={si}>{sp}</li>
                              ))}
                            </ul>
                          ) : null;
                        })()}
                      </div>
                    )}
                    {chosenCard && (
                      <div className="p-5 space-y-3">
                        <div className="space-y-0.5">
                          <div className="text-[13px] font-bold uppercase tracking-wide text-emerald-700 font-en">
                            Your Choice
                          </div>
                          <div className="font-bold text-[16px] text-[#111111] font-en leading-snug">
                            {chosenCard.name}
                          </div>
                        </div>
                        <div className="flex justify-center">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={chosenCard.image_url}
                            alt={chosenCard.name}
                            onError={(e) => { e.currentTarget.style.display = "none"; }}
                            className="w-full h-[260px] sm:h-[340px] lg:h-[380px] object-contain"
                          />
                        </div>

                        {(() => {
                          const rawSpecs = Array.isArray(chosenCard.specs)
                            ? chosenCard.specs.filter(Boolean)
                            : [];
                          const pDigits = (chosenCard.price || "").replace(/[^0-9]/g, "");
                          const hasPrice = chosenCard.price
                            ? rawSpecs.some((x) =>
                                pDigits
                                  ? x.replace(/[^0-9]/g, "").includes(pDigits)
                                  : x.toLowerCase().includes(chosenCard.price!.toLowerCase())
                              )
                            : true;
                          const combined = !hasPrice && chosenCard.price
                            ? [chosenCard.price, ...rawSpecs]
                            : rawSpecs;
                          const seen = new Set<string>();
                          const deduped = combined.filter((sp) => {
                            const k = sp.toLowerCase().replace(/[^a-z0-9]/g, "");
                            if (!k || seen.has(k)) return false;
                            seen.add(k);
                            return true;
                          });
                          return deduped.length > 0 ? (
                            <ul className="list-disc pl-6 space-y-1.5 text-[15px] leading-relaxed text-[#222222] font-en">
                              {deduped.map((sp, si) => (
                                <li key={si}>{sp}</li>
                              ))}
                            </ul>
                          ) : null;
                        })()}
                      </div>
                    )}
                  </div>
                  <div className="pt-2 flex justify-center">{renderBenchPrepSpeakingCard()}</div>
                </div>
              )
            ) : (
              <div className="space-y-5">
                <div
                  data-selectable-study-text="true"
                  className="flex items-start gap-2 text-[15px] sm:text-[15.5px] font-bold text-[#0d5692] font-en pb-3 border-b border-[#e5e9ee] leading-[1.85]"
                >
                  <span className="w-5 h-5 rounded-full bg-[#0d5692] text-white text-[11px] font-black inline-flex items-center justify-center shrink-0 mt-1 font-serif">
                    i
                  </span>
                  <div className="flex-1">{renderFormattedSpeakingPrompt(task.task_number, task.prompt_text)}</div>
                </div>

                {task.image_url ? (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-7 bg-white border border-[#cccccc] p-2.5 flex items-center justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={task.image_url}
                        alt={task.title}
                        onLoad={() => setIsStepImageReady(true)}
                        onError={() => setIsStepImageReady(true)}
                        onClick={() => setZoomImageUrl(task.image_url || null)}
                        className="w-full h-auto max-h-[540px] object-contain cursor-zoom-in"
                      />
                    </div>
                    <div className="lg:col-span-5 flex flex-col items-center justify-start pt-4">
                      {renderBenchPrepSpeakingCard("max-w-[400px]")}
                    </div>
                  </div>
                ) : (
                  <div className="py-10 flex justify-center">
                    {renderBenchPrepSpeakingCard("max-w-[480px]")}
                  </div>
                )}
              </div>
            )}

            {micError && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-200" dir="rtl">
                {micError}
              </div>
            )}

            {savedRec && (
              <div className="p-3 border border-[#cccccc] bg-[#f5f5f5] space-y-1.5 max-w-md mx-auto">
                <div className="text-xs font-semibold text-[#222222] font-en">
                  Recorded Response ({savedRec.durationSec}s):
                </div>
                <audio controls src={savedRec.url} onError={(e) => { e.currentTarget.title = "Audio playback failed"; }} className="w-full h-9" />
              </div>
            )}
          </div>
        );
      })()}

      {/* ================= STEP: FINAL 4-SKILL REPORT ================= */}
      {currentStep.kind === "report" && (() => {
        const SKILL_FA_MAP: Record<string, string> = {
          listening: "Listening",
          reading: "Reading",
          writing: "Writing",
          speaking: "Speaking",
        };
        const ov = scoreSummary.overallSummary;
        const wAvg = scoreSummary.writingAvg;
        const sAvg = scoreSummary.speakingAvg;

        return (
        <div className="space-y-5" dir="rtl">
          <div className="p-6 rounded-2xl ui-card border border-card-border shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-card-border pb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shrink-0">
                  <Award className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-lg sm:text-xl font-black text-text-main">
                    کارنامه کامل آزمون ماک CELPIP
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-text-muted font-en" dir="ltr">{mock.title}</span>
                    {ov.overallClb !== null && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white font-bold">
                        <span>نمره کل:</span>
                        <bdi dir="ltr" className="font-en">CLB {ov.overallClb}</bdi>
                        {ov.isPartial && (
                          <span className="text-[10px] opacity-90">
                            (موقتی • {ov.scoredCount} از ۴ مهارت)
                          </span>
                        )}
                      </span>
                    )}
                    {ov.lowestClb !== null && ov.lowestSkill && (
                      <span
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 font-bold"
                        title="کمترین نمره در میان ۴ مهارت معیار اصلی امتیازدهی Express Entry است"
                      >
                        <span>کمترین مهارت (Express Entry):</span>
                        <bdi dir="ltr" className="font-en">
                          {SKILL_FA_MAP[ov.lowestSkill]} CLB {ov.lowestClb}
                        </bdi>
                      </span>
                    )}
                    {saveStatus === "saving" && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[11px] font-bold">
                        در حال ذخیره...
                      </span>
                    )}
                    {saveStatus === "saved" && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold">
                        ✓ ذخیره شده در حساب
                      </span>
                    )}
                    {saveStatus === "local_only" && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[11px] font-bold">
                        ذخیره محلی
                      </span>
                    )}
                    {saveStatus === "error" && (
                      <span
                        title={saveErrorMsg || "خطا در ذخیره در حساب کاربری"}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[11px] font-bold"
                      >
                        ⚠ خطا در ذخیره
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStepIdx(1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface border border-card-border text-xs font-bold text-text-main cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>مرور مجدد از ابتدا</span>
                </button>
                <Link
                  href={`/practice/celpip/mocks?mode=${modeParam}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--theme-primary)] text-white text-xs font-bold"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>بازگشت به ۲۸ آزمون ماک</span>
                </Link>
              </div>
            </div>

            {/* Prominent Top-Level Full AI Evaluation CTA (Writing + Speaking) + Live Per-Task Status */}
            <div className="p-4 rounded-xl bg-gradient-to-l from-indigo-50 via-blue-50 to-emerald-50 dark:from-indigo-950/40 dark:via-blue-950/30 dark:to-emerald-950/30 border border-indigo-200/80 dark:border-indigo-800/70 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-sm font-black text-text-main flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>ارزیابی هوشمند کامل Writing و Speaking</span>
                  </div>
                  <p className="text-xs text-text-muted">
                    با یک کلیک هر ۲ تسک رایتینگ و تمام تسک‌های ضبط‌شده اسپیکینگ (S1–S8) توسط AI نمره‌دهی و در کارنامه کل ثبت می‌شوند.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isBatchEvalAll || isBatchEvalWriting || isBatchEvalSpeaking}
                  onClick={handleEvaluateFullReportWithAi}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold shadow-md cursor-pointer transition shrink-0"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {isBatchEvalAll || isBatchEvalWriting || isBatchEvalSpeaking
                      ? "در حال ارزیابی کامل کارنامه با AI..."
                      : "ارزیابی کامل کارنامه با AI (Writing + Speaking)"}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1" dir="ltr">
                {mock.writing.map((wt) => {
                  const ev = aiWritingEval[wt.section];
                  const wc = (writingTexts[wt.section] || "").trim().split(/\s+/).filter(Boolean).length;
                  const statusText = ev?.loading
                    ? "Evaluating..."
                    : typeof ev?.numericScore === "number"
                    ? `CLB ${ev.numericScore}`
                    : ev?.error
                    ? "Error"
                    : wc >= 10
                    ? "Ready"
                    : "Empty";
                  const tone = ev?.loading
                    ? "bg-amber-100 text-amber-900 border-amber-300 animate-pulse"
                    : typeof ev?.numericScore === "number"
                    ? "bg-emerald-100 text-emerald-900 border-emerald-300"
                    : ev?.error
                    ? "bg-rose-100 text-rose-900 border-rose-300"
                    : wc >= 10
                    ? "bg-white text-slate-700 border-slate-300"
                    : "bg-slate-100 text-slate-500 border-slate-200";
                  return (
                    <span
                      key={wt.section}
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-en font-bold ${tone}`}
                    >
                      W{wt.task_number}: {statusText}
                    </span>
                  );
                })}
                {mock.speaking.map((st) => {
                  const rec = speakingRecordings[st.section];
                  const ev = aiSpeakingEval[st.section];
                  const statusText = ev?.loading
                    ? ev.stage === "transcribing"
                      ? "Transcribing..."
                      : "Evaluating..."
                    : typeof ev?.numericScore === "number"
                    ? `CLB ${ev.numericScore}`
                    : ev?.error
                    ? "Error"
                    : rec
                    ? `Recorded (${rec.durationSec}s)`
                    : "Not recorded";
                  const tone = ev?.loading
                    ? "bg-amber-100 text-amber-900 border-amber-300 animate-pulse"
                    : typeof ev?.numericScore === "number"
                    ? "bg-blue-100 text-blue-900 border-blue-300"
                    : ev?.error
                    ? "bg-rose-100 text-rose-900 border-rose-300"
                    : rec
                    ? "bg-white text-slate-700 border-slate-300"
                    : "bg-slate-100 text-slate-400 border-slate-200";
                  return (
                    <span
                      key={st.section}
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-en font-bold ${tone}`}
                    >
                      S{st.task_number}: {statusText}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* 4-Skill Score Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 rounded-xl bg-violet-50/70 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-800 space-y-1">
                <div className="text-xs font-bold text-violet-700 dark:text-violet-300">Listening</div>
                <div className="text-2xl font-black text-text-main font-en" dir="ltr">
                  {scoreSummary.lEst.label}
                </div>
                <div className="text-xs text-text-muted" dir="ltr">
                  {scoreSummary.lCorrect} / {scoreSummary.lTotal}
                </div>
                <div className="text-[10px] text-text-muted/80">برآورد تقریبی جدول Paragon</div>
              </div>

              <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-1">
                <div className="text-xs font-bold text-amber-700 dark:text-amber-300">Reading</div>
                <div className="text-2xl font-black text-text-main font-en" dir="ltr">
                  {scoreSummary.rEst.label}
                </div>
                <div className="text-xs text-text-muted">
                  <bdi dir="ltr" className="font-en">
                    {scoreSummary.rCorrect} / {scoreSummary.rTotal}
                  </bdi>
                  {scoreSummary.rTotal < 38 && (
                    <span className="mr-1 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                      (معادل‌سازی به ۳۸)
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-text-muted/80">برآورد تقریبی جدول Paragon</div>
              </div>

              <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">Writing</span>
                  {wAvg.clb !== null && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 font-bold">
                      تخمین AI
                    </span>
                  )}
                </div>
                <div className="text-2xl font-black text-text-main font-en" dir="ltr">
                  {wAvg.clb !== null ? `CLB ${wAvg.clb} / 12` : "—"}
                </div>
                <div className="text-xs text-text-muted font-en" dir="ltr">
                  W1: {scoreSummary.w1Words}w • W2: {scoreSummary.w2Words}w
                </div>
                <div className="text-[10px] text-text-muted/80">
                  {wAvg.clb !== null
                    ? `${wAvg.gradedCount} از ۲ تسک ارزیابی‌شده`
                    : "در انتظار ارزیابی AI در بخش زیر"}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-blue-700 dark:text-blue-300">Speaking</span>
                  {sAvg.clb !== null && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-600/15 text-blue-700 dark:text-blue-300 font-bold">
                      تخمین AI
                    </span>
                  )}
                </div>
                <div className="text-2xl font-black text-text-main font-en" dir="ltr">
                  {sAvg.clb !== null ? `CLB ${sAvg.clb} / 12` : `${scoreSummary.sRecorded}/${scoreSummary.sTotal}`}
                </div>
                <div className="text-xs text-text-muted">
                  {sAvg.clb !== null
                    ? `${sAvg.gradedCount} ارزیابی‌شده از ${scoreSummary.sRecorded} ضبط‌شده`
                    : `${scoreSummary.sRecorded} از ${scoreSummary.sTotal} تسک ضبط‌شده`}
                </div>
                <div className="text-[10px] text-text-muted/80">
                  {sAvg.clb !== null ? "میانگین تسک‌های ارزیابی‌شده" : "قابل ارزیابی با AI در بخش زیر"}
                </div>
              </div>
            </div>
          </div>

          {/* Writing & Speaking Review + AI Evaluation */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-5 rounded-2xl ui-card border border-card-border space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-black text-text-main">📝 مرور پاسخ‌های Writing و ارزیابی AI</h3>
                <button
                  type="button"
                  disabled={isBatchEvalWriting}
                  onClick={handleEvaluateAllWritingInReport}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer transition"
                >
                  {isBatchEvalWriting ? "در حال ارزیابی هر دو..." : "✨ ارزیابی هر دو رایتینگ با AI"}
                </button>
              </div>
              {mock.writing.map((wt) => {
                const ansText = writingTexts[wt.section] || "";
                const evalInfo = aiWritingEval[wt.section];
                return (
                  <div key={wt.section} className="p-3.5 rounded-xl bg-surface border border-card-border space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-text-main font-en" dir="ltr">{wt.title}</span>
                      <button
                        type="button"
                        disabled={Boolean(evalInfo?.loading) || isBatchEvalWriting}
                        onClick={() => handleEvaluateWritingInReport(wt)}
                        className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer shrink-0"
                      >
                        {evalInfo?.loading ? "در حال ارزیابی..." : "✨ ارزیابی با AI"}
                      </button>
                    </div>
                    {evalInfo && !evalInfo.loading && (
                      <div
                        className={`p-3 rounded-lg border space-y-2 text-xs ${
                          evalInfo.error
                            ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
                            : "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-text-main"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-extrabold text-emerald-700 dark:text-emerald-300">
                            نمره (تخمین AI):{" "}
                            <bdi dir="ltr" className="font-en">{evalInfo.score}</bdi>
                          </span>
                        </div>
                        {evalInfo.error ? (
                          <p>{evalInfo.error}</p>
                        ) : (
                          <>
                            {evalInfo.subScores && evalInfo.subScores.length > 0 && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                                {evalInfo.subScores.slice(0, 4).map((sub, si) => (
                                  <div
                                    key={si}
                                    className="p-2 rounded bg-card border border-card-border/80 space-y-0.5"
                                  >
                                    <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                                      <span className="font-en truncate" dir="ltr">{sub.criterion}</span>
                                      <span className="font-en text-emerald-600 dark:text-emerald-400 shrink-0" dir="ltr">
                                        {sub.score}/{sub.max_score}
                                      </span>
                                    </div>
                                    {sub.feedback && (
                                      <p className="text-[11px] text-text-muted leading-snug">{sub.feedback}</p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                            {evalInfo.strengths && evalInfo.strengths.length > 0 && (
                              <div className="text-[11px] leading-relaxed">
                                <strong className="text-emerald-700 dark:text-emerald-300">نقاط قوت: </strong>
                                {evalInfo.strengths.slice(0, 2).join(" • ")}
                              </div>
                            )}
                            {evalInfo.improvements && evalInfo.improvements.length > 0 && (
                              <div className="text-[11px] leading-relaxed">
                                <strong className="text-amber-700 dark:text-amber-300">پیشنهاد بهبود: </strong>
                                {evalInfo.improvements.slice(0, 2).join(" • ")}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                    <p className="text-xs text-text-muted whitespace-pre-line" dir="ltr">
                      {ansText || "(پاسخی نوشته نشده است)"}
                    </p>
                    {wt.sample_answer && (
                      <details className="text-xs">
                        <summary className="cursor-pointer font-bold text-indigo-600 dark:text-indigo-400">
                          نمایش نمونه پاسخ استاندارد (Sample Answer)
                        </summary>
                        <p className="mt-2 p-2.5 rounded-lg bg-card border border-card-border whitespace-pre-line" dir="ltr">
                          {wt.sample_answer}
                        </p>
                      </details>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="p-5 rounded-2xl ui-card border border-card-border space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-black text-text-main">🎙️ مرور و ارزیابی AI فایل‌های Speaking</h3>
                <button
                  type="button"
                  disabled={isBatchEvalSpeaking || scoreSummary.sRecorded === 0}
                  onClick={handleEvaluateAllSpeakingInReport}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer transition"
                >
                  {isBatchEvalSpeaking ? "در حال ارزیابی..." : "✨ ارزیابی همه اسپیکینگ‌ها با AI"}
                </button>
              </div>
              {mock.speaking.map((st) => {
                const rec = speakingRecordings[st.section];
                const spEval = aiSpeakingEval[st.section];
                return (
                  <div key={st.section} className="p-3 rounded-xl bg-surface border border-card-border space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                      <span className="font-en" dir="ltr">{st.title}</span>
                      <div className="flex items-center gap-2">
                        <span className={rec ? "text-emerald-600 dark:text-emerald-400" : "text-text-muted"}>
                          {rec ? `ضبط شده (${rec.durationSec}s)` : "ضبط نشده"}
                        </span>
                        {rec && (
                          <button
                            type="button"
                            disabled={Boolean(spEval?.loading) || isBatchEvalSpeaking}
                            onClick={() => handleEvaluateSpeakingTaskInReport(st)}
                            className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer"
                          >
                            {spEval?.loading
                              ? spEval.stage === "transcribing"
                                ? "پیاده‌سازی متن..."
                                : "ارزیابی AI..."
                              : "✨ ارزیابی با AI"}
                          </button>
                        )}
                      </div>
                    </div>
                    {rec && (
                      <audio
                        controls
                        src={rec.url}
                        onError={(e) => {
                          e.currentTarget.title = "Audio playback failed";
                        }}
                        className="w-full h-9"
                      />
                    )}
                    {spEval && !spEval.loading && (
                      <div
                        className={`p-3 rounded-lg border space-y-2 text-xs ${
                          spEval.error
                            ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
                            : "bg-blue-50/70 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800 text-text-main"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-extrabold text-blue-700 dark:text-blue-300">
                            نمره (تخمین AI):{" "}
                            <bdi dir="ltr" className="font-en">{spEval.score}</bdi>
                          </span>
                          {typeof spEval.wpm === "number" && spEval.wpm > 0 && (
                            <span dir="ltr" className="text-[11px] font-en text-text-muted">
                              {spEval.wpm} WPM
                            </span>
                          )}
                        </div>
                        {spEval.error ? (
                          <p>{spEval.error}</p>
                        ) : (
                          <>
                            {spEval.subScores && spEval.subScores.length > 0 && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {spEval.subScores.slice(0, 4).map((sub, si) => (
                                  <div
                                    key={si}
                                    className="p-2 rounded bg-card border border-card-border/80 space-y-0.5"
                                  >
                                    <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                                      <span className="font-en truncate" dir="ltr">{sub.criterion}</span>
                                      <span className="font-en text-blue-600 dark:text-blue-400 shrink-0" dir="ltr">
                                        {sub.score}/{sub.max_score}
                                      </span>
                                    </div>
                                    {sub.feedback && (
                                      <p className="text-[11px] text-text-muted leading-snug">{sub.feedback}</p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                            {spEval.strengths && spEval.strengths.length > 0 && (
                              <div className="text-[11px] leading-relaxed">
                                <strong className="text-emerald-700 dark:text-emerald-300">نقاط قوت: </strong>
                                {spEval.strengths.slice(0, 2).join(" • ")}
                              </div>
                            )}
                            {spEval.improvements && spEval.improvements.length > 0 && (
                              <div className="text-[11px] leading-relaxed">
                                <strong className="text-amber-700 dark:text-amber-300">پیشنهاد بهبود: </strong>
                                {spEval.improvements.slice(0, 2).join(" • ")}
                              </div>
                            )}
                            {spEval.transcript && (
                              <details className="text-[11px]">
                                <summary className="cursor-pointer font-bold text-blue-700 dark:text-blue-300">
                                  نمایش متن پیاده‌شده (Transcript)
                                </summary>
                                <p
                                  dir="ltr"
                                  className="mt-1.5 p-2 rounded bg-card border border-card-border text-text-muted whitespace-pre-line"
                                >
                                  {spEval.transcript}
                                </p>
                              </details>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Listening & Reading Full Answer Key + Transcripts */}
          <div className="p-5 rounded-2xl ui-card border border-card-border space-y-4">
            <h3 className="text-sm font-black text-text-main">
              🔍 پاسخ‌نامه کامل Listening و Reading به همراه متن مکالمات (Transcripts)
            </h3>
            <div className="space-y-3">
              {mock.listening.map((lp) => {
                const ansMap = listeningAnswers[lp.section] || {};
                const partRight = lp.items.filter((it) => ansMap[it.id] === it.correct_index).length;
                return (
                  <details key={lp.section} className="p-3.5 rounded-xl bg-surface border border-card-border">
                    <summary className="cursor-pointer font-bold text-xs sm:text-sm flex items-center justify-between">
                      <span className="font-en" dir="ltr">{lp.title}</span>
                      <span className="text-violet-600 font-mono">{partRight}/{lp.items.length}</span>
                    </summary>
                    <div className="mt-3 space-y-2 text-xs" dir="ltr">
                      {lp.items.map((it, i) => {
                        const u = ansMap[it.id];
                        const ok = u === it.correct_index;
                        return (
                          <div key={it.id} className="p-2 rounded bg-card border border-card-border flex items-center justify-between gap-2">
                            <span className="truncate">
                              <strong>Q{i + 1}:</strong> {it.question_transcript || it.prompt || `Question ${i + 1}`}
                            </span>
                            <span className={`shrink-0 font-bold ${ok ? "text-emerald-600" : "text-rose-600"}`}>
                              You: {u !== undefined ? optionLetters[u] : "—"} | Key: {optionLetters[it.correct_index]}
                            </span>
                          </div>
                        );
                      })}
                      {lp.transcript && (
                        <div className="p-4 rounded bg-card border border-card-border text-text-muted text-[15px] sm:text-[15.5px] leading-[1.85] space-y-3.5">
                          <strong className="text-text-main text-xs uppercase block">Audio Transcript:</strong>
                          <FormattedListeningTranscript text={lp.transcript} />
                        </div>
                      )}
                    </div>
                  </details>
                );
              })}

              {mock.reading.map((rp) => {
                const ansMap = readingAnswers[rp.section] || {};
                const gradable = rp.items.filter((it) => it.correct_index !== null);
                const partRight = gradable.filter((it) => ansMap[it.id] === it.correct_index).length;
                return (
                  <details key={rp.section} className="p-3.5 rounded-xl bg-surface border border-card-border">
                    <summary className="cursor-pointer font-bold text-xs sm:text-sm flex items-center justify-between">
                      <span className="font-en" dir="ltr">{rp.title}</span>
                      <span className="text-amber-600 font-mono">{partRight}/{gradable.length}</span>
                    </summary>
                    <div className="mt-3 space-y-2 text-xs" dir="ltr">
                      {rp.items.map((it) => {
                        const u = ansMap[it.id];
                        const ok = it.correct_index !== null && u === it.correct_index;
                        return (
                          <div key={it.id} className="p-2 rounded bg-card border border-card-border flex items-center justify-between gap-2">
                            <span className="truncate">
                              <strong>Q{it.number}:</strong> {it.prompt}
                            </span>
                            <span className={`shrink-0 font-bold ${it.correct_index === null ? "text-slate-400" : ok ? "text-emerald-600" : "text-rose-600"}`}>
                              You: {u !== undefined ? optionLetters[u] : "—"} | Key: {it.correct_index !== null ? optionLetters[it.correct_index] : "N/A"}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </details>
                );
              })}
            </div>
          </div>
        </div>
        );
      })()}

        </div>

        {/* Official Bottom Silver-Grey Footer Bar (44px) */}
        <div
          dir="ltr"
          className="min-h-[44px] px-4 py-1.5 bg-gradient-to-b from-[#eeeef3] to-[#d7dbe0] border-t border-[#c6cbd1] flex flex-wrap items-center justify-between gap-2 select-none"
        >
          <div className="flex items-center gap-2">
            {stepIdx > 0 && currentStep.kind !== "report" ? (
              <button
                type="button"
                onClick={handleSaveAndExit}
                className="px-3 py-1 bg-white hover:bg-slate-50 text-[#333333] border border-[#b8bec6] rounded-none text-xs font-semibold cursor-pointer transition"
                title="ذخیره محل فعلی آزمون و خروج به لیست ماک‌ها (بدون ثبت نمره)"
              >
                💾 Save &amp; Exit (ذخیره و خروج)
              </button>
            ) : (
              <Link
                href="/practice/celpip/mocks"
                className="px-3 py-1 bg-white hover:bg-slate-50 text-[#333333] border border-[#b8bec6] rounded-none text-xs font-semibold transition"
              >
                ← Back to 28 Mocks
              </Link>
            )}

            {ENABLE_ADMIN_QA_NAV && (
              <button
                type="button"
                onClick={() => setShowPracticeNavigator((p) => !p)}
                className="px-2.5 py-1 bg-white hover:bg-slate-50 text-[#1d557e] border border-[#b8bec6] rounded-none text-[11px] font-bold cursor-pointer"
              >
                QA Jump ({stepIdx + 1}/{steps.length}) {showPracticeNavigator ? "▲" : "▼"}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {ENABLE_ADMIN_QA_NAV && stepIdx > 0 && (
              <button
                type="button"
                onClick={handlePrevStep}
                className="px-4 py-1 bg-[#0d5bd9] hover:bg-[#0046b8] text-white border border-[#0a4ab5] rounded-[2px] text-[13px] font-medium cursor-pointer transition"
              >
                Back
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Official BenchPrep Unanswered Item Confirmation Modal */}
      {showUnansweredModal && (
        <div
          dir="ltr"
          className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center pt-16 p-4 font-en"
        >
          <div className="bg-white w-full max-w-[560px] border border-[#cccccc] shadow-xl">
            <div className="px-5 py-3.5 border-b border-[#e5e5e5] flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#111111]">Unanswered Item</h3>
              <button
                type="button"
                onClick={() => setShowUnansweredModal(false)}
                className="text-[#888888] hover:text-[#222222] text-lg leading-none cursor-pointer"
              >
                ×
              </button>
            </div>
            <div className="px-5 py-5 text-[14px] text-[#222222] leading-relaxed">
              You have unfinished work on the page. On the official test you will not be able to return to answer any unanswered questions or tasks. Do you want to move to the next page?
            </div>
            <div className="px-5 py-3.5 border-t border-[#e5e5e5] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowUnansweredModal(false)}
                className="px-4 py-1.5 bg-white hover:bg-[#f2f2f2] border border-[#cccccc] text-[#222222] text-[13px] cursor-pointer"
              >
                No
              </button>
              <button
                type="button"
                onClick={proceedNextStep}
                className="px-4 py-1.5 bg-[#0d5bd9] hover:bg-[#0046b8] border border-[#0a4ab5] text-white text-[13px] font-medium cursor-pointer"
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Diagram / Image Lightbox Modal */}
      {zoomImageUrl && (
        <div
          onClick={() => setZoomImageUrl(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4 cursor-zoom-out"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={zoomImageUrl}
            alt="Enlarged reading diagram"
            onError={(e) => { e.currentTarget.style.display = "none"; }}
            className="max-h-[92vh] max-w-[94vw] object-contain rounded-xl shadow-2xl border border-white/15 bg-white"
          />
        </div>
      )}
    </div>
  );
}
