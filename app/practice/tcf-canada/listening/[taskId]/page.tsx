"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Headphones, Check, X, ShieldAlert } from "lucide-react";
import StrictExamAudioPlayer from "@/components/common/StrictExamAudioPlayer";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { loadQuestionsByTask, type ExamQuestion } from "@/lib/questionsRepo";

interface ListeningItem {
    id: string;
    level: string;
    audioTranscript: string;
    question: string;
    options: { key: "A" | "B" | "C" | "D"; text: string }[];
    correctAnswer: "A" | "B" | "C" | "D";
    explanation: string;
}

const TCF_LISTENING_ITEMS: Record<string, ListeningItem[]> = {
    "1": [
        {
            id: "1",
            level: "Niveau A1/A2",
            audioTranscript:
                "Attention voyageurs. Le train de banlieue numéro 412 en provenance de Laval entrera en gare voie numéro 3 avec un retard approximatif de dix minutes. Veuillez vous éloigner de la bordure du quai.",
            question: "Quelle annonce est communiquée aux voyageurs ?",
            options: [
                { key: "A", text: "L'annulation du train en raison du verglas." },
                { key: "B", text: "L'arrivée prochaine du train voie 3 avec 10 minutes de retard." },
                { key: "C", text: "L'obligation d'acheter un nouveau billet au guichet." },
                { key: "D", text: "La fermeture immédiate de la gare centrale." },
            ],
            correctAnswer: "B",
            explanation: "L'annonce indique expressément l'entrée voie 3 avec un retard de dix minutes.",
        },
    ],
    "2": [
        {
            id: "2",
            level: "Niveau B1/B2",
            audioTranscript:
                "Chers collègues, bonjour. Je vous informe que la formation sur le nouveau logiciel de gestion des ressources humaines aura lieu jeudi prochain dans la salle de conférence B. En raison du nombre limité de postes informatiques équipés, seuls les collaborateurs ayant confirmé leur présence par courriel avant mardi midi pourront y assister.",
            question: "À quelle condition les employés peuvent-ils participer à la session de formation ?",
            options: [
                { key: "A", text: "En apportant obligatoirement leur propre ordinateur portable personnel." },
                { key: "B", text: "En s'inscrivant par courriel avant mardi midi." },
                { key: "C", text: "En justifiant d'au moins deux ans d'ancienneté dans le département RH." },
                { key: "D", text: "En se présentant directement le jeudi matin en salle de conférence B." },
            ],
            correctAnswer: "B",
            explanation:
                "L'annonce audio stipule expressément : « seuls les collaborateurs ayant confirmé leur présence par courriel avant mardi midi pourront y assister ».",
        },
    ],
    "3": [
        {
            id: "3",
            level: "Niveau C1/C2",
            audioTranscript:
                "Dans un contexte de décarbonation accélérée, l'électrification des parcs de poids lourds se heurte à des contraintes structurelles majeures touchant la puissance crête des réseaux de distribution ruraux et la durabilité environnementale de l'extraction des terres rares.",
            question: "Quelle difficulté technique majeure est soulevée par l'intervenant ?",
            options: [
                { key: "A", text: "Le refus catégorique des transporteurs d'adopter les normes fédérales." },
                { key: "B", text: "L'inadéquation de la capacité du réseau électrique en milieu rural." },
                { key: "C", text: "La baisse constante des investissements publics dans la filière batterie." },
                { key: "D", text: "L'interdiction légale du transport routier de marchandises lourdes." },
            ],
            correctAnswer: "B",
            explanation: "Le texte souligne les contraintes sur « la puissance crête des réseaux de distribution ruraux ».",
        },
    ],
};

