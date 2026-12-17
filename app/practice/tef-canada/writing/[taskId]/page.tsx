"use client";

import React, { useState, useRef, useEffect, Suspense } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
    ShieldAlert,
    HelpCircle,
    Save,
    Sparkles,
    BookOpen,
    ChevronDown,
    ChevronUp,
} from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import FrenchAccentsToolbar, { insertCharIntoTextarea } from "@/components/common/FrenchAccentsToolbar";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import GhostWritingEditor from "@/components/practice/GhostWritingEditor";
import { getWritingSpec } from "@/lib/scoring/officialWritingSpecs";
import { useIsOfficialSimulator } from "@/hooks/useIsOfficialSimulator";
import { useWritingEvaluation } from "@/hooks/useWritingEvaluation";
import WritingFeedbackCard from "@/components/practice/WritingFeedbackCard";
import {
    loadQuestionsByTask,
    type ExamQuestion,
} from "@/lib/questionsRepo";

interface TefWritingTask {
    title: string;
    faTitle: string;
    targetWords: string;
    minWords: number;
    maxWords: number;
    recommendedTime: string;
    headline: string;
    leadSentence: string;
    faLeadSentence: string;
    instructions: string;
    defaultKeyPoints: string[];
    defaultShablons: { label: string; phrase: string; fa: string }[];
    defaultSampleAnswer: string;
}

