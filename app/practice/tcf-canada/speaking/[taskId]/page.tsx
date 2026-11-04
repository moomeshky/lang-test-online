"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { HelpCircle, Clock, Volume2, Mic, Info, Sparkles, Loader2 } from "lucide-react";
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

interface TaskDetail {
    title: string;
    faTitle: string;
    prepTime: number; // in seconds
    speakTime: number; // in seconds
    promptFr: string;
    examinerAudioPrompt: string;
    instructions: string;
}

const TCF_SPEAKING_TASKS: Record<string, TaskDetail> = {
    "1": {
        title: "Tâche 1 : Entretien dirigé sans temps de préparation",
        faTitle: "تسک ۱: مصاحبه هدایت‌شده بدون زمان آماده‌سازی",
        prepTime: 0,
        speakTime: 120, // 2 minutes
        promptFr:
            "Bonjour. Pour commencer cette première épreuve, présentez-vous s'il vous plaît. Parlez-moi de votre ville d'origine, de votre parcours professionnel ou de vos études, et de vos loisirs préférés.",
        examinerAudioPrompt:
            "Bonjour. Pour commencer cette première épreuve, présentez-vous s'il vous plaît. Parlez-moi de votre ville d'origine, de votre parcours professionnel ou de vos études, et de vos loisirs préférés.",
        instructions:
            "Vous devez répondre aux questions de l'examinateur de façon naturelle et continue. Vous n'avez pas de temps de préparation. Parlez pendant environ 2 minutes.",
    },
    "2": {
        title: "Tâche 2 : Exercice en interaction (Trouver des informations)",
        faTitle: "تسک ۲: تمرین تعاملی پرسش و پاسخ (کسب اطلاعات)",
        prepTime: 120, // 2 minutes
        speakTime: 210, // 3 min 30 s
        promptFr:
            "Situation : Vous souhaitez vous inscrire à un club de sport à Montréal pour l'hiver. Vous téléphonez à l'accueil du complexe sportif pour obtenir des informations sur les activités proposées, les horaires d'ouverture, les tarifs d'abonnement et les équipements disponibles. Posez au moins 5 questions précises à l'examinateur qui joue le rôle de l'agent d'accueil.",
        examinerAudioPrompt:
            "Bonjour, complexe sportif de Montréal, je vous écoute. Quelles sont vos questions concernant nos abonnements et nos installations ?",
        instructions:
            "Vous disposez de 2 minutes de préparation. Vous devez poser une dizaine de questions pertinentes pour obtenir des renseignements détaillés. Durée de l'échange : 3 minutes 30.",
    },
    "3": {
        title: "Tâche 3 : Expression d'un point de vue argumenté",
        faTitle: "تسک ۳: بیان دیدگاه مستدل و دفاع از نظر شخصی",
        prepTime: 90, // 1 min 30 s
        speakTime: 180, // 3 minutes
        promptFr:
            "Sujet : « Selon de récents sondages, le télétravail à plein temps réduirait le sentiment d'appartenance à l'entreprise et la créativité des équipes. » Partagez-vous ce point de vue ? Donnez votre avis argumenté en illustrant vos propos avec des exemples tirés de votre expérience personnelle.",
        examinerAudioPrompt:
            "Pensez-vous que le travail à distance nuit à la créativité et aux relations entre collègues ? Exposez votre point de vue de manière structurée.",
        instructions:
            "Vous avez 1 minute 30 pour préparer vos arguments. Vous devez ensuite présenter un point de vue personnel, structuré et nuancé pendant environ 3 minutes sans être interrompu.",
    },
};

