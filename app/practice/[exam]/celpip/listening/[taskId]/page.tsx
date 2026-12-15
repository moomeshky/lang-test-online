"use client";

import React, { useState, useEffect, Suspense, useMemo } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Headphones, Check, X, Clock, Eye, EyeOff, RotateCcw, Users, Lock, Volume2, Video, Image as ImageIcon } from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import { useIsOfficialSimulator } from "@/hooks/useIsOfficialSimulator";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { recordLocalQuestionAttempt } from "@/lib/submissionsRepo";
import { loadQuestionsByTask, type ExamQuestion } from "@/lib/questionsRepo";
import { resolveCelpipTaskParam } from "@/lib/celpipRouteHelper";
import { TtsButton } from "@/components/practice/shared";
import StrictExamAudioPlayer from "@/components/common/StrictExamAudioPlayer";
import StrictExamVideoPlayer from "@/components/common/StrictExamVideoPlayer";
import { CelpipInlineDropdown } from "@/components/celpip/CelpipInlineDropdown";

const CELPIP_LISTENING_METAS: Record<
    string,
    { title: string; faTitle: string; duration: string; defaultSeconds: number; desc: string }
> = {
    "1": {
        title: "Part 1: Listening to Problem Solving",
        faTitle: "بخش ۱: حل مسئله در مکالمه روزمره",
        duration: "8 mins • 8 questions",
        defaultSeconds: 480,
        desc: "Listen to a conversation between two people trying to resolve a practical issue and answer multiple choice questions.",
    },
    "2": {
        title: "Part 2: Listening to a Daily Life Conversation",
        faTitle: "بخش ۲: مکالمه امور روزمره در کانادا",
        duration: "5 mins • 5 questions",
        defaultSeconds: 300,
        desc: "Listen to a dialogue about a daily life situation (e.g. store, clinic, community center) and answer comprehension questions.",
    },
    "3": {
        title: "Part 3: Listening for Information",
        faTitle: "بخش ۳: گوش دادن برای کسب اطلاعات تخصصی",
        duration: "6 mins • 6 questions",
        defaultSeconds: 360,
        desc: "Listen to an informational presentation or interview and extract specific facts, figures, and practical advice.",
    },
    "4": {
        title: "Part 4: Listening to a News Item",
        faTitle: "بخش ۴: گزارش و اخبار رادیویی",
        duration: "5 mins • 5 questions",
        defaultSeconds: 300,
        desc: "Listen to a short news broadcast reporting a local civic event or human interest story and complete the statements.",
    },
    "5": {
        title: "Part 5: Listening to a Discussion",
        faTitle: "بخش ۵: مکالمه و جلسه کاری سه نفره",
        duration: "8 mins • 8 questions",
        defaultSeconds: 480,
        desc: "Watch/listen to a workplace discussion between three colleagues debating an office or project plan.",
    },
    "6": {
        title: "Part 6: Listening for Viewpoints",
        faTitle: "بخش ۶: تحلیل دیدگاه‌ها و مناظره نظرات",
        duration: "8 mins • 6 questions",
        defaultSeconds: 480,
        desc: "Listen to a report discussing contrasting viewpoints on a community or social issue and analyze each perspective.",
    },
};

interface NormalizedMcqItem {
    id: string;
    stem: string;
    options: string[];
    optionImages?: string[];
    questionAudioUrl?: string;
    questionTranscript?: string;
    segmentIndex?: number;
    correctIndex: number;
    explanationFa: string;
}

function resolveCorrectOptionIndex(options: string[], correctRaw: string | string[] | undefined): number {
    const rawStr = Array.isArray(correctRaw) ? correctRaw[0] : correctRaw;
    if (!rawStr) return 0;
    const trimmed = String(rawStr).trim();
    const exactIdx = options.findIndex((o) => o.trim() === trimmed);
    if (exactIdx !== -1) return exactIdx;
    const lowerIdx = options.findIndex((o) => o.trim().toLowerCase() === trimmed.toLowerCase());
    if (lowerIdx !== -1) return lowerIdx;
    // 1-based numeric index ("1" -> 0, "2" -> 1, ...)
    if (/^\d+$/.test(trimmed)) {
        const numIdx = parseInt(trimmed, 10) - 1;
        if (numIdx >= 0 && numIdx < options.length) return numIdx;
    }
    const upper = trimmed.toUpperCase();
    const letterPos = ["A", "B", "C", "D", "E"].indexOf(upper);
    if (letterPos !== -1 && letterPos < options.length) return letterPos;
    return 0;
}

