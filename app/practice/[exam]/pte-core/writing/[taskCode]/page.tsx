"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { useIsOfficialSimulator } from "@/hooks/useIsOfficialSimulator";
import { usePlatform } from "@/components/PlatformContext";
import { getWritingSpec } from "@/lib/scoring/officialWritingSpecs";
import { ShieldAlert, Sliders, BookOpen } from "lucide-react";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import GhostWritingEditor from "@/components/practice/GhostWritingEditor";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { recordLocalQuestionAttempt } from "@/lib/submissionsRepo";
import { getSupabaseClient } from "@/lib/supabase";
import WritingFeedbackCard from "@/components/practice/WritingFeedbackCard";
import type { WritingEvaluationResponse } from "@/app/api/ai/evaluate-writing/route";
import {
    loadQuestionsByTask,
    canonicalTaskCode,
    findTask,
    type ExamQuestion,
} from "@/lib/questionsRepo";

const PTE_WRITING_METAS: Record<string, { title: string; faTitle: string; duration: string; desc: string }> = {
    summarize_written_text: {
        title: "Summarize Written Text",
        faTitle: "خلاصه‌سازی متن نوشتاری",
        duration: "10 mins • 25–50 words ",
        desc: "Read a short text passage and write a concise summary retaining all key points.",
    },
    write_email: {
        title: "Write Email",
        faTitle: "نگارش ایمیل اداری یا کاری",
        duration: "9 mins • 50–120 words",
        desc: "Read the situation prompt and write a professional email addressing all specified requirements.",
    },
};

