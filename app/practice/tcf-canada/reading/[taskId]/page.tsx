"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
    BookOpen,
    HelpCircle,
    Check,
    X,
    ShieldAlert,
    Sparkles,
    Clock,
    Pause,
    Play,
    RotateCcw,
} from "lucide-react";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import { usePlatform } from "@/components/PlatformContext";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { recordLocalQuestionAttempt } from "@/lib/submissionsRepo";
import { loadQuestionsByTask, type ExamQuestion } from "@/lib/questionsRepo";

interface ReadingItem {
    id: string;
    level: string;
    passageTitle: string;
    passageContent: string;
    question: string;
    options: { key: "A" | "B" | "C" | "D"; text: string }[];
    correctAnswer: "A" | "B" | "C" | "D";
    explanation: string;
}

const TCF_READING_ITEMS: Record<string, ReadingItem[]> = {
    "1": [
        {
            id: "tcf_ce_local_1",
            level: "Niveau A1/A2",
            passageTitle: "Avis aux usagers du Réseau Express Métropolitain (REM)",
            passageContent:
                "En raison de travaux de maintenance préventive sur les caténaires et les systèmes d'aiguillage, le service sera interrompu entre la station Gare Centrale et la station Panama ce dimanche de 05h30 à 13h00. Des navettes d'autobus de remplacement circuleront toutes les 10 minutes avec arrêt à chaque station intermédiaire. Prévoyez un délai de trajet supplémentaire de 25 minutes.",
            question: "Que doivent faire les passagers voyageant dimanche matin entre Gare Centrale et Panama ?",
            options: [
                { key: "A", text: "Acheter un titre de transport spécifique auprès du chauffeur d'autobus." },
                { key: "B", text: "Reporter impérativement leur déplacement au lundi suivant." },
                { key: "C", text: "Emprunter des autobus de substitution et anticiper un trajet plus long." },
                { key: "D", text: "Prendre un taxi remboursé sur présentation de leur billet de train." },
            ],
            correctAnswer: "C",
            explanation:
                "Le document annonce la mise en service de navettes d'autobus toutes les 10 minutes et invite les usagers à prévoir « un délai de trajet supplémentaire de 25 minutes » (پاسخ صحیح گزینه C: استفاده از اتوبوس‌های جایگزین و پیش‌بینی ۲۵ دقیقه زمان بیشتر).",
        },
    ],
    "2": [
        {
            id: "tcf_ce_local_2",
            level: "Niveau B1/B2",
            passageTitle: "La transition écologique des villes canadiennes",
            passageContent:
                "De Vancouver à Montréal, les municipalités canadiennes multiplient les corridors verts et les zones à faibles émissions. L'objectif est double : limiter l'effet d'îlot de chaleur urbain durant les étés caniculaires et inciter les résidents à privilégier les transports collectifs ainsi que le vélo. Néanmoins, certaines associations de commerçants s'inquiètent de la réduction progressive des espaces de stationnement en centre-ville, craignant une désertion de la clientèle au profit des centres commerciaux de banlieue.",
            question: "Selon le texte, quelle est la principale préoccupation exprimée par les commerçants du centre-ville ?",
            options: [
                { key: "A", text: "Le coût excessif des travaux d'aménagement pour les contribuables." },
                { key: "B", text: "Une diminution potentielle de leurs ventes due au manque de places pour stationner." },
                { key: "C", text: "L'augmentation des températures caniculaires devant leurs boutiques." },
                { key: "D", text: "La lenteur du déploiement des transports en commun par la municipalité." },
            ],
            correctAnswer: "B",
            explanation:
                "Le texte précise que les associations de commerçants « s'inquiètent de la réduction progressive des espaces de stationnement en centre-ville, craignant une désertion de la clientèle » (پاسخ صحیح گزینه B: نگرانی کسبه مرکز شهر از کاهش مشتریان به دلیل کم شدن جاهای پارک).",
        },
    ],
    "3": [
        {
            id: "tcf_ce_local_3",
            level: "Niveau C1/C2",
            passageTitle: "L'impact de l'intelligence artificielle sur l'édition universitaire",
            passageContent:
                "L'avènement des modèles génératifs de langage bouleverse les protocoles d'évaluation par les pairs dans les revues académiques. Si certains chercheurs louent un gain d'efficience sans précédent dans la synthèse documentaire, les comités de rédaction alertent sur le risque d'homogénéisation stylistique et d'affaiblissement de la pensée critique nuancée.",
            question: "Quelle est l'inquiétude formulée par les comités de rédaction ?",
            options: [
                { key: "A", text: "La disparition immédiate des revues imprimées." },
                { key: "B", text: "L'uniformisation du style et la régression de la rigueur critique." },
                { key: "C", text: "Le refus des auteurs de collaborer aux processus de relecture." },
                { key: "D", text: "L'augmentation exponentielle des coûts d'abonnement scientifique." },
            ],
            correctAnswer: "B",
            explanation:
                "Le texte pointe le risque d'« homogénéisation stylistique et d'affaiblissement de la pensée critique » (پاسخ صحیح گزینه B: یکنواخت شدن سبک نگارش و تضعیف تفکر انتقادی دقیق).",
        },
    ],
};

