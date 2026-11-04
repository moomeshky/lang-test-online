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

interface WritingTaskInfo {
    title: string;
    faTitle: string;
    targetWords: string;
    minWords: number;
    maxWords: number;
    timeAllowed: string;
    subject: string;
    instructions: string;
}

const TCF_WRITING_TASKS: Record<string, WritingTaskInfo> = {
    "1": {
        title: "Tâche 1 : Message court (Courriel ou invitation)",
        faTitle: "تسک ۱: پیام کوتاه (ایمیل یا دعوت‌نامه)",
        targetWords: "60 à 120 mots",
        minWords: 60,
        maxWords: 120,
        timeAllowed: "15 minutes recommandées",
        subject:
            "Vous venez d'emménager dans votre nouveau logement à Québec. Vous écrivez un message à un ami francophone pour lui décrire votre quartier, votre appartement et l'inviter à pendre la crémaillère samedi prochain.",
        instructions:
            "Écrivez un message clair et chaleureux en respectant la consigne de longueur (entre 60 et 120 mots). Tout texte inférieur à 60 mots sera sanctionné.",
    },
    "2": {
        title: "Tâche 2 : Article ou récit d'expérience vécue",
        faTitle: "تسک ۲: مقاله یا روایت تجربه زیسته",
        targetWords: "120 à 150 mots",
        minWords: 120,
        maxWords: 150,
        timeAllowed: "20 minutes recommandées",
        subject:
            "Vous avez récemment participé à une initiative écologique citoyenne dans votre ville (nettoyage de berges, plantation d'arbres ou recyclage communautaire). Vous écrivez un article pour le journal de votre quartier afin de raconter cette expérience et encourager les habitants à s'impliquer.",
        instructions:
            "Racontez l'événement au passé, décrivez vos impressions et formulez une invitation persuasive aux lecteurs. Longueur requise : entre 120 et 150 mots.",
    },
    "3": {
        title: "Tâche 3 : Deux points de vue comparés sur un sujet de société",
        faTitle: "تسک ۳: مقایسه دو دیدگاه متضاد و دفاع از نظر شخصی",
        targetWords: "120 à 180 mots",
        minWords: 120,
        maxWords: 180,
        timeAllowed: "25 minutes recommandées",
        subject:
            "« Faut-il interdire l'usage des téléphones intelligents dans toutes les écoles primaires et secondaires ? »\nDocument 1 : « Le smartphone favorise l'apprentissage numérique moderne et permet aux parents de rester en contact avec leurs enfants. »\nDocument 2 : « Il déconcentre les élèves, réduit les interactions réelles dans les cours de récréation et alimente le cyberharcèlement. »",
        instructions:
            "Présentez brièvement les deux opinions contradictoires puis donnez votre avis personnel argumenté sur la question. Longueur requise : entre 120 et 180 mots.",
    },
};

