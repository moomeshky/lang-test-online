"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Mic, HelpCircle, ArrowRight, Sparkles, Loader2, Play, Image as ImageIcon } from "lucide-react";
import NaturalAudioPlayer from "@/components/common/NaturalAudioPlayer";
import ExamAudioRecorder from "@/components/common/ExamAudioRecorder";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import SpeakingFeedbackCard from "@/components/practice/SpeakingFeedbackCard";
import type { SpeakingEvaluationResponse } from "@/app/api/ai/evaluate-speaking/route";
import { getSupabaseClient } from "@/lib/supabase";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { recordLocalQuestionAttempt } from "@/lib/submissionsRepo";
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

const CELPIP_SPEAKING_METAS: Record<string, { title: string; faTitle: string; duration: string; desc: string }> = {
    "1": {
        title: "Giving Advice",
        faTitle: "مشاوره و راهنمایی به یک دوست",
        duration: "30s prep • 90s rec",
        desc: "Help a friend or colleague solve a practical dilemma regarding housing, work, or lifestyle.",
    },
    "2": {
        title: "Personal Experience",
        faTitle: "روایت یک تجربه شخصی",
        duration: "30s prep • 60s rec",
        desc: "Narrate a memorable personal event, celebration, or learning milestone with chronological flow.",
    },
    "3": {
        title: "Describing a Scene",
        faTitle: "توصیف دقیق تصویر و صحنه",
        duration: "30s prep • 60s rec",
        desc: "Provide a detailed spatial description of an illustrated community or workplace scene.",
    },
    "4": {
        title: "Making Predictions",
        faTitle: "پیش‌بینی وقایع بعدی در تصویر",
        duration: "30s prep • 60s rec",
        desc: "Predict likely subsequent events or actions based on the illustrated scene.",
    },
    "5": {
        title: "Comparing & Persuading",
        faTitle: "مقایسه دو گزینه و متقاعدسازی",
        duration: "60s prep • 60s rec",
        desc: "Compare two product or travel options and persuade a family member to choose your favorite.",
    },
    "6": {
        title: "Dealing with a Difficult Situation",
        faTitle: "مواجهه با شرایط سخت و تصمیم‌گیری",
        duration: "60s prep • 60s rec",
        desc: "Resolve a conflict or deliver challenging news politely and professionally.",
    },
    "7": {
        title: "Expressing Opinions",
        faTitle: "بیان نظر و استدلال درباره موضوع اجتماعی",
        duration: "30s prep • 90s rec",
        desc: "State your opinion on a social or community debate and substantiate it with examples.",
    },
    "8": {
        title: "Describing an Unusual Situation",
        faTitle: "توصیف یک شیء یا صحنه غیرمعمول",
        duration: "30s prep • 60s rec",
        desc: "Describe an unfamiliar object or strange scenario accurately over the phone.",
    },
};

function extractImageUrl(question?: ExamQuestion | null): string | null {
    if (!question) return null;
    const anyQ = question as any;

    if (question.metadata?.image_url && typeof question.metadata.image_url === "string") {
        return question.metadata.image_url.trim();
    }
    if (question.content?.image_url && typeof question.content.image_url === "string") {
        return question.content.image_url.trim();
    }
    if (anyQ.image_url && typeof anyQ.image_url === "string") {
        return anyQ.image_url.trim();
    }

    const passage = anyQ.passage || question.content?.passage_text;
    if (typeof passage === "string") {
        const trimmed = passage.trim();
        if (
            trimmed.startsWith("http://") ||
            trimmed.startsWith("https://") ||
            trimmed.startsWith("data:image/") ||
            trimmed.startsWith("/")
        ) {
            if (/\.(png|jpe?g|webp|svg|gif)($|\?)/i.test(trimmed) || trimmed.startsWith("data:image/")) {
                return trimmed;
            }
        }
        const mdMatch = trimmed.match(/!\[.*?\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)/i);
        if (mdMatch?.[1]) {
            return mdMatch[1];
        }
        const urlMatch = trimmed.match(/(https?:\/\/[^\s]+\.(?:png|jpe?g|webp|svg|gif)(?:\?[^\s]*)?)/i);
        if (urlMatch?.[1]) {
            return urlMatch[1];
        }
    }

    const prompt = question.content?.prompt_text || anyQ.prompt_text;
    if (typeof prompt === "string") {
        const mdMatch = prompt.match(/!\[.*?\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)/i);
        if (mdMatch?.[1]) {
            return mdMatch[1];
        }
    }

    return null;
}

