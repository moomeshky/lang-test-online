"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { BookOpen, CheckCircle, HelpCircle, ArrowRight, Check, X } from "lucide-react";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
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
            id: "1",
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
                "Le document annonce la mise en service de navettes d'autobus toutes les 10 minutes et invite les usagers à prévoir « un délai de trajet supplémentaire de 25 minutes ».",
        },
    ],
    "2": [
        {
            id: "2",
            level: "Niveau B1/B2",
            passageTitle: "La transition écologique des villes canadiennes",
            passageContent:
                "De Vancouver à Montréal, les municipalités canadiennes multiplient les corridors verts et les zones à faibles émissions. L'objectif est double : limiter l'effet d'îlot de chaleur urbain durant les étés caniculaires et inciter les residents à privilégier les transports collectifs ainsi que le vélo. Néanmoins, certaines associations de commerçants s'inquiètent de la réduction progressive des espaces de stationnement en centre-ville, craignant une désertion de la clientèle au profit des centres commerciaux de banlieue.",
            question: "Selon le texte, quelle est la principale préoccupation exprimée par les commerçants du centre-ville ?",
            options: [
                { key: "A", text: "Le coût excessif des travaux d'aménagement pour les contribuables." },
                { key: "B", text: "Une diminution potentielle de leurs ventes due au manque de places pour stationner." },
                { key: "C", text: "L'augmentation des températures caniculaires devant leurs boutiques." },
                { key: "D", text: "La lenteur du déploiement des transports en commun par la municipalité." },
            ],
            correctAnswer: "B",
            explanation:
                "Le texte précise que les associations de commerçants « s'inquiètent de la réduction progressive des espaces de stationnement en centre-ville, craignant une désertion de la clientèle », ce qui correspond à l'option B.",
        },
    ],
    "3": [
        {
            id: "3",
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
            explanation: "Le texte pointe le risque d'« homogénéisation stylistique et d'affaiblissement de la pensée critique ».",
        },
    ],
};

