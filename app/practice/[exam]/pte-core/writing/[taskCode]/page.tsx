"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { CheckCircle, AlertCircle, ShieldAlert } from "lucide-react";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import GhostWritingEditor from "@/components/practice/GhostWritingEditor";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import {
    loadQuestionsByTask,
    canonicalTaskCode,
    findTask,
    type ExamQuestion,
} from "@/lib/questionsRepo";

const PTE_WRITING_METAS: Record<string, { title: string; faTitle: string; duration: string; desc: string }> = {
    summarize_written_text: {
        title: "Summarize Written Text",
        faTitle: "خلاصه‌سازی متن نوشتاری در یک جمله",
        duration: "10 mins • 25–50 words (Single Sentence)",
        desc: "Read a short text passage and write a concise single-sentence summary retaining all key points.",
    },
    write_email: {
        title: "Write Email",
        faTitle: "نگارش ایمیل اداری یا کاری",
        duration: "9 mins • 80–120 words",
        desc: "Read the situation prompt and write a professional email addressing all specified requirements.",
    },
};

function PteCoreWritingContent() {
    const params = useParams();
    const searchParams = useSearchParams();
    const taskCode = (params?.taskCode as string) || "write_email";
    const canonical = canonicalTaskCode(taskCode, "pte", "writing");
    const taskDef = findTask(canonical) || findTask(taskCode);
    const isEmail = canonical === "we" || taskCode === "write_email";
    const taskMeta = PTE_WRITING_METAS[taskCode] || {
        title: isEmail ? "Write Email" : "Summarize Written Text",
        faTitle: isEmail ? "نگارش ایمیل" : "خلاصه‌سازی متن",
        duration: isEmail ? "9 mins • 80–120 words" : "10 mins • 25–50 words",
        desc: "Complete this PTE Core writing task according to Pearson specifications.",
    };

    const initialQParam = searchParams.get("q");
    const [view, setView] = useState<"catalog" | "runner">(initialQParam !== null ? "runner" : "catalog");
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);
    const [text, setText] = useState("");

    useEffect(() => {
        let alive = true;
        setIsLoading(true);
        loadQuestionsByTask("pte", "writing", taskCode).then((items) => {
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
    }, [taskCode, initialQParam]);

    // Bug 2 Fix: Scroll window to top on mount or question switch
    useEffect(() => {
        if (view === "runner" && typeof window !== "undefined") {
            window.scrollTo({ top: 0, behavior: "instant" });
        }
    }, [view, currentIndex]);

    const handleStartPractice = (idx: number, _q: ExamQuestion) => {
        if (!questions[idx]) return;
        setCurrentIndex(idx);
        setText("");
        setView("runner");
        try {
            window.history.pushState(null, "", `${window.location.pathname}?q=${idx}`);
        } catch {}
    };

    const handleBackToList = () => {
        setView("catalog");
        try {
            window.history.pushState(null, "", window.location.pathname);
        } catch {}
    };

    const handleSelectIndex = (idx: number) => {
        if (!questions[idx]) return;
        setCurrentIndex(idx);
        setText("");
        try {
            window.history.replaceState(null, "", `${window.location.pathname}?q=${idx}`);
        } catch {}
    };

    const currentQ = questions[currentIndex];
    const wordCount = text.trim() ? text.trim().split(/\s+/).filter(Boolean).length : 0;

    const minLimit = currentQ?.min_words ?? (isEmail ? 80 : 5);
    const maxLimit = currentQ?.max_words ?? (isEmail ? 120 : 75);
    const isOptimal = wordCount >= minLimit && wordCount <= maxLimit;
    const isUnder = wordCount < minLimit;
    const isOver = wordCount > maxLimit;

    const situationText =
        currentQ?.content?.prompt_text ||
        "You are organizing a team-building dinner for your department next Friday. Write an email to your colleagues:";
    const passageText =
        currentQ?.content?.passage_text ||
        "Urbanization has accelerated over the past five decades, causing unprecedented shifts in rural demographics and agricultural productivity worldwide. While metropolises attract young professionals with enhanced economic opportunities, the consequent depletion of the agricultural workforce poses substantial challenges for sustained global food security and requires strategic technological intervention.";
    const emailBullets = currentQ?.content?.email_bullets || [
        "Give details of the dinner time and venue.",
        "Explain the purpose of the team-building event.",
        "Ask colleagues to confirm their attendance and dietary requirements.",
    ];

    // If Catalog View: Render Question Catalog
    if (view === "catalog") {
        return (
            <TaskQuestionCatalog
                exam="pte-core"
                skill="writing"
                taskId={taskCode}
                taskTitle={taskMeta.title}
                taskTitleFa={taskMeta.faTitle}
                taskBadge="PTE Core™ Writing"
                taskBadgeFa="نگارش پیرسون کور"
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
        <div className="flex-1 flex flex-col gap-4 max-w-5xl w-full mx-auto px-4 py-4">
            {/* Question Navigator Carousel with Back to List Button */}
            {questions.length > 0 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    backToListHref={`/practice/pte-core/writing/${taskCode}`}
                    exam="pte-core"
                    isPrediction={currentQ?.is_prediction}
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                />
            )}

            {/* کادر دستورالعمل پیرسون */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-xs leading-relaxed text-slate-700 dark:text-slate-200 shadow-xs">
                <span className="font-bold text-[var(--theme-primary)] dark:text-[var(--theme-accent)]">PTE Core Instructions: </span>
                {isEmail
                    ? "Read the description of a situation below. Write an email addressing the three points provided. You have 9 minutes. You should write at least 80 words but no more than 120 words."
                    : "Read the passage below and summarize it using one sentence. You have 10 minutes to finish your work. Your response will be judged on the quality of your writing and how well your response presents the key points in the passage."}
            </div>

            {/* محیط آزمون نوشتن پیرسون */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col space-y-6 shadow-xs">
                {/* صورت سوال یا متن خواندن */}
                <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 font-sans text-sm leading-relaxed text-slate-800 dark:text-slate-100" dir="ltr">
                    {isEmail ? (
                        <div className="space-y-3">
                            <p className="font-semibold text-slate-900 dark:text-white">{situationText}</p>
                            <ul className="list-disc list-inside space-y-1 text-slate-700 dark:text-slate-200">
                                {emailBullets.map((b, i) => (
                                    <li key={i}>{b}</li>
                                ))}
                            </ul>
                        </div>
                    ) : (
                        <p className="font-serif leading-loose">{passageText}</p>
                    )}
                </div>

                {/* ادیتور تایپ پاسخ و شابلون‌زنی */}
                <div className="flex flex-col space-y-3">
                    <GhostWritingEditor
                        value={text}
                        onChange={setText}
                        exam="pte-core"
                        taskId={taskCode}
                        taskTitle={taskMeta.title}
                        question={currentQ}
                        sampleAnswer={currentQ?.content?.sample_answer}
                        minWords={minLimit}
                        maxWords={maxLimit}
                        placeholder="Type your PTE Core response here..."
                    />

                    <div className="flex items-center justify-between pt-2 text-xs">
                        <span className="text-slate-400">
                            {isEmail ? "Ensure all 3 bullet points are thoroughly addressed." : "Ensure your summary is strictly ONE complete sentence."}
                        </span>
                        <button
                            type="button"
                            onClick={() => {
                                if (currentQ?.id) markQuestionAsSolved(currentQ.id);
                                alert("Response submitted for review!");
                            }}
                            className="bg-[var(--theme-primary)] hover:opacity-90 text-white px-5 py-2 rounded-xl font-bold transition cursor-pointer"
                        >
                            Submit Response
                        </button>
                    </div>
                </div>
            </div>

            {/* Bottom Question Navigator */}
            {questions.length > 1 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    backToListHref={`/practice/pte-core/writing/${taskCode}`}
                    exam="pte-core"
                    isPrediction={currentQ?.is_prediction}
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                    position="bottom"
                />
            )}
        </div>
    );
}

export default function PteCoreWritingTaskPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading Writing Task...</div>}>
            <PteCoreWritingContent />
        </Suspense>
    );
}
