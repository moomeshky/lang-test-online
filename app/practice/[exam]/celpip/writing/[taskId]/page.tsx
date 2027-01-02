"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Sparkles, Loader2 } from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import LockedQuestionCard from "@/components/practice/LockedQuestionCard";
import { useQuestionAccessGate } from "@/components/practice/useQuestionAccessGate";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import WritingFeedbackCard from "@/components/practice/WritingFeedbackCard";
import GhostWritingEditor from "@/components/practice/GhostWritingEditor";
import { QuotaExceededModal } from "@/components/practice/QuotaExceededModal";
import type { WritingEvaluationResponse } from "@/app/api/ai/evaluate-writing/route";
import { useAIQuota } from "@/hooks/useAIQuota";
import { getSupabaseClient } from "@/lib/supabase";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { recordLocalQuestionAttempt } from "@/lib/submissionsRepo";
import { getWritingSpec } from "@/lib/scoring/officialWritingSpecs";
import { useIsOfficialSimulator } from "@/hooks/useIsOfficialSimulator";
import { resolveCelpipEmailTone } from "@/lib/celpipTopicCategories";
import {
    loadQuestionsByTask,
    findTask,
    type ExamQuestion,
} from "@/lib/questionsRepo";
import { resolveCelpipTaskParam } from "@/lib/celpipRouteHelper";
import { ParagonExamFrame, ParagonInstructionHeader } from "@/components/celpip/ParagonExamFrame";
import { formatCelpipTaskHeaderTitle } from "@/lib/cleanQuestionTitle";