function PteCoreWritingContent() {
    const params = useParams();
    const searchParams = useSearchParams();
    const router = useRouter();
    const isSimulation = useIsOfficialSimulator();
    const { setPracticeMode, setExamMode } = usePlatform();
    const taskCode = (params?.taskCode as string) || "write_email";
    const canonical = canonicalTaskCode(taskCode, "pte", "writing");
    const taskDef = findTask(canonical) || findTask(taskCode);
    const isEmail = canonical === "we" || taskCode === "write_email";
    const spec = getWritingSpec("pte-core", isEmail ? "write_email" : "summarize_written_text")!;
    const taskMeta = PTE_WRITING_METAS[taskCode] || {
        title: isEmail ? "Write Email" : "Summarize Written Text",
        faTitle: isEmail ? "نگارش ایمیل" : "خلاصه‌سازی متن",
        duration: isEmail ? "9 mins • 50–120 words" : "10 mins • 25–50 words",
        desc: "Complete this PTE Core writing task according to Pearson specifications.",
    };

    const initialQParam = searchParams.get("q");
    const [view, setView] = useState<"catalog" | "runner">(initialQParam !== null ? "runner" : "catalog");
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);
    const [text, setText] = useState("");
    const [isEvaluating, setIsEvaluating] = useState(false);
    const [evaluation, setEvaluation] = useState<WritingEvaluationResponse | null>(null);
    const [evalError, setEvalError] = useState("");
    const [timerResetKey, setTimerResetKey] = useState(0);
    const [showPracticeHelper, setShowPracticeHelper] = useState(false);

    const urlModeParam = (searchParams.get("mode") || "").trim().toLowerCase();
    const studyMode: "practice" | "exam" | "mock" =
        urlModeParam === "mock"
            ? "mock"
            : isSimulation || urlModeParam === "exam"
            ? "exam"
            : "practice";
    const isExamOrMock = studyMode === "exam" || studyMode === "mock";

    const handleSwitchMode = (targetMode: "practice" | "exam" | "mock") => {
        const nextSimulator = targetMode === "exam" || targetMode === "mock";
        if (nextSimulator) {
            setPracticeMode("simulator");
            setExamMode("simulation");
            setShowPracticeHelper(false);
        } else {
            setPracticeMode("practice");
            setExamMode("practice");
        }
        try {
            localStorage.setItem(
                "celpip_platform_mode",
                nextSimulator ? "simulator" : "practice"
            );
        } catch {}
        const modeStr = targetMode === "mock" ? "mock" : nextSimulator ? "simulator" : "practice";
        router.replace(
            `/practice/pte-core/writing/${taskCode}?q=${currentIndex}&mode=${modeStr}`,
            { scroll: false }
        );
    };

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
        setEvaluation(null);
        setEvalError("");
        setView("runner");
        const modeStr = isSimulation ? "simulator" : "practice";
        try {
            window.history.pushState(null, "", `${window.location.pathname}?q=${idx}&mode=${modeStr}`);
        } catch {}
    };

    const handleBackToList = () => {
        setView("catalog");
        const modeStr = isSimulation ? "simulator" : "practice";
        try {
            window.history.pushState(null, "", `${window.location.pathname}?mode=${modeStr}`);
        } catch {}
    };

    const handleSelectIndex = (idx: number) => {
        if (!questions[idx]) return;
        setCurrentIndex(idx);
        setText("");
        setEvaluation(null);
        setEvalError("");
        const modeStr = isSimulation ? "simulator" : "practice";
        try {
            window.history.replaceState(null, "", `${window.location.pathname}?q=${idx}&mode=${modeStr}`);
        } catch {}
    };

    const currentQ = questions[currentIndex];
    const wordCount = text.trim() ? text.trim().split(/\s+/).filter(Boolean).length : 0;

    const minLimit = spec.minWords;
    const maxLimit = spec.maxWords;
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

    const effectivePromptText = isEmail
        ? `${situationText}\n${emailBullets.map((b) => `- ${b}`).join("\n")}`
        : currentQ?.content?.passage_text || currentQ?.content?.prompt_text || passageText;

    const handleEvaluateWriting = async () => {
        if (!currentQ || isEvaluating) return;
        if (!text.trim()) {
            setEvalError("ابتدا پاسخ خود را بنویسید.");
            return;
        }
        setIsEvaluating(true);
        setEvalError("");
        setEvaluation(null);
        try {
            let userId: string | undefined;
            let token: string | undefined;
            try {
                const supabase = getSupabaseClient();
                if (supabase) {
                    const { data: { session } } = await supabase.auth.getSession();
                    if (session?.user) {
                        userId = session.user.id;
                        token = session.access_token;
                    }
                }
            } catch {}

            const res = await fetch("/api/ai/evaluate-writing", {
                method: "POST",
                headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
                body: JSON.stringify({
                    exam: "pte-core",
                    question_id: currentQ.id,
                    task_id: taskCode,
                    prompt_text: effectivePromptText,
                    user_response: text,
                    user_text: text,
                    word_count: wordCount,
                    sample_answer: currentQ.content?.sample_answer,
                    user_id: userId,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data?.message || data?.error || "خطا در ارزیابی نگارش");

            const result = data as WritingEvaluationResponse;
            // Guarantee non-empty Persian strengths / improvement tips
            if (!result.strengths?.length) {
                result.strengths = [
                    "پاسخ شما بر اساس معیارهای رسمی پیرسون بررسی شد.",
                    wordCount >= minLimit && wordCount <= maxLimit
                        ? `تعداد کلمات (${wordCount}) در محدوده مجاز ${minLimit}–${maxLimit} قرار دارد.`
                        : "تلاش شما برای پوشش ایده‌های اصلی متن قابل قبول است.",
                ];
            }
            if (!result.weaknesses?.length) {
                result.weaknesses = [
                    "برای نمره بالاتر، ایده‌های کلیدی را با واژگان خودتان بازنویسی کنید و از کپی کردن عبارات طولانی متن بپرهیزید.",
                    "از ساختارهای مرکب و حروف ربط (although, while, consequently) برای ارتقای نمره گرامر استفاده کنید.",
                ];
            }
            if (!result.model_rewrite_clb9 && currentQ.content?.sample_answer) {
                result.model_rewrite_clb9 = currentQ.content.sample_answer;
            }
            setEvaluation(result);

            markQuestionAsSolved(currentQ.id);
            recordLocalQuestionAttempt({
                questionId: currentQ.id,
                score: result.overall_score,
                benchmarkLevel: result.estimated_clb_or_nclb,
                exam: "pte-core",
            });
        } catch (err: unknown) {
            setEvalError(err instanceof Error ? err.message : "خطا در ارزیابی نگارش");
        } finally {
            setIsEvaluating(false);
        }
    };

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
                backHref={`/practice/pte-core?skill=writing&mode=${isSimulation ? "simulator" : "practice"}`}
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
                    backToListHref={`/practice/pte-core/writing/${taskCode}?mode=${isSimulation ? "simulator" : "practice"}`}
                    exam="pte-core"
                    isPrediction={currentQ?.is_prediction}
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                />
            )}

            {/* Official Simulator vs. Open Practice Mode Banner */}
            <div
                dir="rtl"
                className={`ui-card p-3 border transition-all flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 ${
                    isSimulation
                        ? "border-rose-500/40 bg-rose-500/5"
                        : "border-emerald-500/35 bg-emerald-500/5"
                }`}
            >
                <div className="flex items-center gap-2.5">
                    <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-white ${
                            isSimulation ? "bg-rose-600" : "bg-emerald-600"
                        }`}
                    >
                        {isSimulation ? (
                            <ShieldAlert className="w-4 h-4" />
                        ) : (
                            <Sliders className="w-4 h-4" />
                        )}
                    </div>
                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-black text-text-main">
                                {isSimulation
                                    ? "شبیه‌ساز رسمی آزمون نگارش (Pearson Exam Simulator)"
                                    : "حالت تمرین آزاد و شابلون‌زنی (Flexible Practice Mode)"}
                            </span>
                            <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full font-en uppercase ${
                                    isSimulation
                                        ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30"
                                        : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                                }`}
                            >
                                {isSimulation ? "Strict Exam Rules" : "Open Learning"}
                            </span>
                        </div>
                        <p className="text-[11px] text-text-muted mt-0.5">
                            {isSimulation
                                ? "تایمر رسمی غیرقابل توقف، عدم امکان کپی از متن سوال، و قفل بودن شابلون/نمونه پاسخ تا زمان ارسال نهایی."
                                : "امکان توقف/ریست تایمر، فعال‌سازی حالت سایه‌نویسی (Ghost Mode)، مشاهده ترجمه فارسی، نکات کلیدی و نمونه پاسخ CLB 9+."}
                        </p>
                    </div>
                </div>

                <div
                    role="radiogroup"
                    aria-label="PTE Core Writing Mode"
                    className="flex items-center gap-1 bg-surface p-1 rounded-xl border border-card-border shrink-0 self-end sm:self-center"
                >
                    <button
                        type="button"
                        role="radio"
                        aria-checked={studyMode === "practice"}
                        onClick={() => handleSwitchMode("practice")}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1 whitespace-nowrap ${
                            studyMode === "practice"
                                ? "bg-emerald-600 text-white shadow-2xs"
                                : "text-text-muted hover:text-text-main"
                        }`}
                    >
                        <Sliders className="w-3 h-3" />
                        <span>تمرین آزاد</span>
                    </button>
                    <button
                        type="button"
                        role="radio"
                        aria-checked={studyMode === "exam"}
                        onClick={() => handleSwitchMode("exam")}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1 whitespace-nowrap ${
                            studyMode === "exam"
                                ? "bg-rose-600 text-white shadow-2xs"
                                : "text-text-muted hover:text-text-main"
                        }`}
                    >
                        <ShieldAlert className="w-3 h-3" />
                        <span>حالت آزمون</span>
                    </button>
                    <button
                        type="button"
                        role="radio"
                        aria-checked={studyMode === "mock"}
                        onClick={() => handleSwitchMode("mock")}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1 whitespace-nowrap ${
                            studyMode === "mock"
                                ? "bg-rose-900 text-white shadow-2xs"
                                : "text-text-muted hover:text-text-main"
                        }`}
                    >
                        <span>🏁 آزمون ماک</span>
                    </button>
                </div>
            </div>

            {/* کادر دستورالعمل پیرسون */}
            <div
                data-selectable-study-text="true"
                data-study-unlocked={evaluation ? "true" : undefined}
                dir="ltr"
                className="text-left bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-xs leading-relaxed text-slate-700 dark:text-slate-200 shadow-xs"
            >
                <span className="font-bold text-[var(--theme-primary)] dark:text-[var(--theme-accent)]">PTE Core Instructions: </span>
                {spec.instruction}
            </div>

            {/* Practice Mode Helper Drawer (Translation, Key Points, Model Answer) */}
            {!isExamOrMock && (
                <div
                    dir="rtl"
                    className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 overflow-hidden"
                >
                    <button
                        type="button"
                        onClick={() => setShowPracticeHelper((p) => !p)}
                        className="w-full px-4 py-3 flex items-center justify-between text-right cursor-pointer hover:bg-emerald-500/10 transition"
                    >
                        <div className="flex items-center gap-2">
                            <BookOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            <span className="text-xs sm:text-sm font-extrabold text-text-main">
                                🛠️ راهنمای تمرین آزاد: ترجمه فارسی، نکات کلیدی، استراتژی نمره کامل و نمونه پاسخ CLB 9+
                            </span>
                        </div>
                        <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                            {showPracticeHelper ? "بستن راهنما ▲" : "مشاهده راهنما ▼"}
                        </span>
                    </button>

                    {showPracticeHelper && (
                        <div className="p-4 pt-2 border-t border-emerald-500/20 space-y-3 text-xs">
                            {currentQ?.content?.fa_translation && (
                                <div className="p-3 rounded-xl bg-card border border-card-border space-y-1">
                                    <div className="font-extrabold text-emerald-700 dark:text-emerald-400">
                                        🇮🇷 ترجمه فارسی صورت سوال:
                                    </div>
                                    <p className="text-text-main leading-relaxed">
                                        {currentQ.content.fa_translation}
                                    </p>
                                </div>
                            )}

                            {currentQ?.content?.key_points && currentQ.content.key_points.length > 0 && (
                                <div className="p-3 rounded-xl bg-card border border-card-border space-y-1.5">
                                    <div className="font-extrabold text-primary">
                                        🎯 محورهای کلیدی متن که باید در خلاصه پوشش دهید (Key Ideas):
                                    </div>
                                    <ul
                                        dir="ltr"
                                        className="list-disc list-inside space-y-1 font-en text-text-main"
                                    >
                                        {currentQ.content.key_points.map((pt, i) => (
                                            <li key={i}>{pt}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {currentQ?.content?.explanation_fa && (
                                <div className="p-3 rounded-xl bg-card border border-card-border space-y-1">
                                    <div className="font-extrabold text-indigo-600 dark:text-indigo-400">
                                        💡 نکته طلایی نمره‌دهی پیرسون:
                                    </div>
                                    <p className="text-text-main leading-relaxed">
                                        {currentQ.content.explanation_fa}
                                    </p>
                                </div>
                            )}

                            {currentQ?.content?.sample_answer && (
                                <div className="p-3 rounded-xl bg-card border border-card-border space-y-1.5">
                                    <div className="font-extrabold text-emerald-700 dark:text-emerald-400">
                                        ✨ نمونه پاسخ استاندارد CLB 9+ ({currentQ.content.sample_answer.trim().split(/\s+/).length} کلمه):
                                    </div>
                                    <p
                                        data-selectable-study-text="true"
                                        data-study-unlocked="true"
                                        dir="ltr"
                                        className="font-en text-text-main leading-relaxed whitespace-pre-wrap bg-surface/60 p-3 rounded-lg border border-card-border"
                                    >
                                        {currentQ.content.sample_answer}
                                    </p>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* محیط آزمون نوشتن پیرسون */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col space-y-6 shadow-xs">
                {/* صورت سوال یا متن خواندن */}
                <div data-selectable-study-text="true" className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 font-sans text-sm leading-relaxed text-slate-800 dark:text-slate-100 select-text" dir="ltr" onCopy={isSimulation ? (e) => e.preventDefault() : undefined} onCut={isSimulation ? (e) => e.preventDefault() : undefined} onContextMenu={isSimulation ? (e) => e.preventDefault() : undefined}>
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
                        isSimulation={isSimulation}
                        timerSeconds={spec.timerSeconds}
                        timerPaused={isEvaluating || !!evaluation}
                        timerResetKey={timerResetKey}
                        warnMinWords={spec.warnMinWords}
                        warnMaxWords={spec.warnMaxWords}
                        placeholder="Type your PTE Core response here..."
                    />

                    <div className="flex items-center justify-between pt-2 text-xs">
                        <span dir="ltr" className="text-slate-400 text-left">
                            {spec.helperNote}
                        </span>
                        <button
                            type="button"
                            onClick={handleEvaluateWriting}
                            disabled={isEvaluating}
                            className="bg-[var(--theme-primary)] hover:opacity-90 text-white px-5 py-2 rounded-xl font-bold transition cursor-pointer disabled:opacity-60 disabled:cursor-wait inline-flex items-center gap-2"
                        >
                            {isEvaluating ? (
                                <>
                                    <span className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                                    <span dir="rtl">در حال تصحیح و نمره‌دهی هوشمند...</span>
                                </>
                            ) : (
                                "Submit Response"
                            )}
                        </button>
                    </div>
                    {evalError && (
                        <p className="text-xs text-rose-600 dark:text-rose-400 font-bold" dir="rtl">{evalError}</p>
                    )}
                </div>
            </div>

            {(isEvaluating || evaluation) && (
                <div dir="rtl">
                    <WritingFeedbackCard
                        evaluation={evaluation}
                        isLoading={isEvaluating}
                        userText={text}
                        onRetry={handleEvaluateWriting}
                        onRedo={() => {
                            setText("");
                            setEvaluation(null);
                            setEvalError("");
                            setTimerResetKey((k) => k + 1);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        onNext={() => {
                            if (currentIndex < questions.length - 1) handleSelectIndex(currentIndex + 1);
                            else handleBackToList();
                        }}
                        taskId={taskCode}
                        promptText={effectivePromptText}
                    />
                </div>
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
