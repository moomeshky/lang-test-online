"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
    Headphones,
    Check,
    X,
    ShieldAlert,
    Sparkles,
    Clock,
    Pause,
    Play,
    RotateCcw,
    Eye,
    EyeOff,
    HelpCircle,
} from "lucide-react";
import StrictExamAudioPlayer from "@/components/common/StrictExamAudioPlayer";
import { TtsButton } from "@/components/practice/shared";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import { usePlatform } from "@/components/PlatformContext";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { recordLocalQuestionAttempt } from "@/lib/submissionsRepo";
import { loadQuestionsByTask, type ExamQuestion } from "@/lib/questionsRepo";

interface TefListeningItem {
    id: string;
    section: string;
    title: string;
    audioTranscript: string;
    question: string;
    options: { key: "A" | "B" | "C" | "D"; text: string }[];
    correctAnswer: "A" | "B" | "C" | "D";
    explanation: string;
}

const TEF_LISTENING_ITEMS: Record<string, TefListeningItem[]> = {
    "1": [
        {
            id: "tef_co_local_1",
            section: "Section 1 : Dialogues illustrés, Messages vocaux & Annonces (A2–B1)",
            title: "Message sur répondeur : Clinique dentaire Saint-Laurent",
            audioTranscript:
                "Bonjour madame Tremblay, ici Martin de la clinique dentaire Saint-Laurent. Je vous appelle pour vous rappeler votre rendez-vous de contrôle prévu demain mardi à quatorze heures trente avec le docteur Gagnon. En cas d'empêchement, merci de nous contacter au moins vingt-quatre heures à l'avance pour éviter des frais d'annulation. Bonne journée.",
            question: "Quel est l'objet principal de cet appel téléphonique ?",
            options: [
                { key: "A", text: "Informer la patiente d'une augmentation des tarifs de la clinique." },
                { key: "B", text: "Confirmer un rendez-vous médical et rappeler les conditions d'annulation." },
                { key: "C", text: "Demander le règlement immédiat d'une facture impayée." },
                { key: "D", text: "Annuler définitivement la consultation du docteur Gagnon." },
            ],
            correctAnswer: "B",
            explanation:
                "Le secrétaire de la clinique contacte la patiente pour lui « rappeler son rendez-vous de contrôle prévu demain » et précise de prévenir 24 h à l'avance (پاسخ صحیح گزینه B: یادآوری وقت ویزیت دندانپزشکی و شرایط لغو).",
        },
    ],
    "2": [
        {
            id: "tef_co_local_2",
            section: "Section 2 : Sondages radio, Micro-trottoirs & Chroniques (B1–B2)",
            title: "Chronique radio-circulation : Carambolage sur l'autoroute 40",
            audioTranscript:
                "Ici Radio-Circulation Montréal. Un important carambolage impliquant trois véhicules perturbe présentement la circulation sur l'autoroute 40 Ouest, à la hauteur du boulevard Saint-Michel. Deux voies sur trois sont retranchées. Les services d'urgence sont déjà sur place. Prévoyez un délai supplémentaire d'au moins 35 minutes ou empruntez le réseau secondaire.",
            question: "Quelle recommandation est donnée aux usagers de la route ?",
            options: [
                { key: "A", text: "Accélérer pour dégager la zone avant l'intervention policière." },
                { key: "B", text: "Prévoir un retard important ou choisir un itinéraire alternatif." },
                { key: "C", text: "Faire demi-tour immédiatement sur l'autoroute." },
                { key: "D", text: "Attendre la réouverture complète de la voie ferrée voisine." },
            ],
            correctAnswer: "B",
            explanation:
                "L'annonce conseille : « Prévoyez un délai supplémentaire d'au moins 35 minutes ou empruntez le réseau secondaire » (پاسخ صحیح گزینه B: پیش‌بینی تاخیر حداقل ۳۵ دقیقه‌ای یا استفاده از مسیرهای فرعی).",
        },
    ],
    "3": [
        {
            id: "tef_co_local_3",
            section: "Section 3 : Interviews approfondies, Reportages & Phrases rapides (B2–C1)",
            title: "Entretien sociologique : Les zones à faibles émissions",
            audioTranscript:
                "Dans notre grand dossier sur la transition énergétique, nous recevons le sociologue Marc Delorme. Selon ses enquêtes récentes, l'adhésion populaire aux zones à faibles émissions reste tributaire des alternatives de transport collectif mises à la disposition des banlieusards modestes. Sans subventions directes aux ménages précaires, la mesure risque de creuser les inégalités territoriales.",
            question: "Quelle condition est jugée indispensable pour faire accepter les zones à faibles émissions ?",
            options: [
                { key: "A", text: "L'interdiction immédiate de tout véhicule diesel en milieu urbain." },
                { key: "B", text: "Le renforcement des transports collectifs et des aides financières aux ménages modestes." },
                { key: "C", text: "La suppression pure et simple des péages en périphérie." },
                { key: "D", text: "La diminution de la taxation sur les carburants fossiles." },
            ],
            correctAnswer: "B",
            explanation:
                "L'intervenant souligne que l'adhésion dépend « des alternatives de transport collectif » et de « subventions directes aux ménages précaires » (پاسخ صحیح گزینه B: تقویت حمل‌ونقل عمومی و کمک‌های مالی مستقیم به خانوارهای کم‌درآمد).",
        },
    ],
};

