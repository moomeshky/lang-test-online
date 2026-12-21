"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePlatform, type ExamType } from "@/components/PlatformContext";
import { FlagIcon } from "@/components/FlagIcon";
import {
  getSetsBySkillAndExam,
  COMPREHENSION_SETS_BANK,
} from "@/lib/comprehensionQuestionsData";
import { getVisibleExamConfigs, isExamTypeVisible } from "@/lib/examConfig";

interface GenreGameItem {
  noun: string;
  gender: "le" | "la";
  faMeaning: string;
  suffixRuleFa: string;
}

const FRENCH_GENRE_GAME: GenreGameItem[] = [
  {
    noun: "gouvernement",
    gender: "le",
    faMeaning: "دولت",
    suffixRuleFa: "اسامی مختوم به پسوند -ment در زبان فرانسه مذکر (le) هستند.",
  },
  {
    noun: "répartition",
    gender: "la",
    faMeaning: "توزیع / تقسیم‌بندی",
    suffixRuleFa: "اسامی مختوم به پسوند -tion همیشه مونث (la) هستند.",
  },
  {
    noun: "apprentissage",
    gender: "le",
    faMeaning: "یادگیری",
    suffixRuleFa: "اسامی چندسیلابی مختوم به -age (به جز la page, la plage, l'image...) مذکر (le) هستند.",
  },
  {
    noun: "ouverture",
    gender: "la",
    faMeaning: "گشایش / بازگشایی",
    suffixRuleFa: "اسامی مختوم به پسوند -ure مونث (la) هستند.",
  },
  {
    noun: "bénévolat",
    gender: "le",
    faMeaning: "کار داوطلبانه",
    suffixRuleFa: "اسامی مختوم به پسوند -at مذکر (le) هستند.",
  },
];

interface PrepositionDrillItem {
  sentence: string;
  correctPrep: string;
  options: string[];
  ruleFa: string;
}

const PREPOSITION_DRILLS: PrepositionDrillItem[] = [
  {
    sentence: "Les candidats doivent se conformer ____ nouvelles directives.",
    correctPrep: "aux",
    options: ["aux", "des", "avec les", "sur les"],
    ruleFa: "فعل se conformer با حرف اضافه à می‌آید (à + les = aux).",
  },
  {
    sentence: "We must comply ____ the municipal noise regulations.",
    correctPrep: "with",
    options: ["to", "with", "for", "on"],
    ruleFa: "فعل comply همیشه با حرف اضافه with همراه می‌شود.",
  },
  {
    sentence: "Elle a décidé ____ poursuivre ses études à Montréal.",
    correctPrep: "de",
    options: ["à", "de", "pour", "en"],
    ruleFa: "ساختار décider de + infinitif (تصمیم گرفتن به انجام کاری).",
  },
  {
    sentence: "The committee is responsible ____ allocating the annual grant.",
    correctPrep: "for",
    options: ["to", "of", "for", "with"],
    ruleFa: "صفت responsible با حرف اضافه for همراه با فعل -ing می‌آید.",
  },
];

interface ConjugationDrillItem {
  verbAndTense: string;
  pronounPrompt: string;
  correctForm: string;
  options: string[];
  ruleFa: string;
}

const CONJUGATION_DRILLS: ConjugationDrillItem[] = [
  {
    verbAndTense: "Faire — Subjonctif Présent",
    pronounPrompt: "Bien qu'il ________ froid ce matin...",
    correctForm: "fasse",
    options: ["fait", "fasse", "fera", "ferait"],
    ruleFa: "ریشه Subjonctif فعل بی‌قاعده faire برابر با fass- است: qu'il fasse.",
  },
  {
    verbAndTense: "Pouvoir — Conditionnel Passé",
    pronounPrompt: "Nous ________ éviter ce retard.",
    correctForm: "aurions pu",
    options: ["avions pu", "aurions pu", "pourrions", "avons pu"],
    ruleFa: "Conditionnel passé = avoir در شرطی حال (aurions) + اسم مفعول (pu).",
  },
  {
    verbAndTense: "Avoir — Subjonctif Présent",
    pronounPrompt: "Pourvu que vous ________ une réponse rapide !",
    correctForm: "ayez",
    options: ["avez", "ayez", "aurez", "auriez"],
    ruleFa: "عبارت Pourvu que همیشه Subjonctif می‌طلبد: que vous ayez.",
  },
];

