"use client";

import React, { useState, useEffect, Suspense, useMemo } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Check, X, Clock, Eye, RotateCcw } from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import { useIsOfficialSimulator } from "@/hooks/useIsOfficialSimulator";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { recordLocalQuestionAttempt } from "@/lib/submissionsRepo";
import { loadQuestionsByTask, type ExamQuestion } from "@/lib/questionsRepo";
import { resolveCelpipTaskParam } from "@/lib/celpipRouteHelper";
import { CelpipInlineDropdown, CelpipClozeText, type CelpipClozeItemRef } from "@/components/celpip/CelpipInlineDropdown";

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

function resolveCorrectOptionIndex(options: string[], correctRaw: string | string[] | undefined): number {
    const rawStr = Array.isArray(correctRaw) ? correctRaw[0] : correctRaw;
    if (!rawStr) return 0;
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
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);

    // Multi-question selection state: map of item.id -> optionIndex
    const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
    // Practice Mode per-item reveal state
    const [revealedItems, setRevealedItems] = useState<Record<string, boolean>>({});
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [timeLeft, setTimeLeft] = useState<number>(taskMeta.defaultSeconds);
    const [isTimerPaused, setIsTimerPaused] = useState(false);
    const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

    const resetQuestionState = (q?: ExamQuestion) => {
        setSelectedAnswers({});
        setRevealedItems({});
        setIsSubmitted(false);
        setIsTimerPaused(false);
        setTimeLeft(q?.duration_seconds || taskMeta.defaultSeconds);
    };

    useEffect(() => {
        let alive = true;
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
            return rawList.map((item, idx) => {
                const opts = Array.isArray(item.options) && item.options.length > 0 ? item.options : ["A", "B", "C", "D"];
                const rawId = (item as any).id || `q-${idx + 1}`;
                const numMatch = String(rawId).match(/q(\d+)/i);
                return {
                    id: rawId,
                    number: numMatch ? parseInt(numMatch[1], 10) : idx + 1,
                    stem: item.prompt || (item as any).question_stem || `Question ${idx + 1}`,
                    options: opts,
                    correctIndex: resolveCorrectOptionIndex(opts, item.correct_answer),
                    explanationFa: item.explanation_fa || "پاسخ صحیح بر اساس شواهد مستقیم متن انتخاب شده است.",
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
    }, [currentQ]);

    const inlineClozeText = currentQ?.content?.inline_cloze_text || "";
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

    const handleStartPractice = (idx: number, _q: ExamQuestion) => {
        if (!questions[idx]) return;
        setCurrentIndex(idx);
        resetQuestionState(questions[idx]);
        setView("runner");
        try {
            window.history.pushState(null, "", `/practice/celpip/reading/${taskNum}?q=${idx}&mode=${modeParamValue}`);
        } catch {}
    };

    const handleBackToList = () => {
        setView("catalog");
        if (typeof window !== "undefined") {
            try {
                window.history.pushState(null, "", `/practice/celpip/reading/${taskNum}?mode=${modeParamValue}`);
            } catch {}
            window.dispatchEvent(new CustomEvent("practice-submission-created"));
        }
    };

    const handleSelectIndex = (idx: number) => {
        if (!questions[idx]) return;
        setCurrentIndex(idx);
        resetQuestionState(questions[idx]);
        try {
            window.history.replaceState(null, "", `/practice/celpip/reading/${taskNum}?q=${idx}&mode=${modeParamValue}`);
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
                                ? "تایمر رسمی بخش غیرقابل توقف • نمایش صفحه دو ستونی (متن در چپ، سوالات در راست) • قفل بودن پاسخنامه تا ثبت نهایی کل بخش"
                                : "امکان توقف و ریست تایمر • قابلیت مشاهده پاسخ تشریحی هر سوال به صورت تکی در حین تمرین • امکان تلاش مجدد"}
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
                    backToListHref={`/practice/celpip/reading/${taskNum}?mode=${modeParamValue}`}
                    exam="celpip"
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                />
            )}

            {/* Top Official Part Status & Countdown Bar */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div>
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                        CELPIP Reading • {taskMeta.title}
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
                                : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200"
                        }`}
                    >
                        <Clock className="w-4 h-4" />
                        <span>Time Remaining: {formatTimer(timeLeft)}</span>
                    </div>
                </div>
            </div>

            <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-4 min-h-[75dvh]">
                {/* Left Column: Passage & Informational Diagram Table */}
                <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between overflow-y-auto max-h-[82vh] shadow-xs">
                    <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3" dir="ltr">
                            <span className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                                Reading Passage / Reference Material
                            </span>
                            <span className="text-xs text-slate-500 font-mono">
                                Set #{currentIndex + 1} of {questions.length}
                            </span>
                        </div>

                        {(currentQ?.content?.image_url || currentQ?.metadata?.image_url) && (
                            <div className="w-full flex flex-col items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 p-3 shadow-xs">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={currentQ?.content?.image_url || currentQ?.metadata?.image_url}
                                    alt={currentQ?.title || "Reading Diagram"}
                                    onClick={() => setZoomImageUrl(currentQ?.content?.image_url || currentQ?.metadata?.image_url || null)}
                                    className="max-h-[420px] w-auto object-contain rounded-lg cursor-zoom-in transition hover:opacity-95"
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

                        {currentQ?.content?.passage_text && (
                            <div className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed font-sans bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-700 whitespace-pre-line" dir="ltr">
                                {currentQ.content.passage_text}
                            </div>
                        )}

                        {!diagramTable && !inlineClozeText && currentQ?.content?.document_2 && (
                            <div className="text-xs font-mono text-slate-800 dark:text-slate-100 leading-relaxed bg-amber-50/40 dark:bg-slate-800/60 p-4 rounded-xl border border-amber-200 dark:border-slate-700 whitespace-pre-line" dir="ltr">
                                {currentQ.content.document_2}
                            </div>
                        )}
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
                                        پاسخ‌های صحیح با رنگ سبز و تحلیل فارسی هر سوال در زیر آن نمایش داده شده است.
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

                        {/* Official CELPIP Part 2 (Q1-5) inline cloze precedes Q6-8 */}
                        {inlineClozeText && taskNum === "2" && (
                            <div className="p-4 rounded-xl border-2 border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/30 dark:bg-indigo-950/20 space-y-2.5">
                                <div className="flex items-center justify-between text-xs font-bold text-indigo-800 dark:text-indigo-300" dir="rtl">
                                    <span>🔽 تکمیل متن ایمیل با منوهای کشویی (Drop-down Menus):</span>
                                </div>
                                <CelpipClozeText
                                    text={inlineClozeText}
                                    itemsByNumber={clozeItemsByNumber}
                                    selectedAnswers={selectedAnswers}
                                    disabled={isSubmitted}
                                    isRevealed={isSubmitted}
                                    onSelect={handleSelectOption}
                                />
                            </div>
                        )}

                        {standaloneItems.map((item) => {
                            const userChoiceIdx = selectedAnswers[item.id];
                            const isItemRevealed = isSubmitted || (!isSimulation && Boolean(revealedItems[item.id]));
                            const optionLetters = ["A", "B", "C", "D", "E"];
                            const isPart3 = taskNum === "3";

                            return (
                                <div
                                    key={item.id}
                                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 space-y-3"
                                >
                                    <div className="flex items-start justify-between gap-2" dir="ltr">
                                        <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug flex-1">
                                            <span className="inline-block px-2 py-0.5 mr-2 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-xs font-mono">
                                                Q{item.number}
                                            </span>{" "}
                                            {item.stem}
                                        </h3>
                                        {isPart3 && (
                                            <CelpipInlineDropdown
                                                compact
                                                value={userChoiceIdx}
                                                options={item.options}
                                                disabled={isSubmitted}
                                                isRevealed={isItemRevealed}
                                                correctIndex={item.correctIndex}
                                                onChange={(optIdx) => handleSelectOption(item.id, optIdx)}
                                                placeholder="A–E"
                                            />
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

                                    {!isPart3 && (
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

                        {/* Official CELPIP Part 1 (Q7-11) & Part 4 (Q6-10) inline reply/comment drop-downs */}
                        {inlineClozeText && taskNum !== "2" && (
                            <div className="p-4 rounded-xl border-2 border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/30 dark:bg-indigo-950/20 space-y-2.5">
                                <div className="flex items-center justify-between text-xs font-bold text-indigo-800 dark:text-indigo-300" dir="rtl">
                                    <span>🔽 تکمیل پاسخ / نظر با منوهای کشویی داخل متن (Drop-down Menus):</span>
                                </div>
                                <CelpipClozeText
                                    text={inlineClozeText}
                                    itemsByNumber={clozeItemsByNumber}
                                    selectedAnswers={selectedAnswers}
                                    disabled={isSubmitted}
                                    isRevealed={isSubmitted}
                                    onSelect={handleSelectOption}
                                />
                            </div>
                        )}
                    </div>

                    <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                        <button
                            type="button"
                            onClick={handleBackToList}
                            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                        >
                            ← فهرست سوالات
                        </button>
                        <button
                            type="button"
                            disabled={answeredCount === 0 || isSubmitted}
                            onClick={handleSubmitPart}
                            className={`px-5 py-2.5 rounded-xl font-bold text-xs transition cursor-pointer ${
                                answeredCount === 0 || isSubmitted
                                    ? "bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed"
                                    : "bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/20"
                            }`}
                        >
                            {isSubmitted
                                ? "پاسخ‌های این بخش ثبت شد"
                                : `ثبت نهایی و بررسی پاسخ‌ها (${answeredCount}/${mcqItems.length})`}
                        </button>
                    </div>
                </div>
            </div>

            {questions.length > 1 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    backToListHref={`/practice/celpip/reading/${taskNum}?mode=${modeParamValue}`}
                    exam="celpip"
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                    position="bottom"
                />
            )}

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

