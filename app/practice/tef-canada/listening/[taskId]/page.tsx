"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Headphones, Check, X, AlertTriangle } from "lucide-react";
import StrictExamAudioPlayer from "@/components/common/StrictExamAudioPlayer";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { loadQuestionsByTask, type ExamQuestion } from "@/lib/questionsRepo";

interface TefListeningItem {
    id: string;
    section: string;
    audioTranscript: string;
    question: string;
    options: { key: "A" | "B" | "C" | "D"; text: string }[];
    correctAnswer: "A" | "B" | "C" | "D";
    explanation: string;
}

const TEF_LISTENING_ITEMS: Record<string, TefListeningItem[]> = {
    "1": [
        {
            id: "1",
            section: "Section A : Message téléphonique court",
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
                "Le secrétaire de la clinique contacte la patiente pour lui « rappeler son rendez-vous de contrôle prévu demain » et précise de prévenir 24 h à l'avance en cas d'empêchement.",
        },
    ],
    "2": [
        {
            id: "2",
            section: "Section B : Message radiophonique / Annonce publique",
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
                "L'annonce conseille : « Prévoyez un délai supplémentaire d'au moins 35 minutes ou empruntez le réseau secondaire ».",
        },
    ],
    "3": [
        {
            id: "3",
            section: "Section C : Enquête et opinions",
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
                "L'intervenant souligne que l'adhésion dépend « des alternatives de transport collectif » et de « subventions directes aux ménages précaires ».",
        },
    ],
};