const TEF_WRITING_TASKS: Record<string, TefWritingTask> = {
    "1": {
        title: "Section A : Fait divers (Suite d'un article de presse)",
        faTitle: "بخش A: ادامه و تکمیل گزارش خبری حادثه در روزنامه (حداقل ۸۰ کلمه)",
        targetWords: "80 mots minimum",
        minWords: 80,
        maxWords: 200,
        recommendedTime: "25 minutes recommandées",
        headline: "UN CHIEN HÉROS SAUVE UNE RANDONNEUSE DANS LES LAURENTIDES",
        leadSentence:
            "Hier après-midi, alors qu'une violente tempête de neige s'abattait sur le parc national du Mont-Tremblant, une promeneuse de 32 ans s'est égarée hors des sentiers balisés...",
        faLeadSentence:
            "عنوان خبر: سگ قهرمان جان یک کوهنورد را در لورانتید نجات داد.\nابتدای خبر: «عصر دیروز، در حالی که طوفان شدید برف پارک ملی مون-ترامبلان را درنوردیده بود، یک زن ۳۲ ساله در خارج از مسیرهای علامت‌گذاری‌شده گم شد...»\nادامه این گزارش خبری را در قالب ستون حوادث روزنامه (Fait divers) بنویسید (حداقل ۸۰ کلمه).",
        instructions:
            "Épreuve officielle CCI Paris — Section A : Continuez cet article de presse (rubrique faits divers) au passé, à la 3e personne, en racontant la suite des événements, l'intervention des secours, un témoignage et le dénouement (80 mots minimum).",
        defaultKeyPoints: [
            "حفظ لحن خبری و سوم شخص روزنامه‌نگاری (سبک Fait divers)",
            "ترکیب دقیق زمان‌های گذشته: Imparfait (فضاسازی)، Passé composé (رویدادهای اصلی) و Plus-que-parfait (وقایع پیشین)",
            "استفاده از ساختار مجهول (Voix passive) و آوردن حداقل یک نقل قول مستقیم یا غیرمستقیم از شاهد عینی یا امدادگران",
            "رعایت حداقل ۸۰ کلمه (حجم ایده‌آل: ۹۰ تا ۱۴۰ کلمه در ۲۵ دقیقه)",
        ],
        defaultShablons: [
            {
                label: "شروع روایت با ساختار وصفی و Plus-que-parfait",
                phrase: "Surprise par le blizzard glacial qui avait réduit la visibilité à néant, la jeune femme avait perdu tout repère.",
                fa: "زن جوان که غافلگیر کولاک یخ‌زده‌ای شده بود که دید را به صفر رسانده بود، تمام جهت‌های خود را گم کرده بود.",
            },
            {
                label: "ورود عنصر نجات‌بخش و استفاده از معلوم/مجهول",
                phrase: "C'est alors que son fidèle berger allemand a réussi à alerter une patrouille de gardes forestiers qui ratissait le secteur.",
                fa: "در همین هنگام بود که سگ ژرمن شپرد وفادارش موفق شد گشت محیط‌بانانی را که منطقه را جستجو می‌کردند باخبر سازد.",
            },
            {
                label: "نقل قول مستقیم از شاهد یا امدادگر",
                phrase: "« Sans le flair exceptionnel de cet animal, nous ne l'aurions jamais retrouvée avant la tombée de la nuit », a déclaré le chef des secouristes.",
                fa: "سرپرست تیم امداد اظهار داشت: «بدون شامه استثنایی این حیوان، هرگز او را پیش از تاریکی شب پیدا نمی‌کردیم.»",
            },
            {
                label: "پایان خوش خبر (Dénouement)",
                phrase: "Plus de peur que de mal : transportée à l'hôpital pour une légère hypothermie, la randonneuse est aujourd'hui hors de danger.",
                fa: "خوشبختانه خطر به خیر گذشت: کوهنورد که به دلیل سرمازدگی خفیف به بیمارستان منتقل شده بود، اکنون خارج از خطر است.",
            },
        ],
        defaultSampleAnswer:
            "Surprise par le blizzard glacial qui avait réduit la visibilité à quelques mètres, la jeune femme avait glissé dans un ravin boisé, se foulant gravement la cheville. Incapable de marcher et privée de réseau téléphonique, elle a alors compté sur l'instinct de son fidèle berger allemand, Rex. Bravant les rafales, l'animal a parcouru près de deux kilomètres jusqu'au poste d'accueil du parc où ses aboiements insistants ont attiré l'attention d'une patrouille de gardes forestiers. Guidés par le chien à travers la poudreuse, les secouristes ont finalement localisé la victime juste avant la tombée de la nuit. « Sans le sang-froid et le flair exceptionnel de ce compagnon à quatre pattes, l'issue aurait pu être dramatique », a confié le responsable des opérations. Transportée à l'hôpital de Sainte-Agathe pour une légère hypothermie, la randonneuse est désormais hors de danger.",
    },
    "2": {
        title: "Section B : Lettre d'argumentation au rédacteur en chef",
        faTitle: "بخش B: نامه استدلالی به سردبیر روزنامه (حداقل ۲۰۰ کلمه)",
        targetWords: "200 mots minimum",
        minWords: 200,
        maxWords: 350,
        recommendedTime: "35 minutes recommandées",
        headline: "DÉBAT CITOYEN : LES TRANSPORTS PUBLICS DEVRAIENT ÊTRE TOTALEMENT GRATUITS DANS LES GRANDES VILLES",
        leadSentence:
            "Vous avez lu cette affirmation dans la rubrique « Courrier des lecteurs » d'un quotidien francophone :\n« Pour sauver le climat et désengorger les métropoles, les transports en commun devraient être totalement gratuits pour tous les citoyens. »\nÉcrivez une lettre au rédacteur en chef du journal pour exprimer votre point de vue et le justifier à l'aide d'au moins trois arguments illustrés d'exemples précis (200 mots minimum).",
        faLeadSentence:
            "در بخش «نامه‌های خوانندگان» یک روزنامه فرانسوی‌زبان این جمله را خوانده‌اید:\n«برای نجات اقلیم و رفع ترافیک کلان‌شهرها، حمل‌ونقل عمومی باید برای تمام شهروندان کاملاً رایگان شود.»\nنامه‌ای رسمی به سردبیر روزنامه بنویسید و دیدگاه خود را با حداقل سه استدلال ساختاریافته و مثال‌های مشخص بیان و دفاع کنید (حداقل ۲۰۰ کلمه).",
        instructions:
            "Épreuve officielle CCI Paris — Section B : Rédigez une lettre formelle et argumentée adressée au rédacteur en chef. Reformulez le sujet, présentez au moins trois arguments étayés d'exemples concrets et concluez avec les formules de politesse d'usage (200 mots minimum).",
        defaultKeyPoints: [
            "رعایت قالب رسمی نامه به سردبیر (خطاب اولیه « Monsieur le Rédacteur en chef, » و فرمول پایانی محترمانه)",
            "پاراگراف مقدمه: اشاره به مقاله روزنامه و بازنویسی گزاره مطرح‌شده با کلمات خودتان (بدون کپی کردن جملات صورت سوال)",
            "بدنه استدلالی: توسعه حداقل ۳ استدلال متمایز همراه با مثال‌های ملموس و حروف ربط پیشرفته (En premier lieu, De surcroît, Néanmoins)",
            "استفاده از ساختارهای گرامری سطح B2/C1 (وجه التزامی Subjonctif، شرطی Conditionnel، ضمایر موصولی مرکب) و رعایت حداقل ۲۰۰ کلمه",
        ],
        defaultShablons: [
            {
                label: "مقدمه رسمی نامه به سردبیر روزنامه",
                phrase: "Monsieur le Rédacteur en chef,\nC'est avec un vif intérêt que j'ai pris connaissance de votre dossier consacré à... Permettez-moi de partager mon point de vue avec vos lecteurs.",
                fa: "جناب آقای سردبیر، با علاقه فراوان پرونده منتشرشده شما درباره... را مطالعه کردم. اجازه دهید دیدگاه خود را با خوانندگان شما در میان بگذارم.",
            },
            {
                label: "استدلال اول و دوم (ساختار تحلیلی C1)",
                phrase: "D'une part, force est de constater que cette mesure présente des atouts indéniables. En effet, non seulement elle permettrait de..., mais elle contribuerait également à...",
                fa: "از یک سو، باید اذعان کرد که این اقدام مزایای انکارناپذیری دارد. در واقع، نه تنها امکان... را فراهم می‌کند، بلکه به... نیز کمک خواهد کرد.",
            },
            {
                label: "ایجاد ظرافت استدلالی با Subjonctif (تضمین نمره گرامر بالا)",
                phrase: "Cependant, bien que cette proposition paraisse séduisante à première vue, il convient d'en mesurer les conséquences financières à long terme.",
                fa: "با این حال، هرچند این پیشنهاد در نگاه اول جذاب به نظر می‌رسد، شایسته است پیامدهای مالی بلندمدت آن سنجیده شود.",
            },
            {
                label: "نتیجه‌گیری و فرمول پایانی نامه رسمی",
                phrase: "En définitive, il me semblerait plus judicieux d'adopter une approche équilibrée.\nVeuillez agréer, Monsieur le Rédacteur en chef, l'expression de mes salutations distinguées.",
                fa: "در نهایت، به نظر من اتخاذ یک رویکرد متعادل منطقی‌تر خواهد بود. جناب آقای سردبیر، احترامات فائقه مرا بپذیرید.",
            },
        ],
        defaultSampleAnswer:
            "Monsieur le Rédacteur en chef,\n\nFaisant suite à la publication de votre dossier consacré à la gratuité intégrale des transports en commun, je souhaite partager mon point de vue avec vos lecteurs. Si cette proposition paraît séduisante à première vue, sa mise en œuvre exige une analyse nuancée.\n\nD'une part, force est d'admettre que la gratuité présente des atouts écologiques et sociaux indéniables. En incitant les automobilistes à délaisser leur véhicule individuel au profit du métro ou de l'autobus, les municipalités réduiraient drastiquement les émissions de gaz à effet de serre ainsi que la congestion routière aux heures de pointe. En outre, dans un contexte d'inflation persistante, une telle mesure soutiendrait directement le pouvoir d'achat des ménages modestes et des étudiants.\n\nCependant, la gratuité universelle soulève un défi budgétaire majeur. Les recettes issues de la vente des titres de transport financent une part essentielle de la modernisation des infrastructures. Sans ces revenus, les villes devraient soit augmenter les impôts locaux, soit ralentir l'extension des lignes vers les banlieues mal desservies. Or, ce qui dissuade la majorité des conducteurs de prendre le bus n'est pas tant le prix du billet que le manque de fréquence et de ponctualité.\n\nEn conclusion, plutôt qu'une gratuité générale coûteuse, il me semblerait plus judicieux d'instaurer une tarification solidaire réservée aux jeunes, aux aînés et aux personnes à faible revenu, tout en investissant massivement dans la fiabilité du réseau.\n\nVeuillez agréer, Monsieur le Rédacteur en chef, l'expression de mes salutations distinguées.",
    },
};

