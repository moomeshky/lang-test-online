"use client";

import React, { useState, useEffect, Suspense, useMemo, useRef } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Headphones, Check, X, Clock, Eye, EyeOff, RotateCcw, Users, Lock, Volume2, Video, Image as ImageIcon } from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import { useIsOfficialSimulator } from "@/hooks/useIsOfficialSimulator";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import LockedQuestionCard from "@/components/practice/LockedQuestionCard";
import { useQuestionAccessGate } from "@/components/practice/useQuestionAccessGate";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { recordLocalQuestionAttempt } from "@/lib/submissionsRepo";
import { loadQuestionsByTask, type ExamQuestion } from "@/lib/questionsRepo";
import { resolveCelpipTaskParam } from "@/lib/celpipRouteHelper";
import { TtsButton } from "@/components/practice/shared";
import StrictExamAudioPlayer from "@/components/common/StrictExamAudioPlayer";
import StrictExamVideoPlayer from "@/components/common/StrictExamVideoPlayer";
import FormattedListeningTranscript from "@/components/common/FormattedListeningTranscript";
import { CelpipInlineDropdown } from "@/components/celpip/CelpipInlineDropdown";
import { ParagonExamFrame, ParagonInstructionHeader } from "@/components/celpip/ParagonExamFrame";