export default function GrammarHubPage() {
  const { activeExam, setActiveExam, activeLanguage } = usePlatform();
  const visibleExamTypes = getVisibleExamConfigs().map((c) => c.examType);
  const frenchEnabled = isExamTypeVisible("TCF") || isExamTypeVisible("TEF");
  const effectiveExam = isExamTypeVisible(activeExam) ? activeExam : "CELPIP";
  const isFrench =
    frenchEnabled &&
    (activeLanguage === "fr" || effectiveExam === "TCF" || effectiveExam === "TEF");

  const grammarSets = getSetsBySkillAndExam("grammar", effectiveExam);
  const allGrammarSets = COMPREHENSION_SETS_BANK.filter(
    (s) => s.skill === "grammar" && isExamTypeVisible(s.exam as ExamType)
  );
  const firstSet = grammarSets[0] || allGrammarSets[0] || COMPREHENSION_SETS_BANK.find((s) => s.skill === "grammar")!;

  const visiblePrepDrills = frenchEnabled
    ? PREPOSITION_DRILLS
    : PREPOSITION_DRILLS.filter((d) => !/[àéèêç]|Les |Elle /i.test(d.sentence));

  // Interactive Mini-Games State
  const [genreIdx, setGenreIdx] = useState(0);
  const [genrePicked, setGenrePicked] = useState<"le" | "la" | null>(null);
  const [genreScore, setGenreScore] = useState(0);

  const [prepIdx, setPrepIdx] = useState(0);
  const [prepPicked, setPrepPicked] = useState<string | null>(null);

  const [conjIdx, setConjIdx] = useState(0);
  const [conjPicked, setConjPicked] = useState<string | null>(null);

  const currentGenre = FRENCH_GENRE_GAME[genreIdx];
  const currentPrep = visiblePrepDrills[prepIdx % visiblePrepDrills.length];
  const currentConj = CONJUGATION_DRILLS[conjIdx];

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Breadcrumb & Exam Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500">
          <Link
            href="/dashboard"
            className="font-bold hover:text-[#1e3c72] dark:hover:text-sky-400"
          >
            ← Dashboard (داشبورد)
          </Link>
          <span>/</span>
          <span className="font-extrabold text-slate-900 dark:text-white">
            {isFrench
              ? `${activeExam} Structures de la langue (SL)`
              : `${activeExam} Grammar & Structures Hub`}
          </span>
        </div>

        <div className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
          {visibleExamTypes.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setActiveExam(ex)}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                effectiveExam === ex
                  ? "bg-[#1e3c72] text-white"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      {/* Hero Header */}
      <section className="rounded-3xl bg-gradient-to-r from-purple-900 via-indigo-900 to-[#1e3c72] text-white p-6 sm:p-8 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <span className="px-3 py-1 rounded-full text-xs font-bold uppercase bg-white/15">
            🧩 {activeExam} •{" "}
            {isFrench
              ? "Structures de la langue (SL)"
              : "Grammar & Lexical Precision"}
          </span>
          <h1 className="text-2xl sm:text-3xl font-black">
            {isFrench
              ? "Structures de la langue, Conjugaison & Jeux Lexicaux"
              : "Grammar Quizzes, Conjugation Drills & Preposition Games"}
          </h1>
          <p dir="rtl" className="text-sm text-purple-100 font-medium max-w-2xl">
            مرکز جامع تست‌های چهارگزینه‌ای گرامر، ساختارهای رسمی CLB 9+ و تمرین‌های تعاملی حروف اضافه و هماهنگی افعال ویژه آزمون‌های زبان کانادا.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            href={`/grammar/task/${firstSet.taskId}/subject/${firstSet.id}`}
            className="px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs sm:text-sm shadow-md transition"
          >
            📐 Launch Full Grammar Exam Set
          </Link>
          <Link
            href="/workshop/mistakes"
            className="px-4 py-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-bold text-xs sm:text-sm transition"
          >
            📓 دفتر خطاها (Anki SRS)
          </Link>
        </div>
      </section>

      {/* 3 Interactive Mini-Games & Drills Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            🎮 Interactive Grammar, Genre &amp; Preposition Mini-Games
          </h2>
          <span dir="rtl" className="text-xs sm:text-sm font-bold text-purple-600">
            تمرین سریع با بازخورد آنی و قاعده فارسی
          </span>
        </div>

        <div className={`grid grid-cols-1 ${frenchEnabled ? "lg:grid-cols-3" : "lg:grid-cols-1 max-w-2xl"} gap-6`}>
          {/* Game 1: French Genre Game (only when French exams are enabled) */}
          {frenchEnabled && (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-purple-200 dark:border-purple-800 p-5 shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 inline-flex items-center gap-1.5">
                  <FlagIcon country="fr" className="w-3.5 h-2.5 rounded-xs" />
                  <span>Jeu du Genre (Le vs La)</span>
                </span>
                <span className="text-xs font-bold text-slate-400">
                  Score: {genreScore}
                </span>
              </div>
              <p dir="rtl" className="text-xs text-slate-500 text-end">
                تشخیص جنسیت اسم فرانسوی از روی پسوند کلمه:
              </p>
              <div className="py-4 text-center rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="text-xl font-black text-slate-900 dark:text-white">
                  ___ {currentGenre.noun}
                </div>
                <div dir="rtl" className="text-xs text-sky-600 font-bold mt-1">
                  معنی: {currentGenre.faMeaning}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                {(["le", "la"] as const).map((g) => {
                  const isCorrect = g === currentGenre.gender;
                  const isPicked = genrePicked === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        if (!genrePicked && isCorrect) {
                          setGenreScore((s) => s + 1);
                        }
                        setGenrePicked(g);
                      }}
                      className={`py-2.5 rounded-xl font-black text-sm border-2 transition cursor-pointer ${
                        genrePicked
                          ? isCorrect
                            ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200"
                            : isPicked
                              ? "border-rose-500 bg-rose-50 dark:bg-rose-950 text-rose-800 dark:text-rose-200"
                              : "border-slate-200 dark:border-slate-700 opacity-60"
                          : "border-slate-200 dark:border-slate-700 hover:border-purple-500 bg-white dark:bg-slate-800"
                      }`}
                    >
                      {g.toUpperCase()}
                    </button>
                  );
                })}
              </div>

              {genrePicked && (
                <div
                  dir="rtl"
                  className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-xs text-slate-700 dark:text-slate-200 text-end"
                >
                  💡 {currentGenre.suffixRuleFa}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setGenrePicked(null);
                setGenreIdx((i) => (i + 1) % FRENCH_GENRE_GAME.length);
              }}
              className="w-full py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              کلمه بعدی (Next Noun) →
            </button>
          </div>
          )}

          {/* Game 2: Preposition Collocation Game */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-sky-200 dark:border-sky-800 p-5 shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300">
                🔗 Preposition &amp; Collocation Game
              </span>
              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white pt-1">
                {currentPrep.sentence}
              </p>

              <div className="grid grid-cols-2 gap-2 pt-2">
                {currentPrep.options.map((opt) => {
                  const isCorrect = opt === currentPrep.correctPrep;
                  const isPicked = prepPicked === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setPrepPicked(opt)}
                      className={`py-2 px-3 rounded-xl font-bold text-xs border-2 transition cursor-pointer ${
                        prepPicked
                          ? isCorrect
                            ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200"
                            : isPicked
                              ? "border-rose-500 bg-rose-50 dark:bg-rose-950 text-rose-800 dark:text-rose-200"
                              : "border-slate-200 dark:border-slate-700 opacity-60"
                          : "border-slate-200 dark:border-slate-700 hover:border-sky-500 bg-slate-50 dark:bg-slate-800"
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {prepPicked && (
                <div
                  dir="rtl"
                  className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-xs text-slate-700 dark:text-slate-200 text-end"
                >
                  💡 {currentPrep.ruleFa}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setPrepPicked(null);
                setPrepIdx((i) => (i + 1) % visiblePrepDrills.length);
              }}
              className="w-full py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              سوال بعدی (Next Preposition) →
            </button>
          </div>

          {/* Game 3: French Verb Conjugation Drill (only when French exams are enabled) */}
          {frenchEnabled && (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-emerald-200 dark:border-emerald-800 p-5 shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                ⚡ Conjugaison : {currentConj.verbAndTense}
              </span>
              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white pt-1">
                {currentConj.pronounPrompt}
              </p>

              <div className="grid grid-cols-2 gap-2 pt-2">
                {currentConj.options.map((opt) => {
                  const isCorrect = opt === currentConj.correctForm;
                  const isPicked = conjPicked === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setConjPicked(opt)}
                      className={`py-2 px-3 rounded-xl font-bold text-xs border-2 transition cursor-pointer ${
                        conjPicked
                          ? isCorrect
                            ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200"
                            : isPicked
                              ? "border-rose-500 bg-rose-50 dark:bg-rose-950 text-rose-800 dark:text-rose-200"
                              : "border-slate-200 dark:border-slate-700 opacity-60"
                          : "border-slate-200 dark:border-slate-700 hover:border-emerald-500 bg-slate-50 dark:bg-slate-800"
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {conjPicked && (
                <div
                  dir="rtl"
                  className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-xs text-slate-700 dark:text-slate-200 text-end"
                >
                  💡 {currentConj.ruleFa}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setConjPicked(null);
                setConjIdx((i) => (i + 1) % CONJUGATION_DRILLS.length);
              }}
              className="w-full py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              فعل بعدی (Next Verb) →
            </button>
          </div>
          )}
        </div>
      </section>

      {/* Full Grammar & Structures Exam Sets */}
      <section className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            Full Grammar &amp; Structures Exam Sets (QCM &amp; Gap-Fill)
          </h2>
          <span dir="rtl" className="text-xs sm:text-sm font-bold text-slate-500">
            آزمون‌های چندسوالی با ثبت نمره در Supabase
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {allGrammarSets.map((set) => (
            <div
              key={set.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 hover:border-purple-500 p-6 shadow-xs flex flex-col justify-between transition"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 text-xs font-extrabold">
                    {set.taskBadge}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                    {set.questions.length} Questions • {set.levelBadge}
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  {set.taskTitle}
                </h3>
                <p
                  dir="rtl"
                  className="text-xs font-bold text-sky-700 dark:text-sky-400 text-end"
                >
                  {set.faTaskTitle}
                </p>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400">
                  {set.exam} Official Format
                </span>
                <Link
                  href={`/grammar/task/${set.taskId}/subject/${set.id}`}
                  className="px-4 py-2 rounded-xl bg-[#1e3c72] hover:bg-[#162d57] text-white text-xs font-extrabold transition"
                >
                  📐 Start Grammar Quiz →
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
