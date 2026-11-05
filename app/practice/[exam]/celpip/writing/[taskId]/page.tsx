"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { AlertCircle, HelpCircle, CheckCircle, ShieldAlert, Sparkles, Loader2 } from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import WritingFeedbackCard from "@/components/practice/WritingFeedbackCard";
import GhostWritingEditor from "@/components/practice/GhostWritingEditor";
import { QuotaExceededModal } from "@/components/practice/QuotaExceededModal";
import type { WritingEvaluationResponse } from "@/app/api/ai/evaluate-writing/route";
import { useAIQuota } from "@/hooks/useAIQuota";
import { getSupabaseClient } from "@/lib/supabase";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import {
    loadQuestionsByTask,
    findTask,
    canonicalTaskCode,
    type ExamQuestion,
} from "@/lib/questionsRepo";

const CELPIP_WRITING_METAS: Record<string, { title: string; faTitle: string; duration: string; desc: string }> = {
    "1": {
        title: "Writing an Email",
        faTitle: "نگارش ایمیل رسمی / نیمه‌رسمی",
        duration: "27 mins • 150–200 words",
        desc: "Write an email to an organization, manager, or service provider covering all bullet points clearly.",
    },
    "2": {
        title: "Responding to Survey Questions",
        faTitle: "پاسخ به سوالات نظرسنجی و توجیه انتخاب",
        duration: "26 mins • 150–200 words",
        desc: "Choose between Option A and Option B in a workplace or civic survey and provide persuasive arguments.",
    },
};