function resolveCorrectOptionIndex(options: string[], rawCorrect: string | string[] | undefined): number {
    const val = Array.isArray(rawCorrect) ? rawCorrect[0] : rawCorrect;
    if (!val) return 0;
    const clean = val.trim();
    const upper = clean.toUpperCase();
    if (upper === "A") return 0;
    if (upper === "B") return 1;
    if (upper === "C") return 2;
    if (upper === "D") return 3;
    const exactIdx = options.findIndex((o) => o.trim().toLowerCase() === clean.toLowerCase());
    if (exactIdx !== -1) return exactIdx;
    const num = Number(clean);
    if (!Number.isNaN(num) && num >= 0 && num < options.length) return num;
    return 0;
}

function getLevelMeta(taskId: string) {
    if (taskId === "1") {
        return {
            levelLabel: "Niveau 1 : Messages courts et annonces (A1–A2)",
            faLevelLabel: "سطح ۱ (A1/A2): پیام‌های کوتاه، ایمیل‌ها و اطلاعیه‌های شهری (سوالات ۱ تا ۱۰)",
            recommendedSeconds: 15 * 60, // 15 min
            durationBadge: "15 min • Questions 1 à 10 (A1/A2)",
        };
    }
    if (taskId === "2") {
        return {
            levelLabel: "Niveau 2 : Articles de presse et rapports (B1–B2)",
            faLevelLabel: "سطح ۲ (B1/B2): مقالات مطبوعاتی، گزارش‌های کاری و متون تحلیلی (سوالات ۱۱ تا ۲۹)",
            recommendedSeconds: 25 * 60, // 25 min
            durationBadge: "25 min • Questions 11 à 29 (B1/B2)",
        };
    }
    return {
        levelLabel: "Niveau 3 : Textes complexes et spécialisés (C1–C2)",
        faLevelLabel: "سطح ۳ (C1/C2): مقالات انتقادی، ادبی و آکادمیک پیشرفته (سوالات ۳۰ تا ۳۹)",
        recommendedSeconds: 20 * 60, // 20 min
        durationBadge: "20 min • Questions 30 à 39 (C1/C2)",
    };
}

