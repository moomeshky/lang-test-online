"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { Sparkles, Loader2, Eye, EyeOff } from "lucide-react";
import ExamAudioRecorder from "@/components/common/ExamAudioRecorder";
import NaturalAudioPlayer from "@/components/common/NaturalAudioPlayer";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import SpeakingFeedbackCard from "@/components/practice/SpeakingFeedbackCard";
import type { SpeakingEvaluationResponse } from "@/app/api/ai/evaluate-speaking/route";
import { getSupabaseClient } from "@/lib/supabase";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { uploadSpeakingAudio } from "@/lib/storage/audioUpload";
import { useAIQuota } from "@/hooks/useAIQuota";
import { AIQuotaBadge } from "@/components/practice/AIQuotaBadge";
import { QuotaExceededModal } from "@/components/practice/QuotaExceededModal";
import {
  loadQuestionsByTask,
  findTask,
  canonicalTaskCode,
  type ExamQuestion,
} from "@/lib/questionsRepo";

const PTE_SPEAKING_METAS: Record<
  string,
  { title: string; faTitle: string; duration: string; desc: string }
> = {
  read_aloud: {
    title: "Read Aloud",
    faTitle: "روخوانی متن با تلفظ و روانی کلام طبیعی",
    duration: "30–40s • 6–7 items",
    desc: "Read a short academic or workplace passage aloud naturally with proper pronunciation and oral fluency.",
  },
  repeat_sentence: {
    title: "Repeat Sentence",
    faTitle: "تکرار جمله بلافاصله پس از شنیدن فایل صوتی",
    duration: "15s • 10–12 items",
    desc: "Listen to a 3–9 second recording and repeat the exact sentence with matching rhythm and intonation.",
  },
  describe_image: {
    title: "Describe Image",
    faTitle: "توصیف نمودار، چارت یا شکل در ۴۰ ثانیه",
    duration: "40s • 3–4 items",
    desc: "Analyze a chart, graph, map, or process illustration and describe its key trends within 40 seconds.",
  },
  respond_situation: {
    title: "Respond to a Situation",
    faTitle: "پاسخ گفتاری به موقعیت کاری/روزمره (اختصاصی PTE Core)",
    duration: "40s • 2–4 items",
    desc: "Listen to and read a real-life workplace situation and speak your constructive response into the mic.",
  },
  answer_short_question: {
    title: "Answer Short Question",
    faTitle: "پاسخ کوتاه تک‌کلمه‌ای به پرسش عمومی",
    duration: "10s • 5–6 items",
    desc: "Listen to a simple question and provide a direct, single-word or few-word accurate response.",
  },
};

function getDefaultPrepSeconds(taskCode: string, fallback?: number): number {
  if (fallback !== undefined) return fallback;
  if (taskCode === "read_aloud") return 35;
  if (taskCode === "repeat_sentence") return 3;
  if (taskCode === "answer_short_question") return 3;
  return 25;
}

function getDefaultRecordSeconds(taskCode: string, fallback?: number): number {
  if (fallback !== undefined) return fallback;
  if (taskCode === "repeat_sentence") return 15;
  if (taskCode === "answer_short_question") return 10;
  return 40;
}

