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

interface TefReadingItem {
    id: string;
    section: string;
    title: string;
    documentText: string;
    question: string;
    options: { key: "A" | "B" | "C" | "D"; text: string }[];
    correctAnswer: "A" | "B" | "C" | "D";
    explanation: string;
}

const TEF_READING_ITEMS: Record<string, TefReadingItem[]> = {
    "1": [
        {
            id: "tef_ce_local_1",
            section: "Section 1 : Documents quotidiens & Lecture rapide (A2–B1)",
            title: "L'essor du covoiturage électrique interurbain au Québec",
            documentText:
                "Face à la hausse des coûts des carburants et aux impératifs climatiques, le covoiturage interurbain connaît une croissance fulgurante entre Montréal, Québec et Sherbrooke. Plusieurs plateformes numériques québécoises mettent désormais en avant une flotte de véhicules 100 % électriques. Selon les premiers retours des usagers, l'économie financière atteint en moyenne 40 % par rapport au train ou à l'autocar traditionnel, tout en réduisant considérablement l'empreinte carbone des trajets professionnels hebdomadaires.",
            question: "D'après cet extrait, quel est l'avantage majeur souligné par les usagers du covoiturage électrique ?",
            options: [
                { key: "A", text: "Une gratuité totale des péages autoroutiers le week-end." },
                { key: "B", text: "Une réduction sensible de leurs dépenses de déplacement par rapport aux transports conventionnels." },
                { key: "C", text: "La garantie d'arriver plus vite qu'en train grande vitesse." },
                { key: "D", text: "L'attribution automatique de crédits d'impôt provinciaux pour chaque kilomètre parcouru." },
            ],
            correctAnswer: "B",
            explanation:
                "Le document mentionne explicitement : « l'économie financière atteint en moyenne 40 % par rapport au train ou à l'autocar traditionnel » (پاسخ صحیح گزینه B: صرفه‌جویی مالی حدود ۴۰ درصدی نسبت به قطار یا اتوبوس بین‌شهری).",
        },
    ],
    "2": [
        {
            id: "tef_ce_local_2",
            section: "Section 2 : Phrases lacunaires & Textes à trous (B1–B2)",
            title: "Phrases lacunaires : Règlement interne et vie professionnelle",
            documentText:
                "Complétez l'extrait suivant issu d'une note de service interne :\n\n« Compte tenu de la modernisation de nos serveurs informatiques prévue ce week-end, l'accès au portail intranet sera temporairement ________ du vendredi 20 h au dimanche midi. Nous prions l'ensemble des collaborateurs de bien vouloir sauvegarder leurs fichiers locaux avant leur départ. »",
            question: "Quel mot complète correctement l'espace vide dans cette note de service ?",
            options: [
                { key: "A", text: "suspendu" },
                { key: "B", text: "exaucé" },
                { key: "C", text: "répandu" },
                { key: "D", text: "épargné" },
            ],
            correctAnswer: "A",
            explanation:
                "On dit qu'un accès ou un service est « temporairement suspendu » (معلق / متوقف‌شده به صورت موقت). Les autres verbes ne conviennent pas au contexte.",
        },
    ],
    "3": [
        {
            id: "tef_ce_local_3",
            section: "Section 3 : Documents administratifs/pro & Articles de presse (B2–C1)",
            title: "Télétravail et productivité : vers un modèle hybride pérenne",
            documentText:
                "Les politiques de retour forcé au bureau suscitent de vives réticences parmi les cadres du secteur technologique montréalais. Si les dirigeants vantent la cohésion d'équipe et la sérendipité des rencontres informelles, les salariés mettent en avant un équilibre vie professionnelle-vie personnelle préservé et un gain de temps de transport inestimable. Plusieurs études universitaires récentes confirment d'ailleurs qu'une formule hybride souple — combinant deux jours de présence sur site et trois jours à distance — maximise à la fois la fidélisation des talents et le rendement opérationnel.",
            question: "Quel constat les études universitaires récentes dressent-elles au sujet du modèle hybride ?",
            options: [
                { key: "A", text: "Il entraîne une baisse inévitable du rendement opérationnel." },
                { key: "B", text: "Il favorise à la fois la rétention du personnel qualifié et l'efficacité au travail." },
                { key: "C", text: "Il oblige les entreprises à supprimer les bureaux physiques à Montréal." },
                { key: "D", text: "Il est rejeté par la majorité des cadres du secteur technologique." },
            ],
            correctAnswer: "B",
            explanation:
                "Le texte précise qu'une formule hybride souple « maximise à la fois la fidélisation des talents et le rendement opérationnel » (پاسخ صحیح گزینه B: حفظ نیروهای متخصص و افزایش بازدهی کاری).",
        },
    ],
};