function TefListeningContent() {
    const params = useParams();
    const searchParams = useSearchParams();
    const taskId = (params?.taskId as string) || "1";
    const seededItems = TEF_LISTENING_ITEMS[taskId] || TEF_LISTENING_ITEMS["1"];

    const initialQParam = searchParams.get("q");
    const [view, setView] = useState<"catalog" | "runner">(initialQParam !== null ? "runner" : "catalog");
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);

    const [selectedOption, setSelectedOption] = useState<"A" | "B" | "C" | "D" | null>(null);
    const [isSubmitted, setIsSubmitted] = useState(false);

    useEffect(() => {
        let alive = true;
        setIsLoading(true);
        loadQuestionsByTask("tef", "listening", taskId).then((items) => {
            if (alive) {
                const convertedSeeded: ExamQuestion[] = seededItems.map((s, idx) => ({
                    id: `tef_co_${taskId}_${idx}`,
                    exam_type: "tef",
                    skill: "listening",
                    task_code: `tef_co${taskId}`,
                    title: s.question,
                    task_title: s.section,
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

    useEffect(() => {
        if (view === "runner") {
            window.scrollTo({ top: 0, behavior: "instant" });
        }
    }, [view, currentIndex]);

    const activeQuestion = questions[currentIndex] || questions[0];

    const audioTranscript =
        activeQuestion?.content?.audio_script ||
        activeQuestion?.content?.passage_text ||
        seededItems[0]?.audioTranscript ||
        "";

    const questionPrompt =
        activeQuestion?.content?.prompt_text ||
        activeQuestion?.title ||
        seededItems[0]?.question ||
        "";

    const optionsRaw: string[] = activeQuestion?.content?.options || [];
    const options: { key: "A" | "B" | "C" | "D"; text: string }[] =
        optionsRaw.length > 0
            ? optionsRaw.map((txt, i) => ({
                  key: (["A", "B", "C", "D"][i] || "A") as "A" | "B" | "C" | "D",
                  text: txt,
              }))
            : seededItems[0]?.options || [];

    const correctAnswer =
        (activeQuestion?.content?.correct_answer as "A" | "B" | "C" | "D") ||
        seededItems[0]?.correctAnswer ||
        "A";

    const explanation =
        activeQuestion?.content?.explanation_fa ||
        seededItems[0]?.explanation ||
        "";

    const handleSelectQuestion = (idx: number) => {
        setCurrentIndex(idx);
        setSelectedOption(null);
        setIsSubmitted(false);
        setView("runner");
        window.scrollTo({ top: 0, behavior: "instant" });
    };

    const handleSwitchQuestion = (idx: number) => {
        setCurrentIndex(idx);
        setSelectedOption(null);
        setIsSubmitted(false);
        window.scrollTo({ top: 0, behavior: "instant" });
    };

    const handleValidate = () => {
        setIsSubmitted(true);
        if (activeQuestion?.id) {
            markQuestionAsSolved(activeQuestion.id);
        }
    };

    if (isLoading && questions.length === 0) {
        return (
            <div className="flex-1 flex items-center justify-center min-h-[400px]">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-700" />
            </div>
        );
    }

    if (view === "catalog") {
        return (
            <TaskQuestionCatalog
                exam="tef-canada"
                skill="listening"
                taskId={taskId}
                taskTitleFa={`درک شنیداری TEF Canada - بخش ${taskId}`}
                taskTitleEn={activeQuestion?.task_title || `TEF Compréhension orale - Section ${taskId}`}
                taskDescription="درک پیام‌های ضبط شده تلفنی، رادیویی و مکالمات روزمره کانادایی طبق استاندارد رسمی اتاق بازرگانی پاریس (CCIP)."
                officialTiming="۴۰ دقیقه برای ۶۰ سوال • نمره‌دهی استاندارد CCIP (+3 / -1)"
                questions={questions}
                onSelectQuestion={(idx, _q) => handleSelectQuestion(idx)}
                onStartPractice={(idx, _q) => handleSelectQuestion(idx)}
            />
        );
    }

    return (
        <div className="flex-1 flex flex-col gap-5">
            <QuestionNavigatorBar
                currentIndex={currentIndex}
                totalCount={questions.length}
                onSelectIndex={handleSwitchQuestion}
                onBackToList={() => {
                    setView("catalog");
                    window.scrollTo({ top: 0, behavior: "instant" });
                }}
            />

            <div className="ui-card p-4 rounded-xl flex flex-wrap items-center justify-between gap-4 shadow-2xs">
                <div className="flex items-center gap-3">
                    <span className="px-2.5 py-1 bg-[var(--theme-primary)] text-white text-xs font-bold rounded">
                        Écoute {currentIndex + 1} / {questions.length}
                    </span>
                    <span className="text-xs font-bold text-[#D32F2F] dark:text-red-400 uppercase tracking-wider">
                        {activeQuestion?.task_title || `Section ${taskId}`}
                    </span>
                </div>

                <div className="flex items-center gap-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 px-3 py-1 rounded-lg border border-red-200 dark:border-red-900">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Écoute unique • Barème CCIP : +3 / -1</span>
                </div>
            </div>

            <div className="ui-card p-6 rounded-xl shadow-2xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[var(--card-border)]">
                    <div className="flex items-center gap-2">
                        <Headphones className="w-5 h-5 text-[var(--theme-primary)]" />
                        <h2 className="text-sm font-bold text-[var(--text-main)]">
                            Piste audio de l&apos;épreuve CCIP
                        </h2>
                    </div>
                    <span className="text-xs text-[var(--text-muted)]">Voix canadienne (fr-CA-SylvieNeural)</span>
                </div>

                <StrictExamAudioPlayer
                    textPrompt={audioTranscript}
                    voice="fr-CA-SylvieNeural"
                    label="Lancer l'écoute unique de l'enregistrement"
                />
            </div>

            <div className="ui-card p-6 rounded-xl shadow-2xs space-y-5">
                <div className="space-y-1">
                    <span className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
                        Question posée :
                    </span>
                    <p className="text-base font-bold text-[var(--text-main)]">
                        {questionPrompt}
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {options.map((opt) => {
                        const isSelected = selectedOption === opt.key;
                        const isCorrect = opt.key === correctAnswer;

                        let borderClass = "border-[var(--card-border)] hover:border-[var(--theme-primary)] hover:bg-slate-50 dark:hover:bg-slate-800/60";
                        let bgClass = "bg-[var(--card-bg)] text-[var(--text-main)]";

                        if (isSubmitted) {
                            if (isCorrect) {
                                borderClass = "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-200 font-medium";
                            } else if (isSelected && !isCorrect) {
                                borderClass = "border-rose-400 bg-rose-50 dark:bg-rose-950/60 text-rose-950 dark:text-rose-200";
                            }
                        } else if (isSelected) {
                            borderClass = "border-[var(--theme-primary)] bg-[var(--theme-surface)] text-[var(--theme-primary)] font-medium shadow-2xs";
                        }

                        return (
                            <button
                                key={opt.key}
                                type="button"
                                onClick={() => !isSubmitted && setSelectedOption(opt.key)}
                                className={`text-left p-4 min-h-[44px] rounded-xl border transition flex items-start gap-3 text-xs leading-relaxed cursor-pointer touch-manipulation ${borderClass} ${bgClass}`}
                            >
                                <span
                                    className={`w-6 h-6 rounded-md flex items-center justify-center font-bold shrink-0 text-xs ${
                                        isSelected
                                            ? "bg-[var(--theme-primary)] text-white"
                                            : "bg-slate-100 dark:bg-slate-800 text-[var(--text-main)]"
                                    }`}
                                >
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

                {isSubmitted && (
                    <div className="p-4 bg-red-50/60 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-xs text-red-950 dark:text-red-200 leading-relaxed">
                        <span className="font-bold block mb-1">Transcription et justification :</span>
                        <p className="italic text-slate-700 dark:text-slate-300 mb-2">« {audioTranscript} »</p>
                        <p>{explanation}</p>
                    </div>
                )}

                <div className="pt-3 border-t border-[var(--card-border)] flex items-center justify-end">
                    {!isSubmitted ? (
                        <button
                            type="button"
                            disabled={!selectedOption}
                            onClick={handleValidate}
                            className="px-6 py-2.5 min-h-[44px] bg-[var(--theme-primary)] hover:opacity-90 disabled:opacity-50 text-white font-bold text-xs rounded-lg transition active:scale-95 cursor-pointer shadow-2xs touch-manipulation flex items-center justify-center"
                        >
                            Valider le choix (+3 / -1)
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => {
                                setIsSubmitted(false);
                                setSelectedOption(null);
                            }}
                            className="px-6 py-2.5 min-h-[44px] bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-lg transition active:scale-95 cursor-pointer touch-manipulation flex items-center justify-center"
                        >
                            Recommencer cet item
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

export default function TefListeningPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Chargement de la piste sonore...</div>}>
            <TefListeningContent />
        </Suspense>
    );
}
