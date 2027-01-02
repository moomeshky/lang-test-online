"use client";

import { recordLocalQuestionAttempt } from "@/lib/submissionsRepo";
import React, { useState, useEffect, useRef, Suspense } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import {
  Sparkles,
  Loader2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  X,
  ShieldAlert,
  Sliders,
  Pause,
  Play,
  RotateCcw,
  BookOpen,
} from "lucide-react";
import ExamAudioRecorder from "@/components/common/ExamAudioRecorder";
import NaturalAudioPlayer from "@/components/common/NaturalAudioPlayer";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import LockedQuestionCard from "@/components/practice/LockedQuestionCard";
import { useQuestionAccessGate } from "@/components/practice/useQuestionAccessGate";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import SpeakingFeedbackCard from "@/components/practice/SpeakingFeedbackCard";
import type { SpeakingEvaluationResponse } from "@/app/api/ai/evaluate-speaking/route";
import { getSupabaseClient } from "@/lib/supabase";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { uploadSpeakingAudio } from "@/lib/storage/audioUpload";
import { useAIQuota } from "@/hooks/useAIQuota";
import { useIsOfficialSimulator } from "@/hooks/useIsOfficialSimulator";
import { usePlatform } from "@/components/PlatformContext";
import PteChartVisual from "@/components/practice/PteChartVisual";
import { AIQuotaBadge } from "@/components/practice/AIQuotaBadge";
import { QuotaExceededModal } from "@/components/practice/QuotaExceededModal";
import {
  loadQuestionsByTask,
  findTask,
  canonicalTaskCode,
  isVisualTaskCode,
  type ExamQuestion,
} from "@/lib/questionsRepo";
import {
  PTE_CORE_SPEAKING_SPECS,
  PTE_SPEAKING_SILENCE_AUTO_STOP_SECONDS,
  type PteSpeakingTaskSpec,
} from "@/data/pteCoreOfficialSpec";

const PTE_SPEAKING_METAS: Record<
  string,
  { title: string; faTitle: string; duration: string; desc: string }
> = {
  read_aloud: {
    title: "Read Aloud",
    faTitle: "روخوانی متن با تلفظ و روانی کلام طبیعی",
    duration: "30–40s prep • 30–40s rec",
    desc: "Read a short academic or workplace passage aloud naturally with proper pronunciation and oral fluency.",
  },
  repeat_sentence: {
    title: "Repeat Sentence",
    faTitle: "تکرار جمله بلافاصله پس از شنیدن فایل صوتی",
    duration: "40s max rec • No tone",
    desc: "Listen to a 3–9 second recording and repeat the exact sentence with matching rhythm and intonation.",
  },
  describe_image: {
    title: "Describe Image",
    faTitle: "توصیف نمودار، چارت یا شکل در ۴۰ ثانیه",
    duration: "25s prep • 40s rec",
    desc: "Analyze a chart, graph, map, or process illustration and describe its key trends within 40 seconds.",
  },
  respond_situation: {
    title: "Respond to a Situation",
    faTitle: "پاسخ گفتاری به موقعیت کاری/روزمره (اختصاصی PTE Core)",
    duration: "20s prep • 40s rec",
    desc: "Listen to and read a description of a situation. You will have 20 seconds to think about your answer, then 40 seconds to respond.",
  },
  answer_short_question: {
    title: "Answer Short Question",
    faTitle: "پاسخ کوتاه تک‌کلمه‌ای به پرسش عمومی",
    duration: "10s rec • No tone",
    desc: "Listen to a simple question and provide a direct, single-word or few-word accurate response.",
  },
};

function resolveOfficialSpeakingSpec(code: string): PteSpeakingTaskSpec {
  const c = (code || "").toLowerCase();
  if (c === "repeat_sentence" || c === "rs") return PTE_CORE_SPEAKING_SPECS.rs;
  if (c === "describe_image" || c === "di") return PTE_CORE_SPEAKING_SPECS.di;
  if (c === "respond_situation" || c === "respond_to_a_situation" || c === "rts")
    return PTE_CORE_SPEAKING_SPECS.rts;
  if (c === "answer_short_question" || c === "asq") return PTE_CORE_SPEAKING_SPECS.asq;
  return PTE_CORE_SPEAKING_SPECS.ra;
}

function isRespondSituationTask(code: string): boolean {
  return code === "respond_situation" || code === "rts";
}

function isRepeatOrAsqTask(code: string): boolean {
  return (
    code === "repeat_sentence" ||
    code === "rs" ||
    code === "answer_short_question" ||
    code === "asq"
  );
}

function getInitialStatusForTask(
  code: string
): "prep" | "ready" | "playing" | "recording" | "completed" | "idle" {
  // In official PTE Core Respond to a Situation, the prompt audio plays first, followed by 20s prep, then beep + 40s recording
  if (isRespondSituationTask(code)) return "playing";
  return "prep";
}

function getDefaultPrepSeconds(taskCode: string, fallback?: number): number {
  const spec = resolveOfficialSpeakingSpec(taskCode);
  if (spec.code === "rs" || spec.code === "asq") return 0;
  if (isRespondSituationTask(taskCode)) {
    if (fallback !== undefined && fallback !== 25 && fallback > 0) {
      return fallback;
    }
    return 20;
  }
  if (fallback !== undefined) return fallback;
  if (spec.code === "ra") return 35;
  return typeof spec.prepSeconds === "number" ? spec.prepSeconds : 25;
}

function getDefaultRecordSeconds(taskCode: string, fallback?: number): number {
  const spec = resolveOfficialSpeakingSpec(taskCode);
  if (spec.code === "rs") return 40;
  if (spec.code === "asq") return 10;
  if (fallback !== undefined) return fallback;
  return typeof spec.recordSeconds === "number" ? spec.recordSeconds : 40;
}

