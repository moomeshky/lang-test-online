"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { Mic, HelpCircle, ArrowRight, Sparkles, Loader2, Play, Image as ImageIcon, CheckCircle2 } from "lucide-react";
import NaturalAudioPlayer from "@/components/common/NaturalAudioPlayer";
import ExamAudioRecorder, { playOfficialStartBeep } from "@/components/common/ExamAudioRecorder";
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
import { useIsOfficialSimulator } from "@/hooks/useIsOfficialSimulator";
import { usePlatform } from "@/components/PlatformContext";
import {
    loadQuestionsByTask,
    findTask,
    type ExamQuestion,
} from "@/lib/questionsRepo";
import { resolveCelpipTaskParam } from "@/lib/celpipRouteHelper";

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
        duration: "60s select • 60s prep • 60s rec",
        desc: "Select one of two options (60s), prepare your comparison against the alternative (60s), and persuade the listener (60s).",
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

function UnusualCatTableSvg() {
    return (
        <svg
            viewBox="0 0 640 280"
            className="w-full h-auto max-h-[290px]"
            role="img"
            aria-label="Futuristic circular glass coffee table with glowing blue aquarium base, spiral wooden cat ramp, velvet hammock, two orange tabby cats, wireless charger, and bonsai planter"
        >
            <rect width="640" height="280" rx="14" fill="#0f172a" />
            {/* Ambient floor rug */}
            <ellipse cx="320" cy="245" rx="250" ry="24" fill="#1e293b" stroke="#334155" strokeWidth="2" />
            {/* Panoramic Glowing Neon-Blue Aquarium Cylinder Base */}
            <rect x="210" y="95" width="220" height="135" rx="22" fill="#0284c7" stroke="#38bdf8" strokeWidth="3" />
            <rect x="220" y="105" width="200" height="115" rx="16" fill="#0369a1" />
            {/* Tropical Fish & Bubbles inside Aquarium */}
            <polygon points="260,150 278,142 278,158" fill="#fb923c" />
            <circle cx="255" cy="150" r="6" fill="#f97316" />
            <polygon points="365,175 348,168 348,182" fill="#facc15" />
            <circle cx="370" cy="175" r="5" fill="#eab308" />
            <circle cx="290" cy="130" r="3" fill="#bae6fd" />
            <circle cx="296" cy="118" r="4" fill="#bae6fd" />
            <circle cx="340" cy="140" r="3" fill="#bae6fd" />
            {/* Spiral Wooden Climbing Ramp wrapping around base */}
            <path d="M 195 215 Q 320 185 445 155" stroke="#d97706" strokeWidth="12" fill="none" strokeLinecap="round" />
            <path d="M 195 215 Q 320 185 445 155" stroke="#fbbf24" strokeWidth="4" fill="none" strokeDasharray="8,6" />
            {/* Suspended Velvet Cat Hammock & Orange Tabby Cat #1 */}
            <path d="M 245 185 Q 320 225 395 185" fill="#7c3aed" stroke="#c4b5fd" strokeWidth="2" />
            <circle cx="315" cy="192" r="11" fill="#fb923c" />
            <ellipse cx="332" cy="196" rx="16" ry="9" fill="#f97316" />
            {/* Tempered Glass Tabletop */}
            <ellipse cx="320" cy="92" rx="215" ry="26" fill="#e0f2fe" fillOpacity="0.35" stroke="#7dd3fc" strokeWidth="3" />
            {/* Transparent Acrylic Bubble Dome on Top with Orange Tabby Cat #2 */}
            <path d="M 285 90 A 35 32 0 0 1 355 90 Z" fill="#bae6fd" fillOpacity="0.45" stroke="#38bdf8" strokeWidth="2" />
            <circle cx="320" cy="76" r="12" fill="#f97316" />
            <polygon points="310,68 314,56 320,66" fill="#ea580c" />
            <polygon points="330,68 326,56 320,66" fill="#ea580c" />
            {/* Wireless Charging Pad (Left) & Mini Bonsai Planter (Right) */}
            <ellipse cx="165" cy="92" rx="28" ry="10" fill="#10b981" stroke="#6ee7b7" strokeWidth="1.5" />
            <text x="142" y="95" fontSize="9" fontWeight="bold" fill="#064e3b">⚡ CHARGE</text>
            <rect x="445" y="78" width="28" height="14" rx="4" fill="#78350f" />
            <circle cx="459" cy="68" r="14" fill="#16a34a" />
            <circle cx="468" cy="72" r="10" fill="#15803d" />
            {/* Labels for clarity */}
            <text x="24" y="32" fontSize="12" fontWeight="bold" fill="#38bdf8">
                🛋️ Futuristic Aquarium &amp; Cat-Tunnel Coffee Table
            </text>
            <text x="24" y="50" fontSize="10" fill="#94a3b8">
                Tempered Glass Top • Glowing Fish Tank • Spiral Cat Ramp &amp; Velvet Hammock • Wireless Charger &amp; Bonsai
            </text>
        </svg>
    );
}

