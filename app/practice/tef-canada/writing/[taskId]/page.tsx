"use client";

import React, { useState, useRef, useEffect, Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { AlertCircle, ShieldAlert, CheckCircle, HelpCircle, Save } from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import FrenchAccentsToolbar, { insertCharIntoTextarea } from "@/components/common/FrenchAccentsToolbar";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import GhostWritingEditor from "@/components/practice/GhostWritingEditor";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import {
    loadQuestionsByTask,
    type ExamQuestion,
} from "@/lib/questionsRepo";

interface TefWritingTask {
    title: string;
    faTitle: string;
    targetWords: string;
    minWords: number;
    recommendedTime: string;
    headline: string;
    leadSentence: string;
    instructions: string;
}

const TEF_WRITING_TASKS: Record<string, TefWritingTask> = {
    "1": {
        title: "Section A : Fait divers (Suite d'article)",
        faTitle: "بخش A: ادامه دادن خبر یا ستون حوادث روزنامه",
        targetWords: "80 mots minimum",
        minWords: 80,
        recommendedTime: "20 minutes",
        headline: "UN CHIEN HÉROS SAUVE UNE RANDONNEUSE DANS LES LAURENTIDES",
        leadSentence:
            "Hier après-midi, alors qu'une violente tempête de neige s'abattait sur le parc national du Mont-Tremblant, une promeneuse de 32 ans s'est égarée hors des sentiers balisés...",
        instructions:
            "Vous devez continuer cet article de presse en racontant les faits de manière cohérente, précise et chronologique (comment l'incident s'est déroulé, l'intervention du chien et le dénouement). Longueur minimale : 80 mots. Tout texte inférieur sera pénalisé.",
    },
    "2": {
        title: "Section B : Lettre argumentative (Courrier au rédacteur en chef)",
        faTitle: "بخش B: نامه استدلالی به سرپرست یا سردبیر",
        targetWords: "200 mots minimum",
        minWords: 200,
        recommendedTime: "40 minutes",
        headline: "DÉBAT CITOYEN : FAUT-IL RENDRE LES TRANSPORTS PUBLICS TOTALEMENT GRATUITS DANS LES GRANDES VILLES ?",
        leadSentence:
            "Dans votre quotidien régional, vous lisez l'avis d'un urbaniste affirmant que la gratuité des transports en commun entraîne une dégradation des services et coûte trop cher aux contribuables. Vous décidez d'écrire au journal pour exprimer votre profond désaccord et défendre la gratuité.",
        instructions:
            "Rédigez une lettre d'opinion formelle et structurée à l'attention de la rédaction du journal. Développez au moins trois arguments convaincants étayés d'exemples précis. Respectez les formules de politesse adaptées. Longueur minimale : 200 mots.",
    },
};

function TefWritingContent() {
    const params = useParams();
    const searchParams = useSearchParams();
    const taskId = (params?.taskId as string) || "1";
    const baseTask = TEF_WRITING_TASKS[taskId] || TEF_WRITING_TASKS["1"];
    const { examMode } = usePlatform();
    const isSimulation = examMode === "simulation";

    const initialQParam = searchParams.get("q");
    const [view, setView] = useState<"catalog" | "runner">(initialQParam !== null ? "runner" : "catalog");
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);
    const [text, setText] = useState("");
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);

    useEffect(() => {
        let alive = true;
        setIsLoading(true);
        loadQuestionsByTask("tef", "writing", taskId).then((items) => {
            if (alive) {
                const finalQuestions: ExamQuestion[] =
                    items.length > 0
                        ? items
                        : [
                              {
                                  id: `tef_ee_${taskId}_seeded`,
                                  exam_type: "tef",
                                  skill: "writing",
                                  task_code: `tef_ee${taskId}`,
                                  title: baseTask.title,
                                  task_title: `Section ${taskId === "1" ? "A" : "B"}`,
                                  difficulty: taskId === "1" ? "Medium" : "Hard",
                                  min_words: baseTask.minWords,
                                  duration_seconds: taskId === "1" ? 1200 : 2400,
                                  content: {
                                      prompt_text: `${baseTask.headline}\n\n${baseTask.leadSentence}`,
                                  },
                              },
                          ];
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
    }, [taskId, baseTask.minWords, baseTask.headline, baseTask.leadSentence, baseTask.title, initialQParam]);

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
        setText("");
        try {
            window.history.replaceState(null, "", `${window.location.pathname}?q=${idx}`);
        } catch {}
    };

    const currentQ = questions[currentIndex];
    const minWords = currentQ?.min_words ?? baseTask.minWords;
    const headlineText = currentQ?.title || baseTask.headline;
    const promptSentence = currentQ?.content?.prompt_text || baseTask.leadSentence;

    const words = text
        .trim()
        .split(/[\s\n\r]+/)
        .filter((w) => w.length > 0);
    const wordCount = text.trim() === "" ? 0 : words.length;

    const isBelowMin = wordCount < minWords;
    const isSuccess = wordCount >= minWords;

    const handleInsertAccent = (char: string) => {
        insertCharIntoTextarea(textareaRef.current, char, setText);
    };

    // If Catalog View: Render Question Catalog
    if (view === "catalog") {
        return (
            <TaskQuestionCatalog
                exam="tef-canada"
                skill="writing"
                taskId={taskId}
                taskTitle={baseTask.title}
                taskTitleFa={baseTask.faTitle}
                taskBadge={`TEF Canada EE • Section ${taskId === "1" ? "A" : "B"}`}
                taskBadgeFa={`آزمون TEF کانادا • بخش نگارش ${taskId === "1" ? "A" : "B"}`}
                taskDuration={baseTask.recommendedTime}
                taskDescription={baseTask.instructions}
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
                    exam="tef-canada"
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                />
            )}

            {/* En-tête officiel TEF */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div>
                    <span className="text-xs font-bold text-red-600 uppercase tracking-wider">
                        Épreuve d'Expression Écrite • {baseTask.title}
                    </span>
                    <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
                        {currentQ?.title || "Exigence minimale de mots et cohérence textuelle"}
                    </h2>
                </div>

                <div className="flex items-center gap-3">
                    <span className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {baseTask.recommendedTime}
                    </span>
                    <span className="px-3 py-1 rounded-lg bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 text-xs font-bold">
                        {baseTask.targetWords}
                    </span>
                </div>
            </div>

            {/* Layout principal en 2 colonnes */}
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-5 min-h-[75dvh]">
                {/* Colonne Gauche: Sujet et Début d'article */}
                <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between overflow-y-auto max-h-[80vh] shadow-xs">
                    <div className="space-y-4">
                        <div className="flex items-start gap-2.5 text-slate-900 dark:text-white font-bold text-sm border-b border-slate-100 dark:border-slate-800 pb-3">
                            <HelpCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                            <span>Amorce de l'article / Sujet officiel :</span>
                        </div>

                        <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3" dir="ltr">
                            <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white tracking-wide">
                                {headlineText}
                            </h3>
                            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed italic whitespace-pre-line">
                                {promptSentence}
                            </p>
                        </div>

                        <div className="p-3.5 bg-red-50/50 dark:bg-red-950/40 rounded-xl border border-red-200 dark:border-red-900 text-xs text-red-900 dark:text-red-200 leading-relaxed" dir="ltr">
                            <strong>Consignes :</strong> {baseTask.instructions}
                        </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-400">
                        Chambre de Commerce et d'Industrie de Paris (CCI Paris Île-de-France) • Barème officiel TEF Canada.
                    </div>
                </div>

                {/* Colonne Droite: Zone de rédaction */}
                <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-xs">
                    <div className="flex-1 flex flex-col space-y-3">
                        <FrenchAccentsToolbar onInsert={handleInsertAccent} />

                        {/* Éditeur de texte et studio de shadowing (Ghost Writing) */}
                        <GhostWritingEditor
                            value={text}
                            onChange={setText}
                            exam="tef-canada"
                            taskId={taskId}
                            taskTitle={baseTask.title}
                            question={currentQ}
                            sampleAnswer={currentQ?.content?.sample_answer}
                            minWords={minWords}
                            maxWords={400}
                            isSimulation={isSimulation}
                            placeholder="Continuez l'article de presse ou rédigez votre argumentation ici..."
                            onPasteBlock={() => alert("Le copier-coller est désactivé en mode simulation officielle du TEF.")}
                        />
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400">
                        <span>Sauvegarde automatique : Active</span>
                        <button
                            type="button"
                            onClick={() => {
                                if (currentQ?.id) markQuestionAsSolved(currentQ.id);
                                alert("Votre rédaction a été sauvegardée avec succès.");
                            }}
                            className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-xl font-bold transition cursor-pointer flex items-center gap-1.5"
                        >
                            <Save className="w-4 h-4" />
                            <span>Enregistrer la réponse</span>
                        </button>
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
                    exam="tef-canada"
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                    position="bottom"
                />
            )}
        </div>
    );
}

export default function TefWritingTaskPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Chargement de l'épreuve écrite...</div>}>
            <TefWritingContent />
        </Suspense>
    );
}