function TcfSpeakingContent() {
    const params = useParams();
    const searchParams = useSearchParams();
    const taskId = (params?.taskId as string) || "1";
    const currentTask = TCF_SPEAKING_TASKS[taskId] || TCF_SPEAKING_TASKS["1"];

    const initialQParam = searchParams.get("q");
    const [view, setView] = useState<"catalog" | "runner">(initialQParam !== null ? "runner" : "catalog");
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);

    const [phase, setPhase] = useState<"prep" | "speaking" | "finished">(
        currentTask.prepTime > 0 ? "prep" : "speaking"
    );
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
        loadQuestionsByTask("tcf", "speaking", taskId).then((items) => {
            if (alive) {
                // If DB items exist, use them; otherwise, create a seeded item from hardcoded task
                const finalQuestions: ExamQuestion[] =
                    items.length > 0
                        ? items
                        : [
                              {
                                  id: `tcf_eo_${taskId}_seeded`,
                                  exam_type: "tcf",
                                  skill: "speaking",
                                  task_code: `tcf_eo${taskId}`,
                                  title: currentTask.title,
                                  task_title: `Tâche ${taskId}`,
                                  difficulty: taskId === "1" ? "Easy" : taskId === "2" ? "Medium" : "Hard",
                                  prep_seconds: currentTask.prepTime,
                                  duration_seconds: currentTask.speakTime,
                                  content: {
                                      prompt_text: currentTask.promptFr,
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
                    setPhase(currentTask.prepTime > 0 ? "prep" : "speaking");
                }
            }
        });
        return () => {
            alive = false;
        };
    }, [taskId, currentTask.prepTime, currentTask.speakTime, currentTask.title, currentTask.promptFr, currentTask.examinerAudioPrompt, initialQParam]);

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
        setPhase(currentTask.prepTime > 0 ? "prep" : "speaking");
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
        setPhase(currentTask.prepTime > 0 ? "prep" : "speaking");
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
            formData.append("file", recordedBlob, "speaking_tcf.webm");
            formData.append("language", "fr");

            const transRes = await fetch("/api/ai/transcribe-audio", {
                method: "POST",
                body: formData,
            });

            const transData = await transRes.json();
            if (!transRes.ok) throw new Error(transData.error || "Erreur lors de la transcription.");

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
                    exam: "tcf-canada",
                    taskId: taskId,
                    userId,
                    authToken: token,
                });
                if (uploadRes.success && uploadRes.audioUrl) {
                    audioUrl = uploadRes.audioUrl;
                }
            } catch (storageErr) {
                console.warn("[TCF Speaking] Audio storage upload non-fatal error:", storageErr);
            }

            // 3. Multi-dimensional evaluation for TCF Canada
            const evalRes = await fetch("/api/ai/evaluate-speaking", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({
                    exam: "tcf-canada",
                    task_id: taskId,
                    task_type: `TCF Canada Expression Orale: ${currentTask.title}`,
                    prompt_text: promptFr,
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
                throw new Error(evalData.message || evalData.error || "Erreur lors de l'évaluation TCF.");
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
    const promptFr = currentQ?.content?.prompt_text || currentTask.promptFr;
    const audioPrompt = currentQ?.content?.audio_script || currentTask.examinerAudioPrompt;

    // Countdown timer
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
                exam="tcf-canada"
                skill="speaking"
                taskId={taskId}
                taskTitle={currentTask.title}
                taskTitleFa={currentTask.faTitle}
                taskBadge={`TCF Canada EO • Tâche ${taskId}`}
                taskBadgeFa={`آزمون TCF کانادا • تسک گفتاری ${taskId}`}
                taskDuration={`${Math.round(currentTask.speakTime / 60)} minutes`}
                taskDescription={currentTask.instructions}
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

            {/* Barre d'état de l'épreuve et minuteurs */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div>
                    <span className="text-xs font-bold text-[#C5A059] uppercase tracking-wider">
                        Épreuve d'Expression Orale • {currentTask.title}
                    </span>
                    <h2 className="text-base font-bold text-[#1B365D] dark:text-blue-300">
                        {currentQ?.title || "Évaluation continue du niveau NCLC"}
                    </h2>
                </div>

                <div className="flex items-center gap-3">
                    {/* Boîte Temps de préparation */}
                    {currentTask.prepTime > 0 && (
                        <div
                            className={`px-3.5 py-1.5 rounded-lg text-center border transition ${
                                phase === "prep"
                                    ? "bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 shadow-2xs"
                                    : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400"
                            }`}
                        >
                            <div className="text-[10px] uppercase font-bold tracking-wider">
                                Préparation
                            </div>
                            <div className="text-base font-mono font-bold">
                                {formatTimer(prepSeconds)}
                            </div>
                        </div>
                    )}

                    {/* Boîte Temps d'enregistrement */}
                    <div
                        className={`px-3.5 py-1.5 rounded-lg text-center border transition ${
                            phase === "speaking"
                                ? "bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 animate-pulse shadow-2xs"
                                : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400"
                        }`}
                    >
                        <div className="text-[10px] uppercase font-bold tracking-wider flex items-center justify-center gap-1">
                            <span
                                className={`w-2 h-2 rounded-full ${
                                    phase === "speaking" ? "bg-red-600" : "bg-slate-400"
                                }`}
                            />
                            Enregistrement
                        </div>
                        <div className="text-base font-mono font-bold">
                            {formatTimer(speakSeconds)}
                        </div>
                    </div>
                </div>
            </div>

            {/* Sujet et Instructions officielles */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 flex-1 flex flex-col justify-between shadow-xs">
                <div className="space-y-4">
                    <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 text-sm leading-relaxed" dir="ltr">
                        <div className="flex items-start gap-2.5 mb-2 text-[#1B365D] dark:text-blue-300 font-bold">
                            <HelpCircle className="w-5 h-5 shrink-0 mt-0.5" />
                            <span>Consigne & Sujet de l'épreuve :</span>
                        </div>
                        <p className="whitespace-pre-line text-slate-800 dark:text-slate-200 leading-relaxed pl-7">
                            {promptFr}
                        </p>
                    </div>

                    {/* Lecteur de consigne vocale de l'examinateur */}
                    <div className="p-4 bg-[#1B365D]/5 dark:bg-slate-800/80 rounded-xl border border-[#1B365D]/10 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3" dir="ltr">
                        <div className="flex items-center gap-2">
                            <Volume2 className="w-5 h-5 text-[#1B365D] dark:text-blue-400" />
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                Écoute de l'examinateur (Français standard) :
                            </span>
                        </div>
                        <NaturalAudioPlayer
                            key={currentQ?.id || currentIndex}
                            text={audioPrompt}
                            voice="fr-FR-HenriNeural"
                            label="Écouter l'examinateur"
                        />
                    </div>
                </div>

                {/* Enregistreur audio et statut */}
                <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800 flex flex-col items-center justify-center">
                    <ExamAudioRecorder
                        key={currentQ?.id || currentIndex}
                        exam="tcf-canada"
                        isRecordingExternal={phase === "speaking"}
                        autoStopSeconds={currentTask.speakTime}
                        onRecordingComplete={(blob, url) => {
                            setRecordedBlob(blob);
                            setRecordedUrl(url);
                            setPhase("finished");
                        }}
                    />

                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-4 font-medium text-center">
                        {phase === "prep" && "Temps de préparation en cours... Préparez vos arguments."}
                        {phase === "speaking" && "Microphone actif. Parlez clairement et de manière continue."}
                        {phase === "finished" && !recordedBlob && "Épreuve terminée. Votre enregistrement a été sauvegardé."}
                        {recordedBlob && "Enregistrement vocal terminé. Prêt pour l'évaluation IA."}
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
                                        : "bg-gradient-to-r from-blue-700 to-[#1B365D] hover:from-blue-800 hover:to-[#152a48] text-white hover:shadow-lg"
                                }`}
                            >
                                {isEvaluating ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        <span>Transcription Whisper & Évaluation NCLC en cours…</span>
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
                    exam="tcf-canada"
                    taskTitle={`TCF Canada Expression Orale: ${currentTask.title}`}
                    onRetry={() => {
                        resetEvaluationState();
                        setPrepSeconds(currentTask.prepTime);
                        setSpeakSeconds(currentTask.speakTime);
                        setPhase(currentTask.prepTime > 0 ? "prep" : "speaking");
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

export default function TcfSpeakingTaskPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Chargement de l'épreuve...</div>}>
            <TcfSpeakingContent />
        </Suspense>
    );
}
