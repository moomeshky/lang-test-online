"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { Mic, HelpCircle, ArrowRight, Sparkles, Loader2, Play, Pause, RotateCcw, SkipForward, Image as ImageIcon, CheckCircle2 } from "lucide-react";
import NaturalAudioPlayer from "@/components/common/NaturalAudioPlayer";
import ExamAudioRecorder, { playOfficialStartBeep } from "@/components/common/ExamAudioRecorder";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import LockedQuestionCard from "@/components/practice/LockedQuestionCard";
import { useQuestionAccessGate } from "@/components/practice/useQuestionAccessGate";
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
import { ParagonExamFrame, ParagonInstructionHeader } from "@/components/celpip/ParagonExamFrame";
import { formatCelpipTaskHeaderTitle } from "@/lib/cleanQuestionTitle";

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

    const urlModeParam = (searchParams.get("mode") || "").trim().toLowerCase();
    const studyMode: "practice" | "exam" | "mock" =
        urlModeParam === "mock"
            ? "mock"
            : isSimulation || urlModeParam === "exam"
            ? "exam"
            : "practice";
    const isExamOrMock = studyMode === "exam" || studyMode === "mock";

    const switchMode = (targetMode: "practice" | "exam" | "mock") => {
        const sim = targetMode === "exam" || targetMode === "mock";
        setPracticeMode(sim ? "simulator" : "practice");
        setExamMode(sim ? "simulation" : "practice");
        if (sim) {
            setShowPracticeHelper(false);
            setIsTimerPaused(false);
        }
        const nextParams = new URLSearchParams(
            typeof window !== "undefined" ? window.location.search : searchParams.toString()
        );
        nextParams.set("mode", targetMode === "exam" ? "simulator" : targetMode);
        router.replace(`/practice/celpip/speaking/${taskNum}?${nextParams.toString()}`, { scroll: false });
    };

    const modeParamValue = studyMode === "mock" ? "mock" : isExamOrMock ? "simulator" : "practice";
    const initialQParam = searchParams.get("q");
    const [view, setView] = useState<"catalog" | "runner">(
        initialQParam !== null || Boolean(targetQuestionId) ? "runner" : "catalog"
    );
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const questionsRef = useRef<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);

    useEffect(() => {
        questionsRef.current = questions;
    }, [questions]);

    const {
        effectiveExamTier,
        allowedExams,
        examRestrictedByPlan,
        isQuestionLocked,
    } = useQuestionAccessGate(questions, "celpip");

    // Task 5 has 3 official stages: 60s Selection -> 60s Preparation -> 60s Recording
    const isTask5 = taskNum === "5";
    const [phase, setPhase] = useState<"select" | "prep" | "recording" | "finished">(isTask5 ? "select" : "prep");
    const [selectSeconds, setSelectSeconds] = useState(60);
    const [prepSeconds, setPrepSeconds] = useState(isTask5 ? 60 : 30);
    const [recordSeconds, setRecordSeconds] = useState(60);
    const [isTimerPaused, setIsTimerPaused] = useState(false);
    const [isImageReady, setIsImageReady] = useState(true);
    const [selectedCompareIdx, setSelectedCompareIdx] = useState<number | null>(null);
    const [showPracticeHelper, setShowPracticeHelper] = useState(false);

    const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
    const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
    const [liveBrowserTranscript, setLiveBrowserTranscript] = useState<string>("");
    const [actualRecordedSec, setActualRecordedSec] = useState<number>(0);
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
            setSelectedCompareIdx(null);
        } else {
            setPrepSeconds(q?.prep_seconds ?? taskDef?.prep ?? 30);
            setRecordSeconds(q?.duration_seconds ?? taskDef?.duration ?? 60);
            setPhase("prep");
        }
    };

    const resetEvaluationState = () => {
        setRecordedBlob(null);
        setRecordedUrl(null);
        setLiveBrowserTranscript("");
        setActualRecordedSec(0);
        setIsEvaluating(false);
        setEvaluationResult(null);
        setTranscriptionResult(null);
        setEvaluationError(null);
    };

    useEffect(() => {
        let alive = true;
        if (initialQParam === null && !targetQuestionId) {
            setView("catalog");
        }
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
                    } else if (initialQParam !== null) {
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

    // 1-click Browser Back / Forward support
    useEffect(() => {
        if (typeof window === "undefined") return;
        const onPopState = () => {
            const sp = new URLSearchParams(window.location.search);
            const nextQid = sp.get("qid");
            const nextQIdx = sp.get("q");
            if (!nextQid && nextQIdx === null) {
                resetEvaluationState();
                setView("catalog");
                return;
            }
            const list = questionsRef.current;
            if (list.length === 0) return;
            let idx = nextQid ? list.findIndex((item) => item.id === nextQid) : -1;
            if (idx < 0 && nextQIdx !== null) {
                const parsed = Number(nextQIdx);
                if (Number.isFinite(parsed) && parsed >= 0 && parsed < list.length) {
                    idx = parsed;
                }
            }
            if (idx >= 0 && list[idx]) {
                resetEvaluationState();
                setCurrentIndex(idx);
                initTimersForQuestion(list[idx]);
                setView("runner");
            }
        };
        window.addEventListener("popstate", onPopState);
        return () => window.removeEventListener("popstate", onPopState);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleStartPractice = (idx: number, launchedQ: ExamQuestion) => {
        const list = questionsRef.current.length > 0 ? questionsRef.current : questions;
        const matchedIdx = launchedQ ? list.findIndex((item) => item.id === launchedQ.id) : -1;
        const safeIdx = matchedIdx >= 0 ? matchedIdx : idx;
        const q = list[safeIdx] || launchedQ;
        if (!q) return;
        resetEvaluationState();
        setCurrentIndex(safeIdx);
        initTimersForQuestion(q);
        setView("runner");
        try {
            const qs = new URLSearchParams(
                typeof window !== "undefined" ? window.location.search : searchParams.toString()
            );
            qs.set("qid", q.id);
            qs.set("q", String(safeIdx));
            qs.set("mode", modeParamValue);
            window.history.pushState(null, "", `${window.location.pathname}?${qs.toString()}`);
        } catch {}
    };

    const handleBackToList = () => {
        resetEvaluationState();
        setView("catalog");
        if (typeof window !== "undefined") {
            try {
                const qs = new URLSearchParams(window.location.search);
                qs.delete("q");
                qs.delete("qid");
                qs.set("mode", modeParamValue);
                window.history.replaceState(null, "", `${window.location.pathname}?${qs.toString()}`);
            } catch {}
            window.dispatchEvent(new CustomEvent("practice-submission-created"));
        }
    };

    const handleSelectIndex = (idx: number) => {
        const nextQ = questions[idx];
        if (!nextQ) return;
        resetEvaluationState();
        setCurrentIndex(idx);
        initTimersForQuestion(nextQ);
        try {
            const qs = new URLSearchParams(
                typeof window !== "undefined" ? window.location.search : searchParams.toString()
            );
            qs.set("qid", nextQ.id);
            qs.set("q", String(idx));
            qs.set("mode", modeParamValue);
            window.history.replaceState(null, "", `${window.location.pathname}?${qs.toString()}`);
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
    const faTranslation = currentQ?.content?.fa_translation || currentQ?.content?.explanation_fa || "";
    const _defaultGuide = DEFAULT_CELPIP_SPEAKING_GUIDES[Number(taskNum) || 1] || DEFAULT_CELPIP_SPEAKING_GUIDES[1];
    const shablons = (currentQ?.content?.shablons && currentQ.content.shablons.length > 0) ? currentQ.content.shablons : _defaultGuide.shablons;
    const suggestedVocab = (currentQ?.content?.suggested_vocab && currentQ.content.suggested_vocab.length > 0) ? currentQ.content.suggested_vocab : _defaultGuide.vocab;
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
            // 1. Transcribe audio via Whisper / Gemini STT
            const formData = new FormData();
            const isWav = recordedBlob.type.includes("wav");
            formData.append("file", recordedBlob, isWav ? "speaking_recording.wav" : "speaking_recording.webm");
            formData.append("language", "en");
            const effectiveDuration =
                actualRecordedSec > 0
                    ? actualRecordedSec
                    : Math.max(1, totalRecSec - recordSeconds);
            formData.append("duration", String(effectiveDuration));
            if (liveBrowserTranscript.trim()) {
                formData.append("transcript", liveBrowserTranscript.trim());
            }

            const transRes = await fetch("/api/ai/transcribe-audio", {
                method: "POST",
                body: formData,
            });

            const transData = await transRes.json();
            if (!transRes.ok) throw new Error(transData.error || "خطا در پیاده‌سازی صدا با Whisper");

            const transcript = String(transData.transcript || transData.text || transData.transcribedText || transData.data?.transcript || "").trim();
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
                const effectiveCompareIdx = selectedCompareIdx ?? 0;
                const chosenOpt = compareOptions[effectiveCompareIdx] || compareOptions[0];
                const altOpt = compareCounterOption || compareOptions[effectiveCompareIdx === 0 ? 1 : 0] || compareOptions[1];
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
                    recorded_seconds: Math.round(Number(transData.duration || 0)),
                    target_duration_seconds: Number(taskNum) === 1 || Number(taskNum) === 7 ? 90 : 60,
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

    // Gate image-based Speaking countdown until visual loads (with 2.5s safety fallback) & preload next question image
    useEffect(() => {
        if (view !== "runner") return;
        const activeQ = questions[currentIndex];
        const nextQ = questions[currentIndex + 1];
        if (typeof window !== "undefined" && nextQ) {
            const nextImg = extractImageUrl(nextQ) || nextQ.content?.compare_options?.[0]?.image_url;
            if (nextImg) {
                try {
                    const pre = new window.Image();
                    pre.src = nextImg;
                } catch {}
            }
        }
        const activeImg = extractImageUrl(activeQ) || activeQ?.content?.compare_options?.[0]?.image_url;
        if (!activeImg) {
            setIsImageReady(true);
            return;
        }
        setIsImageReady(false);
        const fallback = setTimeout(() => setIsImageReady(true), 2500);
        return () => clearTimeout(fallback);
    }, [view, currentIndex, questions]);

    useEffect(() => {
        if (view !== "runner") return;
        if (!isSimulation && isTimerPaused) return;
        if ((phase === "select" || phase === "prep") && !isImageReady) return;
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
    }, [view, phase, selectSeconds, prepSeconds, recordSeconds, currentQ?.id, isSimulation, isTimerPaused, isImageReady]);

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
    if (isQuestionLocked(currentQ as any)) {
        return (
            <div className="flex-1 flex flex-col gap-4 max-w-7xl w-full mx-auto px-4 py-4 overflow-x-hidden">
                {questions.length > 0 && (
                    <QuestionNavigatorBar
                        currentIndex={currentIndex}
                        totalCount={questions.length}
                        questions={questions}
                        onSelectIndex={handleSelectIndex}
                        onBackToList={handleBackToList}
                        backToListHref={`/practice/celpip/speaking/${rawTaskId}?mode=${modeParamValue}`}
                        exam="celpip"
                        skill="speaking"
                        taskId={taskNum}
                        questionId={currentQ?.id}
                        modeParam={modeParamValue}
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

    const hasSceneVisual = !hasStructuredTask5 && Boolean(imageUrl || isUnusualItemTask || isSceneParkTask);
    const totalPrepSec = currentQ?.prep_seconds ?? (taskNum === "5" ? 60 : 30);
    const totalRecSec = currentQ?.duration_seconds ?? taskDef?.duration ?? 60;
    const activePhasePct =
        phase === "prep"
            ? Math.min(100, Math.max(0, Math.round(((totalPrepSec - prepSeconds) / Math.max(1, totalPrepSec)) * 100)))
            : phase === "recording"
            ? Math.min(100, Math.max(0, Math.round(((totalRecSec - recordSeconds) / Math.max(1, totalRecSec)) * 100)))
            : phase === "finished"
            ? 100
            : 0;

    return (
        <div className="flex-1 flex flex-col gap-4 max-w-7xl w-full mx-auto px-4 py-4 overflow-x-hidden">
            

            {/* Question Navigator Carousel with Back to List Button */}
            {questions.length > 0 && (
                
            <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    questions={questions}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    backToListHref={`/practice/celpip/speaking/${rawTaskId}?mode=${modeParamValue}`}
                    exam="celpip"
                    skill="speaking"
                    taskId={taskNum}
                    questionId={currentQ?.id}
                    modeParam={modeParamValue}
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                />
            )}

            <ParagonExamFrame
                title={formatCelpipTaskHeaderTitle(
                    `Speaking Task ${taskNum}`,
                    currentQ?.task_title,
                    taskMeta.title
                )}
                rightHeaderContent={
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[12px] font-en max-w-full">
                        {!isSimulation && (
                            <div className="flex items-center gap-1.5" dir="rtl">
                                {(phase === "select" || phase === "prep" || phase === "recording") && (
                                    <button
                                        type="button"
                                        onClick={() => setIsTimerPaused((p) => !p)}
                                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 bg-white/80 hover:bg-slate-100 border border-slate-200/80 text-slate-700 hover:text-slate-900 font-semibold text-xs shadow-2xs transition-colors cursor-pointer"
                                    >
                                        {isTimerPaused ? (
                                            <>
                                                <Play className="w-3.5 h-3.5 shrink-0" />
                                                <span>ادامه</span>
                                            </>
                                        ) : (
                                            <>
                                                <Pause className="w-3.5 h-3.5 shrink-0" />
                                                <span>توقف</span>
                                            </>
                                        )}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => {
                                        resetEvaluationState();
                                        initTimersForQuestion(currentQ);
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 bg-white/80 hover:bg-slate-100 border border-slate-200/80 text-slate-700 hover:text-slate-900 font-semibold text-xs shadow-2xs transition-colors cursor-pointer"
                                    title="ریست تایمر و شروع دوباره سوال"
                                >
                                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                                    <span>ریست</span>
                                </button>
                                {phase === "select" && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectSeconds(0);
                                            setPhase("prep");
                                        }}
                                        className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold bg-slate-900 text-white hover:bg-rose-600 shadow-xs transition-colors cursor-pointer"
                                    >
                                        <span>تأیید و آماده‌سازی</span>
                                        <SkipForward className="w-3.5 h-3.5 shrink-0 rtl:rotate-180" />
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
                                        dir="ltr"
                                        className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold bg-slate-900 text-white hover:bg-rose-600 shadow-xs transition-colors cursor-pointer"
                                        title="رد کردن زمان آماده‌سازی و شروع بلافاصله ضبط"
                                    >
                                        <SkipForward className="w-3.5 h-3.5 shrink-0" />
                                        <span>Skip Prep</span>
                                    </button>
                                )}
                            </div>
                        )}
                        <div dir="ltr" className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 px-1.5 sm:px-0 sm:pr-4 max-w-full">
                            {isTask5 && (
                                <span className="text-[#53565a]">
                                    Selection:{" "}
                                    <strong className={`font-mono ${phase === "select" ? "text-[#1d557e]" : "text-[#7a828c]"}`}>
                                        {selectSeconds}s
                                    </strong>
                                </span>
                            )}
                            <span className="text-[#53565a]">
                                Preparation:{" "}
                                <strong className={`font-mono ${phase === "prep" ? "text-[#000000]" : "text-[#7a828c]"}`}>
                                    {prepSeconds}s
                                </strong>
                            </span>
                            <span className="text-[#53565a]">
                                Recording:{" "}
                                <strong className={`font-mono ${phase === "recording" ? "text-[#cc0000] animate-pulse" : "text-[#7a828c]"}`}>
                                    {recordSeconds}s
                                </strong>
                            </span>
                        </div>
                    </div>
                }
            >
                <div className="p-5 sm:p-6 bg-white flex flex-col justify-between min-h-[540px] space-y-5">
                    <div className="space-y-4">
                        {/* Task 5 Official 2-Stage Visual Comparison Flow (Step 1: Choose 1 of 2 images -> Step 2: Chosen image vs 3rd Counter-Option image) */}
                        {hasStructuredTask5 && (
                            <div className="space-y-4" dir="ltr">
                                {/* Stage Header Banner */}
                                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#eef5f8] px-4 py-2.5 border border-[#b8c7d4]">
                                    <div className="space-y-0.5">
                                        <ParagonInstructionHeader>
                                            {phase === "select"
                                                ? "Step 1 of 2 — Selection Phase (60s • No Speaking)"
                                                : `Step 2 of 2 — ${phase === "prep" ? "Preparation Phase (60s)" : phase === "recording" ? "Recording & Persuading (60s)" : "Completed"}: Compare Your Choice vs. 3rd Option`}
                                        </ParagonInstructionHeader>
                                        <div className="text-[11px] text-[#3a556a]" dir="rtl">
                                            {phase === "select"
                                                ? "مرحله ۱: یکی از دو تصویر/گزینه زیر را انتخاب کنید (در این مرحله نیازی به صحبت کردن نیست)."
                                                : `مرحله ۲: تصویر و مشخصات انتخاب شما (${compareOptions[selectedCompareIdx ?? 0]?.name}) در کنار پیشنهاد سوم قرار گرفته است؛ با مقایسه این دو، طرف مقابل را متقاعد کنید.`}
                                        </div>
                                    </div>
                                    {phase !== "select" && !isSimulation && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setPhase("select");
                                                setSelectSeconds(60);
                                            }}
                                            className="px-3 py-1 bg-white border border-[#b5bec7] text-[11px] font-bold text-[#1d557e] hover:bg-[#f2f4f7] transition cursor-pointer shrink-0"
                                            dir="rtl"
                                        >
                                            ← بازگشت به مرحله ۱ و تغییر انتخاب
                                        </button>
                                    )}
                                </div>

                                {/* Active Stage Prompt Instruction */}
                                <div className="text-[#222222] bg-[#f7f7f7] p-4 border border-[#d6dce2] text-[15px] sm:text-[15.5px] leading-[1.85] font-en">
                                    <div
                                        data-selectable-study-text="true"
                                        data-study-unlocked={evaluationResult ? "true" : undefined}
                                        dir="ltr"
                                        className="space-y-3.5"
                                    >
                                        {splitS5PromptParagraphs(phase === "select" ? (compareStep1Prompt || promptText) : (compareStep2Prompt || promptText)).map((para, pi) => (
                                            <p key={pi} className="whitespace-pre-line">
                                                {para}
                                            </p>
                                        ))}
                                    </div>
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

                            {phase === "select" ? (
                                /* STAGE 1: 2 Options Side-by-Side (Image 1 vs Image 2) */
                                <>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {compareOptions.slice(0, 2).map((opt, idx) => {
                                            const isSelected = selectedCompareIdx === idx;
                                            const rawSpecs = Array.isArray(opt.specs) ? opt.specs.filter(Boolean) : [];
                                            const priceDigits = (opt.price || "").replace(/[^0-9]/g, "");
                                            const hasPrice = opt.price
                                                ? rawSpecs.some((x) =>
                                                      priceDigits
                                                          ? x.replace(/[^0-9]/g, "").includes(priceDigits)
                                                          : x.toLowerCase().includes(opt.price!.toLowerCase())
                                                  )
                                                : true;
                                            const combinedSpecs = !hasPrice && opt.price ? [opt.price, ...rawSpecs] : rawSpecs;
                                            const seenSpecKeys = new Set<string>();
                                            const displaySpecs = combinedSpecs.filter((sp) => {
                                                const key = sp.toLowerCase().replace(/[^a-z0-9]/g, "");
                                                if (!key || seenSpecKeys.has(key)) return false;
                                                seenSpecKeys.add(key);
                                                return true;
                                            });
                                            return (
                                                <div
                                                    key={opt.id || idx}
                                                    onClick={() => setSelectedCompareIdx(idx)}
                                                    className={`relative rounded-xl p-4 border-2 transition-all cursor-pointer flex flex-col gap-3 ${
                                                        isSelected
                                                            ? "border-indigo-600 dark:border-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/30 shadow-md"
                                                            : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-300"
                                                    }`}
                                                >
                                                    <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                                                        {opt.name}
                                                    </h3>

                                                    {opt.image_url && (
                                                        <div className="w-full h-[260px] sm:h-[340px] lg:h-[380px] rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center overflow-hidden">
                                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                                            <img
                                                                src={opt.image_url}
                                                                alt={opt.name}
                                                                onLoad={() => setIsImageReady(true)}
                                                                onError={() => setIsImageReady(true)}
                                                                className="w-full h-full object-contain select-none"
                                                                loading="eager"
                                                            />
                                                        </div>
                                                    )}

                                                    <ul className="space-y-1.5 text-[15px] leading-relaxed text-slate-800 dark:text-slate-200 list-disc pl-6">
                                                        {displaySpecs.map((spec, sIdx) => (
                                                            <li key={sIdx}>{spec}</li>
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
                                        const effectiveIdx = selectedCompareIdx ?? 0;
                                        const chosenOpt = compareOptions[effectiveIdx] || compareOptions[0];
                                        const altOpt =
                                            compareCounterOption ||
                                            compareOptions[effectiveIdx === 0 ? 1 : 0] ||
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
                                                        <div className={`text-xs font-extrabold uppercase tracking-wide ${sIdx === 0 ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}>
                                                            {sIdx === 0 ? "Your Choice" : inferS5CounterBadge(compareStep1Prompt || currentQ?.content?.prompt_text || "", slot.opt?.badge)}
                                                        </div>
                                                        <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                                                            {slot.opt?.name}
                                                        </h3>
                                                    </div>
                                                    
                                                </div>

                                                {slot.opt?.image_url && (
                                                    <div className="w-full h-[260px] sm:h-[340px] lg:h-[380px] rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center overflow-hidden">
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img
                                                            src={slot.opt.image_url}
                                                            alt={slot.opt.name || "Comparison Option"}
                                                            onError={(e) => { e.currentTarget.style.display = "none"; }}
                                                            className="w-full h-full object-contain select-none"
                                                            loading="eager"
                                                        />
                                                    </div>
                                                )}

                                                <ul className="space-y-1.5 text-[15px] leading-relaxed text-slate-800 dark:text-slate-200 list-disc pl-6">
                                                    {(() => {
                                                        const rawSpecs = Array.isArray(slot.opt?.specs) ? slot.opt!.specs.filter(Boolean) : [];
                                                        const pDigits = (slot.opt?.price || "").replace(/[^0-9]/g, "");
                                                        const hasPrice = slot.opt?.price
                                                            ? rawSpecs.some((x) =>
                                                                  pDigits
                                                                      ? x.replace(/[^0-9]/g, "").includes(pDigits)
                                                                      : x.toLowerCase().includes(slot.opt!.price!.toLowerCase())
                                                              )
                                                            : true;
                                                        const combined = !hasPrice && slot.opt?.price ? [slot.opt.price, ...rawSpecs] : rawSpecs;
                                                        const seen = new Set<string>();
                                                        return combined
                                                            .filter((sp) => {
                                                                const k = sp.toLowerCase().replace(/[^a-z0-9]/g, "");
                                                                if (!k || seen.has(k)) return false;
                                                                seen.add(k);
                                                                return true;
                                                            })
                                                            .map((spec, spIdx) => (
                                                                <li key={spIdx} className="leading-relaxed">
                                                                    {spec}
                                                                </li>
                                                            ));
                                                    })()}
                                                </ul>
                                            </div>
                                        ));
                                    })()}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Non-Task-5 Official Paragon Prompt Bar */}
                    {!hasStructuredTask5 && (() => {
                        const normalizedPrompt = String(promptText || "").replace(/\r\n/g, "\n").trim();
                        if (taskNum === "7") {
                            const qMatch = normalizedPrompt.match(/^([\s\S]*?)\bQuestion\s*:\s*([\s\S]+)$/i);
                            const headerLine = (qMatch?.[1] || "").trim() || "Answer the following question.";
                            const questionBody = (qMatch?.[2] || normalizedPrompt).trim();
                            return (
                                <div data-selectable-study-text="true" className="border-b border-[#d9dee3] pb-4 space-y-3.5" dir="ltr">
                                    <ParagonInstructionHeader>
                                        <span className="text-[15px] sm:text-[15.5px] leading-[1.85] font-bold">{headerLine}</span>
                                    </ParagonInstructionHeader>
                                    <div className="pl-7 text-[15px] sm:text-[15.5px] text-[#111827] leading-[1.85] font-en font-semibold space-y-3.5">
                                        {questionBody
                                            .split(/\n{2,}/)
                                            .map((p) => p.trim())
                                            .filter(Boolean)
                                            .map((para, pIdx) => (
                                                <p key={pIdx} className="whitespace-pre-line">
                                                    {pIdx === 0 && <strong className="font-extrabold text-[#000000]">Question: </strong>}
                                                    {para}
                                                </p>
                                            ))}
                                    </div>
                                    {!isSimulation && (
                                        <div className="pl-7 flex justify-start">
                                            <NaturalAudioPlayer
                                                key={currentQ?.id || currentIndex}
                                                text={`${headerLine} Question: ${questionBody}`}
                                                voice="en-CA-LiamNeural"
                                                label="Listen to Prompt (Practice Mode)"
                                            />
                                        </div>
                                    )}
                                </div>
                            );
                        }
                        return (
                            <div data-selectable-study-text="true" className="border-b border-[#d9dee3] pb-4 space-y-3.5" dir="ltr">
                                <ParagonInstructionHeader>
                                    <div className="space-y-3.5 text-[15px] sm:text-[15.5px] leading-[1.85] font-bold">
                                        {normalizedPrompt
                                            .split(/\n{2,}/)
                                            .map((p) => p.trim())
                                            .filter(Boolean)
                                            .map((para, pIdx) => (
                                                <p key={pIdx} className="whitespace-pre-line">
                                                    {para}
                                                </p>
                                            ))}
                                    </div>
                                </ParagonInstructionHeader>
                                {/* در آزمون رسمی سلپیپ، صورت سوال گفتاری فقط روی صفحه خوانده می‌شود و پخش صوتی ندارد؛ در حالت تمرین آزاد فعال است */}
                                {!isSimulation && (
                                    <div className="pl-7 flex justify-start">
                                        <NaturalAudioPlayer
                                            key={currentQ?.id || currentIndex}
                                            text={normalizedPrompt}
                                            voice="en-CA-LiamNeural"
                                            label="Listen to Prompt (Practice Mode)"
                                        />
                                    </div>
                                )}
                            </div>
                        );
                    })()}

                    {/* Official Paragon Speaking Main Area: 58/42 Split for Visual Tasks (3, 4, 8) or Centered Card for Text Tasks */}
                    <div
                        dir="ltr"
                        className={
                            hasSceneVisual
                                ? "grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pt-1"
                                : "flex flex-col items-center justify-center pt-2"
                        }
                    >
                        {hasSceneVisual && (
                            <div className="lg:col-span-8 bg-[#f7f7f7] border border-[#cccccc] p-3 space-y-2">
                                {imageUrl ? (
                                    <div className="relative w-full max-h-[560px] overflow-hidden bg-white flex items-center justify-center border border-[#d6dce2] p-2">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                            src={imageUrl}
                                            alt={currentQ?.title || "Speaking Scene Illustration"}
                                            onLoad={() => setIsImageReady(true)}
                                            onError={() => setIsImageReady(true)}
                                            onClick={() => setZoomImageUrl(imageUrl)}
                                            className="max-h-[540px] w-full h-auto object-contain mx-auto cursor-zoom-in"
                                            loading="eager"
                                        />
                                    </div>
                                ) : isUnusualItemTask ? (
                                    <div className="w-full max-h-[360px] overflow-hidden bg-slate-950 border border-[#cccccc] flex items-center justify-center p-2">
                                        <UnusualCatTableSvg />
                                    </div>
                                ) : isSceneParkTask ? (
                                    <div className="w-full max-h-[360px] overflow-hidden bg-gradient-to-b from-sky-200 via-sky-100 to-emerald-200 border border-[#cccccc] flex items-center justify-center p-2">
                                        <SceneParkSvg />
                                    </div>
                                ) : null}
                                {imageUrl && (
                                    <div className="text-[11px] text-[#666666] text-center" dir="rtl">
                                        🔍 برای بزرگ‌نمایی تصویر روی آن کلیک کنید
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Official Paragon Preparation / Recording Status Card + Live Audio Recorder */}
                        {phase === "select" ? (
                            <div className="w-full pt-3 text-center text-xs text-[#53565a]" dir="rtl">
                                در مرحله انتخاب گزینه، نیازی به ضبط صدا نیست. پس از کلیک روی گزینه مورد نظر و زدن دکمه «تأیید انتخاب»، وارد مرحله آماده‌سازی و مقایسه با گزینه سوم خواهید شد.
                            </div>
                        ) : (
                            <div className={hasSceneVisual ? "lg:col-span-4 flex flex-col items-center space-y-4" : "w-full max-w-[440px] flex flex-col items-center space-y-4"}>
                                {/* Official Paragon #dcdfe5 Status Card */}
                                <div className="w-full bg-[#dcdfe5] border border-[#c6cbd1] rounded-md p-4 flex items-center gap-3.5 shadow-2xs" dir="ltr">
                                    <div className="w-14 h-14 rounded bg-[#f2f3f5] border border-[#c6cbd1] flex items-center justify-center shrink-0">
                                        <Mic
                                            className={`w-7 h-7 ${
                                                phase === "recording"
                                                    ? "text-[#cc0000] animate-pulse"
                                                    : phase === "prep"
                                                    ? "text-[#1d557e]"
                                                    : "text-[#53565a]"
                                            }`}
                                        />
                                    </div>
                                    <div className="flex-1 min-w-0 space-y-1.5">
                                        <div className="flex items-center justify-between text-[13px] font-bold font-en">
                                            <span className={phase === "recording" ? "text-[#cc0000]" : "text-[#222222]"}>
                                                {phase === "prep"
                                                    ? "Preparation Time"
                                                    : phase === "recording"
                                                    ? "Recording..."
                                                    : "Recording Complete"}
                                            </span>
                                            <span className="font-mono text-[13px] text-[#000000]">
                                                {phase === "prep"
                                                    ? `${prepSeconds}s`
                                                    : phase === "recording"
                                                    ? `${recordSeconds}s`
                                                    : "Done"}
                                            </span>
                                        </div>
                                        <div className="w-full h-2.5 bg-[#f2f3f5] border border-[#b8c0c8] overflow-hidden">
                                            <div
                                                className={`h-full transition-all duration-300 ${
                                                    phase === "recording" ? "bg-[#cc0000]" : "bg-[#00b7e6]"
                                                }`}
                                                style={{ width: `${activePhasePct}%` }}
                                            />
                                        </div>
                                    </div>
                                </div>

                                <ExamAudioRecorder
                                    key={currentQ?.id || currentIndex}
                                    exam="celpip"
                                    isRecordingExternal={phase === "recording"}
                                    autoStopSeconds={totalRecSec}
                                    allowRetryRecording={!isSimulation || Boolean(evaluationResult)}
                                    onStartRecording={() => {
                                        setIsTimerPaused(false);
                                        setPrepSeconds(0);
                                        setPhase("recording");
                                    }}
                                    onStopRecording={() => {
                                        setPhase("finished");
                                    }}
                                    onReset={() => {
                                        resetEvaluationState();
                                        setIsTimerPaused(false);
                                        setPrepSeconds(totalPrepSec);
                                        setRecordSeconds(totalRecSec);
                                        setPhase("prep");
                                    }}
                                    onRecordingComplete={(blob, url, _mime, liveText, recSec) => {
                                        setRecordedBlob(blob);
                                        setRecordedUrl(url);
                                        if (liveText) setLiveBrowserTranscript(liveText);
                                        if (recSec) setActualRecordedSec(recSec);
                                        setPhase("finished");
                                    }}
                                />

                                <p className="text-xs text-[#53565a] font-medium text-center">
                                    {phase === "prep" && "Prepare your response silently..."}
                                    {phase === "recording" && "Microphone is recording... Speak clearly into your mic."}
                                    {phase === "finished" && !recordedBlob && "Response completed. Ready to submit."}
                                    {recordedBlob && "صدا با موفقیت ضبط شد. اکنون می‌توانید ارزیابی هوشمند را آغاز کنید."}
                                </p>

                                {/* Evaluation Trigger Button & Quota Visibility */}
                                {(recordedBlob || phase === "finished") && !evaluationResult && (
                                    <div className="flex flex-col items-center gap-2 pt-1">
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
                                            className={`inline-flex items-center gap-2 px-5 py-2 font-bold text-xs shadow-sm transition cursor-pointer disabled:opacity-50 border ${
                                                isExceeded
                                                    ? "bg-[#d8dde3] border-[#c0c6cd] text-[#7a828c] cursor-not-allowed"
                                                    : "bg-[#337ab7] hover:bg-[#286090] border-[#2e6da4] text-white"
                                            }`}
                                            dir="rtl"
                                        >
                                            {isEvaluating ? (
                                                <>
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                    <span>در حال تبدیل گفتار و تحلیل هوش مصنوعی…</span>
                                                </>
                                            ) : isExceeded ? (
                                                <span>🚫 پایان سهمیه ارزیابی امروز</span>
                                            ) : (
                                                <>
                                                    <Sparkles className="w-4 h-4 text-amber-300" />
                                                    <span>ارزیابی پاسخ (Whisper STT + AI Scoring)</span>
                                                </>
                                            )}
                                        </button>
                                        {evaluationError && (
                                            <p className="text-xs text-rose-600 font-medium">{evaluationError}</p>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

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
                                                        {typeof voc === "string" ? voc : `${voc.word}${voc.fa ? ` (${voc.fa})` : ""}`}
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
                                            <p data-selectable-study-text="true" data-study-unlocked="true" className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                                                {sampleAnswer}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                    </div>
                </div>
            </ParagonExamFrame>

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
                    <div className="relative max-w-7xl max-h-[90vh] bg-white p-3 rounded-2xl shadow-2xl">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={zoomImageUrl}
                            alt="Zoomed Visual Prompt"
                            onError={(e) => { e.currentTarget.style.display = "none"; }}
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
                    questions={questions}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    backToListHref={`/practice/celpip/speaking/${rawTaskId}?mode=${modeParamValue}`}
                    exam="celpip"
                    skill="speaking"
                    taskId={taskNum}
                    questionId={currentQ?.id}
                    modeParam={modeParamValue}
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


function renderFormattedSpeakingPrompt(taskNumber: number, raw: string) {
  let s = String(raw || "").replace(/\r\n/g, "\n").trim();
  if (taskNumber === 7) {
    s = s.replace(/\s*(Question\s*:)/gi, "\n\n$1").replace(/^\n+/, "");
    return <span className="whitespace-pre-line">{s}</span>;
  }
  if (taskNumber === 6) {
    // Split Choose ONE:, EITHER, Option 1, OR, Option 2 onto their exact official lines
    s = s.replace(/\s*(Choose\s+ONE\s*:)/gi, "\n$1\n");
    s = s.replace(/\s*:?\s*(EITHER)\b\s*/gi, "\n$1\n");
    s = s.replace(/\s+(OR)\b\s*/gi, "\n$1\n");
    s = s.replace(/\n{2,}/g, "\n").trim();
    const lines = s.split("\n").map((l) => l.trim()).filter(Boolean);
    return (
      <span className="block space-y-1 text-[#111827]">
        {lines.map((line, idx) => {
          const isLabel = /^(Choose\s+ONE\s*:?|EITHER|OR)$/i.test(line);
          return (
            <span
              key={idx}
              className={
                isLabel
                  ? "block font-normal text-[#1f2937]"
                  : "block font-bold text-[#111827]"
              }
            >
              {line}
            </span>
          );
        })}
      </span>
    );
  }
  return <span className="whitespace-pre-line">{s}</span>;
}


const DEFAULT_CELPIP_SPEAKING_GUIDES: Record<number, { shablons: { label: string; phrase: string; fa: string }[]; vocab: string[] }> = {
  1: {
    shablons: [
      { label: "Opening", phrase: "Hey [Name], I heard that you're thinking about... Here are a few practical tips that could really help.", fa: "شروع صمیمانه برای دوست" },
      { label: "Advice 1", phrase: "First of all, I'd strongly recommend... because it will save you a lot of time and stress.", fa: "پیشنهاد اول با دلیل" },
      { label: "Advice 2", phrase: "Another great idea is to... That way, you'll be much better prepared.", fa: "پیشنهاد دوم" },
      { label: "Closing", phrase: "I hope these tips help! Let me know if you want to chat more before you go.", fa: "پایان‌بندی دوستانه" },
    ],
    vocab: ["strongly recommend", "practical approach", "in the long run", "pay off", "make sure to", "if I were in your shoes"],
  },
  2: {
    shablons: [
      { label: "Hook", phrase: "A memorable time when I experienced this was about [time] ago when...", fa: "شروع خاطره" },
      { label: "Details", phrase: "At first, I felt quite [emotion], but things quickly took a turn when...", fa: "جزئیات و احساسات" },
      { label: "Reflection", phrase: "Looking back, that experience really taught me the value of...", fa: "نتیجه‌گیری شخصی" },
    ],
    vocab: ["unforgettable", "caught off guard", "turned out to be", "looking back", "lesson learned", "gradually"],
  },
  3: {
    shablons: [
      { label: "Overview", phrase: "In this picture, I can see a lively [location] with several people doing different activities.", fa: "نمای کلی صحنه" },
      { label: "Foreground", phrase: "In the foreground, on the left/right, there is...", fa: "پیش‌زمینه" },
      { label: "Background", phrase: "Toward the back of the scene, someone is...", fa: "پس‌زمینه" },
    ],
    vocab: ["in the foreground", "in the background", "adjacent to", "appears to be", "bustling", "meanwhile"],
  },
  4: {
    shablons: [
      { label: "Prediction 1", phrase: "Based on what I see, it looks like [person] is just about to...", fa: "پیش‌بینی اول" },
      { label: "Prediction 2", phrase: "In addition, because [clue], I predict that...", fa: "پیش‌بینی دوم با سرنخ" },
      { label: "Outcome", phrase: "Overall, a few minutes from now, the situation will probably...", fa: "جمع‌بندی احتمالی" },
    ],
    vocab: ["is about to", "most likely", "in all likelihood", "as a result", "probably", "within moments"],
  },
  5: {
    shablons: [
      { label: "Stance", phrase: "Hi [Name], I know you prefer [Option C], but I really think [My Choice] is a much better fit for us.", fa: "شروع متقاعدسازی" },
      { label: "Contrast", phrase: "While [Option C] offers..., [My Choice] is far more practical because...", fa: "مقایسه مستقیم" },
      { label: "Persuasion", phrase: "So overall, choosing [My Choice] would definitely give us better value.", fa: "دعوت به تصمیم" },
    ],
    vocab: ["on the other hand", "far more practical", "better value", "long-term benefits", "while it's true that", "all things considered"],
  },
  6: {
    shablons: [
      { label: "Empathy", phrase: "Hi [Name], I really appreciate your perspective, and this is a tough situation for both of us.", fa: "همدلی اولیه" },
      { label: "Explanation", phrase: "Unfortunately, the main reason I have to suggest this is that...", fa: "توضیح دلیل" },
      { label: "Compromise", phrase: "How about we meet halfway and... That way, everyone feels respected.", fa: "پیشنهاد مصالحه" },
    ],
    vocab: ["completely understand", "delicate situation", "meet halfway", "compromise", "fair solution", "appreciate your patience"],
  },
  7: {
    shablons: [
      { label: "Opinion", phrase: "In my opinion, I strongly agree/disagree with the idea that...", fa: "موضع شفاف" },
      { label: "Reason 1", phrase: "First and foremost, this matters because...", fa: "دلیل اصلی" },
      { label: "Reason 2", phrase: "Furthermore, from a practical standpoint, ...", fa: "دلیل دوم" },
      { label: "Closing", phrase: "For these reasons, I firmly believe that...", fa: "جمع‌بندی قاطع" },
    ],
    vocab: ["firmly believe", "first and foremost", "compelling reason", "on balance", "consequently", "in the long term"],
  },
  8: {
    shablons: [
      { label: "Call Opening", phrase: "Hi [Name], you're not going to believe what I'm looking at right now!", fa: "شروع تماس تلفنی" },
      { label: "Describe", phrase: "It looks like a bizarre mix of... with [unusual details].", fa: "توصیف شیء/صحنه عجیب" },
      { label: "Question", phrase: "Should I take a photo or come see you about it?", fa: "پایان طبیعی" },
    ],
    vocab: ["bizarre", "eye-catching", "resembles", "covered in", "oddly shaped", "stand out"],
  },
};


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

export default function CelpipSpeakingTaskPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading Speaking Task...</div>}>
            <CelpipSpeakingContent />
        </Suspense>
    );
}
