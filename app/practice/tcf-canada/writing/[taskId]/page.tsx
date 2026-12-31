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
    FileText,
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

interface WritingTaskInfo {
    title: string;
    faTitle: string;
    targetWords: string;
    minWords: number;
    maxWords: number;
    timeAllowed: string;
    subject: string;
    faSubject: string;
    doc1?: string;
    doc2?: string;
    instructions: string;
    defaultKeyPoints: string[];
    defaultShablons: { label: string; phrase: string; fa: string }[];
    defaultSampleAnswer: string;
}

const TCF_WRITING_TASKS: Record<string, WritingTaskInfo> = {
    "1": {
        title: "Tâche 1 : Message court (Courriel, note ou invitation)",
        faTitle: "تسک ۱: پیام کوتاه اطلاع‌رسانی یا دعوت‌نامه (۶۰ تا ۱۲۰ کلمه)",
        targetWords: "60 à 120 mots",
        minWords: 60,
        maxWords: 120,
        timeAllowed: "15 minutes recommandées",
        subject:
            "Vous venez d'emménager dans votre nouveau logement à Québec. Vous écrivez un message à un ami francophone pour lui décrire votre quartier, votre appartement et l'inviter à pendre la crémaillère samedi prochain (lieu, heure, programme et ce qu'il peut apporter).",
        faSubject:
            "شما به تازگی به آپارتمان جدیدتان در کبک نقل مکان کرده‌اید. پیامی به یک دوست فرانسوی‌زبان بنویسید، محله و آپارتمان خود را توصیف کنید و او را به جشن خانه نو در شنبه آینده دعوت نمایید (ساعت، مکان، برنامه و چیزی که می‌تواند همراه بیاورد — ۶۰ تا ۱۲۰ کلمه).",
        instructions:
            "Épreuve officielle FEI — Tâche 1 : Rédigez un message clair et structuré pour décrire, raconter et/ou expliquer (60 à 120 mots). Tout texte hors de cette fourchette de mots sera sanctionné.",
        defaultKeyPoints: [
            "Formule d'appel adaptée au destinataire (ex: « Salut Thomas, » ou « Chers voisins, »)",
            "Description concise du logement et du quartier avec adjectifs précis",
            "Informations pratiques complètes (date, heure, adresse/accès, contribution)",
            "Formule de clôture chaleureuse (« À samedi ! / Au plaisir de te voir »)",
        ],
        defaultShablons: [
            {
                label: "شروع صمیمانه پیام و اعلام خبر",
                phrase: "J'espère que tu vas bien ! Je t'écris enfin depuis mon nouvel appartement où je viens tout juste de m'installer.",
                fa: "امیدوارم حالت خوب باشد! بالاخره از آپارتمان جدیدم که به تازگی در آن مستقر شده‌ام برایت می‌نویسم.",
            },
            {
                label: "توصیف محله و دعوت مشخص",
                phrase: "Le quartier est à la fois verdoyant et très bien desservi. Pour fêter cela, je t'invite à pendre la crémaillère ce samedi dès 19 heures.",
                fa: "محله هم سرسبز است و هم دسترسی عالی دارد. برای جشن گرفتن این موضوع، تو را شنبه از ساعت ۱۹ به جشن خانه نو دعوت می‌کنم.",
            },
            {
                label: "هماهنگی پایانی",
                phrase: "Je m'occupe du plat principal ; tu peux simplement apporter un dessert si tu le souhaites. Confirme-moi vite ta présence !",
                fa: "من غذای اصلی را آماده می‌کنم؛ اگر خواستی فقط یک دسر بیاور. لطفاً زودتر حضورت را به من اطلاع بده!",
            },
        ],
        defaultSampleAnswer:
            "Salut Camille,\n\nJ'espère que tu vas bien ! Je t'écris enfin depuis mon nouvel appartement dans le quartier Montcalm à Québec, où j'ai emménagé mardi dernier. Le logement est spacieux, très lumineux et situé à deux pas d'un grand parc et des commerces.\n\nPour fêter cette installation, j'organise une pendaison de crémaillère ce samedi 14 octobre à partir de 19 heures chez moi. Nous préparerons une soirée conviviale avec quelques amis autour d'un buffet québécois. Je m'occupe des plats chauds, mais tu peux volontiers apporter une boisson ou un dessert à partager.\n\nDis-moi vite si tu pourras venir. À samedi !\n\nAmitiés,\nNima",
    },
    "2": {
        title: "Tâche 2 : Article de blog ou récit d'expérience vécue",
        faTitle: "تسک ۲: مقاله وبلاگ یا گزارش تجربه شخصی (۱۲۰ تا ۱۵۰ کلمه)",
        targetWords: "120 à 150 mots",
        minWords: 120,
        maxWords: 150,
        timeAllowed: "20 minutes recommandées",
        subject:
            "Vous avez récemment participé à une initiative écologique citoyenne dans votre ville (nettoyage de parc, plantation d'arbres ou vélo en ville). Vous écrivez un article pour le blog de votre quartier afin de raconter cette expérience, exprimer vos impressions et encourager les habitants à s'impliquer (120 à 150 mots).",
        faSubject:
            "شما اخیراً در یک حرکت شهروندی زیست‌محیطی در شهرتان (پاکسازی پارک، کاشت درخت یا تردد با دوچرخه) شرکت کرده‌اید. مقاله‌ای برای وبلاگ محله بنویسید، این تجربه را روایت کنید، احساس و دیدگاه خود را بیان نمایید و ساکنین را به مشارکت تشویق کنید (۱۲۰ تا ۱۵۰ کلمه).",
        instructions:
            "Épreuve officielle FEI — Tâche 2 : Rendez compte d'une expérience vécue en y ajoutant des commentaires, opinions ou conseils (120 à 150 mots). Soignez l'alternance passé composé / imparfait et les connecteurs.",
        defaultKeyPoints: [
            "Titre court et accrocheur en haut de l'article de blog",
            "Alternance maîtrisée de l'imparfait (contexte/impressions) et du passé composé (actions)",
            "Expression du ressenti personnel et des bénéfices tirés de l'expérience",
            "Appel final engageant adressé aux lecteurs du blog",
        ],
        defaultShablons: [
            {
                label: "شروع روایت تجربه در وبلاگ",
                phrase: "Le week-end dernier, j'ai vécu une expérience citoyenne particulièrement enrichissante que je tenais à partager avec vous.",
                fa: "آخر هفته گذشته یک تجربه شهروندی بسیار ارزشمند داشتم که می‌خواستم با شما به اشتراک بگذارم.",
            },
            {
                label: "بیان احساسات و دستاوردها (NCLC 8+)",
                phrase: "Non seulement cette initiative a permis d'embellir notre cadre de vie, mais elle a aussi renforcé les liens entre générations.",
                fa: "این حرکت نه تنها باعث زیباسازی محیط زندگی ما شد، بلکه پیوند بین نسل‌ها را نیز تقویت کرد.",
            },
            {
                label: "ترغیب پایانی خوانندگان",
                phrase: "N'hésitez plus à rejoindre la prochaine édition le mois prochain : chaque geste compte pour notre quartier !",
                fa: "در پیوستن به دوره بعدی در ماه آینده تردید نکنید؛ هر قدم کوچک برای محله ما ارزشمند است!",
            },
        ],
        defaultSampleAnswer:
            "Un dimanche vert au parc Lafontaine : mobilisons-nous !\n\nSamedi dernier, j'ai participé pour la première fois à la journée annuelle de reboisement organisée par notre municipalité. Dès neuf heures du matin, une cinquantaine de bénévoles de tous âges étaient réunis dans une ambiance chaleureuse.\n\nGuidés par des horticulteurs passionnés, nous avons planté plus de cent érables et nettoyé les sentiers principaux. Même si l'effort physique était soutenu, j'ai ressenti une immense fierté en voyant notre espace vert se transformer sous nos yeux. De plus, cette matinée m'a permis de tisser des liens précieux avec plusieurs voisins.\n\nSi vous souhaitez agir concrètement pour l'environnement tout en partageant un moment convivial, inscrivez-vous dès maintenant à la prochaine session d'octobre !",
    },
    "3": {
        title: "Tâche 3 : Synthèse de 2 documents et argumentation",
        faTitle: "تسک ۳: خلاصه دو سند متضاد و بیان موضع استدلالی (۱۲۰ تا ۱۸۰ کلمه)",
        targetWords: "120 à 180 mots",
        minWords: 120,
        maxWords: 180,
        timeAllowed: "25 minutes recommandées",
        doc1: "« Le smartphone favorise l'apprentissage numérique interactif et permet aux parents de rester en contact permanent avec leurs enfants en cas d'imprévu. »",
        doc2: "« L'usage des téléphones intelligents à l'école déconcentre les élèves, réduit les interactions sociales réelles dans les cours de récréation et alimente le cyberharcèlement. »",
        subject:
            "À partir des deux documents ci-dessus sur l'usage du téléphone intelligent à l'école, rédigez un texte comparatif et argumentatif (120 à 180 mots) :\n• 1re partie (40 à 60 mots) : Faites la synthèse des deux points de vue opposés avec vos propres mots.\n• 2e partie (80 à 120 mots) : Donnez votre opinion personnelle argumentée.",
        faSubject:
            "بر اساس دو سند متضاد درباره استفاده از تلفن هوشمند در مدارس، یک متن تحلیلی دو بخشی (مجموعاً ۱۲۰ تا ۱۸۰ کلمه) بنویسید:\n• بخش اول (۴۰ تا ۶۰ کلمه): خلاصه و بازنویسی هر دو دیدگاه با کلمات خودتان (بدون کپی کردن جملات متن).\n• بخش دوم (۸۰ تا ۱۲۰ کلمه): بیان دیدگاه و استدلال شخصی همراه با مثال.",
        instructions:
            "Épreuve officielle FEI — Tâche 3 : Rédigez en 2 paragraphes distincts (1re partie : synthèse reformulée des 2 documents en 40–60 mots ; 2e partie : point de vue argumenté en 80–120 mots). Total strict : 120 à 180 mots.",
        defaultKeyPoints: [
            "Paragraphe 1 (Synthèse — 40 à 60 mots) : Reformuler les deux thèses opposées sans jamais recopier les phrases des documents",
            "Paragraphe 2 (Argumentation — 80 à 120 mots) : Défendre une position nuancée avec 2 arguments et 1 exemple précis",
            "Emploi de connecteurs logiques C1 (Tandis que, En revanche, Pour ma part, Bien que + subjonctif)",
            "Respect strict du volume total de 120 à 180 mots",
        ],
        defaultShablons: [
            {
                label: "قالب استاندارد پاراگراف اول (Synthèse — 40 à 60 mots)",
                phrase: "Ces deux documents abordent la question controversée de [thème]. Tandis que le premier texte met en avant [idée Doc 1], le second souligne en revanche [idée Doc 2].",
                fa: "این دو سند به مسئله بحث‌برانگیز [موضوع] می‌پردازند. در حالی که متن اول بر [ایده سند ۱] تاکید دارد، سند دوم در مقابل به [ایده سند ۲] اشاره می‌کند.",
            },
            {
                label: "قالب ورود به پاراگراف دوم (Argumentation — 80 à 120 mots)",
                phrase: "Pour ma part, j'estime qu'un encadrement strict s'impose. En effet, bien que cet outil puisse présenter des atouts, il n'en demeure pas moins que...",
                fa: "به نوبه خود، معتقدم یک چارچوب نظارتی دقیق ضروری است. در واقع، هرچند این ابزار می‌تواند مزایایی داشته باشد، اما حقیقت این است که...",
            },
            {
                label: "نتیجه‌گیری کوتاه و کوبنده",
                phrase: "Ainsi, concilier innovation pédagogique et préservation de l'attention exige une réglementation équilibrée.",
                fa: "بدین ترتیب، آشتی دادن نوآوری آموزشی و حفظ تمرکز نیازمند مقرراتی متعادل است.",
            },
        ],
        defaultSampleAnswer:
            "Ces deux documents traitent de la place controversée des téléphones portables en milieu scolaire. Tandis que le premier texte souligne leur utilité pédagogique ainsi que la sécurité rassurante qu'ils procurent aux familles, le second met en garde contre la baisse d'attention en classe, l'appauvrissement de la socialisation et les dérives d'intimidation en ligne.\n\nPour ma part, j'estime qu'il est indispensable d'interdire l'utilisation libre du cellulaire durant les cours et les récréations. En effet, bien que les outils numériques puissent enrichir certains projets encadrés par les enseignants, l'accès permanent aux réseaux sociaux nuit gravement à la concentration des adolescents. Par exemple, plusieurs lycées québécois ayant instauré des casiers verrouillés ont constaté un climat scolaire nettement plus serein et participatif. Dès lors, limiter cet appareil aux urgences hors des salles de classe représente la mesure la plus sage.",
    },
};