function normalizeSectionKey(rawTaskId: string): "1" | "2" | "3" {
    const clean = rawTaskId.trim().toLowerCase();
    if (clean === "2" || clean === "tef_co2" || clean.includes("t2") || clean.includes("sec2") || clean.includes("secb")) {
        return "2";
    }
    if (clean === "3" || clean === "tef_co3" || clean.includes("t3") || clean.includes("sec3") || clean.includes("secc")) {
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

function getListeningSectionMeta(sectionKey: "1" | "2" | "3") {
    if (sectionKey === "1") {
        return {
            levelLabel: "Section 1 : Dialogues illustrés, Messages vocaux & Annonces (A2–B1)",
            faLevelLabel: "بخش ۱ (A2/B1): مکالمات تصویری، پیام‌های منشی تلفنی و اطلاعیه‌های عمومی (سوالات ۱ تا ۱۴)",
            recommendedSeconds: 12 * 60,
            durationBadge: "12 min • Questions 1 à 14 • Sans points négatifs",
        };
    }
    if (sectionKey === "2") {
        return {
            levelLabel: "Section 2 : Sondages radio, Micro-trottoirs & Chroniques (B1–B2)",
            faLevelLabel: "بخش ۲ (B1/B2): نظرسنجی‌های خیابانی (Micro-trottoir) و برنامه‌های رادیویی (سوالات ۱۵ تا ۲۸)",
            recommendedSeconds: 14 * 60,
            durationBadge: "14 min • Questions 15 à 28 • Sans points négatifs",
        };
    }
    return {
        levelLabel: "Section 3 : Interviews approfondies, Reportages & Phrases rapides (B2–C1)",
        faLevelLabel: "بخش ۳ (B2/C1): مصاحبه‌های تحلیلی، گزارش‌های تخصصی و جملات سریع (سوالات ۲۹ تا ۴۰)",
        recommendedSeconds: 14 * 60,
        durationBadge: "14 min • Questions 29 à 40 • Sans points négatifs",
    };
}

function TefListeningContent() {
    const params = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const rawTaskId = decodeURIComponent((params?.taskId as string) || "1");
    const sectionKey = normalizeSectionKey(rawTaskId);
    const levelMeta = getListeningSectionMeta(sectionKey);
    const seededItems = TEF_LISTENING_ITEMS[sectionKey] || TEF_LISTENING_ITEMS["1"];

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
    const isDirectQuestionId = !["1", "2", "3", "tef_co1", "tef_co2", "tef_co3", "tef_co"].includes(rawTaskId.toLowerCase());
    const [view, setView] = useState<"catalog" | "runner">(
        initialQParam !== null || isDirectQuestionId ? "runner" : "catalog"
    );
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);

    const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
    const [checkedSingle, setCheckedSingle] = useState<Record<number, boolean>>({});
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [showTranscriptInPractice, setShowTranscriptInPractice] = useState(false);
    const [remainingSeconds, setRemainingSeconds] = useState(levelMeta.recommendedSeconds);
    const [isTimerPaused, setIsTimerPaused] = useState(false);

    const resetQuestionState = (q?: ExamQuestion) => {
        setSelectedAnswers({});
        setCheckedSingle({});
        setIsSubmitted(false);
        setShowTranscriptInPractice(false);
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
        loadQuestionsByTask("tef", "listening", sectionKey).then((items) => {
            if (alive) {
                const convertedSeeded: ExamQuestion[] = seededItems.map((s) => ({
                    id: s.id,
                    exam_type: "tef",
                    skill: "listening",
                    task_code: `tef_co${sectionKey}`,
                    title: s.title,
                    task_title: levelMeta.levelLabel,
                    difficulty: sectionKey === "1" ? "Easy" : sectionKey === "2" ? "Medium" : "Hard",
                    duration_seconds: levelMeta.recommendedSeconds,
                    content: {
                        audio_script: s.audioTranscript,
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
    const audioText = currentQ?.content?.audio_script || currentQ?.content?.passage_text || "";
    const audioSpeakers = currentQ?.content?.audio_speakers || "Voix canadienne / standard (fr-CA)";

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
                        "Réponse validée selon le document sonore officiel CCI Paris.",
                };
            });
        }
        const rawOpts = (currentQ.content?.options || ["Option A", "Option B", "Option C", "Option D"]) as string[];
        return [
            {
                idx: 0,
                prompt: currentQ.content?.prompt_text || "Quelle est la bonne réponse selon l'enregistrement ?",
                options: rawOpts,
                correctIdx: resolveCorrectOptionIndex(rawOpts, currentQ.content?.correct_answer),
                explanation:
                    currentQ.content?.explanation_fa ||
                    "Réponse validée selon le document sonore officiel CCI Paris.",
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
            window.history.pushState(null, "", `/practice/tef-canada/listening/${sectionKey}?q=${idx}&mode=${modeQueryValue}`);
        } catch {}
    };

    const handleBackToList = () => {
        setView("catalog");
        try {
            window.history.pushState(null, "", `/practice/tef-canada/listening/${sectionKey}?mode=${modeQueryValue}`);
        } catch {}
    };

    const handleSelectIndex = (idx: number) => {
        if (!questions[idx]) return;
        setCurrentIndex(idx);
        resetQuestionState(questions[idx]);
        try {
            window.history.replaceState(null, "", `/practice/tef-canada/listening/${sectionKey}?q=${idx}&mode=${modeQueryValue}`);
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
                                    شبیه‌ساز رسمی شنیداری TEF Canada (پخش تک‌بار صوت • {levelMeta.durationBadge})
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-600 text-white">
                                    <Sparkles className="w-3.5 h-3.5" />
                                    مود تمرینی آزاد شنیداری (پخش نامحدود با تنظیم سرعت + نمایش متن مکالمه + بررسی تکی)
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
                    skill="listening"
                    taskId={sectionKey}
                    taskTitle={levelMeta.levelLabel}
                    taskTitleFa={levelMeta.faLevelLabel}
                    taskBadge={`TEF Canada CO • Section ${sectionKey}`}
                    taskBadgeFa={`TEF کانادا • بخش شنیداری ${sectionKey}`}
                    taskDuration={levelMeta.durationBadge}
                    taskDescription="Épreuve officielle CCI Paris de Compréhension Orale (40 QCM en 40 minutes au total, 4 choix A–D, une seule écoute en mode examen, sans points négatifs : +1 pt / 0 pt)."
                    questions={questions}
                    isLoading={isLoading}
                    backHref={`/practice/tef-canada?skill=listening&mode=${modeQueryValue}`}
                    onStartPractice={handleStartPractice}
                />
            </div>
        );
    }

    return (
        <div className="flex-1 flex flex-col gap-5 max-w-4xl w-full mx-auto px-4 py-4">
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
                            ? "فقط ۱ بار پخش صوت (بدون تکرار) • عدم نمایش متن مکالمه تا پایان آزمون • بدون نمره منفی"
                            : "پخش نامحدود فایل صوتی با تنظیم سرعت (0.85x تا 1.15x) • مشاهده متن مکالمه در هر لحظه • بررسی تکی"}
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
            <div className="bg-[var(--card-bg)] p-4 rounded-xl border border-[var(--card-border)] flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div className="flex items-center gap-3 flex-wrap">
                    <span className="px-2.5 py-1 bg-[var(--theme-primary)] text-white text-xs font-bold rounded">
                        Écoute {currentIndex + 1} / {questions.length}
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
                            remainingSeconds <= 90
                                ? "bg-rose-50 dark:bg-rose-950/50 border-rose-400 text-rose-600 animate-pulse"
                                : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-[var(--text-main)]"
                        }`}
                    >
                        <Clock className="w-3.5 h-3.5" />
                        <span>{formatTimer(remainingSeconds)}</span>
                    </div>
                </div>
            </div>

            {/* Audio Player */}
            <div className="bg-[var(--card-bg)] p-6 rounded-2xl border border-[var(--card-border)] shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--card-border)]">
                    <div className="flex items-center gap-2">
                        <Headphones className="w-5 h-5 text-[var(--theme-primary)]" />
                        <h2 className="text-sm font-bold text-[var(--text-main)]">
                            {currentQ?.title || "Document sonore de l'épreuve CCI Paris"}
                        </h2>
                    </div>
                    <span className="text-xs text-[var(--text-muted)]">{audioSpeakers}</span>
                </div>

                {isSimulation ? (
                    <div className="space-y-2">
                        <StrictExamAudioPlayer
                            key={`${currentQ?.id || currentIndex}-sim`}
                            textPrompt={audioText}
                            voice="fr-CA-SylvieNeural"
                            label="Lancer l'écoute unique de l'enregistrement (1 seule écoute)"
                        />
                        <div
                            className="flex items-center gap-2 text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800/60"
                            dir="rtl"
                        >
                            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                            <span>
                                طبق استاندارد رسمی TEF Canada (CCI Paris)، فایل صوتی فقط یک بار پخش می‌شود، متن مکالمه تا پایان آزمون مخفی است و هیچ نمره منفی وجود ندارد.
                            </span>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <TtsButton
                                text={audioText}
                                label="Écouter / Réécouter le document sonore"
                                lang="fr-CA"
                                singlePlay={false}
                                hideSpeed={false}
                            />
                            <button
                                type="button"
                                onClick={() => setShowTranscriptInPractice((prev) => !prev)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 hover:bg-indigo-500/20 transition cursor-pointer"
                                dir="rtl"
                            >
                                {showTranscriptInPractice ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                <span>
                                    {showTranscriptInPractice
                                        ? "مخفی کردن متن مکالمه فرانسوی"
                                        : "نمایش متن مکالمه فرانسوی (Transcription Audio)"}
                                </span>
                            </button>
                        </div>

                        {showTranscriptInPractice && (
                            <div
                                data-selectable-study-text="true"
                                data-study-unlocked="true"
                                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-[var(--card-border)] text-xs leading-relaxed text-[var(--text-main)]"
                                dir="ltr"
                            >
                                <div className="font-bold text-indigo-600 dark:text-indigo-400 mb-1">
                                    📜 Transcription officielle du document sonore :
                                </div>
                                <p className="whitespace-pre-line">{audioText}</p>
                            </div>
                        )}
                    </div>
                )}

                {isSimulation && isSubmitted && audioText && (
                    <div
                        data-selectable-study-text="true"
                        data-study-unlocked="true"
                        className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-[var(--card-border)] text-xs leading-relaxed text-[var(--text-main)]"
                        dir="ltr"
                    >
                        <div className="font-bold text-[var(--theme-primary)] mb-1">
                            📜 Transcription du document sonore (déverrouillée après validation) :
                        </div>
                        <p className="whitespace-pre-line">{audioText}</p>
                    </div>
                )}
            </div>

            {/* QCM Section */}
            <div className="bg-[var(--card-bg)] p-6 rounded-2xl border border-[var(--card-border)] shadow-xs space-y-6" dir="ltr">
                {normalizedMcqList.map((qItem, qIdx) => {
                    const selectedIdx = selectedAnswers[qIdx];
                    const isRevealed = isSubmitted || (!isSimulation && Boolean(checkedSingle[qIdx]));

                    return (
                        <div
                            key={qIdx}
                            className="space-y-3 pb-5 border-b border-slate-100 dark:border-slate-800 last:border-b-0"
                        >
                            <div className="space-y-1">
                                <span className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
                                    Question {qIdx + 1} sur {normalizedMcqList.length} :
                                </span>
                                <p className="text-base font-bold text-[var(--text-main)]">{qItem.prompt}</p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {qItem.options.map((optText, optIdx) => {
                                    const letter = optionLetters[optIdx] || String(optIdx + 1);
                                    const isSelected = selectedIdx === optIdx;
                                    const isCorrect = optIdx === qItem.correctIdx;

                                    let borderClass =
                                        "border-[var(--card-border)] hover:border-[var(--theme-accent)] hover:bg-[var(--theme-surface)]";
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
                                            className={`text-left p-3.5 min-h-[44px] rounded-xl border transition flex items-start gap-3 text-xs leading-relaxed cursor-pointer touch-manipulation ${borderClass} ${bgClass}`}
                                        >
                                            <span
                                                className={`w-6 h-6 rounded-md flex items-center justify-center font-bold shrink-0 text-xs ${
                                                    isSelected
                                                        ? "bg-[var(--theme-primary)] text-white"
                                                        : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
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
                                <div className="flex justify-end pt-1" dir="rtl">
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
                                    className="p-3.5 bg-[var(--theme-surface)] border border-[var(--theme-accent)]/30 rounded-xl text-xs text-[var(--theme-primary)] leading-relaxed space-y-1"
                                    dir="rtl"
                                >
                                    <span className="font-bold flex items-center gap-1.5">
                                        <HelpCircle className="w-4 h-4" />
                                        تحلیل و پاسخ تشریحی (گزینه صحیح: {optionLetters[qItem.correctIdx] || "A"}):
                                    </span>
                                    <p>{qItem.explanation}</p>
                                </div>
                            )}
                        </div>
                    );
                })}

                {isSubmitted && (
                    <div
                        className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between text-xs font-bold text-emerald-800 dark:text-emerald-200"
                        dir="rtl"
                    >
                        <span>
                            نتیجه این فایل صوتی: {correctTotal} از {normalizedMcqList.length} پاسخ صحیح (بدون نمره منفی)
                        </span>
                        <span className="font-mono">
                            {Math.round((correctTotal / Math.max(normalizedMcqList.length, 1)) * 100)}%
                        </span>
                    </div>
                )}

                <div className="pt-4 border-t border-[var(--card-border)] flex items-center justify-between gap-2">
                    {!isSubmitted ? (
                        <button
                            type="button"
                            disabled={answeredCount === 0}
                            onClick={handleValidateAll}
                            className="w-full min-h-[44px] py-2.5 bg-[var(--theme-primary)] hover:opacity-90 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition active:scale-95 cursor-pointer shadow-2xs touch-manipulation flex items-center justify-center"
                        >
                            Valider mes réponses ({answeredCount}/{normalizedMcqList.length}) • ثبت و مشاهده پاسخنامه
                        </button>
                    ) : (
                        <div className="w-full flex items-center gap-2">
                            {!isSimulation && (
                                <button
                                    type="button"
                                    onClick={() => resetQuestionState(currentQ)}
                                    className="flex-1 min-h-[44px] py-2.5 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl transition active:scale-95 cursor-pointer touch-manipulation flex items-center justify-center"
                                >
                                    ↺ Recommencer (تمرین مجدد)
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
                                className="flex-1 min-h-[44px] py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl transition active:scale-95 cursor-pointer touch-manipulation flex items-center justify-center"
                            >
                                {currentIndex < questions.length - 1
                                    ? "Écoute suivante (فایل صوتی بعدی) →"
                                    : "Retour à la liste (بازگشت به فهرست)"}
                            </button>
                        </div>
                    )}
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

export default function TefListeningPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Chargement de la question audio TEF...</div>}>
            <TefListeningContent />
        </Suspense>
    );
}