function PteCoreSpeakingContent() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const taskCode = params?.taskCode ? (params.taskCode as string) : "read_aloud";
  const canonical = canonicalTaskCode(taskCode, "pte", "speaking");
  const officialSpeakingSpec = resolveOfficialSpeakingSpec(canonical || taskCode);
  const foundTask = findTask(canonical);
  const taskDef = foundTask ? foundTask : findTask(taskCode);
  const taskMeta = PTE_SPEAKING_METAS[taskCode]
    ? PTE_SPEAKING_METAS[taskCode]
    : {
        title: taskDef?.title ? taskDef.title : taskCode,
        faTitle: taskDef?.titleFa ? taskDef.titleFa : "مهارت گفتاری پیرسون کور",
        duration: "40s",
        desc: taskDef?.desc
          ? taskDef.desc
          : "Complete this PTE Core speaking item following official exam specifications.",
      };

  const initialQParam = searchParams.get("q");
  const initialQidParam = searchParams.get("qid");
  const initialQParamRef = useRef<string | null>(initialQParam);
  const initialQidParamRef = useRef<string | null>(initialQidParam);
  const [view, setView] = useState<"catalog" | "runner">(
    initialQParam !== null || Boolean(initialQidParam) ? "runner" : "catalog"
  );
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(
    initialQParam ? (Number(initialQParam) ? Number(initialQParam) : 0) : 0
  );
  const [status, setStatus] = useState<
    "prep" | "ready" | "playing" | "recording" | "completed" | "idle"
  >(() => getInitialStatusForTask(taskCode));
  const [audioProgressPct, setAudioProgressPct] = useState(0);
  const [audioInstanceKey, setAudioInstanceKey] = useState(0);
  const [prepSeconds, setPrepSeconds] = useState(() =>
    getDefaultPrepSeconds(taskCode, taskDef?.prep)
  );
  const [recordSeconds, setRecordSeconds] = useState(() =>
    getDefaultRecordSeconds(taskCode, taskDef?.duration)
  );
  const [showTranscript, setShowTranscript] = useState(false);

  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [liveBrowserTranscript, setLiveBrowserTranscript] = useState<string>("");
  const [actualRecordedSec, setActualRecordedSec] = useState<number>(0);

  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evaluationResult, setEvaluationResult] =
    useState<SpeakingEvaluationResponse | null>(null);
  const [transcriptionResult, setTranscriptionResult] = useState<{
    transcript: string;
    wpm: number;
    pause_count: number;
    duration: number;
  } | null>(null);
  const [evaluationError, setEvaluationError] = useState<string | null>(null);
  const [showQuotaModal, setShowQuotaModal] = useState(false);

  const { quota, isLoading: quotaLoading, isExceeded, refreshQuota } =
    useAIQuota();

  const resetEvaluationState = () => {
    setRecordedBlob(null);
    setRecordedUrl(null);
    setLiveBrowserTranscript("");
    setActualRecordedSec(0);
    setIsEvaluating(false);
    setEvaluationResult(null);
    setTranscriptionResult(null);
    setEvaluationError(null);
    setAudioProgressPct(0);
  };

  useEffect(() => {
    let alive = true;
    const liveSp = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    if (!liveSp?.has("q") && !liveSp?.has("qid")) {
      setView("catalog");
    }
    setIsLoading(true);
    loadQuestionsByTask("pte", "speaking", taskCode).then((items) => {
      if (alive) {
        setQuestions(items);
        setIsLoading(false);
        if (items.length > 0) {
          const wantedQid = initialQidParamRef.current;
          const wantedQ = initialQParamRef.current;
          let startIdx =
            wantedQ !== null
              ? Math.min(Number(wantedQ) || 0, items.length - 1)
              : 0;
          if (wantedQid) {
            const foundById = items.findIndex((item) => item.id === wantedQid);
            if (foundById >= 0) startIdx = foundById;
          }
          setCurrentIndex(startIdx);
          const q = items[startIdx];
          setPrepSeconds(
            getDefaultPrepSeconds(taskCode, q.prep_seconds ?? taskDef?.prep)
          );
          setRecordSeconds(
            getDefaultRecordSeconds(
              taskCode,
              q.duration_seconds ?? taskDef?.duration
            )
          );
          setStatus(getInitialStatusForTask(taskCode));
          setShowTranscript(false);
        }
      }
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskCode, taskDef?.prep, taskDef?.duration]);

  useEffect(() => {
    if (view === "runner" && typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [view, currentIndex]);

  // Full unfiltered bank passed to TaskQuestionCatalog; activeQuestions holds the filtered/sorted sequence for Next/Prev
  const [activeQuestions, setActiveQuestions] = useState<ExamQuestion[]>([]);

  const {
    effectiveExamTier,
    allowedExams,
    examRestrictedByPlan,
    isQuestionLocked,
  } = useQuestionAccessGate(questions, "pte-core");
  const navQuestions = activeQuestions.length > 0 ? activeQuestions : questions;
  const navQuestionsRef = useRef<ExamQuestion[]>([]);

  useEffect(() => {
    navQuestionsRef.current = navQuestions;
  }, [navQuestions]);

  // 1-click Browser Back / Forward support
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = () => {
      const sp = new URLSearchParams(window.location.search);
      const nextQid = sp.get("qid");
      const nextQIdx = sp.get("q");
      if (!nextQid && nextQIdx === null) {
        resetEvaluationState();
        setShowTranscript(false);
        setIsPrepPaused(false);
        setView("catalog");
        return;
      }
      const list = navQuestionsRef.current;
      if (list.length === 0) return;
      let idx = nextQid ? list.findIndex((item) => item.id === nextQid) : -1;
      if (idx < 0 && nextQIdx !== null) {
        const parsed = Number(nextQIdx);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed < list.length) {
          idx = parsed;
        }
      }
      if (idx >= 0 && list[idx]) {
        const q = list[idx];
        resetEvaluationState();
        setShowTranscript(false);
        setIsPrepPaused(false);
        setCurrentIndex(idx);
        setPrepSeconds(
          getDefaultPrepSeconds(taskCode, q.prep_seconds ?? taskDef?.prep)
        );
        setRecordSeconds(
          getDefaultRecordSeconds(
            taskCode,
            q.duration_seconds ?? taskDef?.duration
          )
        );
        setAudioInstanceKey((k) => k + 1);
        setStatus(getInitialStatusForTask(taskCode));
        setView("runner");
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskCode, taskDef?.prep, taskDef?.duration]);

  const handleOrderedQuestionsChange = React.useCallback(
    (ordered: ExamQuestion[]) => {
      setActiveQuestions((prev) => {
        if (
          prev.length === ordered.length &&
          prev.every((item, i) => item.id === ordered[i]?.id)
        ) {
          return prev;
        }
        return ordered;
      });
    },
    []
  );

  const handleStartPractice = (idx: number, launchedQ: ExamQuestion) => {
    const list = navQuestionsRef.current.length > 0 ? navQuestionsRef.current : navQuestions;
    const q = launchedQ || list[idx];
    if (!q) return;
    const matchedIdx = list.findIndex((item) => item.id === q.id);
    const safeIdx = matchedIdx >= 0 ? matchedIdx : idx;
    resetEvaluationState();
    setShowTranscript(false);
    setIsPrepPaused(false);
    setCurrentIndex(safeIdx);
    setPrepSeconds(
      getDefaultPrepSeconds(taskCode, q.prep_seconds ?? taskDef?.prep)
    );
    setRecordSeconds(
      getDefaultRecordSeconds(taskCode, q.duration_seconds ?? taskDef?.duration)
    );
    setAudioInstanceKey((k) => k + 1);
    setStatus(getInitialStatusForTask(taskCode));
    setView("runner");
    const modeStr = isSimulation ? "simulator" : "practice";
    try {
      const qs = new URLSearchParams(
        typeof window !== "undefined" ? window.location.search : searchParams.toString()
      );
      qs.set("qid", q.id);
      qs.set("q", String(safeIdx));
      qs.set("mode", modeStr);
      window.history.pushState(null, "", `${window.location.pathname}?${qs.toString()}`);
    } catch {}
  };

  const handleBackToList = () => {
    resetEvaluationState();
    setShowTranscript(false);
    setIsPrepPaused(false);
    setView("catalog");
    const modeStr = isSimulation ? "simulator" : "practice";
    try {
      const qs = new URLSearchParams(
        typeof window !== "undefined" ? window.location.search : searchParams.toString()
      );
      qs.delete("q");
      qs.delete("qid");
      qs.set("mode", modeStr);
      window.history.replaceState(null, "", `${window.location.pathname}?${qs.toString()}`);
    } catch {}
  };

  const handleSelectIndex = (idx: number) => {
    if (!navQuestions[idx]) return;
    resetEvaluationState();
    setShowTranscript(false);
    setIsPrepPaused(false);
    setCurrentIndex(idx);
    const q = navQuestions[idx];
    setPrepSeconds(
      getDefaultPrepSeconds(taskCode, q.prep_seconds ?? taskDef?.prep)
    );
    setRecordSeconds(
      getDefaultRecordSeconds(taskCode, q.duration_seconds ?? taskDef?.duration)
    );
    setAudioInstanceKey((k) => k + 1);
    setStatus(getInitialStatusForTask(taskCode));
    const modeStr = isSimulation ? "simulator" : "practice";
    try {
      const qs = new URLSearchParams(
        typeof window !== "undefined" ? window.location.search : searchParams.toString()
      );
      qs.set("qid", q.id);
      qs.set("q", String(idx));
      qs.set("mode", modeStr);
      window.history.replaceState(null, "", `${window.location.pathname}?${qs.toString()}`);
    } catch {}
  };

  const handleSkipAudio = () => {
    setAudioProgressPct(0);
    setAudioInstanceKey((k) => k + 1);
    const currentItem = navQuestions[currentIndex];
    if (isRespondSituationTask(taskCode)) {
      setPrepSeconds(
        getDefaultPrepSeconds(
          taskCode,
          currentItem?.prep_seconds ?? taskDef?.prep
        )
      );
      setStatus("prep");
    } else {
      setRecordSeconds(
        getDefaultRecordSeconds(
          taskCode,
          currentItem?.duration_seconds ?? taskDef?.duration
        )
      );
      setStatus("recording");
    }
  };

  const handleSkipPrep = () => {
    setPrepSeconds(0);
    if (isRepeatOrAsqTask(taskCode)) {
      setStatus("playing");
    } else {
      setStatus("recording");
    }
  };

  const handlePromptAudioEnded = () => {
    const currentItem = questions[currentIndex];
    setAudioProgressPct(0);
    if (isRespondSituationTask(taskCode)) {
      // Respond to a Situation: After audio finishes, start 20-second preparation timer
      setPrepSeconds(
        getDefaultPrepSeconds(
          taskCode,
          currentItem?.prep_seconds ?? taskDef?.prep
        )
      );
      setStatus("prep");
      return;
    }
    if (isRepeatOrAsqTask(taskCode)) {
      setRecordSeconds(
        getDefaultRecordSeconds(
          taskCode,
          currentItem?.duration_seconds ?? taskDef?.duration
        )
      );
      setStatus("recording");
    }
  };

  const currentQ = navQuestions[currentIndex];
  const isSimulation = useIsOfficialSimulator();
  const { setPracticeMode, setExamMode } = usePlatform();
  const [isPrepPaused, setIsPrepPaused] = useState(false);
  const [showPracticeHelper, setShowPracticeHelper] = useState(false);

  const urlModeParam = (searchParams.get("mode") || "").trim().toLowerCase();
  const studyMode: "practice" | "exam" | "mock" =
    urlModeParam === "mock"
      ? "mock"
      : isSimulation || urlModeParam === "exam"
      ? "exam"
      : "practice";
  const isExamOrMock = studyMode === "exam" || studyMode === "mock";

  const handleSwitchMode = (targetMode: "practice" | "exam" | "mock") => {
    const nextSimulator = targetMode === "exam" || targetMode === "mock";
    if (nextSimulator) {
      setPracticeMode("simulator");
      setExamMode("simulation");
      setShowTranscript(false);
      setShowPracticeHelper(false);
      setIsPrepPaused(false);
    } else {
      setPracticeMode("practice");
      setExamMode("practice");
    }
    try {
      localStorage.setItem(
        "celpip_platform_mode",
        nextSimulator ? "simulator" : "practice"
      );
    } catch {
      // ignore
    }
    const modeStr = targetMode === "mock" ? "mock" : nextSimulator ? "simulator" : "practice";
    router.replace(
      `/practice/pte-core/speaking/${taskCode}?q=${currentIndex}&mode=${modeStr}`,
      { scroll: false }
    );
  };
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const questionImageUrl =
    currentQ?.content?.image_url || currentQ?.metadata?.image_url || "";
  const imageKeyElements =
    currentQ?.content?.image_key_elements || currentQ?.content?.key_points || [];
  const sampleAnswer = currentQ?.content?.sample_answer || "";
  const chartData = currentQ?.content?.chart_data;
  const isDescribeImage =
    taskCode === "describe_image" || taskCode === "di";
  const isAsqTask =
    taskCode === "answer_short_question" || taskCode === "asq";
  const isRepeatSentenceTask =
    taskCode === "repeat_sentence" || taskCode === "rs";
  const isReadAloudOrRepeatTask =
    taskCode === "read_aloud" ||
    taskCode === "ra" ||
    isRepeatSentenceTask;

  const rawPrompt = currentQ?.content?.prompt_text
    ? currentQ.content.prompt_text
    : currentQ?.content?.passage_text
    ? currentQ.content.passage_text
    : currentQ?.content?.audio_script;

  const promptText = rawPrompt
    ? rawPrompt
    : isDescribeImage
    ? "Look at the image below. In 25 seconds, please speak into the microphone and describe in detail what the image is showing. You will have 40 seconds to give your response."
    : taskCode === "respond_situation"
    ? "You ordered a product online for an urgent project, but it arrived two days late and is missing a vital cable. Call the customer service department, explain the issue, and demand an immediate replacement or refund."
    : isAsqTask
    ? "What do we call a medical specialist who treats diseases and conditions of the eyes?"
    : "Scientific research indicates that daily physical activity significantly enhances cognitive function, boosts metabolic rate, and reduces stress levels across all demographic groups.";

  const totalDuration = getDefaultRecordSeconds(
    taskCode,
    currentQ?.duration_seconds ?? taskDef?.duration
  );

  const handleEvaluate = async () => {
    if (isExceeded) {
      setShowQuotaModal(true);
      return;
    }
    if (!recordedBlob) return;
    setIsEvaluating(true);
    setEvaluationError(null);

    const normalizedExam = "pte-core";
    const currentTaskType = taskCode === "read_aloud" ? "read-aloud" : taskCode;
    const targetPassage = promptText;
    const effectiveDuration =
      actualRecordedSec > 0
        ? actualRecordedSec
        : Math.max(5, totalDuration - recordSeconds);

    try {
      let transcribedText = transcriptionResult?.transcript
        ? transcriptionResult.transcript.trim()
        : "";
      let wpm = transcriptionResult?.wpm ? transcriptionResult.wpm : 0;
      let pause_count = transcriptionResult?.pause_count
        ? transcriptionResult.pause_count
        : 0;
      let duration = transcriptionResult?.duration
        ? transcriptionResult.duration
        : effectiveDuration;

      if (!transcribedText) {
        const formData = new FormData();
        formData.append("file", recordedBlob, "speaking_recording.wav");
        formData.append("language", "en");
        formData.append("exam", normalizedExam);
        formData.append("duration", String(effectiveDuration));
        if (liveBrowserTranscript) {
          formData.append("transcript", liveBrowserTranscript);
        }

        let transRes = await fetch("/api/transcribe", {
          method: "POST",
          body: formData,
        });

        if (!transRes.ok) {
          transRes = await fetch("/api/ai/transcribe-audio", {
            method: "POST",
            body: formData,
          });
        }

        if (transRes.ok) {
          const transData = await transRes.json();
          transcribedText = transData.transcript
            ? String(transData.transcript).trim()
            : "";
          wpm = transData.wpm ? Number(transData.wpm) : 0;
          pause_count = transData.pause_count
            ? Number(transData.pause_count)
            : 0;
          duration = transData.duration
            ? Number(transData.duration)
            : effectiveDuration;
          setTranscriptionResult({
            transcript: transcribedText,
            wpm,
            pause_count,
            duration,
          });
        }
      }

      if (!transcribedText && liveBrowserTranscript) {
        transcribedText = liveBrowserTranscript.trim();
        const wc = transcribedText.split(/\s+/).filter(Boolean).length;
        wpm = Math.round((wc / Math.max(1, effectiveDuration)) * 60);
        setTranscriptionResult({
          transcript: transcribedText,
          wpm,
          pause_count: 0,
          duration: effectiveDuration,
        });
      }

      if (!transcribedText) {
        throw new Error(
          "صدایی در فایل ضبط‌شده تشخیص داده نشد. لطفاً میکروفون خود را بررسی کرده و هنگام ضبط، متن انگلیسی را با صدای واضح بخوانید."
        );
      }

      let userId: string | undefined;
      let token: string | undefined;

      const supabase = getSupabaseClient();
      if (supabase) {
        try {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (session?.user) {
            userId = session.user.id;
            token = session.access_token;
          }
        } catch {}
      }

      let audioUrl: string | undefined;
      try {
        const uploadRes = await uploadSpeakingAudio({
          blob: recordedBlob,
          exam: normalizedExam,
          taskId: taskCode,
          userId,
          authToken: token,
        });
        if (uploadRes.success && uploadRes.audioUrl) {
          audioUrl = uploadRes.audioUrl;
        }
      } catch {}

      const rawCorrectAnswer = currentQ?.content?.correct_answer;
      const normalizedCorrectAnswer = Array.isArray(rawCorrectAnswer)
        ? rawCorrectAnswer.join(", ")
        : rawCorrectAnswer || currentQ?.content?.sample_answer || "";

      const evaluationPayload = {
        exam: normalizedExam,
        question_id: currentQ?.id, // <--- ارسال شناسه دقیق سوال برای ثبت تاریخچه
        taskType: currentTaskType,
        task_id: taskCode,
        task_type: `PTE Core Speaking: ${taskMeta.title}`,
        transcript: transcribedText,
        targetText: targetPassage,
        prompt_text: targetPassage,
        is_visual_task: isVisualTaskCode(taskCode) || Boolean(questionImageUrl),
        image_key_elements: imageKeyElements,
        key_points: imageKeyElements,
        sample_answer: sampleAnswer || normalizedCorrectAnswer || undefined,
        correct_answer: normalizedCorrectAnswer,
        audioDuration: duration,
        wpm,
        pause_count,
        target_benchmark: "CLB 8",
        user_id: userId,
        audio_url: audioUrl,
      };

      const retryDelaysMs = [1500, 3000];
      let evalRes: Response | null = null;
      let evalData: any = null;
      for (let attempt = 0; attempt <= retryDelaysMs.length; attempt++) {
        try {
          evalRes = await fetch("/api/ai/evaluate-speaking", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify(evaluationPayload),
          });
          evalData = await evalRes.json().catch(() => ({}));
          const isRealQuota =
            evalData?.error === "QUOTA_EXCEEDED" ||
            evalData?.error === "quota_exceeded";
          if (evalRes.ok || isRealQuota) break;
          const isTransient = evalRes.status === 503 || evalRes.status === 429;
          if (!isTransient || attempt === retryDelaysMs.length) break;
          await new Promise((r) => setTimeout(r, retryDelaysMs[attempt]));
        } catch (netErr) {
          if (attempt === retryDelaysMs.length) throw netErr;
          await new Promise((r) => setTimeout(r, retryDelaysMs[attempt]));
        }
      }

      if (!evalRes || !evalRes.ok) {
        if (
          evalData?.error === "QUOTA_EXCEEDED" ||
          evalData?.error === "quota_exceeded" ||
          evalRes?.status === 429
        ) {
          setShowQuotaModal(true);
        }
        throw new Error(
          evalData?.message
            ? evalData.message
            : evalData?.error
            ? evalData.error
            : "خطا در ارزیابی گفتار"
        );
      }

      setEvaluationResult(evalData);
      if (currentQ?.id) {
        markQuestionAsSolved(currentQ.id);
        recordLocalQuestionAttempt({
          questionId: currentQ.id,
          score: evalData.overall_score,
          benchmarkLevel: evalData.estimated_benchmark,
          exam: normalizedExam,
        });
      }
      refreshQuota();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "خطا در ارتباط با سرویس ارزیابی هوش مصنوعی.";
      setEvaluationError(msg);
    } finally {
      setIsEvaluating(false);
    }
  };

  useEffect(() => {
    if (view !== "runner") return;
    let timer: NodeJS.Timeout;
    if (status === "prep" && prepSeconds > 0) {
      if (!isSimulation && isPrepPaused) return;
      timer = setInterval(() => setPrepSeconds((s) => s - 1), 1000);
    } else if (status === "prep" && prepSeconds === 0) {
      if (isRepeatOrAsqTask(taskCode)) {
        setStatus("playing");
      } else {
        setStatus("recording");
      }
    } else if (status === "recording" && recordSeconds > 0) {
      timer = setInterval(() => setRecordSeconds((s) => s - 1), 1000);
    } else if (status === "recording" && recordSeconds === 0) {
      setStatus("completed");
      if (currentQ?.id) markQuestionAsSolved(currentQ.id);
    }
    return () => clearInterval(timer);
  }, [view, status, prepSeconds, recordSeconds, taskCode, currentQ?.id, isSimulation, isPrepPaused]);

  const recordingProgress = Math.min(
    100,
    Math.round(((totalDuration - recordSeconds) / totalDuration) * 100)
  );
  const prepTotal = getDefaultPrepSeconds(
    taskCode,
    currentQ?.prep_seconds ?? taskDef?.prep
  );
  const prepProgress =
    prepTotal > 0
      ? Math.min(
          100,
          Math.max(0, Math.round(((prepTotal - prepSeconds) / prepTotal) * 100))
        )
      : 0;

  if (view === "catalog") {
    return (
      <TaskQuestionCatalog
        exam="pte-core"
        skill="speaking"
        taskId={taskCode}
        taskTitle={taskMeta.title}
        taskTitleFa={taskMeta.faTitle}
        taskBadge="PTE Core Speaking"
        taskBadgeFa="گفتاری پیرسون کور"
        taskDuration={taskMeta.duration}
        taskDescription={taskMeta.desc}
        questions={questions}
        isLoading={isLoading}
        backHref={`/practice/pte-core?skill=speaking&mode=${
          isSimulation ? "simulator" : "practice"
        }`}
        onStartPractice={handleStartPractice}
        onOrderedQuestionsChange={handleOrderedQuestionsChange}
      />
    );
  }

  const isRespondSituation = isRespondSituationTask(taskCode);
  const isReadAloudTask = taskCode === "read_aloud" || taskCode === "ra";
  const showAudioBar = [
    taskCode === "repeat_sentence",
    taskCode === "rs",
    taskCode === "answer_short_question",
    taskCode === "asq",
    isRespondSituation,
  ].some(Boolean);

  const canRevealHiddenText =
    !isSimulation || status === "completed" || Boolean(evaluationResult);

  const shouldHideManualStart = [
    status === "prep",
    status === "playing",
    status === "ready",
  ].some(Boolean);

  const speakingTemplateLines = isDescribeImage
    ? [
        "1. Introduction: The provided [chart / graph / layout map / process diagram] illustrates key information regarding [Title].",
        "2. Key Feature 1: Looking at the details, the most prominent feature is [Category A], which stands at [Value / Stage 1].",
        "3. Key Feature 2: In contrast / Moving to the next stage, [Category B] recorded [Value 2 / Stage 2], while [Category C] shows [lowest / final point].",
        "4. Conclusion: Overall, the diagram highlights a clear trend/structure in [Main Topic].",
      ]
    : isRespondSituation
    ? [
        "1. Greeting & Context: Hi [Name / Title], this is [My Name] calling regarding [the specific situation].",
        "2. Explaining the Issue: Unfortunately, [explain the unexpected problem or constraint clearly in one sentence].",
        "3. Actionable Solution / Request: Because of this, would it be possible to [state your polite request or alternative solution]?",
        "4. Polite Sign-off: Please let me know if that works for you, and thank you for your understanding!",
      ]
    : [];

  if (isQuestionLocked(currentQ as any)) {
    return (
      <div
        data-exam="pte-core"
        className="flex-1 flex flex-col gap-3.5 max-w-7xl w-full mx-auto px-4 py-3.5 pb-20"
      >
        {navQuestions.length > 0 && (
          <QuestionNavigatorBar
            currentIndex={currentIndex}
            totalCount={navQuestions.length}
            questions={navQuestions}
            onSelectIndex={handleSelectIndex}
            onBackToList={handleBackToList}
            backToListHref={`/practice/pte-core/speaking/${taskCode}?mode=${
              isSimulation ? "simulator" : "practice"
            }`}
            exam="pte-core"
            skill="speaking"
            taskId={taskCode}
            questionId={currentQ?.id}
            modeParam={isSimulation ? "simulator" : "practice"}
            isPrediction={currentQ?.is_prediction}
            difficulty={currentQ?.difficulty}
            questionNumber={currentQ?.question_number}
            title={currentQ?.title}
          />
        )}
        <LockedQuestionCard
          effectiveExamTier={effectiveExamTier}
          examRestrictedByPlan={examRestrictedByPlan}
          allowedExams={allowedExams}
          questionTitle={currentQ?.title}
          onBackToList={handleBackToList}
        />
      </div>
    );
  }

  return (
    <div
      data-exam="pte-core"
      className="flex-1 flex flex-col gap-3.5 max-w-7xl w-full mx-auto px-4 py-3.5 pb-20"
    >
      {navQuestions.length > 0 && (
        <QuestionNavigatorBar
          currentIndex={currentIndex}
          totalCount={navQuestions.length}
          questions={navQuestions}
          onSelectIndex={handleSelectIndex}
          onBackToList={handleBackToList}
          backToListHref={`/practice/pte-core/speaking/${taskCode}?mode=${
            isSimulation ? "simulator" : "practice"
          }`}
          exam="pte-core"
          skill="speaking"
          taskId={taskCode}
          questionId={currentQ?.id}
          modeParam={isSimulation ? "simulator" : "practice"}
          isPrediction={currentQ?.is_prediction}
          difficulty={currentQ?.difficulty}
          questionNumber={currentQ?.question_number}
          title={currentQ?.title}
        />
      )}

      {/* Compact Rules Hint Strip (Mode switcher sits directly above in UniversalPracticeBar) */}
      <div
        dir="rtl"
        className={`px-3.5 py-1.5 rounded-xl border text-[11px] flex items-center gap-2 ${
          isSimulation
            ? "border-indigo-500/40 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-950 dark:text-indigo-200"
            : "border-slate-200/80 dark:border-slate-800 bg-white/75 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300"
        }`}
      >
        {isSimulation ? (
          <ShieldAlert className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
        ) : (
          <Sliders className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
        )}
        <span className="font-medium">
          {isSimulation
            ? "شرایط شبیه‌ساز رسمی Pearson: تایمر بدون توقف، پخش تک‌بار صوت، قفل بودن متن مخفی تا پایان ضبط و تک‌بار بودن ضبط پاسخ."
            : "تمرین آزاد: امکان مکث/ریست/رد کردن تایمر آمادگی، پخش چندباره صوت، مشاهده متن مخفی، ترجمه فارسی، قالب و نمونه پاسخ."}
        </span>
      </div>

      {!isDescribeImage && (
        <div
          data-selectable-study-text="true"
          data-study-unlocked={evaluationResult ? "true" : undefined}
          dir="ltr"
          className="ltr-box ui-card !p-3 sm:!p-3.5 text-xs sm:text-sm leading-relaxed text-text-muted"
        >
          <span className="font-bold text-primary">PTE Core Instructions: </span>
          {(taskCode === "read_aloud" || taskCode === "ra") &&
            "Look at the text below. In 35 seconds, you must read this text aloud as naturally and clearly as possible. You have 35–40 seconds to read aloud."}
          {(taskCode === "repeat_sentence" || taskCode === "rs") &&
            "You will hear a sentence. Please repeat the sentence exactly as you hear it. You will hear the sentence only once."}
          {isRespondSituation &&
            "Listen to and read a description of a situation. You will have 20 seconds to think about your answer. Then you will hear a beep. You will have 40 seconds to answer the question. Please answer as completely as you can."}
          {(taskCode === "answer_short_question" || taskCode === "asq") &&
            "You will hear a question. Please give a simple and short answer to the question."}
        </div>
      )}

      <div
        dir={officialSpeakingSpec.officialUiLayout === "two_col_image_left_recorder_right" ? "ltr" : undefined}
        className={`ui-card !p-4 sm:!p-5 gap-4 ${
          officialSpeakingSpec.officialUiLayout === "two_col_image_left_recorder_right"
            ? "grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-start"
            : officialSpeakingSpec.officialUiLayout === "recorder_above_passage"
            ? "flex flex-col-reverse"
            : "flex flex-col"
        }`}
      >
        {/* Official Describe Image layout: Full-width instruction ABOVE the 2-column chart + recorder grid */}
        {officialSpeakingSpec.officialUiLayout === "two_col_image_left_recorder_right" &&
          promptText && (
            <div
              dir="ltr"
              data-selectable-study-text="true"
              className="lg:col-span-2 ltr-box px-4 py-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70"
            >
              <p className="font-en text-sm md:text-base font-medium leading-relaxed text-slate-800 dark:text-slate-100 select-text">
                {promptText}
              </p>
            </div>
          )}

        <div className="space-y-4">
          {/* Official RTS layout: Prompt text at top, Audio Player in the middle */}
          {officialSpeakingSpec.officialUiLayout === "prompt_top_audio_middle_recorder_bottom" &&
            promptText && (
              <div
                dir="ltr"
                data-selectable-study-text="true"
                className="ltr-box p-5 sm:p-6 bg-surface/60 rounded-xl border border-card-border"
              >
                <p className="font-en text-base sm:text-lg leading-relaxed text-text-main select-text font-medium">
                  {promptText}
                </p>
              </div>
            )}

          {showAudioBar && (
            <div className="pb-3 border-b border-card-border flex items-center justify-between flex-wrap gap-2">
              <NaturalAudioPlayer
                key={`audio_${currentQ?.id ? currentQ.id : currentIndex}_${audioInstanceKey}`}
                text={promptText}
                audioUrl={currentQ?.content?.audio_url || null}
                voice="en-CA-LiamNeural"
                allowReplay={!isSimulation}
                label={
                  isRespondSituation
                    ? isSimulation
                      ? "🔊 Situation Audio (Plays Once)"
                      : "🔊 Situation Audio Prompt"
                    : isSimulation
                    ? "🔊 Official Prompt Audio (Plays Once)"
                    : "🔊 Play Official Prompt Audio"
                }
                autoPlay={
                  isRespondSituation
                    ? status === "playing"
                    : isRepeatOrAsqTask(taskCode) &&
                      (status === "playing" ? true : prepSeconds === 0)
                }
                onStartPlaying={() => {
                  if (status !== "recording" && status !== "completed") {
                    setStatus("playing");
                  }
                }}
                onAutoplayBlocked={() => {
                  if (status !== "recording" && status !== "completed") {
                    setStatus("ready");
                  }
                }}
                onTimeUpdate={(_cur, _dur, pct) => {
                  if (status === "playing") {
                    setAudioProgressPct(pct);
                  }
                }}
                onEnded={handlePromptAudioEnded}
              />

              <div className="flex items-center gap-2">
                {isRespondSituation && (
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-surface border border-card-border text-text-muted font-en">
                    Official Limit: 40s (30–35s is ideal)
                  </span>
                )}

                {(isRepeatSentenceTask || isAsqTask) && canRevealHiddenText && (
                  <button
                    type="button"
                    onClick={() => setShowTranscript((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-surface hover:bg-surface/80 text-text-main border border-card-border transition cursor-pointer font-en"
                  >
                    {showTranscript ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-text-muted" />
                        <span>
                          {isAsqTask ? "🙈 Hide Question Text" : "Hide Transcript"}
                        </span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5 text-primary" />
                        <span>
                          {isAsqTask ? "👁️ View Question Text" : "View Transcript"}
                        </span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

          {(isRepeatSentenceTask || isAsqTask) &&
          (!showTranscript || !canRevealHiddenText) ? (
            <div className="flex flex-col items-center justify-center py-8 px-4 bg-surface rounded-xl border border-dashed border-card-border text-center gap-2">
              <p className="text-xs text-text-main font-medium font-en">
                {isAsqTask
                  ? "🎧 Listen carefully to the question. When the audio finishes, give a simple, short 1–3 word answer into the microphone."
                  : "🎧 Listen carefully. As soon as the audio finishes, repeat the exact sentence into the microphone."}
              </p>
              <span className="text-[11px] text-text-muted font-en">
                {isSimulation
                  ? "(Locked in Official Exam Simulator Mode until response is completed)"
                  : isAsqTask
                  ? "(Question text hidden — click 'View Question Text' above to reveal in Practice Mode)"
                  : "(Transcript hidden — click 'View Transcript' above to reveal in Practice Mode)"}
              </span>
            </div>
          ) : (
            <div dir="ltr" className="ltr-box space-y-4">
              {isDescribeImage && questionImageUrl ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => setZoomImageUrl(questionImageUrl)}
                      dir="rtl"
                      title="برای بزرگ‌نمایی روی تصویر کلیک کنید"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/60 text-slate-600 hover:text-indigo-700 dark:text-slate-300 dark:hover:text-indigo-300 border border-slate-200/80 dark:border-slate-700 text-[11px] font-medium transition cursor-pointer whitespace-nowrap"
                    >
                      <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>برای بزرگ‌نمایی کلیک کنید</span>
                    </button>
                  </div>
                  <div className="rounded-2xl bg-white p-3 sm:p-4 border border-slate-200/90 dark:border-slate-700 shadow-2xs flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={questionImageUrl}
                      alt={currentQ?.title || "Visual Prompt"}
                      onClick={() => setZoomImageUrl(questionImageUrl)}
                      className="max-h-[440px] w-auto max-w-full mx-auto rounded-lg object-contain cursor-zoom-in"
                    />
                  </div>
                </div>
              ) : isDescribeImage && chartData && chartData.series?.length > 0 ? (
                <PteChartVisual chart={chartData} />
              ) : null}

              {(() => {
                if (
                  isDescribeImage ||
                  officialSpeakingSpec.officialUiLayout === "two_col_image_left_recorder_right" ||
                  officialSpeakingSpec.officialUiLayout === "prompt_top_audio_middle_recorder_bottom"
                ) {
                  return null;
                }
                return (
                  <div data-selectable-study-text="true" className="p-5 sm:p-6 bg-surface/60 rounded-xl border border-card-border">
                    <p className="font-en text-base sm:text-lg leading-relaxed text-text-main select-text font-medium">
                      {promptText}
                    </p>
                  </div>
                );
              })()}
            </div>
          )}
        </div>

        <div
          dir="ltr"
          className="ltr-box rounded-xl border border-card-border bg-background/50 p-3.5 sm:p-4 space-y-3"
        >
          <div className="flex items-center justify-between flex-wrap gap-2.5 pb-2.5 border-b border-card-border">
            <div className="flex items-center gap-2.5">
              <span className="text-xs uppercase font-extrabold tracking-wider text-text-muted font-en">
                Recorded Answer
              </span>
              <span className="text-card-border">|</span>
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    status === "prep"
                      ? isPrepPaused
                        ? "bg-slate-400"
                        : "bg-amber-500 animate-pulse"
                      : status === "ready"
                      ? "bg-amber-500 animate-pulse"
                      : status === "playing"
                      ? "bg-primary animate-pulse"
                      : status === "recording"
                      ? "bg-rose-500 animate-ping"
                      : "bg-emerald-500"
                  }`}
                />
                <span className="text-xs sm:text-sm font-bold text-text-main font-en">
                  {status === "prep" &&
                    (isPrepPaused
                      ? `Prep Paused (${prepSeconds}s remaining)`
                      : isRespondSituation
                      ? `Preparing... (${prepSeconds}s remaining)`
                      : `Beginning in ${prepSeconds} seconds`)}
                  {status === "ready" &&
                    (isRespondSituation
                      ? "Ready • Click Situation Audio to start"
                      : "Ready • Play prompt to start")}
                  {status === "playing" &&
                    (isRespondSituation
                      ? "Playing situation audio..."
                      : "Playing prompt audio...")}
                  {status === "recording" &&
                    `Recording... (${recordSeconds}s remaining)`}
                  {status === "completed" && "Completed"}
                  {status === "idle" && "Standby"}
                </span>
              </div>
            </div>

            {!isSimulation && (
              <div className="flex flex-wrap items-center gap-2">
                {(status === "playing" || status === "ready") && showAudioBar && (
                  <button
                    type="button"
                    onClick={handleSkipAudio}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface hover:bg-surface/80 text-text-main border border-card-border text-xs font-bold shadow-2xs transition cursor-pointer font-en"
                    title={
                      isRespondSituation
                        ? "Skip situation audio and jump to 20s preparation timer"
                        : "Skip prompt audio and start recording"
                    }
                  >
                    <span>
                      {isRespondSituation
                        ? "⏭️ Skip Audio (Start 20s Prep)"
                        : "⏭️ Skip Audio"}
                    </span>
                  </button>
                )}

                {status === "prep" && (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsPrepPaused((p) => !p)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface hover:bg-surface/80 text-text-main border border-card-border text-xs font-bold transition cursor-pointer font-en"
                    >
                      {isPrepPaused ? (
                        <>
                          <Play className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Resume Prep</span>
                        </>
                      ) : (
                        <>
                          <Pause className="w-3.5 h-3.5 text-amber-500" />
                          <span>Pause Prep</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPrepPaused(false);
                        setPrepSeconds(prepTotal);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface hover:bg-surface/80 text-text-muted hover:text-text-main border border-card-border text-xs font-bold transition cursor-pointer font-en"
                      title="Reset preparation countdown"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSkipPrep}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:opacity-95 text-white text-xs font-bold shadow-2xs transition cursor-pointer font-en"
                      title="Skip preparation timer and start recording immediately"
                    >
                      <span>⚡ Skip Prep</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-en text-text-muted">
              <span>
                Status:{" "}
                <strong className="text-text-main">
                  {status === "prep"
                    ? `Preparing (${prepSeconds}s)...`
                    : status === "recording"
                    ? officialSpeakingSpec.playStartTone
                      ? "Recording in progress (after tone)..."
                      : "Recording in progress (no tone)..."
                    : status === "playing"
                    ? isRespondSituation
                      ? "Listening to situation..."
                      : "Listening..."
                    : status === "completed"
                    ? "Completed"
                    : "Standby"}
                </strong>
              </span>
              <span>
                {status === "playing"
                  ? `${audioProgressPct}%`
                  : status === "recording"
                  ? `${recordingProgress}%`
                  : status === "prep"
                  ? `${prepProgress}%`
                  : status === "completed"
                  ? "100%"
                  : "0%"}
              </span>
            </div>
            <div className="w-full bg-surface rounded-full h-2.5 overflow-hidden border border-card-border">
              <div
                className={`h-full transition-all duration-300 ${
                  status === "prep"
                    ? "bg-amber-500"
                    : status === "ready"
                    ? "bg-amber-500"
                    : status === "recording"
                    ? "bg-primary"
                    : "bg-emerald-500"
                }`}
                style={{
                  width:
                    status === "playing"
                      ? `${audioProgressPct}%`
                      : status === "recording"
                      ? `${recordingProgress}%`
                      : status === "prep"
                      ? `${prepProgress}%`
                      : status === "completed"
                      ? "100%"
                      : "0%",
                }}
              />
            </div>
          </div>

          <div className="pt-2 flex flex-col items-center justify-center gap-3">
            <ExamAudioRecorder
              key={`rec_${currentQ?.id ? currentQ.id : currentIndex}`}
              exam="pte-core"
              language="en"
              isRecordingExternal={status === "recording"}
              hideManualStartButton={shouldHideManualStart}
              autoStopSeconds={totalDuration}
              playStartTone={officialSpeakingSpec.playStartTone}
              silenceAutoStopSec={PTE_SPEAKING_SILENCE_AUTO_STOP_SECONDS}
              allowRetryRecording={!isSimulation || Boolean(evaluationResult)}
              onStartRecording={() => {
                setIsPrepPaused(false);
                setPrepSeconds(0);
                setStatus("recording");
              }}
              onStopRecording={() => setStatus("completed")}
              onReset={() => {
                resetEvaluationState();
                setStatus("idle");
                setRecordSeconds(totalDuration);
                setAudioProgressPct(0);
              }}
              onRecordingComplete={(blob, url, _mime, liveText, recSec) => {
                setRecordedBlob(blob);
                setRecordedUrl(url);
                if (liveText) setLiveBrowserTranscript(liveText);
                if (recSec) setActualRecordedSec(recSec);
                setStatus("completed");
              }}
            />

            {(recordedBlob ? true : status === "completed") &&
              !evaluationResult && (
                <div
                  dir="rtl"
                  className="flex flex-col items-center gap-2.5 pt-2 w-full"
                >
                  <AIQuotaBadge
                    quota={quota}
                    isLoading={quotaLoading}
                    onClick={() => setShowQuotaModal(true)}
                  />
                  <button
                    type="button"
                    disabled={
                      isEvaluating ? true : !recordedBlob ? true : isExceeded
                    }
                    onClick={handleEvaluate}
                    className={`inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-sm transition cursor-pointer disabled:opacity-50 ${
                      isExceeded
                        ? "bg-surface text-text-muted border border-card-border cursor-not-allowed"
                        : "bg-primary hover:opacity-95 text-white"
                    }`}
                  >
                    {isEvaluating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>در حال پیاده‌سازی صوت و نمره‌دهی پیرسون...</span>
                      </>
                    ) : isExceeded ? (
                      <span>🚫 سقف مجاز ارزیابی روزانه تکمیل شده است</span>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>
                          ارزیابی هوشمند پاسخ (Whisper STT + AI Scoring)
                        </span>
                      </>
                    )}
                  </button>
                  {evaluationError && (
                    <p className="text-xs text-rose-600 dark:text-rose-400 font-bold text-center">
                      {evaluationError}
                    </p>
                  )}
                </div>
              )}
          </div>
        </div>
      </div>

      {/* Practice Mode Helper Drawer (Positioned BELOW the main task card so Recorded Answer + Passage stay above the fold) */}
      {!isSimulation &&
        Boolean(
          isReadAloudTask ||
            currentQ?.content?.fa_translation?.trim() ||
            imageKeyElements.length > 0 ||
            speakingTemplateLines.length > 0 ||
            sampleAnswer?.trim()
        ) && (
        <div
          dir="rtl"
          className="rounded-2xl border border-indigo-200/80 dark:border-indigo-500/25 bg-indigo-50/50 dark:bg-indigo-950/25 text-slate-700 dark:text-slate-200 overflow-hidden"
        >
          <button
            type="button"
            onClick={() => setShowPracticeHelper((p) => !p)}
            className="w-full px-4 py-2.5 flex items-center justify-between text-right cursor-pointer hover:bg-indigo-100/50 dark:hover:bg-indigo-950/45 transition"
          >
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100">
                🛠️ راهنمای تمرین آزاد: ترجمه فارسی، نکات کلیدی، قالب استاندارد و نمونه پاسخ{" "}
                <bdi dir="ltr">CLB 9+</bdi>
              </span>
            </div>
            <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300 shrink-0">
              {showPracticeHelper ? "بستن راهنما ▲" : "مشاهده راهنما ▼"}
            </span>
          </button>

          {showPracticeHelper && (
            <div className="p-4 pt-2 border-t border-indigo-200/70 dark:border-indigo-500/20 space-y-3.5 text-xs">
              {isReadAloudTask && (
                <div className="p-3 rounded-xl bg-card border border-card-border flex flex-wrap items-center justify-between gap-3">
                  <span className="font-bold text-text-main">
                    🎧 شنیدن تلفظ و ریتم استاندارد متن (<bdi dir="ltr">Native Model Audio</bdi>):
                  </span>
                  <NaturalAudioPlayer
                    text={promptText}
                    voice="en-CA-LiamNeural"
                    label="🔊 پخش تلفظ نیتیو متن"
                  />
                </div>
              )}

              {currentQ?.content?.fa_translation && (
                <div className="p-3 rounded-xl bg-card border border-card-border space-y-1">
                  <div className="font-extrabold text-indigo-700 dark:text-indigo-300">
                    🇮🇷 ترجمه فارسی صورت سوال:
                  </div>
                  <p className="text-text-main leading-relaxed">
                    {currentQ.content.fa_translation}
                  </p>
                </div>
              )}

              {imageKeyElements.length > 0 && (
                <div className="p-3 rounded-xl bg-card border border-card-border space-y-1.5">
                  <div className="font-extrabold text-indigo-700 dark:text-indigo-300">
                    🎯 نکات کلیدی که باید در پاسخ خود پوشش دهید (<bdi dir="ltr">Key Rubric Points</bdi>):
                  </div>
                  <ul
                    dir="ltr"
                    className="list-disc list-inside space-y-1 font-en text-text-main"
                  >
                    {imageKeyElements.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                </div>
              )}

              {speakingTemplateLines.length > 0 && (
                <div className="p-3 rounded-xl bg-card border border-card-border space-y-1.5">
                  <div className="font-extrabold text-indigo-700 dark:text-indigo-300">
                    📐 قالب استاندارد پاسخ‌دهی ۴ مرحله‌ای (<bdi dir="ltr">CLB 9+ Speaking Template</bdi>):
                  </div>
                  <div
                    dir="ltr"
                    className="space-y-1 font-en text-text-main bg-surface/60 p-2.5 rounded-lg border border-card-border"
                  >
                    {speakingTemplateLines.map((line, i) => (
                      <p key={i} className="leading-relaxed">
                        {line}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              {sampleAnswer && (
                <div className="p-3 rounded-xl bg-card border border-card-border space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-indigo-700 dark:text-indigo-300">
                      ✨ نمونه پاسخ نمره کامل (<bdi dir="ltr">CLB 9+ / PTE 90 Model Answer</bdi>):
                    </span>
                    <NaturalAudioPlayer
                      text={sampleAnswer.split(/[\/,]/)[0]?.trim() || sampleAnswer}
                      voice="en-CA-LiamNeural"
                      label="🔊 شنیدن نمونه پاسخ"
                    />
                  </div>
                  <p
                    data-selectable-study-text="true"
                    data-study-unlocked="true"
                    dir="ltr"
                    className="font-en text-text-main leading-relaxed bg-surface/60 p-3 rounded-lg border border-card-border"
                  >
                    {sampleAnswer}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {transcriptionResult && (
        <SpeakingFeedbackCard
          evaluation={evaluationResult}
          isLoadingEvaluation={isEvaluating && !evaluationResult}
          transcript={transcriptionResult.transcript}
          targetText={isReadAloudOrRepeatTask ? promptText : undefined}
          recordedAudioUrl={recordedUrl}
          wpm={transcriptionResult.wpm}
          pauseCount={transcriptionResult.pause_count}
          durationSeconds={transcriptionResult.duration}
          exam="pte-core"
          taskTitle={`PTE Core: ${taskMeta.title}`}
          taskCode={taskCode}
          imageKeyElements={imageKeyElements}
          sampleAnswer={
            currentQ?.content?.correct_answer
              ? Array.isArray(currentQ.content.correct_answer)
                ? currentQ.content.correct_answer.join(" / ")
                : String(currentQ.content.correct_answer)
              : sampleAnswer
          }
          onRetry={() => {
            resetEvaluationState();
            setAudioInstanceKey((k) => k + 1);
            setStatus(getInitialStatusForTask(taskCode));
            setPrepSeconds(
              getDefaultPrepSeconds(
                taskCode,
                currentQ?.prep_seconds ?? taskDef?.prep
              )
            );
            setRecordSeconds(totalDuration);
            setAudioProgressPct(0);
          }}
          onClose={() => resetEvaluationState()}
        />
      )}

      {zoomImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomImageUrl(null)}
        >
          <div className="relative max-w-7xl max-h-[90vh] bg-white p-3 rounded-2xl shadow-2xl">
            <button
              type="button"
              onClick={() => setZoomImageUrl(null)}
              className="absolute -top-3 -right-3 p-2 rounded-full bg-card border border-card-border text-text-main shadow-md cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomImageUrl}
              alt="Zoomed Visual Prompt"
              className="max-h-[84vh] w-auto object-contain rounded-xl"
            />
          </div>
        </div>
      )}

      <QuotaExceededModal
        isOpen={showQuotaModal}
        onClose={() => setShowQuotaModal(false)}
        quota={quota}
      />
    </div>
  );
}

export default function PteCoreSpeakingTaskPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-text-muted">
          در حال بارگذاری تمرین...
        </div>
      }
    >
      <PteCoreSpeakingContent />
    </Suspense>
  );
}