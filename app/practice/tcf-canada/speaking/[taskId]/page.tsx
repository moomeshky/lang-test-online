"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
    HelpCircle,
    Volume2,
    Sparkles,
    Loader2,
    ShieldAlert,
    Pause,
    Play,
    RotateCcw,
    FastForward,
    BookOpen,
    ChevronDown,
    ChevronUp,
    MessageSquare,
    FileText,
} from "lucide-react";
import NaturalAudioPlayer from "@/components/common/NaturalAudioPlayer";
import ExamAudioRecorder from "@/components/common/ExamAudioRecorder";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import SpeakingFeedbackCard from "@/components/practice/SpeakingFeedbackCard";
import type { SpeakingEvaluationResponse } from "@/app/api/ai/evaluate-speaking/route";
import { usePlatform } from "@/components/PlatformContext";
import { getSupabaseClient } from "@/lib/supabase";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { recordLocalQuestionAttempt } from "@/lib/submissionsRepo";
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
    durationLabel: string;
    promptFr: string;
    faPrompt: string;
    examinerAudioPrompt: string;
    instructions: string;
    defaultShablons: { label: string; phrase: string; fa: string }[];
    defaultVocab: { word: string; fa: string }[];
    defaultSampleAnswer: string;
}

function playOfficialStartBeep() {
    if (typeof window === "undefined") return;
    try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.28);
    } catch {
        // ignore audio context restrictions
    }
}