function normalizeReadingSectionKey(rawTaskId: string): "1" | "2" | "3" {
    const clean = rawTaskId.trim().toLowerCase();
    if (clean === "2" || clean === "tef_ce2" || clean.includes("t2") || clean.includes("sec2") || clean.includes("secb")) {
        return "2";
    }
    if (clean === "3" || clean === "tef_ce3" || clean.includes("t3") || clean.includes("sec3") || clean.includes("secc")) {
        return "3";
    }
    return "1";
}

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

function getReadingSectionMeta(sectionKey: "1" | "2" | "3") {
    if (sectionKey === "1") {
        return {
            levelLabel: "Section 1 : Documents quotidiens (7 Q) & Lecture rapide de graphiques (5 Q)",
            faLevelLabel: "بخش ۱ (A2/B1): اسناد روزمره، اطلاعیه‌ها و خوانش سریع جدول‌ها و گراف‌ها (۱۲ سوال)",
            recommendedSeconds: 15 * 60,
            durationBadge: "15 min • 12 QCM • Sans points négatifs",
        };
    }
    if (sectionKey === "2") {
        return {
            levelLabel: "Section 2 : Phrases lacunaires & Textes à trous (10 Q)",
            faLevelLabel: "بخش ۲ (B1/B2): تکمیل جملات و متون ناقص واژگانی و ساختاری (۱۰ سوال)",
            recommendedSeconds: 15 * 60,
            durationBadge: "15 min • 10 QCM • Sans points négatifs",
        };
    }
    return {
        levelLabel: "Section 3 : Documents administratifs/pro (10 Q) & Articles de presse (8 Q)",
        faLevelLabel: "بخش ۳ (B2/C1): متون اداری، حرفه‌ای و مقالات تحلیلی مطبوعات (۱۸ سوال)",
        recommendedSeconds: 30 * 60,
        durationBadge: "30 min • 18 QCM • Sans points négatifs",
    };
}

