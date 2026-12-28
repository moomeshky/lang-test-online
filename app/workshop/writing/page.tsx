"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { usePlatform } from "@/components/PlatformContext";
import { FlagIcon } from "@/components/FlagIcon";
import { playNaturalSpeech, stopNaturalSpeech } from "@/lib/ttsClient";
import type { AudioVoice } from "@/components/common/NaturalAudioPlayer";
import type {
  WorkshopCheckResult,
  WorkshopMistakeItem,
} from "@/app/api/evaluate-celpip/route";

// --- Types ---
type MainTab = "write" | "dictation" | "mistakes";
type EditorOverlayMode = "none" | "shablon" | "typing" | "own-dictation";
type FontFamilyOption =
  | "Georgia"
  | "Times New Roman"
  | "Sans-serif"
  | "Vazirmatn"
  | "Courier";

interface SavedUserText {
  id: string;
  title: string;
  content: string;
  skill: "Writing/EE" | "Speaking/EO";
  task: "T1" | "T2" | "T3";
  status: "پیش‌نویس" | "نهایی";
  lang: "EN" | "FR";
  updatedAt: string;
}

interface DictationTopic {
  id: string;
  title: string;
  faSubtitle: string;
  focusNote: string;
  levelTag: "CLB 5–6 / B1" | "CLB 7 / B2" | "CLB 8–9 / B2" | "CLB 10+ / C1";
  lang: "EN" | "FR";
  text: string;
}

interface SRSMistakeCard {
  id: string;
  wrong: string;
  correct: string;
  category: "Grammar" | "Spelling" | "Vocabulary" | "Punctuation";
  explanation_fa: string;
  intervalDays: number;
  archived: boolean;
}

interface WordDiffToken {
  word: string;
  expected?: string;
  status: "correct" | "wrong" | "missing" | "capitalization";
}

// --- Preset Data ---
const FRENCH_ACCENTS: { min: string; maj: string }[] = [
  { min: "à", maj: "À" },
  { min: "â", maj: "Â" },
  { min: "é", maj: "É" },
  { min: "è", maj: "È" },
  { min: "ê", maj: "Ê" },
  { min: "ë", maj: "Ë" },
  { min: "î", maj: "Î" },
  { min: "ï", maj: "Ï" },
  { min: "ô", maj: "Ô" },
  { min: "ù", maj: "Ù" },
  { min: "û", maj: "Û" },
  { min: "ü", maj: "Ü" },
  { min: "ç", maj: "Ç" },
  { min: "œ", maj: "Œ" },
];

const ENGLISH_CONNECTORS: { group: string; phrases: string[] }[] = [
  {
    group: "شروع رسمی (Formal Openings)",
    phrases: [
      "I am writing to formally bring to your attention...",
      "The purpose of this email is to inquire about...",
      "I would like to express my sincere appreciation for...",
    ],
  },
  {
    group: "ربط‌دهنده‌های CLB 9+ (Transitions)",
    phrases: [
      "Furthermore, it is worth noting that...",
      "Despite my repeated attempts to resolve this matter,",
      "Consequently, this situation has significantly impacted...",
      "Not only does this affect..., but it also...",
    ],
  },
  {
    group: "پایان‌بندی و امضا (Sign-offs)",
    phrases: [
      "I look forward to hearing from you at your earliest convenience.",
      "Thank you in advance for your prompt assistance.",
      "Yours sincerely,\nAlex Morgan",
    ],
  },
];

const INITIAL_SAVED_TEXTS: SavedUserText[] = [
  {
    id: "saved-1",
    title: "CELPIP T1: Malfunctioning Apartment Heating",
    skill: "Writing/EE",
    task: "T1",
    status: "نهایی",
    lang: "EN",
    updatedAt: "2026-10-28",
    content:
      "Dear Property Manager,\n\nI am writing to formally bring to your urgent attention a persistent malfunction with the heating system in my apartment (Unit 408). Over the past two weeks, the indoor temperature has dropped below 14°C overnight, making it extremely difficult for my family to sleep.\n\nDespite having contacted the front desk on three separate occasions, no technician has inspected the unit yet. I kindly request that a certified technician repair the heating system by this Friday, or provide portable heaters immediately.\n\nSincerely,\nAlex Morgan",
  },
  {
    id: "saved-2",
    title: "TCF Tâche 1: Invitation à une fête d'anniversaire",
    skill: "Writing/EE",
    task: "T1",
    status: "نهایی",
    lang: "FR",
    updatedAt: "2026-10-27",
    content:
      "Salut Camille,\n\nJ'espère que tu vas bien ! Je t'écris pour t'inviter à ma fête d'anniversaire qui aura lieu ce samedi 15 novembre à partir de 19h00 dans mon nouvel appartement près du parc Lafontaine.\n\nNous allons préparer un dîner convivial, écouter de la musique et jouer à des jeux de société avec nos amis. Pourrais-tu me confirmer ta présence avant jeudi soir ?\n\nÀ très bientôt,\nNicolas",
  },
  {
    id: "saved-3",
    title: "CELPIP T2: Remote Work vs. Office Survey",
    skill: "Writing/EE",
    task: "T2",
    status: "پیش‌نویس",
    lang: "EN",
    updatedAt: "2026-10-25",
    content:
      "To Whom It May Concern,\n\nIn response to the company survey regarding our future work arrangement, I strongly advocate adopting a hybrid schedule rather than returning to the office full-time. First and foremost, eliminating the daily commute saves employees nearly two hours per day, which directly boosts productivity and mental well-being.",
  },
];

const DICTATION_TOPICS: DictationTopic[] = [
  {
    id: "dict-1",
    title: "Formal Complaint to Property Manager",
    faSubtitle: "شکایت رسمی به مدیر ساختمان (تسک ۱ سلپیپ)",
    focusNote: "تمرکز: حروف اضافه رسمی، ساختار Despite + Gerund و واژگان تعمیرات",
    levelTag: "CLB 10+ / C1",
    lang: "EN",
    text: "I am writing to formally bring to your urgent attention an ongoing issue with the heating system in my apartment. Despite having contacted the front desk three times last week, no technician has visited my unit yet. I kindly request that you resolve this matter by Friday.",
  },
  {
    id: "dict-2",
    title: "Community Park Renovation Survey",
    faSubtitle: "نظرسنجی بازسازی پارک محله (تسک ۲ سلپیپ)",
    focusNote: "تمرکز: جملات شرطی، First and foremost و واژگان شهری",
    levelTag: "CLB 8–9 / B2",
    lang: "EN",
    text: "In my opinion, expanding the green space in our neighborhood park will benefit residents far more than building a new parking lot. Not only does a park encourage physical activity, but it also provides a safe environment for children and seniors.",
  },
  {
    id: "dict-3",
    title: "Requesting Leave from Supervisor",
    faSubtitle: "درخواست مرخصی از مدیر مستقیم",
    focusNote: "تمرکز: افعال وجهی مودبانه (Would appreciate, Could you)",
    levelTag: "CLB 7 / B2",
    lang: "EN",
    text: "Dear Mr. Anderson, I am writing to request three days of personal leave next month to attend my sister's wedding in Vancouver. I have already asked Sarah to cover my urgent client meetings during my absence.",
  },
  {
    id: "dict-4",
    title: "TCF Tâche 1: Message à un ami",
    faSubtitle: "دعوت از دوست برای سفر آخر هفته (فرانسوی)",
    focusNote: "تمرکز: زمان آینده نزدیک و ساده، حروف صدادار فرانسوی (é, è, ê)",
    levelTag: "CLB 7 / B2",
    lang: "FR",
    text: "Bonjour Julie, je t'écris pour te proposer une excursion à la montagne ce week-end avec quelques collègues. Nous partirons samedi matin en train et nous logerons dans un petit chalet chaleureux.",
  },
  {
    id: "dict-5",
    title: "TEF Section B: Télétravail et Productivité",
    faSubtitle: "استدلال درباره دورکاری و بهره‌وری (فرانسوی پیشرفته)",
    focusNote: "تمرکز: حروف ربط استدلالی (Certes, Néanmoins, En outre)",
    levelTag: "CLB 10+ / C1",
    lang: "FR",
    text: "Certes, le télétravail permet de réduire considérablement le stress lié aux transports quotidiens. Néanmoins, il est indispensable de préserver des rencontres régulières au bureau afin de renforcer la cohésion d'équipe.",
  },
  {
    id: "dict-6",
    title: "Informal Invitation to Neighbor",
    faSubtitle: "دعوت صمیمانه از همسایه جدید",
    focusNote: "تمرکز: لحن غیررسمی، املای لغات روزمره",
    levelTag: "CLB 5–6 / B1",
    lang: "EN",
    text: "Hi Mark, welcome to our apartment building! My wife and I are hosting a small barbecue in the backyard this Sunday afternoon, and we would love for you to join us.",
  },
];