const TCF_SPEAKING_TASKS: Record<string, TaskDetail> = {
    "1": {
        title: "Tâche 1 : Entretien dirigé (Sans préparation)",
        faTitle: "تسک ۱: مصاحبه هدایت‌شده بدون زمان آماده‌سازی (۲ دقیقه)",
        prepTime: 0,
        speakTime: 120, // 2 minutes
        durationLabel: "2 min • Sans préparation",
        promptFr:
            "Bonjour. Pour commencer cette première épreuve, présentez-vous s'il vous plaît. Parlez-moi de votre ville d'origine, de votre parcours professionnel ou de vos études, de vos loisirs et des raisons qui motivent votre projet d'installation au Canada.",
        faPrompt:
            "سلام. برای شروع این بخش اول، لطفاً خودتان را معرفی کنید. درباره شهر محل زندگی، سوابق تحصیلی و شغلی، علایق شخصی و دلایل تصمیم خود برای مهاجرت و زندگی در کانادا صحبت کنید (۲ دقیقه بدون زمان آمادگی).",
        examinerAudioPrompt:
            "Bonjour. Pour commencer cette première épreuve, présentez-vous s'il vous plaît. Parlez-moi de votre parcours professionnel, de vos loisirs et de votre projet au Canada.",
        instructions:
            "Épreuve officielle FEI — Tâche 1 : Aucun temps de préparation (0 s). Vous échangez directement avec l'examinateur pendant 2 minutes (120 secondes) sur des sujets familiers (présentation, parcours, projets).",
        defaultShablons: [
            {
                label: "شروع ساختاریافته معرفی (NCLC 9+)",
                phrase: "Tout d'abord, permettez-moi de me présenter brièvement : je suis ingénieur en informatique depuis maintenant sept ans...",
                fa: "پیش از هر چیز اجازه دهید به طور خلاصه خودم را معرفی کنم: من اکنون هفت سال است که مهندس نرم‌افزار هستم...",
            },
            {
                label: "پیوند دادن گذشته به پروژه مهاجرت به کانادا",
                phrase: "Après avoir consolidé mon expertise dans mon pays d'origine, j'envisage désormais de m'établir au Canada afin de...",
                fa: "پس از تثبیت تخصصم در کشور مبدا، اکنون قصد دارم در کانادا مستقر شوم تا...",
            },
            {
                label: "استفاده از شرطی و التزامی برای بیان اهداف",
                phrase: "J'aimerais vivement que cette expérience canadienne puisse m'offrir de nouvelles perspectives tant professionnelles que culturelles.",
                fa: "بسیار مایلم که این تجربه کانادایی بتواند افق‌های جدید شغلی و فرهنگی برایم فراهم کند.",
            },
        ],
        defaultVocab: [
            { word: "un parcours polyvalent", fa: "یک مسیر شغلی چندبعدی" },
            { word: "s'épanouir professionnellement", fa: "شکوفا شدن از نظر شغلی" },
            { word: "relever de nouveaux défis", fa: "رویارویی با چالش‌های جدید" },
            { word: "un milieu multiculturel", fa: "یک محیط چندفرهنگی" },
        ],
        defaultSampleAnswer:
            "Bonjour. Je m'appelle Amir et je vis actuellement à Téhéran, où j'exerce en tant qu'analyste financier depuis six ans après l'obtention de mon master en gestion. Au quotidien, mon travail consiste à évaluer la rentabilité des projets d'investissement, un domaine qui me passionne par son exigence analytique. En dehors du bureau, je pratique la randonnée en montagne et je m'intéresse particulièrement à la littérature francophone. Aujourd'hui, si je souhaite m'installer au Canada, c'est avant tout pour évoluer dans un environnement bilingue, dynamique et ouvert à l'innovation, où je pourrai mettre mes compétences au service du secteur bancaire canadien.",
    },
    "2": {
        title: "Tâche 2 : Exercice en interaction (Jeu de rôle)",
        faTitle: "تسک ۲: ایفای نقش و پرسش‌گری از ممتحن (۲ دقیقه آمادگی + ۳:۳۰ مکالمه)",
        prepTime: 120, // 2 minutes
        speakTime: 210, // 3 min 30 s
        durationLabel: "5 min 30 s • 2m prép + 3m30 échange",
        promptFr:
            "Situation : Vous venez de vous installer à Montréal et vous souhaitez inscrire votre famille à un centre sportif et culturel municipal. Vous vous renseignez auprès de l'agent d'accueil (joué par l'examinateur) sur les activités proposées, les horaires, les tarifs réduits, les modalités d'inscription et l'accès aux équipements.",
        faPrompt:
            "موقعیت: شما به تازگی در مونترال ساکن شده‌اید و می‌خواهید خانواده خود را در یک مرکز ورزشی و فرهنگی شهرداری ثبت‌نام کنید. از مسئول پذیرش (ممتحن) درباره فعالیت‌ها، ساعات کاری، تخفیف‌های خانوادگی، مدارک ثبت‌نام و امکانات سوال بپرسید (حداقل ۸ تا ۱۰ سوال دقیق).",
        examinerAudioPrompt:
            "Bonjour, bienvenue au centre sportif et culturel municipal de Montréal. En quoi puis-je vous renseigner aujourd'hui ?",
        instructions:
            "Épreuve officielle FEI — Tâche 2 : Vous disposez de 2 minutes (120 s) de préparation avec prise de notes autorisée. L'échange dure ensuite 3 minutes 30 secondes (210 s) : posez entre 8 et 10 questions variées et rebondissez sur les réponses de l'examinateur.",
        defaultShablons: [
            {
                label: "شروع مودبانه مکالمه و معرفی موقعیت",
                phrase: "Bonjour Monsieur/Madame, nouvellement installé dans le quartier, je souhaiterais obtenir quelques renseignements au sujet de vos activités.",
                fa: "سلام آقا/خانم، به عنوان ساکن جدید محله، می‌خواستم اطلاعاتی درباره فعالیت‌های مرکز شما دریافت کنم.",
            },
            {
                label: "فرمول پرسش سطح بالا با وارونگی فعل (Inversion)",
                phrase: "Pourriez-vous m'indiquer quels sont les créneaux horaires prévus pour les adultes en soirée ?",
                fa: "آیا ممکن است بفرمایید چه بازه‌های زمانی در عصر برای بزرگسالان در نظر گرفته شده است؟",
            },
            {
                label: "پیگیری پاسخ ممتحن و پرسش شرطی",
                phrase: "C'est parfait. Par ailleurs, existerait-il un tarif préférentiel si nous souscrivons un abonnement annuel familial ?",
                fa: "عالی است. ضمناً آیا در صورت تهیه اشتراک سالانه خانوادگی، تعرفه تخفیف‌دار وجود دارد؟",
            },
        ],
        defaultVocab: [
            { word: "un tarif dégressif / préférentiel", fa: "تعرفه پلکانی / تخفیف‌دار" },
            { word: "les modalités de résiliation", fa: "شرایط لغو قرارداد" },
            { word: "un justificatif de domicile", fa: "مدرک اثبات آدرس سکونت" },
            { word: "une séance d'essai gratuite", fa: "یک جلسه آزمایشی رایگان" },
        ],
        defaultSampleAnswer:
            "Bonjour Madame. Venant tout juste d'emménager dans l'arrondissement, j'aimerais inscrire ma famille à votre complexe sportif. Tout d'abord, pourriez-vous me préciser quelles disciplines aquatiques et collectives vous proposez cette saison ? Entendu. Concernant les horaires, le centre reste-t-il accessible tard en semaine ainsi que la fin de semaine ? Par ailleurs, auriez-vous une grille tarifaire familiale ou un rabais pour les résidents de la commune ? Quels justificatifs devrais-je fournir lors de l'inscription ? Enfin, serait-il possible d'effectuer une séance d'essai avant de nous engager pour l'année ?",
    },
    "3": {
        title: "Tâche 3 : Expression d'un point de vue (Sans préparation)",
        faTitle: "تسک ۳: بیان دیدگاه و مونولوگ استدلالی بدون آمادگی (۴ دقیقه و ۳۰ ثانیه)",
        prepTime: 0, // Official FEI TCF Canada: 0s preparation!
        speakTime: 270, // Official FEI TCF Canada: 4 min 30 s (270s)!
        durationLabel: "4 min 30 s • Sans préparation",
        promptFr:
            "Sujet : « Selon de récents sondages, le télétravail à plein temps réduirait le sentiment d'appartenance à l'entreprise et la créativité des équipes. » Partagez-vous ce point de vue ? Donnez votre avis argumenté et nuancé en l'illustrant avec des exemples concrets.",
        faPrompt:
            "موضوع: «طبق نظرسنجی‌های اخیر، دورکاری تمام‌وقت حس تعلق به شرکت و خلاقیت تیم‌ها را کاهش می‌دهد.» آیا با این دیدگاه موافقید؟ نظر مستدل و دوطرفه (Thèse / Nuance / Synthèse) خود را با مثال‌های ملموس بیان کنید (۴ دقیقه و ۳۰ ثانیه بدون زمان آمادگی).",
        examinerAudioPrompt:
            "Voici votre sujet pour la troisième tâche : Pensez-vous que le télétravail à plein temps nuit à la créativité et à la cohésion des équipes ? Vous avez quatre minutes trente pour exposer votre point de vue, sans temps de préparation.",
        instructions:
            "Épreuve officielle FEI — Tâche 3 : Sans temps de préparation (0 s). Vous devez construire et défendre un monologue argumenté et nuancé pendant 4 minutes 30 secondes (270 s).",
        defaultShablons: [
            {
                label: "مقدمه و طرح مسئله (Problématique C1)",
                phrase: "La question que vous soulevez est tout à fait centrale dans le monde du travail contemporain. À première vue, on pourrait penser que...",
                fa: "پرسشی که مطرح کردید در دنیای کار امروز کاملاً کلیدی است. در نگاه اول شاید بتوان تصور کرد که...",
            },
            {
                label: "استدلال اول و مثال عینی",
                phrase: "D'une part, il est indéniable que l'isolement prolongé à domicile peut affaiblir les échanges spontanés qui nourrissent l'innovation...",
                fa: "از یک سو، انکارناپذیر است که انزوای طولانی‌مدت در خانه می‌تواند تعاملات خودجوشی را که خلاقیت را تغذیه می‌کنند تضعیف کند...",
            },
            {
                label: "ایجاد تعادل (Nuance + Subjonctif) و نتیجه‌گیری",
                phrase: "Néanmoins, bien que le présentiel favorise la synergie, je demeure convaincu qu'un modèle hybride bien encadré constitue le compromis idéal.",
                fa: "با این حال، هرچند حضور فیزیکی هم‌افزایی را تقویت می‌کند، من همچنان معتقدم که یک مدل ترکیبی قانون‌مند بهترین راه‌حل میانه است.",
            },
        ],
        defaultVocab: [
            { word: "la cohésion d'équipe", fa: "انسجام تیمی" },
            { word: "l'émulation collective", fa: "هم‌افزایی و رقابت سازنده گروهی" },
            { word: "à double tranchant", fa: "شمشیر دولبه" },
            { word: "un compromis équilibré", fa: "یک مصالحه متعادل" },
        ],
        defaultSampleAnswer:
            "La question de l'impact du télétravail intégral sur la cohésion et la créativité des entreprises est aujourd'hui au cœur des débats managériaux. Pour ma part, j'estime que si le travail à distance offre une souplesse appréciable, sa pratique exclusive à plein temps comporte effectivement des risques réels d'isolement. En premier lieu, la créativité naît souvent d'échanges informels autour d'un café ou d'une discussion spontanée entre collègues, des moments difficiles à reproduire par écran interposé. En second lieu, l'absence de contact physique prolongé peut éroder la culture d'entreprise, en particulier chez les nouvelles recrues. Toutefois, il serait excessif de condamner le télétravail dans son ensemble : bien qu'il puisse distendre les liens sociaux s'il est mal géré, l'adoption d'une formule hybride — trois jours au bureau et deux jours à domicile — permet de concilier concentration individuelle et intelligence collective.",
    },
};