function TcfReadingContent() {
    const params = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const taskId = (params?.taskId as string) || "1";
    const levelMeta = getLevelMeta(taskId);
    const seededItems = TCF_READING_ITEMS[taskId] || TCF_READING_ITEMS["1"];

    const { examMode, setExamMode, setPracticeMode, setActiveExam } = usePlatform();
    const urlMode = searchParams.get("mode");

    useEffect(() => {
        setActiveExam("TCF");
    }, [setActiveExam]);

    useEffect(() => {
        if (urlMode === "simulator" || urlMode === "simulation") {
            setPracticeMode("simulator");
            setExamMode("simulation");
        } else if (urlMode === "practice") {
            setPracticeMode("practice");
            setExamMode("practice");
        }
    }, [urlMode, setPracticeMode, setExamMode]);

    const isSimulation = examMode === "simulation";
    const modeQueryValue = isSimulation ? "simulator" : "practice";

    const initialQParam = searchParams.get("q");
    const [view, setView] = useState<"catalog" | "runner">(initialQParam !== null ? "runner" : "catalog");
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);

    // Multi-question selection state: subQuestionIdx -> selected option index (0..3)
    const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
    const [checkedSingle, setCheckedSingle] = useState<Record<number, boolean>>({});
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [mobileTab, setMobileTab] = useState<"passage" | "questions">("passage");

    // Countdown timer state
    const [remainingSeconds, setRemainingSeconds] = useState(levelMeta.recommendedSeconds);
    const [isTimerPaused, setIsTimerPaused] = useState(false);

    const resetQuestionState = (q?: ExamQuestion) => {
        setSelectedAnswers({});
        setCheckedSingle({});
        setIsSubmitted(false);
        setIsTimerPaused(false);
        setRemainingSeconds(q?.duration_seconds || levelMeta.recommendedSeconds);
    };

    const handleSwitchMode = (targetSim: boolean) => {
        const nextMode = targetSim ? "simulator" : "practice";
        setPracticeMode(nextMode);
        setExamMode(targetSim ? "simulation" : "practice");
        resetQuestionState(questions[currentIndex]);
        const nextParams = new URLSearchParams(searchParams?.toString() || "");
        nextParams.set("mode", nextMode);
        router.replace(`${window.location.pathname}?${nextParams.toString()}`, { scroll: false });
    };

    useEffect(() => {
        let alive = true;
        setIsLoading(true);
        loadQuestionsByTask("tcf", "reading", taskId).then((items) => {
            if (alive) {
                const convertedSeeded: ExamQuestion[] = seededItems.map((s) => ({
                    id: s.id,
                    exam_type: "tcf",
                    skill: "reading",
                    task_code: `tcf_ce${taskId}`,
                    title: s.passageTitle,
                    task_title: levelMeta.levelLabel,
                    difficulty: taskId === "1" ? "Easy" : taskId === "2" ? "Medium" : "Hard",
                    duration_seconds: levelMeta.recommendedSeconds,
                    content: {
                        passage_text: s.passageContent,
                        prompt_text: s.question,
                        options: s.options.map((o) => o.text),
                        correct_answer: s.options.find((o) => o.key === s.correctAnswer)?.text || s.correctAnswer,
                        explanation_fa: s.explanation,
                    },
                }));
                const seenIds = new Set(items.map((i) => i.id));
                const merged = [...items, ...convertedSeeded.filter((c) => !seenIds.has(c.id))];
                const finalQuestions = merged.length > 0 ? merged : convertedSeeded;
                setQuestions(finalQuestions);
                setIsLoading(false);
                if (finalQuestions.length > 0) {
                    const startIdx = initialQParam !== null ? Math.min(Number(initialQParam) || 0, finalQuestions.length - 1) : 0;
                    setCurrentIndex(startIdx);
                    setRemainingSeconds(finalQuestions[startIdx]?.duration_seconds || levelMeta.recommendedSeconds);
                }
            }
        });
        return () => {
            alive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [taskId]);

    useEffect(() => {
        if (view === "runner" && typeof window !== "undefined") {
            window.scrollTo({ top: 0, behavior: "instant" });
        }
    }, [view, currentIndex]);

    const currentQ = questions[currentIndex];

    // Normalize sub-questions so both multi-question `mcq_items` and single-question items work seamlessly
    const normalizedMcqList = React.useMemo(() => {
        if (!currentQ) return [];
        const items = currentQ.content?.mcq_items;
        if (items && items.length > 0) {
            return items.map((m, idx) => {
                const opts = m.options && m.options.length > 0 ? m.options : ["Option A", "Option B", "Option C", "Option D"];
                return {
                    idx,
                    prompt: m.prompt,
                    options: opts,
                    correctIdx: resolveCorrectOptionIndex(opts, m.correct_answer),
                    explanation: m.explanation_fa || currentQ.content?.explanation_fa || "Réponse validée selon le barème officiel FEI.",
                };
            });
        }
        const rawOpts = (currentQ.content?.options || ["Option A", "Option B", "Option C", "Option D"]) as string[];
        return [
            {
                idx: 0,
                prompt: currentQ.content?.prompt_text || "Choisissez la bonne réponse :",
                options: rawOpts,
                correctIdx: resolveCorrectOptionIndex(rawOpts, currentQ.content?.correct_answer),
                explanation: currentQ.content?.explanation_fa || "Réponse validée selon le barème officiel FEI.",
            },
        ];
    }, [currentQ]);

    const handleValidateAll = React.useCallback(() => {
        if (isSubmitted) return;
        setIsSubmitted(true);
        if (currentQ?.id) {
            markQuestionAsSolved(currentQ.id);
            let correctCount = 0;
            for (const qItem of normalizedMcqList) {
                if (selectedAnswers[qItem.idx] === qItem.correctIdx) {
                    correctCount++;
                }
            }
            const total = Math.max(normalizedMcqList.length, 1);
            const pct = Math.round((correctCount / total) * 100);
            const nclc = pct >= 85 ? "NCLC 9–10" : pct >= 70 ? "NCLC 7–8" : pct >= 50 ? "NCLC 5–6" : "NCLC 4";
            recordLocalQuestionAttempt({
                questionId: currentQ.id,
                score: pct,
                benchmarkLevel: nclc,
                exam: "tcf-canada",
            });
        }
    }, [isSubmitted, currentQ?.id, normalizedMcqList, selectedAnswers]);

    // Countdown timer effect
    useEffect(() => {
        if (view !== "runner" || isSubmitted) return;
        if (!isSimulation && isTimerPaused) return;
        if (remainingSeconds <= 0) {
            handleValidateAll();
            return;
        }
        const timer = setInterval(() => {
            setRemainingSeconds((s) => Math.max(0, s - 1));
        }, 1000);
        return () => clearInterval(timer);
    }, [view, isSubmitted, isSimulation, isTimerPaused, remainingSeconds, handleValidateAll]);

    const formatTimer = (sec: number) => {
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return `${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;
    };

    const handleStartPractice = (idx: number, _q: ExamQuestion) => {
        if (!questions[idx]) return;
        setCurrentIndex(idx);
        resetQuestionState(questions[idx]);
        setView("runner");
        try {
            window.history.pushState(null, "", `${window.location.pathname}?q=${idx}&mode=${modeQueryValue}`);
        } catch {}
    };

    const handleBackToList = () => {
        setView("catalog");
        try {
            window.history.pushState(null, "", `${window.location.pathname}?mode=${modeQueryValue}`);
        } catch {}
    };

    const handleSelectIndex = (idx: number) => {
        if (!questions[idx]) return;
        setCurrentIndex(idx);
        resetQuestionState(questions[idx]);
        try {
            window.history.replaceState(null, "", `${window.location.pathname}?q=${idx}&mode=${modeQueryValue}`);
        } catch {}
    };

    const handleSelectOption = (qIdx: number, optIdx: number) => {
        if (isSubmitted) return;
        if (!isSimulation && checkedSingle[qIdx]) return;
        setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }));
    };

    const optionLetters = ["A", "B", "C", "D"];
    const answeredCount = Object.keys(selectedAnswers).length;
    const correctTotal = normalizedMcqList.filter((q) => selectedAnswers[q.idx] === q.correctIdx).length;

    // If Catalog View: Render Question Catalog
    if (view === "catalog") {
        return (
            <div className="space-y-4">
                <div className="max-w-5xl mx-auto px-4 pt-4">
                    <div
                        className={`rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                            isSimulation
                                ? "bg-rose-950/10 border-rose-500/40 dark:bg-rose-950/25"
                                : "bg-indigo-950/10 border-indigo-500/35 dark:bg-indigo-950/25"
                        }`}
                    >
                        <div className="flex items-center gap-2 text-xs font-bold" dir="rtl">
                            {isSimulation ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-600 text-white">
                                    <ShieldAlert className="w-3.5 h-3.5" />
                                    شبیه‌ساز رسمی درک مطلب TCF Canada ({levelMeta.durationBadge})
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-600 text-white">
                                    <Sparkles className="w-3.5 h-3.5" />
                                    مود تمرینی آزاد درک مطلب (بررسی تکی سوالات + درسنامه فارسی + کنترل تایمر)
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-1.5 bg-[var(--theme-surface)] p-1 rounded-xl border border-[var(--card-border)]">
                            <button
                                type="button"
                                onClick={() => handleSwitchMode(false)}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                                    !isSimulation ? "bg-indigo-600 text-white" : "text-[var(--text-muted)]"
                                }`}
                            >
                                🎯 تمرینی آزاد
                            </button>
                            <button
                                type="button"
                                onClick={() => handleSwitchMode(true)}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                                    isSimulation ? "bg-rose-600 text-white" : "text-[var(--text-muted)]"
                                }`}
                            >
                                🏛️ شبیه‌ساز رسمی
                            </button>
                        </div>
                    </div>
                </div>

                <TaskQuestionCatalog
                    exam="tcf-canada"
                    skill="reading"
                    taskId={taskId}
                    taskTitle={levelMeta.levelLabel}
                    taskTitleFa={levelMeta.faLevelLabel}
                    taskBadge={`TCF Canada CE • Niveau ${taskId}`}
                    taskBadgeFa={`TCF کانادا • بخش خواندن سطح ${taskId}`}
                    taskDuration={levelMeta.durationBadge}
                    taskDescription="Épreuve officielle de Compréhension Écrite (39 QCM au total en 60 minutes, 4 choix A–D avec une seule réponse exacte)."
                    questions={questions}
                    isLoading={isLoading}
                    backHref={`/practice/tcf-canada?skill=reading&mode=${modeQueryValue}`}
                    onStartPractice={handleStartPractice}
                />
            </div>
        );
    }

    // Runner View
    return (
        <div className="flex-1 flex flex-col gap-5 max-w-5xl w-full mx-auto px-4 py-4">
            {/* Mode Switcher Bar */}
            <div
                className={`rounded-2xl border p-3 flex flex-wrap items-center justify-between gap-3 ${
                    isSimulation
                        ? "bg-rose-950/10 border-rose-500/40 dark:bg-rose-950/25"
                        : "bg-indigo-950/10 border-indigo-500/35 dark:bg-indigo-950/25"
                }`}
            >
                <div className="flex items-center gap-2 flex-wrap" dir="rtl">
                    {isSimulation ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold bg-rose-600 text-white">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            مود شبیه‌ساز رسمی (FEI Strict)
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold bg-indigo-600 text-white">
                            <Sparkles className="w-3.5 h-3.5" />
                            مود تمرینی آزاد (Open Practice)
                        </span>
                    )}
                    <span className="text-xs text-[var(--text-muted)]">
                        {isSimulation
                            ? "تایمر بدون توقف • نمایش پاسخنامه فقط پس از ثبت نهایی بخش"
                            : "امکان بررسی تکی هر سوال، مشاهده فوری تحلیل فارسی و توقف/ریست تایمر"}
                    </span>
                </div>
                <div className="flex items-center gap-1.5 bg-[var(--theme-surface)] p-1 rounded-xl border border-[var(--card-border)]">
                    <button
                        type="button"
                        onClick={() => handleSwitchMode(false)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                            !isSimulation ? "bg-indigo-600 text-white" : "text-[var(--text-muted)]"
                        }`}
                    >
                        🎯 تمرینی آزاد
                    </button>
                    <button
                        type="button"
                        onClick={() => handleSwitchMode(true)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                            isSimulation ? "bg-rose-600 text-white" : "text-[var(--text-muted)]"
                        }`}
                    >
                        🏛️ شبیه‌ساز رسمی
                    </button>
                </div>
            </div>

            {/* Question Navigator Carousel with Back to List Button */}
            {questions.length > 0 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    exam="tcf-canada"
                    questionId={currentQ?.id}
                    isPrediction={currentQ?.is_prediction}
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                />
            )}

            {/* Barre de navigation de la question + Minuteur officiel */}
            <div className="ui-card p-4 rounded-xl flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div className="flex items-center gap-3 flex-wrap">
                    <span className="px-2.5 py-1 bg-[var(--theme-primary)] text-white text-xs font-bold rounded">
                        Document {currentIndex + 1} / {questions.length}
                    </span>
                    <span className="text-xs font-bold text-[#C5A059] uppercase tracking-wider">
                        {levelMeta.levelLabel}
                    </span>
                </div>

                <div className="flex items-center gap-2.5">
                    {!isSimulation && (
                        <>
                            <button
                                type="button"
                                onClick={() => setIsTimerPaused((p) => !p)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 cursor-pointer"
                            >
                                {isTimerPaused ? <Play className="w-3.5 h-3.5 text-emerald-500" /> : <Pause className="w-3.5 h-3.5 text-amber-500" />}
                                <span>{isTimerPaused ? "ادامه" : "توقف"}</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => resetQuestionState(currentQ)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 cursor-pointer"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>ریست</span>
                            </button>
                        </>
                    )}
                    <div
                        className={`flex items-center gap-1.5 px-3 py-1 rounded-lg border font-mono text-xs font-bold ${
                            remainingSeconds <= 120
                                ? "bg-rose-50 dark:bg-rose-950/50 border-rose-400 text-rose-600 animate-pulse"
                                : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-[var(--text-main)]"
                        }`}
                    >
                        <Clock className="w-3.5 h-3.5" />
                        <span>{formatTimer(remainingSeconds)}</span>
                    </div>
                </div>
            </div>

            {/* Mobile Segmented View Switcher (< lg) */}
            <div className="lg:hidden sticky top-16 z-20 bg-[var(--card-bg)]/95 backdrop-blur-md p-1.5 rounded-xl border border-[var(--card-border)] shadow-sm flex items-center gap-1.5">
                <button
                    type="button"
                    onClick={() => setMobileTab("passage")}
                    className={`flex-1 min-h-[44px] py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation ${
                        mobileTab === "passage"
                            ? "bg-[var(--theme-primary)] text-white shadow-xs"
                            : "text-[var(--text-muted)] hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                >
                    <span>📄</span>
                    <span>Document / Texte</span>
                </button>
                <button
                    type="button"
                    onClick={() => setMobileTab("questions")}
                    className={`flex-1 min-h-[44px] py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation ${
                        mobileTab === "questions"
                            ? "bg-[var(--theme-primary)] text-white shadow-xs"
                            : "text-[var(--text-muted)] hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                >
                    <span>❓</span>
                    <span>Questions ({normalizedMcqList.length})</span>
                </button>
            </div>

            <div dir="ltr" className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1 min-h-[60dvh]">
                {/* Colonne gauche : Document / Texte */}
                <div
                    className={`lg:col-span-7 ui-card p-6 rounded-2xl shadow-xs space-y-4 ${
                        mobileTab === "passage" ? "block" : "hidden lg:block"
                    }`}
                >
                    <div className="flex items-center gap-2 pb-3 border-b border-[var(--card-border)]">
                        <BookOpen className="w-4 h-4 text-[var(--theme-primary)]" />
                        <h2 className="text-sm font-bold text-[var(--text-main)]">
                            {currentQ?.title || "Document de compréhension écrite"}
                        </h2>
                    </div>

                    {(currentQ?.content?.image_url || currentQ?.metadata?.image_url) && (
                        <div className="w-full flex flex-col items-center justify-center rounded-xl border border-[var(--card-border)] bg-white dark:bg-slate-950/60 p-3 shadow-xs">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={currentQ?.content?.image_url || currentQ?.metadata?.image_url}
                                alt={currentQ?.title || "Document visuel TCF"}
                                className="max-h-[420px] w-auto object-contain rounded-lg"
                            />
                        </div>
                    )}

                    {currentQ?.content?.passage_text && (
                        <div
                            data-selectable-study-text="true"
                            data-study-unlocked={isSubmitted ? "true" : undefined}
                            className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-[var(--card-border)] text-sm text-[var(--text-main)] leading-relaxed font-serif whitespace-pre-line"
                            dir="ltr"
                        >
                            {currentQ.content.passage_text}
                        </div>
                    )}
                </div>

                {/* Colonne droite : Questions et QCM A, B, C, D */}
                <div
                    className={`lg:col-span-5 ui-card p-6 rounded-2xl shadow-xs flex flex-col justify-between space-y-5 ${
                        mobileTab === "questions" ? "flex" : "hidden lg:flex"
                    }`}
                >
                    <div className="space-y-6">
                        {normalizedMcqList.map((qItem, qIdx) => {
                            const selectedIdx = selectedAnswers[qIdx];
                            const isRevealed = isSubmitted || (!isSimulation && Boolean(checkedSingle[qIdx]));

                            return (
                                <div
                                    key={qIdx}
                                    className="space-y-3 pb-4 border-b border-slate-100 dark:border-slate-800 last:border-b-0"
                                >
                                    <div className="space-y-1" dir="ltr">
                                        <span className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
                                            Question {qIdx + 1} sur {normalizedMcqList.length} :
                                        </span>
                                        <p className="text-sm font-bold text-[var(--text-main)] leading-snug">
                                            {qItem.prompt}
                                        </p>
                                    </div>

                                    {/* Options A, B, C, D */}
                                    <div className="space-y-2 pt-1" dir="ltr">
                                        {qItem.options.map((optText, optIdx) => {
                                            const letter = optionLetters[optIdx] || String(optIdx + 1);
                                            const isSelected = selectedIdx === optIdx;
                                            const isCorrect = optIdx === qItem.correctIdx;

                                            let borderClass =
                                                "border-[var(--card-border)] hover:border-[var(--theme-primary)] hover:bg-slate-50 dark:hover:bg-slate-800";
                                            const bgClass = "bg-[var(--card-bg)]";

                                            if (isRevealed) {
                                                if (isCorrect) {
                                                    borderClass =
                                                        "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-200 font-medium";
                                                } else if (isSelected && !isCorrect) {
                                                    borderClass =
                                                        "border-rose-400 bg-rose-50 dark:bg-rose-950/60 text-rose-950 dark:text-rose-200";
                                                }
                                            } else if (isSelected) {
                                                borderClass =
                                                    "border-[var(--theme-primary)] bg-[var(--theme-surface)] text-[var(--theme-primary)] font-medium shadow-2xs";
                                            }

                                            return (
                                                <button
                                                    key={optIdx}
                                                    type="button"
                                                    onClick={() => handleSelectOption(qIdx, optIdx)}
                                                    className={`w-full text-left p-3 min-h-[44px] rounded-xl border transition flex items-start gap-3 text-xs leading-relaxed cursor-pointer touch-manipulation ${borderClass} ${bgClass}`}
                                                >
                                                    <span
                                                        className={`w-6 h-6 rounded-md flex items-center justify-center font-bold shrink-0 text-xs ${
                                                            isSelected
                                                                ? "bg-[var(--theme-primary)] text-white"
                                                                : "bg-slate-100 dark:bg-slate-800 text-[var(--text-main)]"
                                                        }`}
                                                    >
                                                        {letter}
                                                    </span>
                                                    <span className="flex-1 mt-0.5">{optText}</span>
                                                    {isRevealed && isCorrect && (
                                                        <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                                                    )}
                                                    {isRevealed && isSelected && !isCorrect && (
                                                        <X className="w-4 h-4 text-rose-600 shrink-0" />
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {/* Single Question Check Button in Practice Mode */}
                                    {!isSimulation && !isRevealed && selectedIdx !== undefined && (
                                        <div className="flex justify-end pt-1">
                                            <button
                                                type="button"
                                                onClick={() => setCheckedSingle((prev) => ({ ...prev, [qIdx]: true }))}
                                                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 hover:bg-indigo-600/25 transition cursor-pointer"
                                            >
                                                ✓ بررسی تکی این سوال
                                            </button>
                                        </div>
                                    )}

                                    {/* Explication pédagogique après validation */}
                                    {isRevealed && (
                                        <div
                                            className="p-3.5 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-[var(--card-border)] text-xs text-[var(--text-main)] leading-relaxed space-y-1.5"
                                            dir="rtl"
                                        >
                                            <div className="flex items-center justify-between font-bold text-[var(--theme-primary)]">
                                                <span className="flex items-center gap-1.5">
                                                    <HelpCircle className="w-4 h-4" />
                                                    تحلیل و پاسخ تشریحی (گزینه صحیح:{" "}
                                                    {optionLetters[qItem.correctIdx] || "A"}):
                                                </span>
                                            </div>
                                            <p>{qItem.explanation}</p>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    {/* Score Summary & Action Footer */}
                    <div className="pt-4 border-t border-[var(--card-border)] space-y-3">
                        {isSubmitted && (
                            <div
                                className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between text-xs font-bold text-emerald-800 dark:text-emerald-200"
                                dir="rtl"
                            >
                                <span>
                                    نتیجه این متن: {correctTotal} از {normalizedMcqList.length} پاسخ صحیح
                                </span>
                                <span className="font-mono">
                                    {Math.round((correctTotal / Math.max(normalizedMcqList.length, 1)) * 100)}%
                                </span>
                            </div>
                        )}

                        <div className="flex items-center justify-between gap-2">
                            {!isSubmitted ? (
                                <button
                                    type="button"
                                    disabled={answeredCount === 0}
                                    onClick={handleValidateAll}
                                    className={`w-full py-2.5 rounded-xl font-bold text-xs transition ${
                                        answeredCount > 0
                                            ? "bg-[var(--theme-primary)] hover:opacity-90 text-white cursor-pointer"
                                            : "bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed"
                                    }`}
                                >
                                    Valider mes réponses ({answeredCount}/{normalizedMcqList.length}) • ثبت و مشاهده پاسخنامه
                                </button>
                            ) : (
                                <div className="w-full flex items-center gap-2">
                                    {!isSimulation && (
                                        <button
                                            type="button"
                                            onClick={() => resetQuestionState(currentQ)}
                                            className="flex-1 py-2.5 rounded-xl font-bold text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 cursor-pointer"
                                        >
                                            ↺ تمرین مجدد
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (currentIndex < questions.length - 1) {
                                                handleSelectIndex(currentIndex + 1);
                                            } else {
                                                handleBackToList();
                                            }
                                        }}
                                        className="flex-1 py-2.5 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
                                    >
                                        {currentIndex < questions.length - 1
                                            ? "Document suivant (متن بعدی) →"
                                            : "Retour à la liste (بازگشت به فهرست)"}
                                    </button>
                                </div>
                            )}
                        </div>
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
                    exam="tcf-canada"
                    questionId={currentQ?.id}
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

export default function TcfReadingTaskPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Chargement de l&apos;épreuve CE...</div>}>
            <TcfReadingContent />
        </Suspense>
    );
}
