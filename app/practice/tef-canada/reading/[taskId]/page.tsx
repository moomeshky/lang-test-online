"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { BookOpen, Check, X, AlertTriangle } from "lucide-react";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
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
            id: "1",
            section: "Section B : Article d'actualité",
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
                "Le document mentionne explicitement : « l'économie financière atteint en moyenne 40 % par rapport au train ou à l'autocar traditionnel », ce qui correspond au choix B.",
        },
    ],
    "2": [
        {
            id: "2",
            section: "Section C : Texte d'opinion",
            title: "Télétravail et productivité : vers un modèle hybride pérenne",
            documentText:
                "Les politiques de retour forcé au bureau suscitent de vives réticences parmi les cadres du secteur technologique montréalais. Si les dirigeants vantent la cohésion d'équipe et la sérendipité des rencontres informelles, les salariés mettent en avant un équilibre vie pro-vie perso préservé et un gain de temps de transport inestimable.",
            question: "Quel argument est principalement avancé par les salariés ?",
            options: [
                { key: "A", text: "L'obtention d'une prime de transport accrue." },
                { key: "B", text: "La préservation de leur qualité de vie et l'élimination des temps de trajet." },
                { key: "C", text: "Leur refus d'utiliser les technologies de visioconférence." },
                { key: "D", text: "La baisse obligatoire du nombre d'heures travaillées chaque semaine." },
            ],
            correctAnswer: "B",
            explanation: "Le texte souligne « un équilibre vie pro-vie perso préservé et un gain de temps de transport inestimable ».",
        },
    ],
};

function TefReadingContent() {
    const params = useParams();
    const searchParams = useSearchParams();
    const taskId = (params?.taskId as string) || "1";
    const seededItems = TEF_READING_ITEMS[taskId] || TEF_READING_ITEMS["1"];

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
        loadQuestionsByTask("tef", "reading", taskId).then((items) => {
            if (alive) {
                const convertedSeeded: ExamQuestion[] = seededItems.map((s, idx) => ({
                    id: `tef_ce_${taskId}_${idx}`,
                    exam_type: "tef",
                    skill: "reading",
                    task_code: `tef_ce${taskId}`,
                    title: s.title,
                    task_title: `Section ${taskId}`,
                    difficulty: taskId === "1" ? "Medium" : "Hard",
                    content: {
                        passage_text: s.documentText,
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
                exam="tef-canada"
                skill="reading"
                taskId={taskId}
                taskTitle={`Compréhension Écrite • Section ${taskId}`}
                taskTitleFa={`درک مطلب کتبی • بخش ${taskId}`}
                taskBadge={`TEF Canada CE • Section ${taskId}`}
                taskBadgeFa={`TEF کانادا • بخش خواندن ${taskId}`}
                taskDuration="60 minutes"
                taskDescription="Lisez attentivement les documents et répondez aux questions de compréhension écrite."
                questions={questions}
                isLoading={isLoading}
                backHref="/practice/tef-canada"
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

            {/* Barre de navigation */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div className="flex items-center gap-3">
                    <span className="px-2.5 py-1 bg-[#0F2042] text-white text-xs font-bold rounded">
                        Item {currentIndex + 1} / {questions.length}
                    </span>
                    <span className="text-xs font-bold text-red-600 uppercase tracking-wider">
                        {currentQ?.difficulty || "Section B"}
                    </span>
                </div>

                <div className="text-xs text-slate-500 font-medium">
                    Compréhension Écrite • TEF Canada
                </div>
            </div>

            {/* Mobile Segmented View Switcher (< lg) */}
            <div className="lg:hidden sticky top-16 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-1.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-1.5">
                <button
                    type="button"
                    onClick={() => setMobileTab("passage")}
                    className={`flex-1 min-h-[44px] py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation ${
                        mobileTab === "passage"
                            ? "bg-[#0F2042] text-white shadow-xs"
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
                            ? "bg-[#0F2042] text-white shadow-xs"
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
                        <BookOpen className="w-4 h-4 text-[#0F2042] dark:text-red-400" />
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                            {currentQ?.title || "Document TEF Canada"}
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
                                Question posée :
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

                                let borderClass = "border-slate-200 dark:border-slate-700 hover:border-red-400 hover:bg-slate-50 dark:hover:bg-slate-800";
                                let bgClass = "bg-white dark:bg-slate-900";

                                if (isSubmitted) {
                                    if (isCorrect) {
                                        borderClass = "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-200 font-medium";
                                    } else if (isSelected && !isCorrect) {
                                        borderClass = "border-rose-400 bg-rose-50 dark:bg-rose-950/60 text-rose-950 dark:text-rose-200";
                                    }
                                } else if (isSelected) {
                                    borderClass = "border-[#0F2042] bg-red-50/70 dark:bg-red-950/40 text-[#0F2042] dark:text-red-300 font-medium shadow-2xs";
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
                                                ? "bg-[#0F2042] text-white"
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
                                className="w-full min-h-[44px] py-2.5 bg-[#0F2042] hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition active:scale-95 cursor-pointer shadow-2xs touch-manipulation flex items-center justify-center"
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

export default function TefReadingPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Chargement de la question...</div>}>
            <TefReadingContent />
        </Suspense>
    );
}