function TcfSpeakingContent() {
    const params = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const taskId = (params?.taskId as string) || "1";
    const currentTask = TCF_SPEAKING_TASKS[taskId] || TCF_SPEAKING_TASKS["1"];

    const { examMode, setExamMode, setPracticeMode, setActiveExam } = usePlatform();
    const urlMode = searchParams.get("mode");

    useEffect(() => {
        setActiveExam("TCF");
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
    const [view, setView] = useState<"catalog" | "runner">(initialQParam !== null ? "runner" : "catalog");
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);

    const resolveEffectivePrep = (q?: ExamQuestion) => q?.prep_seconds ?? currentTask.prepTime;
    const resolveEffectiveSpeak = (q?: ExamQuestion) => q?.duration_seconds ?? currentTask.speakTime;

    // In Simulator mode: if prepTime === 0 (Tâche 1 & Tâche 3), starts immediately in "speaking".
    // In Practice mode: if prepTime === 0, starts in "ready" so the learner can read the prompt & helpers before recording!
    const getInitialPhase = (prepSec: number, simMode: boolean): "ready" | "prep" | "speaking" | "finished" => {
        if (prepSec > 0) return "prep";
        return simMode ? "speaking" : "ready";
    };

    const [phase, setPhase] = useState<"ready" | "prep" | "speaking" | "finished">(() =>
        getInitialPhase(currentTask.prepTime, isSimulation)
    );
    const [prepSeconds, setPrepSeconds] = useState(currentTask.prepTime);
    const [speakSeconds, setSpeakSeconds] = useState(currentTask.speakTime);
    const [isTimerPaused, setIsTimerPaused] = useState(false);
    const [showPracticeHelper, setShowPracticeHelper] = useState(true);
    const [notesText, setNotesText] = useState("");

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
    const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

    const { quota, isLoading: quotaLoading, isExceeded, refreshQuota } = useAIQuota();

    const resetEvaluationState = () => {
        setRecordedBlob(null);
        setRecordedUrl(null);
        setIsEvaluating(false);
        setEvaluationResult(null);
        setTranscriptionResult(null);
        setEvaluationError(null);
        setIsTimerPaused(false);
    };

    const handleSwitchMode = (targetSim: boolean) => {
        const nextMode = targetSim ? "simulator" : "practice";
        setPracticeMode(nextMode);
        setExamMode(targetSim ? "simulation" : "practice");
        const q = questions[currentIndex];
        const pSec = resolveEffectivePrep(q);
        const sSec = resolveEffectiveSpeak(q);
        resetEvaluationState();
        setPrepSeconds(pSec);
        setSpeakSeconds(sSec);
        const nextPhase = getInitialPhase(pSec, targetSim);
        setPhase(nextPhase);
        if (nextPhase === "speaking") playOfficialStartBeep();

        const nextParams = new URLSearchParams(searchParams?.toString() || "");
        nextParams.set("mode", nextMode);
        router.replace(`${window.location.pathname}?${nextParams.toString()}`, { scroll: false });
    };

    useEffect(() => {
        let alive = true;
        setIsLoading(true);
        loadQuestionsByTask("tcf", "speaking", taskId).then((items) => {
            if (alive) {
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
                                      fa_translation: currentTask.faPrompt,
                                      audio_script: currentTask.examinerAudioPrompt,
                                      shablons: currentTask.defaultShablons,
                                      suggested_vocab: currentTask.defaultVocab,
                                      sample_answer: currentTask.defaultSampleAnswer,
                                  },
                              },
                          ];
                setQuestions(finalQuestions);
                setIsLoading(false);
                if (finalQuestions.length > 0) {
                    const startIdx = initialQParam !== null ? Math.min(Number(initialQParam) || 0, finalQuestions.length - 1) : 0;
                    setCurrentIndex(startIdx);
                    const q = finalQuestions[startIdx];
                    const pSec = resolveEffectivePrep(q);
                    const sSec = resolveEffectiveSpeak(q);
                    setPrepSeconds(pSec);
                    setSpeakSeconds(sSec);
                    setPhase(getInitialPhase(pSec, isSimulation));
                }
            }
        });
        return () => {
            alive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [taskId]);

    useEffect(() => {
        if (view === "runner" && typeof window !== "undefined") {
            window.scrollTo({ top: 0, behavior: "instant" });
        }
    }, [view, currentIndex]);

    const handleStartPractice = (idx: number, _q: ExamQuestion) => {
        if (!questions[idx]) return;
        resetEvaluationState();
        setNotesText("");
        setCurrentIndex(idx);
        const q = questions[idx];
        const pSec = resolveEffectivePrep(q);
        const sSec = resolveEffectiveSpeak(q);
        setPrepSeconds(pSec);
        setSpeakSeconds(sSec);
        const nextPhase = getInitialPhase(pSec, isSimulation);
        setPhase(nextPhase);
        if (nextPhase === "speaking") playOfficialStartBeep();
        setView("runner");
        try {
            window.history.pushState(null, "", `${window.location.pathname}?q=${idx}&mode=${modeQueryValue}`);
        } catch {}
    };

    const handleBackToList = () => {
        resetEvaluationState();
        setView("catalog");
        try {
            window.history.pushState(null, "", `${window.location.pathname}?mode=${modeQueryValue}`);
        } catch {}
    };

    const handleSelectIndex = (idx: number) => {
        if (!questions[idx]) return;
        resetEvaluationState();
        setNotesText("");
        setCurrentIndex(idx);
        const q = questions[idx];
        const pSec = resolveEffectivePrep(q);
        const sSec = resolveEffectiveSpeak(q);
        setPrepSeconds(pSec);
        setSpeakSeconds(sSec);
        const nextPhase = getInitialPhase(pSec, isSimulation);
        setPhase(nextPhase);
        if (nextPhase === "speaking") playOfficialStartBeep();
        try {
            window.history.replaceState(null, "", `${window.location.pathname}?q=${idx}&mode=${modeQueryValue}`);
        } catch {}
    };

    const handleStartRecordingNow = () => {
        setPrepSeconds(0);
        setIsTimerPaused(false);
        setPhase("speaking");
        playOfficialStartBeep();
    };

    const handleResetTimers = () => {
        const q = questions[currentIndex];
        const pSec = resolveEffectivePrep(q);
        const sSec = resolveEffectiveSpeak(q);
        resetEvaluationState();
        setPrepSeconds(pSec);
        setSpeakSeconds(sSec);
        setPhase(getInitialPhase(pSec, isSimulation));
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
            const duration = transData.duration || resolveEffectiveSpeak(currentQ);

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
                    question_id: currentQ?.id,
                    task_type: `TCF Canada Expression Orale: ${currentTask.title}`,
                    prompt_text: promptFr,
                    transcript: transcript,
                    wpm: wpm,
                    pause_count: pause_count,
                    target_benchmark: "NCLC 8 (B2+)",
                    user_id: userId,
                    audio_url: audioUrl,
                    is_visual_task: Boolean(questionImageUrl) || taskId === "2" || taskId === "3",
                    image_key_elements: imageKeyElements,
                    key_points: imageKeyElements,
                    sample_answer: sampleAnswer || undefined,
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
            if (currentQ?.id) {
                markQuestionAsSolved(currentQ.id);
                recordLocalQuestionAttempt({
                    questionId: currentQ.id,
                    score: evalData.overall_score ?? null,
                    benchmarkLevel: evalData.estimated_benchmark || evalData.clb_level || null,
                    exam: "tcf-canada",
                });
            }
            refreshQuota();
        } catch (err: any) {
            setEvaluationError(err?.message || "Erreur de connexion avec l'IA évaluateur.");
        } finally {
            setIsEvaluating(false);
        }
    };

    const currentQ = questions[currentIndex];
    const effectivePrepTime = resolveEffectivePrep(currentQ);
    const effectiveSpeakTime = resolveEffectiveSpeak(currentQ);
    const promptFr = currentQ?.content?.prompt_text || currentTask.promptFr;
    const faTranslation = currentQ?.content?.fa_translation || currentTask.faPrompt;
    const audioPrompt = currentQ?.content?.audio_script || currentTask.examinerAudioPrompt;
    const questionImageUrl = currentQ?.content?.image_url || currentQ?.metadata?.image_url || "";
    const imageKeyElements =
        currentQ?.content?.image_key_elements && currentQ.content.image_key_elements.length > 0
            ? currentQ.content.image_key_elements
            : currentQ?.content?.key_points || [];
    const shablons =
        currentQ?.content?.shablons && currentQ.content.shablons.length > 0
            ? currentQ.content.shablons
            : currentTask.defaultShablons;
    const suggestedVocab =
        currentQ?.content?.suggested_vocab && currentQ.content.suggested_vocab.length > 0
            ? currentQ.content.suggested_vocab
            : currentTask.defaultVocab;
    const examinerReplies = currentQ?.content?.examiner_replies || [];
    const sampleAnswer = currentQ?.content?.sample_answer || currentTask.defaultSampleAnswer;

    // Countdown timer
    useEffect(() => {
        if (view !== "runner") return;
        if (!isSimulation && isTimerPaused) return;
        let timer: NodeJS.Timeout;
        if (phase === "prep" && prepSeconds > 0) {
            timer = setInterval(() => setPrepSeconds((s) => s - 1), 1000);
        } else if (phase === "prep" && prepSeconds === 0) {
            setPhase("speaking");
            playOfficialStartBeep();
        } else if (phase === "speaking" && speakSeconds > 0) {
            timer = setInterval(() => setSpeakSeconds((s) => s - 1), 1000);
        } else if (phase === "speaking" && speakSeconds === 0) {
            setPhase("finished");
            if (currentQ?.id) markQuestionAsSolved(currentQ.id);
        }
        return () => clearInterval(timer);
    }, [view, phase, prepSeconds, speakSeconds, currentQ?.id, isSimulation, isTimerPaused]);

    const formatTimer = (sec: number) => {
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return `${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;
    };

    // If Catalog View: Render Question Catalog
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
                                    شبیه‌ساز رسمی گفتاری TCF Canada ({currentTask.durationLabel})
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-600 text-white">
                                    <Sparkles className="w-3.5 h-3.5" />
                                    مود تمرینی آزاد گفتاری (توقف/ریست تایمر + شابلون NCLC 9+ + نمونه پاسخ صوتی)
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
                    exam="tcf-canada"
                    skill="speaking"
                    taskId={taskId}
                    taskTitle={currentTask.title}
                    taskTitleFa={currentTask.faTitle}
                    taskBadge={`TCF Canada EO • Tâche ${taskId}`}
                    taskBadgeFa={`آزمون TCF کانادا • تسک گفتاری ${taskId}`}
                    taskDuration={currentTask.durationLabel}
                    taskDescription={currentTask.instructions}
                    questions={questions}
                    isLoading={isLoading}
                    backHref={`/practice/tcf-canada?skill=speaking&mode=${modeQueryValue}`}
                    onStartPractice={handleStartPractice}
                />
            </div>
        );
    }

    // Runner View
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
                            مود شبیه‌ساز رسمی (FEI Strict)
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold bg-indigo-600 text-white">
                            <Sparkles className="w-3.5 h-3.5" />
                            مود تمرینی آزاد (Open Practice)
                        </span>
                    )}
                    <span className="text-xs text-[var(--text-muted)]">
                        {isSimulation
                            ? effectivePrepTime === 0
                                ? `بدون زمان آمادگی (ضبط فوری ${formatTimer(effectiveSpeakTime)}) • تک‌بار ضبط`
                                : `${formatTimer(effectivePrepTime)} آمادگی + ${formatTimer(effectiveSpeakTime)} مکالمه • بدون توقف`
                            : "کنترل کامل تایمر • دسترسی به شابلون‌های NCLC 9+، ترجمه فارسی و نمونه پاسخ صوتی"}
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

            {/* Question Navigator Carousel with Back to List Button */}
            {questions.length > 0 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    exam="tcf-canada"
                    questionId={currentQ?.id}
                    isPrediction={currentQ?.is_prediction}
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                />
            )}

            {/* Barre d'état de l'épreuve et minuteurs */}
            <div className="ui-card p-4 rounded-xl flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div>
                    <span className="text-xs font-bold text-[#C5A059] uppercase tracking-wider">
                        Épreuve d&apos;Expression Orale • {currentTask.title}
                    </span>
                    <h2 className="text-base font-bold text-[var(--theme-primary)]">
                        {currentQ?.title || "Évaluation continue du niveau NCLC"}
                    </h2>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5" dir="rtl">
                        {currentTask.faTitle}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    {/* Practice Mode Timer Controls */}
                    {!isSimulation && (
                        <div className="flex items-center gap-1.5">
                            {phase === "ready" && (
                                <button
                                    type="button"
                                    onClick={handleStartRecordingNow}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-xs transition cursor-pointer"
                                >
                                    <Play className="w-3.5 h-3.5" />
                                    <span>شروع ضبط پاسخ ({formatTimer(effectiveSpeakTime)})</span>
                                </button>
                            )}
                            {phase === "prep" && (
                                <button
                                    type="button"
                                    onClick={handleStartRecordingNow}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition cursor-pointer"
                                    title="عبور از زمان آمادگی و شروع فوری ضبط"
                                >
                                    <FastForward className="w-3.5 h-3.5" />
                                    <span>شروع فوری ضبط (Skip Prep)</span>
                                </button>
                            )}
                            {(phase === "prep" || phase === "speaking") && (
                                <button
                                    type="button"
                                    onClick={() => setIsTimerPaused((p) => !p)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-200 transition cursor-pointer"
                                >
                                    {isTimerPaused ? <Play className="w-3.5 h-3.5 text-emerald-500" /> : <Pause className="w-3.5 h-3.5 text-amber-500" />}
                                    <span>{isTimerPaused ? "ادامه" : "توقف"}</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={handleResetTimers}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-200 transition cursor-pointer"
                                title="ریست تایمر"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>ریست</span>
                            </button>
                        </div>
                    )}

                    {/* Boîte Temps de préparation */}
                    {effectivePrepTime > 0 ? (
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
                    ) : (
                        <div className="px-3 py-1.5 rounded-lg text-center border bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-500">
                            <div className="text-[10px] uppercase font-bold tracking-wider">
                                Préparation
                            </div>
                            <div className="text-xs font-mono font-bold">
                                Sans prép (00:00)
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
            <div className="ui-card p-6 rounded-2xl flex-1 flex flex-col justify-between shadow-xs">
                <div className="space-y-4">
                    {questionImageUrl && (
                        <div className="w-full flex flex-col items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 p-3 shadow-xs">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={questionImageUrl}
                                alt={currentQ?.title || "Document visuel TCF"}
                                onClick={() => setZoomImageUrl(questionImageUrl)}
                                className="max-h-[420px] w-auto object-contain rounded-lg cursor-zoom-in transition hover:opacity-95"
                            />
                            <span className="mt-2 text-[11px] text-slate-400 font-medium">
                                🔍 Cliquez sur l&apos;image pour l&apos;agrandir (بزرگ‌نمایی سند تصویری)
                            </span>
                        </div>
                    )}

                    <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 text-sm leading-relaxed" dir="ltr">
                        <div className="flex items-start justify-between gap-2.5 mb-2 text-[var(--theme-primary)] font-bold">
                            <div className="flex items-center gap-2">
                                <HelpCircle className="w-5 h-5 shrink-0" />
                                <span>Consigne & Sujet de l&apos;épreuve :</span>
                            </div>
                            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--theme-surface)] border border-[var(--card-border)]">
                                {currentTask.durationLabel}
                            </span>
                        </div>
                        <p data-selectable-study-text="true" className="whitespace-pre-line text-slate-800 dark:text-slate-200 leading-relaxed pl-7">
                            {promptFr}
                        </p>
                    </div>

                    {/* Lecteur de consigne vocale de l'examinateur */}
                    <div className="p-4 bg-[var(--theme-surface)] rounded-xl border border-[var(--card-border)] flex flex-wrap items-center justify-between gap-3" dir="ltr">
                        <div className="flex items-center gap-2">
                            <Volume2 className="w-5 h-5 text-[var(--theme-primary)]" />
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                Écoute de l&apos;examinateur (Français standard / Canada) :
                            </span>
                        </div>
                        <NaturalAudioPlayer
                            key={currentQ?.id || currentIndex}
                            text={audioPrompt}
                            voice="fr-FR-HenriNeural"
                            label="Écouter l'examinateur"
                        />
                    </div>

                    {/* Brouillon de notes (Autorisé pour la Tâche 2 en examen officiel, ou en mode entraînement) */}
                    {(taskId === "2" || !isSimulation) && (
                        <div className="p-3.5 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/40" dir="ltr">
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                                <span className="text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                                    <FileText className="w-3.5 h-3.5" />
                                    Brouillon de prise de notes {taskId === "2" ? "(Autorisé pendant les 2 min de préparation — Tâche 2)" : "(Mode Entraînement)"}
                                </span>
                                <span className="text-[11px] text-amber-700 dark:text-amber-400" dir="rtl">
                                    یادداشت‌برداری کلیدواژه‌ها و سوالات
                                </span>
                            </div>
                            <textarea
                                value={notesText}
                                onChange={(e) => setNotesText(e.target.value)}
                                rows={2}
                                placeholder="Notez vos mots-clés ou la liste de vos 8 à 10 questions ici (ex: 1. Horaires ? 2. Tarifs réduits ? 3. Inscription ? ...)"
                                className="w-full rounded-lg border border-amber-300/60 dark:border-amber-800/60 bg-white/80 dark:bg-slate-900/70 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none"
                            />
                        </div>
                    )}
                </div>

                {/* Practice Mode Helper Drawer */}
                {!isSimulation && (
                    <div className="mt-5 rounded-2xl border border-indigo-500/30 bg-indigo-950/5 dark:bg-indigo-950/20 overflow-hidden">
                        <button
                            type="button"
                            onClick={() => setShowPracticeHelper((prev) => !prev)}
                            className="w-full px-4 py-3 flex items-center justify-between gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/10 transition cursor-pointer"
                            dir="rtl"
                        >
                            <div className="flex items-center gap-2">
                                <BookOpen className="w-4 h-4" />
                                <span>
                                    🛠️ راهنمای تمرین آزاد: ترجمه فارسی، شابلون‌های NCLC 9+، واژگان C1
                                    {examinerReplies.length > 0 ? "، پاسخ‌های تعاملی ممتحن (Tâche 2)" : ""} و نمونه پاسخ صوتی
                                </span>
                            </div>
                            {showPracticeHelper ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>

                        {showPracticeHelper && (
                            <div className="p-4 border-t border-indigo-500/20 space-y-4 text-xs" dir="rtl">
                                {/* Persian Translation */}
                                <div className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                                    <div className="font-bold text-indigo-600 dark:text-indigo-400 mb-1">
                                        🇮🇷 ترجمه فارسی صورت سوال و خواسته ممتحن:
                                    </div>
                                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                                        {faTranslation}
                                    </p>
                                </div>

                                {/* Key Tips */}
                                {imageKeyElements.length > 0 && (
                                    <div className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                                        <div className="font-bold text-emerald-600 dark:text-emerald-400 mb-1.5">
                                            ✅ نکات کلیدی نمره‌آور FEI (معیارهای NCLC 8–10):
                                        </div>
                                        <ul className="list-disc pr-5 space-y-1 text-slate-700 dark:text-slate-300">
                                            {imageKeyElements.map((tip, i) => (
                                                <li key={i}>{tip}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )}

                                {/* Shablons */}
                                {shablons.length > 0 && (
                                    <div className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                                        <div className="font-bold text-amber-600 dark:text-amber-400 mb-2">
                                            💎 شابلون‌ها و ساختارهای طلایی NCLC 9+ برای این تسک:
                                        </div>
                                        <div className="space-y-2">
                                            {shablons.map((sh, idx) => (
                                                <div
                                                    key={idx}
                                                    className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
                                                >
                                                    <div className="font-bold text-slate-800 dark:text-slate-200 mb-1">
                                                        {sh.label}
                                                    </div>
                                                    <div className="font-mono text-indigo-700 dark:text-indigo-300 mb-1" dir="ltr">
                                                        « {sh.phrase} »
                                                    </div>
                                                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                        {sh.fa}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Suggested Vocab */}
                                {suggestedVocab.length > 0 && (
                                    <div className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                                        <div className="font-bold text-purple-600 dark:text-purple-400 mb-2">
                                            📚 واژگان و ترکیبات پیشنهادی سطح B2/C1:
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            {suggestedVocab.map((v, i) => (
                                                <span
                                                    key={i}
                                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-500/10 border border-purple-500/25 text-slate-800 dark:text-slate-200"
                                                >
                                                    <strong className="font-mono text-purple-700 dark:text-purple-300" dir="ltr">
                                                        {v.word}
                                                    </strong>
                                                    <span className="text-slate-500">({v.fa})</span>
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Interactive Examiner Roleplay Replies for Tâche 2 */}
                                {examinerReplies.length > 0 && (
                                    <div className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                                        <div className="font-bold text-sky-600 dark:text-sky-400 mb-2 flex items-center gap-1.5">
                                            <MessageSquare className="w-4 h-4" />
                                            <span>🎭 شبیه‌ساز پاسخ‌های ممتحن در ایفای نقش (Tâche 2 — Jeu de rôle):</span>
                                        </div>
                                        <p className="text-[11px] text-slate-500 mb-2.5">
                                            در تسک ۲، پس از اینکه هر سوال را پرسیدید، می‌توانید پاسخ طبیعی ممتحن را بشنوید و سوال بعدی را بر اساس آن مطرح کنید:
                                        </p>
                                        <div className="space-y-2">
                                            {examinerReplies.map((rep, idx) => (
                                                <div
                                                    key={idx}
                                                    className="p-2.5 rounded-lg bg-sky-50/60 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-800/50 flex flex-col gap-1.5"
                                                >
                                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                                        <span className="font-bold text-sky-800 dark:text-sky-300" dir="ltr">
                                                            ❓ Thème : {rep.questionTopic}
                                                        </span>
                                                        <div dir="ltr">
                                                            <NaturalAudioPlayer
                                                                text={rep.examinerResponse}
                                                                voice="fr-CA-SylvieNeural"
                                                                label="Écouter la réponse"
                                                            />
                                                        </div>
                                                    </div>
                                                    <p className="text-slate-800 dark:text-slate-200 font-medium" dir="ltr">
                                                        💬 Examinateur : « {rep.examinerResponse} »
                                                    </p>
                                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                                        {rep.faTranslation}
                                                    </p>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Sample Answer + Native TTS */}
                                {sampleAnswer && (
                                    <div className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                                        <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                                            <span className="font-bold text-teal-600 dark:text-teal-400">
                                                🎙️ نمونه پاسخ کامل سطح NCLC 9–10 (با تلفظ استاندارد فرانسوی):
                                            </span>
                                            <div dir="ltr">
                                                <NaturalAudioPlayer
                                                    text={sampleAnswer}
                                                    voice="fr-CA-SylvieNeural"
                                                    label="Écouter la réponse modèle"
                                                />
                                            </div>
                                        </div>
                                        <p data-selectable-study-text="true" data-study-unlocked="true" className="text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line font-sans" dir="ltr">
                                            {sampleAnswer}
                                        </p>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* Enregistreur audio et statut */}
                <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800 flex flex-col items-center justify-center">
                    <ExamAudioRecorder
                        key={`${currentQ?.id || currentIndex}-${isSimulation ? "sim" : "prac"}`}
                        exam="tcf-canada"
                        isRecordingExternal={phase === "speaking" && !isTimerPaused}
                        autoStopSeconds={effectiveSpeakTime}
                        allowRetryRecording={!isSimulation || Boolean(evaluationResult)}
                        onRecordingComplete={(blob, url) => {
                            setRecordedBlob(blob);
                            setRecordedUrl(url);
                            setPhase("finished");
                        }}
                    />

                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-4 font-medium text-center">
                        {phase === "ready" &&
                            "Mode entraînement libre : Lisez le sujet et cliquez sur « شروع ضبط پاسخ » lorsque vous êtes prêt(e)."}
                        {phase === "prep" && "Temps de préparation en cours... Préparez vos arguments et vos questions."}
                        {phase === "speaking" && "Microphone actif. Parlez clairement et de manière structurée en français."}
                        {phase === "finished" && !recordedBlob && "Épreuve terminée. Votre enregistrement a été sauvegardé."}
                        {recordedBlob && "Enregistrement vocal terminé. Prêt pour l'évaluation IA selon le barème NCLC."}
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
                                        : "bg-[var(--theme-primary)] hover:opacity-90 text-white hover:shadow-lg"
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
                    taskCode={currentQ?.task_code || `tcf_eo${taskId}`}
                    imageKeyElements={imageKeyElements}
                    sampleAnswer={sampleAnswer}
                    recordedAudioUrl={recordedUrl}
                    onRetry={handleResetTimers}
                    onClose={() => resetEvaluationState()}
                />
            )}

            {/* Image Lightbox Modal */}
            {zoomImageUrl && (
                <div
                    onClick={() => setZoomImageUrl(null)}
                    className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 cursor-zoom-out"
                >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={zoomImageUrl}
                        alt="Full size visual prompt"
                        className="max-h-[90vh] max-w-[92vw] object-contain rounded-xl shadow-2xl border border-white/15"
                    />
                </div>
            )}

            {/* Bottom Question Navigator */}
            {questions.length > 1 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    exam="tcf-canada"
                    questionId={currentQ?.id}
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
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Chargement de l&apos;épreuve...</div>}>
            <TcfSpeakingContent />
        </Suspense>
    );
}