function TefReadingContent() {
    const params = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const rawTaskId = decodeURIComponent((params?.taskId as string) || "1");
    const sectionKey = normalizeReadingSectionKey(rawTaskId);
    const levelMeta = getReadingSectionMeta(sectionKey);
    const seededItems = TEF_READING_ITEMS[sectionKey] || TEF_READING_ITEMS["1"];

    const { examMode, setExamMode, setPracticeMode, setActiveExam } = usePlatform();
    const urlMode = searchParams.get("mode");

    useEffect(() => {
        setActiveExam("TEF");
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
    const isDirectQuestionId = !["1", "2", "3", "tef_ce1", "tef_ce2", "tef_ce3", "tef_ce"].includes(rawTaskId.toLowerCase());
    const [view, setView] = useState<"catalog" | "runner">(
        initialQParam !== null || isDirectQuestionId ? "runner" : "catalog"
    );
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);

    const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
    const [checkedSingle, setCheckedSingle] = useState<Record<number, boolean>>({});
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [mobileTab, setMobileTab] = useState<"passage" | "questions">("passage");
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
        loadQuestionsByTask("tef", "reading", sectionKey).then((items) => {
            if (alive) {
                const convertedSeeded: ExamQuestion[] = seededItems.map((s) => ({
                    id: s.id,
                    exam_type: "tef",
                    skill: "reading",
                    task_code: `tef_ce${sectionKey}`,
                    title: s.title,
                    task_title: levelMeta.levelLabel,
                    difficulty: sectionKey === "1" ? "Easy" : sectionKey === "2" ? "Medium" : "Hard",
                    duration_seconds: levelMeta.recommendedSeconds,
                    content: {
                        passage_text: s.documentText,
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
                    const matchedByIdIdx = isDirectQuestionId
                        ? finalQuestions.findIndex((q) => q.id === rawTaskId)
                        : -1;
                    const startIdx =
                        matchedByIdIdx >= 0
                            ? matchedByIdIdx
                            : initialQParam !== null
                              ? Math.min(Number(initialQParam) || 0, finalQuestions.length - 1)
                              : 0;
                    setCurrentIndex(startIdx);
                    setRemainingSeconds(finalQuestions[startIdx]?.duration_seconds || levelMeta.recommendedSeconds);
                }
            }
        });
        return () => {
            alive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sectionKey, rawTaskId]);

    useEffect(() => {
        if (view === "runner" && typeof window !== "undefined") {
            window.scrollTo({ top: 0, behavior: "instant" });
        }
    }, [view, currentIndex]);

    const currentQ = questions[currentIndex];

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
                    explanation:
                        m.explanation_fa ||
                        currentQ.content?.explanation_fa ||
                        "Réponse validée selon le barème officiel CCI Paris.",
                };
            });
        }
        const rawOpts = (currentQ.content?.options || ["Option A", "Option B", "Option C", "Option D"]) as string[];
        return [
            {
                idx: 0,
                prompt: currentQ.content?.prompt_text || "Quelle est la bonne réponse selon le document ?",
                options: rawOpts,
                correctIdx: resolveCorrectOptionIndex(rawOpts, currentQ.content?.correct_answer),
                explanation:
                    currentQ.content?.explanation_fa ||
                    "Réponse validée selon le barème officiel CCI Paris.",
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
                exam: "tef-canada",
            });
        }
    }, [isSubmitted, currentQ?.id, normalizedMcqList, selectedAnswers]);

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
            window.history.pushState(null, "", `/practice/tef-canada/reading/${sectionKey}?q=${idx}&mode=${modeQueryValue}`);
        } catch {}
    };

    const handleBackToList = () => {
        setView("catalog");
        try {
            window.history.pushState(null, "", `/practice/tef-canada/reading/${sectionKey}?mode=${modeQueryValue}`);
        } catch {}
    };

    const handleSelectIndex = (idx: number) => {
        if (!questions[idx]) return;
        setCurrentIndex(idx);
        resetQuestionState(questions[idx]);
        try {
            window.history.replaceState(null, "", `/practice/tef-canada/reading/${sectionKey}?q=${idx}&mode=${modeQueryValue}`);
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
                                    شبیه‌ساز رسمی درک مطلب TEF Canada ({levelMeta.durationBadge})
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
                    exam="tef-canada"
                    skill="reading"
                    taskId={sectionKey}
                    taskTitle={levelMeta.levelLabel}
                    taskTitleFa={levelMeta.faLevelLabel}
                    taskBadge={`TEF Canada CE • Section ${sectionKey}`}
                    taskBadgeFa={`TEF کانادا • بخش خواندن ${sectionKey}`}
                    taskDuration={levelMeta.durationBadge}
                    taskDescription="Épreuve officielle CCI Paris de Compréhension Écrite (40 QCM au total en 60 minutes, 4 choix A–D, sans points négatifs : +1 pt / 0 pt)."
                    questions={questions}
                    isLoading={isLoading}
                    backHref={`/practice/tef-canada?skill=reading&mode=${modeQueryValue}`}
                    onStartPractice={handleStartPractice}
                />
            </div>
        );
    }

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
                            مود شبیه‌ساز رسمی (CCI Paris Strict)
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold bg-indigo-600 text-white">
                            <Sparkles className="w-3.5 h-3.5" />
                            مود تمرینی آزاد (Open Practice)
                        </span>
                    )}
                    <span className="text-xs text-[var(--text-muted)]">
                        {isSimulation
                            ? "تایمر بدون توقف • نمایش پاسخنامه فقط پس از ثبت نهایی بخش • بدون نمره منفی"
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

            {questions.length > 0 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    isPrediction={currentQ?.is_prediction}
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                />
            )}

            {/* Status & Timer Bar */}
            <div className="ui-card p-4 rounded-xl flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div className="flex items-center gap-3 flex-wrap">
                    <span className="px-2.5 py-1 bg-[var(--theme-primary)] text-white text-xs font-bold rounded">
                        Document {currentIndex + 1} / {questions.length}
                    </span>
                    <span className="text-xs font-bold text-[#D32F2F] dark:text-red-400 uppercase tracking-wider">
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
                                {isTimerPaused ? (
                                    <Play className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                    <Pause className="w-3.5 h-3.5 text-amber-500" />
                                )}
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
                {/* Left Column: Document / Passage */}
                <div
                    className={`lg:col-span-7 ui-card p-6 rounded-2xl shadow-xs space-y-4 ${
                        mobileTab === "passage" ? "block" : "hidden lg:block"
                    }`}
                >
                    <div className="flex items-center gap-2 pb-3 border-b border-[var(--card-border)]">
                        <BookOpen className="w-4 h-4 text-[var(--theme-primary)]" />
                        <h2 className="text-sm font-bold text-[var(--text-main)]">
                            {currentQ?.title || "Document TEF Canada (CCI Paris)"}
                        </h2>
                    </div>

                    {(currentQ?.content?.image_url || currentQ?.metadata?.image_url) && (
                        <div className="w-full flex flex-col items-center justify-center rounded-xl border border-[var(--card-border)] bg-white dark:bg-slate-950/60 p-3 shadow-xs">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={currentQ?.content?.image_url || currentQ?.metadata?.image_url}
                                alt={currentQ?.title || "Document visuel TEF"}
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

                {/* Right Column: Questions & Options */}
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
                                    نتیجه این متن: {correctTotal} از {normalizedMcqList.length} پاسخ صحیح (بدون نمره منفی)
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

            {questions.length > 1 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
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

export default function TefReadingPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Chargement de l&apos;épreuve CE TEF...</div>}>
            <TefReadingContent />
        </Suspense>
    );
}
