"use client";

import React, { useState, useEffect, useRef, Suspense, useMemo } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Check, X, Clock, Eye, RotateCcw } from "lucide-react";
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
import {
    CelpipInlineDropdown,
    CelpipClozeText,
    normalizeClozeBlankTokens,
    type CelpipClozeItemRef,
} from "@/components/celpip/CelpipInlineDropdown";
import { ParagonExamFrame, ParagonInstructionHeader } from "@/components/celpip/ParagonExamFrame";
import { formatReadingPassage } from "@/lib/formatReadingPassage";
import { cleanQuestionDisplayTitle } from "@/lib/cleanQuestionTitle";

const CELPIP_READING_METAS: Record<
    string,
    { title: string; faTitle: string; duration: string; defaultSeconds: number; desc: string }
> = {
    "1": {
        title: "Part 1: Reading Correspondence",
        faTitle: "بخش ۱: درک نامه‌ها و پیام‌های اداری",
        duration: "11 mins • 11 questions",
        defaultSeconds: 660,
        desc: "Read a letter or email scenario and answer reading comprehension questions regarding facts and implied intents.",
    },
    "2": {
        title: "Part 2: Reading to Apply a Diagram",
        faTitle: "بخش ۲: درک و تطبیق اطلاعات نمودار یا جدول",
        duration: "9 mins • 8 questions",
        defaultSeconds: 540,
        desc: "Examine an informational diagram, schedule, or chart alongside an email and answer contextual application questions.",
    },
    "3": {
        title: "Part 3: Reading for Information",
        faTitle: "بخش ۳: درک اطلاعات و جزییات متنی",
        duration: "10 mins • 9 questions",
        defaultSeconds: 600,
        desc: "Read a multi-paragraph article (Paragraphs A–D, plus E: Not Given) and match statements with the specific paragraphs.",
    },
    "4": {
        title: "Part 4: Reading for Viewpoints",
        faTitle: "بخش ۴: تحلیل دیدگاه‌ها و مواضع مختلف",
        duration: "13 mins • 10 questions",
        defaultSeconds: 780,
        desc: "Read an opinion editorial or community forum debate and answer questions about differing perspectives and arguments.",
    },
};

interface NormalizedMcqItem {
    id: string;
    number: number;
    stem: string;
    options: string[];
    correctIndex: number;
    explanationFa: string;
}

function resolveCorrectOptionIndex(
    options: string[],
    correctRaw: string | string[] | undefined,
    correctIndexFallback?: number
): number {
    const rawStr = Array.isArray(correctRaw) ? correctRaw[0] : correctRaw;
    if (rawStr === undefined || rawStr === null || String(rawStr).trim() === "") {
        if (
            typeof correctIndexFallback === "number" &&
            correctIndexFallback >= 0 &&
            correctIndexFallback < options.length
        ) {
            return correctIndexFallback;
        }
        return 0;
    }
    const trimmed = String(rawStr).trim();
    // Direct full-text match
    const exactIdx = options.findIndex((o) => o.trim() === trimmed);
    if (exactIdx !== -1) return exactIdx;
    // Case-insensitive match
    const lowerIdx = options.findIndex((o) => o.trim().toLowerCase() === trimmed.toLowerCase());
    if (lowerIdx !== -1) return lowerIdx;
    // 1-based numeric index ("1" -> 0, "2" -> 1, ...)
    if (/^\d+$/.test(trimmed)) {
        const numIdx = parseInt(trimmed, 10) - 1;
        if (numIdx >= 0 && numIdx < options.length) return numIdx;
    }
    // Letter key match ("A", "B", "C", "D", "E")
    const upper = trimmed.toUpperCase();
    const letterPos = ["A", "B", "C", "D", "E"].indexOf(upper);
    if (letterPos !== -1 && letterPos < options.length) return letterPos;
    if (
        typeof correctIndexFallback === "number" &&
        correctIndexFallback >= 0 &&
        correctIndexFallback < options.length
    ) {
        return correctIndexFallback;
    }
    return 0;
}