function CelpipSpeakingContent() {
    const params = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const isSimulation = useIsOfficialSimulator();
    const { setPracticeMode, setExamMode, setActiveExam } = usePlatform();

    const rawTaskId = (params?.taskId as string) || "1";
    const resolvedRoute = resolveCelpipTaskParam(rawTaskId, "speaking");
    const taskNum = resolvedRoute.taskNum;
    const targetQuestionId = searchParams.get("qid") || resolvedRoute.directQuestionId;
    const canonical = resolvedRoute.canonicalTaskCode;
    const taskDef = findTask(canonical) || findTask(taskNum);
    const taskMeta = CELPIP_SPEAKING_METAS[taskNum] || {
        title: taskDef?.title || `Speaking Task ${taskNum}`,
        faTitle: taskDef?.titleFa || `تسک گفتاری ${taskNum}`,
        duration: "30s prep • 90s rec",
        desc: taskDef?.desc || "Complete this CELPIP Speaking prompt following official test constraints.",
    };

    useEffect(() => {
        setActiveExam("CELPIP");
    }, [setActiveExam]);

    const switchMode = (targetMode: "simulator" | "practice") => {
        setPracticeMode(targetMode);
        setExamMode(targetMode === "simulator" ? "simulation" : "practice");
        const nextParams = new URLSearchParams(
            typeof window !== "undefined" ? window.location.search : searchParams.toString()
        );
        nextParams.set("mode", targetMode);
        router.replace(`/practice/celpip/speaking/${taskNum}?${nextParams.toString()}`, { scroll: false });
    };

    const modeParamValue = isSimulation ? "simulator" : "practice";
    const initialQParam = searchParams.get("q");
    const [view, setView] = useState<"catalog" | "runner">(
        initialQParam !== null || Boolean(targetQuestionId) ? "runner" : "catalog"
    );
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);

    // Task 5 has 3 official stages: 60s Selection -> 60s Preparation -> 60s Recording
    const isTask5 = taskNum === "5";
    const [phase, setPhase] = useState<"select" | "prep" | "recording" | "finished">(isTask5 ? "select" : "prep");
    const [selectSeconds, setSelectSeconds] = useState(60);
    const [prepSeconds, setPrepSeconds] = useState(isTask5 ? 60 : 30);
    const [recordSeconds, setRecordSeconds] = useState(60);
    const [isTimerPaused, setIsTimerPaused] = useState(false);
    const [selectedCompareIdx, setSelectedCompareIdx] = useState<number>(0);
    const [showPracticeHelper, setShowPracticeHelper] = useState(false);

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

    const initTimersForQuestion = (q: ExamQuestion | undefined) => {
        setIsTimerPaused(false);
        if (isTask5) {
            setSelectSeconds(60);
            setPrepSeconds(q?.prep_seconds ?? 60);
            setRecordSeconds(q?.duration_seconds ?? 60);
            setPhase("select");
            setSelectedCompareIdx(0);
        } else {
            setPrepSeconds(q?.prep_seconds ?? taskDef?.prep ?? 30);
            setRecordSeconds(q?.duration_seconds ?? taskDef?.duration ?? 60);
            setPhase("prep");
        }
    };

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
        loadQuestionsByTask("celpip", "speaking", canonical).then((items) => {
            if (alive) {
                setQuestions(items);
                setIsLoading(false);
                if (items.length > 0) {
                    let startIdx = initialQParam !== null ? Math.min(Number(initialQParam) || 0, items.length - 1) : 0;
                    if (targetQuestionId) {
                        const found = items.findIndex((it) => it.id === targetQuestionId);
                        if (found >= 0) startIdx = found;
                        setView("runner");
                    }
                    setCurrentIndex(startIdx);
                    initTimersForQuestion(items[startIdx]);
                }
            }
        });
        return () => {
            alive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [canonical, taskDef?.prep, taskDef?.duration, initialQParam, targetQuestionId]);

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
        initTimersForQuestion(questions[idx]);
        setView("runner");
        try {
            window.history.pushState(null, "", `/practice/celpip/speaking/${taskNum}?q=${idx}&mode=${modeParamValue}`);
        } catch {}
    };

    const handleBackToList = () => {
        resetEvaluationState();
        setView("catalog");
        if (typeof window !== "undefined") {
            try {
                window.history.pushState(null, "", `/practice/celpip/speaking/${taskNum}?mode=${modeParamValue}`);
            } catch {}
            window.dispatchEvent(new CustomEvent("practice-submission-created"));
        }
    };

    const handleSelectIndex = (idx: number) => {
        if (!questions[idx]) return;
        resetEvaluationState();
        setCurrentIndex(idx);
        initTimersForQuestion(questions[idx]);
        try {
            window.history.replaceState(null, "", `/practice/celpip/speaking/${taskNum}?q=${idx}&mode=${modeParamValue}`);
        } catch {}
    };

    const currentQ = questions[currentIndex];
    const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
    const promptText =
        currentQ?.content?.prompt_text ||
        currentQ?.content?.passage_text ||
        "A friend of yours is planning to move to your city for work. Call your friend and give them advice on finding housing, commuting, and getting settled.";
    const imageUrl = extractImageUrl(currentQ);
    const imageKeyElements =
        currentQ?.content?.image_key_elements || currentQ?.content?.key_points || [];
    const sampleAnswer = currentQ?.content?.sample_answer || "";
    const faTranslation = currentQ?.content?.fa_translation || "";
    const shablons = currentQ?.content?.shablons || [];
    const suggestedVocab = currentQ?.content?.suggested_vocab || [];
    const compareOptions = currentQ?.content?.compare_options || [];
    const compareCounterOption = currentQ?.content?.compare_counter_option || null;
    const compareStep1Prompt = currentQ?.content?.compare_step1_prompt || "";
    const compareStep2Prompt = currentQ?.content?.compare_step2_prompt || "";
    const hasStructuredTask5 = isTask5 && compareOptions.length >= 2;
    const visualType = currentQ?.content?.visual_type || (currentQ as any)?.visualType;

    const isSceneParkTask =
        taskNum === "3" ||
        taskNum === "4" ||
        visualType === "scene_park";
    const isUnusualItemTask =
        taskNum === "8" ||
        visualType === "unusual_item";
    const isPictureTask =
        isSceneParkTask ||
        isUnusualItemTask ||
        taskNum === "5" ||
        Boolean(imageUrl);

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

            // Build contextual prompt for Task 5 comparison options if present
            let effectivePromptText = promptText;
            if (hasStructuredTask5) {
                const chosenOpt = compareOptions[selectedCompareIdx] || compareOptions[0];
                const altOpt = compareCounterOption || compareOptions[selectedCompareIdx === 0 ? 1 : 0] || compareOptions[1];
                const step2Intro = compareStep2Prompt || promptText;
                effectivePromptText = `${step2Intro}\n\nCandidate's Selected Option (${chosenOpt.name}${chosenOpt.price ? ` - ${chosenOpt.price}` : ""}): ${(chosenOpt.specs || []).join("; ")}\nThird Alternative Option (${altOpt.name}${altOpt.price ? ` - ${altOpt.price}` : ""}): ${(altOpt.specs || []).join("; ")}`;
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
                    prompt_text: effectivePromptText,
                    transcript: transcript,
                    is_visual_task: isPictureTask || Boolean(imageUrl),
                    image_key_elements: imageKeyElements,
                    key_points: imageKeyElements,
                    sample_answer: sampleAnswer || undefined,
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
        if (!isSimulation && isTimerPaused) return;
        let timer: NodeJS.Timeout;
        if (phase === "select" && selectSeconds > 0) {
            timer = setInterval(() => setSelectSeconds((s) => s - 1), 1000);
        } else if (phase === "select" && selectSeconds === 0) {
            setPhase("prep");
        } else if (phase === "prep" && prepSeconds > 0) {
            timer = setInterval(() => setPrepSeconds((s) => s - 1), 1000);
        } else if (phase === "prep" && prepSeconds === 0) {
            playOfficialStartBeep();
            setPhase("recording");
        } else if (phase === "recording" && recordSeconds > 0) {
            timer = setInterval(() => setRecordSeconds((s) => s - 1), 1000);
        } else if (phase === "recording" && recordSeconds === 0) {
            setPhase("finished");
            if (currentQ?.id) markQuestionAsSolved(currentQ.id);
        }
        return () => clearInterval(timer);
    }, [view, phase, selectSeconds, prepSeconds, recordSeconds, currentQ?.id, isSimulation, isTimerPaused]);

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
                backHref={`/practice/celpip?skill=speaking&mode=${modeParamValue}`}
                onStartPractice={handleStartPractice}
            />
        );
    }

    // Runner View
    return (
        <div className="flex-1 flex flex-col gap-4 max-w-4xl w-full mx-auto px-4 py-4">
            {/* Simulator vs Practice Mode Banner & Switcher */}
            <div
                dir="rtl"
                className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 transition-all ${
                    isSimulation
                        ? "bg-rose-950/90 text-rose-100 border-rose-800 shadow-sm"
                        : "bg-emerald-950/90 text-emerald-100 border-emerald-800 shadow-sm"
                }`}
            >
                <div className="flex items-center gap-2.5 text-xs">
                    <span className="text-lg">{isSimulation ? "🔒" : "🌱"}</span>
                    <div>
                        <span className="font-black text-white">
                            {isSimulation
                                ? "حالت شبیه‌ساز رسمی آزمون CELPIP (Official Exam Simulator)"
                                : "حالت تمرین آزاد و آموزشی (Flexible Practice Mode)"}
                        </span>
                        <p className="text-[11px] opacity-90 mt-0.5">
                            {isSimulation
                                ? "تایمرهای آماده‌سازی و ضبط غیرقابل توقف • مطالعه بی‌صدای صورت سوال (بدون پخش صوتی) • تک‌ضبطی مطابق نرم‌افزار رسمی Paragon"
                                : "امکان توقف، ریست و رد کردن تایمر • پخش صوتی صورت سوال • شابلون‌های CLB 9+، ترجمه فارسی، لغات کلیدی و نمونه پاسخ صوتی"}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-900/80 p-1 rounded-xl border border-slate-700 self-end sm:self-auto shrink-0">
                    <button
                        type="button"
                        onClick={() => switchMode("practice")}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                            !isSimulation
                                ? "bg-emerald-600 text-white shadow-xs"
                                : "text-slate-300 hover:text-white"
                        }`}
                    >
                        🌱 تمرین آزاد
                    </button>
                    <button
                        type="button"
                        onClick={() => switchMode("simulator")}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                            isSimulation
                                ? "bg-rose-600 text-white shadow-xs"
                                : "text-slate-300 hover:text-white"
                        }`}
                    >
                        🔒 شبیه‌ساز آزمون
                    </button>
                </div>
            </div>

            {/* Question Navigator Carousel with Back to List Button */}
            {questions.length > 0 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    backToListHref={`/practice/celpip/speaking/${rawTaskId}?mode=${modeParamValue}`}
                    exam="celpip"
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                />
            )}

            {/* نوار وضعیت زمان‌بندی سلپیپ */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div>
                    <span className="text-xs font-bold text-[var(--theme-primary)] uppercase tracking-wider">
                        Speaking Task {taskNum} of 8
                    </span>
                    <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
                        {currentQ?.task_title || taskMeta.title}
                    </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    {/* کنترل‌های تمرین آزاد (توقف، ریست، رد کردن مرحله) — فقط در حالت تمرین آزاد */}
                    {!isSimulation && (
                        <div className="flex items-center gap-1.5">
                            {(phase === "select" || phase === "prep" || phase === "recording") && (
                                <button
                                    type="button"
                                    onClick={() => setIsTimerPaused((p) => !p)}
                                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition cursor-pointer"
                                >
                                    {isTimerPaused ? "▶ ادامه" : "⏸ توقف"}
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => {
                                    resetEvaluationState();
                                    initTimersForQuestion(currentQ);
                                }}
                                className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition cursor-pointer"
                                title="ریست تایمر و شروع دوباره سوال"
                            >
                                ↺ ریست
                            </button>
                            {phase === "select" && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectSeconds(0);
                                        setPhase("prep");
                                    }}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                                >
                                    <span>تأیید گزینه و شروع آماده‌سازی ⬅</span>
                                </button>
                            )}
                            {phase === "prep" && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setPrepSeconds(0);
                                        playOfficialStartBeep();
                                        setPhase("recording");
                                    }}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold text-xs shadow-xs transition hover:scale-105 active:scale-95 cursor-pointer touch-manipulation"
                                    title="رد کردن زمان آماده‌سازی و شروع بلافاصله ضبط"
                                >
                                    <span>⚡ شروع فوری ضبط (Skip Prep)</span>
                                </button>
                            )}
                        </div>
                    )}

                    {/* Task 5 Selection Timer Box */}
                    {isTask5 && (
                        <div
                            className={`px-3.5 py-1.5 rounded-xl text-center border transition ${
                                phase === "select"
                                    ? "bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-800 text-indigo-900 dark:text-indigo-200"
                                    : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400"
                            }`}
                        >
                            <div className="text-[10px] uppercase font-bold tracking-wider">Selection Time</div>
                            <div className="text-base font-mono font-bold">{selectSeconds}s</div>
                        </div>
                    )}

                    {/* باکس زمان آماده‌سازی */}
                    <div
                        className={`px-3.5 py-1.5 rounded-xl text-center border transition ${
                            phase === "prep"
                                ? "bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-900 dark:text-blue-200"
                                : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400"
                        }`}
                    >
                        <div className="text-[10px] uppercase font-bold tracking-wider">Preparation Time</div>
                        <div className="text-base font-mono font-bold">{prepSeconds}s</div>
                    </div>

                    {/* باکس زمان ضبط صدا */}
                    <div
                        className={`px-3.5 py-1.5 rounded-xl text-center border transition ${
                            phase === "recording"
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
                    {/* Task 5 Official 2-Stage Visual Comparison Flow (Step 1: Choose 1 of 2 images -> Step 2: Chosen image vs 3rd Counter-Option image) */}
                    {hasStructuredTask5 && (
                        <div className="space-y-4" dir="ltr">
                            {/* Stage Header Banner */}
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-indigo-50/80 dark:bg-indigo-950/40 px-4 py-3 rounded-xl border border-indigo-200 dark:border-indigo-800">
                                <div className="space-y-0.5">
                                    <div className="text-xs font-extrabold text-indigo-900 dark:text-indigo-200">
                                        {phase === "select"
                                            ? "Step 1 of 2 — Selection Phase (60s • No Speaking)"
                                            : `Step 2 of 2 — ${phase === "prep" ? "Preparation Phase (60s)" : phase === "recording" ? "Recording & Persuading (60s)" : "Completed"}: Compare Your Choice vs. 3rd Option`}
                                    </div>
                                    <div className="text-[11px] text-indigo-700 dark:text-indigo-300" dir="rtl">
                                        {phase === "select"
                                            ? "مرحله ۱: یکی از دو تصویر/گزینه زیر را انتخاب کنید (در این مرحله نیازی به صحبت کردن نیست)."
                                            : `مرحله ۲: تصویر و مشخصات انتخاب شما (${compareOptions[selectedCompareIdx]?.name}) در کنار پیشنهاد سوم قرار گرفته است؛ با مقایسه این دو، طرف مقابل را متقاعد کنید.`}
                                    </div>
                                </div>
                                {phase !== "select" && !isSimulation && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setPhase("select");
                                            setSelectSeconds(60);
                                        }}
                                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-slate-700 transition cursor-pointer shrink-0"
                                        dir="rtl"
                                    >
                                        ← بازگشت به مرحله ۱ و تغییر انتخاب
                                    </button>
                                )}
                            </div>

                            {/* Active Stage Prompt Instruction */}
                            <div className="flex items-start gap-3 text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm leading-relaxed">
                                <HelpCircle className="w-5 h-5 text-[var(--theme-primary)] shrink-0 mt-0.5" />
                                <div className="flex-1 text-left">
                                    <p className="font-semibold text-slate-900 dark:text-white mb-1">
                                        {phase === "select" ? "Step 1 Instructions:" : "Step 2 Persuasion Prompt:"}
                                    </p>
                                    <p className="whitespace-pre-line leading-relaxed">
                                        {phase === "select" ? (compareStep1Prompt || promptText) : (compareStep2Prompt || promptText)}
                                    </p>
                                    {!isSimulation && (
                                        <div className="mt-3 flex justify-start">
                                            <NaturalAudioPlayer
                                                key={`${currentQ?.id || currentIndex}-${phase === "select" ? "s1" : "s2"}`}
                                                text={phase === "select" ? (compareStep1Prompt || promptText) : (compareStep2Prompt || promptText)}
                                                voice="en-CA-LiamNeural"
                                                label="Listen to Prompt (Practice Mode)"
                                            />
                                        </div>
                                    )}
                                </div>
                            </div>

                            {phase === "select" ? (
                                /* STAGE 1: 2 Options Side-by-Side (Image 1 vs Image 2) */
                                <>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {compareOptions.slice(0, 2).map((opt, idx) => {
                                            const isSelected = selectedCompareIdx === idx;
                                            return (
                                                <div
                                                    key={opt.id || idx}
                                                    onClick={() => setSelectedCompareIdx(idx)}
                                                    className={`relative rounded-2xl p-4 border-2 transition-all cursor-pointer flex flex-col gap-3 ${
                                                        isSelected
                                                            ? "border-indigo-600 dark:border-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/40 shadow-md ring-2 ring-indigo-500/20"
                                                            : "border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 hover:border-indigo-300"
                                                    }`}
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div>
                                                            <span className="inline-block text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 mb-1">
                                                                {opt.badge || `Option ${idx === 0 ? "A" : "B"}`}
                                                            </span>
                                                            <h3 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                                                                {opt.name}
                                                            </h3>
                                                        </div>
                                                        <div className="text-right shrink-0">
                                                            {opt.price && (
                                                                <span className="text-sm font-black text-emerald-700 dark:text-emerald-400">
                                                                    {opt.price}
                                                                </span>
                                                            )}
                                                            {isSelected && (
                                                                <div className="flex items-center justify-end gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
                                                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                                                    <span>Your Choice</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {opt.image_url && (
                                                        <div className="w-full h-48 sm:h-56 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center overflow-hidden p-2">
                                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                                            <img
                                                                src={opt.image_url}
                                                                alt={opt.name}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setZoomImageUrl(opt.image_url!);
                                                                }}
                                                                className="max-h-full max-w-full object-contain cursor-zoom-in rounded-lg"
                                                                loading="eager"
                                                            />
                                                        </div>
                                                    )}

                                                    <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                                                        {(opt.specs || []).map((spec, sIdx) => (
                                                            <li key={sIdx} className="leading-relaxed">
                                                                {spec}
                                                            </li>
                                                        ))}
                                                    </ul>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    <div className="flex justify-center pt-1" dir="rtl">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSelectSeconds(0);
                                                setPhase("prep");
                                            }}
                                            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm shadow-sm transition cursor-pointer"
                                        >
                                            <span>تأیید انتخاب و رفتن به مرحله مقایسه با گزینه سوم (Next)</span>
                                            <span>⬅</span>
                                        </button>
                                    </div>
                                </>
                            ) : (
                                /* STAGE 2/3: Chosen Option Image vs. 3rd Counter-Option Image Side-by-Side */
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {(() => {
                                        const chosenOpt = compareOptions[selectedCompareIdx] || compareOptions[0];
                                        const altOpt =
                                            compareCounterOption ||
                                            compareOptions[selectedCompareIdx === 0 ? 1 : 0] ||
                                            compareOptions[1];
                                        const pair = [
                                            {
                                                opt: chosenOpt,
                                                roleTitle: "Your Choice",
                                                roleFa: "انتخاب شما",
                                                cardClass: "border-emerald-500 dark:border-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/30 shadow-md",
                                                badgeClass: "bg-emerald-600 text-white",
                                            },
                                            {
                                                opt: altOpt,
                                                roleTitle: altOpt?.badge || "Alternative Suggestion",
                                                roleFa: "گزینه و تصویر سوم (پیشنهاد طرف مقابل)",
                                                cardClass: "border-amber-500 dark:border-amber-400 bg-amber-50/40 dark:bg-amber-950/30 shadow-md",
                                                badgeClass: "bg-amber-600 text-white",
                                            },
                                        ];
                                        return pair.map((slot, sIdx) => (
                                            <div
                                                key={slot.opt?.id || sIdx}
                                                className={`rounded-2xl p-4 border-2 flex flex-col gap-3 ${slot.cardClass}`}
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div>
                                                        <div className="flex items-center gap-2 flex-wrap mb-1">
                                                            <span className={`inline-block text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md ${slot.badgeClass}`}>
                                                                {slot.roleTitle}
                                                            </span>
                                                            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300" dir="rtl">
                                                                {slot.roleFa}
                                                            </span>
                                                        </div>
                                                        <h3 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                                                            {slot.opt?.name}
                                                        </h3>
                                                    </div>
                                                    {slot.opt?.price && (
                                                        <span className="text-sm font-black text-slate-900 dark:text-white shrink-0">
                                                            {slot.opt.price}
                                                        </span>
                                                    )}
                                                </div>

                                                {slot.opt?.image_url && (
                                                    <div className="w-full h-48 sm:h-56 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center overflow-hidden p-2">
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img
                                                            src={slot.opt.image_url}
                                                            alt={slot.opt.name || "Comparison Option"}
                                                            onClick={() => setZoomImageUrl(slot.opt.image_url!)}
                                                            className="max-h-full max-w-full object-contain cursor-zoom-in rounded-lg"
                                                            loading="eager"
                                                        />
                                                    </div>
                                                )}

                                                <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                                                    {(slot.opt?.specs || []).map((spec, spIdx) => (
                                                        <li key={spIdx} className="leading-relaxed">
                                                            {spec}
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        ));
                                    })()}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Scene Illustration if image URL exists, Task 3/4 Park Scene, or Task 8 Unusual Item */}
                    {!hasStructuredTask5 && (imageUrl ? (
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
                                    onClick={() => setZoomImageUrl(imageUrl)}
                                    className="max-h-[400px] w-auto max-w-full object-contain mx-auto rounded-lg shadow-xs cursor-zoom-in"
                                    loading="eager"
                                />
                            </div>
                        </div>
                    ) : isUnusualItemTask ? (
                        <div className="rounded-2xl overflow-hidden border-2 border-indigo-200 dark:border-indigo-800 bg-slate-900 p-3 sm:p-4 shadow-xs space-y-3">
                            <div className="flex items-center justify-between text-xs font-bold text-slate-200">
                                <span className="flex items-center gap-1.5 text-sky-400">
                                    <ImageIcon className="w-4 h-4" />
                                    <span>Official Task 8 Illustration — Unusual Situation / Object</span>
                                </span>
                                <span dir="rtl" className="text-sky-300 text-[11px] font-normal">
                                    ویژگی‌های غیرمعمول این شیء را با دقت برای فردی که تصویر را نمی‌بیند توصیف کنید
                                </span>
                            </div>
                            <div className="w-full max-h-[340px] overflow-hidden rounded-xl bg-slate-950 border border-slate-800 shadow-inner flex items-center justify-center p-2">
                                <UnusualCatTableSvg />
                            </div>
                        </div>
                    ) : isSceneParkTask ? (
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
                    ) : null)}

                    {!hasStructuredTask5 && (
                    <div className="flex items-start gap-3 text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm leading-relaxed" dir="ltr">
                        <HelpCircle className="w-5 h-5 text-[var(--theme-primary)] shrink-0 mt-0.5" />
                        <div className="flex-1 text-left">
                            <p className="font-semibold text-slate-900 dark:text-white mb-1">Task Prompt:</p>
                            <p className="whitespace-pre-line leading-relaxed">
                                {promptText}
                            </p>
                            {/* در آزمون رسمی سلپیپ، صورت سوال گفتاری فقط روی صفحه خوانده می‌شود و پخش صوتی ندارد؛ در حالت تمرین آزاد فعال است */}
                            {!isSimulation && (
                                <div className="mt-3 flex justify-start">
                                    <NaturalAudioPlayer
                                        key={currentQ?.id || currentIndex}
                                        text={promptText}
                                        voice="en-CA-LiamNeural"
                                        label="Listen to Prompt (Practice Mode)"
                                    />
                                </div>
                            )}
                        </div>
                    </div>
                    )}

                    {/* بخش راهنمای تمرین آزاد، شابلون‌های CLB 9+، لغات و نمونه پاسخ (فقط در حالت تمرین آزاد) */}
                    {!isSimulation && (
                        <div dir="rtl" className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20 overflow-hidden">
                            <button
                                type="button"
                                onClick={() => setShowPracticeHelper((prev) => !prev)}
                                className="w-full px-4 py-3 flex items-center justify-between text-right text-xs font-bold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100/50 dark:hover:bg-emerald-900/30 transition cursor-pointer"
                            >
                                <span>🛠️ راهنمای تمرین آزاد، شابلون‌های CLB 9+، لغات کلیدی و نمونه پاسخ</span>
                                <span>{showPracticeHelper ? "▲ بستن راهنما" : "▼ نمایش راهنما"}</span>
                            </button>
                            {showPracticeHelper && (
                                <div className="p-4 border-t border-emerald-200 dark:border-emerald-800/60 space-y-4 text-xs">
                                    {faTranslation && (
                                        <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                                            <div className="font-bold text-emerald-700 dark:text-emerald-400 mb-1">🇮🇷 ترجمه فارسی صورت سوال:</div>
                                            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{faTranslation}</p>
                                        </div>
                                    )}

                                    {imageKeyElements.length > 0 && (
                                        <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                                            <div className="font-bold text-sky-700 dark:text-sky-400 mb-1.5">🎯 نکات کلیدی و المان‌های مهم برای پوشش در پاسخ:</div>
                                            <ul className="list-disc pr-4 space-y-1 text-slate-700 dark:text-slate-300">
                                                {imageKeyElements.map((item, i) => (
                                                    <li key={i} className="leading-relaxed">{item}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}

                                    {shablons.length > 0 && (
                                        <div dir="ltr" className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-left">
                                            <div className="font-bold text-indigo-700 dark:text-indigo-400 mb-1.5" dir="rtl">📐 ساختار و شابلون‌های پیشنهادی (CLB 9+ Templates):</div>
                                            <ul className="space-y-1.5 text-slate-700 dark:text-slate-300 text-[11px]">
                                                {shablons.map((sh, i) => (
                                                    <li key={i} className="p-2 rounded bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                                                        <div className="font-bold text-indigo-600 dark:text-indigo-400">{sh.label}:</div>
                                                        <div className="font-mono mt-0.5">{sh.phrase}</div>
                                                        {sh.fa && <div dir="rtl" className="text-slate-500 mt-0.5">{sh.fa}</div>}
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}

                                    {suggestedVocab.length > 0 && (
                                        <div dir="ltr" className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-left">
                                            <div className="font-bold text-amber-700 dark:text-amber-400 mb-1.5" dir="rtl">📚 لغات و عبارات سطح بالا (High-CLB Vocabulary):</div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {suggestedVocab.map((voc, i) => (
                                                    <span
                                                        key={i}
                                                        className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 font-semibold text-[11px]"
                                                    >
                                                        {voc.word} {voc.fa ? `(${voc.fa})` : ""}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {sampleAnswer && (
                                        <div dir="ltr" className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-left space-y-2">
                                            <div className="flex items-center justify-between">
                                                <span className="font-bold text-emerald-700 dark:text-emerald-400" dir="rtl">🌟 نمونه پاسخ استاندارد (CLB 10+ Sample Response):</span>
                                                <NaturalAudioPlayer
                                                    text={sampleAnswer}
                                                    voice="en-CA-ClaraNeural"
                                                    label="Listen to Sample"
                                                />
                                            </div>
                                            <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                                                {sampleAnswer}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Enregistreur audio en direct avec analyseur d'ondes */}
                {phase === "select" ? (
                    <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400" dir="rtl">
                        در مرحله انتخاب گزینه، نیازی به ضبط صدا نیست. پس از کلیک روی گزینه مورد نظر و زدن دکمه «تأیید انتخاب»، وارد مرحله آماده‌سازی و مقایسه با گزینه سوم خواهید شد.
                    </div>
                ) : (
                <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800 flex flex-col items-center justify-center">
                    <ExamAudioRecorder
                        key={currentQ?.id || currentIndex}
                        exam="celpip"
                        isRecordingExternal={phase === "recording"}
                        autoStopSeconds={currentQ?.duration_seconds ?? taskDef?.duration ?? 60}
                        allowRetryRecording={!isSimulation || Boolean(evaluationResult)}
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
                )}
            </div>

            {/* Speaking Feedback Card Modal/Section */}
            {(evaluationResult || transcriptionResult) && transcriptionResult && (
                <SpeakingFeedbackCard
                    evaluation={evaluationResult}
                    isLoadingEvaluation={isEvaluating && !evaluationResult}
                    transcript={transcriptionResult.transcript}
                    recordedAudioUrl={recordedUrl}
                    wpm={transcriptionResult.wpm}
                    pauseCount={transcriptionResult.pause_count}
                    durationSeconds={transcriptionResult.duration}
                    exam="celpip"
                    taskTitle={`CELPIP Speaking Task ${taskNum}: ${taskMeta.title}`}
                    taskCode={`celpip_s${taskNum}`}
                    imageKeyElements={imageKeyElements}
                    sampleAnswer={sampleAnswer}
                    onRetry={() => {
                        resetEvaluationState();
                        initTimersForQuestion(currentQ);
                    }}
                    onClose={() => resetEvaluationState()}
                />
            )}

            {zoomImageUrl && (
                <div
                    className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
                    onClick={() => setZoomImageUrl(null)}
                >
                    <div className="relative max-w-5xl max-h-[90vh] bg-white p-3 rounded-2xl shadow-2xl">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={zoomImageUrl}
                            alt="Zoomed Visual Prompt"
                            className="max-h-[84vh] w-auto object-contain rounded-xl"
                        />
                    </div>
                </div>
            )}

            {/* Bottom Question Navigator */}
            {questions.length > 1 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    backToListHref={`/practice/celpip/speaking/${rawTaskId}?mode=${modeParamValue}`}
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