function SceneParkSvg() {
    return (
        <svg
            viewBox="0 0 720 300"
            className="w-full h-auto max-h-[300px]"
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
            <rect x="291" y="183" width="8" height="18" fill="#2563eb" />
            <circle cx="315" cy="178" r="7" fill="#fbbf24" />
            <rect x="312" y="185" width="6" height="16" fill="#16a34a" />

            {/* Organic Apple Vendor Stall (Foreground Left) */}
            <polygon points="45,145 155,145 145,170 35,170" fill="#dc2626" />
            <polygon points="65,145 95,145 88,170 58,170" fill="#ffffff" />
            <polygon points="115,145 140,145 130,170 105,170" fill="#ffffff" />
            <rect x="48" y="170" width="94" height="42" fill="#d97706" />
            <text x="56" y="196" fontSize="11" fontWeight="bold" fill="#ffffff">
                🍎 APPLES
            </text>
            <circle cx="95" cy="155" r="9" fill="#15803d" />
            <rect x="91" y="164" width="8" height="26" fill="#475569" />

            {/* Cyclist Repairing Flat Tire (Right) */}
            <circle cx="490" cy="235" r="14" stroke="#334155" strokeWidth="3" fill="none" />
            <circle cx="535" cy="235" r="14" stroke="#334155" strokeWidth="3" fill="none" />
            <path d="M 490 235 L 512 215 L 535 235 L 512 235 Z" stroke="#2563eb" strokeWidth="2.5" fill="none" />
            <circle cx="478" cy="225" r="8" fill="#f59e0b" />
            <rect x="472" y="233" width="12" height="15" rx="3" fill="#dc2626" />

            {/* Elderly Couple Walking Golden Retriever (Center-Left Path) */}
            <circle cx="210" cy="208" r="7" fill="#64748b" />
            <rect x="206" y="215" width="8" height="22" fill="#3b82f6" />
            <circle cx="225" cy="210" r="7" fill="#94a3b8" />
            <rect x="221" y="217" width="8" height="20" fill="#ec4899" />
            {/* Dog */}
            <ellipse cx="245" cy="232" rx="10" ry="6" fill="#d97706" />
            <circle cx="253" cy="228" r="4" fill="#b45309" />
            <line x1="225" y1="225" x2="245" y2="230" stroke="#78350f" strokeWidth="1" />
        </svg>
    );
}