function TcfWritingContent() {
    const params = useParams();
    const searchParams = useSearchParams();
    const taskId = (params?.taskId as string) || "1";
    const baseTask = TCF_WRITING_TASKS[taskId] || TCF_WRITING_TASKS["1"];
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
        loadQuestionsByTask("tcf", "writing", taskId).then((items) => {
            if (alive) {
                const finalQuestions: ExamQuestion[] =
                    items.length > 0
                        ? items
                        : [
                              {
                                  id: `tcf_ee_${taskId}_seeded`,
                                  exam_type: "tcf",
                                  skill: "writing",
                                  task_code: `tcf_ee${taskId}`,
                                  title: baseTask.title,
                                  task_title: `Tâche ${taskId}`,
                                  difficulty: taskId === "1" ? "Easy" : taskId === "2" ? "Medium" : "Hard",
                                  min_words: baseTask.minWords,
                                  max_words: baseTask.maxWords,
                                  duration_seconds: taskId === "1" ? 900 : taskId === "2" ? 1200 : 1500,
                                  content: {
                                      prompt_text: baseTask.subject,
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
    }, [taskId, baseTask.minWords, baseTask.maxWords, baseTask.subject, baseTask.title, initialQParam]);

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
    const maxWords = currentQ?.max_words ?? baseTask.maxWords;
    const subjectText = currentQ?.content?.prompt_text || baseTask.subject;

    const words = text
        .trim()
        .split(/[\s\n\r]+/)
        .filter((w) => w.length > 0);
    const wordCount = text.trim() === "" ? 0 : words.length;

    const isBelowMin = wordCount < minWords;
    const isAboveMax = wordCount > maxWords;
    const isOptimal = wordCount >= minWords && wordCount <= maxWords;

    const handleInsertAccent = (char: string) => {
        insertCharIntoTextarea(textareaRef.current, char, setText);
    };

    // If Catalog View: Render Question Catalog
    if (view === "catalog") {
        return (
            <TaskQuestionCatalog
                exam="tcf-canada"
                skill="writing"
                taskId={taskId}
                taskTitle={baseTask.title}
                taskTitleFa={baseTask.faTitle}
                taskBadge={`TCF Canada EE • Tâche ${taskId}`}
                taskBadgeFa={`آزمون TCF کانادا • تسک نگارش ${taskId}`}
                taskDuration={baseTask.timeAllowed}
                taskDescription={baseTask.instructions}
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
                    exam="tcf-canada"
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                />
            )}

            {/* En-tête de la tâche avec consignes */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div>
                    <span className="text-xs font-bold text-[#C5A059] uppercase tracking-wider">
                        Épreuve d'Expression Écrite • {baseTask.title}
                    </span>
                    <h2 className="text-base font-bold text-[#1B365D] dark:text-blue-300">
                        {currentQ?.title || "Exigence de longueur et correction linguistique"}
                    </h2>
                </div>

                <div className="flex items-center gap-3">
                    <span className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {baseTask.timeAllowed}
                    </span>
                    <span className="px-3 py-1 rounded-lg bg-[#C5A059]/15 text-[#C5A059] border border-[#C5A059]/30 text-xs font-bold">
                        {baseTask.targetWords}
                    </span>
                </div>
            </div>

            {/* Layout principal: Sujet à gauche, Éditeur à droite */}
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-5 min-h-[75dvh]">
                {/* Colonne Gauche: Sujet et Consignes officielles */}
                <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between overflow-y-auto max-h-[80vh] shadow-xs">
                    <div className="space-y-4">
                        <div className="flex items-start gap-2.5 text-slate-900 dark:text-white font-bold text-sm border-b border-slate-100 dark:border-slate-800 pb-3">
                            <HelpCircle className="w-5 h-5 text-[#C5A059] shrink-0 mt-0.5" />
                            <span>Sujet de rédaction officiel :</span>
                        </div>

                        <div className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700 whitespace-pre-line" dir="ltr">
                            {subjectText}
                        </div>

                        <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 leading-relaxed" dir="ltr">
                            <strong>Consignes :</strong> {baseTask.instructions}
                        </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-400">
                        Tout plagiat ou texte mémorisé entraîne l'attribution de la note zéro selon le barème officiel France Éducation International.
                    </div>
                </div>

                {/* Colonne Droite: Zone de saisie et Barre d'accents français */}
                <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-xs">
                    <div className="flex-1 flex flex-col space-y-3">
                        {/* Barre d'accents français avec insertion directe */}
                        <FrenchAccentsToolbar onInsert={handleInsertAccent} />

                        {/* Éditeur de texte et studio de shadowing (Ghost Writing) */}
                        <GhostWritingEditor
                            value={text}
                            onChange={setText}
                            exam="tcf-canada"
                            taskId={taskId}
                            taskTitle={baseTask.title}
                            question={currentQ}
                            sampleAnswer={currentQ?.content?.sample_answer}
                            minWords={minWords}
                            maxWords={maxWords}
                            isSimulation={isSimulation}
                            placeholder="Rédigez votre réponse en français ici..."
                            onPasteBlock={() => alert("Le copier-coller est désactivé en mode simulation officielle du TCF.")}
                        />
                    </div>

                    {/* Pied de page avec bouton d'enregistrement et statut */}
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400">
                        <span>Sauvegarde automatique : Active</span>
                        <button
                            type="button"
                            onClick={() => {
                                if (currentQ?.id) markQuestionAsSolved(currentQ.id);
                                alert("Votre réponse a été enregistrée avec succès.");
                            }}
                            className="bg-[#1B365D] hover:bg-[#132742] text-white px-4 py-2 rounded-xl font-bold transition cursor-pointer flex items-center gap-1.5"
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
                    exam="tcf-canada"
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                    position="bottom"
                />
            )}
        </div>
    );
}

export default function TcfWritingTaskPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Chargement de l'épreuve écrite...</div>}>
            <TcfWritingContent />
        </Suspense>
    );
}
