"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { BookOpen, CheckCircle, HelpCircle, ArrowRight, Check, X } from "lucide-react";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { loadQuestionsByTask, type ExamQuestion } from "@/lib/questionsRepo";

const CELPIP_READING_METAS: Record<string, { title: string; faTitle: string; duration: string; desc: string }> = {
    "1": {
        title: "Part 1: Reading Correspondence",
        faTitle: "بخش ۱: درک نامه‌ها و پیام‌های اداری",
        duration: "11 mins • 11 questions",
        desc: "Read a letter or email scenario and answer reading comprehension questions regarding facts and implied intents.",
    },
    "2": {
        title: "Part 2: Reading to Apply a Diagram",
        faTitle: "بخش ۲: درک و تطبیق اطلاعات نمودار یا جدول",
        duration: "9 mins • 8 questions",
        desc: "Examine an informational diagram, schedule, or chart alongside an email and answer contextual application questions.",
    },
    "3": {
        title: "Part 3: Reading for Information",
        faTitle: "بخش ۳: درک اطلاعات و جزییات متنی",
        duration: "10 mins • 9 questions",
        desc: "Read a multi-paragraph article and match statements with the specific paragraphs containing that information.",
    },
    "4": {
        title: "Part 4: Reading for Viewpoints",
        faTitle: "بخش ۴: تحلیل دیدگاه‌ها و مواضع مختلف",
        duration: "13 mins • 10 questions",
        desc: "Read an opinion editorial or community forum debate and answer questions about differing perspectives and arguments.",
    },
};