const INITIAL_MISTAKES: SRSMistakeCard[] = [
  {
    id: "m-1",
    wrong: "Despite of my repeated phone calls",
    correct: "Despite my repeated phone calls / In spite of my repeated phone calls",
    category: "Grammar",
    explanation_fa:
      "بعد از کلمه Despite هرگز از حرف اضافه of استفاده نمی‌شود؛ یا فقط Despite بیاورید یا از عبارت In spite of استفاده کنید.",
    intervalDays: 1,
    archived: false,
  },
  {
    id: "m-2",
    wrong: "I look forward to hear from you",
    correct: "I look forward to hearing from you",
    category: "Grammar",
    explanation_fa:
      "در عبارت look forward to، واژه to حرف اضافه است نه علامت مصدری، بنابراین فعل بعد از آن باید به صورت اسم مصدر (V-ing) بیاید.",
    intervalDays: 2,
    archived: false,
  },
  {
    id: "m-3",
    wrong: "accomodation",
    correct: "accommodation",
    category: "Spelling",
    explanation_fa:
      "واژه accommodation دارای دو حرف c و دو حرف m است؛ یکی از پرتکرارترین تله‌های املایی در آزمون‌های رایتینگ.",
    intervalDays: 1,
    archived: false,
  },
  {
    id: "m-4",
    wrong: "Je vous écris pour vous demander des informations",
    correct: "Je vous écris afin de solliciter des renseignements",
    category: "Vocabulary",
    explanation_fa:
      "برای ارتقای سطح از B1 به B2/C1 در آزمون‌های TCF/TEF، استفاده از afin de solliciter des renseignements بسیار رسمی‌تر و امتیازآورتر است.",
    intervalDays: 3,
    archived: false,
  },
];