function PteCoreSpeakingContent() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const taskCode = (params?.taskCode as string) || "read_aloud";
  const canonical = canonicalTaskCode(taskCode, "pte", "speaking");
  const taskDef = findTask(canonical) || findTask(taskCode);
  const taskMeta = PTE_SPEAKING_METAS[taskCode] || {
    title: taskDef?.title || taskCode,
    faTitle: taskDef?.titleFa || "مهارت گفتاری پیرسون کور",
    duration: "40s",
    desc:
      taskDef?.desc ||
      "Complete this PTE Core speaking item following official exam specifications.",
  };

  const initialQParam = searchParams.get("q");
  const [view, setView] = useState<"catalog" | "runner">(
    initialQParam !== null ? "runner" : "catalog"
  );
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(
    initialQParam ? Number(initialQParam) || 0 : 0
  );
  const [status, setStatus] = useState<
    "prep" | "ready" | "playing" | "recording" | "completed" | "idle"
  >("prep");
  const [audioProgressPct, setAudioProgressPct] = useState(0);
  const [prepSeconds, setPrepSeconds] = useState(() =>
    getDefaultPrepSeconds(taskCode, taskDef?.prep)
  );
  const [recordSeconds, setRecordSeconds] = useState(() =>
    getDefaultRecordSeconds(taskCode, taskDef?.duration)
  );
  const [showTranscript, setShowTranscript] = useState(false);

  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [, setRecordedUrl] = useState<string | null>(null);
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
    setIsEvaluating(false);
    setEvaluationResult(null);
    setTranscriptionResult(null);
    setEvaluationError(null);
    setAudioProgressPct(0);
  };

  useEffect(() => {
    const qParam = searchParams.get("q");
    if (qParam !== null) {
      const idx = Math.max(
        0,
        Math.min(
          Number(qParam) || 0,
          questions.length > 0 ? questions.length - 1 : 0
        )
      );
      setCurrentIndex(idx);
      setView("runner");
    } else {
      setView("catalog");
    }
  }, [searchParams, questions.length]);

  useEffect(() => {
    let alive = true;
    setIsLoading(true);
    loadQuestionsByTask("pte", "speaking", taskCode).then((items) => {
      if (alive) {
        setQuestions(items);
        setIsLoading(false);
        if (items.length > 0) {
          const startIdx =
            initialQParam !== null
              ? Math.min(Number(initialQParam) || 0, items.length - 1)
              : 0;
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
          setStatus("prep");
          setShowTranscript(false);
        }
      }
    });
    return () => {
      alive = false;
    };
  }, [taskCode, taskDef?.prep, taskDef?.duration, initialQParam]);

  useEffect(() => {
    if (view === "runner" && typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [view, currentIndex]);

  const handleStartPractice = (idx: number, _q: ExamQuestion) => {
    if (!questions[idx]) return;
    resetEvaluationState();
    setShowTranscript(false);
    setCurrentIndex(idx);
    const q = questions[idx];
    setPrepSeconds(
      getDefaultPrepSeconds(taskCode, q.prep_seconds ?? taskDef?.prep)
    );
    setRecordSeconds(
      getDefaultRecordSeconds(taskCode, q.duration_seconds ?? taskDef?.duration)
    );
    setStatus("prep");
    setView("runner");
    router.push(`/practice/pte-core/speaking/${taskCode}?q=${idx}`);
  };

  const handleBackToList = () => {
    resetEvaluationState();
    setShowTranscript(false);
    setView("catalog");
    router.replace(`/practice/pte-core/speaking/${taskCode}`);
  };

  const handleSelectIndex = (idx: number) => {
    if (!questions[idx]) return;
    resetEvaluationState();
    setShowTranscript(false);
    setCurrentIndex(idx);
    const q = questions[idx];
    setPrepSeconds(
      getDefaultPrepSeconds(taskCode, q.prep_seconds ?? taskDef?.prep)
    );
    setRecordSeconds(
      getDefaultRecordSeconds(taskCode, q.duration_seconds ?? taskDef?.duration)
    );
    setStatus("prep");
    router.replace(`/practice/pte-core/speaking/${taskCode}?q=${idx}`);
  };

  const handleSkipPrep = () => {
    setPrepSeconds(0);
    if (taskCode === "repeat_sentence" || taskCode === "answer_short_question") {
      setStatus("playing");
    } else {
      setStatus("recording");
    }
  };

  const handlePromptAudioEnded = () => {
    if (taskCode === "repeat_sentence" || taskCode === "answer_short_question") {
      const currentItem = questions[currentIndex];
      setRecordSeconds(
        getDefaultRecordSeconds(
          taskCode,
          currentItem?.duration_seconds ?? taskDef?.duration
        )
      );
      setAudioProgressPct(0);
      setStatus("recording");
    }
  };

  const currentQ = questions[currentIndex];
  const promptText =
    currentQ?.content?.prompt_text ||
    currentQ?.content?.passage_text ||
    currentQ?.content?.audio_script ||
    (taskCode === "respond_situation"
      ? "You ordered a product online for an urgent project, but it arrived two days late and is missing a vital cable. Call the customer service department, explain the issue, and demand an immediate replacement or refund."
      : "Scientific research indicates that daily physical activity significantly enhances cognitive function, boosts metabolic rate, and reduces stress levels across all demographic groups.");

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
    const targetPassage =
      currentQ?.content?.prompt_text ||
      currentQ?.content?.passage_text ||
      promptText ||
      "";

    try {
      let transcribedText = (transcriptionResult?.transcript || "").trim();
      let wpm = transcriptionResult?.wpm || 0;
      let pause_count = transcriptionResult?.pause_count || 0;
      let duration = transcriptionResult?.duration || totalDuration || 35;

      if (!transcribedText) {
        const formData = new FormData();
        formData.append("file", recordedBlob, "speaking_recording.webm");
        formData.append("language", "en");
        formData.append("exam", normalizedExam);
        formData.append("duration", String(duration));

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
          transcribedText = (transData.transcript || "").trim();
          wpm = transData.wpm || 0;
          pause_count = transData.pause_count || 0;
          duration = transData.duration || duration;
          setTranscriptionResult({
            transcript: transcribedText,
            wpm,
            pause_count,
            duration,
          });
        }
      }

      if (!transcribedText) {
        throw new Error(
          "صدایی در فایل ضبط‌شده تشخیص داده نشد. لطفاً میکروفون خود را بررسی کرده و مجدداً با صدای واضح ضبط کنید."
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

      const evaluationPayload = {
        exam: normalizedExam,
        taskType: currentTaskType,
        task_id: taskCode,
        task_type: `PTE Core Speaking: ${taskMeta.title}`,
        transcript: transcribedText,
        targetText: targetPassage,
        prompt_text: targetPassage,
        audioDuration: duration || 35,
        wpm,
        pause_count,
        target_benchmark: "CLB 8",
        user_id: userId,
        audio_url: audioUrl,
      };

      let evalRes = await fetch("/api/evaluate/speaking", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(evaluationPayload),
      });

      if (!evalRes.ok) {
        evalRes = await fetch("/api/ai/evaluate-speaking", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(evaluationPayload),
        });
      }

      const evalData = await evalRes.json();
      if (!evalRes.ok) {
        if (evalRes.status === 429 || evalData?.error === "quota_exceeded") {
          setShowQuotaModal(true);
        }
        throw new Error(
          evalData.message || evalData.error || "خطا در ارزیابی گفتار"
        );
      }

      setEvaluationResult(evalData);
      if (currentQ?.id) markQuestionAsSolved(currentQ.id);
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
      timer = setInterval(() => setPrepSeconds((s) => s - 1), 1000);
    } else if (status === "prep" && prepSeconds === 0) {
      if (
        taskCode === "repeat_sentence" ||
        taskCode === "answer_short_question"
      ) {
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
  }, [view, status, prepSeconds, recordSeconds, taskCode, currentQ?.id]);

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
        backHref="/practice/pte-core"
        onStartPractice={handleStartPractice}
      />
    );
  }

  return (
    <div
      data-exam="pte-core"
      className="flex-1 flex flex-col gap-5 max-w-4xl w-full mx-auto px-4 py-5 pb-24"
    >
      {/* 1. Unified Top Question Navigator Bar */}
      {questions.length > 0 && (
        <QuestionNavigatorBar
          currentIndex={currentIndex}
          totalCount={questions.length}
          onSelectIndex={handleSelectIndex}
          onBackToList={handleBackToList}
          backToListHref={`/practice/pte-core/speaking/${taskCode}`}
          exam="pte-core"
          isPrediction={currentQ?.is_prediction}
          difficulty={currentQ?.difficulty}
          questionNumber={currentQ?.question_number}
          title={currentQ?.title}
          className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-card-border bg-card overflow-x-auto no-scrollbar"
        />
      )}

      {/* 2. Official Pearson Prompt Instructions */}
      <div
        dir="ltr"
        className="ltr-box ui-card p-4 text-xs sm:text-sm leading-relaxed text-text-muted"
      >
        <span className="font-bold text-primary">PTE Core Instructions: </span>
        {taskCode === "read_aloud" &&
          "Look at the text below. In 35 seconds, you must read this text aloud as naturally and clearly as possible. You have 35–40 seconds to read aloud."}
        {taskCode === "repeat_sentence" &&
          "You will hear a sentence. Please repeat the sentence exactly as you hear it. You will hear the sentence only once."}
        {taskCode === "describe_image" &&
          "Look at the image below. In 25 seconds, please speak into the microphone and describe in detail what the image is showing."}
        {taskCode === "respond_situation" &&
          "Listen to and read the situation below. You have 25 seconds to prepare. Then speak into the microphone and respond to the situation."}
        {taskCode === "answer_short_question" &&
          "You will hear a question. Please give a simple and short answer to the question."}
      </div>

      {/* 3. Main Reading & Recording Console Card */}
      <div className="ui-card p-5 sm:p-7 flex flex-col gap-6">
        <div className="space-y-4">
          {(taskCode === "repeat_sentence" ||
            taskCode === "answer_short_question" ||
            taskCode === "respond_situation") && (
            <div className="pb-3 border-b border-card-border flex items-center justify-between flex-wrap gap-2">
              <NaturalAudioPlayer
                key={`audio_${currentQ?.id || currentIndex}`}
                text={
                  currentQ?.content?.audio_script ||
                  currentQ?.content?.prompt_text ||
                  currentQ?.content?.passage_text ||
                  promptText
                }
                audioUrl={
                  (currentQ?.content as Record<string, unknown>)?.audio_url as
                    | string
                    | null ||
                  (currentQ?.metadata as Record<string, unknown>)?.audio_url as
                    | string
                    | null ||
                  null
                }
                voice="en-CA-LiamNeural"
                label="🔊 Play Official Prompt Audio"
                autoPlay={
                  taskCode === "repeat_sentence" &&
                  (status === "playing" || prepSeconds === 0)
                }
                onStartPlaying={() => {
                  if (
                    taskCode === "repeat_sentence" &&
                    status !== "recording"
                  ) {
                    setStatus("playing");
                  }
                }}
                onAutoplayBlocked={() => {
                  if (
                    taskCode === "repeat_sentence" &&
                    status !== "recording"
                  ) {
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

              {taskCode === "repeat_sentence" && (
                <button
                  type="button"
                  onClick={() => setShowTranscript((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-surface hover:bg-surface/80 text-text-main border border-card-border transition cursor-pointer font-en"
                >
                  {showTranscript ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5 text-text-muted" />
                      <span>Hide Transcript</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5 text-primary" />
                      <span>View Transcript</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {/* Reading Passage Box (Clean Sans-Serif font-en matching Pearson UI) */}
          {taskCode === "repeat_sentence" && !showTranscript ? (
            <div className="flex flex-col items-center justify-center py-8 px-4 bg-surface rounded-xl border border-dashed border-card-border text-center gap-2">
              <p className="text-xs text-text-main font-medium font-en">
                🎧 Listen carefully. As soon as the audio finishes, repeat the exact sentence into the microphone.
              </p>
              <span className="text-[11px] text-text-muted font-en">
                (Transcript hidden to simulate official Pearson exam conditions)
              </span>
            </div>
          ) : (
            <div dir="ltr" className="ltr-box">
              <div className="p-5 sm:p-6 bg-surface/60 rounded-xl border border-card-border">
                <p className="font-en text-base sm:text-lg leading-relaxed text-text-main select-text font-medium">
                  {promptText}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Pearson Recording Console */}
        <div
          dir="ltr"
          className="ltr-box rounded-xl border border-card-border bg-background/50 p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-card-border">
            <div className="flex items-center gap-2.5">
              <span className="text-xs uppercase font-extrabold tracking-wider text-text-muted font-en">
                Recorded Answer
              </span>
              <span className="text-card-border">|</span>
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    status === "prep" || status === "ready"
                      ? "bg-amber-500 animate-pulse"
                      : status === "playing"
                      ? "bg-primary animate-pulse"
                      : status === "recording"
                      ? "bg-rose-500 animate-ping"
                      : "bg-emerald-500"
                  }`}
                />
                <span className="text-xs sm:text-sm font-bold text-text-main font-en">
                  {status === "prep" && `Beginning in ${prepSeconds} seconds`}
                  {status === "ready" && "Ready • Play prompt to start"}
                  {status === "playing" && "Playing prompt audio..."}
                  {status === "recording" &&
                    `Recording... (${recordSeconds}s remaining)`}
                  {status === "completed" && "Completed"}
                  {status === "idle" && "Standby"}
                </span>
              </div>
            </div>

            {status === "prep" && (
              <button
                type="button"
                onClick={handleSkipPrep}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:opacity-95 text-white text-xs font-bold shadow-2xs transition cursor-pointer font-en"
                title="Skip preparation timer and start recording immediately"
              >
                <span>⚡ Skip Prep</span>
              </button>
            )}
          </div>

          {/* Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-en text-text-muted">
              <span>
                Status:{" "}
                <strong className="text-text-main">
                  {status === "prep"
                    ? "Preparing..."
                    : status === "recording"
                    ? "Recording in progress..."
                    : status === "playing"
                    ? "Listening..."
                    : status === "completed"
                    ? "Finished"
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
                  status === "prep" || status === "ready"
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

          {/* Microphone Recorder & AI Evaluation Trigger */}
          <div className="pt-2 flex flex-col items-center justify-center gap-3">
            <ExamAudioRecorder
              key={`rec_${currentQ?.id || currentIndex}`}
              exam="pte-core"
              language="en"
              isRecordingExternal={status === "recording"}
              autoStopSeconds={totalDuration}
              onStartRecording={() => setStatus("recording")}
              onStopRecording={() => setStatus("completed")}
              onReset={() => {
                resetEvaluationState();
                setStatus("idle");
                setRecordSeconds(totalDuration);
                setAudioProgressPct(0);
              }}
              onRecordingComplete={(blob, url) => {
                setRecordedBlob(blob);
                setRecordedUrl(url);
                setStatus("completed");
              }}
            />

            {(recordedBlob || status === "completed") && !evaluationResult && (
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
                  disabled={isEvaluating || !recordedBlob || isExceeded}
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
                      <span>ارزیابی هوشمند پاسخ (Whisper STT + AI Scoring)</span>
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

      {/* 4. Official 3-Trait Pearson Speaking Feedback Card */}
      {(evaluationResult || transcriptionResult) && transcriptionResult && (
        <SpeakingFeedbackCard
          evaluation={evaluationResult}
          isLoadingEvaluation={isEvaluating && !evaluationResult}
          transcript={transcriptionResult.transcript}
          wpm={transcriptionResult.wpm}
          pauseCount={transcriptionResult.pause_count}
          durationSeconds={transcriptionResult.duration}
          exam="pte-core"
          taskTitle={`PTE Core: ${taskMeta.title}`}
          onRetry={() => {
            resetEvaluationState();
            setStatus("prep");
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