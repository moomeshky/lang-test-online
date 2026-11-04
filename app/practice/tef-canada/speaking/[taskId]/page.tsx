"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { HelpCircle, Clock, Volume2, Mic, Info, AlertTriangle, Sparkles, Loader2 } from "lucide-react";
import NaturalAudioPlayer from "@/components/common/NaturalAudioPlayer";
import ExamAudioRecorder from "@/components/common/ExamAudioRecorder";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import SpeakingFeedbackCard from "@/components/practice/SpeakingFeedbackCard";
import type { SpeakingEvaluationResponse } from "@/app/api/ai/evaluate-speaking/route";
import { getSupabaseClient } from "@/lib/supabase";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { loadQuestionsByTask, type ExamQuestion } from "@/lib/questionsRepo";
import { uploadSpeakingAudio } from "@/lib/storage/audioUpload";
import { useAIQuota } from "@/hooks/useAIQuota";
import { AIQuotaBadge } from "@/components/practice/AIQuotaBadge";
import { QuotaExceededModal } from "@/components/practice/QuotaExceededModal";

interface TefSpeakingTask {
    title: string;
    faTitle: string;
    prepTime: number; // in seconds
    speakTime: number; // in seconds
    advertisementText: string;
    instructions: string;
    examinerAudioPrompt: string;
}

const TEF_SPEAKING_TASKS: Record<string, TefSpeakingTask> = {
    "1": {
        title: "Section A : Prise d'informations (Jeu de rôle)",
        faTitle: "بخش A: کسب اطلاعات از طریق مکالمه تلفنی",
        prepTime: 60, // 1 minute
        speakTime: 300, // 5 minutes
        advertisementText:
            "PETITE ANNONCE : « École de cirque pour adultes à Ottawa. Cours en soirée et fins de semaine : trapèze, acrobaties, jonglerie. Débutants acceptés. Tarifs dégressifs à la session. »\n\nVous êtes intéressé(e) par cette annonce. Vous téléphonez au responsable pour poser une dizaine de questions précises (tarifs, horaires, tenue exigée, certificat médical requis, nombre d'élèves par groupe, etc.).",
        instructions:
            "Vous avez 1 minute de préparation. Vous devez mener la conversation avec l'examinateur qui joue le rôle du responsable de l'école. Posez au moins 10 questions précises et variées. Durée : 5 minutes.",
        examinerAudioPrompt:
            "Bonjour, école des arts du cirque d'Ottawa, je vous écoute. Quelles sont vos questions concernant nos cours pour adultes ?",
    },
    "2": {
        title: "Section B : Convaincre un proche (Argumentation)",
        faTitle: "بخش B: متقاعد کردن دوست یا عضو خانواده",
        prepTime: 60, // 1 minute
        speakTime: 600, // 10 minutes
        advertisementText:
            "DOCUMENT : « Échangez votre maison pendant les vacances d'été ! Voyagez gratuitement au Canada et en Europe en troquant votre logement avec une autre famille. Inscription gratuite sur troc-maison.ca. »\n\nVous voulez convaincre votre ami(e) (l'examinateur) de tenter l'expérience avec vous pour vos prochaines vacances d'été. Votre ami(e) est très hésitant(e) et a des doutes sur la sécurité et le confort.",
        instructions:
            "Vous avez 1 minute pour préparer vos arguments. Vous devez convaincre votre ami(e) en réfutant ses objections avec enthousiasme, naturel et courtoisie. Durée : 10 minutes.",
        examinerAudioPrompt:
            "Écoute, ton idée d'échanger notre appartement avec des inconnus m'inquiète beaucoup. Et si les personnes cassaient nos affaires ou volaient nos objets de valeur ?",
    },
};