function TcfListeningContent() {
    const params = useParams();
    const searchParams = useSearchParams();
    const taskId = (params?.taskId as string) || "1";
    const seededItems = TCF_LISTENING_ITEMS[taskId] || TCF_LISTENING_ITEMS["1"];

    const initialQParam = searchParams.get("q");
    const [view, setView] = useState<"catalog" | "runner">(initialQParam !== null ? "runner" : "catalog");
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);

    const [selectedOption, setSelectedOption] = useState<"A" | "B" | "C" | "D" | null>(null);
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [hasListened, setHasListened] = useState(false);

    useEffect(() => {
        let alive = true;
        setIsLoading(true);
        loadQuestionsByTask("tcf", "listening", taskId).then((items) => {
            if (alive) {
                const convertedSeeded: ExamQuestion[] = seededItems.map((s, idx) => ({
                    id: `tcf_co_${taskId}_${idx}`,
                    exam_type: "tcf",
                    skill: "listening",
                    task_code: `tcf_co${taskId}`,
                    title: s.question,
                    task_title: `Tâche ${taskId}`,
                    difficulty: taskId === "1" ? "Easy" : taskId === "2" ? "Medium" : "Hard",
                    content: {
                        audio_script: s.audioTranscript,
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
        setHasListened(false);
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
        setHasListened(false);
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
    const explanation = currentQ?.content?.explanation_fa || "Réponse validée selon le document sonore.";
    const audioText = currentQ?.content?.audio_script || currentQ?.content?.passage_text || "";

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
                skill="listening"
                taskId={taskId}
                taskTitle={`Compréhension Orale • Niveau ${taskId === "1" ? "A1/A2" : taskId === "2" ? "B1/B2" : "C1/C2"}`}
                taskTitleFa={`درک شنیداری • سطح ${taskId === "1" ? "A1/A2" : taskId === "2" ? "B1/B2" : "C1/C2"}`}
                taskBadge={`TCF Canada CO • Niveau ${taskId}`}
                taskBadgeFa={`TCF کانادا • بخش شنیداری سطح ${taskId}`}
                taskDuration="35 minutes (39 QCM)"
                taskDescription="Écoutez attentivement le document audio unique et sélectionnez la bonne réponse."
                questions={questions}
                isLoading={isLoading}
                backHref="/practice/tcf-canada"
                onStartPractice={handleStartPractice}
            />
        );
    }

    // Runner View
    return (
        <div className="flex-1 flex flex-col gap-5 max-w-4xl w-full mx-auto px-4 py-4">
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

            {/* Barre d'état de l'épreuve */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div className="flex items-center gap-3">
                    <span className="px-2.5 py-1 bg-[#1B365D] text-white text-xs font-bold rounded">
                        Écoute {currentIndex + 1} / {questions.length}
                    </span>
                    <span className="text-xs font-bold text-[#C5A059] uppercase tracking-wider">
                        {currentQ?.difficulty || "Niveau B2"}
                    </span>
                </div>

                <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 px-3 py-1 rounded-lg border border-amber-200 dark:border-amber-800">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                    <span>Attention : Une seule écoute du document sonore autorisée</span>
                </div>
            </div>

            {/* Lecteur audio sécurisé à écoute unique */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                        <Headphones className="w-5 h-5 text-[#1B365D] dark:text-blue-400" />
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                            Piste audio de l'épreuve
                        </h2>
                    </div>
                    <span className="text-xs text-slate-400">Français Canadien (fr-CA)</span>
                </div>

                <StrictExamAudioPlayer
                    key={currentQ?.id || currentIndex}
                    textPrompt={audioText}
                    voice="fr-CA-JeanNeural"
                    label="Démarrer l'enregistrement audio unique"
                    onPlaybackComplete={() => setHasListened(true)}
                />
            </div>

            {/* QCM de compréhension */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-5" dir="ltr">
                <div className="space-y-1">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                        Question posée :
                    </span>
                    <p className="text-base font-bold text-slate-900 dark:text-white">
                        {currentQ?.content?.prompt_text}
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
                                className={`text-left p-3.5 min-h-[44px] rounded-xl border transition flex items-start gap-3 text-xs leading-relaxed cursor-pointer touch-manipulation ${borderClass} ${bgClass}`}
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
                    <div className="p-3.5 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 rounded-xl text-xs text-blue-900 dark:text-blue-200 leading-relaxed">
                        <span className="font-bold block mb-1">Explication :</span>
                        <p>{explanation}</p>
                    </div>
                )}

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
    );
}

export default function TcfListeningPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Chargement de la question audio...</div>}>
            <TcfListeningContent />
        </Suspense>
    );
}
