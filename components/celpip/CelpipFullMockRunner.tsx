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
import StrictExamAudioPlayer from "@/components/common/StrictExamAudioPlayer";
import StrictExamVideoPlayer from "@/components/common/StrictExamVideoPlayer";
import { CelpipInlineDropdown, CelpipClozeText, type CelpipClozeItemRef } from "@/components/celpip/CelpipInlineDropdown";
import { formatReadingPassage } from "@/lib/formatReadingPassage";
import {
  clearCelpipMockCheckpoint,
  estimateCelpipClb,
  getCelpipMockCheckpoint,
  saveCelpipMockAttempt,
  saveCelpipMockCheckpoint,
  type CelpipMockTest,
  type MockInProgressCheckpoint,
  type MockListeningPart,
  type MockReadingPart,
  type MockSpeakingTask,
  type MockWritingTask,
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
  | { kind: "practice_task"; skill: "listening" | "reading" | "speaking" }
  | { kind: "listening"; part: MockListeningPart; index: number }
  | { kind: "reading"; part: MockReadingPart; index: number }
  | { kind: "writing"; task: MockWritingTask; index: number }
  | { kind: "mic_check" }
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

export default function CelpipFullMockRunner({
  mock,
}: CelpipFullMockRunnerProps) {
  const router = useRouter();
  const { setPracticeMode, setExamMode } = usePlatform();

  // Full Mock Exams run STRICTLY in Official Exam Simulator mode (no Practice Mode)
  const isSimulation = true;
  // Temporary Admin QA Navigation (Previous / Next / Jump across all mock steps for fast bug testing)
  const ENABLE_ADMIN_QA_NAV = true;
  const modeParam: "simulator" = "simulator";

  useEffect(() => {
    setPracticeMode("simulator");
    setExamMode("simulation");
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
        arr.push({ kind: "listening", part, index });
      });
    }
    if (mock.reading.length > 0) {
      arr.push({ kind: "skill_instructions", skill: "reading" });
      arr.push({ kind: "practice_task", skill: "reading" });
      mock.reading.forEach((part, index) => {
        arr.push({
          kind: "part_instructions",
          skill: "reading",
          partNumber: part.part_number,
          questionCount: part.items.length,
          durationSeconds: part.duration_seconds || 600,
        });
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
      mock.speaking.forEach((task, index) => arr.push({ kind: "speaking", task, index }));
    }
    arr.push({ kind: "report" });
    return arr;
  }, [mock]);

  const [stepIdx, setStepIdx] = useState<number>(0);
  const [savedCheckpoint, setSavedCheckpoint] = useState<MockInProgressCheckpoint | null>(null);
  const [practiceListeningChoice, setPracticeListeningChoice] = useState<number | undefined>(undefined);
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
  const [listeningChecked, setListeningChecked] = useState<Record<string, boolean>>({});
  const [showListeningTranscript, setShowListeningTranscript] = useState(false);
  const [revealedQText, setRevealedQText] = useState<Record<string, boolean>>({});
  const [micCheckUrl, setMicCheckUrl] = useState<string | null>(null);
  const [isMicCheckRecording, setIsMicCheckRecording] = useState<boolean>(false);

  const [readingAnswers, setReadingAnswers] = useState<Record<string, Record<string, number>>>({});
  const [readingChecked, setReadingChecked] = useState<Record<string, boolean>>({});
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

  const [writingTexts, setWritingTexts] = useState<Record<string, string>>({});
  const [writingSurveyChoice, setWritingSurveyChoice] = useState<"A" | "B">("A");
  const [aiWritingEval, setAiWritingEval] = useState<Record<string, { score: string; feedback: string; loading?: boolean }>>({});

  // Speaking state
  const [speakingPhase, setSpeakingPhase] = useState<"select" | "prep" | "recording" | "done">("prep");
  const [speakingSecondsLeft, setSpeakingSecondsLeft] = useState<number>(30);
  const [speakingRecordings, setSpeakingRecordings] = useState<Record<string, { url: string; durationSec: number }>>({});
  const [s5SelectedChoice, setS5SelectedChoice] = useState<number>(0);
  const [micError, setMicError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordStartTsRef = useRef<number>(0);

  // Module step countdown timer (Listening, Reading, Writing)
  const [stepTimerLeft, setStepTimerLeft] = useState<number>(0);
  const [timerSyncedStepIdx, setTimerSyncedStepIdx] = useState<number>(-1);
  const [isTimerPaused, setIsTimerPaused] = useState<boolean>(false);
  const [showPracticeNavigator, setShowPracticeNavigator] = useState<boolean>(false);
  const [savedReportSlug, setSavedReportSlug] = useState<string | null>(null);

  const stopActiveRecording = (sectionKey?: string) => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
      } catch {}
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (sectionKey) {
      setSpeakingPhase("done");
    }
  };

  // Reset per-step timers when stepIdx changes
  useEffect(() => {
    setShowListeningTranscript(false);
    setIsTimerPaused(false);
    setMicError(null);
    stopActiveRecording();

    const s = steps[stepIdx];
    if (!s) return;
    if (s.kind === "listening" || s.kind === "reading") {
      setStepTimerLeft(s.part.duration_seconds || 480);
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
      const hasS5Cards =
        s.task.task_number === 5 &&
        Array.isArray(s.task.compare_options) &&
        s.task.compare_options.length >= 2;
      if (hasS5Cards) {
        setSpeakingPhase("select");
        setSpeakingSecondsLeft(60);
      } else {
        setSpeakingPhase("prep");
        setSpeakingSecondsLeft(s.task.prep_seconds || 30);
      }
    }

    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepIdx]);

  // Countdown effect for Listening / Reading / Writing (guarded by timerSyncedStepIdx so entering a new step NEVER auto-skips!)
  useEffect(() => {
    if (
      currentStep.kind !== "listening" &&
      currentStep.kind !== "reading" &&
      currentStep.kind !== "writing"
    ) {
      return;
    }
    if (timerSyncedStepIdx !== stepIdx) return;
    if (!isSimulation && isTimerPaused) return;
    if (stepTimerLeft <= 0) {
      if (isSimulation && stepIdx < steps.length - 1) {
        setStepIdx((i) => Math.min(steps.length - 1, i + 1));
      }
      return;
    }
    const id = setInterval(() => {
      setStepTimerLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [currentStep.kind, isSimulation, isTimerPaused, stepTimerLeft, stepIdx, timerSyncedStepIdx, steps.length]);

  // Speaking prep / select / recording countdown
  const startSpeakingRecording = async (task: MockSpeakingTask) => {
    setMicError(null);
    setSpeakingPhase("recording");
    setSpeakingSecondsLeft(task.duration_seconds || 60);
    recordStartTsRef.current = Date.now();
    recordedChunksRef.current = [];

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMicError("مرورگر از ضبط صدا پشتیبانی نمی‌کند (تایمر بدون ضبط ادامه می‌یابد).");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: "audio/webm" });
        const url = URL.createObjectURL(blob);
        const dur = Math.max(1, Math.round((Date.now() - recordStartTsRef.current) / 1000));
        setSpeakingRecordings((prev) => ({
          ...prev,
          [task.section]: { url, durationSec: dur },
        }));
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

    if (speakingSecondsLeft <= 0) {
      if (speakingPhase === "select") {
        setSpeakingPhase("prep");
        setSpeakingSecondsLeft(currentStep.task.prep_seconds || 60);
      } else if (speakingPhase === "prep") {
        startSpeakingRecording(currentStep.task);
      } else if (speakingPhase === "recording") {
        stopActiveRecording(currentStep.task.section);
      }
      return;
    }

    const id = setInterval(() => {
      setSpeakingSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStep, speakingPhase, speakingSecondsLeft, isSimulation, isTimerPaused]);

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

    const lClb = estimateCelpipClb(lCorrect, lTotal);
    const rClb = estimateCelpipClb(rCorrect, rTotal);
    const avgClb = Math.round(((lClb + rClb) / 2) * 10) / 10;

    const w1Words = (writingTexts["celpip_w_task1"] || "").trim().split(/\s+/).filter(Boolean).length;
    const w2Words = (writingTexts["celpip_w_task2"] || "").trim().split(/\s+/).filter(Boolean).length;
    const sRecorded = mock.speaking.filter((t) => Boolean(speakingRecordings[t.section])).length;

    return {
      lCorrect,
      lTotal,
      lClb,
      rCorrect,
      rTotal,
      rClb,
      avgClb,
      w1Words,
      w2Words,
      sRecorded,
      sTotal: mock.speaking.length,
    };
  }, [mock, listeningAnswers, readingAnswers, writingTexts, speakingRecordings]);

  useEffect(() => {
    if (currentStep.kind === "report" && savedReportSlug !== mock.slug) {
      setSavedReportSlug(mock.slug);
      clearCelpipMockCheckpoint(mock.slug);
      setSavedCheckpoint(null);
      saveCelpipMockAttempt(mock.slug, {
        slug: mock.slug,
        completed_at: new Date().toISOString(),
        mode: "simulator",
        listening_correct: scoreSummary.lCorrect,
        listening_total: scoreSummary.lTotal,
        listening_clb: scoreSummary.lClb,
        reading_correct: scoreSummary.rCorrect,
        reading_total: scoreSummary.rTotal,
        reading_clb: scoreSummary.rClb,
        writing_words: [scoreSummary.w1Words, scoreSummary.w2Words],
        speaking_recorded: scoreSummary.sRecorded,
        speaking_total: scoreSummary.sTotal,
        average_objective_clb: scoreSummary.avgClb,
      });
    }
  }, [currentStep.kind, savedReportSlug, mock.slug, scoreSummary]);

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
        : `Speaking Task ${currentStep.task.task_number}`;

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
    setWritingSurveyChoice(savedCheckpoint.writingSurveyChoice || "A");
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
          : `Speaking Task ${currentStep.task.task_number}`;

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
    setWritingSurveyChoice("A");
    setStepIdx(1);
  };

  const handleEvaluateWritingInReport = async (task: MockWritingTask) => {
    const text = (writingTexts[task.section] || "").trim();
    if (text.split(/\s+/).filter(Boolean).length < 10) {
      setAiWritingEval((prev) => ({
        ...prev,
        [task.section]: { score: "—", feedback: "حداقل ۱۰ کلمه نوشته شده باشد تا ارزیابی AI انجام شود." },
      }));
      return;
    }
    setAiWritingEval((prev) => ({
      ...prev,
      [task.section]: { score: "...", feedback: "", loading: true },
    }));
    try {
      const res = await fetch("/api/ai/evaluate-writing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exam: "celpip",
          task_id: String(task.task_number),
          task_type: `CELPIP Writing ${task.title}`,
          prompt_text: task.prompt_text,
          user_response: text,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || data?.error || "خطا در ارزیابی");
      setAiWritingEval((prev) => ({
        ...prev,
        [task.section]: {
          score: `${data.overall_score ?? "-"}/12 (${data.estimated_clb_or_nclb || ""})`,
          feedback:
            (Array.isArray(data.strengths) ? data.strengths[0] : "") ||
            "ارزیابی کامل ثبت شد.",
        },
      }));
    } catch (err: any) {
      setAiWritingEval((prev) => ({
        ...prev,
        [task.section]: { score: "خطا", feedback: err?.message || "خطا در ارتباط با سرور AI" },
      }));
    }
  };

  const handlePrevStep = () => {
    stopActiveRecording();
    if (stepIdx > 0) {
      setStepIdx((i) => i - 1);
    }
  };

  const handleNextStep = () => {
    stopActiveRecording();
    if (stepIdx < steps.length - 1) {
      setStepIdx((i) => i + 1);
    }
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

    if (listeningSimQTimer <= 0) {
      if (qPos < segItems.length - 1) {
        setListeningSimQPos((prev) => ({ ...prev, [part.section]: qPos + 1 }));
        setListeningSimQTimer(30);
      } else if (segments.length > 1 && segIdx < segments.length - 1) {
        setListeningSegByPart((prev) => ({ ...prev, [part.section]: segIdx + 1 }));
        setListeningSimQPos((prev) => ({ ...prev, [part.section]: 0 }));
        setListeningSimQTimer(30);
      } else {
        handleNextStep();
      }
      return;
    }

    const t = setInterval(() => {
      setListeningSimQTimer((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStep, isSimulation, listeningSegByPart, listeningSimSegDone, listeningSimQPos, listeningSimQTimer]);

  const moduleProgressLabel = () => {
    if (currentStep.kind === "intro") return "معرفی و دستورالعمل کل آزمون";
    if (currentStep.kind === "skill_instructions")
      return CELPIP_OFFICIAL_SKILL_INSTRUCTIONS[currentStep.skill].titleEn;
    if (currentStep.kind === "part_instructions")
      return `${currentStep.skill === "listening" ? "Listening" : "Reading"} • Part ${currentStep.partNumber} Instructions`;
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
    <div className="max-w-6xl w-full mx-auto px-4 py-4 space-y-4 pb-20">
      {/* Top Exam Shell Header */}
      <div
        dir="rtl"
        className={`rounded-2xl border p-3.5 shadow-sm transition-colors ${
          isSimulation
            ? "bg-rose-950/90 text-rose-100 border-rose-800"
            : "bg-emerald-950/90 text-emerald-100 border-emerald-800"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {stepIdx > 0 && currentStep.kind !== "report" ? (
              <button
                type="button"
                onClick={handleSaveAndExit}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold shadow-xs cursor-pointer transition"
                title="ذخیره محل فعلی آزمون و خروج به لیست ماک‌ها (بدون ثبت نمره)"
              >
                <span>💾</span>
                <span>ذخیره و خروج</span>
              </button>
            ) : (
              <Link
                href="/practice/celpip/mocks"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-950/70 hover:bg-rose-900 text-xs font-bold text-white border border-rose-700/80"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>لیست ۲۸ ماک</span>
              </Link>
            )}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-en font-black text-sm text-white" dir="ltr">
                  {mock.title}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white/15 text-[11px] font-mono text-white" dir="ltr">
                  {moduleProgressLabel()}
                </span>
              </div>
              <p className="text-[11px] opacity-85 mt-0.5">
                🔒 آزمون رسمی ماک CELPIP (~۱۶۰ دقیقه) • حرکت متوالی • تک‌پخش صوت و ویدیو • ذخیره خودکار محل توقف
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {ENABLE_ADMIN_QA_NAV && (
              <div className="inline-flex items-center gap-1 bg-amber-500/20 border border-amber-400/50 p-1 rounded-xl" dir="ltr">
                <button
                  type="button"
                  disabled={stepIdx <= 0}
                  onClick={handlePrevStep}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900/80 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold cursor-pointer disabled:cursor-not-allowed transition"
                  title="بازگشت به مرحله قبل (بررسی مدیر)"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
                <span className="px-2 text-[11px] font-mono font-bold text-amber-200">
                  {stepIdx + 1}/{steps.length}
                </span>
                <button
                  type="button"
                  disabled={stepIdx >= steps.length - 1}
                  onClick={handleNextStep}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold cursor-pointer disabled:cursor-not-allowed transition"
                  title="رد کردن و رفتن به مرحله بعد (بررسی مدیر)"
                >
                  <span>Next</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {(currentStep.kind === "listening" ||
              currentStep.kind === "reading" ||
              currentStep.kind === "writing") && (
              <div
                dir="ltr"
                className={`px-3 py-1.5 rounded-xl font-mono text-xs font-bold flex items-center gap-1.5 border ${
                  stepTimerLeft <= 60
                    ? "bg-rose-600 text-white border-rose-400 animate-pulse"
                    : "bg-slate-900/80 text-white border-slate-700"
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{formatClock(stepTimerLeft)}</span>
              </div>
            )}
          </div>
        </div>

        {/* 4-Skill Module Bar */}
        <div className="mt-3 pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" dir="ltr">
            {activeModuleOrder.map((mod, mIdx) => {
              const isCurrent =
                currentStep.kind === mod ||
                (currentStep.kind === "skill_instructions" && currentStep.skill === mod) ||
                (currentStep.kind === "part_instructions" && currentStep.skill === mod) ||
                (currentStep.kind === "practice_task" && currentStep.skill === mod) ||
                (currentStep.kind === "mic_check" && mod === "speaking");
              const firstStepOfMod = steps.findIndex(
                (s) =>
                  (s.kind === "skill_instructions" && s.skill === mod) || s.kind === mod
              );
              const isPassed =
                currentStep.kind === "report" ||
                (firstStepOfMod !== -1 && stepIdx > firstStepOfMod && !isCurrent);

              const canJump = ENABLE_ADMIN_QA_NAV || !isSimulation;

              return (
                <button
                  key={mod}
                  type="button"
                  disabled={!canJump || firstStepOfMod === -1}
                  onClick={() => {
                    if (canJump && firstStepOfMod !== -1) {
                      stopActiveRecording();
                      setStepIdx(firstStepOfMod);
                    }
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize border transition ${
                    isCurrent
                      ? "bg-white text-slate-950 border-white shadow-xs"
                      : isPassed
                      ? "bg-white/20 text-white border-white/25"
                      : "bg-slate-900/50 text-white/75 border-white/15"
                  } ${canJump ? "cursor-pointer hover:bg-white/30" : "cursor-default"}`}
                >
                  {mIdx + 1}. {mod}
                </button>
              );
            })}
            <button
              type="button"
              disabled={!ENABLE_ADMIN_QA_NAV && isSimulation}
              onClick={() => {
                if (ENABLE_ADMIN_QA_NAV || !isSimulation) {
                  stopActiveRecording();
                  setStepIdx(steps.length - 1);
                }
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                currentStep.kind === "report"
                  ? "bg-amber-400 text-slate-950 border-amber-300"
                  : "bg-slate-900/50 text-white/75 border-white/15"
              } ${ENABLE_ADMIN_QA_NAV || !isSimulation ? "cursor-pointer hover:bg-white/30" : "cursor-default"}`}
            >
              5. Score Report
            </button>
          </div>

          {(ENABLE_ADMIN_QA_NAV || !isSimulation) && (
            <button
              type="button"
              onClick={() => setShowPracticeNavigator((p) => !p)}
              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/40 text-[11px] font-bold cursor-pointer"
            >
              {showPracticeNavigator ? "بستن فهرست مراحل ▲" : "پرش سریع مدیر (همه مراحل) ▼"}
            </button>
          )}
        </div>

        {/* Admin QA Free-Jump Drawer */}
        {(ENABLE_ADMIN_QA_NAV || !isSimulation) && showPracticeNavigator && (
          <div className="mt-2.5 p-3 rounded-xl bg-slate-900/90 border border-white/15 flex flex-wrap gap-1.5" dir="ltr">
            {steps.map((s, idx) => {
              const lbl =
                s.kind === "intro"
                  ? "Intro"
                  : s.kind === "skill_instructions"
                  ? `${s.skill.charAt(0).toUpperCase()}-Info`
                  : s.kind === "part_instructions"
                  ? `${s.skill.charAt(0).toUpperCase()}${s.partNumber}-Inst`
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
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold cursor-pointer transition ${
                    idx === stepIdx
                      ? "bg-amber-400 text-slate-950"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  {lbl}
                </button>
              );
            })}
          </div>
        )}
      </div>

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

      {/* ================= STEP: OFFICIAL SKILL INSTRUCTIONS ================= */}
      {currentStep.kind === "skill_instructions" && (() => {
        const info = CELPIP_OFFICIAL_SKILL_INSTRUCTIONS[currentStep.skill];
        return (
          <div className="p-6 rounded-2xl ui-card border border-rose-200 dark:border-rose-900/70 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-card-border pb-4" dir="ltr">
              <div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-900 text-white text-[11px] font-bold uppercase tracking-wider">
                  Official CELPIP-General
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-text-main font-en mt-2">
                  {info.titleEn}
                </h2>
                <p className="text-xs sm:text-sm font-semibold text-rose-800 dark:text-rose-300 mt-0.5" dir="rtl">
                  {info.titleFa}
                </p>
              </div>
              <div className="px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-900 dark:text-rose-200 font-en">
                ⏱ {info.approxTimeEn}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3" dir="ltr">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {info.partsSummaryEn}
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {info.bulletsEn.map((b, idx) => (
                  <li key={idx}>{b}</li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-rose-50/50 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/60 space-y-2" dir="rtl">
              <div className="text-xs font-extrabold text-rose-900 dark:text-rose-200">
                خلاصه راهنمای فارسی ({info.approxTimeFa}):
              </div>
              <ul className="list-disc pr-5 space-y-1 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {info.bulletsFa.map((b, idx) => (
                  <li key={idx}>{b}</li>
                ))}
              </ul>
            </div>

            <div className="flex justify-end pt-2 border-t border-card-border">
              <button
                type="button"
                onClick={handleNextStep}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-rose-900 hover:bg-rose-800 text-white text-sm font-bold shadow-md cursor-pointer transition"
              >
                <span>
                  {info.hasPracticeTask
                    ? currentStep.skill === "speaking"
                      ? "ادامه به تست میکروفون و سوال دستگرمی (Next)"
                      : "ادامه به سوال دستگرمی (Practice Task)"
                    : currentStep.skill === "reading"
                    ? "شروع بخش ۱ درک مطلب (Start Reading Part 1)"
                    : "شروع تسک ۱ نگارش (Start Writing Task 1)"}
                </span>
                <ChevronRight className="w-4 h-4 rtl:rotate-180" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* ================= STEP: PER-PART OFFICIAL INSTRUCTIONS ================= */}
      {currentStep.kind === "part_instructions" && (() => {
        const map =
          currentStep.skill === "listening"
            ? CELPIP_LISTENING_PART_INSTRUCTIONS
            : CELPIP_READING_PART_INSTRUCTIONS;
        const info = map[currentStep.partNumber];
        const mins = Math.max(1, Math.round(currentStep.durationSeconds / 60));
        return (
          <div className="p-6 rounded-2xl ui-card border border-rose-200 dark:border-rose-900/70 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-card-border pb-4" dir="ltr">
              <div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-900 text-white text-[11px] font-bold uppercase tracking-wider">
                  {currentStep.skill === "listening" ? "Listening Instructions" : "Reading Instructions"} • Part {currentStep.partNumber}
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-text-main font-en mt-2">
                  {info?.titleEn || `Part ${currentStep.partNumber} Instructions`}
                </h2>
                {info?.titleFa && (
                  <p className="text-xs sm:text-sm font-semibold text-rose-800 dark:text-rose-300 mt-0.5" dir="rtl">
                    {info.titleFa}
                  </p>
                )}
              </div>
              <div className="px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-900 dark:text-rose-200 font-en">
                ⏱ ~{mins} mins • {currentStep.questionCount} questions
              </div>
            </div>

            {info && (
              <>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2" dir="ltr">
                  <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-800 dark:text-slate-100 leading-relaxed font-medium">
                    {info.bodyEn.map((line, idx) => (
                      <li key={idx}>{line}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-3.5 rounded-xl bg-rose-50/50 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/60 text-xs text-slate-700 dark:text-slate-200 leading-relaxed" dir="rtl">
                  {info.bodyFa}
                </div>
              </>
            )}

            <div className="flex justify-end pt-2 border-t border-card-border">
              <button
                type="button"
                onClick={handleNextStep}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-rose-900 hover:bg-rose-800 text-white text-sm font-bold shadow-md cursor-pointer transition"
              >
                <span>
                  شروع بخش {currentStep.partNumber} ({currentStep.skill === "listening" ? "Start Listening" : "Start Reading"} Part {currentStep.partNumber})
                </span>
                <ChevronRight className="w-4 h-4 rtl:rotate-180" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* ================= STEP: UNSCORED PRACTICE TASK ================= */}
      {currentStep.kind === "practice_task" && currentStep.skill === "listening" && (
        <div className="p-6 rounded-2xl ui-card border border-amber-300 dark:border-amber-800 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-card-border pb-3" dir="ltr">
            <div>
              <span className="px-2.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 text-[11px] font-black uppercase">
                Practice Task • Not Scored
              </span>
              <h2 className="text-lg font-black text-text-main font-en mt-1">
                {CELPIP_LISTENING_PRACTICE_TASK.title}
              </h2>
            </div>
            <span className="text-xs font-bold text-amber-700 dark:text-amber-300" dir="rtl">
              سوال دستگرمی بدون نمره (آشنایی با پخش صوت)
            </span>
          </div>

          <div dir="ltr" className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 font-medium">
                {CELPIP_LISTENING_PRACTICE_TASK.instruction}
              </p>
              <StrictExamAudioPlayer
                key="listening-practice-task"
                textPrompt={CELPIP_LISTENING_PRACTICE_TASK.audioScript}
                lang="en"
                autoPlay
                label="Play Practice Audio"
              />
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {CELPIP_LISTENING_PRACTICE_TASK.question}
              </h3>
              <div className="space-y-2">
                {CELPIP_LISTENING_PRACTICE_TASK.options.map((opt, idx) => {
                  const chosen = practiceListeningChoice === idx;
                  const isCorrect = idx === CELPIP_LISTENING_PRACTICE_TASK.correctIndex;
                  const showResult = practiceListeningChoice !== undefined;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setPracticeListeningChoice(idx)}
                      className={`w-full p-2.5 rounded-xl border text-left text-xs sm:text-sm transition flex items-center gap-2 cursor-pointer ${
                        showResult && isCorrect
                          ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 font-bold"
                          : chosen && !isCorrect
                          ? "border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200"
                          : "border-slate-200 dark:border-slate-700 hover:border-rose-400"
                      }`}
                    >
                      <span className="w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-xs font-bold flex items-center justify-center">
                        {optionLetters[idx]}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t border-card-border">
            <button
              type="button"
              onClick={handleNextStep}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white text-xs sm:text-sm font-bold shadow-md cursor-pointer transition"
            >
              <span>شروع بخش ۱ رسمی Listening (Start Part 1)</span>
              <ChevronRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          </div>
        </div>
      )}

      {currentStep.kind === "practice_task" && currentStep.skill === "reading" && (
        <div className="p-6 rounded-2xl ui-card border border-amber-300 dark:border-amber-800 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-card-border pb-3" dir="ltr">
            <div>
              <span className="px-2.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 text-[11px] font-black uppercase">
                Practice Task • Not Scored
              </span>
              <h2 className="text-lg font-black text-text-main font-en mt-1">
                {CELPIP_READING_PRACTICE_TASK.title}
              </h2>
            </div>
            <span className="text-xs font-bold text-amber-700 dark:text-amber-300" dir="rtl">
              سوال دستگرمی بدون نمره (آشنایی با منوی کشویی)
            </span>
          </div>

          <div dir="ltr" className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-line font-sans">
              {CELPIP_READING_PRACTICE_TASK.passage}
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {CELPIP_READING_PRACTICE_TASK.instruction}
              </p>
              <div className="text-sm font-semibold text-slate-900 dark:text-white leading-9">
                <span>{CELPIP_READING_PRACTICE_TASK.statementPrefix} </span>
                <CelpipInlineDropdown
                  value={practiceReadingChoice}
                  options={CELPIP_READING_PRACTICE_TASK.options}
                  isRevealed={practiceReadingChoice !== undefined}
                  correctIndex={CELPIP_READING_PRACTICE_TASK.correctIndex}
                  onChange={(idx) => setPracticeReadingChoice(idx)}
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t border-card-border">
            <button
              type="button"
              onClick={handleNextStep}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white text-xs sm:text-sm font-bold shadow-md cursor-pointer transition"
            >
              <span>شروع بخش ۱ رسمی Reading (Start Part 1)</span>
              <ChevronRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          </div>
        </div>
      )}

      {currentStep.kind === "practice_task" && currentStep.skill === "speaking" && (
        <div className="p-6 rounded-2xl ui-card border border-amber-300 dark:border-amber-800 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-card-border pb-3" dir="ltr">
            <div>
              <span className="px-2.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 text-[11px] font-black uppercase">
                Practice Task • Not Scored
              </span>
              <h2 className="text-lg font-black text-text-main font-en mt-1">
                {CELPIP_SPEAKING_PRACTICE_TASK.title}
              </h2>
            </div>
            <span className="font-mono text-xs font-bold px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {practiceSpeakingPhase === "prep"
                ? `Preparation: 00:${String(practiceSpeakingSec).padStart(2, "0")}`
                : practiceSpeakingPhase === "recording"
                ? `🔴 Speaking: 00:${String(practiceSpeakingSec).padStart(2, "0")}`
                : "✓ Practice Complete"}
            </span>
          </div>

          <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2" dir="ltr">
            <div className="text-xs font-bold uppercase text-slate-500">
              Preparation: 30 seconds • Recording: 60 seconds
            </div>
            <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {CELPIP_SPEAKING_PRACTICE_TASK.prompt}
            </p>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300" dir="rtl">
            {CELPIP_SPEAKING_PRACTICE_TASK.tipsFa}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-card-border">
            <div className="flex items-center gap-2">
              {practiceSpeakingPhase === "prep" && (
                <button
                  type="button"
                  onClick={() => {
                    setPracticeSpeakingPhase("recording");
                    setPracticeSpeakingSec(CELPIP_SPEAKING_PRACTICE_TASK.recordSeconds);
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                >
                  شروع فوری صحبت کردن
                </button>
              )}
              {practiceSpeakingPhase === "recording" && (
                <button
                  type="button"
                  onClick={() => setPracticeSpeakingPhase("done")}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                >
                  پایان تمرین دستگرمی
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={handleNextStep}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white text-xs sm:text-sm font-bold shadow-md cursor-pointer transition"
            >
              <span>شروع تسک ۱ رسمی Speaking (Start Task 1)</span>
              <ChevronRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          </div>
        </div>
      )}

      {/* ================= STEP: LISTENING ================= */}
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
        const activeTranscript = (hasMultiSeg ? currentSeg?.transcript : "") || part.transcript || "";
        const partAnsMap = listeningAnswers[part.section] || {};
        const isPartChecked = !isSimulation && Boolean(listeningChecked[part.section]);

        const hasMedia = Boolean(part.video_url || activeAudioUrl);
        const isSimMediaDone =
          ENABLE_ADMIN_QA_NAV || !hasMedia || Boolean(listeningSimSegDone[part.section]?.[activeSegIdx]);

        const segEntries = part.items
          .map((item, idx) => ({ item, idx }))
          .filter(({ item }) => {
            if (!hasMultiSeg || isPartChecked) return true;
            return (item.segment_index ?? 0) === activeSegIdx;
          });

        const simQPos = listeningSimQPos[part.section] ?? 0;
        const visibleItems =
          isSimulation && isPart123 && !ENABLE_ADMIN_QA_NAV
            ? isSimMediaDone && segEntries[simQPos]
              ? [segEntries[simQPos]]
              : []
            : segEntries;

        const handleSimAdvanceP123 = () => {
          if (simQPos < segEntries.length - 1) {
            setListeningSimQPos((prev) => ({ ...prev, [part.section]: simQPos + 1 }));
            setListeningSimQTimer(30);
          } else if (hasMultiSeg && activeSegIdx < segments.length - 1) {
            setListeningSegByPart((prev) => ({ ...prev, [part.section]: activeSegIdx + 1 }));
            setListeningSimQPos((prev) => ({ ...prev, [part.section]: 0 }));
            setListeningSimQTimer(30);
          } else {
            handleNextStep();
          }
        };

        return (
          <div dir="ltr" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Left: Media */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3" dir="ltr">
                <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase flex items-center gap-1.5">
                  {part.video_url ? <Video className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
                  <span>{part.title}</span>
                </span>
                <span className="text-xs text-slate-500 font-mono">
                  Part {part.part_number} of {mock.listening.length}
                </span>
              </div>

              {activeImageUrl && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300" dir="rtl">
                    <ImageIcon className="w-3.5 h-3.5 text-indigo-500" />
                    <span>تصویر صحنه مکالمه (Official Scene)</span>
                  </div>
                  <img
                    src={activeImageUrl}
                    alt={`Listening Part ${part.part_number} scene`}
                    className="w-full max-h-60 object-contain rounded-lg bg-white"
                  />
                </div>
              )}

              {hasMultiSeg && (
                <div className="flex flex-wrap gap-1.5" dir="rtl">
                  {segments.map((seg, sIdx) => {
                    const disabled = isSimulation && !ENABLE_ADMIN_QA_NAV && sIdx !== activeSegIdx;
                    return (
                      <button
                        key={seg.audio_url || sIdx}
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          setListeningSegByPart((prev) => ({ ...prev, [part.section]: sIdx }))
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                          sIdx === activeSegIdx
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : disabled
                            ? "bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed border-slate-200 dark:border-slate-700"
                            : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 cursor-pointer"
                        }`}
                      >
                        بخش صوتی {sIdx + 1}
                      </button>
                    );
                  })}
                </div>
              )}

              {part.video_url ? (
                <StrictExamVideoPlayer
                  key={`${mock.slug}-${part.section}-vid`}
                  videoSrc={part.video_url}
                  isSimulation={isSimulation}
                  autoPlay
                  onPlaybackComplete={() =>
                    setListeningSimSegDone((prev) => ({
                      ...prev,
                      [part.section]: { ...(prev[part.section] || {}), [activeSegIdx]: true },
                    }))
                  }
                />
              ) : activeAudioUrl ? (
                <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800 space-y-2">
                  <div className="text-xs font-bold text-indigo-950 dark:text-indigo-200" dir="rtl">
                    {hasMultiSeg ? `فایل صوتی بخش ${activeSegIdx + 1}:` : "فایل صوتی رسمی مکالمه:"}
                  </div>
                  {isSimulation ? (
                    <StrictExamAudioPlayer
                      key={`${mock.slug}-${part.section}-seg${activeSegIdx}-sim`}
                      audioSrc={activeAudioUrl}
                      lang="en"
                      autoPlay
                      label="🔊 پخش فایل صوتی رسمی (یک‌بار)"
                      onPlaybackComplete={() =>
                        setListeningSimSegDone((prev) => ({
                          ...prev,
                          [part.section]: { ...(prev[part.section] || {}), [activeSegIdx]: true },
                        }))
                      }
                    />
                  ) : (
                    <audio
                      key={`${mock.slug}-${part.section}-seg${activeSegIdx}-prac`}
                      controls
                      preload="metadata"
                      src={activeAudioUrl}
                      className="w-full"
                    />
                  )}
                </div>
              ) : null}

              {activeTranscript && (
                isSimulation ? (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-1" dir="rtl">
                    <Lock className="w-5 h-5 text-slate-400 mx-auto" />
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      متن مکالمه در حالت شبیه‌ساز مخفی است (نمایش پس از پایان ماک در کارنامه)
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setShowListeningTranscript((p) => !p)}
                      className="w-full py-2 px-3.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 text-xs font-bold flex items-center justify-between cursor-pointer"
                      dir="rtl"
                    >
                      <span>{showListeningTranscript ? "مخفی کردن متن مکالمه" : "نمایش متن مکالمه (تمرین آزاد)"}</span>
                      {showListeningTranscript ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                    {showListeningTranscript && (
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs leading-relaxed whitespace-pre-line" dir="ltr">
                        {activeTranscript}
                      </div>
                    )}
                  </div>
                )
              )}
            </div>

            {/* Right: Questions */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
              {isSimulation && !isSimMediaDone && (
                <div dir="rtl" className="p-8 rounded-2xl border-2 border-dashed border-indigo-300 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/25 text-center space-y-2">
                  <Lock className="w-7 h-7 text-indigo-500 mx-auto" />
                  <div className="text-sm font-black text-slate-900 dark:text-white">
                    {isPart123
                      ? "مرحله ۱: گوش دادن به فایل صوتی مکالمه"
                      : part.video_url
                      ? "مرحله ۱: تماشای ویدیوی جلسه کاری"
                      : "مرحله ۱: گوش دادن به فایل صوتی"}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {isPart123
                      ? "ابتدا فایل صوتی را پخش کنید؛ بلافاصله پس از اتمام، سوالات صوتی یکی‌یکی نمایش داده می‌شوند."
                      : "پس از پایان پخش فایل صوتی/ویدیویی، منوهای کشویی (Drop-down) سوالات فعال خواهند شد."}
                  </p>
                </div>
              )}

              {isSimulation && isPart123 && isSimMediaDone && visibleItems.length > 0 && (
                <div dir="rtl" className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center justify-between text-xs font-bold text-amber-900 dark:text-amber-200">
                  <span>سوال {simQPos + 1} از {segEntries.length}</span>
                  <span dir="ltr" className="font-mono px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700">
                    00:{String(listeningSimQTimer).padStart(2, "0")}
                  </span>
                </div>
              )}

              {(!isSimulation || isSimMediaDone) && visibleItems.map(({ item, idx }) => {
                const selected = partAnsMap[item.id];
                const isQTextOpen = !isSimulation && Boolean(revealedQText[item.id]);
                const hasInlineBlank = isPart456 && item.prompt.includes("_____");

                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 space-y-3"
                  >
                    {part.audio_only_questions && item.question_audio_url ? (
                      <div className="space-y-2" dir="ltr">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 text-xs font-mono font-bold">
                              Q{idx + 1}
                            </span>
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1" dir="rtl">
                              <Volume2 className="w-3.5 h-3.5 text-indigo-500" />
                              <span>سوال صوتی</span>
                            </span>
                          </div>
                          {!isSimulation && item.question_transcript && (
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedQText((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                              }
                              className="text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                              dir="rtl"
                            >
                              {isQTextOpen ? "مخفی کردن متن" : "نمایش متن سوال"}
                            </button>
                          )}
                        </div>
                        {isSimulation ? (
                          <StrictExamAudioPlayer
                            key={`${mock.slug}-${part.section}-${item.id}-simq`}
                            audioSrc={item.question_audio_url}
                            label={`🔊 پخش سوال ${idx + 1} (یک‌بار)`}
                          />
                        ) : (
                          <audio
                            key={`${mock.slug}-${part.section}-${item.id}-pracq`}
                            controls
                            preload="none"
                            src={item.question_audio_url}
                            className="w-full h-9"
                          />
                        )}
                        {(isQTextOpen || isPartChecked) && item.question_transcript && (
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                            {item.question_transcript}
                          </p>
                        )}
                      </div>
                    ) : hasInlineBlank ? (
                      <div className="text-sm font-semibold text-slate-900 dark:text-white leading-8" dir="ltr">
                        <span className="px-2 py-0.5 mr-2 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 text-xs font-mono font-bold">
                          Q{idx + 1}
                        </span>
                        {item.prompt.split(/(_____)/).map((partStr, pIdx) =>
                          partStr === "_____" ? (
                            <CelpipInlineDropdown
                              key={pIdx}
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
                        )}
                      </div>
                    ) : (
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white" dir="ltr">
                        <span className="px-2 py-0.5 mr-2 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 text-xs font-mono">
                          Q{idx + 1}
                        </span>
                        {item.prompt}
                      </h3>
                    )}

                    {isPart456 ? (
                      !hasInlineBlank && (
                        <div dir="ltr">
                          <CelpipInlineDropdown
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
                            className="w-full"
                          />
                        </div>
                      )
                    ) : item.option_images && item.option_images.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" dir="ltr">
                        {item.option_images.map((imgUrl, optIdx) => {
                          const letter = optionLetters[optIdx] || String(optIdx + 1);
                          const isSel = selected === optIdx;
                          const isCorr = optIdx === item.correct_index;
                          let cls = "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60";
                          if (isSel) cls = "border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/50";
                          if (isPartChecked && isCorr) cls = "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50";
                          else if (isPartChecked && isSel && !isCorr) cls = "border-rose-500 bg-rose-50 dark:bg-rose-950/50";
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              onClick={() =>
                                setListeningAnswers((prev) => ({
                                  ...prev,
                                  [part.section]: { ...(prev[part.section] || {}), [item.id]: optIdx },
                                }))
                              }
                              className={`p-2 rounded-xl border text-left cursor-pointer space-y-1.5 ${cls}`}
                            >
                              <span className="inline-block px-2 py-0.5 rounded text-xs font-bold bg-slate-100 dark:bg-slate-700">
                                Option {letter}
                              </span>
                              <img src={imgUrl} alt={`Option ${letter}`} className="w-full h-32 object-contain rounded bg-white" />
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="space-y-1.5" dir="ltr">
                        {item.options.map((opt, optIdx) => {
                          const letter = optionLetters[optIdx] || String(optIdx + 1);
                          const isSel = selected === optIdx;
                          const isCorr = optIdx === item.correct_index;
                          let cls = "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 text-slate-800 dark:text-slate-200";
                          if (isSel) cls = "border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/50 text-indigo-950 dark:text-indigo-100";
                          if (isPartChecked && isCorr) cls = "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200";
                          else if (isPartChecked && isSel && !isCorr) cls = "border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200";
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              onClick={() =>
                                setListeningAnswers((prev) => ({
                                  ...prev,
                                  [part.section]: { ...(prev[part.section] || {}), [item.id]: optIdx },
                                }))
                              }
                              className={`w-full p-2.5 rounded-xl border text-left flex items-center gap-2.5 text-xs sm:text-sm cursor-pointer ${cls}`}
                            >
                              <span className={`w-6 h-6 rounded-lg font-bold text-xs flex items-center justify-center shrink-0 border ${isSel ? "bg-indigo-600 text-white border-indigo-600" : "bg-slate-100 dark:bg-slate-700 border-slate-200 dark:border-slate-600"}`}>
                                {letter}
                              </span>
                              <span className="flex-1">{opt}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2" dir="rtl">
                {!isSimulation && (
                  <button
                    type="button"
                    onClick={() => setListeningChecked((p) => ({ ...p, [part.section]: !p[part.section] }))}
                    className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold cursor-pointer"
                  >
                    {isPartChecked ? "بستن بررسی پاسخ‌ها" : "بررسی پاسخ‌های این بخش"}
                  </button>
                )}

                <div className="flex items-center gap-2 mr-auto">
                  {isSimulation && isPart123 ? (
                    isSimMediaDone && (
                      <button
                        type="button"
                        onClick={handleSimAdvanceP123}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer shadow-sm"
                      >
                        <span>
                          {simQPos < segEntries.length - 1
                            ? `سوال بعدی (${simQPos + 2}/${segEntries.length})`
                            : hasMultiSeg && activeSegIdx < segments.length - 1
                            ? `بخش صوتی ${activeSegIdx + 2}`
                            : "بخش بعدی (NEXT)"}
                        </span>
                        <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                      </button>
                    )
                  ) : hasMultiSeg && activeSegIdx < segments.length - 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setListeningSegByPart((prev) => ({ ...prev, [part.section]: activeSegIdx + 1 }))
                      }
                      className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                    >
                      ادامه به بخش صوتی بعدی ({activeSegIdx + 2}/{segments.length}) ←
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isSimulation && !isSimMediaDone}
                      onClick={handleNextStep}
                      className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-white text-xs font-bold shadow-sm ${
                        isSimulation && !isSimMediaDone
                          ? "bg-slate-400 cursor-not-allowed"
                          : "bg-[var(--theme-primary)] hover:opacity-90 cursor-pointer"
                      }`}
                    >
                      <span>مرحله بعدی (NEXT)</span>
                      <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                    </button>
                  )}
                </div>
              </div>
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
        const itemsByNum: Record<number, CelpipClozeItemRef> = {};
        part.items.forEach((it) => {
          itemsByNum[it.number] = {
            id: it.id,
            options: it.options,
            correctIndex: it.correct_index,
          };
        });
        const sortedItems = [...part.items].sort((a, b) => a.number - b.number);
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
          return (
            <div
              key={item.id}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2" dir="ltr">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug flex-1">
                  <span className="px-2 py-0.5 mr-2 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-xs font-mono">
                    Q{item.number}
                  </span>{" "}
                  {item.prompt}
                </h3>
                {isPart3 && (
                  <CelpipInlineDropdown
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
                    placeholder="—"
                  />
                )}
              </div>

              {!isPart3 && (
                <div dir="ltr">
                  <CelpipInlineDropdown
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
                    className="w-full"
                  />
                </div>
              )}
            </div>
          );
        };

        return (
          <div dir="ltr" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Left: Reading Passage & Diagram */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 overflow-y-auto max-h-[82vh]">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3" dir="ltr">
                <span className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4" />
                  <span>{part.title}</span>
                </span>
                <span className="text-xs text-slate-500 font-mono">
                  Part {part.part_number} of {mock.reading.length}
                </span>
              </div>

              {part.image_url && (
                <div className="w-full flex flex-col items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 p-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={part.image_url}
                    alt={`Reading Part ${part.part_number} diagram`}
                    onClick={() => setZoomImageUrl(part.image_url || null)}
                    className="w-full h-auto object-contain rounded-lg cursor-zoom-in transition hover:opacity-95"
                  />
                  <span className="mt-2 text-[11px] text-slate-500 font-medium">
                    🔍 برای بزرگ‌نمایی کامل روی تصویر کلیک کنید (Click diagram to enlarge)
                  </span>
                </div>
              )}

              {formattedPassage && !(part.part_number === 2 && part.image_url && formattedPassage.startsWith("Examine the informational diagram")) && (
                <div className="text-sm text-slate-800 dark:text-slate-100 leading-7 whitespace-pre-line bg-slate-50 dark:bg-slate-800/40 p-5 rounded-xl border border-slate-200 dark:border-slate-700" dir="ltr">
                  {formattedPassage}
                </div>
              )}

              {!inlineCloze && part.secondary_passage && (
                <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed bg-amber-50/50 dark:bg-amber-950/20 p-4 rounded-xl border border-amber-200/70 dark:border-amber-800/50 whitespace-pre-line" dir="ltr">
                  <div className="text-[11px] font-bold uppercase text-amber-700 dark:text-amber-400 mb-1.5">
                    Response / Companion Text:
                  </div>
                  {formatReadingPassage(part.secondary_passage, part.part_number)}
                </div>
              )}
            </div>

            {/* Right: Questions + Inline Drop-downs (Strictly ordered 1..N) */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 overflow-y-auto max-h-[82vh]">
              {beforeClozeItems.map(renderStandaloneReadingCard)}

              {inlineCloze && (
                <div className="p-4 rounded-xl border-2 border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/30 dark:bg-indigo-950/20 space-y-2">
                  <div className="text-xs font-bold text-indigo-800 dark:text-indigo-300" dir="rtl">
                    {part.part_number === 2
                      ? "🔽 تکمیل ایمیل با منوهای کشویی داخل متن (Drop-down Menus):"
                      : "🔽 تکمیل متن پاسخ / نظر با منوهای کشویی (Drop-down Menus):"}
                  </div>
                  <CelpipClozeText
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
              )}

              {afterClozeItems.map(renderStandaloneReadingCard)}

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2" dir="rtl">
                {!isSimulation && (
                  <button
                    type="button"
                    onClick={() => setReadingChecked((p) => ({ ...p, [part.section]: !p[part.section] }))}
                    className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold cursor-pointer"
                  >
                    {isPartChecked ? "بستن بررسی پاسخ‌ها" : "بررسی پاسخ‌های این بخش"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="mr-auto inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:opacity-90 text-white text-xs font-bold cursor-pointer shadow-sm"
                >
                  <span>مرحله بعدی (NEXT)</span>
                  <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================= STEP: WRITING ================= */}
      {currentStep.kind === "writing" && (() => {
        const task = currentStep.task;
        const val = writingTexts[task.section] || "";
        const wc = val.trim() ? val.trim().split(/\s+/).filter(Boolean).length : 0;

        return (
          <div dir="ltr" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3" dir="ltr">
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase flex items-center gap-1.5">
                  <PenTool className="w-4 h-4" />
                  <span>{task.title}</span>
                </span>
                {!isSimulation && task.email_tone && (
                  <span
                    dir="rtl"
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                      task.email_tone === "informal"
                        ? "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200 dark:bg-fuchsia-950/40 dark:text-fuchsia-300"
                        : "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300"
                    }`}
                  >
                    {task.email_tone === "informal" ? "💬 ایمیل غیررسمی" : "🏛️ ایمیل رسمی"}
                  </span>
                )}
              </div>

              <div className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-line bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-700" dir="ltr">
                {task.prompt_text}
                {task.email_bullets && task.email_bullets.length > 0 && (
                  <ul className="list-disc pl-5 mt-3 space-y-1 text-xs sm:text-sm">
                    {task.email_bullets.map((b, bi) => (
                      <li key={bi}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>

              {task.task_number === 2 && (
                <div className="space-y-2" dir="ltr">
                  <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    Choose ONE Survey Option:
                  </div>
                  <div className="space-y-2">
                    {(["A", "B"] as const).map((opt) => {
                      const desc =
                        opt === "A"
                          ? task.option_a || "Option A as described in the survey prompt."
                          : task.option_b || "Option B as described in the survey prompt.";
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setWritingSurveyChoice(opt)}
                          className={`w-full p-3 rounded-xl border-2 text-left text-xs transition cursor-pointer ${
                            writingSurveyChoice === opt
                              ? "bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-950 dark:text-indigo-100 border-indigo-600"
                              : "bg-surface text-text-main border-card-border hover:border-indigo-300"
                          }`}
                        >
                          <span className="font-black mr-1.5">Option {opt}:</span>
                          <span>{desc}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-200">متن پاسخ شما (Target: {task.min_words}–{task.max_words} words)</span>
                <span
                  dir="ltr"
                  className={`font-mono font-bold px-2.5 py-0.5 rounded-full ${
                    wc >= task.min_words && wc <= task.max_words
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                      : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {wc} words
                </span>
              </div>

              <textarea
                dir="ltr"
                value={val}
                onChange={(e) =>
                  setWritingTexts((prev) => ({ ...prev, [task.section]: e.target.value }))
                }
                onPaste={(e) => {
                  if (isSimulation) {
                    e.preventDefault();
                    alert("Pasting is disabled in official simulation mode.");
                  }
                }}
                placeholder="Type your response here..."
                className="w-full min-h-[340px] flex-1 p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[var(--theme-primary)]"
              />

              <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800" dir="rtl">
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:opacity-90 text-white text-xs font-bold cursor-pointer shadow-sm"
                >
                  <span>ذخیره و مرحله بعدی (NEXT)</span>
                  <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================= STEP: SPEAKING MIC CHECK ================= */}
      {currentStep.kind === "mic_check" && (
        <div className="p-6 rounded-2xl ui-card border border-card-border shadow-xs space-y-4" dir="rtl">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Mic className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-text-main">
                تست میکروفون پیش از شروع Speaking (Practice Microphone Check)
              </h2>
              <p className="text-xs text-text-muted mt-0.5">
                مطابق بخش Practice پیش از آزمون رسمی Speaking، می‌توانید ۴ ثانیه صدای خود را برای اطمینان از کارکرد میکروفون ضبط و پخش کنید.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={isMicCheckRecording}
              onClick={runMicCheckRecord}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white cursor-pointer transition ${
                isMicCheckRecording ? "bg-rose-600 animate-pulse" : "bg-blue-600 hover:bg-blue-700"
              }`}
            >
              <Mic className="w-4 h-4" />
              <span>{isMicCheckRecording ? "🔴 در حال ضبط تست ۴ ثانیه‌ای..." : "ضبط تست میکروفون (۴ ثانیه)"}</span>
            </button>

            {micCheckUrl && (
              <audio controls src={micCheckUrl} className="h-10 max-w-xs" />
            )}
          </div>

          {micError && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-200">
              {micError}
            </div>
          )}

          <div className="pt-3 border-t border-card-border flex justify-end">
            <button
              type="button"
              onClick={handleNextStep}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:opacity-90 text-white text-xs font-bold cursor-pointer shadow-sm"
            >
              <span>شروع Speaking Task 1</span>
              <ChevronRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          </div>
        </div>
      )}

      {/* ================= STEP: SPEAKING ================= */}
      {currentStep.kind === "speaking" && (() => {
        const task = currentStep.task;
        const isS5TwoStage =
          task.task_number === 5 &&
          Array.isArray(task.compare_options) &&
          task.compare_options.length >= 2;
        const chosenCard = isS5TwoStage ? task.compare_options![s5SelectedChoice] : null;
        const savedRec = speakingRecordings[task.section];

        return (
          <div className="p-5 sm:p-6 rounded-2xl ui-card border border-card-border shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-card-border pb-3">
              <div>
                <span className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase">
                  CELPIP Speaking • Task {task.task_number} of {mock.speaking.length}
                </span>
                <h2 className="text-base sm:text-lg font-extrabold text-text-main font-en" dir="ltr">
                  {task.title}
                </h2>
              </div>

              <div className="flex items-center gap-2" dir="rtl">
                <span
                  className={`px-3 py-1.5 rounded-xl font-mono text-xs font-bold border ${
                    speakingPhase === "recording"
                      ? "bg-rose-600 text-white border-rose-500 animate-pulse"
                      : "bg-surface text-text-main border-card-border"
                  }`}
                >
                  {speakingPhase === "select"
                    ? `انتخاب گزینه: ${formatClock(speakingSecondsLeft)}`
                    : speakingPhase === "prep"
                    ? `آماده‌سازی: ${formatClock(speakingSecondsLeft)}`
                    : speakingPhase === "recording"
                    ? `🔴 در حال ضبط: ${formatClock(speakingSecondsLeft)}`
                    : "✅ تکمیل شد"}
                </span>
              </div>
            </div>

            {isS5TwoStage ? (
              speakingPhase === "select" ? (
                <div className="space-y-4" dir="ltr">
                  <p className="text-sm font-medium text-text-main bg-surface p-3.5 rounded-xl border border-card-border">
                    {task.compare_step1_prompt || task.prompt_text}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {task.compare_options!.map((opt, oi) => (
                      <button
                        key={oi}
                        type="button"
                        onClick={() => setS5SelectedChoice(oi)}
                        className={`p-3 rounded-xl border-2 text-left transition cursor-pointer space-y-2 ${
                          s5SelectedChoice === oi
                            ? "border-blue-600 bg-blue-50/60 dark:bg-blue-950/30 ring-2 ring-blue-500/20"
                            : "border-card-border bg-surface hover:border-blue-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-text-main">
                            Option {oi === 0 ? "A" : "B"}: {opt.name}
                          </span>
                          {opt.price && (
                            <span className="px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-200 text-[11px] font-bold">
                              {opt.price}
                            </span>
                          )}
                        </div>
                        <img src={opt.image_url} alt={opt.name} className="w-full h-44 object-contain rounded-lg bg-white" />
                        {Array.isArray(opt.specs) && opt.specs.length > 0 && (
                          <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-text-muted">
                            {opt.specs.map((sp, si) => (
                              <li key={si}>{sp}</li>
                            ))}
                          </ul>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-4" dir="ltr">
                  <p className="text-sm font-medium text-text-main bg-surface p-3.5 rounded-xl border border-card-border">
                    {task.compare_step2_prompt || task.prompt_text}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {chosenCard && (
                      <div className="p-3 rounded-xl border-2 border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                            ✓ Your Choice: {chosenCard.name}
                          </span>
                          {chosenCard.price && (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold">
                              {chosenCard.price}
                            </span>
                          )}
                        </div>
                        <img src={chosenCard.image_url} alt={chosenCard.name} className="w-full h-44 object-contain rounded-lg bg-white" />
                        {Array.isArray(chosenCard.specs) && chosenCard.specs.length > 0 && (
                          <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-text-muted">
                            {chosenCard.specs.map((sp, si) => (
                              <li key={si}>{sp}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                    {task.compare_counter_option && (
                      <div className="p-3 rounded-xl border border-card-border bg-surface space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-text-muted">
                            Counter Option: {task.compare_counter_option.name}
                          </span>
                          {task.compare_counter_option.price && (
                            <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold">
                              {task.compare_counter_option.price}
                            </span>
                          )}
                        </div>
                        <img src={task.compare_counter_option.image_url} alt={task.compare_counter_option.name} className="w-full h-44 object-contain rounded-lg bg-white" />
                        {Array.isArray(task.compare_counter_option.specs) && task.compare_counter_option.specs.length > 0 && (
                          <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-text-muted">
                            {task.compare_counter_option.specs.map((sp, si) => (
                              <li key={si}>{sp}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            ) : (
              <div className="space-y-4" dir="ltr">
                <p className="text-sm sm:text-base text-text-main leading-relaxed bg-surface p-4 rounded-xl border border-card-border">
                  {task.prompt_text}
                </p>
                {task.image_url && (
                  <div className="p-3 rounded-xl bg-surface border border-card-border flex justify-center">
                    <img src={task.image_url} alt={task.title} className="max-h-72 object-contain rounded-lg bg-white" />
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
              <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2" dir="rtl">
                <div className="text-xs font-bold text-emerald-800 dark:text-emerald-200">
                  🎙️ صدای ضبط‌شده شما ({savedRec.durationSec} ثانیه):
                </div>
                <audio controls src={savedRec.url} className="w-full" />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-card-border" dir="rtl">
              <div className="flex flex-wrap items-center gap-2">
                {speakingPhase === "select" && (
                  <button
                    type="button"
                    onClick={() => {
                      setSpeakingPhase("prep");
                      setSpeakingSecondsLeft(task.prep_seconds || 60);
                    }}
                    className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
                  >
                    تأیید انتخاب و ورود به زمان آماده‌سازی ←
                  </button>
                )}
                {speakingPhase === "prep" && !isSimulation && (
                  <button
                    type="button"
                    onClick={() => startSpeakingRecording(task)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>شروع فوری ضبط (تمرین آزاد)</span>
                  </button>
                )}
                {speakingPhase === "recording" && (
                  <button
                    type="button"
                    onClick={() => stopActiveRecording(task.section)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>پایان ضبط</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleNextStep}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:opacity-90 text-white text-xs font-bold cursor-pointer shadow-sm"
              >
                <span>
                  {stepIdx === steps.length - 2 ? "پایان آزمون و مشاهده کارنامه نهایی" : "تسک بعدی (NEXT)"}
                </span>
                <ChevronRight className="w-4 h-4 rtl:rotate-180" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* ================= STEP: FINAL 4-SKILL REPORT ================= */}
      {currentStep.kind === "report" && (
        <div className="space-y-5" dir="rtl">
          <div className="p-6 rounded-2xl ui-card border border-card-border shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-card-border pb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md">
                  <Award className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-black text-text-main">
                    کارنامه کامل آزمون ماک CELPIP
                  </h2>
                  <p className="text-xs text-text-muted font-en" dir="ltr">
                    {mock.title} • Average Objective Score: CLB {scoreSummary.avgClb}
                  </p>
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

            {/* 4-Skill Score Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 rounded-xl bg-violet-50/70 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-800 space-y-1">
                <div className="text-xs font-bold text-violet-700 dark:text-violet-300">Listening</div>
                <div className="text-2xl font-black text-text-main font-en" dir="ltr">
                  CLB {scoreSummary.lClb}
                </div>
                <div className="text-xs text-text-muted">
                  {scoreSummary.lCorrect} صحیح از {scoreSummary.lTotal} سوال
                </div>
              </div>

              <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-1">
                <div className="text-xs font-bold text-amber-700 dark:text-amber-300">Reading</div>
                <div className="text-2xl font-black text-text-main font-en" dir="ltr">
                  CLB {scoreSummary.rClb}
                </div>
                <div className="text-xs text-text-muted">
                  {scoreSummary.rCorrect} صحیح از {scoreSummary.rTotal} سوال
                </div>
              </div>

              <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-1">
                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">Writing</div>
                <div className="text-lg font-black text-text-main font-en" dir="ltr">
                  {scoreSummary.w1Words}w / {scoreSummary.w2Words}w
                </div>
                <div className="text-xs text-text-muted">تکمیل شده با امکان ارزیابی هوشمند زیر</div>
              </div>

              <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-1">
                <div className="text-xs font-bold text-blue-700 dark:text-blue-300">Speaking</div>
                <div className="text-2xl font-black text-text-main font-en" dir="ltr">
                  {scoreSummary.sRecorded}/{scoreSummary.sTotal}
                </div>
                <div className="text-xs text-text-muted">تسک‌های ضبط‌شده قابل پخش در زیر</div>
              </div>
            </div>
          </div>

          {/* Writing & Speaking Review + AI Evaluation */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-5 rounded-2xl ui-card border border-card-border space-y-4">
              <h3 className="text-sm font-black text-text-main">📝 مرور پاسخ‌های Writing و نمونه پاسخ‌ها</h3>
              {mock.writing.map((wt) => {
                const ansText = writingTexts[wt.section] || "";
                const evalInfo = aiWritingEval[wt.section];
                return (
                  <div key={wt.section} className="p-3.5 rounded-xl bg-surface border border-card-border space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-text-main font-en" dir="ltr">{wt.title}</span>
                      <button
                        type="button"
                        disabled={Boolean(evalInfo?.loading)}
                        onClick={() => handleEvaluateWritingInReport(wt)}
                        className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        {evalInfo?.loading ? "در حال ارزیابی..." : "✨ تصحیح با AI"}
                      </button>
                    </div>
                    {evalInfo && !evalInfo.loading && (
                      <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-900 dark:text-emerald-200">
                        <strong>نمره AI:</strong> {evalInfo.score} — {evalInfo.feedback}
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
              <h3 className="text-sm font-black text-text-main">🎙️ مرور فایل‌های ضبط‌شده Speaking</h3>
              {mock.speaking.map((st) => {
                const rec = speakingRecordings[st.section];
                return (
                  <div key={st.section} className="p-3 rounded-xl bg-surface border border-card-border space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="font-en" dir="ltr">{st.title}</span>
                      <span className={rec ? "text-emerald-600" : "text-text-muted"}>
                        {rec ? `ضبط شده (${rec.durationSec}s)` : "ضبط نشده"}
                      </span>
                    </div>
                    {rec && <audio controls src={rec.url} className="w-full h-9" />}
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
                        <div className="p-3 rounded bg-card border border-card-border whitespace-pre-line text-text-muted">
                          <strong className="text-text-main block mb-1">Transcript:</strong>
                          {lp.transcript}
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
            className="max-h-[92vh] max-w-[94vw] object-contain rounded-xl shadow-2xl border border-white/15 bg-white"
          />
        </div>
      )}
    </div>
  );
}
