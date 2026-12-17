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

interface TefSpeakingTask {
    title: string;
    faTitle: string;
    prepTime: number; // 60 seconds official
    speakTime: number; // 300s (Section A) or 600s (Section B)
    durationLabel: string;
    advertisementText: string;
    faPrompt: string;
    instructions: string;
    examinerAudioPrompt: string;
    defaultShablons: { label: string; phrase: string; fa: string }[];
    defaultVocab: { word: string; fa: string }[];
    defaultExaminerReplies: { questionTopic: string; examinerResponse: string; faTranslation: string }[];
    defaultSampleAnswer: string;
}

function playOfficialStartBeep() {
    if (typeof window === "undefined") return;
    try {
        const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

const TEF_SPEAKING_TASKS: Record<string, TefSpeakingTask> = {
    "1": {
        title: "Section A : Obtenir des renseignements (Formel — « Vous »)",
        faTitle: "بخش A: کسب اطلاعات تلفنی از روی آگهی و پرسیدن حدود ۱۰ سوال (۱ دقیقه آمادگی + ۵ دقیقه مکالمه)",
        prepTime: 60, // 1 minute
        speakTime: 300, // 5 minutes
        durationLabel: "1 min prép + 5 min • Vouvoiement (« Vous »)",
        advertisementText:
            "PETITE ANNONCE : « École des arts du cirque pour adultes à Ottawa. Cours en soirée et fins de semaine : trapèze, acrobaties, jonglerie. Débutants acceptés. Tarifs dégressifs à la session. »\n\nVous êtes intéressé(e) par cette annonce. Vous téléphonez au responsable pour poser une dizaine de questions précises (tarifs, horaires, tenue exigée, certificat médical requis, nombre d'élèves par groupe, séance d'essai, etc.).",
        faPrompt:
            "شما این آگهی را درباره «مدرسه هنرهای سیرک برای بزرگسالان در اتاوا» خوانده‌اید. با مسئول ثبت‌نام (ممتحن) تماس تلفنی می‌گیرید تا حدود ۱۰ سوال متنوع، دقیق و ساختاریافته با ضمیر محترمانه «Vous» بپرسید (شهریه، ساعات کلاس‌ها، لباس و تجهیزات لازم، گواهی پزشکی، ظرفیت گروه‌ها، جلسه آزمایشی و...).",
        instructions:
            "Épreuve officielle CCI Paris — Section A : Vous disposez de 1 minute (60 s) de préparation. L'entretien dure 5 minutes (300 s). Utilisez le registre formel (« Vous ») et posez une dizaine de questions variées (inversion, conditionnel de politesse, questions indirectes).",
        examinerAudioPrompt:
            "Bonjour, école des arts du cirque d'Ottawa, je vous écoute. Quelles sont vos questions concernant nos cours pour adultes ?",
        defaultShablons: [
            {
                label: "شروع رسمی تماس تلفنی (Ouverture téléphonique)",
                phrase: "Allô, bonjour Monsieur/Madame. Je vous appelle au sujet de votre annonce parue dans le journal concernant les cours de cirque pour adultes, et j'aimerais obtenir quelques renseignements complémentaires.",
                fa: "الو، سلام آقا/خانم. در خصوص آگهی منتشرشده شما در روزنامه درباره کلاس‌های سیرک بزرگسالان تماس می‌گیرم و مایلم اطلاعات تکمیلی دریافت کنم.",
            },
            {
                label: "فرمول پرسش با Conditionnel و Inversion (سطح C1)",
                phrase: "Tout d'abord, pourriez-vous m'indiquer quels sont les créneaux horaires proposés en semaine ainsi que la fin de semaine ?",
                fa: "پیش از هر چیز، آیا ممکن است بفرمایید چه بازه‌های زمانی در طول هفته و آخر هفته ارائه می‌شوند؟",
            },
            {
                label: "پیگیری پاسخ ممتحن و پرسش بعدی",
                phrase: "Je vous remercie pour cette précision. Par ailleurs, seriez-vous en mesure de me détailler vos tarifs dégressifs et les modalités d'inscription ?",
                fa: "از این توضیح شما سپاسگزارم. ضمناً آیا امکان دارد جزئیات تعرفه‌های پلکانی و شرایط ثبت‌نام را برایم توضیح دهید؟",
            },
        ],
        defaultVocab: [
            { word: "un tarif dégressif", fa: "تعرفه پلکانی / تخفیف‌دار" },
            { word: "un certificat médical d'aptitude", fa: "گواهی سلامت پزشکی" },
            { word: "une séance d'essai", fa: "جلسه آزمایشی" },
            { word: "les modalités d'annulation", fa: "شرایط انصراف و لغو" },
        ],
        defaultExaminerReplies: [
            {
                questionTopic: "Horaires & Niveaux (ساعات کلاس‌ها و سطح مبتدی)",
                examinerResponse:
                    "Nos cours pour débutants ont lieu les mardis et jeudis de 18h30 à 20h30, ainsi que le samedi matin à 10h00.",
                faTranslation:
                    "کلاس‌های مبتدی ما روزهای سه‌شنبه و پنجشنبه از ۱۸:۳۰ تا ۲۰:۳۰ و شنبه‌ها ساعت ۱۰ صبح برگزار می‌شود.",
            },
            {
                questionTopic: "Tarifs & Séance d'essai (شهریه و جلسه آزمایشی)",
                examinerResponse:
                    "La session de dix semaines coûte 240 dollars, mais nous offrons un cours d'essai gratuit ce samedi sur simple réservation.",
                faTranslation:
                    "دوره ده هفته‌ای ۲۴۰ دلار است، اما این شنبه با رزرو قبلی یک جلسه آزمایشی رایگان ارائه می‌دهیم.",
            },
            {
                questionTopic: "Équipement & Certificat médical (تجهیزات و گواهی پزشکی)",
                examinerResponse:
                    "Tout le matériel de sécurité est fourni par l'école. Vous devez simplement apporter une tenue souple et un certificat médical.",
                faTranslation:
                    "تمام تجهیزات ایمنی توسط مدرسه تامین می‌شود. فقط کافی است لباس ورزشی راحت و گواهی پزشکی همراه داشته باشید.",
            },
        ],
        defaultSampleAnswer:
            "Allô, bonjour Monsieur ! Je vous téléphone car je viens de lire votre annonce concernant les cours de cirque pour adultes à Ottawa et cette activité m'intéresse vivement. Auriez-vous l'amabilité de répondre à quelques questions ? Tout d'abord, étant totalement débutant, pourriez-vous me préciser si une condition physique particulière est requise ? Par ailleurs, quels sont les horaires exacts des séances en soirée et la fin de semaine ? Concernant l'aspect financier, quel est le coût d'une session complète et en quoi consistent vos tarifs dégressifs ? En outre, faut-il fournir un certificat médical lors de l'inscription et quel type de tenue conseillez-vous ? Enfin, serait-il possible d'assister à une séance d'essai gratuite avant de m'engager ? Je vous remercie infiniment pour toutes ces informations.",
    },
    "2": {
        title: "Section B : Convaincre et argumenter (Informel — « Tu »)",
        faTitle: "بخش B: متقاعد کردن دوست مردد و پاسخ به مخالفت‌ها (۱ دقیقه آمادگی + ۱۰ دقیقه مکالمه)",
        prepTime: 60, // 1 minute
        speakTime: 600, // 10 minutes
        durationLabel: "1 min prép + 10 min • Tutoiement (« Tu »)",
        advertisementText:
            "DOCUMENT PUBLICITAIRE : « Échangez votre maison pendant les vacances d'été ! Voyagez gratuitement au Canada et en Europe en troquant votre logement avec une autre famille vérifiée. Assurance complète incluse. Inscription sur troc-maison.ca. »\n\nVous voulez convaincre votre ami(e) (joué par l'examinateur) de tenter l'expérience avec vous cet été. Votre ami(e) est très hésitant(e) et craint pour la sécurité et l'intimité.",
        faPrompt:
            "شما این بروشور را درباره «معاوضه رایگان خانه در تعطیلات تابستانی با خانواده‌های تاییدشده همراه با بیمه کامل» دیده‌اید. تلاش کنید دوست صمیمی خود (ممتحن) را با ضمیر «Tu» متقاعد کنید که تابستان امسال این روش را امتحان کند و به تمام بهانه‌ها و نگرانی‌های او درباره امنیت و حریم خصوصی پاسخ‌های منطقی و خلاقانه بدهید.",
        instructions:
            "Épreuve officielle CCI Paris — Section B : Vous disposez de 1 minute (60 s) de préparation. L'échange dure 10 minutes (600 s). Utilisez le registre familier (« Tu »), présentez le document, développez au moins 3 arguments et réfutez les objections de votre ami(e).",
        examinerAudioPrompt:
            "Écoute, ton idée d'échanger notre appartement avec des inconnus m'inquiète beaucoup. Et si les personnes cassaient nos affaires ou volaient nos objets de valeur ?",
        defaultShablons: [
            {
                label: "شروع صمیمی و باانرژی با ضمیر Tu (Accroche amicale)",
                phrase: "Salut ! Dis-moi, comme on cherchait une idée originale pour nos vacances d'été sans se ruiner, je suis tombé sur une annonce géniale qu'il faut absolument que je te montre !",
                fa: "سلام! می‌گم از اونجایی که دنبال یک ایده عالی و کم‌هزینه برای تعطیلات تابستان بودیم، به یک آگهی فوق‌العاده برخوردم که حتماً باید بهت نشون بدم!",
            },
            {
                label: "پاسخ هوشمندانه به مخالفت و نگرانی دوست (Réfutation d'objection)",
                phrase: "Je comprends tout à fait ta réticence sur le plan de la sécurité, mais figure-toi que la plateforme vérifie l'identité de chaque membre et inclut une assurance complète !",
                fa: "تردید و نگرانی تو از نظر امنیت رو کاملاً درک می‌کنم، اما جالبه بدونی که این پلتفرم هویت تمام اعضا رو احراز می‌کنه و بیمه کامل هم داره!",
            },
            {
                label: "ایجاد ظرافت با Subjonctif و پیشنهاد راه‌حل عملی",
                phrase: "Bien qu'il soit normal d'hésiter au début, on pourrait commencer par un échange d'un simple week-end tout près d'ici pour que tu sois rassuré(e).",
                fa: "هرچند تردید داشتن در ابتدا طبیعیه، می‌تونیم با یک معاوضه دو روزه آخر هفته در همین نزدیکی شروع کنیم تا خیالت راحت بشه.",
            },
        ],
        defaultVocab: [
            { word: "faire des économies substantielles", fa: "صرفه‌جویی مالی چشمگیر کردن" },
            { word: "une garantie tous risques", fa: "بیمه و ضمانت تمام‌خطر" },
            { word: "sortir des sentiers battus", fa: "خارج شدن از کلیشه‌ها و تجربه متفاوت" },
            { word: "mettre sous clé", fa: "در کمد قفل‌دار گذاشتن (اشیای قیمتی)" },
        ],
        defaultExaminerReplies: [
            {
                questionTopic: "Objection 1 : La peur du vol ou des dégâts (ترس از سرقت یا خسارت)",
                examinerResponse:
                    "Franchement, laisser des inconnus dormir chez nous me stresse. Et s'ils abîmaient nos meubles ou fouillaient dans nos affaires personnelles ?",
                faTranslation:
                    "صادقانه بگویم، اینکه بگذاریم غریبه‌ها در خانه ما بخوابند به من استرس می‌دهد. اگر به وسایل ما آسیب بزنند یا وسایل شخصی‌مان را بگردند چه؟",
            },
            {
                questionTopic: "Objection 2 : Le ménage et l'organisation (زحمت تمیزکاری و هماهنگی)",
                examinerResponse:
                    "En plus, il va falloir tout ranger et faire un grand ménage avant de partir, alors que l'hôtel est tellement plus reposant !",
                faTranslation:
                    "تازه قبل از سفر باید کل خانه را مرتب و تمیز کنیم، در حالی که رفتن به هتل خیلی راحت‌تر و بی‌دردسرتر است!",
            },
            {
                questionTopic: "Objection 3 : Et si le logement sur place est décevant ? (نگرانی از کیفیت خانه مقصد)",
                examinerResponse:
                    "Et si en arrivant là-bas, la maison ne ressemble pas du tout aux photos de l'annonce ?",
                faTranslation:
                    "و اگر وقتی به مقصد رسیدیم، خانه اصلاً شبیه عکس‌های داخل آگهی نباشد چه؟",
            },
        ],
        defaultSampleAnswer:
            "Salut Thomas ! Écoute, je comprends tout à fait ton inquiétude, j'avais exactement la même réaction au début ! Mais regarde bien les garanties de la plateforme troc-maison.ca : chaque famille est minutieusement vérifiée avec des avis certifiés, et une assurance complète couvre le moindre dégât matériel. En plus, rien ne nous empêche de ranger nos objets de valeur et nos documents personnels dans un placard fermé à clé. Pense un peu aux économies : en ne payant ni hôtel ni location pendant deux semaines, nous économisons plus de trois mille dollars, ce qui nous permettra de louer une voiture et de profiter des meilleurs restaurants locaux ! Et puis, vivre dans une vraie maison avec jardin et cuisine équipée est tellement plus chaleureux qu'une petite chambre d'hôtel. Si tu veux, organisons un appel vidéo ce soir avec la famille québécoise qui nous propose son chalet : je suis sûr que le courant va super bien passer !",
    },
};

function normalizeSpeakingSectionKey(rawTaskId: string): "1" | "2" {
    const clean = rawTaskId.trim().toLowerCase();
    if (clean === "2" || clean === "b" || clean === "tef_eo2" || clean.startsWith("tef-sb") || clean.includes("secb")) {
        return "2";
    }
    return "1";
}

function TefSpeakingContent() {
    const params = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const rawTaskId = decodeURIComponent((params?.taskId as string) || "1");
    const sectionKey = normalizeSpeakingSectionKey(rawTaskId);
    const currentTask = TEF_SPEAKING_TASKS[sectionKey] || TEF_SPEAKING_TASKS["1"];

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
    const isDirectQuestionId = !["1", "2", "a", "b", "tef_eo1", "tef_eo2"].includes(rawTaskId.toLowerCase());
    const [view, setView] = useState<"catalog" | "runner">(
        initialQParam !== null || isDirectQuestionId ? "runner" : "catalog"
    );
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);

    const resolveEffectivePrep = (q?: ExamQuestion) =>
        q?.prep_seconds && q.prep_seconds > 0 ? q.prep_seconds : currentTask.prepTime;
    const resolveEffectiveSpeak = (q?: ExamQuestion) =>
        q?.duration_seconds && q.duration_seconds > 0 ? q.duration_seconds : currentTask.speakTime;

    const [phase, setPhase] = useState<"prep" | "speaking" | "finished">("prep");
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
        setPhase("prep");

        const nextParams = new URLSearchParams(searchParams?.toString() || "");
        nextParams.set("mode", nextMode);
        router.replace(`${window.location.pathname}?${nextParams.toString()}`, { scroll: false });
    };

    useEffect(() => {
        let alive = true;
        setIsLoading(true);
        loadQuestionsByTask("tef", "speaking", sectionKey).then((items) => {
            if (alive) {
                const seededFallback: ExamQuestion = {
                    id: `tef_eo_${sectionKey}_seeded`,
                    exam_type: "tef",
                    skill: "speaking",
                    task_code: `tef_eo${sectionKey}`,
                    title: currentTask.title,
                    task_title: `Section ${sectionKey === "1" ? "A" : "B"}`,
                    difficulty: sectionKey === "1" ? "Medium" : "Hard",
                    prep_seconds: currentTask.prepTime,
                    duration_seconds: currentTask.speakTime,
                    content: {
                        prompt_text: currentTask.advertisementText,
                        fa_translation: currentTask.faPrompt,
                        audio_script: currentTask.examinerAudioPrompt,
                        shablons: currentTask.defaultShablons,
                        suggested_vocab: currentTask.defaultVocab,
                        examiner_replies: currentTask.defaultExaminerReplies,
                        sample_answer: currentTask.defaultSampleAnswer,
                    },
                };
                const finalQuestions: ExamQuestion[] = items.length > 0 ? items : [seededFallback];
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
                    const q = finalQuestions[startIdx];
                    setPrepSeconds(resolveEffectivePrep(q));
                    setSpeakSeconds(resolveEffectiveSpeak(q));
                    setPhase("prep");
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

    const handleStartPractice = (idx: number, _q: ExamQuestion) => {
        if (!questions[idx]) return;
        resetEvaluationState();
        setNotesText("");
        setCurrentIndex(idx);
        const q = questions[idx];
        setPrepSeconds(resolveEffectivePrep(q));
        setSpeakSeconds(resolveEffectiveSpeak(q));
        setPhase("prep");
        setView("runner");
        try {
            window.history.pushState(null, "", `/practice/tef-canada/speaking/${sectionKey}?q=${idx}&mode=${modeQueryValue}`);
        } catch {}
    };

    const handleBackToList = () => {
        resetEvaluationState();
        setView("catalog");
        try {
            window.history.pushState(null, "", `/practice/tef-canada/speaking/${sectionKey}?mode=${modeQueryValue}`);
        } catch {}
    };

    const handleSelectIndex = (idx: number) => {
        if (!questions[idx]) return;
        resetEvaluationState();
        setNotesText("");
        setCurrentIndex(idx);
        const q = questions[idx];
        setPrepSeconds(resolveEffectivePrep(q));
        setSpeakSeconds(resolveEffectiveSpeak(q));
        setPhase("prep");
        try {
            window.history.replaceState(null, "", `/practice/tef-canada/speaking/${sectionKey}?q=${idx}&mode=${modeQueryValue}`);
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
        resetEvaluationState();
        setPrepSeconds(resolveEffectivePrep(q));
        setSpeakSeconds(resolveEffectiveSpeak(q));
        setPhase("prep");
    };

    const currentQ = questions[currentIndex];
    const effectivePrepTime = resolveEffectivePrep(currentQ);
    const effectiveSpeakTime = resolveEffectiveSpeak(currentQ);
    const adText = currentQ?.content?.prompt_text || currentTask.advertisementText;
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
    const examinerReplies =
        currentQ?.content?.examiner_replies && currentQ.content.examiner_replies.length > 0
            ? currentQ.content.examiner_replies
            : currentTask.defaultExaminerReplies;
    const sampleAnswer = currentQ?.content?.sample_answer || currentTask.defaultSampleAnswer;

    const handleEvaluate = async () => {
        if (isExceeded) {
            setShowQuotaModal(true);
            return;
        }
        if (!recordedBlob) return;
        setIsEvaluating(true);
        setEvaluationError(null);
        try {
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
            const duration = transData.duration || effectiveSpeakTime;

            setTranscriptionResult({ transcript, wpm, pause_count, duration });

            let userId: string | undefined;
            let token: string | undefined;

            const supabase = getSupabaseClient();
            if (supabase) {
                try {
                    const {
                        data: { session },
                    } = await supabase.auth.getSession();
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
                    taskId: sectionKey,
                    userId,
                    authToken: token,
                });
                if (uploadRes.success && uploadRes.audioUrl) {
                    audioUrl = uploadRes.audioUrl;
                }
            } catch (storageErr) {
                console.warn("[TEF Speaking] Audio storage upload non-fatal error:", storageErr);
            }

            const evalRes = await fetch("/api/ai/evaluate-speaking", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({
                    exam: "tef-canada",
                    task_id: sectionKey,
                    question_id: currentQ?.id,
                    task_type: `TEF Canada Expression Orale: ${currentTask.title}`,
                    prompt_text: adText,
                    transcript: transcript,
                    wpm: wpm,
                    pause_count: pause_count,
                    target_benchmark: "NCLC 8 (B2+)",
                    user_id: userId,
                    audio_url: audioUrl,
                    is_visual_task: true,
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
                throw new Error(evalData.message || evalData.error || "Erreur lors de l'évaluation TEF.");
            }

            setEvaluationResult(evalData);
            if (currentQ?.id) {
                markQuestionAsSolved(currentQ.id);
                recordLocalQuestionAttempt({
                    questionId: currentQ.id,
                    score: evalData.overall_score ?? null,
                    benchmarkLevel: evalData.estimated_benchmark || evalData.clb_level || null,
                    exam: "tef-canada",
                });
            }
            refreshQuota();
        } catch (err: any) {
            setEvaluationError(err?.message || "Erreur de connexion avec l'IA évaluateur.");
        } finally {
            setIsEvaluating(false);
        }
    };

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
                                    شبیه‌ساز رسمی گفتاری TEF Canada ({currentTask.durationLabel})
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-600 text-white">
                                    <Sparkles className="w-3.5 h-3.5" />
                                    مود تمرینی آزاد گفتاری (توقف/ریست تایمر + شابلون NCLC 9+ + پاسخ‌های تعاملی ممتحن)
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
                    skill="speaking"
                    taskId={sectionKey}
                    taskTitle={currentTask.title}
                    taskTitleFa={currentTask.faTitle}
                    taskBadge={`TEF Canada EO • Section ${sectionKey === "1" ? "A" : "B"}`}
                    taskBadgeFa={`آزمون TEF کانادا • بخش گفتاری ${sectionKey === "1" ? "A" : "B"}`}
                    taskDuration={currentTask.durationLabel}
                    taskDescription={currentTask.instructions}
                    questions={questions}
                    isLoading={isLoading}
                    backHref={`/practice/tef-canada?skill=speaking&mode=${modeQueryValue}`}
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
                            ? `${formatTimer(effectivePrepTime)} آمادگی الزامی + ${formatTimer(effectiveSpeakTime)} مکالمه • بدون توقف • تک‌بار ضبط`
                            : "کنترل کامل تایمر و عبور از زمان آمادگی • شابلون‌های Vous/Tu، پاسخ‌های ممتحن و نمونه پاسخ صوتی"}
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
            <div className="ui-card p-4 rounded-xl flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div>
                    <span className="text-xs font-bold text-[#D32F2F] dark:text-red-400 uppercase tracking-wider">
                        Épreuve d&apos;Expression Orale • {currentTask.title}
                    </span>
                    <h2 className="text-base font-bold text-[var(--theme-primary)]">
                        {currentQ?.title || "Interlocution en direct avec l'examinateur"}
                    </h2>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5" dir="rtl">
                        {currentTask.faTitle}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    {!isSimulation && (
                        <div className="flex items-center gap-1.5">
                            {phase === "prep" && (
                                <button
                                    type="button"
                                    onClick={handleStartRecordingNow}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition cursor-pointer"
                                    title="عبور از زمان آمادگی ۶۰ ثانیه‌ای و شروع فوری ضبط"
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
                                    {isTimerPaused ? (
                                        <Play className="w-3.5 h-3.5 text-emerald-500" />
                                    ) : (
                                        <Pause className="w-3.5 h-3.5 text-amber-500" />
                                    )}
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

                    <div
                        className={`px-3.5 py-1.5 rounded-lg text-center border transition ${
                            phase === "prep"
                                ? "bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 shadow-2xs"
                                : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400"
                        }`}
                    >
                        <div className="text-[10px] uppercase font-bold tracking-wider">Préparation (1 min)</div>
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
                            Échange oral ({sectionKey === "1" ? "5 min" : "10 min"})
                        </div>
                        <div className="text-base font-mono font-bold">{formatTimer(speakSeconds)}</div>
                    </div>
                </div>
            </div>

            {/* Document, Examiner Prompt, Notes & Practice Helper */}
            <div className="ui-card p-6 rounded-2xl flex-1 flex flex-col justify-between shadow-xs">
                <div className="space-y-4">
                    {questionImageUrl && (
                        <div className="w-full flex flex-col items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 p-3 shadow-xs">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={questionImageUrl}
                                alt={currentQ?.title || "Document déclencheur TEF"}
                                onClick={() => setZoomImageUrl(questionImageUrl)}
                                className="max-h-[420px] w-auto object-contain rounded-lg cursor-zoom-in transition hover:opacity-95"
                            />
                            <span className="mt-2 text-[11px] text-slate-400 font-medium">
                                🔍 Cliquez sur l&apos;annonce pour l&apos;agrandir (بزرگ‌نمایی آگهی/بروشور)
                            </span>
                        </div>
                    )}

                    <div
                        className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 text-sm leading-relaxed"
                        dir="ltr"
                    >
                        <div className="flex items-start justify-between gap-2.5 mb-2 text-red-700 dark:text-red-400 font-bold">
                            <div className="flex items-center gap-2">
                                <HelpCircle className="w-5 h-5 shrink-0" />
                                <span>Document déclencheur officiel CCI Paris :</span>
                            </div>
                            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--theme-surface)] border border-[var(--card-border)]">
                                {currentTask.durationLabel}
                            </span>
                        </div>
                        <p data-selectable-study-text="true" className="whitespace-pre-line text-slate-800 dark:text-slate-200 leading-relaxed pl-7">
                            {adText}
                        </p>
                    </div>

                    <div
                        className="p-4 bg-[var(--theme-surface)] rounded-xl border border-[var(--card-border)] flex flex-wrap items-center justify-between gap-3"
                        dir="ltr"
                    >
                        <div className="flex items-center gap-2">
                            <Volume2 className="w-5 h-5 text-[var(--theme-primary)]" />
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                {sectionKey === "1"
                                    ? "Accueil téléphonique de l'examinateur (Registre formel — « Vous ») :"
                                    : "Première objection de votre ami(e) (Registre familier — « Tu ») :"}
                            </span>
                        </div>
                        <NaturalAudioPlayer
                            key={currentQ?.id || currentIndex}
                            text={audioPrompt}
                            voice="fr-CA-JeanNeural"
                            label="Écouter l'examinateur"
                        />
                    </div>

                    {/* Note-taking Pad (Allowed during 1-minute prep in TEF Canada) */}
                    <div
                        className="p-3.5 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/40"
                        dir="ltr"
                    >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                                <FileText className="w-3.5 h-3.5" />
                                Brouillon de préparation (1 min — Mots-clés, 10 questions ou 3 arguments)
                            </span>
                            <span className="text-[11px] text-amber-700 dark:text-amber-400" dir="rtl">
                                یادداشت‌برداری آزاد برای سازماندهی سوالات / استدلال‌ها
                            </span>
                        </div>
                        <textarea
                            value={notesText}
                            onChange={(e) => setNotesText(e.target.value)}
                            rows={2}
                            placeholder={
                                sectionKey === "1"
                                    ? "Notez vos ~10 thèmes de questions (ex: 1. Horaires ? 2. Tarifs ? 3. Débutants ? 4. Équipement ? 5. Essai gratuit ? ...)"
                                    : "Notez vos 3 arguments principaux et vos contre-arguments face aux objections de votre ami(e)..."
                            }
                            className="w-full rounded-lg border border-amber-300/60 dark:border-amber-800/60 bg-white/80 dark:bg-slate-900/70 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none"
                        />
                    </div>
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
                                    🛠️ راهنمای تمرین آزاد: ترجمه فارسی، شابلون‌های{" "}
                                    {sectionKey === "1" ? "رسمی (Vous)" : "صمیمی (Tu)"}، پاسخ‌ها و اعتراض‌های ممتحن و نمونه پاسخ صوتی
                                </span>
                            </div>
                            {showPracticeHelper ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>

                        {showPracticeHelper && (
                            <div className="p-4 border-t border-indigo-500/20 space-y-4 text-xs" dir="rtl">
                                {/* Persian Translation */}
                                <div className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                                    <div className="font-bold text-indigo-600 dark:text-indigo-400 mb-1">
                                        🇮🇷 ترجمه فارسی آگهی و نقش شما در مصاحبه:
                                    </div>
                                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                                        {faTranslation}
                                    </p>
                                </div>

                                {/* Key Tips */}
                                {imageKeyElements.length > 0 && (
                                    <div className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                                        <div className="font-bold text-emerald-600 dark:text-emerald-400 mb-1.5">
                                            ✅ نکات کلیدی نمره‌آور CCI Paris (معیارهای NCLC 8–10):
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
                                            💎 شابلون‌ها و ساختارهای طلایی NCLC 9+ ({sectionKey === "1" ? "Section A — Vous" : "Section B — Tu"}):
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
                                            📚 واژگان و عبارات کلیدی سطح B2/C1:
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

                                {/* Interactive Examiner Roleplay Replies / Objections */}
                                {examinerReplies.length > 0 && (
                                    <div className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                                        <div className="font-bold text-sky-600 dark:text-sky-400 mb-2 flex items-center gap-1.5">
                                            <MessageSquare className="w-4 h-4" />
                                            <span>
                                                🎭{" "}
                                                {sectionKey === "1"
                                                    ? "پاسخ‌های تعاملی ممتحن در نقش مسئول آگهی (Section A):"
                                                    : "بهانه‌ها و مخالفت‌های ممتحن در نقش دوست مردد (Section B):"}
                                            </span>
                                        </div>
                                        <div className="space-y-2">
                                            {examinerReplies.map((rep, idx) => (
                                                <div
                                                    key={idx}
                                                    className="p-2.5 rounded-lg bg-sky-50/60 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-800/50 flex flex-col gap-1.5"
                                                >
                                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                                        <span className="font-bold text-sky-800 dark:text-sky-300" dir="ltr">
                                                            💬 {rep.questionTopic}
                                                        </span>
                                                        <div dir="ltr">
                                                            <NaturalAudioPlayer
                                                                text={rep.examinerResponse}
                                                                voice="fr-CA-SylvieNeural"
                                                                label="Écouter la réplique"
                                                            />
                                                        </div>
                                                    </div>
                                                    <p className="text-slate-800 dark:text-slate-200 font-medium" dir="ltr">
                                                        « {rep.examinerResponse} »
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
                                        <p
                                            data-selectable-study-text="true"
                                            data-study-unlocked="true"
                                            className="text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line font-sans"
                                            dir="ltr"
                                        >
                                            {sampleAnswer}
                                        </p>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* Audio Recorder & Evaluation */}
                <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800 flex flex-col items-center justify-center">
                    <ExamAudioRecorder
                        key={`${currentQ?.id || currentIndex}-${isSimulation ? "sim" : "prac"}`}
                        exam="tef-canada"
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
                        {phase === "prep" &&
                            (isSimulation
                                ? "Temps de préparation officiel (1 minute)... L'enregistrement démarrera automatiquement."
                                : "زمان آمادگی (۱ دقیقه) در حال شمارش است... در مود تمرینی می‌توانید هر لحظه دکمه «شروع فوری ضبط» را بزنید.")}
                        {phase === "speaking" && "Microphone actif. Menez l'échange en respectant le registre demandé (Vous / Tu)."}
                        {phase === "finished" && !recordedBlob && "Épreuve terminée."}
                        {recordedBlob && "Enregistrement vocal terminé. Prêt pour l'évaluation IA selon le barème CCI Paris (0–699 pts / NCLC)."}
                    </p>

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
                                        <span>ارزیابی هوشمند پاسخ (Whisper STT + CCI Paris Rubric)</span>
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
                    taskCode={currentQ?.task_code || `tef_eo${sectionKey}`}
                    imageKeyElements={imageKeyElements}
                    sampleAnswer={sampleAnswer}
                    recordedAudioUrl={recordedUrl}
                    onRetry={handleResetTimers}
                    onClose={() => resetEvaluationState()}
                />
            )}

            {zoomImageUrl && (
                <div
                    onClick={() => setZoomImageUrl(null)}
                    className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4 cursor-zoom-out"
                >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={zoomImageUrl}
                        alt="Zoomed TEF Document"
                        className="max-h-[90vh] max-w-[92vw] object-contain rounded-xl shadow-2xl border border-white/15"
                    />
                </div>
            )}

            <QuotaExceededModal
                isOpen={showQuotaModal}
                onClose={() => setShowQuotaModal(false)}
                quota={quota}
            />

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

export default function TefSpeakingTaskPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Chargement de l&apos;épreuve orale TEF...</div>}>
            <TefSpeakingContent />
        </Suspense>
    );
}