function TcfReadingContent() {
    const params = useParams();
    const searchParams = useSearchParams();
    const taskId = (params?.taskId as string) || "1";
    const seededItems = TCF_READING_ITEMS[taskId] || TCF_READING_ITEMS["1"];

    const initialQParam = searchParams.get("q");
    const [view, setView] = useState<"catalog" | "runner">(initialQParam !== null ? "runner" : "catalog");
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);

    const [selectedOption, setSelectedOption] = useState<"A" | "B" | "C" | "D" | null>(null);
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [mobileTab, setMobileTab] = useState<"passage" | "questions">("passage");

    useEffect(() => {
        let alive = true;
        setIsLoading(true);
        loadQuestionsByTask("tcf", "reading", taskId).then((items) => {
            if (alive) {
                const convertedSeeded: ExamQuestion[] = seededItems.map((s, idx) => ({
                    id: `tcf_ce_${taskId}_${idx}`,
                    exam_type: "tcf",
                    skill: "reading",
                    task_code: `tcf_ce${taskId}`,
                    title: s.passageTitle,
                    task_title: `Tâche ${taskId}`,
                    difficulty: taskId === "1" ? "Easy" : taskId === "2" ? "Medium" : "Hard",
                    content: {
                        passage_text: s.passageContent,
                        prompt_text: s.question,
                        options: s.options.map((o) => o.text),
                        correct_answer: s.correctAnswer,
                        explanation_fa: s.explanation,
                    },
                }));
                const finalQuestions = items.length > 0 ? items : convertedSeeded;
                setQuestions(finalQuestions);
                setIsLoading(false);
                if (finalQuestions.length > 0) {
                    const startIdx = initialQParam !== null ? Math.min(Number(initialQParam) || 0, finalQuestions.length - 1) : 0;
                    setCurrentIndex(startIdx);
                }
            }
        });
        return () => {
            alive = false;
        };
    }, [taskId, initialQParam]);

    // Bug 2 Fix: Scroll window to top on mount or question switch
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
        try {
            window.history.pushState(null, "", window.location.pathname);
        } catch {}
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
    const explanation = currentQ?.content?.explanation_fa || "Réponse validée selon le barème officiel.";

    const handleSelect = (key: "A" | "B" | "C" | "D") => {
        if (!isSubmitted) {
            setSelectedOption(key);
        }
    };

    const handleValidate = () => {
        setIsSubmitted(true);
        if (currentQ?.id) markQuestionAsSolved(currentQ.id);
    };

    // If Catalog View: Render Question Catalog
    if (view === "catalog") {
        return (
            <TaskQuestionCatalog
                exam="tcf-canada"
                skill="reading"
                taskId={taskId}
                taskTitle={`Compréhension Écrite • Niveau ${taskId === "1" ? "A1/A2" : taskId === "2" ? "B1/B2" : "C1/C2"}`}
                taskTitleFa={`درک مطلب کتبی • سطح ${taskId === "1" ? "A1/A2" : taskId === "2" ? "B1/B2" : "C1/C2"}`}
                taskBadge={`TCF Canada CE • Niveau ${taskId}`}
                taskBadgeFa={`TCF کانادا • بخش خواندن سطح ${taskId}`}
                taskDuration="60 minutes (39 QCM)"
                taskDescription="Lisez attentivement les documents et répondez aux questions à choix multiple."
                questions={questions}
                isLoading={isLoading}
                backHref="/practice/tcf-canada"
                onStartPractice={handleStartPractice}
            />
        );
    }

    // Runner View
    return (
        <div className="flex-1 flex flex-col gap-5 max-w-5xl w-full mx-auto px-4 py-4">
            {/* Question Navigator Carousel with Back to List Button */}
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

            {/* Barre de navigation de la question */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div className="flex items-center gap-3">
                    <span className="px-2.5 py-1 bg-[#1B365D] text-white text-xs font-bold rounded">
                        Item {currentIndex + 1} / {questions.length}
                    </span>
                    <span className="text-xs font-bold text-[#C5A059] uppercase tracking-wider">
                        {currentQ?.difficulty || "Niveau B2"}
                    </span>
                </div>

                <div className="text-xs text-slate-500 font-medium">
                    Compréhension Écrite • TCF Canada
                </div>
            </div>

            {/* Mobile Segmented View Switcher (< lg) */}
            <div className="lg:hidden sticky top-16 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-1.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-1.5">
                <button
                    type="button"
                    onClick={() => setMobileTab("passage")}
                    className={`flex-1 min-h-[44px] py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation ${
                        mobileTab === "passage"
                            ? "bg-[#1B365D] text-white shadow-xs"
                            : "text-slate-600 dark:text-slate-400 hover:bg-slate-100"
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
                            ? "bg-[#1B365D] text-white shadow-xs"
                            : "text-slate-600 dark:text-slate-400 hover:bg-slate-100"
                    }`}
                >
                    <span>❓</span>
                    <span>Question & Choix</span>
                </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1 min-h-[60dvh]">
                {/* Colonne gauche : Document / Texte */}
                <div className={`lg:col-span-7 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 ${
                    mobileTab === "passage" ? "block" : "hidden lg:block"
                }`}>
                    <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                        <BookOpen className="w-4 h-4 text-[#1B365D] dark:text-blue-400" />
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                            {currentQ?.title || "Document de compréhension écrite"}
                        </h2>
                    </div>

                    <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-200 leading-relaxed font-serif whitespace-pre-line" dir="ltr">
                        {currentQ?.content?.passage_text}
                    </div>
                </div>

                {/* Colonne droite : Question et QCM A, B, C, D */}
                <div className={`lg:col-span-5 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-5 ${
                    mobileTab === "questions" ? "flex" : "hidden lg:flex"
                }`}>
                    <div className="space-y-4">
                        <div className="space-y-1" dir="ltr">
                            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                                Question :
                            </span>
                            <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                                {currentQ?.content?.prompt_text}
                            </p>
                        </div>

                        {/* Options A, B, C, D */}
                        <div className="space-y-2.5 pt-2" dir="ltr">
                            {options.map((opt) => {
                                const isSelected = selectedOption === opt.key;
                                const isCorrect = opt.key === correctAnswer;

                                let borderClass = "border-slate-200 dark:border-slate-700 hover:border-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800";
                                let bgClass = "bg-white dark:bg-slate-900";

                                if (isSubmitted) {
                                    if (isCorrect) {
                                        borderClass = "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-200 font-medium";
                                    } else if (isSelected && !isCorrect) {
                                        borderClass = "border-rose-400 bg-rose-50 dark:bg-rose-950/60 text-rose-950 dark:text-rose-200";
                                    }
                                } else if (isSelected) {
                                    borderClass = "border-[#1B365D] bg-blue-50/70 dark:bg-blue-950/40 text-[#1B365D] dark:text-blue-300 font-medium shadow-2xs";
                                }

                                return (
                                    <button
                                        key={opt.key}
                                        type="button"
                                        onClick={() => handleSelect(opt.key)}
                                        className={`w-full text-left p-3.5 min-h-[44px] rounded-xl border transition flex items-start gap-3 text-xs leading-relaxed cursor-pointer touch-manipulation ${borderClass} ${bgClass}`}
                                    >
                                        <span className={`w-6 h-6 rounded-md flex items-center justify-center font-bold shrink-0 text-xs ${
                                            isSelected
                                                ? "bg-[#1B365D] text-white"
                                                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                                        }`}>
                                            {opt.key}
                                        </span>
                                        <span className="flex-1 mt-0.5">{opt.text}</span>
                                        {isSubmitted && isCorrect && (
                                            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                                        )}
                                        {isSubmitted && isSelected && !isCorrect && (
                                            <X className="w-4 h-4 text-rose-600 shrink-0" />
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Explication après validation */}
                        {isSubmitted && (
                            <div className="p-3.5 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 rounded-xl text-xs text-blue-900 dark:text-blue-200 leading-relaxed" dir="ltr">
                                <span className="font-bold block mb-1">Explication :</span>
                                <p>{explanation}</p>
                            </div>
                        )}
                    </div>

                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                        {!isSubmitted ? (
                            <button
                                type="button"
                                disabled={!selectedOption}
                                onClick={handleValidate}
                                className="w-full min-h-[44px] py-2.5 bg-[#1B365D] hover:bg-blue-900 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition active:scale-95 cursor-pointer shadow-2xs touch-manipulation flex items-center justify-center"
                            >
                                Valider la réponse
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() => {
                                    setIsSubmitted(false);
                                    setSelectedOption(null);
                                }}
                                className="w-full min-h-[44px] py-2.5 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl transition active:scale-95 cursor-pointer touch-manipulation flex items-center justify-center"
                            >
                                Recommencer cet item
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function TcfReadingPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Chargement de la question...</div>}>
            <TcfReadingContent />
        </Suspense>
    );
}