function TefSpeakingContent() {
    const params = useParams();
    const searchParams = useSearchParams();
    const taskId = (params?.taskId as string) || "1";
    const currentTask = TEF_SPEAKING_TASKS[taskId] || TEF_SPEAKING_TASKS["1"];

    const initialQParam = searchParams.get("q");
    const [view, setView] = useState<"catalog" | "runner">(initialQParam !== null ? "runner" : "catalog");
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);

    const [phase, setPhase] = useState<"prep" | "speaking" | "finished">("prep");
    const [prepSeconds, setPrepSeconds] = useState(currentTask.prepTime);
    const [speakSeconds, setSpeakSeconds] = useState(currentTask.speakTime);

    const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
    const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
    const [isEvaluating, setIsEvaluating] = useState(false);
    const [evaluationResult, setEvaluationResult] = useState<SpeakingEvaluationResponse | null>(null);
    const [transcriptionResult, setTranscriptionResult] = useState<{
        transcript: string;
        wpm: number;
        pause_count: number;
        duration: number;
    } | null>(null);
    const [evaluationError, setEvaluationError] = useState<string | null>(null);
    const [showQuotaModal, setShowQuotaModal] = useState(false);

    const { quota, isLoading: quotaLoading, isExceeded, refreshQuota } = useAIQuota();

    const resetEvaluationState = () => {
        setRecordedBlob(null);
        setRecordedUrl(null);
        setIsEvaluating(false);
        setEvaluationResult(null);
        setTranscriptionResult(null);
        setEvaluationError(null);
    };

    useEffect(() => {
        let alive = true;
        setIsLoading(true);
        loadQuestionsByTask("tef", "speaking", taskId).then((items) => {
            if (alive) {
                const finalQuestions: ExamQuestion[] =
                    items.length > 0
                        ? items
                        : [
                              {
                                  id: `tef_eo_${taskId}_seeded`,
                                  exam_type: "tef",
                                  skill: "speaking",
                                  task_code: `tef_eo${taskId}`,
                                  title: currentTask.title,
                                  task_title: `Section ${taskId === "1" ? "A" : "B"}`,
                                  difficulty: taskId === "1" ? "Medium" : "Hard",
                                  prep_seconds: currentTask.prepTime,
                                  duration_seconds: currentTask.speakTime,
                                  content: {
                                      prompt_text: currentTask.advertisementText,
                                      audio_script: currentTask.examinerAudioPrompt,
                                  },
                              },
                          ];
                setQuestions(finalQuestions);
                setIsLoading(false);
                if (finalQuestions.length > 0) {
                    const startIdx = initialQParam !== null ? Math.min(Number(initialQParam) || 0, finalQuestions.length - 1) : 0;
                    setCurrentIndex(startIdx);
                    const q = finalQuestions[startIdx];
                    setPrepSeconds(q.prep_seconds ?? currentTask.prepTime);
                    setSpeakSeconds(q.duration_seconds ?? currentTask.speakTime);
                    setPhase("prep");
                }
            }
        });
        return () => {
            alive = false;
        };
    }, [taskId, currentTask.prepTime, currentTask.speakTime, currentTask.title, currentTask.advertisementText, currentTask.examinerAudioPrompt, initialQParam]);

    // Bug 2 Fix: Scroll window to top on mount or question switch
    useEffect(() => {
        if (view === "runner" && typeof window !== "undefined") {
            window.scrollTo({ top: 0, behavior: "instant" });
        }
    }, [view, currentIndex]);

    const handleStartPractice = (idx: number, _q: ExamQuestion) => {
        if (!questions[idx]) return;
        resetEvaluationState();
        setCurrentIndex(idx);
        const q = questions[idx];
        setPrepSeconds(q.prep_seconds ?? currentTask.prepTime);
        setSpeakSeconds(q.duration_seconds ?? currentTask.speakTime);
        setPhase("prep");
        setView("runner");
        try {
            window.history.pushState(null, "", `${window.location.pathname}?q=${idx}`);
        } catch {}
    };

    const handleBackToList = () => {
        resetEvaluationState();
        setView("catalog");
        try {
            window.history.pushState(null, "", window.location.pathname);
        } catch {}
    };

    const handleSelectIndex = (idx: number) => {
        if (!questions[idx]) return;
        resetEvaluationState();
        setCurrentIndex(idx);
        const q = questions[idx];
        setPrepSeconds(q.prep_seconds ?? currentTask.prepTime);
        setSpeakSeconds(q.duration_seconds ?? currentTask.speakTime);
        setPhase("prep");
        try {
            window.history.replaceState(null, "", `${window.location.pathname}?q=${idx}`);
        } catch {}
    };

    const handleEvaluate = async () => {
        if (isExceeded) {
            setShowQuotaModal(true);
            return;
        }
        if (!recordedBlob) return;
        setIsEvaluating(true);
        setEvaluationError(null);
        try {
            // 1. Transcribe audio in French
            const formData = new FormData();
            formData.append("file", recordedBlob, "speaking_tef.webm");
            formData.append("language", "fr");

            const transRes = await fetch("/api/ai/transcribe-audio", {
                method: "POST",
                body: formData,
            });

            const transData = await transRes.json();
            if (!transRes.ok) throw new Error(transData.error || "Erreur lors de la transcription TEF.");

            const transcript = transData.transcript || "";
            const wpm = transData.wpm || 0;
            const pause_count = transData.pause_count || 0;
            const duration = transData.duration || currentTask.speakTime;

            setTranscriptionResult({ transcript, wpm, pause_count, duration });

            // 2. Resolve User & Upload Audio to Storage
            let userId: string | undefined;
            let token: string | undefined;

            const supabase = getSupabaseClient();
            if (supabase) {
                try {
                    const { data: { session } } = await supabase.auth.getSession();
                    if (session?.user) {
                        userId = session.user.id;
                        token = session.access_token;
                    }
                } catch {
                    // ignore
                }
            }

            let audioUrl: string | undefined;
            try {
                const uploadRes = await uploadSpeakingAudio({
                    blob: recordedBlob,
                    exam: "tef-canada",
                    taskId: taskId,
                    userId,
                    authToken: token,
                });
                if (uploadRes.success && uploadRes.audioUrl) {
                    audioUrl = uploadRes.audioUrl;
                }
            } catch (storageErr) {
                console.warn("[TEF Speaking] Audio storage upload non-fatal error:", storageErr);
            }

            // 3. Multi-dimensional evaluation for TEF Canada
            const evalRes = await fetch("/api/ai/evaluate-speaking", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({
                    exam: "tef-canada",
                    task_id: taskId,
                    task_type: `TEF Canada Expression Orale: ${currentTask.title}`,
                    prompt_text: currentTask.advertisementText,
                    transcript: transcript,
                    wpm: wpm,
                    pause_count: pause_count,
                    target_benchmark: "NCLC 8 (B2+)",
                    user_id: userId,
                    audio_url: audioUrl,
                }),
            });

            const evalData = await evalRes.json();
            if (!evalRes.ok) {
                if (evalRes.status === 429 || evalData?.error === "quota_exceeded") {
                    setShowQuotaModal(true);
                }
                throw new Error(evalData.message || evalData.error || "Erreur lors de l'évaluation TEF.");
            }

            setEvaluationResult(evalData);
            if (currentQ?.id) markQuestionAsSolved(currentQ.id);
            refreshQuota();
        } catch (err: any) {
            setEvaluationError(err?.message || "Erreur de connexion avec l'IA évaluateur.");
        } finally {
            setIsEvaluating(false);
        }
    };

    const currentQ = questions[currentIndex];
    const adText = currentQ?.content?.prompt_text || currentTask.advertisementText;
    const audioPrompt = currentQ?.content?.audio_script || currentTask.examinerAudioPrompt;

    useEffect(() => {
        if (view !== "runner") return;
        let timer: NodeJS.Timeout;
        if (phase === "prep" && prepSeconds > 0) {
            timer = setInterval(() => setPrepSeconds((s) => s - 1), 1000);
        } else if (phase === "prep" && prepSeconds === 0) {
            setPhase("speaking");
        } else if (phase === "speaking" && speakSeconds > 0) {
            timer = setInterval(() => setSpeakSeconds((s) => s - 1), 1000);
        } else if (phase === "speaking" && speakSeconds === 0) {
            setPhase("finished");
            if (currentQ?.id) markQuestionAsSolved(currentQ.id);
        }
        return () => clearInterval(timer);
    }, [view, phase, prepSeconds, speakSeconds, currentQ?.id]);

    const formatTimer = (sec: number) => {
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return `${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;
    };

    // If Catalog View: Render Question Catalog
    if (view === "catalog") {
        return (
            <TaskQuestionCatalog
                exam="tef-canada"
                skill="speaking"
                taskId={taskId}
                taskTitle={currentTask.title}
                taskTitleFa={currentTask.faTitle}
                taskBadge={`TEF Canada EO • Section ${taskId === "1" ? "A" : "B"}`}
                taskBadgeFa={`آزمون TEF کانادا • بخش گفتاری ${taskId === "1" ? "A" : "B"}`}
                taskDuration={`${Math.round(currentTask.speakTime / 60)} minutes`}
                taskDescription={currentTask.instructions}
                questions={questions}
                isLoading={isLoading}
                backHref="/practice/tef-canada"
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

            {/* Barre d'état TEF Canada */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div>
                    <span className="text-xs font-bold text-red-600 uppercase tracking-wider">
                        Épreuve d'Expression Orale • {currentTask.title}
                    </span>
                    <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
                        {currentQ?.title || "Interlocution en direct avec l'examinateur"}
                    </h2>
                </div>

                <div className="flex items-center gap-3">
                    <div
                        className={`px-3.5 py-1.5 rounded-lg text-center border transition ${
                            phase === "prep"
                                ? "bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 shadow-2xs"
                                : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400"
                        }`}
                    >
                        <div className="text-[10px] uppercase font-bold tracking-wider">Préparation</div>
                        <div className="text-base font-mono font-bold">{formatTimer(prepSeconds)}</div>
                    </div>

                    <div
                        className={`px-3.5 py-1.5 rounded-lg text-center border transition ${
                            phase === "speaking"
                                ? "bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 animate-pulse shadow-2xs"
                                : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400"
                        }`}
                    >
                        <div className="text-[10px] uppercase font-bold tracking-wider flex items-center justify-center gap-1">
                            <span className={`w-2 h-2 rounded-full ${phase === "speaking" ? "bg-red-600" : "bg-slate-400"}`} />
                            Échange oral
                        </div>
                        <div className="text-base font-mono font-bold">{formatTimer(speakSeconds)}</div>
                    </div>
                </div>
            </div>

            {/* Document de base et Consignes */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 flex-1 flex flex-col justify-between shadow-xs">
                <div className="space-y-4">
                    <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 text-sm leading-relaxed" dir="ltr">
                        <div className="flex items-start gap-2.5 mb-2 text-red-700 dark:text-red-400 font-bold">
                            <HelpCircle className="w-5 h-5 shrink-0 mt-0.5" />
                            <span>Document déclencheur officiel :</span>
                        </div>
                        <p className="whitespace-pre-line text-slate-800 dark:text-slate-200 leading-relaxed pl-7">
                            {adText}
                        </p>
                    </div>

                    <div className="p-4 bg-red-50/40 dark:bg-slate-800/80 rounded-xl border border-red-100 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3" dir="ltr">
                        <div className="flex items-center gap-2">
                            <Volume2 className="w-5 h-5 text-red-600" />
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                Réplique d'ouverture de l'examinateur :
                            </span>
                        </div>
                        <NaturalAudioPlayer
                            key={currentQ?.id || currentIndex}
                            text={audioPrompt}
                            voice="fr-CA-JeanNeural"
                            label="Écouter l'interlocuteur"
                        />
                    </div>
                </div>

                {/* Enregistreur et consignes vocales */}
                <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800 flex flex-col items-center justify-center">
                    <ExamAudioRecorder
                        key={currentQ?.id || currentIndex}
                        exam="tef-canada"
                        isRecordingExternal={phase === "speaking"}
                        autoStopSeconds={currentTask.speakTime}
                        onRecordingComplete={(blob, url) => {
                            setRecordedBlob(blob);
                            setRecordedUrl(url);
                            setPhase("finished");
                        }}
                    />

                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-4 font-medium text-center">
                        {phase === "prep" && "Prenez connaissance du document et préparez vos questions ou arguments."}
                        {phase === "speaking" && "Parlez à votre interlocuteur de façon naturelle et persuasive."}
                        {phase === "finished" && !recordedBlob && "Section terminée. Prêt à passer à la section suivante."}
                        {recordedBlob && "Enregistrement vocal TEF sauvegardé. Prêt pour l'évaluation IA."}
                    </p>

                    {/* Action d'évaluation & Quota Visibility */}
                    {(recordedBlob || phase === "finished") && !evaluationResult && (
                        <div className="mt-4 flex flex-col items-center gap-2">
                            <AIQuotaBadge
                                quota={quota}
                                isLoading={quotaLoading}
                                onClick={() => setShowQuotaModal(true)}
                            />
                            <button
                                type="button"
                                disabled={isEvaluating || !recordedBlob || isExceeded}
                                onClick={() => {
                                    if (isExceeded) {
                                        setShowQuotaModal(true);
                                        return;
                                    }
                                    handleEvaluate();
                                }}
                                className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-md transition cursor-pointer disabled:opacity-50 ${
                                    isExceeded
                                        ? "bg-slate-400 dark:bg-slate-700 text-white cursor-not-allowed"
                                        : "bg-gradient-to-r from-red-700 to-[#990000] hover:from-red-800 hover:to-[#800000] text-white hover:shadow-lg"
                                }`}
                            >
                                {isEvaluating ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        <span>Transcription Whisper & Évaluation TEF en cours…</span>
                                    </>
                                ) : isExceeded ? (
                                    <>
                                        <span>🚫 پایان سهمیه ارزیابی امروز</span>
                                    </>
                                ) : (
                                    <>
                                        <Sparkles className="w-4 h-4 text-amber-300" />
                                        <span>ارزیابی پاسخ (Whisper STT + AI Scoring)</span>
                                    </>
                                )}
                            </button>
                            {evaluationError && (
                                <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                                    {evaluationError}
                                </p>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Speaking Feedback Card Modal/Section */}
            {(evaluationResult || transcriptionResult) && transcriptionResult && (
                <SpeakingFeedbackCard
                    evaluation={evaluationResult}
                    isLoadingEvaluation={isEvaluating && !evaluationResult}
                    transcript={transcriptionResult.transcript}
                    wpm={transcriptionResult.wpm}
                    pauseCount={transcriptionResult.pause_count}
                    durationSeconds={transcriptionResult.duration}
                    exam="tef-canada"
                    taskTitle={`TEF Canada Expression Orale: ${currentTask.title}`}
                    onRetry={() => {
                        resetEvaluationState();
                        setPrepSeconds(currentTask.prepTime);
                        setSpeakSeconds(currentTask.speakTime);
                        setPhase("prep");
                    }}
                    onClose={() => resetEvaluationState()}
                />
            )}

            {/* Bottom Question Navigator */}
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

            {/* Quota Exceeded Modal */}
            <QuotaExceededModal
                isOpen={showQuotaModal}
                onClose={() => setShowQuotaModal(false)}
                quota={quota}
            />
        </div>
    );
}

export default function TefSpeakingTaskPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Chargement de l'épreuve orale...</div>}>
            <TefSpeakingContent />
        </Suspense>
    );
}