function CelpipReadingContent() {
    const params = useParams();
    const searchParams = useSearchParams();
    const rawTaskId = (params?.taskId as string) || "1";
    const taskNum = rawTaskId.replace(/\D/g, "") || "1";
    const taskMeta = CELPIP_READING_METAS[taskNum] || {
        title: `Reading Part ${taskNum}`,
        faTitle: `بخش ${taskNum} درک مطلب`,
        duration: "10 mins",
        desc: "Read the source material carefully and answer all questions.",
    };

    const initialQParam = searchParams.get("q");
    const [view, setView] = useState<"catalog" | "runner">(initialQParam !== null ? "runner" : "catalog");
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);
    const [selectedOption, setSelectedOption] = useState<"A" | "B" | "C" | "D" | null>(null);
    const [isSubmitted, setIsSubmitted] = useState(false);

    useEffect(() => {
        let alive = true;
        setIsLoading(true);
        loadQuestionsByTask("celpip", "reading", rawTaskId).then((items) => {
            if (alive) {
                setQuestions(items);
                setIsLoading(false);
                if (items.length > 0) {
                    const startIdx = initialQParam !== null ? Math.min(Number(initialQParam) || 0, items.length - 1) : 0;
                    setCurrentIndex(startIdx);
                }
            }
        });
        return () => {
            alive = false;
        };
    }, [rawTaskId, initialQParam]);

    useEffect(() => {
        if (view === "runner" && typeof window !== "undefined") {
            window.scrollTo({ top: 0, behavior: "instant" });
        }
    }, [view, currentIndex]);

    const handleStartPractice = (idx: number, _q: ExamQuestion) => {
        if (!questions[idx]) return;
        setCurrentIndex(idx);
        setIsSubmitted(false);
        setSelectedOption(null);
        setView("runner");
        try {
            window.history.pushState(null, "", `${window.location.pathname}?q=${idx}`);
        } catch {}
    };

    const handleBackToList = () => {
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
        setCurrentIndex(idx);
        setIsSubmitted(false);
        setSelectedOption(null);
        try {
            window.history.replaceState(null, "", `${window.location.pathname}?q=${idx}`);
        } catch {}
    };

    const currentQ = questions[currentIndex];
    const rawOptions = (currentQ?.content?.options || ["A", "B", "C", "D"]) as string[];
    const optionKeys: ("A" | "B" | "C" | "D")[] = ["A", "B", "C", "D"];
    const options = optionKeys.map((k, i) => ({
        key: k,
        text: rawOptions[i] || `Option ${k}`,
    }));
    const correctAnswer = (currentQ?.content?.correct_answer || "B") as "A" | "B" | "C" | "D";
    const explanation = currentQ?.content?.explanation_fa || "پاسخ صحیح بر اساس متن رسمی انتخاب شده است.";

    const handleSelect = (key: "A" | "B" | "C" | "D") => {
        if (!isSubmitted) {
            setSelectedOption(key);
        }
    };

    const handleSubmit = () => {
        if (!selectedOption || isSubmitted) return;
        setIsSubmitted(true);
        if (currentQ?.id) {
            markQuestionAsSolved(currentQ.id);
            if (typeof window !== "undefined") {
                window.dispatchEvent(
                    new CustomEvent("practice-submission-created", {
                        detail: { questionId: currentQ.id, exam: "celpip", skill: "reading" },
                    })
                );
            }
        }
    };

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
                backHref="/practice/celpip"
                onStartPractice={handleStartPractice}
            />
        );
    }

    return (
        <div className="flex-1 flex flex-col gap-4 max-w-5xl w-full mx-auto px-4 py-4">
            {questions.length > 0 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    exam="celpip"
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                />
            )}

            <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-4 min-h-[75dvh]">
                {/* Passage Column */}
                <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between overflow-y-auto max-h-[80vh] shadow-xs">
                    <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                            <span className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                                CELPIP Reading Part {taskNum}
                            </span>
                            <span className="text-xs text-slate-500 font-mono">
                                #{currentIndex + 1} of {questions.length}
                            </span>
                        </div>

                        <div className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed font-sans bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-700 whitespace-pre-line" dir="ltr">
                            {currentQ?.content?.passage_text || "Read the passage carefully to answer the question on the right."}
                        </div>
                    </div>
                </div>

                {/* Question & Options Column */}
                <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-xs">
                    <div className="space-y-5">
                        <div className="space-y-2" dir="ltr">
                            <span className="text-xs font-bold text-slate-400 uppercase">Question:</span>
                            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                                {currentQ?.content?.prompt_text || currentQ?.title || "Choose the best option based on the text."}
                            </h2>
                        </div>

                        <div className="space-y-2.5" dir="ltr">
                            {options.map((opt) => {
                                const isSelected = selectedOption === opt.key;
                                const isCorrect = opt.key === correctAnswer;

                                let btnStyle = "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 bg-white dark:bg-slate-800/60";
                                if (isSelected) {
                                    btnStyle = "border-blue-600 bg-blue-50/60 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100 ring-2 ring-blue-500/20";
                                }
                                if (isSubmitted) {
                                    if (isCorrect) {
                                        btnStyle = "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200";
                                    } else if (isSelected && !isCorrect) {
                                        btnStyle = "border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200";
                                    }
                                }

                                return (
                                    <button
                                        key={opt.key}
                                        type="button"
                                        disabled={isSubmitted}
                                        onClick={() => handleSelect(opt.key)}
                                        className={`w-full p-4 rounded-xl border text-left transition flex items-start gap-3 cursor-pointer ${btnStyle}`}
                                    >
                                        <span className={`w-7 h-7 rounded-lg font-bold text-xs flex items-center justify-center shrink-0 border ${
                                            isSelected ? "bg-blue-600 text-white border-blue-600" : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600"
                                        }`}>
                                            {opt.key}
                                        </span>
                                        <span className="text-xs sm:text-sm leading-relaxed flex-1 mt-0.5">{opt.text}</span>
                                        {isSubmitted && isCorrect && <Check className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />}
                                        {isSubmitted && isSelected && !isCorrect && <X className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />}
                                    </button>
                                );
                            })}
                        </div>

                        {isSubmitted && (
                            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 animate-in fade-in" dir="rtl">
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-slate-900 dark:text-white">پاسخ صحیح:</span>
                                    <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 text-xs font-mono font-bold">
                                        گزینه {correctAnswer}
                                    </span>
                                </div>
                                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-sans">{explanation}</p>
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
                            disabled={!selectedOption || isSubmitted}
                            onClick={handleSubmit}
                            className={`px-5 py-2.5 rounded-xl font-bold text-xs transition cursor-pointer ${
                                !selectedOption || isSubmitted
                                    ? "bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed"
                                    : "bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/20"
                            }`}
                        >
                            {isSubmitted ? "پاسخ ثبت شد" : "تأیید و بررسی پاسخ"}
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

export default function CelpipReadingTaskPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading Reading Task...</div>}>
            <CelpipReadingContent />
        </Suspense>
    );
}