function normalizeWritingSectionKey(rawTaskId: string): "1" | "2" {
    const clean = rawTaskId.trim().toLowerCase();
    if (clean === "2" || clean === "b" || clean === "tef_b" || clean === "tef_ee2" || clean.startsWith("tef-b")) {
        return "2";
    }
    return "1";
}

function TefWritingContent() {
    const params = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const rawTaskId = decodeURIComponent((params?.taskId as string) || "1");
    const sectionKey = normalizeWritingSectionKey(rawTaskId);
    const baseTask = TEF_WRITING_TASKS[sectionKey] || TEF_WRITING_TASKS["1"];

    const { setExamMode, setPracticeMode, setActiveExam } = usePlatform();
    const isSimulation = useIsOfficialSimulator();
    const spec = getWritingSpec("tef-canada", sectionKey);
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

    const modeQueryValue = isSimulation ? "simulator" : "practice";

    const initialQParam = searchParams.get("q");
    const isDirectQuestionId = !["1", "2", "a", "b", "tef_a", "tef_b", "tef_ee1", "tef_ee2"].includes(rawTaskId.toLowerCase());
    const [view, setView] = useState<"catalog" | "runner">(
        initialQParam !== null || isDirectQuestionId ? "runner" : "catalog"
    );
    const [questions, setQuestions] = useState<ExamQuestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentIndex, setCurrentIndex] = useState(initialQParam ? Number(initialQParam) || 0 : 0);
    const [text, setText] = useState("");
    const [showPracticeHelper, setShowPracticeHelper] = useState(true);
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);

    const handleSwitchMode = (targetSim: boolean) => {
        const nextMode = targetSim ? "simulator" : "practice";
        setPracticeMode(nextMode);
        setExamMode(targetSim ? "simulation" : "practice");
        const nextParams = new URLSearchParams(searchParams?.toString() || "");
        nextParams.set("mode", nextMode);
        router.replace(`${window.location.pathname}?${nextParams.toString()}`, { scroll: false });
    };

    useEffect(() => {
        let alive = true;
        setIsLoading(true);
        loadQuestionsByTask("tef", "writing", sectionKey).then((items) => {
            if (alive) {
                const seededFallback: ExamQuestion = {
                    id: `tef_ee_${sectionKey}_seeded`,
                    exam_type: "tef",
                    skill: "writing",
                    task_code: sectionKey === "1" ? "tef_a" : "tef_b",
                    title: baseTask.headline,
                    task_title: baseTask.title,
                    difficulty: sectionKey === "1" ? "Medium" : "Hard",
                    min_words: baseTask.minWords,
                    max_words: baseTask.maxWords,
                    duration_seconds: sectionKey === "1" ? 1500 : 2100,
                    content: {
                        prompt_text: `${baseTask.headline}\n\n${baseTask.leadSentence}`,
                        fa_translation: baseTask.faLeadSentence,
                        key_points: baseTask.defaultKeyPoints,
                        shablons: baseTask.defaultShablons,
                        sample_answer: baseTask.defaultSampleAnswer,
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

    const currentQ = questions[currentIndex];
    const minWords = spec?.minWords ?? currentQ?.min_words ?? baseTask.minWords;
    const maxWords = spec?.maxWords ?? currentQ?.max_words ?? baseTask.maxWords;
    const headlineText = currentQ?.title || baseTask.headline;
    const promptSentence = currentQ?.content?.prompt_text || baseTask.leadSentence;
    const faTranslation = currentQ?.content?.fa_translation || baseTask.faLeadSentence;
    const keyPoints =
        currentQ?.content?.key_points && currentQ.content.key_points.length > 0
            ? currentQ.content.key_points
            : baseTask.defaultKeyPoints;
    const shablons =
        currentQ?.content?.shablons && currentQ.content.shablons.length > 0
            ? currentQ.content.shablons
            : baseTask.defaultShablons;
    const sampleAnswer = currentQ?.content?.sample_answer || baseTask.defaultSampleAnswer;

    const words = text
        .trim()
        .split(/[\s\n\r]+/)
        .filter((w) => w.length > 0);
    const wordCount = text.trim() === "" ? 0 : words.length;

    const ev = useWritingEvaluation({
        exam: "tef-canada",
        apiExam: "tef",
        taskCode: spec?.code ?? (sectionKey === "1" ? "tef_a" : "tef_b"),
        currentQ,
        promptText: promptSentence,
        text,
        wordCount,
    });

    const handleStartPractice = (idx: number, _q: ExamQuestion) => {
        if (!questions[idx]) return;
        ev.reset();
        setCurrentIndex(idx);
        setText("");
        setView("runner");
        try {
            window.history.pushState(null, "", `/practice/tef-canada/writing/${sectionKey}?q=${idx}&mode=${modeQueryValue}`);
        } catch {}
    };

    const handleBackToList = () => {
        setView("catalog");
        try {
            window.history.pushState(null, "", `/practice/tef-canada/writing/${sectionKey}?mode=${modeQueryValue}`);
        } catch {}
    };

    const handleSelectIndex = (idx: number) => {
        if (!questions[idx]) return;
        ev.reset();
        setCurrentIndex(idx);
        setText("");
        try {
            window.history.replaceState(null, "", `/practice/tef-canada/writing/${sectionKey}?q=${idx}&mode=${modeQueryValue}`);
        } catch {}
    };

    const handleInsertAccent = (char: string) => {
        insertCharIntoTextarea(textareaRef.current, char, setText);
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
                                    شبیه‌ساز رسمی نگارش TEF Canada ({baseTask.targetWords} • {baseTask.recommendedTime})
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-600 text-white">
                                    <Sparkles className="w-3.5 h-3.5" />
                                    مود تمرینی آزاد نگارش (Ghost Writing + شابلون‌های NCLC 9+ + ترجمه فارسی)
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
                    skill="writing"
                    taskId={sectionKey}
                    taskTitle={baseTask.title}
                    taskTitleFa={baseTask.faTitle}
                    taskBadge={`TEF Canada EE • Section ${sectionKey === "1" ? "A" : "B"}`}
                    taskBadgeFa={`آزمون TEF کانادا • بخش نگارش ${sectionKey === "1" ? "A" : "B"}`}
                    taskDuration={`${baseTask.recommendedTime} • ${baseTask.targetWords}`}
                    taskDescription={baseTask.instructions}
                    questions={questions}
                    isLoading={isLoading}
                    backHref={`/practice/tef-canada?skill=writing&mode=${modeQueryValue}`}
                    onStartPractice={handleStartPractice}
                />
            </div>
        );
    }

    return (
        <div className="flex-1 flex flex-col gap-5 max-w-5xl w-full mx-auto px-4 py-4">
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
                            مود شبیه‌ساز رسمی نگارش (CCI Paris Strict)
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold bg-indigo-600 text-white">
                            <Sparkles className="w-3.5 h-3.5" />
                            مود تمرینی آزاد نگارش (Open Practice)
                        </span>
                    )}
                    <span className="text-xs text-[var(--text-muted)]">
                        {isSimulation
                            ? `حداقل ${minWords} کلمه الزامی • قفل کپی/پیست خارجی و غلط‌گیر مرورگر • بدون راهنما`
                            : "دسترسی به Ghost Writing، شابلون‌های NCLC 9+، ترجمه فارسی و نمونه متن استاندارد"}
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
                    exam="tef-canada"
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                />
            )}

            {/* Official Header */}
            <div className="ui-card p-5 rounded-2xl flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div>
                    <span className="text-xs font-bold text-[#D32F2F] dark:text-red-400 uppercase tracking-wider">
                        Épreuve d&apos;Expression Écrite • {baseTask.title}
                    </span>
                    <h2 className="text-base font-bold text-[var(--theme-primary)]">
                        {currentQ?.title || baseTask.headline}
                    </h2>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5" dir="rtl">
                        {baseTask.faTitle}
                    </p>
                </div>

                <div className="flex items-center gap-3">
                    <span className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {baseTask.recommendedTime}
                    </span>
                    <span className="px-3 py-1 rounded-lg bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 text-xs font-bold">
                        ≥ {minWords} mots
                    </span>
                </div>
            </div>

            {/* 2-Column Workspace */}
            <div dir="ltr" className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-5 min-h-[75dvh]">
                {/* Left Column: Prompt, Instructions & Practice Helper */}
                <div className="ui-card p-5 rounded-2xl flex flex-col justify-between overflow-y-auto max-h-[82vh] shadow-xs">
                    <div className="space-y-4">
                        <div className="flex items-start gap-2.5 text-[var(--text-main)] font-bold text-sm border-b border-slate-100 dark:border-slate-800 pb-3">
                            <HelpCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                            <span>
                                {sectionKey === "1"
                                    ? "Début de l'article (Rubrique Faits divers) :"
                                    : "Affirmation publiée dans le journal (Section B) :"}
                            </span>
                        </div>

                        <div
                            className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-[var(--card-border)] space-y-2.5"
                            dir="ltr"
                        >
                            <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white tracking-wide">
                                {headlineText}
                            </h3>
                            <p data-selectable-study-text="true" className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                                {promptSentence}
                            </p>
                        </div>

                        <div
                            className="p-3.5 bg-red-50/50 dark:bg-red-950/40 rounded-xl border border-red-200 dark:border-red-900 text-xs text-red-900 dark:text-red-200 leading-relaxed"
                            dir="ltr"
                        >
                            <strong>Consignes officielles CCI Paris :</strong> {spec?.instruction ?? baseTask.instructions}
                        </div>

                        {/* Practice Mode Helper Accordion */}
                        {!isSimulation && (
                            <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/5 dark:bg-indigo-950/20 overflow-hidden">
                                <button
                                    type="button"
                                    onClick={() => setShowPracticeHelper((p) => !p)}
                                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/10 transition cursor-pointer"
                                    dir="rtl"
                                >
                                    <div className="flex items-center gap-1.5">
                                        <BookOpen className="w-4 h-4" />
                                        <span>🛠️ راهنمای تمرین آزاد: ترجمه فارسی، شابلون‌های NCLC 9+ و نمونه متن</span>
                                    </div>
                                    {showPracticeHelper ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                </button>

                                {showPracticeHelper && (
                                    <div className="p-3.5 border-t border-indigo-500/20 space-y-3 text-xs" dir="rtl">
                                        <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                                            <div className="font-bold text-indigo-600 dark:text-indigo-400 mb-1">
                                                🇮🇷 ترجمه فارسی صورت سوال:
                                            </div>
                                            <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                                                {faTranslation}
                                            </p>
                                        </div>

                                        {keyPoints.length > 0 && (
                                            <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                                                <div className="font-bold text-emerald-600 dark:text-emerald-400 mb-1">
                                                    ✅ چک‌لیست ارزیابی ۴گانه CCI Paris (برای کسب NCLC 9–10):
                                                </div>
                                                <ul className="list-disc pr-4 space-y-1 text-slate-700 dark:text-slate-300">
                                                    {keyPoints.map((kp, i) => (
                                                        <li key={i}>{kp}</li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}

                                        {shablons.length > 0 && (
                                            <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                                                <div className="font-bold text-amber-600 dark:text-amber-400 mb-1.5">
                                                    💎 ساختارها و شابلون‌های طلایی پیشنهادی:
                                                </div>
                                                <div className="space-y-2">
                                                    {shablons.map((sh, i) => (
                                                        <div
                                                            key={i}
                                                            className="p-2 rounded bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
                                                        >
                                                            <div className="font-bold text-slate-800 dark:text-slate-200 mb-0.5">
                                                                {sh.label}
                                                            </div>
                                                            <div
                                                                className="font-mono text-indigo-700 dark:text-indigo-300 whitespace-pre-line"
                                                                dir="ltr"
                                                            >
                                                                {sh.phrase}
                                                            </div>
                                                            <div className="text-[11px] text-slate-500 mt-0.5">{sh.fa}</div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {sampleAnswer && (
                                            <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                                                <div className="font-bold text-teal-600 dark:text-teal-400 mb-1">
                                                    📝 نمونه نگارش کامل سطح NCLC 9–10:
                                                </div>
                                                <p
                                                    data-selectable-study-text="true"
                                                    data-study-unlocked="true"
                                                    className="text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed"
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
                    </div>

                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-400">
                        Chambre de Commerce et d&apos;Industrie de Paris Île-de-France (CCI Paris) • Échelle officielle 0–699 pts.
                    </div>
                </div>

                {/* Right Column: Editor & French Accents Toolbar */}
                <div className="ui-card p-5 rounded-2xl flex flex-col justify-between shadow-xs">
                    <div className="flex-1 flex flex-col space-y-3">
                        <FrenchAccentsToolbar onInsert={handleInsertAccent} />

                        <GhostWritingEditor
                            textareaRef={textareaRef}
                            value={text}
                            onChange={setText}
                            exam="tef-canada"
                            taskId={sectionKey}
                            taskTitle={baseTask.title}
                            question={currentQ}
                            sampleAnswer={sampleAnswer}
                            minWords={minWords}
                            maxWords={maxWords}
                            isSimulation={isSimulation}
                            timerSeconds={spec?.timerSeconds}
                            timerPaused={ev.isEvaluating || !!ev.evaluation}
                            timerResetKey={ev.timerResetKey}
                            placeholder={
                                sectionKey === "1"
                                    ? "Continuez l'article de faits divers ici (au moins 80 mots)..."
                                    : "Monsieur le Rédacteur en chef,\n\nRédigez votre lettre argumentée ici (au moins 200 mots)..."
                            }
                            onPasteBlock={() =>
                                alert("Le copier-coller externe est désactivé en mode simulation officielle du TEF Canada.")
                            }
                        />
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400">
                        <span dir="ltr" className="text-left">
                            {spec?.helperNote ?? "Sauvegarde automatique : Active"}
                        </span>
                        <button
                            type="button"
                            onClick={ev.evaluate}
                            disabled={ev.isEvaluating}
                            className="bg-[var(--theme-primary)] hover:opacity-90 text-white px-4 py-2 rounded-xl font-bold transition cursor-pointer flex items-center gap-1.5"
                        >
                            {ev.isEvaluating ? (
                                <>
                                    <span className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                                    <span dir="rtl">در حال تصحیح و نمره‌دهی هوشمند...</span>
                                </>
                            ) : (
                                <>
                                    <Save className="w-4 h-4" />
                                    <span>Soumettre pour correction IA</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>

            {ev.error && (
                <p className="text-xs text-rose-600 dark:text-rose-400 font-bold" dir="rtl">
                    {ev.error}
                </p>
            )}
            {(ev.isEvaluating || ev.evaluation) && (
                <div dir="rtl">
                    <WritingFeedbackCard
                        evaluation={ev.evaluation}
                        isLoading={ev.isEvaluating}
                        userText={text}
                        onRetry={ev.evaluate}
                        taskId={spec?.code ?? (sectionKey === "1" ? "tef_a" : "tef_b")}
                        promptText={promptSentence}
                        onRedo={() => {
                            setText("");
                            ev.reset();
                            window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        onNext={() => {
                            if (currentIndex < questions.length - 1) handleSelectIndex(currentIndex + 1);
                            else handleBackToList();
                        }}
                    />
                </div>
            )}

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
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Chargement de l&apos;épreuve écrite TEF...</div>}>
            <TefWritingContent />
        </Suspense>
    );
}