function CelpipWritingContent() {
    const params = useParams();
    const searchParams = useSearchParams();
    const rawTaskId = (params?.taskId as string) || "1";
    const canonical = canonicalTaskCode(rawTaskId, "celpip", "writing");
    const taskDef = findTask(canonical) || findTask(rawTaskId);
    const taskNum = rawTaskId.replace(/\D/g, "") || "1";
    const isSurvey = canonical === "celpip_w2" || rawTaskId === "2";
    const taskMeta = CELPIP_WRITING_METAS[taskNum] || {
        title: isSurvey ? "Responding to Survey Questions" : "Writing an Email",
        faTitle: isSurvey ? "پاسخ به سوالات نظرسنجی" : "نگارش ایمیل",
        duration: "26 mins • 150–200 words",
        desc: "Complete this CELPIP writing prompt following standard length and timing constraints.",
    };

    const initialQParam = searchParams.get("q");
    const [view, setView] = useState<"catalog" | "runner">(initialQParam !== null ? "runner" : "catalog");
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);
    const [text, setText] = useState("");
    const [selectedOption, setSelectedOption] = useState<"A" | "B">("A");

    const [isEvaluating, setIsEvaluating] = useState(false);
    const [evaluationResult, setEvaluationResult] = useState<WritingEvaluationResponse | null>(null);
    const [evaluationError, setEvaluationError] = useState<string | null>(null);
    const [showQuotaModal, setShowQuotaModal] = useState(false);

    const { quota, isLoading: quotaLoading, isExceeded, refreshQuota } = useAIQuota();
    const { examMode } = usePlatform();
    const isSimulation = examMode === "simulation";

    const resetEvaluationState = () => {
        setEvaluationResult(null);
        setEvaluationError(null);
    };

    useEffect(() => {
        let alive = true;
        setIsLoading(true);
        loadQuestionsByTask("celpip", "writing", rawTaskId).then((items) => {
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

    // Bug 2 Fix: Scroll window to top on runner mount or switch
    useEffect(() => {
        if (view === "runner" && typeof window !== "undefined") {
            window.scrollTo({ top: 0, behavior: "instant" });
        }
    }, [view, currentIndex]);

    const handleStartPractice = (idx: number, _q: ExamQuestion) => {
        if (!questions[idx]) return;
        resetEvaluationState();
        setCurrentIndex(idx);
        setText("");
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
        setText("");
        try {
            window.history.replaceState(null, "", `${window.location.pathname}?q=${idx}`);
        } catch {}
    };

    const currentQ = questions[currentIndex];
    const words = text.trim() ? text.trim().split(/\s+/).filter(Boolean) : [];
    const wordCount = words.length;
    const minWords = currentQ?.min_words ?? 150;
    const maxWords = currentQ?.max_words ?? 200;
    const isWithinLimit = wordCount >= minWords && wordCount <= maxWords;
    const isUnderLimit = wordCount < minWords;
    const isOverLimit = wordCount > maxWords;

    const topicText =
        currentQ?.content?.prompt_text ||
        "Your city is deciding how to use an empty plot of land in your downtown area.";

    const handleEvaluate = async () => {
        if (isExceeded) {
            setShowQuotaModal(true);
            return;
        }
        if (!text.trim() || wordCount < 10) {
            setEvaluationError("لطفاً حداقل ۱۰ کلمه بنویسید تا ارزیابی هوشمند انجام شود.");
            return;
        }

        setIsEvaluating(true);
        setEvaluationError(null);

        try {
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
                    // ignore session check error
                }
            }

            const res = await fetch("/api/ai/evaluate-writing", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({
                    exam: "celpip",
                    question_id: currentQ?.id ? String(currentQ.id) : undefined,
                    task_id: rawTaskId,
                    task_type: `CELPIP Writing Task ${taskNum}: ${taskMeta.title}`,
                    prompt_text: topicText,
                    user_response: text,
                    user_id: userId,
                }),
            });

            const data = await res.json();
            if (!res.ok) {
                if (res.status === 429 || data?.error === "quota_exceeded") {
                    setShowQuotaModal(true);
                }
                throw new Error(data?.message || data?.error || "خطا در ارزیابی نگارش");
            }

            setEvaluationResult(data as WritingEvaluationResponse);
            if (currentQ?.id) {
                markQuestionAsSolved(currentQ.id);
                if (typeof window !== "undefined") {
                    window.dispatchEvent(
                        new CustomEvent("practice-submission-created", {
                            detail: { questionId: currentQ.id, exam: "celpip", skill: "writing" },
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

    // If Catalog View: Render Question Catalog
    if (view === "catalog") {
        return (
            <TaskQuestionCatalog
                exam="celpip"
                skill="writing"
                taskId={taskNum}
                taskTitle={`Writing Task ${taskNum}: ${taskMeta.title}`}
                taskTitleFa={taskMeta.faTitle}
                taskBadge={`Writing • Task ${taskNum} of 2`}
                taskBadgeFa={`مهارت نگارش • تسک ${taskNum} از ۲`}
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
        <div className="flex-1 flex flex-col gap-4 max-w-5xl w-full mx-auto px-4 py-4">
            {/* Question Navigator Carousel with Back to List Button */}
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
                {/* ستون چپ: صورت سوال و گزینه‌ها */}
                <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between overflow-y-auto max-h-[80vh] shadow-xs">
                    <div className="space-y-4">
                        <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
                            <span className="text-xs font-bold text-[var(--theme-primary)] uppercase tracking-wider">
                                Writing Task {taskNum} of 2
                            </span>
                            <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
                                {currentQ?.task_title || taskMeta.title}
                            </h2>
                        </div>

                        <div className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700" dir="ltr">
                            <p className="font-semibold text-slate-900 dark:text-white mb-2">Instructions & Prompt:</p>
                            <p className="whitespace-pre-line leading-relaxed">{topicText}</p>
                        </div>

                        {/* بررسی گزینه‌های نظرسنجی تسک ۲ */}
                        {isSurvey && (
                            <div className="space-y-3 pt-2" dir="ltr">
                                <label
                                    className={`block p-3.5 rounded-xl border cursor-pointer transition text-xs sm:text-sm ${
                                        selectedOption === "A"
                                            ? "border-[var(--theme-primary)] bg-[var(--theme-surface)] text-[var(--theme-primary)]"
                                            : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300"
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="survey_option"
                                        checked={selectedOption === "A"}
                                        onChange={() => setSelectedOption("A")}
                                        className="mr-2 text-[var(--theme-primary)] focus:ring-[var(--theme-primary)]"
                                    />
                                    <strong>Option A:</strong> Construction of a new multi-level shopping center and parking plaza.
                                </label>

                                <label
                                    className={`block p-3.5 rounded-xl border cursor-pointer transition text-xs sm:text-sm ${
                                        selectedOption === "B"
                                            ? "border-[var(--theme-primary)] bg-[var(--theme-surface)] text-[var(--theme-primary)]"
                                            : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300"
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="survey_option"
                                        checked={selectedOption === "B"}
                                        onChange={() => setSelectedOption("B")}
                                        className="mr-2 text-[var(--theme-primary)] focus:ring-[var(--theme-primary)]"
                                    />
                                    <strong>Option B:</strong> Development of an open-air public green park and community recreation center.
                                </label>
                            </div>
                        )}
                    </div>

                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                        Target Length: {minWords}–{maxWords} words • Time allocation: ~26 minutes.
                    </div>
                </div>

                {/* ستون راست: ویرایشگر متن و شابلون‌زنی اختصاصی سلپیپ */}
                <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-xs">
                    <div className="flex-1 flex flex-col space-y-3">
                        <GhostWritingEditor
                            value={text}
                            onChange={setText}
                            exam="celpip"
                            taskId={taskNum}
                            taskTitle={currentQ?.task_title || taskMeta.title}
                            question={currentQ}
                            sampleAnswer={currentQ?.content?.sample_answer}
                            minWords={minWords}
                            maxWords={maxWords}
                            isSimulation={isSimulation}
                            placeholder="Type your response here..."
                            onPasteBlock={() => alert("Pasting is disabled in official simulation mode.")}
                        />
                    </div>

                    {evaluationError && (
                        <div className="p-3 my-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2" dir="rtl">
                            <AlertCircle className="w-4 h-4 shrink-0" />
                            <span>{evaluationError}</span>
                        </div>
                    )}

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400">
                        <span className="text-[11px] text-slate-400 font-mono">
                            {quotaLoading ? "بررسی سهمیه…" : `سهمیه امروز: ${quota?.remaining ?? 0}/${quota?.limit ?? 5}`}
                        </span>
                        <button
                            type="button"
                            disabled={isEvaluating || wordCount < 10}
                            onClick={handleEvaluate}
                            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold transition text-xs cursor-pointer shadow-sm ${
                                isEvaluating || wordCount < 10
                                    ? "bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed"
                                    : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20"
                            }`}
                        >
                            {isEvaluating ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    <span>در حال ارزیابی هوشمند…</span>
                                </>
                            ) : (
                                <>
                                    <Sparkles className="w-4 h-4" />
                                    <span>ثبت و تصحیح هوشمند با AI</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>

            {/* AI Evaluation Feedback Card */}
            {evaluationResult && (
                <div className="mt-4">
                    <WritingFeedbackCard evaluation={evaluationResult} userText={text} />
                </div>
            )}

            {/* Bottom Question Navigator */}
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

            {/* Quota Exceeded Modal */}
            <QuotaExceededModal
                isOpen={showQuotaModal}
                onClose={() => setShowQuotaModal(false)}
                quota={quota}
            />
        </div>
    );
}

export default function CelpipWritingTaskPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading Writing Task...</div>}>
            <CelpipWritingContent />
        </Suspense>
    );
}
