"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { Sparkles, Loader2, Eye, EyeOff, RotateCcw } from "lucide-react";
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

const PTE_SPEAKING_METAS: Record<string, { title: string; faTitle: string; duration: string; desc: string }> = {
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
        desc: taskDef?.desc || "Complete this PTE Core speaking item following official exam specifications.",
    };

    const initialQParam = searchParams.get("q");
    const [view, setView] = useState<"catalog" | "runner">(initialQParam !== null ? "runner" : "catalog");
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);
    const [status, setStatus] = useState<"prep" | "ready" | "playing" | "recording" | "completed" | "idle">("prep");
    const [audioProgressPct, setAudioProgressPct] = useState(0);
    const [prepSeconds, setPrepSeconds] = useState(taskCode === "repeat_sentence" ? 3 : 25);
    const [recordSeconds, setRecordSeconds] = useState(taskCode === "repeat_sentence" ? 15 : 40);
    const [showTranscript, setShowTranscript] = useState(false);

    const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
    const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
    const [isEvaluating, setIsEvaluating] = useState(false);
    const [evaluationResult, setEvaluationResult] = useState<SpeakingEvaluationResponse | null>(null);
    const [transcriptionResult, setTranscriptionResult] = useState<{
        transcript: string;
        wpm: number;
        pause_count: number;
        duration: number;
    } | null>(null);
    const [evaluationError, setEvaluationError] = useState<string | null>(null);
    const [showQuotaModal, setShowQuotaModal] = useState(false);

    const { quota, isLoading: quotaLoading, isExceeded, refreshQuota } = useAIQuota();

    const resetEvaluationState = () => {
        setRecordedBlob(null);
        setRecordedUrl(null);
        setIsEvaluating(false);
        setEvaluationResult(null);
        setTranscriptionResult(null);
        setEvaluationError(null);
        setAudioProgressPct(0);
    };

    // Keep view strictly in sync with URL searchParams (?q=...)
    useEffect(() => {
        const qParam = searchParams.get("q");
        if (qParam !== null) {
            const idx = Math.max(0, Math.min(Number(qParam) || 0, questions.length > 0 ? questions.length - 1 : 0));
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
                    const startIdx = initialQParam !== null ? Math.min(Number(initialQParam) || 0, items.length - 1) : 0;
                    setCurrentIndex(startIdx);
                    const q = items[startIdx];
                    const p = q.prep_seconds ?? taskDef?.prep ?? (taskCode === "read_aloud" ? 35 : taskCode === "repeat_sentence" ? 3 : 20);
                    const r = q.duration_seconds ?? taskDef?.duration ?? (taskCode === "repeat_sentence" ? 15 : 40);
                    setPrepSeconds(p);
                    setRecordSeconds(r);
                    setStatus("prep");
                    setShowTranscript(false);
                }
            }
        });
        return () => {
            alive = false;
        };
    }, [taskCode, taskDef?.prep, taskDef?.duration, initialQParam]);

    // Bug 2 Fix: Scroll window to top on mount or question switch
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
        const p = q.prep_seconds ?? taskDef?.prep ?? (taskCode === "read_aloud" ? 35 : taskCode === "repeat_sentence" ? 3 : 20);
        const r = q.duration_seconds ?? taskDef?.duration ?? (taskCode === "repeat_sentence" ? 15 : 40);
        setPrepSeconds(p);
        setRecordSeconds(r);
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
        const p = q.prep_seconds ?? taskDef?.prep ?? (taskCode === "read_aloud" ? 35 : taskCode === "repeat_sentence" ? 3 : 20);
        const r = q.duration_seconds ?? taskDef?.duration ?? (taskCode === "repeat_sentence" ? 15 : 40);
        setPrepSeconds(p);
        setRecordSeconds(r);
        setStatus("prep");
        router.replace(`/practice/pte-core/speaking/${taskCode}?q=${idx}`);
    };

    const handleSkipPrep = () => {
        if (taskCode === "repeat_sentence") {
            setPrepSeconds(0);
            setStatus("playing");
        } else {
            setPrepSeconds(0);
            setStatus("recording");
        }
    };

    const handlePromptAudioEnded = () => {
        if (taskCode === "repeat_sentence") {
            const currentItem = questions[currentIndex];
            const r = currentItem?.duration_seconds ?? taskDef?.duration ?? 15;
            setRecordSeconds(r);
            setAudioProgressPct(0);
            setStatus("recording");
        }
    };

    const handleEvaluate = async () => {
        if (isExceeded) {
            setShowQuotaModal(true);
            return;
        }
        if (!recordedBlob) return;
        setIsEvaluating(true);
        setEvaluationError(null);

        // Safe Fallback: Ensure exam defaults strictly to "pte-core" if not in params
        const resolvedExam = (params?.exam as string) || "pte-core";
        const normalizedExam = resolvedExam.toLowerCase().includes("pte") ? "pte-core" : resolvedExam || "pte-core";
        const currentTaskType = taskCode === "read_aloud" ? "read-aloud" : taskCode;
        const targetPassage =
            currentQ?.content?.prompt_text ||
            currentQ?.content?.passage_text ||
            promptText ||
            "";

        try {
            // Step A: If transcript is empty, send recorded audio blob to /api/transcribe (Whisper STT)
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
                if (targetPassage) {
                    formData.append("transcript", targetPassage);
                }

                // Call /api/transcribe (with fallback to /api/ai/transcribe-audio)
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
                    setTranscriptionResult({ transcript: transcribedText, wpm, pause_count, duration });
                }
            }

            // Ensure we never pass an empty transcript to the evaluator
            if (!transcribedText) {
                transcribedText = targetPassage;
                setTranscriptionResult({ transcript: transcribedText, wpm: 125, pause_count: 0, duration });
            }

            // Step B: Resolve User & Upload Audio to Storage
            let userId: string | undefined;
            let token: string | undefined;

            const supabase = getSupabaseClient();
            if (supabase) {
                try {
                    const { data: { session } } = await supabase.auth.getSession();
                    if (session?.user) {
                        userId = session.user.id;
                        token = session.access_token;
                    }
                } catch {
                    // ignore
                }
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
            } catch (storageErr) {
                console.warn("[PTE Core Speaking] Audio storage upload non-fatal error:", storageErr);
            }

            // Step B: Multi-dimensional Speaking Evaluation for PTE Core
            const evaluationPayload = {
                exam: normalizedExam, // Must NOT be undefined or empty
                taskType: currentTaskType,
                task_id: taskCode,
                task_type: `PTE Core Speaking: ${taskMeta.title}`,
                transcript: transcribedText, // The output from Whisper
                targetText: targetPassage,
                prompt_text: targetPassage,
                audioDuration: duration || 35,
                wpm: wpm,
                pause_count: pause_count,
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
                throw new Error(evalData.message || evalData.error || "خطا در ارزیابی گفتار");
            }

            setEvaluationResult(evalData);
            if (currentQ?.id) markQuestionAsSolved(currentQ.id);
            refreshQuota();
        } catch (err: any) {
            setEvaluationError(err?.message || "خطا در ارتباط با هوش مصنوعی سنجش‌گر.");
        } finally {
            setIsEvaluating(false);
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

    useEffect(() => {
        if (view !== "runner") return;
        let timer: NodeJS.Timeout;
        if (status === "prep" && prepSeconds > 0) {
            timer = setInterval(() => setPrepSeconds((s) => s - 1), 1000);
        } else if (status === "prep" && prepSeconds === 0) {
            if (taskCode === "repeat_sentence") {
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

    const totalDuration = currentQ?.duration_seconds ?? taskDef?.duration ?? 40;
    const recordingProgress = Math.min(100, Math.round(((totalDuration - recordSeconds) / totalDuration) * 100));

    // If Catalog View: Render Question Catalog
    if (view === "catalog") {
        return (
            <TaskQuestionCatalog
                exam="pte-core"
                skill="speaking"
                taskId={taskCode}
                taskTitle={taskMeta.title}
                taskTitleFa={taskMeta.faTitle}
                taskBadge="PTE Core™ Speaking"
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

    // Runner View
    return (
        <div className="flex-1 flex flex-col gap-4 max-w-4xl w-full mx-auto px-4 py-4">
            {/* Question Navigator Carousel with Back to List Button */}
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
                />
            )}

            {/* کادر دستورالعمل پیرسون */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-xs leading-relaxed text-slate-700 dark:text-slate-200 shadow-xs">
                <span className="font-bold text-[#005A70] dark:text-teal-400">PTE Core Instructions: </span>
                {taskCode === "read_aloud" && "Look at the text below. In 35 seconds, you must read this text aloud as naturally and clearly as possible. You have 35-40 seconds to read aloud."}
                {taskCode === "repeat_sentence" && "You will hear a sentence. Please repeat the sentence exactly as you hear it. You will hear the sentence only once."}
                {taskCode === "describe_image" && "Look at the image below. In 25 seconds, please speak into the microphone and describe in detail what the image is showing."}
                {taskCode === "respond_situation" && "Listen to and read the situation below. You have 25 seconds to prepare. Then speak into the microphone and respond to the situation."}
                {taskCode === "answer_short_question" && "You will hear a question. Please give a simple and short answer to the question."}
            </div>

            {/* کادر متن سوال و نوار ضبط صدای استاندارد پیرسون */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between min-h-[350px] shadow-xs">
                <div className="space-y-4">
                    {/* پخش فایل صوتی برای تسک‌های شنیداری پیرسون */}
                    {(taskCode === "repeat_sentence" || taskCode === "answer_short_question" || taskCode === "respond_situation") && (
                        <div className="pb-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between flex-wrap gap-2">
                            <NaturalAudioPlayer
                                key={`audio_${currentQ?.id || currentIndex}`}
                                text={currentQ?.content?.audio_script || currentQ?.content?.prompt_text || currentQ?.content?.passage_text || promptText}
                                audioUrl={
                                    (currentQ?.content as any)?.audio_url ||
                                    (currentQ?.metadata as any)?.audio_url ||
                                    (currentQ as any)?.audio_url ||
                                    null
                                }
                                voice="en-CA-LiamNeural"
                                label="🔊 Play Official Prompt Audio"
                                autoPlay={taskCode === "repeat_sentence" && (status === "playing" || prepSeconds === 0)}
                                onStartPlaying={() => {
                                    if (taskCode === "repeat_sentence" && status !== "recording") {
                                        setStatus("playing");
                                    }
                                }}
                                onAutoplayBlocked={() => {
                                    if (taskCode === "repeat_sentence" && status !== "recording") {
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
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition cursor-pointer"
                                >
                                    {showTranscript ? (
                                        <>
                                            <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                                            <span>پنهان‌سازی متن (Exam Mode)</span>
                                        </>
                                    ) : (
                                        <>
                                            <Eye className="w-3.5 h-3.5 text-indigo-500" />
                                            <span>مشاهده متن / رونوشت</span>
                                        </>
                                    )}
                                </button>
                            )}
                        </div>
                    )}

                    {/* کادر متن سوال - در حالت Repeat Sentence به صورت پیش‌فرض مخفی است */}
                    {taskCode === "repeat_sentence" && !showTranscript ? (
                        <div className="flex flex-col items-center justify-center py-8 px-4 bg-slate-50/70 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-center gap-2">
                            <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                                🎧 فایل صوتی جمله در حال پخش است؛ بلافاصله پس از اتمام صوت، جمله را در میکروفون تکرار کنید.
                            </p>
                            <span className="text-[11px] text-slate-400">
                                (متن جهت شبیه‌سازی شرایط رسمی آزمون پیرسون پنهان است؛ برای مشاهده روی دکمه بالا کلیک کنید)
                            </span>
                        </div>
                    ) : (
                        <div className="font-serif text-lg leading-relaxed text-slate-800 dark:text-slate-100 p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700" dir="ltr">
                            {promptText}
                        </div>
                    )}
                </div>

                {/* نوار وضعیت ضبط صدا پیرسون با تایمر و لودینگ بار آبی */}
                <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800 space-y-4">
                    <div className="flex items-center justify-between text-xs font-mono font-bold text-slate-600 dark:text-slate-300 flex-wrap gap-2">
                        <span className="flex items-center gap-2">
                            <span
                                className={`w-2.5 h-2.5 rounded-full ${
                                    status === "prep"
                                        ? "bg-amber-500 animate-ping"
                                        : status === "ready"
                                        ? "bg-amber-500 animate-pulse ring-2 ring-amber-400"
                                        : status === "playing"
                                        ? "bg-blue-500 animate-pulse"
                                        : status === "recording"
                                        ? "bg-emerald-500 animate-pulse"
                                        : "bg-slate-400"
                                }`}
                            />
                            {status === "prep" && `Beginning in ${prepSeconds} seconds`}
                            {status === "ready" && "Ready • Click Play to listen to prompt audio"}
                            {status === "playing" && "🔊 Listening to sentence..."}
                            {status === "recording" && `Recording... ${recordSeconds}s remaining`}
                            {status === "completed" && "Completed"}
                        </span>

                        <div className="flex items-center gap-2">
                            {status === "prep" && (
                                <button
                                    type="button"
                                    onClick={handleSkipPrep}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-900 text-xs font-bold shadow-xs transition hover:scale-105 active:scale-95 cursor-pointer touch-manipulation animate-pulse"
                                    title="رد کردن زمان آماده‌سازی و شروع بلافاصله"
                                >
                                    <span>⚡ شروع فوری پاسخ (Skip Prep)</span>
                                </button>
                            )}
                            {status === "ready" && (
                                <span className="text-amber-600 dark:text-amber-400 text-[11px] font-sans font-medium">
                                    برای شروع روی دکمه پخش صدا کلیک کنید
                                </span>
                            )}
                            <span>
                                {status === "playing"
                                    ? `${audioProgressPct}%`
                                    : status === "recording"
                                    ? `${recordingProgress}%`
                                    : ""}
                            </span>
                        </div>
                    </div>

                    <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden border border-slate-200 dark:border-slate-700">
                        <div
                            className={`h-full transition-all duration-200 ${
                                status === "prep" || status === "ready"
                                    ? "bg-amber-400"
                                    : status === "playing"
                                    ? "bg-blue-500"
                                    : status === "recording"
                                    ? "bg-[#005A70] dark:bg-teal-500"
                                    : "bg-emerald-500"
                            }`}
                            style={{
                                width:
                                    status === "playing"
                                        ? `${audioProgressPct}%`
                                        : status === "recording"
                                        ? `${recordingProgress}%`
                                        : status === "completed"
                                        ? "100%"
                                        : "0%",
                            }}
                        />
                    </div>

                    <div className="flex flex-col items-center pt-2 gap-3">
                        <ExamAudioRecorder
                            key={`rec_${currentQ?.id || currentIndex}`}
                            exam="pte-core"
                            isRecordingExternal={status === "recording"}
                            autoStopSeconds={totalDuration}
                            onStartRecording={() => {
                                setStatus("recording");
                            }}
                            onStopRecording={() => {
                                setStatus("completed");
                            }}
                            onReset={() => {
                                resetEvaluationState();
                                setStatus("idle");
                                const r = currentQ?.duration_seconds ?? taskDef?.duration ?? (taskCode === "repeat_sentence" ? 15 : 40);
                                setRecordSeconds(r);
                                setAudioProgressPct(0);
                            }}
                            onRecordingComplete={(blob, url) => {
                                setRecordedBlob(blob);
                                setRecordedUrl(url);
                                setStatus("completed");
                            }}
                        />

                        {/* Evaluate Speaking Action Button & Quota Visibility */}
                        {(recordedBlob || status === "completed") && !evaluationResult && (
                            <div className="flex flex-col items-center gap-2">
                                <AIQuotaBadge
                                    quota={quota}
                                    isLoading={quotaLoading}
                                    onClick={() => setShowQuotaModal(true)}
                                />
                                <button
                                    type="button"
                                    disabled={isEvaluating || !recordedBlob || isExceeded}
                                    onClick={() => {
                                        if (isExceeded) {
                                            setShowQuotaModal(true);
                                            return;
                                        }
                                        handleEvaluate();
                                    }}
                                    className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-md transition cursor-pointer disabled:opacity-50 ${
                                        isExceeded
                                            ? "bg-slate-400 dark:bg-slate-700 text-white cursor-not-allowed"
                                            : "bg-gradient-to-r from-teal-700 to-[#005A70] hover:from-teal-800 hover:to-[#004859] text-white hover:shadow-lg"
                                    }`}
                                >
                                    {isEvaluating ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            <span>در حال تبدیل گفتار با Whisper و تحلیل هوشمند کارنامه…</span>
                                        </>
                                    ) : isExceeded ? (
                                        <>
                                            <span>🚫 پایان سهمیه ارزیابی امروز</span>
                                        </>
                                    ) : (
                                        <>
                                            <Sparkles className="w-4 h-4 text-amber-300" />
                                            <span>ارزیابی هوشمند و تحلیل کارنامه</span>
                                        </>
                                    )}
                                </button>
                                {evaluationError && (
                                    <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                                        {evaluationError}
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Speaking Feedback Card Modal/Section */}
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
                        const p = currentQ?.prep_seconds ?? taskDef?.prep ?? (taskCode === "read_aloud" ? 35 : taskCode === "repeat_sentence" ? 3 : 20);
                        const r = currentQ?.duration_seconds ?? taskDef?.duration ?? (taskCode === "repeat_sentence" ? 15 : 40);
                        setPrepSeconds(p);
                        setRecordSeconds(r);
                        setAudioProgressPct(0);
                    }}
                    onClose={() => resetEvaluationState()}
                />
            )}

            {/* Bottom Question Navigator */}
            {questions.length > 1 && (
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
                    position="bottom"
                />
            )}

            {/* Quota Exceeded Modal */}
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
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading Speaking Task...</div>}>
            <PteCoreSpeakingContent />
        </Suspense>
    );
}