function TcfWritingContent() {
    const params = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const taskId = (params?.taskId as string) || "1";
    const baseTask = TCF_WRITING_TASKS[taskId] || TCF_WRITING_TASKS["1"];

    const { setExamMode, setPracticeMode, setActiveExam } = usePlatform();
    const isSimulation = useIsOfficialSimulator();
    const spec = getWritingSpec("tcf-canada", taskId);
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

    const modeQueryValue = isSimulation ? "simulator" : "practice";

    const initialQParam = searchParams.get("q");
    const [view, setView] = useState<"catalog" | "runner">(initialQParam !== null ? "runner" : "catalog");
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
                                      fa_translation: baseTask.faSubject,
                                      doc1: baseTask.doc1,
                                      doc2: baseTask.doc2,
                                      key_points: baseTask.defaultKeyPoints,
                                      shablons: baseTask.defaultShablons,
                                      sample_answer: baseTask.defaultSampleAnswer,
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
    }, [taskId, baseTask, initialQParam]);

    useEffect(() => {
        if (view === "runner" && typeof window !== "undefined") {
            window.scrollTo({ top: 0, behavior: "instant" });
        }
    }, [view, currentIndex]);

    const currentQ = questions[currentIndex];
    const minWords = spec?.minWords ?? currentQ?.min_words ?? baseTask.minWords;
    const maxWords = spec?.maxWords ?? currentQ?.max_words ?? baseTask.maxWords;
    const subjectText = currentQ?.content?.prompt_text || baseTask.subject;
    const faTranslation = currentQ?.content?.fa_translation || baseTask.faSubject;
    const doc1Text = currentQ?.content?.doc1 || currentQ?.content?.passage_text || baseTask.doc1;
    const doc2Text = currentQ?.content?.doc2 || currentQ?.content?.document_2 || baseTask.doc2;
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
        exam: "tcf-canada",
        apiExam: "tcf",
        taskCode: spec?.code ?? taskId,
        currentQ,
        promptText: doc1Text && doc2Text ? `Document 1: ${doc1Text}\nDocument 2: ${doc2Text}\n${subjectText}` : subjectText,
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
            window.history.pushState(null, "", `${window.location.pathname}?q=${idx}&mode=${modeQueryValue}`);
        } catch {}
    };

    const handleBackToList = () => {
        setView("catalog");
        try {
            window.history.pushState(null, "", `${window.location.pathname}?mode=${modeQueryValue}`);
        } catch {}
    };

    const handleSelectIndex = (idx: number) => {
        if (!questions[idx]) return;
        ev.reset();
        setCurrentIndex(idx);
        setText("");
        try {
            window.history.replaceState(null, "", `${window.location.pathname}?q=${idx}&mode=${modeQueryValue}`);
        } catch {}
    };

    const handleInsertAccent = (char: string) => {
        insertCharIntoTextarea(textareaRef.current, char, setText);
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
                                    شبیه‌ساز رسمی نگارش TCF Canada ({baseTask.targetWords} • {baseTask.timeAllowed})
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
                    exam="tcf-canada"
                    skill="writing"
                    taskId={taskId}
                    taskTitle={baseTask.title}
                    taskTitleFa={baseTask.faTitle}
                    taskBadge={`TCF Canada EE • Tâche ${taskId}`}
                    taskBadgeFa={`آزمون TCF کانادا • تسک نگارش ${taskId}`}
                    taskDuration={`${baseTask.timeAllowed} • ${baseTask.targetWords}`}
                    taskDescription={baseTask.instructions}
                    questions={questions}
                    isLoading={isLoading}
                    backHref={`/practice/tcf-canada?skill=writing&mode=${modeQueryValue}`}
                    onStartPractice={handleStartPractice}
                />
            </div>
        );
    }

    // Runner View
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
                            مود شبیه‌ساز رسمی نگارش (FEI Strict)
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold bg-indigo-600 text-white">
                            <Sparkles className="w-3.5 h-3.5" />
                            مود تمرینی آزاد نگارش (Open Practice)
                        </span>
                    )}
                    <span className="text-xs text-[var(--text-muted)]">
                        {isSimulation
                            ? `بازه اجباری ${minWords} تا ${maxWords} کلمه • قفل کپی/پیست خارجی • بدون راهنما`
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

            {/* Question Navigator Carousel with Back to List Button */}
            {questions.length > 0 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    exam="tcf-canada"
                    questionId={currentQ?.id}
                    difficulty={currentQ?.difficulty}
                    questionNumber={currentQ?.question_number}
                    title={currentQ?.title}
                />
            )}

            {/* En-tête de la tâche avec consignes */}
            <div className="ui-card p-5 rounded-2xl flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div>
                    <span className="text-xs font-bold text-[#C5A059] uppercase tracking-wider">
                        Épreuve d&apos;Expression Écrite • {baseTask.title}
                    </span>
                    <h2 className="text-base font-bold text-[var(--theme-primary)]">
                        {currentQ?.title || "Exigence de longueur et correction linguistique"}
                    </h2>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5" dir="rtl">
                        {baseTask.faTitle}
                    </p>
                </div>

                <div className="flex items-center gap-3">
                    <span className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {baseTask.timeAllowed}
                    </span>
                    <span className="px-3 py-1 rounded-lg bg-[#C5A059]/15 text-[#C5A059] border border-[#C5A059]/30 text-xs font-bold">
                        {minWords} à {maxWords} mots
                    </span>
                </div>
            </div>

            {/* Layout principal: Sujet à gauche, Éditeur à droite */}
            <div dir="ltr" className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-5 min-h-[75dvh]">
                {/* Colonne Gauche: Sujet et Consignes officielles */}
                <div className="ui-card p-5 rounded-2xl flex flex-col justify-between overflow-y-auto max-h-[82vh] shadow-xs">
                    <div className="space-y-4">
                        <div className="flex items-start gap-2.5 text-[var(--text-main)] font-bold text-sm border-b border-slate-100 dark:border-slate-800 pb-3">
                            <HelpCircle className="w-5 h-5 text-[#C5A059] shrink-0 mt-0.5" />
                            <span>Sujet de rédaction officiel (FEI TCF Canada) :</span>
                        </div>

                        {/* Tâche 3: Render Document 1 & Document 2 in distinct official source cards */}
                        {taskId === "3" && (doc1Text || doc2Text) && (
                            <div className="space-y-3" dir="ltr">
                                {doc1Text && (
                                    <div className="p-3.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 text-xs leading-relaxed">
                                        <div className="font-bold text-sky-800 dark:text-sky-300 mb-1 flex items-center gap-1.5">
                                            <FileText className="w-3.5 h-3.5" />
                                            <span>DOCUMENT 1 (Point de vue A) :</span>
                                        </div>
                                        <p data-selectable-study-text="true" className="text-slate-800 dark:text-slate-200">{doc1Text}</p>
                                    </div>
                                )}
                                {doc2Text && (
                                    <div className="p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-xs leading-relaxed">
                                        <div className="font-bold text-rose-800 dark:text-rose-300 mb-1 flex items-center gap-1.5">
                                            <FileText className="w-3.5 h-3.5" />
                                            <span>DOCUMENT 2 (Point de vue B — Opposé) :</span>
                                        </div>
                                        <p data-selectable-study-text="true" className="text-slate-800 dark:text-slate-200">{doc2Text}</p>
                                    </div>
                                )}
                            </div>
                        )}

                        <div data-selectable-study-text="true" className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-[var(--card-border)] whitespace-pre-line" dir="ltr">
                            {subjectText}
                        </div>

                        <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 leading-relaxed" dir="ltr">
                            <strong>Consignes officielles :</strong> {spec?.instruction ?? baseTask.instructions}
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
                                                    ✅ چک‌لیست ارزیابی ۴گانه FEI (برای کسب NCLC 9–10):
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
                                                    💎 ساختارها و حروف ربط طلایی پیشنهادی:
                                                </div>
                                                <div className="space-y-2">
                                                    {shablons.map((sh, i) => (
                                                        <div key={i} className="p-2 rounded bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                                                            <div className="font-bold text-slate-800 dark:text-slate-200 mb-0.5">{sh.label}</div>
                                                            <div className="font-mono text-indigo-700 dark:text-indigo-300" dir="ltr">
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
                                                <p data-selectable-study-text="true" data-study-unlocked="true" className="text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed" dir="ltr">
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
                        Tout plagiat, hors-sujet ou non-respect flagrant du nombre de mots ({minWords} à {maxWords} mots) est sanctionné selon le barème officiel France Éducation international.
                    </div>
                </div>

                {/* Colonne Droite: Zone de saisie et Barre d'accents français */}
                <div className="ui-card p-5 rounded-2xl flex flex-col justify-between shadow-xs">
                    <div className="flex-1 flex flex-col space-y-3">
                        {/* Barre d'accents français avec insertion directe */}
                        <FrenchAccentsToolbar onInsert={handleInsertAccent} />

                        {/* Éditeur de texte et studio de shadowing (Ghost Writing) */}
                        <GhostWritingEditor
                            textareaRef={textareaRef}
                            value={text}
                            onChange={setText}
                            exam="tcf-canada"
                            taskId={taskId}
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
                                taskId === "3"
                                    ? "1re partie (40–60 mots) : Synthèse des deux documents...\n\n2e partie (80–120 mots) : Votre opinion argumentée..."
                                    : "Rédigez votre réponse en français ici..."
                            }
                            onPasteBlock={() => alert("Le copier-coller externe est désactivé en mode simulation officielle du TCF Canada.")}
                        />
                    </div>

                    {/* Pied de page avec bouton d'enregistrement et statut */}
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400">
                        <span dir="ltr" className="text-left">{spec?.helperNote ?? "Sauvegarde automatique : Active"}</span>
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
                <p className="text-xs text-rose-600 dark:text-rose-400 font-bold" dir="rtl">{ev.error}</p>
            )}
            {(ev.isEvaluating || ev.evaluation) && (
                <div dir="rtl">
                    <WritingFeedbackCard
                        evaluation={ev.evaluation}
                        isLoading={ev.isEvaluating}
                        userText={text}
                        onRetry={ev.evaluate}
                        taskId={spec?.code ?? taskId}
                        promptText={subjectText}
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

            {/* Bottom Question Navigator */}
            {questions.length > 1 && (
                <QuestionNavigatorBar
                    currentIndex={currentIndex}
                    totalCount={questions.length}
                    onSelectIndex={handleSelectIndex}
                    onBackToList={handleBackToList}
                    exam="tcf-canada"
                    questionId={currentQ?.id}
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
        <Suspense fallback={<div className="p-8 text-center text-slate-400">Chargement de l&apos;épreuve écrite...</div>}>
            <TcfWritingContent />
        </Suspense>
    );
}