function stripListeningTitlePrefix(title?: string): string {
    const raw = String(title || "").trim();
    if (!raw) return raw;
    const cleaned = raw
        .replace(
            /^(?:Listening\s+to\s+)?(?:Problem\s+Solving|Daily\s+(?:Life\s+)?Conversation|Listening\s+for\s+Information|Information|News\s+Item|Listening\s+to\s+a\s+Discussion|Discussion|Listening\s+for\s+Viewpoints|Viewpoints)\s*:\s*/i,
            ""
        )
        .trim();
    return cleaned || raw;
}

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

    // Multi-question selection state
    const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
    const [revealedItems, setRevealedItems] = useState<Record<string, boolean>>({});
    const [revealedQuestionText, setRevealedQuestionText] = useState<Record<string, boolean>>({});
    const [activeSegmentIdx, setActiveSegmentIdx] = useState<number>(0);
    const [simSegDone, setSimSegDone] = useState<Record<number, boolean>>({});
    const [sceneImgErrorUrl, setSceneImgErrorUrl] = useState<string>("");
    const [simQPosInSeg, setSimQPosInSeg] = useState<number>(0);
    const [simQTimer, setSimQTimer] = useState<number>(30);
    const [simQAudioDone, setSimQAudioDone] = useState<Record<string, boolean>>({});
    const [showTranscriptInPractice, setShowTranscriptInPractice] = useState(false);
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [timeLeft, setTimeLeft] = useState<number>(taskMeta.defaultSeconds);
    const [isTimerPaused, setIsTimerPaused] = useState<boolean>(() => taskNum === "5");
    const [videoDurationSec, setVideoDurationSec] = useState<number | null>(null);
    const [autoUnpauseDone, setAutoUnpauseDone] = useState<boolean>(false);
    const [userToggledTimerManually, setUserToggledTimerManually] = useState<boolean>(false);
    const [isPracticeMediaPlaying, setIsPracticeMediaPlaying] = useState<boolean>(false);
    const playingPracticeMediaRef = useRef<Set<string>>(new Set());
    const questionOpenedAtRef = useRef<number>(Date.now());

    const setPracticeMediaState = (mediaKey: string, playing: boolean) => {
        if (playing) {
            playingPracticeMediaRef.current.add(mediaKey);
        } else {
            playingPracticeMediaRef.current.delete(mediaKey);
        }
        setIsPracticeMediaPlaying(playingPracticeMediaRef.current.size > 0);
    };

    const clearPracticeMediaPlaying = () => {
        playingPracticeMediaRef.current.clear();
        setIsPracticeMediaPlaying(false);
    };

    useEffect(() => {
        clearPracticeMediaPlaying();
    }, [activeSegmentIdx]);

    const isPart456 = taskNum === "4" || taskNum === "5" || taskNum === "6";
    const isPart123 = taskNum === "1" || taskNum === "2" || taskNum === "3";

    const resolveValidDuration = (q?: ExamQuestion) => {
        const rawDur = q?.duration_seconds;
        if (typeof rawDur === "number" && rawDur >= 120) return rawDur;
        return taskMeta.defaultSeconds;
    };

    const isQuestionTask5Video = (q?: ExamQuestion) =>
        taskNum === "5" ||
        q?.task_code === "celpip_l5" ||
        Boolean(q?.content?.video_url);

    const resetQuestionState = (q?: ExamQuestion) => {
        const isVideoTask = isQuestionTask5Video(q);
        questionOpenedAtRef.current = Date.now();
        setSelectedAnswers({});
        setRevealedItems({});
        setRevealedQuestionText({});
        setActiveSegmentIdx(0);
        setSimSegDone({});
        setSimQPosInSeg(0);
        setSimQTimer(30);
        setSimQAudioDone({});
        setShowTranscriptInPractice(false);
        setIsSubmitted(false);
        setUserToggledTimerManually(false);
        setVideoDurationSec(null);
        setAutoUnpauseDone(false);
        clearPracticeMediaPlaying();
        setIsTimerPaused(isVideoTask);
        setTimeLeft(resolveValidDuration(q));
    };

    useEffect(() => {
        let alive = true;
        if (initialQParam === null && !targetQuestionId) {
            setView("catalog");
        }
        setIsLoading(true);
        loadQuestionsByTask("celpip", "listening", resolvedRoute.canonicalTaskCode, { force: true }).then((items) => {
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

    const isTask5VideoExercise = isQuestionTask5Video(currentQ);

    // Fallback: if video metadata takes >4s or has no videoUrl in Task 5, default video duration to 120s
    useEffect(() => {
        if (view !== "runner" || isLoading || !currentQ || isSimulation || isSubmitted) return;
        if (!isTask5VideoExercise || userToggledTimerManually || autoUnpauseDone || videoDurationSec !== null) return;
        const fallbackId = setTimeout(() => {
            setVideoDurationSec((prev) => (prev === null ? 120 : prev));
        }, 4000);
        return () => clearTimeout(fallbackId);
    }, [view, isLoading, currentQ, isSimulation, isSubmitted, isTask5VideoExercise, userToggledTimerManually, autoUnpauseDone, videoDurationSec]);

    // Auto-unpause Practice Mode timer once elapsed time since opening equals the exact video duration
    useEffect(() => {
        if (view !== "runner" || isSimulation || isSubmitted || !isTask5VideoExercise) return;
        if (userToggledTimerManually || autoUnpauseDone || videoDurationSec === null) return;

        const checkElapsed = () => {
            const elapsedSec = (Date.now() - questionOpenedAtRef.current) / 1000;
            if (elapsedSec >= videoDurationSec) {
                setAutoUnpauseDone(true);
                setIsTimerPaused(false);
                return true;
            }
            return false;
        };

        if (checkElapsed()) return;
        const intervalId = setInterval(() => {
            if (checkElapsed()) {
                clearInterval(intervalId);
            }
        }, 500);
        return () => clearInterval(intervalId);
    }, [view, isSimulation, isSubmitted, isTask5VideoExercise, userToggledTimerManually, autoUnpauseDone, videoDurationSec]);

    // Countdown timer
    useEffect(() => {
        if (view !== "runner" || isLoading || !currentQ || isSubmitted) return;
        // L1-L3 simulator uses per-question simQTimer, never the section timeLeft
        if (isSimulation && isPart123) return;
        const activeSegAudio =
            audioSegments.length > 1
                ? audioSegments[activeSegmentIdx]?.audio_url || audioUrl
                : audioSegments[0]?.audio_url || audioUrl;
        if (isSimulation && Boolean(videoUrl || activeSegAudio) && !simSegDone[activeSegmentIdx]) return;
        if (!isSimulation && (isTimerPaused || isPracticeMediaPlaying)) return;
        if (timeLeft <= 0) {
            handleSubmitPart();
            return;
        }
        const timer = setInterval(() => {
            setTimeLeft((prev) => Math.max(0, prev - 1));
        }, 1000);
        return () => clearInterval(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        view,
        isLoading,
        currentQ,
        isSubmitted,
        isSimulation,
        isPart123,
        videoUrl,
        audioUrl,
        audioSegments,
        activeSegmentIdx,
        simSegDone,
        isTimerPaused,
        isPracticeMediaPlaying,
        timeLeft,
    ]);

    // 1-click Browser Back / Forward support
    useEffect(() => {
        if (typeof window === "undefined") return;
        const onPopState = () => {
            const sp = new URLSearchParams(window.location.search);
            const nextQid = sp.get("qid");
            const nextQIdx = sp.get("q");
            if (!nextQid && nextQIdx === null) {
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
                setCurrentIndex(idx);
                resetQuestionState(list[idx]);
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
        setCurrentIndex(safeIdx);
        resetQuestionState(q);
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
        setCurrentIndex(idx);
        resetQuestionState(nextQ);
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
            markQuestionAsSolved(currentQ.id);
            recordLocalQuestionAttempt({
                questionId: currentQ.id,
                score: pct,
                correctCount,
                totalCount: mcqItems.length,
                benchmarkLevel: `${correctCount}/${mcqItems.length} (${pct}%)`,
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
        const activeEntry = segMcqEntries[simQPosInSeg];
        if (activeEntry?.item?.questionAudioUrl && !simQAudioDone[activeEntry.item.id]) return;
        if (simQTimer <= 0) {
            advanceSimQuestion();
            return;
        }
        const t = setInterval(() => {
            setSimQTimer((prev) => Math.max(0, prev - 1));
        }, 1000);
        return () => clearInterval(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [view, isSubmitted, isSimulation, isPart123, isSimMediaFinished, simQTimer, simQPosInSeg, activeSegmentIdx, simQAudioDone]);

    const answeredCount = Object.keys(selectedAnswers).length;
    const correctCount = mcqItems.reduce(
        (acc, item) => acc + (selectedAnswers[item.id] === item.correctIndex ? 1 : 0),
        0
    );

    const displayQuestions = useMemo(
        () =>
            questions.map((q) => ({
                ...q,
                title: stripListeningTitlePrefix(q.title),
            })),
        [questions]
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
                questions={displayQuestions}
                isLoading={isLoading}
                backHref={`/practice/celpip?skill=listening&mode=${modeParamValue}`}
                onStartPractice={handleStartPractice}
            />
        );
    }

    if (isQuestionLocked(currentQ as any)) {
        return (
            <div className="flex-1 flex flex-col gap-4 max-w-7xl w-full mx-auto px-3 sm:px-4 py-4">
                {questions.length > 0 && (
                    <QuestionNavigatorBar
                        currentIndex={currentIndex}
                        totalCount={questions.length}
                        questions={questions}
                        onSelectIndex={handleSelectIndex}
                        onBackToList={handleBackToList}
                        backToListHref={`/practice/celpip/listening/${taskNum}?mode=${modeParamValue}`}
                        exam="celpip"
                        skill="listening"
                        taskId={taskNum}
                        questionId={currentQ?.id}
                        modeParam={modeParamValue}
                        difficulty={currentQ?.difficulty}
                        questionNumber={currentQ?.question_number}
                        title={stripListeningTitlePrefix(currentQ?.title)}
                    />
                )}
                <LockedQuestionCard
                    effectiveExamTier={effectiveExamTier}
                    examRestrictedByPlan={examRestrictedByPlan}
                    allowedExams={allowedExams}
                    questionTitle={stripListeningTitlePrefix(currentQ?.title)}
                    onBackToList={handleBackToList}
                />
            </div>
        );
    }

    return (
        <div className="flex-1 flex flex-col gap-4 max-w-7xl w-full mx-auto px-3 sm:px-4 py-4">
            

            {questions.length > 0 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    questions={questions}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    backToListHref={`/practice/celpip/listening/${taskNum}?mode=${modeParamValue}`}
                    exam="celpip"
                    skill="listening"
                    taskId={taskNum}
                    questionId={currentQ?.id}
                    modeParam={modeParamValue}
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={stripListeningTitlePrefix(currentQ?.title)}
                />
            )}

            {/* Official Paragon 980px Exam Window */}
            <ParagonExamFrame
                title={`CELPIP Listening — ${taskMeta.title}`}
                rightHeaderContent={
                    <>
                        {!isSimulation && !isSubmitted && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setUserToggledTimerManually(true);
                                        setAutoUnpauseDone(true);
                                        setIsTimerPaused((p) => !p);
                                    }}
                                    className="px-2.5 py-0.5 bg-white hover:bg-slate-50 border border-[#b8bec6] text-[#333] font-bold text-[11px] rounded-none transition cursor-pointer"
                                    dir="rtl"
                                >
                                    {isTimerPaused ? "▶ ادامه" : "⏸ توقف"}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => resetQuestionState(currentQ)}
                                    className="px-2.5 py-0.5 bg-white hover:bg-slate-50 border border-[#b8bec6] text-[#333] font-bold text-[11px] rounded-none transition cursor-pointer"
                                    dir="rtl"
                                >
                                    ↺ ریست
                                </button>
                            </>
                        )}
                        {!(isSimulation && !isSubmitted && !isSimMediaFinished) && (
                            <span className="text-[12px] font-en text-[#53565a]">
                                Time remaining:{" "}
                                {isSimulation && isPart123 && !isSubmitted ? (
                                    <strong className={`font-mono ${simQTimer <= 30 ? "text-[#cc0000]" : "text-[#000000]"}`}>
                                        {simQTimer} seconds
                                    </strong>
                                ) : (
                                    <strong className={`font-mono ${timeLeft <= 60 && !isSubmitted ? "text-[#cc0000]" : "text-[#000000]"}`}>
                                        {formatTimer(timeLeft)}
                                    </strong>
                                )}
                            </span>
                        )}
                        {isSimulation && isPart123 && !isSubmitted && isSimMediaFinished && (
                            <button
                                type="button"
                                onClick={advanceSimQuestion}
                                className="px-3.5 py-0.5 bg-[#337ab7] hover:bg-[#286090] text-white border border-[#2e6da4] rounded-none text-[12px] font-bold uppercase tracking-wide cursor-pointer transition"
                            >
                                NEXT
                            </button>
                        )}
                    </>
                }
                leftFooterContent={
                    <button
                        type="button"
                        onClick={handleBackToList}
                        className="px-3 py-1 bg-white hover:bg-[#f2f4f7] border border-[#b5bec7] text-[12px] font-bold text-[#333333] transition cursor-pointer"
                        dir="rtl"
                    >
                        ← فهرست سوالات
                    </button>
                }
                rightFooterContent={
                    (!isSimulation || isPart456 || isSubmitted) ? (
                        <div className="flex items-center gap-2">
                            {hasMultiSegments && !isSubmitted && activeSegmentIdx < audioSegments.length - 1 && (
                                <button
                                    type="button"
                                    onClick={() => setActiveSegmentIdx((s) => Math.min(audioSegments.length - 1, s + 1))}
                                    className="px-3.5 py-1 bg-white hover:bg-[#f2f4f7] border border-[#b5bec7] text-[12px] font-bold text-[#1d557e] transition cursor-pointer"
                                    dir="rtl"
                                >
                                    بخش صوتی بعدی ({activeSegmentIdx + 2}/{audioSegments.length})
                                </button>
                            )}
                            <button
                                type="button"
                                disabled={(isSimulation && !isSimMediaFinished) || answeredCount === 0 || isSubmitted}
                                onClick={handleSubmitPart}
                                className={`px-4 py-1 text-[12px] font-bold transition cursor-pointer border ${
                                    (isSimulation && !isSimMediaFinished) || answeredCount === 0 || isSubmitted
                                        ? "bg-[#d8dde3] border-[#c0c6cd] text-[#7a828c] cursor-not-allowed"
                                        : "bg-[#337ab7] hover:bg-[#286090] border-[#2e6da4] text-white"
                                }`}
                                dir="rtl"
                            >
                                {isSubmitted
                                    ? "پاسخ‌های این بخش ثبت شد"
                                    : `ثبت نهایی و بررسی پاسخ‌ها (${answeredCount}/${mcqItems.length})`}
                            </button>
                        </div>
                    ) : undefined
                }
            >
            {/* ── SIMULATOR PHASE A: FULL-WIDTH MEDIA SCREEN (Exact Paragon Screenshot 85) ── */}
            {isSimulation && !isSubmitted && !isSimMediaFinished ? (
                <div dir="ltr" className="bg-[#f7f7f7] min-h-[580px] lg:h-[620px] p-6 sm:p-8 flex flex-col">
                    <ParagonInstructionHeader>
                        {videoUrl
                            ? "Watch the video. You will watch the video only once."
                            : taskNum === "4"
                            ? "Listen to the news item. You will hear the news item only once."
                            : taskNum === "6"
                            ? "Listen to the discussion. You will hear the discussion only once."
                            : "Listen to the conversation. You will hear the conversation only once. It is about 1 to 1.5 minutes long."}
                    </ParagonInstructionHeader>

                    <div className="flex-1 flex flex-col items-center justify-center gap-6 py-6">
                        {!videoUrl && activeTrackImageUrl && sceneImgErrorUrl !== activeTrackImageUrl && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                                src={activeTrackImageUrl}
                                alt={`CELPIP Listening Part ${taskNum} Scene`}
                                onError={() => setSceneImgErrorUrl(activeTrackImageUrl)}
                                className="max-w-[420px] w-full max-h-[250px] object-contain border border-[#cccccc] bg-white"
                            />
                        )}

                        {videoUrl ? (
                            <div className="w-full max-w-4xl mx-auto">
                                <StrictExamVideoPlayer
                                    key={`${currentQ?.id || currentIndex}-${videoUrl}-vid-sim`}
                                    videoSrc={videoUrl}
                                    isSimulation
                                    autoPlay
                                    onPlaybackComplete={() =>
                                        setSimSegDone((prev) => ({ ...prev, [activeSegmentIdx]: true }))
                                    }
                                />
                            </div>
                        ) : activeTrackAudioUrl ? (
                            <div className="w-full max-w-[420px]">
                                <StrictExamAudioPlayer
                                    key={`${currentQ?.id || currentIndex}-seg-${activeSegmentIdx}-sim-audio`}
                                    audioSrc={activeTrackAudioUrl}
                                    lang="en"
                                    autoPlay
                                    paragon
                                    label="Play Official Recording"
                                    onPlaybackComplete={() =>
                                        setSimSegDone((prev) => ({ ...prev, [activeSegmentIdx]: true }))
                                    }
                                    onPlaybackError={() =>
                                        setSimSegDone((prev) => ({ ...prev, [activeSegmentIdx]: true }))
                                    }
                                />
                            </div>
                        ) : activeTranscript ? (
                            <TtsButton
                                key={`${currentQ?.id || currentIndex}-sim-tts`}
                                text={activeTranscript}
                                lang="en-CA"
                                singlePlay
                                hideSpeed
                                label="Play Official Recording (Listen Once)"
                            />
                        ) : null}
                    </div>
                </div>
            ) : isSimulation && !isSubmitted && isPart123 && visibleMcqEntries[0] ? (
                /* ── SIMULATOR PHASE B (PARTS 1-3): EXACT PARAGON 50/50 SPLIT (Screenshot 92) ── */
                (() => {
                    const { item, globalIdx } = visibleMcqEntries[0];
                    const userChoiceIdx = selectedAnswers[item.id];
                    return (
                        <div dir="ltr" className="grid grid-cols-1 lg:grid-cols-2 min-h-[580px] lg:h-[620px]">
                            {/* Left Pane (#f7f7f7): Question Audio ONLY */}
                            <div className="bg-[#f7f7f7] p-6 border-b lg:border-b-0 lg:border-r border-[#d9dee3] flex flex-col">
                                <ParagonInstructionHeader>
                                    Listen to the question. You will hear it only once.
                                </ParagonInstructionHeader>

                                <div className="flex-1 flex flex-col items-center justify-center py-6">
                                    {item.questionAudioUrl ? (
                                        <div className="w-full max-w-[380px]">
                                            <StrictExamAudioPlayer
                                                key={`${currentQ?.id || currentIndex}-${item.id}-qsim`}
                                                audioSrc={item.questionAudioUrl}
                                                lang="en"
                                                autoPlay
                                                paragon
                                                label={`Question ${globalIdx + 1}`}
                                                onPlaybackComplete={() =>
                                                    setSimQAudioDone((prev) => ({ ...prev, [item.id]: true }))
                                                }
                                                onPlaybackError={() =>
                                                    setSimQAudioDone((prev) => ({ ...prev, [item.id]: true }))
                                                }
                                            />
                                        </div>
                                    ) : (
                                        <p className="text-[15px] sm:text-[15.5px] leading-[1.85] font-semibold text-[#333333] font-en max-w-[380px] text-center">
                                            {item.questionTranscript || item.stem}
                                        </p>
                                    )}
                                </div>
                            </div>

                            {/* Right Pane (#eef5f8): Vertical Radio Options */}
                            <div className="bg-[#eef5f8] p-6 overflow-y-auto space-y-4">
                                <div className="text-[13px] font-semibold text-[#53565a] font-en">
                                    Question {globalIdx + 1} of {mcqItems.length}
                                </div>

                                <ParagonInstructionHeader>
                                    Choose the best answer to each question.
                                </ParagonInstructionHeader>

                                {!item.questionAudioUrl && (item.questionTranscript || item.stem) && (
                                    <p className="text-[15px] sm:text-[15.5px] font-semibold text-[#222222] font-en leading-[1.85]">
                                        {item.questionTranscript || item.stem}
                                    </p>
                                )}

                                {item.optionImages && item.optionImages.length > 0 ? (
                                    <div className="divide-y divide-[#d8e4ec]">
                                        {item.optionImages.map((imgUrl, optIdx) => (
                                            <label
                                                key={optIdx}
                                                className="flex items-start gap-3 py-3 cursor-pointer hover:bg-[#e4eff5]/70 transition px-2"
                                            >
                                                <input
                                                    type="radio"
                                                    name={`sim-q-${item.id}`}
                                                    checked={userChoiceIdx === optIdx}
                                                    onChange={() => handleSelectOption(item.id, optIdx)}
                                                    className="mt-1 w-4 h-4 accent-[#337ab7] cursor-pointer shrink-0"
                                                />
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img
                                                    src={imgUrl}
                                                    alt={`Choice ${optIdx + 1}`}
                                                    onError={(e) => { e.currentTarget.style.display = "none"; }}
                                                    className="w-[175px] h-[112px] object-cover border border-[#cccccc] bg-white"
                                                />
                                            </label>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="divide-y divide-[#d8e4ec]">
                                        {item.options.map((optText, optIdx) => (
                                            <label
                                                key={optIdx}
                                                className="flex items-start gap-3 py-3 cursor-pointer hover:bg-[#e4eff5]/70 transition px-2 text-[14px] text-[#333333] font-en leading-snug"
                                            >
                                                <input
                                                    type="radio"
                                                    name={`sim-q-${item.id}`}
                                                    checked={userChoiceIdx === optIdx}
                                                    onChange={() => handleSelectOption(item.id, optIdx)}
                                                    className="mt-0.5 w-4 h-4 accent-[#337ab7] cursor-pointer shrink-0"
                                                />
                                                <span>{optText}</span>
                                            </label>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })()
            ) : isSimulation && !isSubmitted && isPart456 ? (
                /* ── SIMULATOR PHASE B (PARTS 4-6): SINGLE BORDERED INLINE DROPDOWN PANE ── */
                <div dir="ltr" className="bg-[#eef5f8] min-h-[580px] lg:h-[620px] p-6 overflow-y-auto space-y-4">
                    <ParagonInstructionHeader>
                        Choose the best way to complete each statement from the drop-down menu (▾).
                    </ParagonInstructionHeader>

                    <div className="border border-[#8f9ea8] rounded-[2px] p-5 bg-[#eef5f8] space-y-4 max-w-[840px]">
                        {visibleMcqEntries.map(({ item, globalIdx }) => {
                            const userChoiceIdx = selectedAnswers[item.id];
                            const hasInlineBlank = item.stem.includes("_____");
                            return (
                                <div key={item.id} className="text-[14px] leading-8 text-[#333333] font-en">
                                    <span className="font-semibold text-[#222222] mr-1.5">{globalIdx + 1}.</span>
                                    {hasInlineBlank ? (
                                        item.stem.split(/(_____)/).map((partStr, pIdx) =>
                                            partStr === "_____" ? (
                                                <CelpipInlineDropdown
                                                    key={pIdx}
                                                    paragon
                                                    value={userChoiceIdx}
                                                    options={item.options}
                                                    disabled={isSubmitted}
                                                    onChange={(optIdx) => handleSelectOption(item.id, optIdx)}
                                                    className="mx-1"
                                                />
                                            ) : (
                                                <React.Fragment key={pIdx}>{partStr}</React.Fragment>
                                            )
                                        )
                                    ) : (
                                        <span className="inline-flex flex-wrap items-center gap-1.5">
                                            <span>{item.stem}</span>
                                            <CelpipInlineDropdown
                                                paragon
                                                value={userChoiceIdx}
                                                options={item.options}
                                                disabled={isSubmitted}
                                                onChange={(optIdx) => handleSelectOption(item.id, optIdx)}
                                            />
                                        </span>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            ) : (
            /* ── PRACTICE MODE & SUBMITTED REVIEW: OFFICIAL PARAGON SPLIT WITH FULL FLEXIBILITY ── */
            <div dir="ltr" className="grid grid-cols-1 lg:grid-cols-2 min-h-[620px] lg:h-[650px]">
                {/* Left Column (50%, Official #f7f7f7): Audio/Video Player, Scene & Transcript */}
                <div className="bg-[#f7f7f7] p-5 border-b lg:border-b-0 lg:border-r border-[#d9dee3] flex flex-col justify-between overflow-y-auto">
                    <div className="space-y-4">
                        <ParagonInstructionHeader>
                            {videoUrl
                                ? "Watch the discussion video."
                                : "Listen to the recording."}
                        </ParagonInstructionHeader>

                        {activeTrackImageUrl && sceneImgErrorUrl !== activeTrackImageUrl && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                                src={activeTrackImageUrl}
                                alt={`CELPIP Listening Part ${taskNum} Scene`}
                                onError={() => setSceneImgErrorUrl(activeTrackImageUrl)}
                                className="w-full max-h-60 object-contain border border-[#cccccc] bg-white"
                            />
                        )}

                        {audioSpeakers.length > 0 && (
                            <div className="p-3 bg-white border border-[#d6dce2]" dir="ltr">
                                <div className="flex items-center gap-1.5 text-xs font-bold text-[#1d557e] mb-1.5">
                                    <Users className="w-3.5 h-3.5" />
                                    <span>Speakers:</span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {audioSpeakers.map((sp, sIdx) => (
                                        <span
                                            key={sIdx}
                                            className="px-2 py-0.5 bg-[#f7f7f7] border border-[#d0d6dc] text-xs font-medium text-[#333333]"
                                        >
                                            {sp}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}

                        {hasMultiSegments && (
                            <div className="flex flex-wrap gap-1.5" dir="ltr">
                                {audioSegments.map((seg, sIdx) => {
                                    const countInSeg = mcqItems.filter((it) => (it.segmentIndex ?? 0) === sIdx).length;
                                    const active = sIdx === activeSegmentIdx;
                                    return (
                                        <button
                                            key={seg.audio_url || sIdx}
                                            type="button"
                                            onClick={() => setActiveSegmentIdx(sIdx)}
                                            className={`px-3 py-1 text-xs font-bold border transition cursor-pointer ${
                                                active
                                                    ? "bg-[#337ab7] text-white border-[#2e6da4]"
                                                    : "bg-white text-[#333333] border-[#b8c4ce] hover:bg-[#eef5f8]"
                                            }`}
                                        >
                                            Part {sIdx + 1} ({countInSeg} Q)
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {videoUrl ? (
                            <div
                                onPlayCapture={() => setPracticeMediaState("main-video", true)}
                                onPauseCapture={() => setPracticeMediaState("main-video", false)}
                                onEndedCapture={() => setPracticeMediaState("main-video", false)}
                            >
                                <StrictExamVideoPlayer
                                    key={`${currentQ?.id || currentIndex}-${videoUrl}-vid`}
                                    videoSrc={videoUrl}
                                    isSimulation={false}
                                    onPlayStart={() => setPracticeMediaState("main-video", true)}
                                    onPlaybackComplete={() => setPracticeMediaState("main-video", false)}
                                    onDurationKnown={(durSec) => {
                                        setVideoDurationSec(durSec);
                                    }}
                                />
                            </div>
                        ) : activeTrackAudioUrl ? (
                            <div className="bg-[#dcdfe5] border border-[#c6cbd1] rounded-md p-3.5 space-y-2">
                                <audio
                                    key={`${currentQ?.id || currentIndex}-seg-${activeSegmentIdx}-prac-audio`}
                                    controls
                                    preload="metadata"
                                    src={activeTrackAudioUrl}
                                    onPlay={() => setPracticeMediaState(`seg-audio-${activeSegmentIdx}`, true)}
                                    onPause={() => setPracticeMediaState(`seg-audio-${activeSegmentIdx}`, false)}
                                    onEnded={() => setPracticeMediaState(`seg-audio-${activeSegmentIdx}`, false)}
                                    onError={(e) => {
                                        setPracticeMediaState(`seg-audio-${activeSegmentIdx}`, false);
                                        e.currentTarget.title = "Audio failed to load";
                                    }}
                                    className="w-full"
                                />
                            </div>
                        ) : activeTranscript ? (
                            <TtsButton
                                key={`${currentQ?.id || currentIndex}-prac`}
                                text={activeTranscript}
                                lang="en-CA"
                                singlePlay={false}
                                hideSpeed={false}
                                label="Play Practice Audio"
                            />
                        ) : null}

                        {activeTranscript && (
                            <div className="space-y-2">
                                {!isSubmitted && (
                                    <button
                                        type="button"
                                        onClick={() => setShowTranscriptInPractice((p) => !p)}
                                        className="w-full py-2 px-3.5 border border-[#b5bec7] bg-white hover:bg-[#eef5f8] text-[#1d557e] text-xs font-bold flex items-center justify-between transition cursor-pointer"
                                        dir="rtl"
                                    >
                                        <span className="flex items-center gap-1.5">
                                            {showTranscriptInPractice ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                            <span>
                                                {showTranscriptInPractice
                                                    ? "مخفی کردن متن مکالمه (Hide Transcript)"
                                                    : "نمایش متن مکالمه (Show Transcript)"}
                                            </span>
                                        </span>
                                    </button>
                                )}

                                {(isSubmitted || showTranscriptInPractice) && (
                                    <div
                                        data-selectable-study-text="true"
                                        data-study-unlocked={isSubmitted ? "true" : undefined}
                                        className="text-[15px] sm:text-[15.5px] text-[#333333] leading-[1.85] font-en bg-white p-4 border border-[#d0d6dc] space-y-3.5"
                                        dir="ltr"
                                    >
                                        <p className="text-[11px] font-bold text-[#1d557e] uppercase">
                                            Audio Transcript:
                                        </p>
                                        <FormattedListeningTranscript text={activeTranscript} />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Right Column (50%, Official #eef5f8 Pale Ice-Blue): Questions */}
                <div className="bg-[#eef5f8] p-5 flex flex-col justify-between overflow-y-auto">
                    <div className="space-y-4">
                        <ParagonInstructionHeader>
                            {isPart456
                                ? "Choose the best way to complete each statement from the drop-down menu (▾)."
                                : "Choose the best answer to each question."}
                        </ParagonInstructionHeader>

                        {isSubmitted && (
                            <div
                                dir="rtl"
                                className="p-3.5 bg-white border border-emerald-400 flex flex-wrap items-center justify-between gap-3"
                            >
                                <div>
                                    <div className="text-sm font-black text-emerald-900">
                                        نتیجه این بخش: {correctCount} پاسخ صحیح از {mcqItems.length} سوال (
                                        {Math.round((correctCount / Math.max(1, mcqItems.length)) * 100)}%)
                                    </div>
                                    <p className="text-xs text-emerald-800 mt-0.5">
                                        متن کامل مکالمه در ستون چپ و تحلیل هر سوال در زیر آن باز شده است.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => resetQuestionState(currentQ)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-400 text-xs font-bold text-emerald-900 hover:bg-emerald-100 transition cursor-pointer"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>تلاش مجدد</span>
                                </button>
                            </div>
                        )}

                        <div
                            data-selectable-study-text="true"
                            data-study-unlocked={isSubmitted ? "true" : undefined}
                            className={isPart456 ? "border border-[#8f9ea8] rounded-[2px] p-4 bg-[#eef5f8] space-y-4" : "space-y-4"}
                        >
                            {visibleMcqEntries.map(({ item, globalIdx }) => {
                                const userChoiceIdx = selectedAnswers[item.id];
                                const isItemRevealed = isSubmitted || Boolean(revealedItems[item.id]);
                                const optionLetters = ["A", "B", "C", "D", "E"];
                                const hasQuestionAudio = Boolean(item.questionAudioUrl);
                                const showAudioOnlyHeader = hasQuestionAudio;
                                const isQTextShown = isItemRevealed || Boolean(revealedQuestionText[item.id]);
                                const hasInlineBlank = isPart456 && item.stem.includes("_____");

                                if (isPart456) {
                                    return (
                                        <div key={item.id} className="space-y-1.5">
                                            <div className="flex items-start justify-between gap-2" dir="ltr">
                                                <div className="text-[13.5px] leading-8 text-[#333333] font-en flex-1">
                                                    <span className="font-semibold text-[#222222] mr-1.5">{globalIdx + 1}.</span>
                                                    {hasInlineBlank ? (
                                                        item.stem.split(/(_____)/).map((partStr, pIdx) =>
                                                            partStr === "_____" ? (
                                                                <CelpipInlineDropdown
                                                                    key={pIdx}
                                                                    paragon
                                                                    value={userChoiceIdx}
                                                                    options={item.options}
                                                                    disabled={isSubmitted}
                                                                    isRevealed={isItemRevealed}
                                                                    correctIndex={item.correctIndex}
                                                                    onChange={(optIdx) => handleSelectOption(item.id, optIdx)}
                                                                    className="mx-1"
                                                                />
                                                            ) : (
                                                                <React.Fragment key={pIdx}>{partStr}</React.Fragment>
                                                            )
                                                        )
                                                    ) : (
                                                        <span className="inline">
                                                            <span className="mr-1.5">{item.stem}</span>
                                                            <CelpipInlineDropdown
                                                                paragon
                                                                value={userChoiceIdx}
                                                                options={item.options}
                                                                disabled={isSubmitted}
                                                                isRevealed={isItemRevealed}
                                                                correctIndex={item.correctIndex}
                                                                onChange={(optIdx) => handleSelectOption(item.id, optIdx)}
                                                            />
                                                        </span>
                                                    )}
                                                </div>
                                                {!isSubmitted && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setRevealedItems((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                                                        }
                                                        className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-[#b5bec7] text-[#1d557e] text-[11px] font-bold hover:bg-emerald-50 transition cursor-pointer mt-1"
                                                        dir="rtl"
                                                    >
                                                        <Eye className="w-3 h-3" />
                                                        <span>{isItemRevealed ? "مخفی" : "پاسخ"}</span>
                                                    </button>
                                                )}
                                            </div>
                                            {isItemRevealed && (
                                                <div dir="rtl" className="p-2.5 bg-white border border-emerald-300 text-xs space-y-0.5">
                                                    <div className="font-bold text-emerald-800">
                                                        پاسخ صحیح: گزینه {optionLetters[item.correctIndex] || "A"}
                                                    </div>
                                                    <p className="text-[#444] leading-relaxed">{item.explanationFa}</p>
                                                </div>
                                            )}
                                        </div>
                                    );
                                }

                                return (
                                    <div key={item.id} className="border border-[#8f9ea8] rounded-[2px] p-4 bg-[#eef5f8] space-y-3">
                                        <div className="flex items-start justify-between gap-2" dir="ltr">
                                            <div className="text-[13px] font-semibold text-[#53565a] font-en">
                                                Question {globalIdx + 1} of {mcqItems.length}
                                            </div>
                                            <div className="flex items-center gap-1.5" dir="rtl">
                                                {!isSubmitted && showAudioOnlyHeader && item.questionTranscript && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setRevealedQuestionText((prev) => ({
                                                                ...prev,
                                                                [item.id]: !prev[item.id],
                                                            }))
                                                        }
                                                        className="px-2 py-0.5 bg-white border border-[#b5bec7] text-[#333] text-[11px] font-bold hover:bg-slate-50 cursor-pointer"
                                                    >
                                                        {isQTextShown ? "مخفی متن" : "متن سوال"}
                                                    </button>
                                                )}
                                                {!isSubmitted && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setRevealedItems((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                                                        }
                                                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-[#b5bec7] text-[#1d557e] text-[11px] font-bold hover:bg-emerald-50 cursor-pointer"
                                                    >
                                                        <Eye className="w-3 h-3" />
                                                        <span>{isItemRevealed ? "مخفی" : "پاسخ"}</span>
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        {hasQuestionAudio && (
                                            <audio
                                                key={`${currentQ?.id || currentIndex}-${item.id}-qprac`}
                                                controls
                                                preload="none"
                                                src={item.questionAudioUrl}
                                                onPlay={() => setPracticeMediaState(`q-audio-${item.id}`, true)}
                                                onPause={() => setPracticeMediaState(`q-audio-${item.id}`, false)}
                                                onEnded={() => setPracticeMediaState(`q-audio-${item.id}`, false)}
                                                onError={(e) => {
                                                    setPracticeMediaState(`q-audio-${item.id}`, false);
                                                    e.currentTarget.style.display = "none";
                                                    setRevealedQuestionText((prev) => ({ ...prev, [item.id]: true }));
                                                }}
                                                className="w-full h-9"
                                            />
                                        )}

                                        {(!showAudioOnlyHeader || isQTextShown) && (
                                            <p className="text-[15px] sm:text-[15.5px] leading-[1.85] font-semibold text-[#222222] font-en" dir="ltr">
                                                {item.questionTranscript || item.stem}
                                            </p>
                                        )}

                                        {item.optionImages && item.optionImages.length > 0 ? (
                                            <div className="divide-y divide-[#d8e4ec]" dir="ltr">
                                                {item.optionImages.map((imgUrl, optIdx) => {
                                                    const isSelected = userChoiceIdx === optIdx;
                                                    const isCorrect = optIdx === item.correctIndex;
                                                    return (
                                                        <label
                                                            key={optIdx}
                                                            className={`flex items-start gap-3 py-2.5 px-2 cursor-pointer transition ${
                                                                isItemRevealed && isCorrect
                                                                    ? "bg-emerald-50"
                                                                    : isItemRevealed && isSelected && !isCorrect
                                                                    ? "bg-rose-50"
                                                                    : "hover:bg-[#e4eff5]/70"
                                                            }`}
                                                        >
                                                            <input
                                                                type="radio"
                                                                name={`prac-q-${item.id}`}
                                                                disabled={isSubmitted}
                                                                checked={isSelected}
                                                                onChange={() => handleSelectOption(item.id, optIdx)}
                                                                className="mt-1 w-4 h-4 accent-[#337ab7] cursor-pointer shrink-0"
                                                            />
                                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                                            <img
                                                                src={imgUrl}
                                                                alt={`Choice ${optIdx + 1}`}
                                                                onError={(e) => { e.currentTarget.style.display = "none"; }}
                                                                className="w-[165px] h-[108px] object-cover border border-[#cccccc] bg-white"
                                                            />
                                                            {isItemRevealed && isCorrect && <Check className="w-4 h-4 text-emerald-600 mt-1" />}
                                                            {isItemRevealed && isSelected && !isCorrect && <X className="w-4 h-4 text-rose-600 mt-1" />}
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                        ) : (
                                            <div className="divide-y divide-[#d8e4ec]" dir="ltr">
                                                {item.options.map((optText, optIdx) => {
                                                    const isSelected = userChoiceIdx === optIdx;
                                                    const isCorrect = optIdx === item.correctIndex;
                                                    return (
                                                        <label
                                                            key={optIdx}
                                                            className={`flex items-start gap-3 py-2.5 px-2 cursor-pointer transition text-[13.5px] font-en ${
                                                                isItemRevealed && isCorrect
                                                                    ? "bg-emerald-50 text-emerald-950 font-semibold"
                                                                    : isItemRevealed && isSelected && !isCorrect
                                                                    ? "bg-rose-50 text-rose-950"
                                                                    : "text-[#333333] hover:bg-[#e4eff5]/70"
                                                            }`}
                                                        >
                                                            <input
                                                                type="radio"
                                                                name={`prac-q-${item.id}`}
                                                                disabled={isSubmitted}
                                                                checked={isSelected}
                                                                onChange={() => handleSelectOption(item.id, optIdx)}
                                                                className="mt-0.5 w-4 h-4 accent-[#337ab7] cursor-pointer shrink-0"
                                                            />
                                                            <span className="flex-1 leading-snug">{optText}</span>
                                                            {isItemRevealed && isCorrect && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
                                                            {isItemRevealed && isSelected && !isCorrect && <X className="w-4 h-4 text-rose-600 shrink-0" />}
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                        )}

                                        {isItemRevealed && (
                                            <div dir="rtl" className="p-2.5 bg-white border border-emerald-300 text-xs space-y-0.5">
                                                <div className="font-bold text-emerald-800">
                                                    پاسخ صحیح: گزینه {optionLetters[item.correctIndex] || "A"}
                                                </div>
                                                <p className="text-[#444] leading-relaxed">{item.explanationFa}</p>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </div>
            )}
            </ParagonExamFrame>

            {questions.length > 1 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    questions={questions}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    backToListHref={`/practice/celpip/listening/${taskNum}?mode=${modeParamValue}`}
                    exam="celpip"
                    skill="listening"
                    taskId={taskNum}
                    questionId={currentQ?.id}
                    modeParam={modeParamValue}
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
