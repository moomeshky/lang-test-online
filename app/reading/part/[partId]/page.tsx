"use client";

import React, { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { usePlatform } from "@/components/PlatformContext";
import {
  getReadingSetByPart,
  getSetsBySkillAndExam,
  type QuizQuestionItem,
} from "@/lib/comprehensionQuestionsData";

type ReadingStudyMode = "practice" | "exam" | "mock";

function parseStudyMode(raw: string | null): ReadingStudyMode {
  const val = (raw || "").trim().toLowerCase();
  if (val === "mock") return "mock";
  if (val === "exam" || val === "simulator" || val === "simulation") return "exam";
  return "practice";
}

function ReadingPartWorkspaceInner() {
  const params = useParams<{ partId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const partId = params?.partId || "1";

  const { activeExam, setExamMode, setPracticeMode } = usePlatform();
  const currentSet = getReadingSetByPart(partId, activeExam);
  const siblingSets = getSetsBySkillAndExam("reading", currentSet.exam);

  // 3 Study Modes: practice (default) | exam | mock
  const [mode, setMode] = useState<ReadingStudyMode>(() =>
    parseStudyMode(searchParams.get("mode"))
  );
  const isExamOrMock = mode === "exam" || mode === "mock";

  useEffect(() => {
    const paramMode = searchParams.get("mode");
    if (paramMode) {
      setMode(parseStudyMode(paramMode));
    }
  }, [searchParams]);

  // Keep global platform mode aligned so SelectableTextPopover enforces highlight-only in exam/mock
  useEffect(() => {
    if (mode === "exam" || mode === "mock") {
      setPracticeMode("simulator");
      setExamMode("simulation");
    } else {
      setPracticeMode("practice");
      setExamMode("practice");
    }
  }, [mode, setExamMode, setPracticeMode]);

  const handleModeChange = (nextMode: ReadingStudyMode) => {
    setMode(nextMode);
    if ((nextMode === "exam" || nextMode === "mock") && !isSetSubmitted) {
      setCheckedQuestions({});
    }
    if (typeof window !== "undefined") {
      const qs = new URLSearchParams(searchParams?.toString() || "");
      qs.set("mode", nextMode);
      router.replace(`${window.location.pathname}?${qs.toString()}`, { scroll: false });
    }
  };

  // Quiz State
  const [selectedOptions, setSelectedOptions] = useState<
    Record<string, number>
  >({});
  const [checkedQuestions, setCheckedQuestions] = useState<
    Record<string, boolean>
  >({});
  const [isSetSubmitted, setIsSetSubmitted] = useState(false);
  const [savedToCloud, setSavedToCloud] = useState(false);
  const [isSavingCloud, setIsSavingCloud] = useState(false);
  const [savedMistakeMap, setSavedMistakeMap] = useState<
    Record<string, boolean>
  >({});
  const [mobileReadingTab, setMobileReadingTab] = useState<"passage" | "questions">("passage");

  // Timer State
  const [secondsRemaining, setSecondsRemaining] = useState(
    currentSet.recommendedMinutes * 60
  );

  useEffect(() => {
    setSelectedOptions({});
    setCheckedQuestions({});
    setIsSetSubmitted(false);
    setSavedToCloud(false);
    setSecondsRemaining(currentSet.recommendedMinutes * 60);
  }, [currentSet.id]);

  // Countdown Timer
  useEffect(() => {
    if (isSetSubmitted || secondsRemaining <= 0) return;
    const t = setInterval(() => {
      setSecondsRemaining((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [isSetSubmitted, secondsRemaining]);

  const handleCheckSingleQuestion = (qId: string) => {
    if (isExamOrMock) return;
    if (selectedOptions[qId] === undefined) return;
    setCheckedQuestions((prev) => ({ ...prev, [qId]: true }));
  };

  const totalQuestions = currentSet.questions.length;
  const correctCount = currentSet.questions.reduce((acc, q) => {
    return selectedOptions[q.id] === q.correctIdx ? acc + 1 : acc;
  }, 0);
  const percentage =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  const handleFinishAndSaveAttempt = async () => {
    const allChecked: Record<string, boolean> = {};
    currentSet.questions.forEach((q) => {
      allChecked[q.id] = true;
    });
    setCheckedQuestions(allChecked);
    setIsSetSubmitted(true);

    if (savedToCloud || isSavingCloud) return;
    setIsSavingCloud(true);

    const wrongQuestions = currentSet.questions
      .filter((q) => selectedOptions[q.id] !== q.correctIdx)
      .map((q) => ({
        prompt: q.prompt,
        chosenAnswer:
          selectedOptions[q.id] !== undefined
            ? q.options[selectedOptions[q.id]]
            : "Unanswered",
        correctAnswer: q.options[q.correctIdx],
        explanationFa: q.explanationFa,
      }));

    try {
      await fetch("/api/save-quiz-attempt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          skill: "reading",
          examType: currentSet.exam,
          taskTitle: `${currentSet.taskTitle} — ${currentSet.subjectTitle}`,
          correctCount,
          totalCount: totalQuestions,
          percentage,
          wrongQuestions,
        }),
      });
      setSavedToCloud(true);
    } catch {
      // ignore network error
    } finally {
      setIsSavingCloud(false);
    }
  };

  const handleAddQuestionToMistakes = async (q: QuizQuestionItem) => {
    const chosenIdx = selectedOptions[q.id];
    const wrongText =
      chosenIdx !== undefined && chosenIdx !== q.correctIdx
        ? `${q.prompt} -> ❌ ${q.options[chosenIdx]}`
        : q.prompt;

    try {
      await fetch("/api/mistakes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wrong_text: wrongText,
          correct_text: `✓ ${q.options[q.correctIdx]}`,
          category: q.grammarRuleTag || `READING PART ${partId}`,
          explanation: q.explanationFa,
        }),
      });
      setSavedMistakeMap((prev) => ({ ...prev, [q.id]: true }));
    } catch {
      setSavedMistakeMap((prev) => ({ ...prev, [q.id]: true }));
    }
  };

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Breadcrumb, Part Switcher & Timer */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500">
          <Link
            href="/reading"
            className="font-bold hover:text-[#1e3c72] dark:hover:text-sky-400"
          >
            ← Back to Reading Hub
          </Link>
          <span>/</span>
          <span className="font-bold text-slate-700 dark:text-slate-200">
            {currentSet.exam}
          </span>
          <span>/</span>
          <span className="font-extrabold text-[#1e3c72] dark:text-sky-400">
            {currentSet.taskTitle}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 3-Mode Switcher: Practice | Exam | Mock */}
          <div
            role="radiogroup"
            aria-label="Reading Study Mode"
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 gap-0.5"
          >
            {(
              [
                { id: "practice", label: "تمرین آزاد", activeCls: "bg-emerald-600 text-white shadow-2xs" },
                { id: "exam", label: "حالت آزمون", activeCls: "bg-rose-600 text-white shadow-2xs" },
                { id: "mock", label: "آزمون ماک", activeCls: "bg-rose-900 text-white shadow-2xs" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={mode === item.id}
                onClick={() => handleModeChange(item.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                  mode === item.id
                    ? item.activeCls
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {siblingSets.map((s) => (
            <Link
              key={s.id}
              href={`/reading/part/${s.taskId}?mode=${mode}`}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                s.taskId === currentSet.taskId
                  ? "bg-[#1e3c72] text-white shadow-2xs"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-sky-400"
              }`}
            >
              Part {s.taskId}
            </Link>
          ))}

          <span
            role="timer"
            className="px-3.5 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 font-mono text-xs font-extrabold"
          >
            ⏳ {Math.floor(secondsRemaining / 60)}:
            {String(secondsRemaining % 60).padStart(2, "0")}
          </span>
        </div>
      </div>

      {/* Header Banner */}
      <section className="rounded-3xl bg-gradient-to-r from-[#1e3c72] to-[#2a5298] text-white p-6 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-white/15">
              {currentSet.taskBadge}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-400 text-slate-950">
              {currentSet.levelBadge}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black">
            {currentSet.subjectTitle}
          </h1>
          <p dir="rtl" className="text-xs sm:text-sm text-sky-100 font-medium">
            {currentSet.faSubjectTitle} — {currentSet.faTaskTitle}
          </p>
        </div>

        <button
          type="button"
          onClick={handleFinishAndSaveAttempt}
          className="px-5 py-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-xs sm:text-sm shadow-md transition cursor-pointer shrink-0"
        >
          🏁 بررسی همه سوالات و ثبت کارنامه (
          {Object.keys(selectedOptions).length}/{totalQuestions})
        </button>
      </section>

      {/* Mobile Segmented View Switcher (< lg) */}
      <div className="lg:hidden sticky top-16 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setMobileReadingTab("passage")}
          className={`flex-1 min-h-[44px] py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer touch-manipulation ${
            mobileReadingTab === "passage"
              ? "bg-[#1e3c72] text-white shadow-xs"
              : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <span>📄</span>
          <span>Reading Passage</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileReadingTab("questions")}
          className={`flex-1 min-h-[44px] py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer touch-manipulation ${
            mobileReadingTab === "questions"
              ? "bg-[#1e3c72] text-white shadow-xs"
              : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <span>❓</span>
          <span>Questions ({Object.keys(selectedOptions).length}/{totalQuestions})</span>
        </button>
      </div>

      {/* Split-Screen Reading Workspace: Left Passage & Diagram, Right MCQ Questions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Panel: Reading Passage & Optional Diagram Table (6 cols) */}
        <div className={`lg:col-span-6 lg:sticky lg:top-20 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-xs space-y-4 ${
          mobileReadingTab === "passage" ? "block" : "hidden lg:block"
        }`}>
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              📖 Official Reading Passage • Part {currentSet.taskId}
            </span>
            <span dir="rtl" className="text-[11px] font-bold text-slate-400">
              {isExamOrMock && !isSetSubmitted
                ? "حالت آزمون/ماک: فقط هایلایت متن فعال است"
                : "هر لغت را انتخاب کنید تا ترجمه، تلفظ و ذخیره فعال شود"}
            </span>
          </div>

          {currentSet.passageTitle && (
            <h2
              data-selectable-study-text="true"
              data-study-unlocked={isSetSubmitted ? "true" : undefined}
              className="ltr-box text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white"
            >
              {currentSet.passageTitle}
            </h2>
          )}

          <div
            data-selectable-study-text="true"
            data-study-unlocked={isSetSubmitted ? "true" : undefined}
            className="ltr-box space-y-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-8"
          >
            {(currentSet.passageParagraphs || []).map((para, i) => (
              <p key={i} className="whitespace-pre-line">
                {para}
              </p>
            ))}
          </div>

          {currentSet.diagramTable && (
            <div className="pt-2 overflow-x-auto">
              <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 mb-2">
                📊 {currentSet.diagramTable.title}
              </div>
              <table className="w-full text-start border-collapse text-xs rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100">
                    {currentSet.diagramTable.headers.map((h, i) => (
                      <th
                        key={i}
                        className="p-2.5 border-b border-slate-200 dark:border-slate-700 font-extrabold"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  {currentSet.diagramTable.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="p-2.5 font-medium">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Panel: Multiple-Choice & Gap-Fill Questions (6 cols) */}
        <div className={`lg:col-span-6 space-y-4 ${
          mobileReadingTab === "questions" ? "block" : "hidden lg:block"
        }`}>
          {currentSet.questions.map((q, index) => {
            const pickedIdx = selectedOptions[q.id];
            const isChecked =
              isSetSubmitted || (!isExamOrMock && !!checkedQuestions[q.id]);

            return (
              <div
                key={q.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-2xs space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-[#1e3c72] text-white text-xs font-black flex items-center justify-center">
                      Q{index + 1}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {q.questionType === "gap_fill"
                        ? "Gap-Fill / Cloze"
                        : "Multiple Choice (A–D)"}
                    </span>
                  </div>
                </div>

                <p
                  data-selectable-study-text="true"
                  data-study-unlocked={isSetSubmitted ? "true" : undefined}
                  className="ltr-box text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed"
                >
                  {q.prompt}
                </p>

                <div className="space-y-2.5">
                  {q.options.map((optText, optIdx) => {
                    const letter = String.fromCharCode(65 + optIdx);
                    const isSelected = pickedIdx === optIdx;
                    const isCorrectOption = optIdx === q.correctIdx;

                    let optionClasses =
                      "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:border-sky-400 text-slate-800 dark:text-slate-100";

                    if (!isChecked && isSelected) {
                      optionClasses =
                        "border-sky-500 bg-sky-50 dark:bg-sky-950/60 text-sky-950 dark:text-sky-200 ring-1 ring-sky-500/30";
                    } else if (isChecked) {
                      if (isCorrectOption) {
                        optionClasses =
                          "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-200 ring-1 ring-emerald-500/40";
                      } else if (isSelected && !isCorrectOption) {
                        optionClasses =
                          "border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-950 dark:text-rose-200 ring-1 ring-rose-500/40";
                      }
                    }

                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() => {
                          if (!isSetSubmitted) {
                            setSelectedOptions((prev) => ({
                              ...prev,
                              [q.id]: optIdx,
                            }));
                          }
                        }}
                        className={`w-full min-h-[44px] p-3.5 rounded-xl border-2 text-start text-xs sm:text-sm font-semibold transition cursor-pointer flex items-center justify-between gap-3 touch-manipulation ${optionClasses}`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0 ${
                              isChecked && isCorrectOption
                                ? "bg-emerald-600 text-white"
                                : isChecked && isSelected && !isCorrectOption
                                  ? "bg-rose-600 text-white"
                                  : isSelected
                                    ? "bg-sky-600 text-white"
                                    : "bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                            }`}
                          >
                            {letter}
                          </span>
                          <span>{optText}</span>
                        </div>

                        {isChecked && isCorrectOption && (
                          <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 shrink-0">
                            ✓ Correct
                          </span>
                        )}
                        {isChecked && isSelected && !isCorrectOption && (
                          <span className="text-xs font-extrabold text-rose-600 dark:text-rose-400 shrink-0">
                            ✕ Incorrect
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Instant Check Answer (Practice mode only; locked until final submit in Exam/Mock) */}
                <div className="flex items-center justify-between pt-1">
                  {!isChecked ? (
                    isExamOrMock ? (
                      <span dir="rtl" className="text-[11px] font-semibold text-slate-400">
                        🔒 بررسی پاسخ و توضیحات تا ثبت نهایی قفل است
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={pickedIdx === undefined}
                        onClick={() => handleCheckSingleQuestion(q.id)}
                        className="px-4 py-2 rounded-xl bg-[#1e3c72] hover:bg-[#162d57] disabled:opacity-40 text-white text-xs font-extrabold transition cursor-pointer"
                      >
                        ✓ بررسی پاسخ (Check Answer)
                      </button>
                    )
                  ) : (
                    <span className="text-xs font-extrabold text-slate-500">
                      {pickedIdx === q.correctIdx
                        ? "✅ پاسخ شما صحیح است!"
                        : `❌ گزینه صحیح: ${String.fromCharCode(
                            65 + q.correctIdx
                          )}`}
                    </span>
                  )}

                  {isChecked && (
                    <button
                      type="button"
                      disabled={savedMistakeMap[q.id]}
                      onClick={() => handleAddQuestionToMistakes(q)}
                      className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/70 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-bold transition cursor-pointer"
                    >
                      {savedMistakeMap[q.id]
                        ? "✓ ذخیره شد در دفتر خطاها"
                        : "📓 افزودن به دفتر خطاها (Anki SRS)"}
                    </button>
                  )}
                </div>

                {/* Bilingual Explanation */}
                {isChecked && (
                  <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                    <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                      📘 Official Explanation: {q.explanationEnOrFr}
                    </div>
                    <div
                      dir="rtl"
                      className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed text-end border-t border-emerald-200/60 dark:border-emerald-800/60 pt-2"
                    >
                      <strong className="text-emerald-800 dark:text-emerald-300">
                        پاسخ تشریحی فارسی:{" "}
                      </strong>
                      {q.explanationFa}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Score Summary Card */}
      {(isSetSubmitted ||
        (!isExamOrMock &&
          Object.keys(checkedQuestions).length === totalQuestions)) && (
        <section className="rounded-3xl bg-gradient-to-r from-emerald-900 via-[#1e3c72] to-slate-900 text-white p-6 sm:p-8 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-2">
            <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-400 text-slate-950">
              🏆 Reading Part {currentSet.taskId} Score Summary
            </span>
            <h2 className="text-2xl sm:text-3xl font-black">
              {correctCount} / {totalQuestions} Correct — {percentage}%
            </h2>
            <p dir="rtl" className="text-sm text-sky-100 font-medium">
              {savedToCloud
                ? "✅ نتیجه این آزمون با موفقیت در حساب Supabase شما ذخیره شد."
                : "برای ذخیره دائمی نتیجه در آرشیو ابری Supabase روی دکمه ثبت کلیک کنید."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!savedToCloud && (
              <button
                type="button"
                disabled={isSavingCloud}
                onClick={handleFinishAndSaveAttempt}
                className="px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs sm:text-sm cursor-pointer"
              >
                {isSavingCloud ? "Saving..." : "☁️ Save Attempt to Supabase"}
              </button>
            )}
            <Link
              href="/writing/my-texts"
              className="px-4 py-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs sm:text-sm font-bold transition"
            >
              📄 View Saved History →
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}

export default function ReadingPartPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto p-12 text-center text-sm text-slate-500">
          Loading Reading Part Workspace...
        </div>
      }
    >
      <ReadingPartWorkspaceInner />
    </Suspense>
  );
}