function formatTimer(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function CelpipReadingContent() {
    const params = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const isSimulation = useIsOfficialSimulator();
    const { setPracticeMode, setExamMode, setActiveExam } = usePlatform();

    const rawTaskId = (params?.taskId as string) || "1";
    const resolvedRoute = resolveCelpipTaskParam(rawTaskId, "reading");
    const taskNum = resolvedRoute.taskNum;
    const targetQuestionId = searchParams.get("qid") || resolvedRoute.directQuestionId;
    const taskMeta = CELPIP_READING_METAS[taskNum] || {
        title: `Reading Part ${taskNum}`,
        faTitle: `بخش ${taskNum} درک مطلب`,
        duration: "10 mins",
        defaultSeconds: 600,
        desc: "Read the source material carefully and answer all questions.",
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
        router.replace(`/practice/celpip/reading/${taskNum}?${nextParams.toString()}`, { scroll: false });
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

    // Multi-question selection state: map of item.id -> optionIndex
    const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
    // Practice Mode per-item reveal state
    const [revealedItems, setRevealedItems] = useState<Record<string, boolean>>({});
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [timeLeft, setTimeLeft] = useState<number>(taskMeta.defaultSeconds);
    const [isTimerPaused, setIsTimerPaused] = useState(false);
    const [mobileReadingTab, setMobileReadingTab] = useState<"passage" | "questions">("passage");
    const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

    const resetQuestionState = (q?: ExamQuestion) => {
        setSelectedAnswers({});
        setRevealedItems({});
        setIsSubmitted(false);
        setIsTimerPaused(false);
        setMobileReadingTab("passage");
        setTimeLeft(q?.duration_seconds || taskMeta.defaultSeconds);
    };

    useEffect(() => {
        let alive = true;
        if (initialQParam === null && !targetQuestionId) {
            setView("catalog");
        }
        setIsLoading(true);
        loadQuestionsByTask("celpip", "reading", resolvedRoute.canonicalTaskCode).then((items) => {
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

    const mcqItems: NormalizedMcqItem[] = useMemo(() => {
        if (!currentQ) return [];
        const rawList = currentQ.content?.mcq_items;
        if (Array.isArray(rawList) && rawList.length > 0) {
            const rawIds = rawList.map((it, idx) => String((it as any).id || `q-${idx + 1}`));
            const hasCorruptOrDupIds =
                new Set(rawIds).size !== rawIds.length ||
                rawIds.some((rid) => rid.includes("undefined"));
            const parsedNums = rawIds.map((rid, idx) => {
                if (hasCorruptOrDupIds) return idx + 1;
                const m = rid.match(/q(\d+)$/i) || rid.match(/q(\d+)/i);
                return m ? parseInt(m[1], 10) : idx + 1;
            });
            const hasDupNums = new Set(parsedNums).size !== parsedNums.length;

            return rawList.map((item, idx) => {
                const opts =
                    Array.isArray(item.options) && item.options.length > 0
                        ? item.options
                        : ["A", "B", "C", "D"];
                const cleanId = hasCorruptOrDupIds ? `r${taskNum}-q${idx + 1}` : rawIds[idx];
                const cleanNumber = hasCorruptOrDupIds || hasDupNums ? idx + 1 : parsedNums[idx];
                return {
                    id: cleanId,
                    number: cleanNumber,
                    stem: item.prompt || (item as any).question_stem || `Question ${idx + 1}`,
                    options: opts,
                    correctIndex: resolveCorrectOptionIndex(
                        opts,
                        item.correct_answer,
                        (item as any).correct_index
                    ),
                    explanationFa:
                        item.explanation_fa || "پاسخ صحیح بر اساس شواهد مستقیم متن انتخاب شده است.",
                };
            });
        }
        // Fallback for single-question format
        const fallbackOpts = (currentQ.content?.options || ["A", "B", "C", "D"]) as string[];
        return [
            {
                id: "q-1",
                number: 1,
                stem: currentQ.content?.prompt_text || currentQ.title || "Choose the best option based on the text.",
                options: fallbackOpts,
                correctIndex: resolveCorrectOptionIndex(fallbackOpts, currentQ.content?.correct_answer),
                explanationFa: currentQ.content?.explanation_fa || "پاسخ صحیح بر اساس متن رسمی انتخاب شده است.",
            },
        ];
    }, [currentQ, taskNum]);

    const rawInlineClozeText = currentQ?.content?.inline_cloze_text || "";
    const inlineClozeText = useMemo(
        () => (rawInlineClozeText ? normalizeClozeBlankTokens(rawInlineClozeText) : ""),
        [rawInlineClozeText]
    );
    const clozeBlankNums = useMemo(() => {
        const set = new Set<number>();
        const matches = inlineClozeText.matchAll(/\[\[BLANK:(\d+)\]\]/g);
        for (const m of matches) set.add(parseInt(m[1], 10));
        return set;
    }, [inlineClozeText]);

    const clozeItemsByNumber = useMemo(() => {
        const rec: Record<number, CelpipClozeItemRef> = {};
        mcqItems.forEach((it) => {
            rec[it.number] = {
                id: it.id,
                options: it.options,
                correctIndex: it.correctIndex,
            };
        });
        return rec;
    }, [mcqItems]);

    const standaloneItems = useMemo(() => {
        if (!inlineClozeText || clozeBlankNums.size === 0) return mcqItems;
        return mcqItems.filter((it) => !clozeBlankNums.has(it.number));
    }, [mcqItems, inlineClozeText, clozeBlankNums]);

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
                        detail: { questionId: currentQ.id, exam: "celpip", skill: "reading" },
                    })
                );
            }
        }
    };

    const answeredCount = Object.keys(selectedAnswers).length;
    const correctCount = mcqItems.reduce(
        (acc, item) => acc + (selectedAnswers[item.id] === item.correctIndex ? 1 : 0),
        0
    );
    const diagramTable = currentQ?.content?.diagram_table;

    if (view === "catalog") {
        return (
            <TaskQuestionCatalog
                exam="celpip"
                skill="reading"
                taskId={taskNum}
                taskTitle={taskMeta.title}
                taskTitleFa={taskMeta.faTitle}
                taskBadge={`Reading • Part ${taskNum} of 4`}
                taskBadgeFa={`درک مطلب • بخش ${taskNum} از ۴`}
                taskDuration={taskMeta.duration}
                taskDescription={taskMeta.desc}
                questions={questions}
                isLoading={isLoading}
                backHref={`/practice/celpip?skill=reading&mode=${modeParamValue}`}
                onStartPractice={handleStartPractice}
            />
        );
    }

    if (isQuestionLocked(currentQ as any)) {
        return (
            <div className="flex-1 flex flex-col gap-4 max-w-7xl w-full mx-auto px-4 py-4">
                {questions.length > 0 && (
                    <QuestionNavigatorBar
                        currentIndex={currentIndex}
                        totalCount={questions.length}
                        questions={questions}
                        onSelectIndex={handleSelectIndex}
                        onBackToList={handleBackToList}
                        backToListHref={`/practice/celpip/reading/${taskNum}?mode=${modeParamValue}`}
                        exam="celpip"
                        skill="reading"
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

    return (
        <div className="flex-1 flex flex-col gap-4 max-w-7xl w-full mx-auto px-4 py-4">
            

            {questions.length > 0 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    questions={questions}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    backToListHref={`/practice/celpip/reading/${taskNum}?mode=${modeParamValue}`}
                    exam="celpip"
                    skill="reading"
                    taskId={taskNum}
                    questionId={currentQ?.id}
                    modeParam={modeParamValue}
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                />
            )}

            <ParagonExamFrame
                title={`Reading ${taskMeta.title}${currentQ ? ` — ${cleanQuestionDisplayTitle(currentQ, currentIndex + 1)}` : ""}`}
                rightHeaderContent={
                    <>
                        {!isSimulation && !isSubmitted && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => setIsTimerPaused((p) => !p)}
                                    className="px-2.5 py-1 bg-white/80 hover:bg-white border border-[#b5bec7] text-[#333333] font-bold text-[11px] transition cursor-pointer"
                                    dir="rtl"
                                >
                                    {isTimerPaused ? "▶ ادامه" : "⏸ مکث"}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => resetQuestionState(currentQ)}
                                    className="px-2.5 py-1 bg-white/80 hover:bg-white border border-[#b5bec7] text-[#333333] font-bold text-[11px] transition cursor-pointer"
                                    dir="rtl"
                                >
                                    ↺ ریست
                                </button>
                            </>
                        )}
                        <span className="text-[12px] text-[#53565a] font-en">
                            Answered: <strong className="text-[#222222]">{answeredCount}/{mcqItems.length}</strong>
                        </span>
                        <span className="text-[13px] text-[#53565a] font-en flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-[#4e79a7]" />
                            Time remaining:{" "}
                            <strong
                                className={`font-mono ${
                                    timeLeft <= 60 && !isSubmitted ? "text-[#cc0000] animate-pulse" : "text-[#000000]"
                                }`}
                            >
                                {formatTimer(timeLeft)}
                            </strong>
                        </span>
                    </>
                }
                leftFooterContent={
                    <button
                        type="button"
                        onClick={handleBackToList}
                        className="px-3.5 py-1.5 bg-white hover:bg-[#f2f4f7] border border-[#b5bec7] text-[12px] font-bold text-[#333333] transition cursor-pointer"
                        dir="rtl"
                    >
                        ← فهرست سوالات
                    </button>
                }
                rightFooterContent={
                    <button
                        type="button"
                        disabled={answeredCount === 0 || isSubmitted}
                        onClick={handleSubmitPart}
                        className={`px-4 py-1.5 text-[12px] font-bold transition cursor-pointer border ${
                            answeredCount === 0 || isSubmitted
                                ? "bg-[#d8dde3] border-[#c0c6cd] text-[#7a828c] cursor-not-allowed"
                                : "bg-[#337ab7] hover:bg-[#286090] border-[#2e6da4] text-white"
                        }`}
                        dir="rtl"
                    >
                        {isSubmitted
                            ? "پاسخ‌های این بخش ثبت شد"
                            : `ثبت نهایی و بررسی پاسخ‌ها (${answeredCount}/${mcqItems.length})`}
                    </button>
                }
            >
                {/* Mobile Sticky Switcher: Passage vs Questions (md:hidden) */}
                <div dir="ltr" className="md:hidden sticky top-0 z-20 grid grid-cols-2 bg-[#e8edf2] border-b border-[#c6cbd1] font-en text-xs font-bold">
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
                                ? "bg-[#eef5f8] text-[#0d5692] border-b-2 border-[#0d5692]"
                                : "text-[#53565a] hover:bg-white/50"
                        }`}
                    >
                        ❓ Questions ({answeredCount}/{mcqItems.length})
                    </button>
                </div>

                <div
                    dir="ltr"
                    className="grid grid-cols-1 md:grid-cols-2 min-h-[560px] md:h-[650px]"
                >
                    {/* Left Column: Passage & Informational Diagram Table */}
                    <div className={`${mobileReadingTab === "passage" ? "flex" : "hidden"} md:flex p-5 flex-col justify-between overflow-y-auto bg-[#f7f7f7] border-b md:border-b-0 md:border-r border-[#d9dee3]`}>
                        <div className="space-y-4">
                            <div className="flex items-center justify-between border-b border-[#e0e4e8] pb-2.5" dir="ltr">
                                <ParagonInstructionHeader>
                                    {taskNum === "1"
                                        ? "Read the following message."
                                        : taskNum === "2"
                                        ? "Read the following diagram."
                                        : taskNum === "3"
                                        ? "Read the following passage."
                                        : "Read the following article from a website."}
                                </ParagonInstructionHeader>
                                <span className="text-[11px] text-[#666666] font-mono shrink-0 ml-2">
                                    #{currentIndex + 1}/{questions.length}
                                </span>
                            </div>

                        {(currentQ?.content?.image_url || currentQ?.metadata?.image_url) && (
                            <div className="w-full flex flex-col items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 p-3 shadow-xs">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={currentQ?.content?.image_url || currentQ?.metadata?.image_url}
                                    alt={currentQ?.title || "Reading Diagram"}
                                    onClick={() => setZoomImageUrl(currentQ?.content?.image_url || currentQ?.metadata?.image_url || null)}
                                    onError={(e) => { e.currentTarget.style.display = "none"; }}
                                    className="w-full h-auto object-contain rounded-lg cursor-zoom-in transition hover:opacity-95"
                                />
                                <span className="mt-2 text-[11px] text-slate-400 font-medium">
                                    🔍 Click diagram to enlarge (بزرگ‌نمایی جدول/دیاگرام)
                                </span>
                            </div>
                        )}

                        {/* Official Part 2 Diagram / Schedule Table */}
                        {diagramTable && Array.isArray(diagramTable.headers) && Array.isArray(diagramTable.rows) && (
                            <div className="rounded-xl border-2 border-amber-200 dark:border-amber-800/70 overflow-hidden bg-amber-50/30 dark:bg-slate-950/50 shadow-xs" dir="ltr">
                                <div className="bg-amber-100/80 dark:bg-amber-950/70 px-3.5 py-2 text-xs font-black text-amber-900 dark:text-amber-200 uppercase tracking-wider border-b border-amber-200 dark:border-amber-800">
                                    📊 Official Informational Diagram / Schedule
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left border-collapse text-xs">
                                        <thead>
                                            <tr className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100">
                                                {diagramTable.headers.map((h, hIdx) => (
                                                    <th
                                                        key={hIdx}
                                                        className="p-2.5 font-bold border-b border-r last:border-r-0 border-slate-200 dark:border-slate-700"
                                                    >
                                                        {h}
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {diagramTable.rows.map((row, rIdx) => (
                                                <tr
                                                    key={rIdx}
                                                    className="even:bg-slate-50/70 dark:even:bg-slate-900/50 hover:bg-amber-50/50 dark:hover:bg-amber-950/20"
                                                >
                                                    {row.map((cell, cIdx) => (
                                                        <td
                                                            key={cIdx}
                                                            className="p-2.5 border-b border-r last:border-r-0 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 font-medium"
                                                        >
                                                            {cell}
                                                        </td>
                                                    ))}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {currentQ?.content?.passage_text && !(taskNum === "2" && (currentQ?.content?.image_url || currentQ?.metadata?.image_url)) && (
                            <div
                                data-selectable-study-text="true"
                                data-study-unlocked={isSubmitted ? "true" : undefined}
                                className="text-[15px] sm:text-[15.5px] text-[#3d4145] leading-[1.85] font-en space-y-3.5"
                                dir="ltr"
                            >
                                {formatReadingPassage(currentQ.content.passage_text, parseInt(taskNum, 10) || 1)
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

                        {!diagramTable && !inlineClozeText && currentQ?.content?.document_2 && (
                            <div
                                data-selectable-study-text="true"
                                data-study-unlocked={isSubmitted ? "true" : undefined}
                                className="text-[15px] sm:text-[15.5px] text-slate-800 dark:text-slate-100 leading-[1.85] font-en bg-amber-50/40 dark:bg-slate-800/60 p-4 rounded-xl border border-amber-200 dark:border-slate-700 space-y-3.5"
                                dir="ltr"
                            >
                                {formatReadingPassage(currentQ.content.document_2, parseInt(taskNum, 10) || 1)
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
                </div>

                {/* Right Column: Multi-Question List & Options */}
                <div className={`${mobileReadingTab === "questions" ? "flex" : "hidden"} md:flex p-5 flex-col justify-between overflow-y-auto bg-[#eef5f8]`}>
                    <div className="space-y-4">
                        <ParagonInstructionHeader className="border-b border-[#d5e0e8] pb-2.5">
                            {taskNum === "3"
                                ? "Decide which paragraph, A to D, has the information given in each statement below. Select E if the information is not given in any of the paragraphs."
                                : taskNum === "2"
                                ? "Read the following email message about the diagram on the left. Complete the email by filling in the blanks. Select the best choice for each blank from the drop-down menu."
                                : taskNum === "4"
                                ? "Using the drop-down menu, choose the best option according to the information given on the website."
                                : "Using the drop-down menu, choose the best option according to the information given in the message."}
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
                                        پاسخ‌های صحیح با رنگ سبز و تحلیل فارسی هر سوال در زیر آن نمایش داده شده است.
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

                        {/* Official CELPIP Part 2 (Q1-5) inline cloze precedes Q6-8 */}
                        {inlineClozeText && taskNum === "2" && (() => {
                            const clozeItemsList = mcqItems.filter((it) => clozeBlankNums.has(it.number));
                            const areClozeRevealed =
                                isSubmitted ||
                                (!isSimulation &&
                                    clozeItemsList.length > 0 &&
                                    clozeItemsList.every((it) => Boolean(revealedItems[it.id])));
                            return (
                                <div
                                    data-selectable-study-text="true"
                                    data-study-unlocked={isSubmitted ? "true" : undefined}
                                    className="border border-[#8f9ea8] rounded-[2px] p-4 bg-white space-y-3"
                                >
                                    {!isSimulation && !isSubmitted && clozeItemsList.length > 0 && (
                                        <div className="flex items-center justify-end border-b border-[#e5ecf0] pb-2" dir="rtl">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const nextVal = !areClozeRevealed;
                                                    setRevealedItems((prev) => {
                                                        const copy = { ...prev };
                                                        clozeItemsList.forEach((it) => {
                                                            copy[it.id] = nextVal;
                                                        });
                                                        return copy;
                                                    });
                                                }}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#f4f9fd] border border-[#b5bec7] text-[#1d557e] text-[11px] font-bold hover:bg-emerald-50 transition cursor-pointer"
                                            >
                                                <Eye className="w-3 h-3" />
                                                <span>
                                                    {areClozeRevealed
                                                        ? "مخفی کردن کلید جاهای خالی ایمیل"
                                                        : "نمایش پاسخ جاهای خالی ایمیل (۱ تا ۵)"}
                                                </span>
                                            </button>
                                        </div>
                                    )}
                                    <CelpipClozeText
                                        paragon
                                        text={inlineClozeText}
                                        itemsByNumber={clozeItemsByNumber}
                                        selectedAnswers={selectedAnswers}
                                        disabled={isSubmitted}
                                        isRevealed={isSubmitted}
                                        revealedItemsMap={!isSimulation ? revealedItems : undefined}
                                        onSelect={handleSelectOption}
                                    />
                                    {areClozeRevealed && clozeItemsList.length > 0 && (
                                        <div dir="rtl" className="pt-2.5 border-t border-emerald-200 space-y-1.5 text-xs">
                                            {clozeItemsList.map((it) => (
                                                <div key={it.id} className="p-2 bg-emerald-50/60 border border-emerald-200">
                                                    <span className="font-bold text-emerald-900">
                                                        جای خالی {it.number} ({["A", "B", "C", "D"][it.correctIndex] || "A"} —{" "}
                                                        <span dir="ltr" className="font-en">{it.options[it.correctIndex]}</span>):
                                                    </span>{" "}
                                                    <span className="text-[#333]">{it.explanationFa}</span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })()}

                        {inlineClozeText && taskNum === "2" && standaloneItems.length > 0 && (
                            <ParagonInstructionHeader className="pt-2 border-t border-[#d5e0e8]">
                                Using the drop-down menu, choose the best option.
                            </ParagonInstructionHeader>
                        )}

                        {standaloneItems.length > 0 && (
                        <div
                            data-selectable-study-text="true"
                            data-study-unlocked={isSubmitted ? "true" : undefined}
                            className="border border-[#8f9ea8] rounded-[2px] p-4 bg-[#eef5f8] space-y-3.5"
                        >
                        {standaloneItems.map((item) => {
                            const userChoiceIdx = selectedAnswers[item.id];
                            const isItemRevealed = isSubmitted || (!isSimulation && Boolean(revealedItems[item.id]));
                            const optionLetters = ["A", "B", "C", "D", "E"];
                            const isPart3 = taskNum === "3";

                            return (
                                <div key={item.id} className="space-y-1.5">
                                    <div className="flex items-start justify-between gap-2" dir="ltr">
                                        {isPart3 ? (
                                            <div className="text-[14px] leading-7 text-[#222222] font-en flex items-start gap-2 flex-1">
                                                <CelpipInlineDropdown
                                                    compact
                                                    paragon
                                                    value={userChoiceIdx}
                                                    options={item.options}
                                                    disabled={isSubmitted}
                                                    isRevealed={isItemRevealed}
                                                    correctIndex={item.correctIndex}
                                                    onChange={(optIdx) => handleSelectOption(item.id, optIdx)}
                                                    placeholder=""
                                                    className="shrink-0 mt-0.5"
                                                />
                                                <span>
                                                    - {item.number}. {item.stem}
                                                </span>
                                            </div>
                                        ) : (
                                            <div className="text-[13.5px] leading-7 text-[#3d4145] font-en grid grid-cols-[auto_1fr] items-baseline gap-x-1.5 flex-1">
                                                <span className="font-semibold text-[#222222] whitespace-nowrap">{item.number}.</span>
                                                <span>
                                                    {item.stem}{" "}
                                                    <span className="inline-block align-middle">
                                                        <CelpipInlineDropdown
                                                            paragon
                                                            value={userChoiceIdx}
                                                            options={item.options}
                                                            disabled={isSubmitted}
                                                            isRevealed={isItemRevealed}
                                                            correctIndex={item.correctIndex}
                                                            onChange={(optIdx) => handleSelectOption(item.id, optIdx)}
                                                            placeholder=""
                                                        />
                                                    </span>
                                                </span>
                                            </div>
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
                                                className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-[#b5bec7] text-[#1d557e] text-[11px] font-bold hover:bg-emerald-50 transition cursor-pointer mt-1"
                                                dir="rtl"
                                            >
                                                <Eye className="w-3 h-3" />
                                                <span>{isItemRevealed ? "مخفی" : "پاسخ"}</span>
                                            </button>
                                        )}
                                    </div>

                                    {isItemRevealed && (
                                        <div
                                            dir="rtl"
                                            className="p-2.5 bg-white border border-emerald-300 space-y-0.5 text-xs"
                                        >
                                            <div className="flex items-center gap-2">
                                                <span className="font-bold text-emerald-800">
                                                    پاسخ صحیح: گزینه {optionLetters[item.correctIndex] || "A"}
                                                </span>
                                            </div>
                                            <p className="text-[#444] leading-relaxed">
                                                {item.explanationFa}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                        </div>
                        )}

                        {/* Official CELPIP Part 1 (Q7-11) & Part 4 (Q6-10) inline reply/comment drop-downs */}
                        {inlineClozeText && taskNum !== "2" && (() => {
                            const clozeItemsList = mcqItems.filter((it) => clozeBlankNums.has(it.number));
                            const areClozeRevealed =
                                isSubmitted ||
                                (!isSimulation &&
                                    clozeItemsList.length > 0 &&
                                    clozeItemsList.every((it) => Boolean(revealedItems[it.id])));
                            return (
                                <div className="space-y-3 pt-2 border-t border-[#d5e0e8]">
                                    <ParagonInstructionHeader>
                                        {taskNum === "4"
                                            ? "The following is a comment by a visitor to the website page. Complete the comment by choosing the best option to fill in each blank."
                                            : "Here is a response to the message. Complete the response by filling in the blanks. Select the best choice for each blank from the drop-down menu."}
                                    </ParagonInstructionHeader>
                                    <div
                                    data-selectable-study-text="true"
                                    data-study-unlocked={isSubmitted ? "true" : undefined}
                                    className="border border-[#8f9ea8] rounded-[2px] p-4 bg-white space-y-3"
                                >
                                        {!isSimulation && !isSubmitted && clozeItemsList.length > 0 && (
                                            <div className="flex items-center justify-end border-b border-[#e5ecf0] pb-2" dir="rtl">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const nextVal = !areClozeRevealed;
                                                        setRevealedItems((prev) => {
                                                            const copy = { ...prev };
                                                            clozeItemsList.forEach((it) => {
                                                                copy[it.id] = nextVal;
                                                            });
                                                            return copy;
                                                        });
                                                    }}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#f4f9fd] border border-[#b5bec7] text-[#1d557e] text-[11px] font-bold hover:bg-emerald-50 transition cursor-pointer"
                                                >
                                                    <Eye className="w-3 h-3" />
                                                    <span>
                                                        {areClozeRevealed
                                                            ? "مخفی کردن کلید جاهای خالی"
                                                            : "نمایش پاسخ جاهای خالی متن"}
                                                    </span>
                                                </button>
                                            </div>
                                        )}
                                        <CelpipClozeText
                                            paragon
                                            text={inlineClozeText}
                                            itemsByNumber={clozeItemsByNumber}
                                            selectedAnswers={selectedAnswers}
                                            disabled={isSubmitted}
                                            isRevealed={isSubmitted}
                                            revealedItemsMap={!isSimulation ? revealedItems : undefined}
                                            onSelect={handleSelectOption}
                                        />
                                    </div>
                                </div>
                            );
                        })()}
                    </div>
                </div>
                </div>
            </ParagonExamFrame>
            
            {/* Image Lightbox Modal */}
            {zoomImageUrl && (
                <div
                    onClick={() => setZoomImageUrl(null)}
                    className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 cursor-zoom-out"
                >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={zoomImageUrl}
                        alt="Full size reading diagram"
                        onError={(e) => { e.currentTarget.style.display = "none"; }}
                        className="max-h-[90vh] max-w-[92vw] object-contain rounded-xl shadow-2xl border border-white/15"
                    />
                </div>
            )}
        </div>
    );
}

export default function CelpipReadingTaskPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading Reading Task...</div>}>
            <CelpipReadingContent />
        </Suspense>
    );
}