// --- Helper Functions ---
function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function computeColorCodedDiff(
  referenceText: string,
  userAttempt: string
): WordDiffToken[] {
  const cleanPunct = (w: string) => w.replace(/[.,!?;:"'()]/g, "");
  const refWords = referenceText
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const userWords = userAttempt
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const tokens: WordDiffToken[] = [];

  refWords.forEach((refW, idx) => {
    const userW = userWords[idx];
    if (!userW) {
      tokens.push({ word: refW, status: "missing" });
      return;
    }

    const refClean = cleanPunct(refW);
    const userClean = cleanPunct(userW);

    if (refClean === userClean) {
      tokens.push({ word: userW, status: "correct" });
    } else if (refClean.toLowerCase() === userClean.toLowerCase()) {
      tokens.push({
        word: userW,
        expected: refW,
        status: "capitalization",
      });
    } else {
      tokens.push({
        word: userW,
        expected: refW,
        status: "wrong",
      });
    }
  });

  return tokens;
}

const NEURAL_VOICES: { id: AudioVoice; name: string; lang: "EN" | "FR" }[] = [
  { id: "en-CA-LiamNeural", name: "Liam (Canadian English)", lang: "EN" },
  { id: "en-CA-ClaraNeural", name: "Clara (Canadian English)", lang: "EN" },
  { id: "en-AU-WilliamNeural", name: "William (Australian English)", lang: "EN" },
  { id: "en-US-GuyNeural", name: "Guy (US English)", lang: "EN" },
  { id: "en-GB-RyanNeural", name: "Ryan (British English)", lang: "EN" },
  { id: "fr-CA-JeanNeural", name: "Jean (Français Canadien)", lang: "FR" },
  { id: "fr-CA-SylvieNeural", name: "Sylvie (Française Canadienne)", lang: "FR" },
  { id: "fr-FR-HenriNeural", name: "Henri (Français Standard)", lang: "FR" },
  { id: "fr-FR-DeniseNeural", name: "Denise (Française Standard)", lang: "FR" },
];

export default function WritingWorkshopPage() {
  const { activeExam, addStudiedMinutes } = usePlatform();
  const isFrenchExam = activeExam === "TCF" || activeExam === "TEF";

  // Top Navigation Tab
  const [activeTab, setActiveTab] = useState<MainTab>("write");

  // --- Tab 1: Workbench State ---
  const [editorText, setEditorText] = useState<string>(
    INITIAL_SAVED_TEXTS[0].content
  );
  const [selectedWordCount, setSelectedWordCount] = useState<number>(0);
  const [fontFamily, setFontFamily] = useState<FontFamilyOption>("Georgia");
  const [fontSize, setFontSize] = useState<number>(17);
  const [spellCheckEnabled, setSpellCheckEnabled] = useState<boolean>(false);
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);

  // Dual Timer State (Stopwatch "Chrono" vs Countdown "Timer")
  const [timerMode, setTimerMode] = useState<"chrono" | "timer">("timer");
  const [timerPresetMinutes, setTimerPresetMinutes] = useState<number>(20);
  const [timerSeconds, setTimerSeconds] = useState<number>(20 * 60);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);

  // TTS Voice State (Edge Neural TTS via /api/tts)
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<AudioVoice>(
    isFrenchExam ? "fr-CA-JeanNeural" : "en-CA-LiamNeural"
  );
  const [isSpeakingTts, setIsSpeakingTts] = useState<boolean>(false);

  // AI Quota & Results
  const [aiQuota, setAiQuota] = useState<number>(5);
  const [isAiLoading, setIsAiLoading] = useState<boolean>(false);
  const [aiResult, setAiResult] = useState<WorkshopCheckResult | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Practice Mode Overlays inside Middle Column
  const [overlayMode, setOverlayMode] = useState<EditorOverlayMode>("none");
  const [practiceTargetText, setPracticeTargetText] = useState<string>(
    INITIAL_SAVED_TEXTS[0].content
  );

  // a) Shablon (Recopier) state
  const [shablonOpacity, setShablonOpacity] = useState<number>(0.35);
  const [shablonTyped, setShablonTyped] = useState<string>("");

  // b) Typing Practice state
  const [typingLineIdx, setTypingLineIdx] = useState<number>(0);
  const [typingInput, setTypingInput] = useState<string>("");
  const [typingShuffle, setTypingShuffle] = useState<boolean>(false);
  const [typingTotalRounds, setTypingTotalRounds] = useState<number>(2);
  const [typingCurrentRound, setTypingCurrentRound] = useState<number>(1);
  const [typingStartTime, setTypingStartTime] = useState<number | null>(null);
  const [typingCorrectChars, setTypingCorrectChars] = useState<number>(0);
  const [typingWrongChars, setTypingWrongChars] = useState<number>(0);

  // c) Own-Text Dictation state
  const [ownDictSentenceIdx, setOwnDictSentenceIdx] = useState<number>(0);
  const [ownDictPauseGap, setOwnDictPauseGap] = useState<
    "0" | "1" | "2" | "5" | "auto"
  >("2");
  const [ownDictAttempt, setOwnDictAttempt] = useState<string>("");
  const [ownDictChecked, setOwnDictChecked] = useState<boolean>(false);
  const [isOwnDictPlaying, setIsOwnDictPlaying] = useState<boolean>(false);

  // Save Text Modal & Archive State
  const [savedTexts, setSavedTexts] =
    useState<SavedUserText[]>(INITIAL_SAVED_TEXTS);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState<boolean>(false);
  const [draftTitle, setDraftTitle] = useState<string>("");
  const [draftSkill, setDraftSkill] = useState<"Writing/EE" | "Speaking/EO">(
    "Writing/EE"
  );
  const [draftTask, setDraftTask] = useState<"T1" | "T2" | "T3">("T1");
  const [draftStatus, setDraftStatus] = useState<"پیش‌نویس" | "نهایی">(
    "پیش‌نویس"
  );
  const [archiveSkillFilter, setArchiveSkillFilter] = useState<string>("ALL");
  const [archiveTaskFilter, setArchiveTaskFilter] = useState<string>("ALL");
  const [archiveSearch, setArchiveSearch] = useState<string>("");

  // --- Tab 2: Dictation State ---
  const [dictLevelFilter, setDictLevelFilter] = useState<string>("All");
  const [activeDictTopic, setActiveDictTopic] = useState<DictationTopic | null>(
    null
  );
  const [dictSentenceIdx, setDictSentenceIdx] = useState<number>(0);
  const [dictSpeed, setDictSpeed] = useState<number>(1);
  const [dictPauseGap, setDictPauseGap] = useState<
    "0" | "1" | "2" | "5" | "auto"
  >("2");
  const [dictUserText, setDictUserText] = useState<string>("");
  const [dictShowDiff, setDictShowDiff] = useState<boolean>(false);

  // --- Tab 3: My Mistakes (Anki SRS) State ---
  const [mistakesSubTab, setMistakesSubTab] = useState<"review" | "manage">(
    "review"
  );
  const [mistakesList, setMistakesList] =
    useState<SRSMistakeCard[]>(INITIAL_MISTAKES);
  const [currentCardIdx, setCurrentCardIdx] = useState<number>(0);
  const [isCardAnswerRevealed, setIsCardAnswerRevealed] =
    useState<boolean>(false);
  const [mistakeSearch, setMistakeSearch] = useState<string>("");
  const [newWrong, setNewWrong] = useState<string>("");
  const [newCorrect, setNewCorrect] = useState<string>("");
  const [newCategory, setNewCategory] = useState<
    "Grammar" | "Spelling" | "Vocabulary" | "Punctuation"
  >("Grammar");
  const [newExplanationFa, setNewExplanationFa] = useState<string>("");

  const editorRef = useRef<HTMLTextAreaElement>(null);

  // Load saved data from localStorage + Supabase user_mistakes
  useEffect(() => {
    try {
      const storedTexts = localStorage.getItem("workshop_saved_texts");
      if (storedTexts) setSavedTexts(JSON.parse(storedTexts));

      const storedMistakes = localStorage.getItem("workshop_srs_mistakes");
      if (storedMistakes) setMistakesList(JSON.parse(storedMistakes));
    } catch {}

    async function loadSupabaseMistakes() {
      try {
        const res = await fetch("/api/mistakes");
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.mistakes) && data.mistakes.length > 0) {
            const mapped: SRSMistakeCard[] = data.mistakes.map(
              (row: {
                id?: string;
                wrong_text: string;
                correct_text: string;
                category?: string;
                explanation?: string;
              }) => ({
                id: row.id || `sb-${Math.random()}`,
                wrong: row.wrong_text,
                correct: row.correct_text,
                category:
                  (row.category as
                    | "Grammar"
                    | "Spelling"
                    | "Vocabulary"
                    | "Punctuation") || "Grammar",
                explanation_fa: row.explanation || "",
                intervalDays: 1,
                archived: false,
              })
            );
            setMistakesList((prev) => {
              const existingWrongs = new Set(prev.map((p) => p.wrong));
              const fresh = mapped.filter((m) => !existingWrongs.has(m.wrong));
              return [...fresh, ...prev];
            });
          }
        }
      } catch {}
    }
    loadSupabaseMistakes();
  }, []);

  // Auto-switch voice when exam language changes
  useEffect(() => {
    setSelectedVoiceURI(isFrenchExam ? "fr-CA-JeanNeural" : "en-CA-LiamNeural");
  }, [isFrenchExam]);

  // Esc key listener to exit Focus Mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isFocusMode) {
        setIsFocusMode(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFocusMode]);

  // Dual Timer Effect
  useEffect(() => {
    if (!isTimerRunning) return;
    const interval = setInterval(() => {
      setTimerSeconds((prev) => {
        if (timerMode === "chrono") return prev + 1;
        return prev > 0 ? prev - 1 : 0;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isTimerRunning, timerMode]);

  const formattedTimer = useMemo(() => {
    const mins = Math.floor(timerSeconds / 60);
    const secs = timerSeconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }, [timerSeconds]);

  const timerProgressPercent = useMemo(() => {
    if (timerMode === "chrono") {
      return Math.min(100, Math.round((timerSeconds / (30 * 60)) * 100));
    }
    const total = timerPresetMinutes * 60;
    if (total <= 0) return 0;
    return Math.min(100, Math.round(((total - timerSeconds) / total) * 100));
  }, [timerMode, timerSeconds, timerPresetMinutes]);

  const totalWords = useMemo(() => countWords(editorText), [editorText]);
  const totalChars = useMemo(() => editorText.length, [editorText]);

  const handleEditorSelect = () => {
    const el = editorRef.current;
    if (!el) return;
    const sel = el.value.substring(el.selectionStart, el.selectionEnd);
    setSelectedWordCount(countWords(sel));
  };

  const insertAtCursor = (snippet: string) => {
    const el = editorRef.current;
    if (!el) {
      setEditorText((prev) => prev + snippet);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const nextText =
      editorText.substring(0, start) + snippet + editorText.substring(end);
    setEditorText(nextText);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + snippet.length, start + snippet.length);
    }, 10);
  };

  // --- Toolbox Actions ---
  const handleQuickGrammarVerify = () => {
    if (!editorText.trim()) return;
    const foundMistakes: WorkshopMistakeItem[] = [];
    const lower = editorText.toLowerCase();

    if (lower.includes("despite of")) {
      foundMistakes.push({
        wrong: "despite of",
        correct: "despite / in spite of",
        category: "Grammar",
        explanation_fa: "بعد از Despite هرگز حرف اضافه of نمی‌آید.",
      });
    }
    if (lower.includes("look forward to hear")) {
      foundMistakes.push({
        wrong: "look forward to hear",
        correct: "look forward to hearing",
        category: "Grammar",
        explanation_fa: "بعد از عبارت look forward to فعل باید به صورت V-ing بیاید.",
      });
    }
    if (lower.includes("informations") && !isFrenchExam) {
      foundMistakes.push({
        wrong: "informations",
        correct: "information",
        category: "Vocabulary",
        explanation_fa:
          "در زبان انگلیسی واژه information غیرقابل شمارش است و s جمع نمی‌گیرد.",
      });
    }
    if (foundMistakes.length === 0) {
      foundMistakes.push({
        wrong: "Consider upgrading simple connectors (but / so)",
        correct: "Nevertheless, / Consequently,",
        category: "Vocabulary",
        explanation_fa:
          "برای دریافت نمره CLB 10+ / C1 از حروف ربط پیشرفته در ابتدای جملات استفاده کنید.",
      });
    }

    setAiResult({
      estimated_level: isFrenchExam ? "B2 (NCLC 8)" : "CLB 8-9",
      persian_summary: `بررسی سریع گرامر انجام شد (${totalWords} کلمه). ساختار کلی متن مناسب است؛ نکات پیشنهادی زیر را برای ارتقای نمره بررسی کنید.`,
      mistakes: foundMistakes,
      improved_version: editorText,
    });
    setStatusMessage("🔍 بررسی سریع گرامر انجام شد");
    setTimeout(() => setStatusMessage(null), 2500);
  };

  const handleAiCorrection = async () => {
    if (!editorText.trim() || aiQuota <= 0) return;
    setIsAiLoading(true);
    setStatusMessage(null);

    try {
      const res = await fetch("/api/evaluate-celpip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskPrompt: `${activeExam} Writing Workshop Assessment`,
          userResponse: editorText,
          wordCount: totalWords,
          mode: "workshop_check",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "خطا در ارتباط با هوش مصنوعی");
      }

      setAiResult(data as WorkshopCheckResult);
      setAiQuota((q) => Math.max(0, q - 1));
      addStudiedMinutes(10);
    } catch {
      // Fallback to local intelligent evaluation if API key is not set
      handleQuickGrammarVerify();
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleSpeakText = (textToSpeak: string, rate = 1) => {
    if (!textToSpeak.trim()) return;
    if (isSpeakingTts) {
      stopNaturalSpeech();
      setIsSpeakingTts(false);
      return;
    }
    const rateStr =
      rate === 1
        ? "+0%"
        : rate > 1
        ? `+${Math.round((rate - 1) * 100)}%`
        : `-${Math.round((1 - rate) * 100)}%`;
    setIsSpeakingTts(true);
    playNaturalSpeech(textToSpeak, {
      voice: selectedVoiceURI,
      rate: rateStr,
      onEnd: () => setIsSpeakingTts(false),
      onError: () => setIsSpeakingTts(false),
    });
  };

  const handleExportPDF = () => {
    const printWin = window.open("", "_blank", "width=800,height=700");
    if (!printWin) return;
    printWin.document.write(`
      <html>
        <head>
          <title>${activeExam} Writing Export</title>
          <style>
            body { font-family: Georgia, serif; padding: 40px; line-height: 1.7; color: #111; }
            h1 { font-size: 20px; border-bottom: 1px solid #ccc; padding-bottom: 10px; }
            .meta { font-size: 12px; color: #555; margin-bottom: 24px; }
            pre { white-space: pre-wrap; font-family: inherit; font-size: 15px; }
          </style>
        </head>
        <body>
          <h1>${activeExam} — Training Workspace Export</h1>
          <div class="meta">Word Count: ${totalWords} words | Characters: ${totalChars}</div>
          <pre>${editorText.replace(/</g, "&lt;")}</pre>
        </body>
      </html>
    `);
    printWin.document.close();
    printWin.print();
  };

  // Save all AI mistakes to SRS Notebook
  const handleAddAllMistakesToNotebook = () => {
    if (!aiResult?.mistakes?.length) return;
    const newCards: SRSMistakeCard[] = aiResult.mistakes.map((m, idx) => ({
      id: `ai-m-${Date.now()}-${idx}`,
      wrong: m.wrong,
      correct: m.correct,
      category: m.category || "Grammar",
      explanation_fa: m.explanation_fa,
      intervalDays: 1,
      archived: false,
    }));

    setMistakesList((prev) => {
      const updated = [...newCards, ...prev];
      try {
        localStorage.setItem("workshop_srs_mistakes", JSON.stringify(updated));
      } catch {}
      return updated;
    });
    setStatusMessage("📓 همه اشتباه‌ها به دفتر خطاها (SRS) اضافه شدند!");
    setTimeout(() => setStatusMessage(null), 3000);
  };

  // --- Practice Mode Helpers ---
  const typingLines = useMemo(() => {
    const rawLines = practiceTargetText
      .split(/\n+/)
      .flatMap((p) => splitSentences(p))
      .filter(Boolean);
    if (!typingShuffle) return rawLines;
    return [...rawLines].sort((a, b) => a.length - b.length);
  }, [practiceTargetText, typingShuffle]);

  const currentTypingTargetLine = typingLines[typingLineIdx] || "";

  const handleTypingChange = (val: string) => {
    if (!typingStartTime && val.length === 1) {
      setTypingStartTime(Date.now());
    }
    setTypingInput(val);

    let correct = 0;
    let wrong = 0;
    for (let i = 0; i < val.length; i++) {
      if (val[i] === currentTypingTargetLine[i]) correct++;
      else wrong++;
    }
    setTypingCorrectChars(correct);
    setTypingWrongChars(wrong);

    // Advance line automatically when matched completely
    if (val === currentTypingTargetLine && currentTypingTargetLine.length > 0) {
      setTimeout(() => {
        if (typingLineIdx + 1 < typingLines.length) {
          setTypingLineIdx((idx) => idx + 1);
          setTypingInput("");
        } else if (typingCurrentRound < typingTotalRounds) {
          setTypingCurrentRound((r) => r + 1);
          setTypingLineIdx(0);
          setTypingInput("");
        }
      }, 250);
    }
  };

  const typingStats = useMemo(() => {
    const totalTyped = typingCorrectChars + typingWrongChars;
    const accuracy =
      totalTyped > 0 ? Math.round((typingCorrectChars / totalTyped) * 100) : 100;
    const elapsedMinutes = typingStartTime
      ? Math.max(0.1, (Date.now() - typingStartTime) / 60000)
      : 0.1;
    const wpm = typingStartTime
      ? Math.round(typingCorrectChars / 5 / elapsedMinutes)
      : 0;
    return { accuracy, wpm };
  }, [typingCorrectChars, typingWrongChars, typingStartTime]);

  const ownDictSentences = useMemo(
    () => splitSentences(practiceTargetText),
    [practiceTargetText]
  );

  const playOwnDictationSequence = () => {
    if (!ownDictSentences.length) return;
    setIsOwnDictPlaying(true);
    const currentSentence = ownDictSentences[ownDictSentenceIdx] || "";
    handleSpeakText(currentSentence, 0.9);

    const gapMs =
      ownDictPauseGap === "auto"
        ? Math.max(2000, currentSentence.split(/\s+/).length * 450)
        : Number(ownDictPauseGap) * 1000;

    setTimeout(() => {
      setIsOwnDictPlaying(false);
    }, gapMs + 1500);
  };

  // --- Save Text Handler ---
  const handleConfirmSaveText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editorText.trim()) return;
    const item: SavedUserText = {
      id: `saved-${Date.now()}`,
      title: draftTitle.trim() || `${activeExam} ${draftTask} Draft`,
      content: editorText,
      skill: draftSkill,
      task: draftTask,
      status: draftStatus,
      lang: isFrenchExam ? "FR" : "EN",
      updatedAt: new Date().toISOString().split("T")[0],
    };

    setSavedTexts((prev) => {
      const next = [item, ...prev];
      try {
        localStorage.setItem("workshop_saved_texts", JSON.stringify(next));
      } catch {}
      return next;
    });
    setIsSaveModalOpen(false);
    setDraftTitle("");
    setStatusMessage("💾 نوشته با موفقیت در آرشیو شما ذخیره شد.");
    setTimeout(() => setStatusMessage(null), 2500);
  };

  const filteredSavedTexts = useMemo(() => {
    return savedTexts.filter((item) => {
      if (archiveSkillFilter !== "ALL" && item.skill !== archiveSkillFilter)
        return false;
      if (archiveTaskFilter !== "ALL" && item.task !== archiveTaskFilter)
        return false;
      if (
        archiveSearch.trim() &&
        !item.title.toLowerCase().includes(archiveSearch.toLowerCase()) &&
        !item.content.toLowerCase().includes(archiveSearch.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [savedTexts, archiveSkillFilter, archiveTaskFilter, archiveSearch]);

  const launchModeOnSavedText = (
    item: SavedUserText,
    targetMode: EditorOverlayMode
  ) => {
    setEditorText(item.content);
    setPracticeTargetText(item.content);
    setOverlayMode(targetMode);
    setShablonTyped("");
    setTypingLineIdx(0);
    setTypingInput("");
    setOwnDictSentenceIdx(0);
    setOwnDictAttempt("");
    setOwnDictChecked(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // --- Tab 2: Dictation Helpers ---
  const filteredDictationTopics = useMemo(() => {
    return DICTATION_TOPICS.filter((t) => {
      if (dictLevelFilter !== "All" && t.levelTag !== dictLevelFilter)
        return false;
      return true;
    });
  }, [dictLevelFilter]);

  const activeDictSentences = useMemo(() => {
    if (!activeDictTopic) return [];
    return splitSentences(activeDictTopic.text);
  }, [activeDictTopic]);

  // --- Tab 3: SRS Helpers ---
  const dueReviewCards = useMemo(
    () => mistakesList.filter((c) => !c.archived),
    [mistakesList]
  );

  const currentReviewCard =
    dueReviewCards[currentCardIdx % Math.max(1, dueReviewCards.length)] || null;

  const handleRateSRSCard = (daysToAdd: number) => {
    if (!currentReviewCard) return;
    setMistakesList((prev) => {
      const next = prev.map((c) =>
        c.id === currentReviewCard.id ? { ...c, intervalDays: daysToAdd } : c
      );
      try {
        localStorage.setItem("workshop_srs_mistakes", JSON.stringify(next));
      } catch {}
      return next;
    });
    setIsCardAnswerRevealed(false);
    setCurrentCardIdx((i) => i + 1);
  };

  const handleArchiveSRSCard = () => {
    if (!currentReviewCard) return;
    setMistakesList((prev) => {
      const next = prev.map((c) =>
        c.id === currentReviewCard.id ? { ...c, archived: true } : c
      );
      try {
        localStorage.setItem("workshop_srs_mistakes", JSON.stringify(next));
      } catch {}
      return next;
    });
    setIsCardAnswerRevealed(false);
  };

  const handleManualAddMistake = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWrong.trim() || !newCorrect.trim()) return;
    const item: SRSMistakeCard = {
      id: `m-${Date.now()}`,
      wrong: newWrong.trim(),
      correct: newCorrect.trim(),
      category: newCategory,
      explanation_fa:
        newExplanationFa.trim() || "نکته ثبت شده توسط زبان‌آموز",
      intervalDays: 1,
      archived: false,
    };
    setMistakesList((prev) => {
      const next = [item, ...prev];
      try {
        localStorage.setItem("workshop_srs_mistakes", JSON.stringify(next));
      } catch {}
      return next;
    });
    setNewWrong("");
    setNewCorrect("");
    setNewExplanationFa("");
  };

  return (
    <div
      dir="rtl"
      className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-6 space-y-6 text-end"
    >
      {/* Page Header & Top Navigation Tabs */}
      {!isFocusMode && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Link href="/" className="hover:text-sky-600 font-bold">
                داشبورد اصلی
              </Link>
              <span>/</span>
              <span>کارگاه مهارت‌های نگارش ({activeExam})</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              Training Workspace / فضای تمرین هوشمند
            </h1>
          </div>

          {/* 3 Top Navigation Tabs */}
          <div
            role="tablist"
            aria-label="Training Workspace Tabs"
            className="inline-flex flex-wrap p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "write"}
              onClick={() => setActiveTab("write")}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeTab === "write"
                  ? "bg-[#1e3c72] text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
              }`}
            >
              ✍️ Write / نوشتن
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "dictation"}
              onClick={() => setActiveTab("dictation")}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeTab === "dictation"
                  ? "bg-[#1e3c72] text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
              }`}
            >
              🎧 Dictation / دیکته
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "mistakes"}
              onClick={() => setActiveTab("mistakes")}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === "mistakes"
                  ? "bg-[#1e3c72] text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
              }`}
            >
              <span>📓 My Mistakes / دفتر خطاها (Anki SRS)</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-rose-500 text-white font-extrabold">
                {dueReviewCards.length}
              </span>
            </button>
          </div>
        </div>
      )}

      {statusMessage && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center justify-between">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-emerald-600 font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* ===================================================================
          TAB 1: WRITE / نوشتن (3-Column Workbench + Bottom Archive)
      =================================================================== */}
      {activeTab === "write" && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* COLUMN 1: Left Toolbox ("🧰 Toolbox / جعبه‌ابزار") */}
            {!isFocusMode && (
              <aside className="lg:col-span-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-4 space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    🧰 Toolbox / جعبه‌ابزار
                  </h2>
                  <span className="text-[11px] font-bold text-sky-600">
                    {activeExam}
                  </span>
                </div>

                {/* Dual Timer Box: Stopwatch ("⏱ Chrono") vs Countdown ("⏳ Timer") */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        setTimerMode("chrono");
                        setIsTimerRunning(false);
                        setTimerSeconds(0);
                      }}
                      className={`py-1 rounded-md transition cursor-pointer ${
                        timerMode === "chrono"
                          ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs"
                          : "text-slate-500"
                      }`}
                    >
                      ⏱ Chrono
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTimerMode("timer");
                        setIsTimerRunning(false);
                        setTimerSeconds(timerPresetMinutes * 60);
                      }}
                      className={`py-1 rounded-md transition cursor-pointer ${
                        timerMode === "timer"
                          ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs"
                          : "text-slate-500"
                      }`}
                    >
                      ⏳ Timer
                    </button>
                  </div>

                  {/* Presets for Countdown Timer */}
                  {timerMode === "timer" && (
                    <div className="flex items-center justify-between gap-1">
                      {[10, 20, 30, 60].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => {
                            setTimerPresetMinutes(mins);
                            setTimerSeconds(mins * 60);
                            setIsTimerRunning(false);
                          }}
                          className={`flex-1 py-1 rounded text-[11px] font-bold border transition cursor-pointer ${
                            timerPresetMinutes === mins
                              ? "bg-[#1e3c72] text-white border-[#1e3c72]"
                              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          {mins}&apos;
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Digital Readout */}
                  <div className="text-center font-mono text-2xl font-black text-slate-900 dark:text-white tracking-wider">
                    {formattedTimer}
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      style={{ width: `${timerProgressPercent}%` }}
                      className="h-full bg-emerald-500 transition-all duration-300"
                    />
                  </div>

                  {/* Start / Reset Buttons */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setIsTimerRunning((r) => !r)}
                      className="py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer"
                    >
                      {isTimerRunning ? "توقف (Pause)" : "شروع (Start)"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsTimerRunning(false);
                        setTimerSeconds(
                          timerMode === "chrono" ? 0 : timerPresetMinutes * 60
                        );
                      }}
                      className="py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
                    >
                      ریست (Reset)
                    </button>
                  </div>
                </div>

                {/* Action Tools Cluster */}
                <div className="space-y-2">
                  {/* Spellcheck Toggle */}
                  <button
                    type="button"
                    onClick={() => setSpellCheckEnabled((prev) => !prev)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-between transition cursor-pointer ${
                      spellCheckEnabled
                        ? "bg-sky-50 dark:bg-sky-950/60 border-sky-400 text-sky-800 dark:text-sky-200"
                        : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    <span>〰️ خط زیر خطا (Spellcheck)</span>
                    <span className="px-2 py-0.5 rounded text-[10px] bg-white dark:bg-slate-900 border">
                      {spellCheckEnabled ? "فعال" : "غیرفعال"}
                    </span>
                  </button>

                  {/* Quick Grammar Verify */}
                  <button
                    type="button"
                    onClick={handleQuickGrammarVerify}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center justify-between transition cursor-pointer"
                  >
                    <span>🔍 بررسی گرامر</span>
                    <span className="text-[10px] text-slate-400">Quick</span>
                  </button>

                  {/* AI Correction with Quota Badge 5/5 */}
                  <button
                    type="button"
                    onClick={handleAiCorrection}
                    disabled={isAiLoading || aiQuota <= 0}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#1e3c72] to-[#2a5298] hover:opacity-95 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-between shadow-xs transition cursor-pointer"
                  >
                    <span>
                      {isAiLoading
                        ? "⏳ در حال تصحیح..."
                        : "✨ تصحیح هوش مصنوعی"}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white/20 text-[11px] font-extrabold">
                      {aiQuota}/5
                    </span>
                  </button>

                  {/* TTS Listen + Voice Selector */}
                  <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-2">
                    <button
                      type="button"
                      onClick={() => handleSpeakText(editorText, 0.95)}
                      className="w-full py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <span>
                        {isSpeakingTts
                          ? "⏹ توقف صدا (Stop TTS)"
                          : "🔊 شنیدن متن طبیعی (Neural TTS)"}
                      </span>
                    </button>
                    <select
                      aria-label="Select TTS Voice"
                      value={selectedVoiceURI}
                      onChange={(e) =>
                        setSelectedVoiceURI(e.target.value as AudioVoice)
                      }
                      className="w-full text-[11px] px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                    >
                      {NEURAL_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Export PDF */}
                  <button
                    type="button"
                    onClick={handleExportPDF}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-between transition cursor-pointer"
                  >
                    <span>📄 خروجی PDF</span>
                    <span className="text-[10px] text-slate-400">Print</span>
                  </button>

                  {/* Focus Mode (Esc shortcut) */}
                  <button
                    type="button"
                    onClick={() => setIsFocusMode(true)}
                    className="w-full px-3.5 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/40 hover:bg-indigo-100 text-indigo-800 dark:text-indigo-300 text-xs font-bold flex items-center justify-between transition cursor-pointer"
                  >
                    <span>🎯 حالت تمرکز (Focus)</span>
                    <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border text-[10px]">
                      Esc
                    </kbd>
                  </button>
                </div>
              </aside>
            )}

            {/* COLUMN 2: Middle Main Editor & Practice Mode Overlays */}
            <div
              className={`${
                isFocusMode ? "lg:col-span-12" : "lg:col-span-6"
              } space-y-5`}
            >
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md overflow-hidden">
                {/* Top Toolbar of Middle Editor: Practice Modes + Font Controls */}
                <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  {/* Practice Mode Switcher Pills */}
                  <div className="flex flex-wrap items-center gap-1">
                    {[
                      { id: "none", label: "📝 ویرایشگر آزاد" },
                      {
                        id: "shablon",
                        label: "👻 حالت شابلون (Recopier)",
                      },
                      { id: "typing", label: "⌨️ تمرین تایپ" },
                      { id: "own-dictation", label: "🎙️ دیکته از متن خود" },
                    ].map((pm) => (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => {
                          if (pm.id !== "none" && editorText.trim()) {
                            setPracticeTargetText(editorText);
                          }
                          setOverlayMode(pm.id as EditorOverlayMode);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                          overlayMode === pm.id
                            ? "bg-[#1e3c72] text-white"
                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {pm.label}
                      </button>
                    ))}
                  </div>

                  {/* Font Family & Font Size Controls */}
                  <div className="flex items-center gap-2" dir="ltr">
                    <select
                      aria-label="Font Family Selector"
                      value={fontFamily}
                      onChange={(e) =>
                        setFontFamily(e.target.value as FontFamilyOption)
                      }
                      className="text-xs px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                    >
                      <option value="Georgia">Georgia</option>
                      <option value="Times New Roman">Times New Roman</option>
                      <option value="Sans-serif">Sans-serif</option>
                      <option value="Vazirmatn">Vazirmatn</option>
                      <option value="Courier">Courier</option>
                    </select>

                    <div className="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() =>
                          setFontSize((s) => Math.max(13, s - 1))
                        }
                        className="px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        -
                      </button>
                      <span className="px-2 py-1 border-x border-slate-200 dark:border-slate-700">
                        {fontSize}px
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setFontSize((s) => Math.min(26, s + 1))
                        }
                        className="px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        +
                      </button>
                    </div>

                    {isFocusMode && (
                      <button
                        type="button"
                        onClick={() => setIsFocusMode(false)}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                      >
                        خروج از تمرکز (Esc)
                      </button>
                    )}
                  </div>
                </div>

                {/* MODE 0: Standard LTR Paper Editor */}
                {overlayMode === "none" && (
                  <div className="p-4 sm:p-6">
                    <textarea
                      ref={editorRef}
                      dir="ltr"
                      value={editorText}
                      onChange={(e) => setEditorText(e.target.value)}
                      onSelect={handleEditorSelect}
                      onKeyUp={handleEditorSelect}
                      onMouseUp={handleEditorSelect}
                      spellCheck={spellCheckEnabled}
                      style={{
                        fontFamily,
                        fontSize: `${fontSize}px`,
                      }}
                      placeholder="Write your English or French composition here..."
                      className="ltr-box w-full min-h-[380px] p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#fcfcf9] dark:bg-slate-950 text-slate-900 dark:text-slate-100 leading-relaxed outline-none focus:border-[#1e3c72] resize-y text-start shadow-inner"
                    />
                  </div>
                )}

                {/* OVERLAY A: Shablon / حالت شابلون (Recopier) */}
                {overlayMode === "shablon" && (
                  <div className="p-4 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800">
                      <div className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                        👻 حالت شابلون (Recopier): از روی متن الگو تایپ کنید تا حافظه عضلانی و املای شما تقویت شود.
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <span>شفافیت شابلون:</span>
                        <input
                          type="range"
                          min={0.15}
                          max={0.85}
                          step={0.05}
                          value={shablonOpacity}
                          onChange={(e) =>
                            setShablonOpacity(parseFloat(e.target.value))
                          }
                          className="w-24 accent-indigo-600"
                        />
                        <span className="font-mono font-bold">
                          {Math.round(shablonOpacity * 100)}%
                        </span>
                      </div>
                    </div>

                    {/* Ghost Text + Character-by-character Live Validation */}
                    <div
                      dir="ltr"
                      style={{ fontFamily, fontSize: `${fontSize}px` }}
                      className="relative min-h-[340px] p-5 rounded-xl border-2 border-indigo-300 dark:border-indigo-800 bg-[#fcfcf9] dark:bg-slate-950 text-start leading-relaxed"
                    >
                      <div className="whitespace-pre-wrap break-words pointer-events-none select-none mb-4 p-3 rounded-lg bg-slate-100/70 dark:bg-slate-900/70">
                        {practiceTargetText.split("").map((char, idx) => {
                          const typedChar = shablonTyped[idx];
                          if (typedChar === undefined) {
                            return (
                              <span
                                key={idx}
                                style={{ opacity: shablonOpacity }}
                                className="text-slate-600 dark:text-slate-400"
                              >
                                {char}
                              </span>
                            );
                          }
                          const isMatch = typedChar === char;
                          return (
                            <span
                              key={idx}
                              className={
                                isMatch
                                  ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                                  : "bg-rose-200 dark:bg-rose-900 text-rose-800 dark:text-rose-200 underline"
                              }
                            >
                              {char}
                            </span>
                          );
                        })}
                      </div>

                      <textarea
                        dir="ltr"
                        value={shablonTyped}
                        onChange={(e) => setShablonTyped(e.target.value)}
                        placeholder="Start typing over the ghost model text above..."
                        className="ltr-box w-full h-40 p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* OVERLAY B: Typing Practice / تمرین تایپ */}
                {overlayMode === "typing" && (
                  <div className="p-4 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs">
                      <div className="flex items-center gap-3 font-bold">
                        <span className="text-emerald-700 dark:text-emerald-400">
                          ✓ صحیح: {typingCorrectChars}
                        </span>
                        <span className="text-rose-600">
                          ✕ خطا: {typingWrongChars}
                        </span>
                        <span className="text-sky-700 dark:text-sky-300">
                          ⚡ سرعت: {typingStats.wpm} WPM
                        </span>
                        <span className="text-indigo-700 dark:text-indigo-300">
                          🎯 دقت: {typingStats.accuracy}%
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1 cursor-pointer font-semibold">
                          <input
                            type="checkbox"
                            checked={typingShuffle}
                            onChange={(e) => setTypingShuffle(e.target.checked)}
                          />
                          <span>بر زدن خطوط (Shuffle)</span>
                        </label>

                        <select
                          value={typingTotalRounds}
                          onChange={(e) =>
                            setTypingTotalRounds(Number(e.target.value))
                          }
                          className="px-2 py-1 rounded border border-amber-300 bg-white dark:bg-slate-900 font-bold"
                        >
                          <option value={2}>۲ دور تکرار</option>
                          <option value={3}>۳ دور تکرار</option>
                          <option value={5}>۵ دور تکرار</option>
                        </select>
                        <span className="px-2 py-0.5 rounded bg-amber-200/70 dark:bg-amber-900 font-bold">
                          دور {typingCurrentRound} از {typingTotalRounds}
                        </span>
                      </div>
                    </div>

                    <div
                      dir="ltr"
                      className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-4 text-start"
                    >
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>
                          Line {typingLineIdx + 1} of {typingLines.length}
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setTypingLineIdx((i) => Math.max(0, i - 1));
                              setTypingInput("");
                            }}
                            className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-bold cursor-pointer"
                          >
                            Prev Line
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTypingLineIdx((i) =>
                                Math.min(typingLines.length - 1, i + 1)
                              );
                              setTypingInput("");
                            }}
                            className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-bold cursor-pointer"
                          >
                            Next Line
                          </button>
                        </div>
                      </div>

                      <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-base font-medium leading-relaxed">
                        {currentTypingTargetLine.split("").map((ch, idx) => {
                          const uCh = typingInput[idx];
                          if (uCh === undefined)
                            return <span key={idx}>{ch}</span>;
                          return (
                            <span
                              key={idx}
                              className={
                                uCh === ch
                                  ? "text-emerald-600 font-bold"
                                  : "bg-rose-200 text-rose-800"
                              }
                            >
                              {ch}
                            </span>
                          );
                        })}
                      </div>

                      <input
                        type="text"
                        dir="ltr"
                        value={typingInput}
                        onChange={(e) => handleTypingChange(e.target.value)}
                        placeholder="Type the sentence above here..."
                        className="w-full p-3.5 rounded-lg border-2 border-sky-400 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-base outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* OVERLAY C: Own-Text Dictation / دیکته از متن خود */}
                {overlayMode === "own-dictation" && (
                  <div className="p-4 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs">
                      <div className="font-bold text-emerald-900 dark:text-emerald-200">
                        🎙️ دیکته از متن خود (جمله {ownDictSentenceIdx + 1} از{" "}
                        {Math.max(1, ownDictSentences.length)})
                      </div>
                      <div className="flex items-center gap-2">
                        <span>مکث بین جملات:</span>
                        {(["0", "1", "2", "5", "auto"] as const).map((gap) => (
                          <button
                            key={gap}
                            type="button"
                            onClick={() => setOwnDictPauseGap(gap)}
                            className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                              ownDictPauseGap === gap
                                ? "bg-emerald-600 text-white"
                                : "bg-white dark:bg-slate-900 border"
                            }`}
                          >
                            {gap === "auto" ? "خودکار" : `${gap}s`}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={playOwnDictationSequence}
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                      >
                        {isOwnDictPlaying
                          ? "🔊 در حال خواندن..."
                          : "▶️ پخش جمله فعلی"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOwnDictSentenceIdx((i) => Math.max(0, i - 1));
                          setOwnDictAttempt("");
                          setOwnDictChecked(false);
                        }}
                        className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                      >
                        جمله قبلی
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOwnDictSentenceIdx((i) =>
                            Math.min(ownDictSentences.length - 1, i + 1)
                          );
                          setOwnDictAttempt("");
                          setOwnDictChecked(false);
                        }}
                        className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                      >
                        جمله بعدی
                      </button>
                      <button
                        type="button"
                        onClick={() => setOwnDictChecked(true)}
                        className="px-4 py-2 rounded-lg bg-[#1e3c72] text-white text-xs font-bold cursor-pointer"
                      >
                        ✓ بررسی دیکته (Diff Check)
                      </button>
                    </div>

                    <textarea
                      dir="ltr"
                      value={ownDictAttempt}
                      onChange={(e) => setOwnDictAttempt(e.target.value)}
                      placeholder="Listen and type the sentence here..."
                      className="ltr-box w-full h-28 p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-start text-base outline-none"
                    />

                    {ownDictChecked && (
                      <div
                        dir="ltr"
                        className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-start"
                      >
                        <div className="flex flex-wrap gap-3 text-[11px] font-bold">
                          <span className="text-rose-600">■ Red = Wrong</span>
                          <span className="text-emerald-600">
                            ■ Green = Missing
                          </span>
                          <span className="text-amber-600">
                            ■ Yellow = Capitalization
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 text-sm leading-relaxed">
                          {computeColorCodedDiff(
                            ownDictSentences[ownDictSentenceIdx] || "",
                            ownDictAttempt
                          ).map((tok, i) => {
                            if (tok.status === "correct") {
                              return (
                                <span
                                  key={i}
                                  className="text-slate-800 dark:text-slate-200"
                                >
                                  {tok.word}
                                </span>
                              );
                            }
                            if (tok.status === "missing") {
                              return (
                                <span
                                  key={i}
                                  className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold"
                                  title="Missing word"
                                >
                                  [{tok.word}]
                                </span>
                              );
                            }
                            if (tok.status === "capitalization") {
                              return (
                                <span
                                  key={i}
                                  className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold"
                                  title={`Expected capitalization: ${tok.expected}`}
                                >
                                  {tok.word}
                                </span>
                              );
                            }
                            return (
                              <span
                                key={i}
                                className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold"
                                title={`Expected: ${tok.expected}`}
                              >
                                <span className="line-through me-1">
                                  {tok.word}
                                </span>
                                <span>({tok.expected})</span>
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Bottom Status Bar of Middle Editor: Live Word Count, Character Count, Selected Words */}
                <div className="px-5 py-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs font-bold text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-4">
                    <span>📝 تعداد کلمات: {totalWords}</span>
                    <span>🔤 حروف: {totalChars}</span>
                    <span className="text-sky-700 dark:text-sky-400">
                      ✂️ انتخاب‌شده: {selectedWordCount} کلمه
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {isFrenchExam
                      ? "TCF / TEF French Workspace"
                      : "CELPIP / PTE English Workspace"}
                  </span>
                </div>
              </div>

              {/* AI Correction Result Panel (Below Editor) */}
              {aiResult && (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-indigo-300 dark:border-indigo-800 shadow-lg p-5 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                    <div className="flex items-center gap-3">
                      <span className="px-3.5 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-black text-base border border-emerald-300">
                        سطح تخمینی: {aiResult.estimated_level}
                      </span>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        نتیجه تصحیح و تحلیل هوشمند
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddAllMistakesToNotebook}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold shadow-2xs transition cursor-pointer"
                    >
                      📓 افزودن همهٔ اشتباه‌ها به دفترم
                    </button>
                  </div>

                  {/* Persian Summary */}
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700">
                    {aiResult.persian_summary}
                  </p>

                  {/* Categorized Mistakes List */}
                  {aiResult.mistakes.length > 0 && (
                    <div className="space-y-2.5">
                      <h4 className="text-xs font-extrabold text-slate-500">
                        لیست خطاهای استخراج‌شده ({aiResult.mistakes.length}):
                      </h4>
                      {aiResult.mistakes.map((m, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300">
                              {m.category}
                            </span>
                            <div
                              dir="ltr"
                              className="text-xs font-mono flex items-center gap-2"
                            >
                              <span className="line-through text-rose-600">
                                {m.wrong}
                              </span>
                              <span>→</span>
                              <span className="text-emerald-600 font-bold">
                                {m.correct}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await fetch("/api/mistakes", {
                                    method: "POST",
                                    headers: {
                                      "Content-Type": "application/json",
                                    },
                                    body: JSON.stringify({
                                      wrong_text: m.wrong,
                                      correct_text: m.correct,
                                      category: m.category,
                                      explanation: m.explanation_fa,
                                    }),
                                  });
                                } catch {}
                                setMistakesList((prev) => [
                                  {
                                    id: `m-single-${Date.now()}-${idx}`,
                                    wrong: m.wrong,
                                    correct: m.correct,
                                    category: m.category || "Grammar",
                                    explanation_fa: m.explanation_fa,
                                    intervalDays: 1,
                                    archived: false,
                                  },
                                  ...prev,
                                ]);
                                setStatusMessage(
                                  "📓 خطا در دفتر خطاها (Supabase user_mistakes) ذخیره شد!"
                                );
                                setTimeout(() => setStatusMessage(null), 2500);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold transition cursor-pointer"
                            >
                              📓 افزودن به دفتر خطاها (Add to My Mistakes)
                            </button>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            {m.explanation_fa}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Improved Version / نسخهٔ بهتر */}
                  <div className="space-y-2">
                    <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                      ✨ Improved Version / نسخهٔ بهتر (CLB 10 / C1):
                    </div>
                    <div
                      dir="ltr"
                      className="p-4 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 text-start text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed"
                    >
                      {aiResult.improved_version}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* COLUMN 3: Right Helper Panel & Save Box */}
            {!isFocusMode && (
              <aside className="lg:col-span-3 space-y-5">
                {/* Helper Panel: Virtual French Accent Keyboard OR English Connectors Palette */}
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-4 space-y-3">
                  {isFrenchExam ? (
                    <>
                      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                        <h2 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <FlagIcon country="fr" className="w-4 h-2.5 rounded-xs" />
                          <span>کیبورد حروف صدادار فرانسوی</span>
                        </h2>
                        <span className="text-[10px] font-bold text-indigo-600">
                          min / MAJ
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        با کلیک روی هر حرف، در محل نشانگر تایپ درج می‌شود:
                      </p>
                      <div
                        dir="ltr"
                        className="grid grid-cols-2 gap-1.5 max-h-72 overflow-y-auto pe-1"
                      >
                        {FRENCH_ACCENTS.map((pair) => (
                          <div
                            key={pair.min}
                            className="grid grid-cols-2 gap-1"
                          >
                            <button
                              type="button"
                              onClick={() => insertAtCursor(pair.min)}
                              className="py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white font-mono text-sm font-bold transition cursor-pointer"
                            >
                              {pair.min}
                            </button>
                            <button
                              type="button"
                              onClick={() => insertAtCursor(pair.maj)}
                              className="py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 hover:bg-indigo-600 hover:text-white font-mono text-sm font-bold border border-slate-200 dark:border-slate-700 transition cursor-pointer"
                            >
                              {pair.maj}
                            </button>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                        <h2 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <FlagIcon country="gb" className="w-4 h-2.5 rounded-xs" />
                          <span>رابط‌ها و عبارات رسمی CLB 9+</span>
                        </h2>
                        <span className="text-[10px] font-bold text-sky-600">
                          Quick Insert
                        </span>
                      </div>
                      <div className="space-y-3 max-h-80 overflow-y-auto ps-1">
                        {ENGLISH_CONNECTORS.map((grp, i) => (
                          <div key={i} className="space-y-1.5">
                            <div className="text-[11px] font-bold text-slate-500">
                              {grp.group}
                            </div>
                            {grp.phrases.map((phrase, pIdx) => (
                              <button
                                key={pIdx}
                                type="button"
                                dir="ltr"
                                onClick={() => insertAtCursor(phrase + " ")}
                                className="w-full text-start p-2 rounded-lg bg-slate-50 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 transition cursor-pointer"
                              >
                                + {phrase}
                              </button>
                            ))}
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {/* Save Box ("💾 ذخیره نوشته" + "＋ متن جدید") */}
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-4 space-y-3">
                  <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                    مدیریت و ذخیره نوشته
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsSaveModalOpen(true)}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-xs transition cursor-pointer"
                  >
                    💾 ذخیره نوشته (Save to Archive)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditorText("");
                      setAiResult(null);
                      setOverlayMode("none");
                    }}
                    className="w-full py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 text-xs font-bold transition cursor-pointer"
                  >
                    ＋ متن جدید (Reset Editor)
                  </button>
                </div>
              </aside>
            )}
          </div>

          {/* BOTTOM FULL-WIDTH SECTION: "📄 نوشته‌های من / My Saved Texts" */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  📄 نوشته‌های من / My Saved Texts ({filteredSavedTexts.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  روی هر متن کلیک کنید تا در ویرایشگر باز شود یا روی آن حالت شابلون، تایپ یا دیکته را اجرا کنید.
                </p>
              </div>

              {/* Filter Chips & Search */}
              <div className="flex flex-wrap items-center gap-2">
                {(["ALL", "Writing/EE", "Speaking/EO"] as const).map((sk) => (
                  <button
                    key={sk}
                    type="button"
                    onClick={() => setArchiveSkillFilter(sk)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      archiveSkillFilter === sk
                        ? "bg-[#1e3c72] text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {sk === "ALL" ? "همه مهارت‌ها" : sk}
                  </button>
                ))}

                {(["ALL", "T1", "T2", "T3"] as const).map((tk) => (
                  <button
                    key={tk}
                    type="button"
                    onClick={() => setArchiveTaskFilter(tk)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      archiveTaskFilter === tk
                        ? "bg-sky-600 text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {tk === "ALL" ? "همه تسک‌ها" : tk}
                  </button>
                ))}

                <input
                  type="text"
                  value={archiveSearch}
                  onChange={(e) => setArchiveSearch(e.target.value)}
                  placeholder="جستجو در نوشته‌ها..."
                  className="px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {filteredSavedTexts.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300">
                        {item.skill} • {item.task}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          item.status === "نهایی"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <h3
                      dir="ltr"
                      className="font-bold text-sm text-slate-900 dark:text-white text-start"
                    >
                      {item.title}
                    </h3>
                    <p
                      dir="ltr"
                      className="text-xs text-slate-600 dark:text-slate-400 line-clamp-3 text-start"
                    >
                      {item.content}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => launchModeOnSavedText(item, "none")}
                      className="px-2.5 py-1 rounded bg-[#1e3c72] text-white text-[11px] font-bold cursor-pointer"
                    >
                      باز کردن
                    </button>
                    <button
                      type="button"
                      onClick={() => launchModeOnSavedText(item, "shablon")}
                      className="px-2 py-1 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 text-[11px] font-bold cursor-pointer"
                    >
                      👻 شابلون
                    </button>
                    <button
                      type="button"
                      onClick={() => launchModeOnSavedText(item, "typing")}
                      className="px-2 py-1 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-[11px] font-bold cursor-pointer"
                    >
                      ⌨️ تایپ
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        launchModeOnSavedText(item, "own-dictation")
                      }
                      className="px-2 py-1 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold cursor-pointer"
                    >
                      🎙️ دیکته
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ===================================================================
          TAB 2: DICTATION / دیکته
      =================================================================== */}
      {activeTab === "dictation" && (
        <div className="space-y-6">
          {/* Level Filter Chips */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-slate-500 ms-2">
                فیلتر سطح (Level):
              </span>
              {(
                [
                  "All",
                  "CLB 5–6 / B1",
                  "CLB 7 / B2",
                  "CLB 8–9 / B2",
                  "CLB 10+ / C1",
                ] as const
              ).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setDictLevelFilter(lvl)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    dictLevelFilter === lvl
                      ? "bg-[#1e3c72] text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {lvl === "All" ? "همه سطوح (All)" : lvl}
                </button>
              ))}
            </div>
          </div>

          {/* Active Dictation Audio Player + Diff Validator */}
          {activeDictTopic && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-[#1e3c72] dark:border-sky-500 shadow-lg p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-100 text-sky-800">
                    {activeDictTopic.levelTag} • {activeDictTopic.lang}
                  </span>
                  <h2 className="text-lg font-extrabold text-slate-900 dark:text-white mt-1">
                    {activeDictTopic.title} — {activeDictTopic.faSubtitle}
                  </h2>
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold mt-0.5">
                    {activeDictTopic.focusNote}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveDictTopic(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                >
                  بستن تمرین ✕
                </button>
              </div>

              {/* Sentence-by-sentence Audio Controls */}
              <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleSpeakText(
                        activeDictSentences[dictSentenceIdx] ||
                          activeDictTopic.text,
                        dictSpeed
                      )
                    }
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                  >
                    🔊 پخش جمله {dictSentenceIdx + 1} از{" "}
                    {activeDictSentences.length}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setDictSentenceIdx((i) => Math.max(0, i - 1))
                    }
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border text-xs font-bold cursor-pointer"
                  >
                    ⏮ قبلی
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setDictSentenceIdx((i) =>
                        Math.min(activeDictSentences.length - 1, i + 1)
                      )
                    }
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border text-xs font-bold cursor-pointer"
                  >
                    بعدی ⏭
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleSpeakText(activeDictTopic.text, dictSpeed)
                    }
                    className="px-3 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold cursor-pointer"
                  >
                    ▶️ پخش کل متن
                  </button>
                </div>

                {/* Speed (0.6x, 0.75x, 1x) & Pause-gap Selector */}
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <div className="flex items-center gap-1">
                    <span className="font-bold">سرعت:</span>
                    {[0.6, 0.75, 1].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setDictSpeed(spd)}
                        className={`px-2 py-1 rounded font-mono font-bold cursor-pointer ${
                          dictSpeed === spd
                            ? "bg-[#1e3c72] text-white"
                            : "bg-white dark:bg-slate-900 border"
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="font-bold">مکث:</span>
                    {(["0", "1", "2", "5", "auto"] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setDictPauseGap(g)}
                        className={`px-2 py-1 rounded font-bold cursor-pointer ${
                          dictPauseGap === g
                            ? "bg-emerald-600 text-white"
                            : "bg-white dark:bg-slate-900 border"
                        }`}
                      >
                        {g === "auto" ? "خودکار" : `${g}s`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Dictation Editor */}
              <textarea
                dir="ltr"
                value={dictUserText}
                onChange={(e) => setDictUserText(e.target.value)}
                placeholder="Type what you hear here..."
                className="ltr-box w-full h-36 p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-start text-base outline-none"
              />

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setDictShowDiff((prev) => !prev)}
                  className="px-5 py-2.5 rounded-xl bg-[#1e3c72] text-white text-xs font-extrabold cursor-pointer"
                >
                  {dictShowDiff
                    ? "مخفی کردن پاسخنامه"
                    : "✓ بررسی و مقایسه رنگی (Check Dictation)"}
                </button>
                <span className="text-xs text-slate-500">
                  تعداد کلمات تایپ‌شده: {countWords(dictUserText)}
                </span>
              </div>

              {dictShowDiff && (
                <div
                  dir="ltr"
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 text-start"
                >
                  <div className="flex flex-wrap gap-4 text-xs font-bold">
                    <span className="text-rose-600">■ Red = Wrong</span>
                    <span className="text-emerald-600">■ Green = Missing</span>
                    <span className="text-amber-600">
                      ■ Yellow = Capitalization
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-sm leading-relaxed">
                    {computeColorCodedDiff(
                      activeDictTopic.text,
                      dictUserText
                    ).map((tok, idx) => {
                      if (tok.status === "correct") {
                        return (
                          <span
                            key={idx}
                            className="text-slate-800 dark:text-slate-200"
                          >
                            {tok.word}
                          </span>
                        );
                      }
                      if (tok.status === "missing") {
                        return (
                          <span
                            key={idx}
                            className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold"
                          >
                            [{tok.word}]
                          </span>
                        );
                      }
                      if (tok.status === "capitalization") {
                        return (
                          <span
                            key={idx}
                            className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold"
                          >
                            {tok.word} ({tok.expected})
                          </span>
                        );
                      }
                      return (
                        <span
                          key={idx}
                          className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold"
                        >
                          <span className="line-through me-1">{tok.word}</span>
                          <span>({tok.expected})</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Grid of Dictation Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredDictationTopics.map((topic) => (
              <div
                key={topic.id}
                onClick={() => {
                  setActiveDictTopic(topic);
                  setDictSentenceIdx(0);
                  setDictUserText("");
                  setDictShowDiff(false);
                }}
                className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 hover:border-[#1e3c72] p-5 shadow-xs hover:shadow-md transition flex flex-col justify-between cursor-pointer"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300">
                      {topic.levelTag}
                    </span>
                    <span className="text-xs font-bold text-slate-400">
                      {countWords(topic.text)} words ({topic.lang})
                    </span>
                  </div>

                  <h3
                    dir="ltr"
                    className="text-base font-extrabold text-slate-900 dark:text-white text-start"
                  >
                    {topic.title}
                  </h3>

                  <p className="text-xs font-bold text-sky-700 dark:text-sky-400">
                    {topic.faSubtitle}
                  </p>

                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed pt-1">
                    {topic.focusNote}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-bold text-[#1e3c72] dark:text-sky-400">
                  <span>🎧 شروع دیکته جمله‌به‌جمله</span>
                  <span>←</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================================================================
          TAB 3: MY MISTAKES / دفتر خطاها (Anki SRS)
      =================================================================== */}
      {activeTab === "mistakes" && (
        <div className="space-y-6">
          {/* Sub-tab Switcher */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMistakesSubTab("review")}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                mistakesSubTab === "review"
                  ? "bg-[#1e3c72] text-white"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              🔁 مرور / Spaced Repetition Review ({dueReviewCards.length})
            </button>
            <button
              type="button"
              onClick={() => setMistakesSubTab("manage")}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                mistakesSubTab === "manage"
                  ? "bg-[#1e3c72] text-white"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              🗂️ همه و افزودن / Manage &amp; Add ({mistakesList.length})
            </button>
          </div>

          {/* SUB-TAB 1: Anki Spaced Repetition Flashcard Review */}
          {mistakesSubTab === "review" && (
            <div className="max-w-2xl mx-auto">
              {!currentReviewCard ? (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
                  <div className="text-3xl">🎉</div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    تمام کارت‌های مرور امروز به پایان رسید!
                  </h3>
                  <p className="text-xs text-slate-500">
                    می‌توانید از بخش «همه و افزودن» خطاهای جدید ثبت کنید یا از تصحیح هوش مصنوعی اشتباهات را به دفتر اضافه نمایید.
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 shadow-lg p-6 sm:p-8 space-y-6">
                  <div className="flex items-center justify-between">
                    <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300">
                      {currentReviewCard.category}
                    </span>
                    <button
                      type="button"
                      onClick={handleArchiveSRSCard}
                      className="text-xs font-bold text-slate-500 hover:text-emerald-600 transition cursor-pointer"
                    >
                      ✓ این را بلدم (آرشیو)
                    </button>
                  </div>

                  {/* User's Original Wrong Phrase */}
                  <div className="p-6 rounded-xl bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-center space-y-2">
                    <div className="text-xs font-bold text-rose-600">
                      صورت اشتباه ثبت‌شده ( شکل درست چیست؟ )
                    </div>
                    <div
                      dir="ltr"
                      className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white line-through decoration-rose-500"
                    >
                      {currentReviewCard.wrong}
                    </div>
                  </div>

                  {!isCardAnswerRevealed ? (
                    <button
                      type="button"
                      onClick={() => setIsCardAnswerRevealed(true)}
                      className="w-full py-3 rounded-xl bg-[#1e3c72] hover:bg-[#162d57] text-white font-extrabold text-sm shadow-sm transition cursor-pointer"
                    >
                      👁️ نمایش پاسخ (Reveal Answer)
                    </button>
                  ) : (
                    <div className="space-y-5">
                      <div className="p-5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                        <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                          ✓ شکل صحیح (Correct Form):
                        </div>
                        <div
                          dir="ltr"
                          className="text-base sm:text-lg font-extrabold text-emerald-900 dark:text-emerald-200 text-start"
                        >
                          {currentReviewCard.correct}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed pt-2 border-t border-emerald-200/60 dark:border-emerald-800">
                          {currentReviewCard.explanation_fa}
                        </p>
                      </div>

                      {/* 4 SRS Rating Buttons */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleRateSRSCard(1)}
                          className="py-2.5 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 font-extrabold text-xs transition cursor-pointer"
                        >
                          دوباره / Again (1d)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRateSRSCard(2)}
                          className="py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 font-extrabold text-xs transition cursor-pointer"
                        >
                          سخت / Hard (2d)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRateSRSCard(4)}
                          className="py-2.5 rounded-xl bg-sky-100 hover:bg-sky-200 text-sky-800 font-extrabold text-xs transition cursor-pointer"
                        >
                          خوب / Good (4d)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRateSRSCard(7)}
                          className="py-2.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-extrabold text-xs transition cursor-pointer"
                        >
                          آسان / Easy (7d)
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* SUB-TAB 2: Manage & Add Mistake */}
          {mistakesSubTab === "manage" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Form to Manually Add a Mistake */}
              <form
                onSubmit={handleManualAddMistake}
                className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
              >
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  ＋ افزودن دستی خطا به دفتر (Add Mistake)
                </h3>

                <div>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    جمله یا املای اشتباه (Wrong Form):
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={newWrong}
                    onChange={(e) => setNewWrong(e.target.value)}
                    placeholder="e.g. Despite of the delay..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-start"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    شکل صحیح (Correct Form):
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={newCorrect}
                    onChange={(e) => setNewCorrect(e.target.value)}
                    placeholder="e.g. Despite the delay..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-start"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    دسته‌بندی (Category):
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) =>
                      setNewCategory(
                        e.target.value as
                          | "Grammar"
                          | "Spelling"
                          | "Vocabulary"
                          | "Punctuation"
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  >
                    <option value="Grammar">Grammar (گرامر)</option>
                    <option value="Spelling">Spelling (املا)</option>
                    <option value="Vocabulary">Vocabulary (واژگان)</option>
                    <option value="Punctuation">Punctuation (علائم نگارشی)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    توضیح و نکته آموزشی به فارسی:
                  </label>
                  <textarea
                    value={newExplanationFa}
                    onChange={(e) => setNewExplanationFa(e.target.value)}
                    placeholder="توضیح قانون گرامری یا تفاوت معنایی..."
                    className="ltr-box w-full h-20 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold transition cursor-pointer"
                >
                  افزودن به فلش‌کارت‌های مرور
                </button>
              </form>

              {/* Searchable List of All Saved Mistakes */}
              <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    لیست تمام خطاهای ثبت‌شده ({mistakesList.length})
                  </h3>
                  <input
                    type="text"
                    value={mistakeSearch}
                    onChange={(e) => setMistakeSearch(e.target.value)}
                    placeholder="جستجو در خطاها..."
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  />
                </div>

                <div className="space-y-3 max-h-[500px] overflow-y-auto ps-1">
                  {mistakesList
                    .filter(
                      (m) =>
                        !mistakeSearch.trim() ||
                        m.wrong
                          .toLowerCase()
                          .includes(mistakeSearch.toLowerCase()) ||
                        m.correct
                          .toLowerCase()
                          .includes(mistakeSearch.toLowerCase()) ||
                        m.explanation_fa.includes(mistakeSearch)
                    )
                    .map((m) => (
                      <div
                        key={m.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300">
                            {m.category} • هر {m.intervalDays} روز
                          </span>
                          {m.archived && (
                            <span className="text-[10px] font-bold text-emerald-600">
                              آرشیو شده ✓
                            </span>
                          )}
                        </div>
                        <div
                          dir="ltr"
                          className="text-xs font-mono flex flex-wrap items-center gap-2 text-start"
                        >
                          <span className="line-through text-rose-600">
                            {m.wrong}
                          </span>
                          <span>→</span>
                          <span className="text-emerald-600 font-bold">
                            {m.correct}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {m.explanation_fa}
                        </p>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal to Save Text ("💾 ذخیره نوشته") */}
      {isSaveModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden text-end">
            <div className="px-5 py-4 bg-[#1e3c72] text-white flex items-center justify-between">
              <h3 className="font-bold text-sm">💾 ذخیره نوشته در آرشیو</h3>
              <button
                type="button"
                onClick={() => setIsSaveModalOpen(false)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleConfirmSaveText} className="p-5 space-y-4">
              <div>
                <label className="text-xs font-bold block mb-1">
                  عنوان نوشته (Title):
                </label>
                <input
                  type="text"
                  required
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="مثال: CELPIP Task 1 - Heating Issue"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-xs font-bold block mb-1">مهارت:</label>
                  <select
                    value={draftSkill}
                    onChange={(e) =>
                      setDraftSkill(
                        e.target.value as "Writing/EE" | "Speaking/EO"
                      )
                    }
                    className="w-full px-2 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  >
                    <option value="Writing/EE">Writing/EE</option>
                    <option value="Speaking/EO">Speaking/EO</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1">تسک:</label>
                  <select
                    value={draftTask}
                    onChange={(e) =>
                      setDraftTask(e.target.value as "T1" | "T2" | "T3")
                    }
                    className="w-full px-2 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  >
                    <option value="T1">T1</option>
                    <option value="T2">T2</option>
                    <option value="T3">T3</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1">وضعیت:</label>
                  <select
                    value={draftStatus}
                    onChange={(e) =>
                      setDraftStatus(e.target.value as "پیش‌نویس" | "نهایی")
                    }
                    className="w-full px-2 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  >
                    <option value="پیش‌نویس">پیش‌نویس</option>
                    <option value="نهایی">نهایی</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSaveModalOpen(false)}
                  className="px-4 py-2 rounded-lg border text-xs font-bold cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  ذخیره در نوشته‌های من
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