function CelpipSpeakingContent() {
    const params = useParams();
    const searchParams = useSearchParams();
    const rawTaskId = (params?.taskId as string) || "1";
    const canonical = canonicalTaskCode(rawTaskId, "celpip", "speaking");
    const taskDef = findTask(canonical) || findTask(rawTaskId);
    const taskMeta = CELPIP_SPEAKING_METAS[rawTaskId.replace(/\D/g, "")] || {
        title: taskDef?.title || `Speaking Task ${rawTaskId}`,
        faTitle: taskDef?.titleFa || `تسک گفتاری ${rawTaskId}`,
        duration: "30s prep • 90s rec",
        desc: taskDef?.desc || "Complete this CELPIP Speaking prompt following official test constraints.",
    };

    const initialQParam = searchParams.get("q");
    const [view, setView] = useState<"catalog" | "runner">(initialQParam !== null ? "runner" : "catalog");
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);
    const [phase, setPhase] = useState<"prep" | "recording" | "finished">("prep");
    const [prepSeconds, setPrepSeconds] = useState(30);
    const [recordSeconds, setRecordSeconds] = useState(60);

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
    };

    useEffect(() => {
        let alive = true;
        setIsLoading(true);
        loadQuestionsByTask("celpip", "speaking", rawTaskId).then((items) => {
            if (alive) {
                setQuestions(items);
                setIsLoading(false);
                if (items.length > 0) {
                    const startIdx = initialQParam !== null ? Math.min(Number(initialQParam) || 0, items.length - 1) : 0;
                    setCurrentIndex(startIdx);
                    const q = items[startIdx];
                    setPrepSeconds(q.prep_seconds ?? taskDef?.prep ?? 30);
                    setRecordSeconds(q.duration_seconds ?? taskDef?.duration ?? 60);
                    setPhase("prep");
                }
            }
        });
        return () => {
            alive = false;
        };
    }, [rawTaskId, taskDef?.prep, taskDef?.duration, initialQParam]);

    // Bug 2 Fix: Ensure page is at top on question mount or change
    useEffect(() => {
        if (view === "runner" && typeof window !== "undefined") {
            window.scrollTo({ top: 0, behavior: "instant" });
        }
    }, [view, currentIndex]);

    const handleStartPractice = (idx: number, _q: ExamQuestion) => {
        if (!questions[idx]) return;
        resetEvaluationState();
        setCurrentIndex(idx);
        const q = questions[idx];
        setPrepSeconds(q.prep_seconds ?? taskDef?.prep ?? 30);
        setRecordSeconds(q.duration_seconds ?? taskDef?.duration ?? 60);
        setPhase("prep");
        setView("runner");
        try {
            window.history.pushState(null, "", `${window.location.pathname}?q=${idx}`);
        } catch {}
    };

    const handleBackToList = () => {
        resetEvaluationState();
        setView("catalog");
        if (typeof window !== "undefined") {
            try {
                window.history.pushState(null, "", window.location.pathname);
            } catch {}
            window.dispatchEvent(new CustomEvent("practice-submission-created"));
        }
    };

    const handleSelectIndex = (idx: number) => {
        if (!questions[idx]) return;
        resetEvaluationState();
        setCurrentIndex(idx);
        const q = questions[idx];
        setPrepSeconds(q.prep_seconds ?? taskDef?.prep ?? 30);
        setRecordSeconds(q.duration_seconds ?? taskDef?.duration ?? 60);
        setPhase("prep");
        try {
            window.history.replaceState(null, "", `${window.location.pathname}?q=${idx}`);
        } catch {}
    };

    const currentQ = questions[currentIndex];
    const taskNum = rawTaskId.replace(/\D/g, "") || "1";
    const promptText =
        currentQ?.content?.prompt_text ||
        currentQ?.content?.passage_text ||
        "A friend of yours is planning to move to your city for work. Call your friend and give them advice on finding housing, commuting, and getting settled.";
    const imageUrl = extractImageUrl(currentQ);
    const isPictureTask = taskNum === "3" || taskNum === "4" || (currentQ as any)?.visualType === "scene_park";

    const handleEvaluate = async () => {
        if (isExceeded) {
            setShowQuotaModal(true);
            return;
        }
        if (!recordedBlob) return;
        setIsEvaluating(true);
        setEvaluationError(null);
        try {
            // 1. Transcribe audio via Whisper
            const formData = new FormData();
            formData.append("file", recordedBlob, "speaking_recording.webm");
            formData.append("language", "en");

            const transRes = await fetch("/api/ai/transcribe-audio", {
                method: "POST",
                body: formData,
            });

            const transData = await transRes.json();
            if (!transRes.ok) throw new Error(transData.error || "خطا در پیاده‌سازی صدا با Whisper");

            const transcript = transData.transcript || "";
            const wpm = transData.wpm || 0;
            const pause_count = transData.pause_count || 0;
            const duration = transData.duration || (currentQ?.duration_seconds ?? taskDef?.duration ?? 60);

            setTranscriptionResult({ transcript, wpm, pause_count, duration });

            // 2. Resolve User & Upload Audio to Storage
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
                    exam: "celpip",
                    taskId: rawTaskId,
                    userId,
                    authToken: token,
                });
                if (uploadRes.success && uploadRes.audioUrl) {
                    audioUrl = uploadRes.audioUrl;
                }
            } catch (storageErr) {
                console.warn("[CELPIP Speaking] Audio storage upload non-fatal error:", storageErr);
            }

            // 3. Multi-dimensional Speaking Evaluation
            const evalRes = await fetch("/api/ai/evaluate-speaking", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({
                    exam: "celpip",
                    question_id: currentQ?.id ? String(currentQ.id) : undefined,
                    task_id: rawTaskId,
                    task_type: `CELPIP Speaking Task ${taskNum}: ${taskMeta.title}`,
                    prompt_text: promptText,
                    transcript: transcript,
                    wpm: wpm,
                    pause_count: pause_count,
                    target_benchmark: "CLB 9",
                    user_id: userId,
                    audio_url: audioUrl,
                }),
            });

            const evalData = await evalRes.json();
            if (!evalRes.ok) {
                if (evalRes.status === 429 || evalData?.error === "quota_exceeded") {
                    setShowQuotaModal(true);
                }
                throw new Error(evalData.message || evalData.error || "خطا در ارزیابی گفتار");
            }

            setEvaluationResult(evalData);
            if (currentQ?.id) {
                markQuestionAsSolved(currentQ.id);
                recordLocalQuestionAttempt({
                    questionId: currentQ.id,
                    score: evalData.overall_score,
                    benchmarkLevel: evalData.estimated_benchmark,
                    exam: "celpip",
                });
                if (typeof window !== "undefined") {
                    window.dispatchEvent(
                        new CustomEvent("practice-submission-created", {
                            detail: { questionId: currentQ.id, exam: "celpip", skill: "speaking" },
                        })
                    );
                }
            }
            refreshQuota();
        } catch (err: any) {
            setEvaluationError(err?.message || "خطا در برقراری ارتباط با موتور ارزیابی هوشمند.");
        } finally {
            setIsEvaluating(false);
        }
    };

    useEffect(() => {
        if (view !== "runner") return;
        let timer: NodeJS.Timeout;
        if (phase === "prep" && prepSeconds > 0) {
            timer = setInterval(() => setPrepSeconds((s) => s - 1), 1000);
        } else if (phase === "prep" && prepSeconds === 0) {
            setPhase("recording");
        } else if (phase === "recording" && recordSeconds > 0) {
            timer = setInterval(() => setRecordSeconds((s) => s - 1), 1000);
        } else if (phase === "recording" && recordSeconds === 0) {
            setPhase("finished");
            if (currentQ?.id) markQuestionAsSolved(currentQ.id);
        }
        return () => clearInterval(timer);
    }, [view, phase, prepSeconds, recordSeconds, currentQ?.id]);

    // If Catalog View: Render Question Catalog
    if (view === "catalog") {
        return (
            <TaskQuestionCatalog
                exam="celpip"
                skill="speaking"
                taskId={taskNum}
                taskTitle={`Speaking Task ${taskNum}: ${taskMeta.title}`}
                taskTitleFa={taskMeta.faTitle}
                taskBadge={`Speaking • Task ${taskNum} of 8`}
                taskBadgeFa={`مهارت گفتاری • تسک ${taskNum} از ۸`}
                taskDuration={taskMeta.duration}
                taskDescription={taskMeta.desc}
                questions={questions}
                isLoading={isLoading}
                backHref="/practice/celpip"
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
                    backToListHref={`/practice/celpip/speaking/${rawTaskId}`}
                    exam="celpip"
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                />
            )}

            {/* נوار وضعیت دو مرحله‌ای سلپیپ */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div>
                    <span className="text-xs font-bold text-[var(--theme-primary)] uppercase tracking-wider">
                        Speaking Task {taskNum} of 8
                    </span>
                    <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
                        {currentQ?.task_title || taskMeta.title}
                    </h2>
                </div>

                <div className="flex items-center gap-3">
                    {/* دکمه شروع فوری ضبط (Skip Prep) */}
                    {phase === "prep" && (
                        <button
                            type="button"
                            onClick={() => {
                                setPrepSeconds(0);
                                setPhase("recording");
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold text-xs shadow-xs transition hover:scale-105 active:scale-95 cursor-pointer touch-manipulation animate-pulse"
                            title="رد کردن زمان آماده‌سازی و شروع بلافاصله ضبط"
                        >
                            <span>⚡ شروع فوری پاسخ (Skip Prep)</span>
                        </button>
                    )}

                    {/* باکس زمان آماده‌سازی */}
                    <div
                        className={`px-3.5 py-1.5 rounded-xl text-center border transition ${phase === "prep"
                                ? "bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-900 dark:text-blue-200"
                                : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400"
                            }`}
                    >
                        <div className="text-[10px] uppercase font-bold tracking-wider">Preparation Time</div>
                        <div className="text-base font-mono font-bold">{prepSeconds}s</div>
                    </div>

                    {/* باکس زمان ضبط صدا */}
                    <div
                        className={`px-3.5 py-1.5 rounded-xl text-center border transition ${phase === "recording"
                                ? "bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 animate-pulse"
                                : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400"
                            }`}
                    >
                        <div className="text-[10px] uppercase font-bold tracking-wider flex items-center justify-center gap-1">
                            <span className={`w-2 h-2 rounded-full ${phase === "recording" ? "bg-red-600" : "bg-slate-400"}`} />
                            Recording Time
                        </div>
                        <div className="text-base font-mono font-bold">{recordSeconds}s</div>
                    </div>
                </div>
            </div>

            {/* صورت سوال و دستورالعمل */}
            <div className="flex-1 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-xs">
                <div className="space-y-4">
                    {/* Scene Illustration if image URL exists or if Task 3/4 */}
                    {imageUrl ? (
                        <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 sm:p-4 shadow-xs space-y-2">
                            <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                                <span className="flex items-center gap-1.5 text-[var(--theme-primary)] dark:text-[var(--theme-accent)]">
                                    <ImageIcon className="w-4 h-4" />
                                    <span>Official Exam Scene / Illustration</span>
                                </span>
                                <span className="text-[11px] text-slate-500 font-normal" dir="rtl">
                                    تصویر صحنه آزمون جهت مشاهده، توصیف جزئیات یا پیش‌بینی
                                </span>
                            </div>
                            <div className="relative w-full max-h-[420px] overflow-hidden rounded-xl bg-white dark:bg-slate-900 flex items-center justify-center border border-slate-200/60 dark:border-slate-700/60 p-2">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={imageUrl}
                                    alt={currentQ?.title || "Speaking Scene Illustration"}
                                    className="max-h-[400px] w-auto max-w-full object-contain mx-auto rounded-lg shadow-xs"
                                    loading="eager"
                                />
                            </div>
                        </div>
                    ) : isPictureTask ? (
                        <div className="rounded-2xl overflow-hidden border-2 border-sky-200 dark:border-sky-800 bg-gradient-to-b from-sky-100 via-sky-50 to-emerald-100 dark:from-slate-800 dark:via-slate-800 dark:to-emerald-950/50 p-3 sm:p-4 shadow-xs space-y-3">
                            <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                                <span className="flex items-center gap-1.5 text-sky-700 dark:text-sky-300">
                                    <ImageIcon className="w-4 h-4" />
                                    <span>Official Scene Illustration — Riverside Community Park</span>
                                </span>
                                <span dir="rtl" className="text-sky-700 dark:text-sky-300 text-[11px] font-normal">
                                    جزئیات صحنه را با عبارات مکانی توصیف کنید یا وقایع بعدی را پیش‌بینی نمایید
                                </span>
                            </div>
                            <div className="w-full max-h-[340px] overflow-hidden rounded-xl bg-gradient-to-b from-sky-200 via-sky-100 to-emerald-200 border border-white/60 shadow-inner flex items-center justify-center p-2">
                                <SceneParkSvg />
                            </div>
                        </div>
                    ) : null}

                    <div className="flex items-start gap-3 text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm leading-relaxed" dir="ltr">
                        <HelpCircle className="w-5 h-5 text-[var(--theme-primary)] shrink-0 mt-0.5" />
                        <div className="flex-1 text-left">
                            <p className="font-semibold text-slate-900 dark:text-white mb-1">Task Prompt Template:</p>
                            <p className="whitespace-pre-line leading-relaxed">
                                {promptText}
                            </p>
                            <div className="mt-3 flex justify-start">
                                <NaturalAudioPlayer
                                    key={currentQ?.id || currentIndex}
                                    text={promptText}
                                    voice="en-CA-LiamNeural"
                                    label="Listen to Prompt"
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Enregistreur audio en direct avec analyseur d'ondes */}
                <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800 flex flex-col items-center justify-center">
                    <ExamAudioRecorder
                        key={currentQ?.id || currentIndex}
                        exam="celpip"
                        isRecordingExternal={phase === "recording"}
                        autoStopSeconds={currentQ?.duration_seconds ?? taskDef?.duration ?? 60}
                        onRecordingComplete={(blob, url) => {
                            setRecordedBlob(blob);
                            setRecordedUrl(url);
                            setPhase("finished");
                        }}
                    />
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-3 font-medium">
                        {phase === "prep" && "Read the prompt and prepare your response..."}
                        {phase === "recording" && "Microphone is recording... Speak clearly into your mic."}
                        {phase === "finished" && !recordedBlob && "Response completed. Ready to submit."}
                        {recordedBlob && "صدا با موفقیت ضبط شد. اکنون می‌توانید ارزیابی هوشمند را آغاز کنید."}
                    </p>

                    {/* Evaluation Trigger Button & Quota Visibility */}
                    {(recordedBlob || phase === "finished") && !evaluationResult && (
                        <div className="mt-4 flex flex-col items-center gap-2">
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
                                        : "bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white hover:shadow-lg"
                                }`}
                            >
                                {isEvaluating ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        <span>در حال تبدیل گفتار با Whisper و تحلیل هوش مصنوعی…</span>
                                    </>
                                ) : isExceeded ? (
                                    <>
                                        <span>🚫 پایان سهمیه ارزیابی امروز</span>
                                    </>
                                ) : (
                                    <>
                                        <Sparkles className="w-4 h-4 text-amber-300" />
                                        <span>ارزیابی پاسخ (Whisper STT + AI Scoring)</span>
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

            {/* Speaking Feedback Card Modal/Section */}
            {(evaluationResult || transcriptionResult) && transcriptionResult && (
                <SpeakingFeedbackCard
                    evaluation={evaluationResult}
                    isLoadingEvaluation={isEvaluating && !evaluationResult}
                    transcript={transcriptionResult.transcript}
                    wpm={transcriptionResult.wpm}
                    pauseCount={transcriptionResult.pause_count}
                    durationSeconds={transcriptionResult.duration}
                    exam="celpip"
                    taskTitle={`CELPIP Speaking Task ${taskNum}: ${taskMeta.title}`}
                    onRetry={() => {
                        resetEvaluationState();
                        setPhase("prep");
                        setPrepSeconds(currentQ?.prep_seconds ?? taskDef?.prep ?? 30);
                        setRecordSeconds(currentQ?.duration_seconds ?? taskDef?.duration ?? 60);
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
                    backToListHref={`/practice/celpip/speaking/${rawTaskId}`}
                    exam="celpip"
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

export default function CelpipSpeakingTaskPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading Speaking Task...</div>}>
            <CelpipSpeakingContent />
        </Suspense>
    );
}