function formatTimer(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function CelpipListeningContent() {
    const params = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const isSimulation = useIsOfficialSimulator();
    const { setPracticeMode, setExamMode, setActiveExam } = usePlatform();

    const rawTaskId = (params?.taskId as string) || "1";
    const resolvedRoute = resolveCelpipTaskParam(rawTaskId, "listening");
    const taskNum = resolvedRoute.taskNum;
    const targetQuestionId = searchParams.get("qid") || resolvedRoute.directQuestionId;
    const taskMeta = CELPIP_LISTENING_METAS[taskNum] || {
        title: `Listening Part ${taskNum}`,
        faTitle: `بخش ${taskNum} مهارت شنیداری`,
        duration: "6 mins",
        defaultSeconds: 360,
        desc: "Listen to the audio scenario and answer the questions.",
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
        router.replace(`/practice/celpip/listening/${taskNum}?${nextParams.toString()}`, { scroll: false });
    };

    const modeParamValue = isSimulation ? "simulator" : "practice";
    const initialQParam = searchParams.get("q");
    const [view, setView] = useState<"catalog" | "runner">(
        initialQParam !== null || Boolean(targetQuestionId) ? "runner" : "catalog"
    );
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);

    // Multi-question selection state
    const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
    const [revealedItems, setRevealedItems] = useState<Record<string, boolean>>({});
    const [revealedQuestionText, setRevealedQuestionText] = useState<Record<string, boolean>>({});
    const [activeSegmentIdx, setActiveSegmentIdx] = useState<number>(0);
    const [simSegDone, setSimSegDone] = useState<Record<number, boolean>>({});
    const [simQPosInSeg, setSimQPosInSeg] = useState<number>(0);
    const [simQTimer, setSimQTimer] = useState<number>(30);
    const [showTranscriptInPractice, setShowTranscriptInPractice] = useState(false);
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [timeLeft, setTimeLeft] = useState<number>(taskMeta.defaultSeconds);
    const [isTimerPaused, setIsTimerPaused] = useState(false);

    const isPart456 = taskNum === "4" || taskNum === "5" || taskNum === "6";
    const isPart123 = taskNum === "1" || taskNum === "2" || taskNum === "3";

    const resetQuestionState = (q?: ExamQuestion) => {
        setSelectedAnswers({});
        setRevealedItems({});
        setRevealedQuestionText({});
        setActiveSegmentIdx(0);
        setSimSegDone({});
        setSimQPosInSeg(0);
        setSimQTimer(30);
        setShowTranscriptInPractice(false);
        setIsSubmitted(false);
        setIsTimerPaused(false);
        setTimeLeft(q?.duration_seconds || taskMeta.defaultSeconds);
    };

    useEffect(() => {
        let alive = true;
        setIsLoading(true);
        loadQuestionsByTask("celpip", "listening", resolvedRoute.canonicalTaskCode).then((items) => {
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
                    resetQuestionState(items[startIdx]);
                }
            }
        });
        return () => {
            alive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [resolvedRoute.canonicalTaskCode, initialQParam, targetQuestionId]);

    useEffect(() => {
        if (view === "runner" && typeof window !== "undefined") {
            window.scrollTo({ top: 0, behavior: "instant" });
        }
    }, [view, currentIndex]);

    const currentQ = questions[currentIndex];
    const audioScript = currentQ?.content?.audio_script || currentQ?.content?.passage_text || "";
    const audioUrl = currentQ?.content?.audio_url || "";
    const videoUrl = currentQ?.content?.video_url || "";
    const sceneImageUrl = currentQ?.content?.image_url || "";
    const audioSegments = currentQ?.content?.audio_segments || [];
    const hasMultiSegments = audioSegments.length > 1;
    const isAudioOnlyQuestions = Boolean(currentQ?.content?.audio_only_questions);
    const rawSpeakers = currentQ?.content?.audio_speakers;
    const audioSpeakers: string[] = Array.isArray(rawSpeakers)
        ? rawSpeakers
        : typeof rawSpeakers === "string" && rawSpeakers.trim()
        ? rawSpeakers.split(/\s*•\s*|\n+/).filter(Boolean)
        : [];

    const mcqItems: NormalizedMcqItem[] = useMemo(() => {
        if (!currentQ) return [];
        const rawList = currentQ.content?.mcq_items;
        if (Array.isArray(rawList) && rawList.length > 0) {
            return rawList.map((item, idx) => {
                const opts = Array.isArray(item.options) && item.options.length > 0 ? item.options : ["Option A", "Option B", "Option C", "Option D"];
                return {
                    id: (item as any).id || `q-${idx + 1}`,
                    stem: item.prompt !== undefined ? item.prompt : ((item as any).question_stem || `Question ${idx + 1}`),
                    options: opts,
                    optionImages: Array.isArray(item.option_images) ? item.option_images : undefined,
                    questionAudioUrl: item.question_audio_url || undefined,
                    questionTranscript: item.question_transcript || undefined,
                    segmentIndex: typeof item.segment_index === "number" ? item.segment_index : undefined,
                    correctIndex: resolveCorrectOptionIndex(opts, item.correct_answer),
                    explanationFa: item.explanation_fa || "پاسخ صحیح بر اساس فایل صوتی رسمی انتخاب شده است.",
                };
            });
        }
        const fallbackOpts = (currentQ.content?.options || ["A", "B", "C", "D"]) as string[];
        return [
            {
                id: "q-1",
                stem: currentQ.content?.prompt_text || currentQ.title || "Choose the best answer according to what the speaker said.",
                options: fallbackOpts,
                correctIndex: resolveCorrectOptionIndex(fallbackOpts, currentQ.content?.correct_answer),
                explanationFa: currentQ.content?.explanation_fa || "پاسخ صحیح بر اساس فایل صوتی رسمی انتخاب شده است.",
            },
        ];
    }, [currentQ]);

    // Countdown timer
    useEffect(() => {
        if (view !== "runner" || isSubmitted) return;
        if (!isSimulation && isTimerPaused) return;
        if (timeLeft <= 0) {
            handleSubmitPart();
            return;
        }
        const timer = setInterval(() => {
            setTimeLeft((prev) => Math.max(0, prev - 1));
        }, 1000);
        return () => clearInterval(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [view, isSubmitted, isSimulation, isTimerPaused, timeLeft]);

    const handleStartPractice = (idx: number, _q: ExamQuestion) => {
        if (!questions[idx]) return;
        setCurrentIndex(idx);
        resetQuestionState(questions[idx]);
        setView("runner");
        try {
            window.history.pushState(null, "", `/practice/celpip/listening/${taskNum}?q=${idx}&mode=${modeParamValue}`);
        } catch {}
    };

    const handleBackToList = () => {
        setView("catalog");
        if (typeof window !== "undefined") {
            try {
                window.history.pushState(null, "", `/practice/celpip/listening/${taskNum}?mode=${modeParamValue}`);
            } catch {}
            window.dispatchEvent(new CustomEvent("practice-submission-created"));
        }
    };

    const handleSelectIndex = (idx: number) => {
        if (!questions[idx]) return;
        setCurrentIndex(idx);
        resetQuestionState(questions[idx]);
        try {
            window.history.replaceState(null, "", `/practice/celpip/listening/${taskNum}?q=${idx}&mode=${modeParamValue}`);
        } catch {}
    };

    const handleSelectOption = (itemId: string, optIdx: number) => {
        if (isSubmitted) return;
        setSelectedAnswers((prev) => ({ ...prev, [itemId]: optIdx }));
    };

    const handleSubmitPart = () => {
        if (isSubmitted) return;
        setIsSubmitted(true);
        if (currentQ?.id && mcqItems.length > 0) {
            const correctCount = mcqItems.reduce((acc, item) => {
                return acc + (selectedAnswers[item.id] === item.correctIndex ? 1 : 0);
            }, 0);
            const pct = Math.round((correctCount / mcqItems.length) * 100);
            const clbEst =
                pct >= 90 ? "CLB 10–12" : pct >= 75 ? "CLB 9" : pct >= 60 ? "CLB 7–8" : pct >= 45 ? "CLB 5–6" : "CLB 4";
            markQuestionAsSolved(currentQ.id);
            recordLocalQuestionAttempt({
                questionId: currentQ.id,
                score: pct,
                benchmarkLevel: clbEst,
                exam: "celpip",
            });
            if (typeof window !== "undefined") {
                window.dispatchEvent(
                    new CustomEvent("practice-submission-created", {
                        detail: { questionId: currentQ.id, exam: "celpip", skill: "listening" },
                    })
                );
            }
        }
    };

    const currentSegment = hasMultiSegments ? audioSegments[activeSegmentIdx] || audioSegments[0] : audioSegments[0];
    const activeTrackAudioUrl = (hasMultiSegments ? currentSegment?.audio_url : audioUrl) || audioUrl;
    const activeTrackImageUrl = currentSegment?.image_url || sceneImageUrl;
    const activeTranscript = (hasMultiSegments && !isSubmitted ? currentSegment?.transcript : "") || audioScript;

    const hasMediaToWait = Boolean(videoUrl || activeTrackAudioUrl);
    const isSimMediaFinished = !hasMediaToWait || Boolean(simSegDone[activeSegmentIdx]);

    const segMcqEntries = useMemo(() => {
        return mcqItems
            .map((item, globalIdx) => ({ item, globalIdx }))
            .filter(({ item }) => {
                if (!hasMultiSegments || isSubmitted) return true;
                return (item.segmentIndex ?? 0) === activeSegmentIdx;
            });
    }, [mcqItems, hasMultiSegments, isSubmitted, activeSegmentIdx]);

    const visibleMcqEntries = useMemo(() => {
        if (isSubmitted) return mcqItems.map((item, globalIdx) => ({ item, globalIdx }));
        if (isSimulation && isPart123) {
            if (!isSimMediaFinished) return [];
            const single = segMcqEntries[simQPosInSeg];
            return single ? [single] : [];
        }
        return segMcqEntries;
    }, [isSubmitted, isSimulation, isPart123, isSimMediaFinished, segMcqEntries, simQPosInSeg, mcqItems]);

    const advanceSimQuestion = () => {
        if (simQPosInSeg < segMcqEntries.length - 1) {
            setSimQPosInSeg((p) => p + 1);
            setSimQTimer(30);
        } else if (hasMultiSegments && activeSegmentIdx < audioSegments.length - 1) {
            setActiveSegmentIdx((s) => s + 1);
            setSimQPosInSeg(0);
            setSimQTimer(30);
        } else {
            handleSubmitPart();
        }
    };

    // Per-question 30s countdown during Parts 1-3 Simulator question phase
    useEffect(() => {
        if (view !== "runner" || isSubmitted) return;
        if (!isSimulation || !isPart123 || !isSimMediaFinished) return;
        if (simQTimer <= 0) {
            advanceSimQuestion();
            return;
        }
        const t = setInterval(() => {
            setSimQTimer((prev) => Math.max(0, prev - 1));
        }, 1000);
        return () => clearInterval(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [view, isSubmitted, isSimulation, isPart123, isSimMediaFinished, simQTimer, simQPosInSeg, activeSegmentIdx]);

    const answeredCount = Object.keys(selectedAnswers).length;
    const correctCount = mcqItems.reduce(
        (acc, item) => acc + (selectedAnswers[item.id] === item.correctIndex ? 1 : 0),
        0
    );

    if (view === "catalog") {
        return (
            <TaskQuestionCatalog
                exam="celpip"
                skill="listening"
                taskId={taskNum}
                taskTitle={taskMeta.title}
                taskTitleFa={taskMeta.faTitle}
                taskBadge={`Listening • Part ${taskNum} of 6`}
                taskBadgeFa={`مهارت شنیداری • بخش ${taskNum} از ۶`}
                taskDuration={taskMeta.duration}
                taskDescription={taskMeta.desc}
                questions={questions}
                isLoading={isLoading}
                backHref={`/practice/celpip?skill=listening&mode=${modeParamValue}`}
                onStartPractice={handleStartPractice}
            />
        );
    }

    return (
        <div className="flex-1 flex flex-col gap-4 max-w-6xl w-full mx-auto px-4 py-4">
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
                                ? "پخش صوت فقط یک‌بار (Single-Play) با سرعت استاندارد 1.0x • مخفی بودن کامل متن مکالمه (Transcript) تا زمان ثبت پاسخ‌ها • تایمر غیرقابل توقف"
                                : "پخش نامحدود فایل صوتی با تنظیم سرعت (0.85x / 1x / 1.15x) • دکمه نمایش/مخفی کردن متن مکالمه در هر لحظه • امکان توقف تایمر و بررسی تکی سوالات"}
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

            {questions.length > 0 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    backToListHref={`/practice/celpip/listening/${taskNum}?mode=${modeParamValue}`}
                    exam="celpip"
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                />
            )}

            {/* Top Official Part Status & Countdown Bar */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div>
                    <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                        CELPIP Listening • {taskMeta.title}
                    </span>
                    <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
                        {currentQ?.title || taskMeta.faTitle}
                    </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    {!isSimulation && !isSubmitted && (
                        <>
                            <button
                                type="button"
                                onClick={() => setIsTimerPaused((p) => !p)}
                                className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition cursor-pointer"
                            >
                                {isTimerPaused ? "▶ ادامه تایمر" : "⏸ توقف تایمر"}
                            </button>
                            <button
                                type="button"
                                onClick={() => resetQuestionState(currentQ)}
                                className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition cursor-pointer"
                            >
                                ↺ ریست
                            </button>
                        </>
                    )}

                    <div className="px-3.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200">
                        پاسخ داده شده: {answeredCount} از {mcqItems.length}
                    </div>

                    <div
                        className={`px-3.5 py-1.5 rounded-xl border flex items-center gap-2 font-mono font-bold text-sm ${
                            timeLeft <= 60 && !isSubmitted
                                ? "bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 animate-pulse"
                                : "bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800/70 text-indigo-900 dark:text-indigo-200"
                        }`}
                    >
                        <Clock className="w-4 h-4" />
                        <span>Time Remaining: {formatTimer(timeLeft)}</span>
                    </div>
                </div>
            </div>

            <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-4 min-h-[75dvh]">
                {/* Left Column: Audio Player, Speakers & Transcript */}
                <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between overflow-y-auto max-h-[82vh] shadow-xs">
                    <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3" dir="ltr">
                            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
                                {videoUrl ? <Video className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
                                <span>
                                    {videoUrl ? `Official Discussion Video • Part ${taskNum}` : `Official Audio Track • Part ${taskNum}`}
                                </span>
                            </span>
                            <span className="text-xs text-slate-500 font-mono">
                                Set #{currentIndex + 1} of {questions.length}
                            </span>
                        </div>

                        {/* Scene Image (Official CELPIP Part 1 pic1.jpg / visual context) */}
                        {activeTrackImageUrl && (
                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
                                <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300" dir="rtl">
                                    <span className="inline-flex items-center gap-1.5">
                                        <ImageIcon className="w-3.5 h-3.5 text-indigo-500" />
                                        <span>تصویر صحنه مکالمه (Official Scene)</span>
                                    </span>
                                    <span className="text-[11px] font-mono text-slate-400">Part {taskNum}</span>
                                </div>
                                <img
                                    src={activeTrackImageUrl}
                                    alt={`CELPIP Listening Part ${taskNum} Scene`}
                                    className="w-full max-h-64 object-contain rounded-lg bg-white dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800"
                                />
                            </div>
                        )}

                        {/* Speakers / Context Card */}
                        {audioSpeakers.length > 0 && (
                            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700" dir="ltr">
                                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">
                                    <Users className="w-4 h-4 text-indigo-500" />
                                    <span>Speakers in this Recording:</span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {audioSpeakers.map((sp, sIdx) => (
                                        <span
                                            key={sIdx}
                                            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 shadow-2xs"
                                        >
                                            🎙️ {sp}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Multi-Segment Stepper (e.g. Listening Part 1 has 3 sequential conversation parts) */}
                        {hasMultiSegments && (
                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2" dir="rtl">
                                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                                    <span>بخش‌های صوتی این قسمت ({audioSegments.length} فایل صوتی متوالی):</span>
                                    {isSimulation && (
                                        <span className="text-[10px] text-rose-600 dark:text-rose-400">🔒 پیمایش رو به جلو</span>
                                    )}
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {audioSegments.map((seg, sIdx) => {
                                        const countInSeg = mcqItems.filter((it) => (it.segmentIndex ?? 0) === sIdx).length;
                                        const active = sIdx === activeSegmentIdx;
                                        const disabled = isSimulation && sIdx < activeSegmentIdx;
                                        return (
                                            <button
                                                key={seg.audio_url || sIdx}
                                                type="button"
                                                disabled={disabled}
                                                onClick={() => setActiveSegmentIdx(sIdx)}
                                                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                                                    active
                                                        ? "bg-indigo-600 text-white border-indigo-600 shadow-2xs"
                                                        : disabled
                                                        ? "bg-slate-200/70 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 cursor-not-allowed"
                                                        : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400"
                                                }`}
                                            >
                                                بخش {sIdx + 1} ({countInSeg} سوال)
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Video Player (Part 5) OR Real Audio Player OR TTS Fallback */}
                        {videoUrl ? (
                            <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/80 space-y-2.5">
                                <div className="flex items-center justify-between" dir="rtl">
                                    <span className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
                                        ویدیوی رسمی مکالمه کاری (Listening Part 5 Video):
                                    </span>
                                    <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                                        {isSimulation ? "🔒 تک‌پخش رسمی (Single-Play)" : "🌱 پخش آزاد"}
                                    </span>
                                </div>
                                <StrictExamVideoPlayer
                                    key={`${currentQ?.id || currentIndex}-vid`}
                                    videoSrc={videoUrl}
                                    isSimulation={isSimulation}
                                    onPlaybackComplete={() =>
                                        setSimSegDone((prev) => ({ ...prev, [activeSegmentIdx]: true }))
                                    }
                                />
                            </div>
                        ) : (activeTrackAudioUrl || activeTranscript) && (
                            <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/80 space-y-3">
                                <div className="flex items-center justify-between" dir="rtl">
                                    <span className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
                                        {hasMultiSegments
                                            ? `پخش فایل صوتی مکالمه (بخش ${activeSegmentIdx + 1} از ${audioSegments.length}):`
                                            : "پخش فایل صوتی مکالمه (Audio Track):"}
                                    </span>
                                    <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                                        {isSimulation ? "🔒 تک‌پخش رسمی (Single-Play)" : "🌱 پخش آزاد + تنظیم سرعت"}
                                    </span>
                                </div>
                                {activeTrackAudioUrl ? (
                                    isSimulation ? (
                                        <StrictExamAudioPlayer
                                            key={`${currentQ?.id || currentIndex}-seg-${activeSegmentIdx}-sim-audio`}
                                            audioSrc={activeTrackAudioUrl}
                                            label={
                                                hasMultiSegments
                                                    ? `🔊 پخش فایل صوتی بخش ${activeSegmentIdx + 1} (یک‌بار)`
                                                    : "🔊 پخش فایل صوتی رسمی (Listen Once)"
                                            }
                                            onPlaybackComplete={() =>
                                                setSimSegDone((prev) => ({ ...prev, [activeSegmentIdx]: true }))
                                            }
                                        />
                                    ) : (
                                        <audio
                                            key={`${currentQ?.id || currentIndex}-seg-${activeSegmentIdx}-prac-audio`}
                                            controls
                                            preload="metadata"
                                            src={activeTrackAudioUrl}
                                            className="w-full"
                                        />
                                    )
                                ) : (
                                    <TtsButton
                                        key={`${currentQ?.id || currentIndex}-${isSimulation ? "sim" : "prac"}`}
                                        text={activeTranscript}
                                        lang="en-CA"
                                        singlePlay={isSimulation}
                                        hideSpeed={isSimulation}
                                        label={
                                            isSimulation
                                                ? "🔊 پخش فایل صوتی رسمی (Listen Once)"
                                                : "🔊 پخش فایل صوتی مکالمه (Practice Audio)"
                                        }
                                    />
                                )}
                            </div>
                        )}

                        {/* Transcript Visibility Control */}
                        {activeTranscript && (isSimulation && !isSubmitted ? (
                            <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2" dir="rtl">
                                <Lock className="w-6 h-6 text-slate-400 mx-auto" />
                                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                                    متن مکالمه (Transcript) در حالت شبیه‌ساز رسمی مخفی است
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                                    مطابق استاندارد آزمون رسمی CELPIP، در حین گوش دادن به فایل صوتی هیچ متنی از مکالمه نمایش داده نمی‌شود. پس از ثبت نهایی پاسخ‌های این بخش، متن کامل مکالمه برای مرور فعال خواهد شد.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-2.5">
                                {!isSimulation && !isSubmitted && (
                                    <button
                                        type="button"
                                        onClick={() => setShowTranscriptInPractice((p) => !p)}
                                        className="w-full py-2.5 px-4 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 text-xs font-bold flex items-center justify-between hover:bg-emerald-100/60 transition cursor-pointer"
                                        dir="rtl"
                                    >
                                        <span className="flex items-center gap-1.5">
                                            {showTranscriptInPractice ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                            <span>
                                                {showTranscriptInPractice
                                                    ? "مخفی کردن متن مکالمه (Hide Transcript)"
                                                    : "نمایش متن کامل مکالمه (Show Audio Transcript)"}
                                            </span>
                                        </span>
                                        <span className="text-[11px] opacity-80">ویژه تمرین آزاد</span>
                                    </button>
                                )}

                                {(isSubmitted || (!isSimulation && showTranscriptInPractice)) && (
                                    <div
                                        className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed font-sans bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-700 whitespace-pre-line"
                                        dir="ltr"
                                    >
                                        <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase mb-2">
                                            Official Audio Transcript:
                                        </p>
                                        {activeTranscript}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>

                {/* Right Column: Multi-Question List & Options */}
                <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between overflow-y-auto max-h-[82vh] shadow-xs">
                    <div className="space-y-6">
                        {isSubmitted && (
                            <div
                                dir="rtl"
                                className="p-4 rounded-2xl bg-gradient-to-l from-emerald-50 to-teal-50 dark:from-emerald-950/60 dark:to-slate-900 border border-emerald-300 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3"
                            >
                                <div>
                                    <div className="text-sm font-black text-emerald-950 dark:text-emerald-200">
                                        نتیجه این بخش: {correctCount} پاسخ صحیح از {mcqItems.length} سوال (
                                        {Math.round((correctCount / Math.max(1, mcqItems.length)) * 100)}%)
                                    </div>
                                    <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5">
                                        متن کامل مکالمه در ستون چپ و تحلیل هر سوال در زیر آن باز شده است.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => resetQuestionState(currentQ)}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 text-xs font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 transition cursor-pointer"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>تلاش مجدد</span>
                                </button>
                            </div>
                        )}

                        {/* Simulator Audio-First Lock Card: hide questions while media hasn't completed in Simulator */}
                        {isSimulation && !isSubmitted && !isSimMediaFinished ? (
                            <div
                                dir="rtl"
                                className="p-8 rounded-2xl border-2 border-dashed border-indigo-300 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/25 text-center space-y-3"
                            >
                                <Lock className="w-8 h-8 text-indigo-500 mx-auto" />
                                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                                    {isPart123
                                        ? "گوش دادن به فایل صوتی مکالمه (مرحله ۱)"
                                        : videoUrl
                                        ? "تماشای ویدیوی جلسه کاری (مرحله ۱)"
                                        : "گوش دادن به فایل صوتی (مرحله ۱)"}
                                </h3>
                                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-md mx-auto">
                                    {isPart123
                                        ? "مطابق ساختار رسمی آزمون CELPIP، ابتدا فایل صوتی مکالمه را از ستون سمت چپ پخش کنید. بلافاصله پس از اتمام صوت، سوالات یکی‌یکی روی صفحه ظاهر می‌شوند."
                                        : "مطابق ساختار رسمی آزمون CELPIP، پس از اتمام پخش کامل فایل صوتی/ویدیویی، منوهای کشویی (Drop-down) سوالات فعال خواهند شد."}
                                </p>
                            </div>
                        ) : null}

                        {!(isSimulation && !isSubmitted && !isSimMediaFinished) &&
                            isSimulation &&
                            isPart123 &&
                            !isSubmitted &&
                            visibleMcqEntries.length > 0 && (
                                <div
                                    dir="rtl"
                                    className="px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center justify-between text-xs font-bold text-amber-900 dark:text-amber-200"
                                >
                                    <span>
                                        سوال {simQPosInSeg + 1} از {segMcqEntries.length} این بخش (تک‌پخش صوت سوال بدون بازگشت)
                                    </span>
                                    <span dir="ltr" className="font-mono px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700">
                                        00:{String(simQTimer).padStart(2, "0")}
                                    </span>
                                </div>
                            )}

                        {!(isSimulation && !isSubmitted && !isSimMediaFinished) && visibleMcqEntries.map(({ item, globalIdx }) => {
                            const userChoiceIdx = selectedAnswers[item.id];
                            const isItemRevealed = isSubmitted || (!isSimulation && Boolean(revealedItems[item.id]));
                            const optionLetters = ["A", "B", "C", "D", "E"];
                            const hasQuestionAudio = Boolean(item.questionAudioUrl);
                            const showAudioOnlyHeader = isAudioOnlyQuestions || hasQuestionAudio;
                            const isQTextShown =
                                isItemRevealed ||
                                (!isSimulation && Boolean(revealedQuestionText[item.id]));
                            const hasInlineBlank = isPart456 && item.stem.includes("_____");

                            return (
                                <div
                                    key={item.id}
                                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 space-y-3"
                                >
                                    <div className="flex items-start justify-between gap-2" dir="ltr">
                                        {showAudioOnlyHeader ? (
                                            <div className="flex-1 space-y-2">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div className="inline-flex items-center gap-2">
                                                        <span className="inline-block px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 text-xs font-mono font-bold">
                                                            Q{globalIdx + 1}
                                                        </span>
                                                        <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 dark:text-slate-200" dir="rtl">
                                                            <Volume2 className="w-3.5 h-3.5 text-indigo-500" />
                                                            <span>سوال صوتی (Listen to the Question)</span>
                                                        </span>
                                                    </div>

                                                    {!isSimulation && !isSubmitted && item.questionTranscript && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setRevealedQuestionText((prev) => ({
                                                                    ...prev,
                                                                    [item.id]: !prev[item.id],
                                                                }))
                                                            }
                                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-bold hover:bg-slate-300/70 transition cursor-pointer"
                                                            dir="rtl"
                                                        >
                                                            <Eye className="w-3 h-3" />
                                                            <span>{isQTextShown ? "مخفی کردن متن سوال" : "نمایش متن سوال"}</span>
                                                        </button>
                                                    )}
                                                </div>

                                                {hasQuestionAudio && (
                                                    isSimulation ? (
                                                        <StrictExamAudioPlayer
                                                            key={`${currentQ?.id || currentIndex}-${item.id}-qsim`}
                                                            audioSrc={item.questionAudioUrl}
                                                            label={`🔊 پخش سوال ${globalIdx + 1} (یک‌بار)`}
                                                        />
                                                    ) : (
                                                        <audio
                                                            key={`${currentQ?.id || currentIndex}-${item.id}-qprac`}
                                                            controls
                                                            preload="none"
                                                            src={item.questionAudioUrl}
                                                            className="w-full h-9"
                                                        />
                                                    )
                                                )}

                                                {isQTextShown && item.questionTranscript && (
                                                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200">
                                                        {item.questionTranscript}
                                                    </div>
                                                )}
                                            </div>
                                        ) : hasInlineBlank ? (
                                            <div className="text-sm font-semibold text-slate-900 dark:text-white leading-9 flex-1">
                                                <span className="inline-block px-2 py-0.5 mr-2 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 text-xs font-mono font-bold">
                                                    Q{globalIdx + 1}
                                                </span>{" "}
                                                {item.stem.split(/(_____)/).map((partStr, pIdx) =>
                                                    partStr === "_____" ? (
                                                        <CelpipInlineDropdown
                                                            key={pIdx}
                                                            value={userChoiceIdx}
                                                            options={item.options}
                                                            disabled={isSubmitted}
                                                            isRevealed={isItemRevealed}
                                                            correctIndex={item.correctIndex}
                                                            onChange={(optIdx) => handleSelectOption(item.id, optIdx)}
                                                            className="mx-1.5"
                                                        />
                                                    ) : (
                                                        <React.Fragment key={pIdx}>{partStr}</React.Fragment>
                                                    )
                                                )}
                                            </div>
                                        ) : (
                                            <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug flex-1">
                                                <span className="inline-block px-2 py-0.5 mr-2 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 text-xs font-mono">
                                                    Q{globalIdx + 1}
                                                </span>{" "}
                                                {item.stem}
                                            </h3>
                                        )}

                                        {!isSimulation && !isSubmitted && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setRevealedItems((prev) => ({
                                                        ...prev,
                                                        [item.id]: !prev[item.id],
                                                    }))
                                                }
                                                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold hover:bg-emerald-200/70 transition cursor-pointer"
                                                dir="rtl"
                                            >
                                                <Eye className="w-3 h-3" />
                                                <span>{isItemRevealed ? "مخفی کردن پاسخ" : "بررسی تکی"}</span>
                                            </button>
                                        )}
                                    </div>

                                    {isPart456 ? (
                                        !hasInlineBlank && (
                                            <div dir="ltr">
                                                <CelpipInlineDropdown
                                                    value={userChoiceIdx}
                                                    options={item.options}
                                                    disabled={isSubmitted}
                                                    isRevealed={isItemRevealed}
                                                    correctIndex={item.correctIndex}
                                                    onChange={(optIdx) => handleSelectOption(item.id, optIdx)}
                                                    className="w-full"
                                                />
                                            </div>
                                        )
                                    ) : item.optionImages && item.optionImages.length > 0 ? (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" dir="ltr">
                                            {item.optionImages.map((imgUrl, optIdx) => {
                                                const letter = optionLetters[optIdx] || String(optIdx + 1);
                                                const isSelected = userChoiceIdx === optIdx;
                                                const isCorrect = optIdx === item.correctIndex;
                                                let cardStyle =
                                                    "border-slate-200 dark:border-slate-700 hover:border-slate-300 bg-white dark:bg-slate-800/60";
                                                if (isSelected) {
                                                    cardStyle =
                                                        "border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/50 ring-2 ring-indigo-500/20";
                                                }
                                                if (isItemRevealed) {
                                                    if (isCorrect) {
                                                        cardStyle = "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60";
                                                    } else if (isSelected && !isCorrect) {
                                                        cardStyle = "border-rose-500 bg-rose-50 dark:bg-rose-950/60";
                                                    }
                                                }

                                                return (
                                                    <button
                                                        key={optIdx}
                                                        type="button"
                                                        disabled={isSubmitted}
                                                        onClick={() => handleSelectOption(item.id, optIdx)}
                                                        className={`p-2.5 rounded-xl border text-left transition flex flex-col gap-2 cursor-pointer ${cardStyle}`}
                                                    >
                                                        <div className="flex items-center justify-between">
                                                            <span
                                                                className={`px-2 py-0.5 rounded-md text-xs font-bold border ${
                                                                    isSelected
                                                                        ? "bg-indigo-600 text-white border-indigo-600"
                                                                        : "bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-600"
                                                                }`}
                                                            >
                                                                Option {letter}
                                                            </span>
                                                            {isItemRevealed && isCorrect && (
                                                                <Check className="w-4 h-4 text-emerald-600" />
                                                            )}
                                                            {isItemRevealed && isSelected && !isCorrect && (
                                                                <X className="w-4 h-4 text-rose-600" />
                                                            )}
                                                        </div>
                                                        <img
                                                            src={imgUrl}
                                                            alt={`Option ${letter}`}
                                                            className="w-full h-36 object-contain rounded-lg bg-white"
                                                        />
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div className="space-y-2" dir="ltr">
                                            {item.options.map((optText, optIdx) => {
                                                const letter = optionLetters[optIdx] || String(optIdx + 1);
                                                const isSelected = userChoiceIdx === optIdx;
                                                const isCorrect = optIdx === item.correctIndex;

                                                let btnStyle =
                                                    "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 bg-white dark:bg-slate-800/60 text-slate-800 dark:text-slate-200";
                                                if (isSelected) {
                                                    btnStyle =
                                                        "border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/50 text-indigo-950 dark:text-indigo-100 ring-2 ring-indigo-500/20";
                                                }
                                                if (isItemRevealed) {
                                                    if (isCorrect) {
                                                        btnStyle =
                                                            "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-200";
                                                    } else if (isSelected && !isCorrect) {
                                                        btnStyle =
                                                            "border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-950 dark:text-rose-200";
                                                    }
                                                }

                                                return (
                                                    <button
                                                        key={optIdx}
                                                        type="button"
                                                        disabled={isSubmitted}
                                                        onClick={() => handleSelectOption(item.id, optIdx)}
                                                        className={`w-full p-3 rounded-xl border text-left transition flex items-start gap-2.5 cursor-pointer ${btnStyle}`}
                                                    >
                                                        <span
                                                            className={`w-6 h-6 rounded-lg font-bold text-xs flex items-center justify-center shrink-0 border ${
                                                                isSelected
                                                                    ? "bg-indigo-600 text-white border-indigo-600"
                                                                    : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600"
                                                            }`}
                                                        >
                                                            {letter}
                                                        </span>
                                                        <span className="text-xs sm:text-sm leading-relaxed flex-1">
                                                            {optText}
                                                        </span>
                                                        {isItemRevealed && isCorrect && (
                                                            <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                                        )}
                                                        {isItemRevealed && isSelected && !isCorrect && (
                                                            <X className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {isItemRevealed && (
                                        <div
                                            dir="rtl"
                                            className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/60 space-y-1 text-xs"
                                        >
                                            <div className="flex items-center gap-2">
                                                <span className="font-bold text-slate-900 dark:text-white">پاسخ صحیح:</span>
                                                <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 font-mono font-bold">
                                                    گزینه {optionLetters[item.correctIndex] || "A"}
                                                </span>
                                            </div>
                                            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                                                {item.explanationFa}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                        <button
                            type="button"
                            onClick={handleBackToList}
                            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                        >
                            ← فهرست سوالات
                        </button>
                        <div className="flex items-center gap-2">
                            {isSimulation && isPart123 && !isSubmitted && isSimMediaFinished && (
                                <button
                                    type="button"
                                    onClick={advanceSimQuestion}
                                    className="px-5 py-2.5 rounded-xl font-bold text-xs bg-indigo-600 hover:bg-indigo-700 text-white transition cursor-pointer shadow-sm"
                                >
                                    {simQPosInSeg < segMcqEntries.length - 1
                                        ? `سوال بعدی (${simQPosInSeg + 2}/${segMcqEntries.length}) ←`
                                        : hasMultiSegments && activeSegmentIdx < audioSegments.length - 1
                                        ? `ادامه به بخش صوتی ${activeSegmentIdx + 2} ←`
                                        : "ثبت نهایی بخش و مشاهده کارنامه"}
                                </button>
                            )}
                            {(!isSimulation || isPart456 || isSubmitted) && hasMultiSegments && !isSubmitted && activeSegmentIdx < audioSegments.length - 1 && (
                                <button
                                    type="button"
                                    onClick={() => setActiveSegmentIdx((s) => Math.min(audioSegments.length - 1, s + 1))}
                                    className="px-4 py-2.5 rounded-xl font-bold text-xs bg-slate-800 dark:bg-slate-700 hover:bg-slate-700 text-white transition cursor-pointer"
                                >
                                    ادامه به بخش بعدی مکالمه ({activeSegmentIdx + 2}/{audioSegments.length}) ←
                                </button>
                            )}
                            {(!isSimulation || isPart456 || isSubmitted) && (
                                <button
                                    type="button"
                                    disabled={(isSimulation && !isSimMediaFinished) || answeredCount === 0 || isSubmitted}
                                    onClick={handleSubmitPart}
                                    className={`px-5 py-2.5 rounded-xl font-bold text-xs transition cursor-pointer ${
                                        (isSimulation && !isSimMediaFinished) || answeredCount === 0 || isSubmitted
                                            ? "bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed"
                                            : "bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20"
                                    }`}
                                >
                                    {isSubmitted
                                        ? "پاسخ‌های این بخش ثبت شد"
                                        : `ثبت نهایی و بررسی پاسخ‌ها (${answeredCount}/${mcqItems.length})`}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {questions.length > 1 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    backToListHref={`/practice/celpip/listening/${taskNum}?mode=${modeParamValue}`}
                    exam="celpip"
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                    position="bottom"
                />
            )}
        </div>
    );
}

export default function CelpipListeningTaskPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading Listening Task...</div>}>
            <CelpipListeningContent />
        </Suspense>
    );
}