const CELPIP_WRITING_METAS: Record<string, { title: string; faTitle: string; duration: string; desc: string }> = {
    "1": {
        title: "Writing an Email",
        faTitle: "نگارش ایمیل (رسمی و غیررسمی)",
        duration: "27 mins • 150–200 words",
        desc: "Write a formal or informal email to an organization, manager, friend, or family member covering all bullet points clearly.",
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
    const router = useRouter();
    const searchParams = useSearchParams();
    const isSimulation = useIsOfficialSimulator();
    const { setPracticeMode, setExamMode, setActiveExam } = usePlatform();

    const rawTaskId = (params?.taskId as string) || "1";
    const resolvedRoute = resolveCelpipTaskParam(rawTaskId, "writing");
    const taskNum = resolvedRoute.taskNum;
    const targetQuestionId = searchParams.get("qid") || resolvedRoute.directQuestionId;
    const canonical = resolvedRoute.canonicalTaskCode;
    const taskDef = findTask(canonical) || findTask(taskNum);
    const isSurvey = canonical === "celpip_w2" || taskNum === "2";
    const taskMeta = CELPIP_WRITING_METAS[taskNum] || {
        title: isSurvey ? "Responding to Survey Questions" : "Writing an Email",
        faTitle: isSurvey ? "پاسخ به سوالات نظرسنجی" : "نگارش ایمیل",
        duration: "26 mins • 150–200 words",
        desc: "Complete this CELPIP writing prompt following standard length and timing constraints.",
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
        if (sim) setShowPracticeHelper(false);
        const nextParams = new URLSearchParams(
            typeof window !== "undefined" ? window.location.search : searchParams.toString()
        );
        nextParams.set("mode", targetMode === "exam" ? "simulator" : targetMode);
        router.replace(`/practice/celpip/writing/${taskNum}?${nextParams.toString()}`, { scroll: false });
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
    const [text, setText] = useState("");
    const [selectedOption, setSelectedOption] = useState<"A" | "B" | null>(null);
    const [showPracticeHelper, setShowPracticeHelper] = useState(false);

    const [isEvaluating, setIsEvaluating] = useState(false);
    const [evaluationResult, setEvaluationResult] = useState<WritingEvaluationResponse | null>(null);
    const [evaluationError, setEvaluationError] = useState<string | null>(null);
    const [showQuotaModal, setShowQuotaModal] = useState(false);

    const { quota, isLoading: quotaLoading, isExceeded, refreshQuota } = useAIQuota();
    const spec = getWritingSpec("celpip", taskNum);
    const [timerResetKey, setTimerResetKey] = useState(0);

    const resetEvaluationState = () => {
        setEvaluationResult(null);
        setEvaluationError(null);
        setTimerResetKey((k) => k + 1);
    };

    useEffect(() => {
        let alive = true;
        if (initialQParam === null && !targetQuestionId) {
            setView("catalog");
        }
        setIsLoading(true);
        loadQuestionsByTask("celpip", "writing", canonical).then((items) => {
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
                }
            }
        });
        return () => {
            alive = false;
        };
    }, [canonical, initialQParam, targetQuestionId]);

    // Scroll window to top on runner mount or switch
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
                setText("");
                setSelectedOption(null);
                setView("runner");
            }
        };
        window.addEventListener("popstate", onPopState);
        return () => window.removeEventListener("popstate", onPopState);
    }, []);

    const handleStartPractice = (idx: number, launchedQ: ExamQuestion) => {
        const list = questionsRef.current.length > 0 ? questionsRef.current : questions;
        const matchedIdx = launchedQ ? list.findIndex((item) => item.id === launchedQ.id) : -1;
        const safeIdx = matchedIdx >= 0 ? matchedIdx : idx;
        const q = list[safeIdx] || launchedQ;
        if (!q) return;
        resetEvaluationState();
        setCurrentIndex(safeIdx);
        setText("");
        setSelectedOption(null);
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
        setText("");
        setSelectedOption(null);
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
    const words = text.trim() ? text.trim().split(/\s+/).filter(Boolean) : [];
    const wordCount = words.length;
    const minWords = spec?.minWords ?? currentQ?.min_words ?? 150;
    const maxWords = spec?.maxWords ?? currentQ?.max_words ?? 200;

    const topicText =
        currentQ?.content?.prompt_text ||
        "Your city is deciding how to use an empty plot of land in your downtown area.";
    const emailBullets = (currentQ?.content?.email_bullets || []).map((b: string) => String(b || "").replace(/^[-•*\s]+/, "").trim()).filter((b: string) => b.length > 0);
    const faTranslation = currentQ?.content?.fa_translation || "";
    const keyPoints = currentQ?.content?.key_points || [];
    const sampleAnswer = currentQ?.content?.sample_answer || "";
    const emailTone = !isSurvey && currentQ ? resolveCelpipEmailTone(currentQ) : null;
    const emailRecipient = currentQ?.content?.email_recipient || "";

    // Dynamically resolve Option A & Option B from structured survey_options or prompt_text
    const stripSurveyOptPrefix = (s: string) =>
        s.replace(/^(?:option\s*[ab12]\s*[:\-–—]?\s*)+/i, "").trim();
    const surveyOptions = currentQ?.content?.survey_options;
    const optAMatch = topicText.match(/Option\s*A\s*[:\-–—]\s*([^\n]+)/i);
    const optBMatch = topicText.match(/Option\s*B\s*[:\-–—]\s*([^\n]+)/i);
    const optionAText = stripSurveyOptPrefix(
        (Array.isArray(surveyOptions) && surveyOptions[0]?.trim()) ||
            optAMatch?.[1]?.trim() ||
            "Option A as described in the survey prompt."
    );
    const optionBText = stripSurveyOptPrefix(
        (Array.isArray(surveyOptions) && surveyOptions[1]?.trim()) ||
            optBMatch?.[1]?.trim() ||
            "Option B as described in the survey prompt."
    );

    const effectivePromptText = (() => {
        let base = topicText;
        if (!isSurvey && emailBullets.length > 0 && !topicText.includes(emailBullets[0])) {
            base += `\n\nIn your email, do the following:\n- ${emailBullets.join("\n- ")}`;
        }
        if (isSurvey && selectedOption) {
            const chosenDesc = selectedOption === "A" ? optionAText : optionBText;
            base += `\n\n[Candidate Selected Survey Choice: Option ${selectedOption} — ${chosenDesc}]`;
        }
        return base;
    })();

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
                    task_type:
                        !isSurvey && emailTone
                            ? `CELPIP Writing Task 1: Writing a ${emailTone === "informal" ? "Informal" : "Formal"} Email`
                            : `CELPIP Writing Task ${taskNum}: ${taskMeta.title}`,
                    prompt_text: effectivePromptText,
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
                recordLocalQuestionAttempt({
                    questionId: currentQ.id,
                    score: (data as WritingEvaluationResponse).overall_score,
                    benchmarkLevel: (data as WritingEvaluationResponse).estimated_clb_or_nclb,
                    exam: "celpip",
                });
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
                backHref={`/practice/celpip?skill=writing&mode=${modeParamValue}`}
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
                        backToListHref={`/practice/celpip/writing/${rawTaskId}?mode=${modeParamValue}`}
                        exam="celpip"
                        skill="writing"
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
        <div className="flex-1 flex flex-col gap-4 max-w-7xl w-full mx-auto px-4 py-4 overflow-x-hidden">
            

            {/* Question Navigator Carousel with Back to List Button */}
            {questions.length > 0 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    questions={questions}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    backToListHref={`/practice/celpip/writing/${rawTaskId}?mode=${modeParamValue}`}
                    exam="celpip"
                    skill="writing"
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
                    `Writing Task ${taskNum}`,
                    currentQ?.task_title,
                    taskMeta.title
                )}
                rightHeaderContent={
                    <div className="flex items-center gap-3 text-[12px] text-[#53565a] font-en">
                        <span>
                            Target: <strong className="text-[#222222]">{minWords}–{maxWords} words</strong>
                        </span>
                        <span>
                            Words: <strong className="text-[#000000] font-mono">{wordCount}</strong>
                        </span>
                    </div>
                }
                leftFooterContent={
                    <span className="text-[11px] text-[#53565a] font-mono" dir="rtl">
                        {quotaLoading ? "بررسی سهمیه…" : `سهمیه ارزیابی امروز: ${quota?.remaining ?? 0}/${quota?.limit ?? 5}`}
                    </span>
                }
                rightFooterContent={
                    <button
                        type="button"
                        disabled={isEvaluating || wordCount < 10}
                        onClick={handleEvaluate}
                        className={`flex items-center gap-2 px-4 py-1.5 font-bold transition text-xs cursor-pointer border ${
                            isEvaluating || wordCount < 10
                                ? "bg-[#d8dde3] border-[#c0c6cd] text-[#7a828c] cursor-not-allowed"
                                : "bg-[#337ab7] hover:bg-[#286090] border-[#2e6da4] text-white"
                        }`}
                        dir="rtl"
                    >
                        {isEvaluating ? (
                            <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>در حال ارزیابی هوشمند…</span>
                            </>
                        ) : (
                            <>
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>ثبت و تصحیح هوشمند با AI</span>
                            </>
                        )}
                    </button>
                }
            >
                <div dir="ltr" className="grid grid-cols-1 lg:grid-cols-12 min-h-[620px] lg:h-[650px]">
                    {/* Left Column (33%): Official Paragon Prompt & Options */}
                    <div className="lg:col-span-4 bg-[#f7f7f7] border-b lg:border-b-0 lg:border-r border-[#d9dee3] p-5 flex flex-col justify-between overflow-y-auto">
                        <div className="space-y-4">
                            <div className="border-b border-[#e0e4e8] pb-3 space-y-2">
                                <ParagonInstructionHeader>
                                    {isSurvey
                                        ? "Read the following information."
                                        : "Read the following information."}
                                </ParagonInstructionHeader>
                                {!isSurvey && !isSimulation && emailTone && (
                                    <div dir="rtl" className="flex flex-wrap items-center gap-1.5">
                                        <span
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold border ${
                                                emailTone === "informal"
                                                    ? "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200"
                                                    : "bg-sky-50 text-sky-700 border-sky-200"
                                            }`}
                                        >
                                            {emailTone === "informal"
                                                ? "💬 ایمیل غیررسمی (Informal)"
                                                : "🏛️ ایمیل رسمی (Formal)"}
                                        </span>
                                        {emailRecipient && (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-white text-slate-600 border border-slate-200">
                                                مخاطب: {emailRecipient}
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>

                            <div
                                data-selectable-study-text="true"
                                data-study-unlocked={evaluationResult ? "true" : undefined}
                                className="text-[15px] sm:text-[15.5px] text-[#3d4145] leading-[1.85] font-en space-y-3.5"
                                dir="ltr"
                            >
                                {(isSurvey ? formatWritingTask2LeftPrompt(topicText) : topicText)
                                    .replace(/\r\n/g, "\n")
                                    .replace(/^\s*[•\-*]\s*$/gm, "")
                                    .replace(/\n{3,}/g, "\n\n")
                                    .trim()
                                    .split(/\n{2,}/)
                                    .map((para) => para.trim())
                                    .filter(Boolean)
                                    .map((para, pIdx) => (
                                        <p key={pIdx} className="whitespace-pre-line">
                                            {para}
                                        </p>
                                    ))}

                                {/* نمایش بولت‌پوینت‌های ایمیل تسک ۱ اگر جدا از متن ذخیره شده باشند */}
                                {!isSurvey && emailBullets.length > 0 && !topicText.includes(emailBullets[0]) && (
                                    <div className="mt-3 pt-3 border-t border-[#e0e4e8]">
                                        {!/:\s*$/.test(topicText.trim()) && (
                                            <p className="font-semibold text-[#1d557e] mb-1.5 text-xs">
                                                In about 150–200 words, write an email. Your email should do the following things:
                                            </p>
                                        )}
                                        <ul className="list-disc pl-5 space-y-2 text-[15px] sm:text-[15.5px] leading-[1.85] text-[#333333]">
                                            {emailBullets.map((b: string, idx: number) => (
                                                <li key={idx}>{b}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </div>

                        {/* گزینه‌های نظرسنجی تسک ۲ (پویا بر اساس متن هر سوال) */}
                        {isSurvey && (
                            <div
                                data-selectable-study-text="true"
                                data-study-unlocked={evaluationResult ? "true" : undefined}
                                className="space-y-2.5 pt-1"
                                dir="ltr"
                            >
                                <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                                    Choose ONE option below to support in your survey response:
                                </div>
                                <label
                                    className={`block p-3.5 rounded-xl border-2 cursor-pointer transition text-xs sm:text-sm ${
                                        selectedOption === "A"
                                            ? "border-indigo-600 dark:border-indigo-400 bg-indigo-50/60 dark:bg-indigo-950/40 text-indigo-950 dark:text-indigo-100 shadow-xs"
                                            : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300"
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="survey_option"
                                        checked={selectedOption === "A"}
                                        onChange={() => setSelectedOption("A")}
                                        className="mr-2 accent-indigo-600"
                                    />
                                    <strong>Option A:</strong> {optionAText}
                                </label>

                                <label
                                    className={`block p-3.5 rounded-xl border-2 cursor-pointer transition text-xs sm:text-sm ${
                                        selectedOption === "B"
                                            ? "border-indigo-600 dark:border-indigo-400 bg-indigo-50/60 dark:bg-indigo-950/40 text-indigo-950 dark:text-indigo-100 shadow-xs"
                                            : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300"
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="survey_option"
                                        checked={selectedOption === "B"}
                                        onChange={() => setSelectedOption("B")}
                                        className="mr-2 accent-indigo-600"
                                    />
                                    <strong>Option B:</strong> {optionBText}
                                </label>
                            </div>
                        )}

                        {/* راهنمای تمرین آزاد نگارش سلپیپ (فقط در حالت تمرین آزاد) */}
                        {!isSimulation && (
                            <div dir="rtl" className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20 overflow-hidden">
                                <button
                                    type="button"
                                    onClick={() => setShowPracticeHelper((p) => !p)}
                                    className="w-full px-4 py-2.5 flex items-center justify-between text-right text-xs font-bold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100/50 dark:hover:bg-emerald-900/30 transition cursor-pointer"
                                >
                                    <span>🛠️ راهنمای تمرین آزاد، ترجمه فارسی، معیارهای رسمی و شابلون CLB 9+</span>
                                    <span>{showPracticeHelper ? "▲ بستن" : "▼ نمایش"}</span>
                                </button>
                                {showPracticeHelper && (
                                    <div className="p-3.5 border-t border-emerald-200 dark:border-emerald-800/60 space-y-3 text-xs">
                                        {!isSurvey && emailTone && (
                                            <div
                                                className={`p-3 rounded-lg border ${
                                                    emailTone === "informal"
                                                        ? "bg-fuchsia-50/70 dark:bg-fuchsia-950/30 border-fuchsia-200 dark:border-fuchsia-800"
                                                        : "bg-sky-50/70 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800"
                                                }`}
                                            >
                                                <div className="font-bold text-slate-900 dark:text-white mb-1.5">
                                                    {emailTone === "informal"
                                                        ? "🎭 راهنمای لحن و ساختار این ایمیل: غیررسمی (Informal)"
                                                        : "🎭 راهنمای لحن و ساختار این ایمیل: رسمی (Formal)"}
                                                </div>
                                                <ul className="list-disc pr-4 space-y-1 text-slate-700 dark:text-slate-300 text-[11px]">
                                                    {emailTone === "informal" ? (
                                                        <>
                                                            <li><strong>شروع (Greeting):</strong> صمیمی و مستقیم با نام کوچک مخاطب مثل <span dir="ltr" className="font-mono">Hi Alex,</span> یا <span dir="ltr" className="font-mono">Dear Grandma & Grandpa,</span></li>
                                                            <li><strong>لحن (Tone):</strong> دوستانه، گرم و محاوره‌ایِ محترمانه؛ استفاده از شکل‌های کوتاه (Contractions مثل <span dir="ltr" className="font-mono">I&apos;m, you&apos;ll</span>) کاملاً طبیعی است.</li>
                                                            <li><strong>پایان‌بندی (Sign-off):</strong> صمیمی مثل <span dir="ltr" className="font-mono">Best, / Take care, / Warmly,</span> همراه با نام کوچک شما.</li>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <li><strong>شروع (Greeting):</strong> رسمی و حرفه‌ای مثل <span dir="ltr" className="font-mono">Dear Manager, / Dear Sir or Madam, / To Whom It May Concern,</span></li>
                                                            <li><strong>لحن (Tone):</strong> مؤدبانه، واضح و حرفه‌ای؛ بدون اختصارات خودمانی (<span dir="ltr" className="font-mono">I am writing to...</span> به‌جای <span dir="ltr" className="font-mono">I&apos;m...</span>) و با جملات ساختارمند.</li>
                                                            <li><strong>پایان‌بندی (Sign-off):</strong> رسمی مثل <span dir="ltr" className="font-mono">Sincerely, / Best regards,</span> همراه با نام کامل شما.</li>
                                                        </>
                                                    )}
                                                </ul>
                                            </div>
                                        )}

                                        {faTranslation && (
                                            <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                                                <div className="font-bold text-emerald-700 dark:text-emerald-400 mb-1">🇮🇷 ترجمه فارسی صورت سوال:</div>
                                                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{faTranslation}</p>
                                            </div>
                                        )}

                                        {keyPoints.length > 0 && (
                                            <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                                                <div className="font-bold text-sky-700 dark:text-sky-400 mb-1">🎯 نکات کلیدی مورد انتظار ممتحن:</div>
                                                <ul className="list-disc pr-4 space-y-1 text-slate-700 dark:text-slate-300">
                                                    {keyPoints.map((kp, i) => (
                                                        <li key={i}>{kp}</li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}

                                        <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                                            <div className="font-bold text-indigo-700 dark:text-indigo-400 mb-1">
                                                📏 ۴ معیار رسمی تصحیح Writing در آزمون CELPIP:
                                            </div>
                                            <ul className="list-disc pr-4 space-y-1 text-slate-700 dark:text-slate-300 text-[11px]">
                                                <li><strong>Content / Coherence:</strong> کیفیت ایده‌ها، استدلال‌های مشخص و انسجام پاراگراف‌ها</li>
                                                <li><strong>Vocabulary:</strong> دامنه واژگان دقیق، کالوکیشن‌های طبیعی و اجتناب از تکرار</li>
                                                <li><strong>Readability:</strong> تنوع ساختار جملات، گرامر، نقطه‌گذاری و رابط‌های متنی (Connectors)</li>
                                                <li><strong>Task Fulfillment:</strong> پوشش کامل همه خواسته‌ها، لحن متناسب و رعایت بازه ۱۵۰ تا ۲۰۰ کلمه</li>
                                            </ul>
                                        </div>

                                        {sampleAnswer && (
                                            <div dir="ltr" className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-left">
                                                <div className="font-bold text-emerald-700 dark:text-emerald-400 mb-1" dir="rtl">
                                                    🌟 نمونه پاسخ استاندارد (CLB 10+ Sample Response):
                                                </div>
                                                <p data-selectable-study-text="true" data-study-unlocked="true" className="text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed text-[11px]">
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

                    {/* Right Column (67%): Official Paragon Writing Editor */}
                    <div className="lg:col-span-8 bg-[#eef5f8] p-5 flex flex-col justify-between overflow-y-auto">
                        <div className="flex-1 flex flex-col space-y-3">
                            <ParagonInstructionHeader>
                                {isSurvey
                                    ? "Choose the option that you prefer. Why do you prefer your choice? Explain the reasons for your choice. Write about 150–200 words."
                                    : "Write an email in about 150–200 words."}
                            </ParagonInstructionHeader>
                            <GhostWritingEditor
                                value={text}
                                onChange={setText}
                                exam="celpip"
                                taskId={taskNum}
                                taskTitle={currentQ?.task_title || taskMeta.title}
                                question={currentQ}
                                sampleAnswer={currentQ?.content?.sample_answer}
                                goldenRewrite={evaluationResult?.model_rewrite_clb9}
                                minWords={minWords}
                                maxWords={maxWords}
                                isSimulation={isSimulation}
                                timerSeconds={spec?.timerSeconds}
                                timerPaused={isEvaluating || !!evaluationResult}
                                timerResetKey={timerResetKey}
                                placeholder="Type your response here..."
                                onPasteBlock={() => alert("Pasting from external clipboard is disabled in official simulation mode.")}
                            />
                        </div>

                        {evaluationError && (
                            <div className="p-3 mt-3 rounded bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2" dir="rtl">
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                <span>{evaluationError}</span>
                            </div>
                        )}
                    </div>
                </div>
            </ParagonExamFrame>

            {/* AI Evaluation Feedback Card */}
            {evaluationResult && (
                <div className="mt-4">
                    <WritingFeedbackCard
                        evaluation={evaluationResult}
                        userText={text}
                        taskId={spec?.code ?? rawTaskId}
                        promptText={effectivePromptText}
                        onRedo={() => {
                            setText("");
                            resetEvaluationState();
                            window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        onNext={() => {
                            if (currentIndex < questions.length - 1) handleSelectIndex(currentIndex + 1);
                            else handleBackToList();
                        }}
                    />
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
                    backToListHref={`/practice/celpip/writing/${rawTaskId}?mode=${modeParamValue}`}
                    exam="celpip"
                    skill="writing"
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


function formatWritingTask2LeftPrompt(raw: string): string {
  let s = String(raw || "").replace(/\r\n/g, "\n").trim();
  // Remove duplicate instructions + word count + Option A/B from left pane
  s = s.replace(/\n*Choose the option that you prefer[\s\S]*$/i, "");
  s = s.replace(/\n*Option\s*A\s*:[\s\S]*$/i, "");
  s = s.replace(/\n*Option\s*B\s*:[\s\S]*$/i, "");
  s = s.replace(/\s*Write\s+(?:about\s+)?\d+\s*[-–]\s*\d+\s+words\.?/gi, "");
  s = s.trim();
  // Separate opening title ending in "Survey" from the scenario paragraph
  s = s.replace(/^([A-Z][^\n.!?]{3,60}\bSurvey)\s+(?!\n)/, "$1\n\n");
  // Also ensure a clean break after a leading colon/header line if present
  s = s.replace(/^([^\n]{5,70}:)\s+(?!\n)/, "$1\n\n");
  return s.trim();
}

export default function CelpipWritingTaskPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading Writing Task...</div>}>
            <CelpipWritingContent />
        </Suspense>
    );
}
