"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { useIsOfficialSimulator } from "@/hooks/useIsOfficialSimulator";
import { usePlatform } from "@/components/PlatformContext";
import { getWritingSpec } from "@/lib/scoring/officialWritingSpecs";
import { ShieldAlert, Sliders, BookOpen } from "lucide-react";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import LockedQuestionCard from "@/components/practice/LockedQuestionCard";
import { useQuestionAccessGate } from "@/components/practice/useQuestionAccessGate";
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
        duration: "9 mins • 80–120 words",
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
        duration: isEmail ? "9 mins • 80–120 words" : "10 mins • 25–50 words",
        desc: "Complete this PTE Core writing task according to Pearson specifications.",
    };

    const initialQParam = searchParams.get("q");
    const initialQidParam = searchParams.get("qid");
    const initialQParamRef = useRef<string | null>(initialQParam);
    const initialQidParamRef = useRef<string | null>(initialQidParam);
    const [view, setView] = useState<"catalog" | "runner">(
        initialQParam !== null || Boolean(initialQidParam) ? "runner" : "catalog"
    );
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const questionsRef = useRef<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);

    useEffect(() => {
        questionsRef.current = questions;
    }, [questions]);
    const [text, setText] = useState("");
    const [isEvaluating, setIsEvaluating] = useState(false);
    const [evaluation, setEvaluation] = useState<WritingEvaluationResponse | null>(null);
    const [evalError, setEvalError] = useState("");
    const [timerResetKey, setTimerResetKey] = useState(0);
    const [showPracticeHelper, setShowPracticeHelper] = useState(false);
    const editorContainerRef = useRef<HTMLDivElement | null>(null);
    const clipboardFallbackRef = useRef<string>("");

    const getEditorTextarea = (): HTMLTextAreaElement | null =>
        editorContainerRef.current?.querySelector("textarea") ?? null;

    const handlePteCut = async () => {
        const ta = getEditorTextarea();
        if (!ta) return;
        const start = ta.selectionStart ?? 0;
        const end = ta.selectionEnd ?? 0;
        if (start === end) return;
        const selected = text.slice(start, end);
        clipboardFallbackRef.current = selected;
        try {
            await navigator.clipboard?.writeText(selected);
        } catch {}
        const next = text.slice(0, start) + text.slice(end);
        setText(next);
        requestAnimationFrame(() => {
            ta.focus();
            ta.setSelectionRange(start, start);
        });
    };

    const handlePteCopy = async () => {
        const ta = getEditorTextarea();
        if (!ta) return;
        const start = ta.selectionStart ?? 0;
        const end = ta.selectionEnd ?? 0;
        if (start === end) return;
        const selected = text.slice(start, end);
        clipboardFallbackRef.current = selected;
        try {
            await navigator.clipboard?.writeText(selected);
        } catch {}
        ta.focus();
    };

    const handlePtePaste = async () => {
        const ta = getEditorTextarea();
        let clip = clipboardFallbackRef.current;
        try {
            const fromNav = await navigator.clipboard?.readText();
            if (typeof fromNav === "string" && fromNav.length > 0) clip = fromNav;
        } catch {}
        if (!clip) return;
        if (!ta) {
            setText((prev) => prev + clip);
            return;
        }
        const start = ta.selectionStart ?? text.length;
        const end = ta.selectionEnd ?? text.length;
        const next = text.slice(0, start) + clip + text.slice(end);
        setText(next);
        const caret = start + clip.length;
        requestAnimationFrame(() => {
            ta.focus();
            ta.setSelectionRange(caret, caret);
        });
    };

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
        const liveSp = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
        if (!liveSp?.has("q") && !liveSp?.has("qid")) {
            setView("catalog");
        }
        setIsLoading(true);
        loadQuestionsByTask("pte", "writing", taskCode).then((items) => {
            if (alive) {
                setQuestions(items);
                setIsLoading(false);
                if (items.length > 0) {
                    const wantedQid = initialQidParamRef.current;
                    const wantedQ = initialQParamRef.current;
                    let startIdx = wantedQ !== null ? Math.min(Number(wantedQ) || 0, items.length - 1) : 0;
                    if (wantedQid) {
                        const foundById = items.findIndex((item) => item.id === wantedQid);
                        if (foundById >= 0) startIdx = foundById;
                    }
                    setCurrentIndex(startIdx);
                }
            }
        });
        return () => {
            alive = false;
        };
    }, [taskCode]);

    // Bug 2 Fix: Scroll window to top on mount or question switch
    useEffect(() => {
        if (view === "runner" && typeof window !== "undefined") {
            window.scrollTo({ top: 0, behavior: "instant" });
        }
    }, [view, currentIndex]);

    const {
        effectiveExamTier,
        allowedExams,
        examRestrictedByPlan,
        isQuestionLocked,
    } = useQuestionAccessGate(questions, "pte-core");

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
                setText("");
                setEvaluation(null);
                setEvalError("");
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
        setCurrentIndex(safeIdx);
        setText("");
        setEvaluation(null);
        setEvalError("");
        setView("runner");
        const modeStr = isSimulation ? "simulator" : "practice";
        try {
            const qs = new URLSearchParams(
                typeof window !== "undefined" ? window.location.search : searchParams.toString()
            );
            qs.set("qid", q.id);
            qs.set("q", String(safeIdx));
            qs.set("mode", modeStr);
            window.history.pushState(null, "", `${window.location.pathname}?${qs.toString()}`);
        } catch {}
    };

    const handleBackToList = () => {
        setView("catalog");
        const modeStr = isSimulation ? "simulator" : "practice";
        try {
            const qs = new URLSearchParams(
                typeof window !== "undefined" ? window.location.search : searchParams.toString()
            );
            qs.delete("q");
            qs.delete("qid");
            qs.set("mode", modeStr);
            window.history.replaceState(null, "", `${window.location.pathname}?${qs.toString()}`);
        } catch {}
    };

    const handleSelectIndex = (idx: number) => {
        const nextQ = questions[idx];
        if (!nextQ) return;
        setCurrentIndex(idx);
        setText("");
        setEvaluation(null);
        setEvalError("");
        const modeStr = isSimulation ? "simulator" : "practice";
        try {
            const qs = new URLSearchParams(
                typeof window !== "undefined" ? window.location.search : searchParams.toString()
            );
            qs.set("qid", nextQ.id);
            qs.set("q", String(idx));
            qs.set("mode", modeStr);
            window.history.replaceState(null, "", `${window.location.pathname}?${qs.toString()}`);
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
        "";
    const passageText =
        currentQ?.content?.passage_text ||
        "";
    const rawEmailBullets = Array.isArray(currentQ?.content?.email_bullets)
        ? currentQ.content.email_bullets
              .map((b) => String(b || "").trim())
              .filter(Boolean)
        : [];
    const normSituation = situationText.toLowerCase().replace(/\s+/g, " ");
    const emailBullets = rawEmailBullets.filter((b) => {
        const normB = b.toLowerCase().replace(/^[-•*]\s*/, "").replace(/\s+/g, " ").trim();
        return normB.length > 0 && !normSituation.includes(normB);
    });

    const effectivePromptText = isEmail
        ? emailBullets.length > 0
            ? `${situationText}\n${emailBullets.map((b) => `- ${b}`).join("\n")}`
            : situationText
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

            const retryDelaysMs = [1500, 3000];
            let res: Response | null = null;
            let data: any = null;
            for (let attempt = 0; attempt <= retryDelaysMs.length; attempt++) {
                try {
                    res = await fetch("/api/ai/evaluate-writing", {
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
                    data = await res.json().catch(() => ({}));
                    const isRealQuota =
                        data?.error === "QUOTA_EXCEEDED" ||
                        data?.error === "quota_exceeded";
                    if (res.ok || isRealQuota) break;
                    const isTransient = res.status === 503 || res.status === 429;
                    if (!isTransient || attempt === retryDelaysMs.length) break;
                    await new Promise((r) => setTimeout(r, retryDelaysMs[attempt]));
                } catch (netErr) {
                    if (attempt === retryDelaysMs.length) throw netErr;
                    await new Promise((r) => setTimeout(r, retryDelaysMs[attempt]));
                }
            }
            if (!res || !res.ok) throw new Error(data?.message || data?.error || "خطا در ارزیابی نگارش");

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
                        backToListHref={`/practice/pte-core/writing/${taskCode}?mode=${isSimulation ? "simulator" : "practice"}`}
                        exam="pte-core"
                        skill="writing"
                        taskId={taskCode}
                        questionId={currentQ?.id}
                        modeParam={isSimulation ? "simulator" : "practice"}
                        isPrediction={currentQ?.is_prediction}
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
            {/* Question Navigator Carousel with Back to List Button */}
            {questions.length > 0 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    questions={questions}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    backToListHref={`/practice/pte-core/writing/${taskCode}?mode=${isSimulation ? "simulator" : "practice"}`}
                    exam="pte-core"
                    skill="writing"
                    taskId={taskCode}
                    questionId={currentQ?.id}
                    modeParam={isSimulation ? "simulator" : "practice"}
                    isPrediction={currentQ?.is_prediction}
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                />
            )}

            {/* Compact Rules Hint Strip (Mode switcher sits directly above in UniversalPracticeBar) */}
            <div
                dir="rtl"
                className={`px-3.5 py-2 rounded-xl border text-[11px] flex items-center gap-2 ${
                    isSimulation
                        ? "border-indigo-500/40 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-950 dark:text-indigo-200"
                        : "border-slate-200/80 dark:border-slate-800 bg-white/75 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300"
                }`}
            >
                {isSimulation ? (
                    <ShieldAlert className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                ) : (
                    <Sliders className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                )}
                <span className="font-medium">
                    {isSimulation
                        ? "شرایط شبیه‌ساز رسمی Pearson: تایمر بدون توقف، عدم امکان کپی از متن سوال، و قفل بودن راهنما و نمونه پاسخ تا ارسال نهایی."
                        : (
                            <>
                                تمرین آزاد: امکان مکث/ریست تایمر، سایه‌نویسی (Ghost Mode)، ترجمه فارسی و مشاهده نمونه پاسخ{" "}
                                <bdi dir="ltr">CLB 9+</bdi>.
                            </>
                        )}
                </span>
            </div>

            {/* کادر دستورالعمل پیرسون */}
            <div
                data-selectable-study-text="true"
                data-study-unlocked={evaluation ? "true" : undefined}
                dir="ltr"
                className="text-left bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs leading-relaxed text-slate-700 dark:text-slate-200 shadow-xs"
            >
                <span className="font-bold text-[var(--theme-primary)] dark:text-[var(--theme-accent)]">PTE Core Instructions: </span>
                {spec.instruction}
            </div>

            {/* محیط آزمون نوشتن پیرسون */}
            <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col space-y-5 shadow-xs">
                {/* صورت سوال یا متن خواندن (در SST که تسک شنیداری است، passage_text باز نمایش داده نمی‌شود) */}
                {taskCode !== "sst" && (
                <div data-selectable-study-text="true" className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 font-sans text-sm leading-relaxed text-slate-800 dark:text-slate-100 select-text" dir="ltr" onCopy={isSimulation ? (e) => e.preventDefault() : undefined} onCut={isSimulation ? (e) => e.preventDefault() : undefined} onContextMenu={isSimulation ? (e) => e.preventDefault() : undefined}>
                    {isEmail ? (
                        <div className="space-y-3">
                            <p className="font-semibold text-slate-900 dark:text-white whitespace-pre-line">
                                {situationText}
                            </p>
                            {emailBullets.length > 0 && (
                                <ul className="list-disc list-inside space-y-1 text-slate-700 dark:text-slate-200">
                                    {emailBullets.map((b, i) => (
                                        <li key={i}>{b}</li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    ) : (
                        <p className="font-serif leading-loose whitespace-pre-line">{passageText}</p>
                    )}
                </div>
                )}

                {/* ادیتور تایپ پاسخ و شابلون‌زنی */}
                <div ref={editorContainerRef} className="flex flex-col space-y-3">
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

                    {/* Official Pearson PTE Core Cut / Copy / Paste + Total Word Count Bar */}
                    <div
                        dir="ltr"
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs"
                    >
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={handlePteCut}
                                className="px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                            >
                                Cut
                            </button>
                            <button
                                type="button"
                                onClick={handlePteCopy}
                                className="px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                            >
                                Copy
                            </button>
                            <button
                                type="button"
                                onClick={handlePtePaste}
                                className="px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                            >
                                Paste
                            </button>
                        </div>
                        <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                            Total Word Count: <span className="font-extrabold text-indigo-600 dark:text-indigo-400">{wordCount}</span>
                        </span>
                    </div>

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

            {/* Practice Mode Helper Drawer (Placed BELOW the writing response editor; hidden if zero guide content) */}
            {!isExamOrMock &&
                Boolean(
                    currentQ?.content?.fa_translation?.trim() ||
                        (Array.isArray(currentQ?.content?.key_points) &&
                            currentQ.content.key_points.length > 0) ||
                        currentQ?.content?.explanation_fa?.trim() ||
                        currentQ?.content?.sample_answer?.trim()
                ) && (
                <div
                    dir="rtl"
                    className="rounded-2xl border border-indigo-200/80 dark:border-indigo-500/25 bg-indigo-50/50 dark:bg-indigo-950/25 overflow-hidden"
                >
                    <button
                        type="button"
                        onClick={() => setShowPracticeHelper((p) => !p)}
                        className="w-full px-4 py-2.5 flex items-center justify-between text-right cursor-pointer hover:bg-indigo-100/50 dark:hover:bg-indigo-950/45 transition"
                    >
                        <div className="flex items-center gap-2">
                            <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                            <span className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100">
                                🛠️ راهنمای تمرین آزاد: ترجمه فارسی، نکات کلیدی، استراتژی نمره کامل و نمونه پاسخ{" "}
                                <bdi dir="ltr">CLB 9+</bdi>
                            </span>
                        </div>
                        <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300 shrink-0">
                            {showPracticeHelper ? "بستن راهنما ▲" : "مشاهده راهنما ▼"}
                        </span>
                    </button>

                    {showPracticeHelper && (
                        <div className="p-4 pt-2 border-t border-indigo-200/70 dark:border-indigo-500/20 space-y-3 text-xs">
                            {currentQ?.content?.fa_translation && (
                                <div className="p-3 rounded-xl bg-card border border-card-border space-y-1">
                                    <div className="font-extrabold text-indigo-700 dark:text-indigo-300">
                                        🇮🇷 ترجمه فارسی صورت سوال:
                                    </div>
                                    <p className="text-text-main leading-relaxed">
                                        {currentQ.content.fa_translation}
                                    </p>
                                </div>
                            )}

                            {currentQ?.content?.key_points && currentQ.content.key_points.length > 0 && (
                                <div className="p-3 rounded-xl bg-card border border-card-border space-y-1.5">
                                    <div className="font-extrabold text-indigo-700 dark:text-indigo-300">
                                        🎯 محورهای کلیدی متن که باید در خلاصه پوشش دهید (<bdi dir="ltr">Key Ideas</bdi>):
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
                                    <div className="font-extrabold text-indigo-700 dark:text-indigo-300">
                                        💡 نکته طلایی نمره‌دهی پیرسون:
                                    </div>
                                    <p className="text-text-main leading-relaxed">
                                        {currentQ.content.explanation_fa}
                                    </p>
                                </div>
                            )}

                            {currentQ?.content?.sample_answer && (
                                <div className="p-3 rounded-xl bg-card border border-card-border space-y-1.5">
                                    <div className="font-extrabold text-indigo-700 dark:text-indigo-300">
                                        ✨ نمونه پاسخ استاندارد <bdi dir="ltr">CLB 9+</bdi> ({currentQ.content.sample_answer.trim().split(/\s+/).length} کلمه):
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
