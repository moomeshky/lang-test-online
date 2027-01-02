"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { usePlatform } from "@/components/PlatformContext";
import { useIsOfficialSimulator } from "@/hooks/useIsOfficialSimulator";
import WritingEngine from "@/components/practice/WritingEngine";
import SpeakingEngine from "@/components/practice/SpeakingEngine";
import FibEngine from "@/components/practice/FibEngine";
import McqEngine from "@/components/practice/McqEngine";
import TaskContextBanner from "@/components/practice/TaskContextBanner";
import QuestionNavigatorBar from "@/components/practice/QuestionNavigatorBar";
import LockedQuestionCard from "@/components/practice/LockedQuestionCard";
import { useQuestionAccessGate } from "@/components/practice/useQuestionAccessGate";
import TaskQuestionCatalog from "@/components/practice/TaskQuestionCatalog";
import { markQuestionAsSolved } from "@/lib/solvedQuestions";
import { cleanQuestionDisplayTitle } from "@/lib/cleanQuestionTitle";
import {
  deleteQuestion,
  engineForTask,
  examTypeFromKey,
  findTask,
  canonicalTaskCode,
  getQuestionById,
  loadQuestionsByTask,
  isExamKey,
  canonicalExamKey,
  type ExamQuestion,
} from "@/lib/questionsRepo";

function WorkspaceInner() {
  const params = useParams<{
    exam: string;
    skill: string;
    questionId: string;
  }>();
  const search = useSearchParams();
  const router = useRouter();
  const { setActiveExam, setActiveLanguage, practiceMode, examMode } =
    usePlatform();

  const initialQParam = search.get("q");
  const initialQidParam = search.get("qid");
  const [view, setView] = useState<"catalog" | "runner">(
    initialQParam !== null || Boolean(initialQidParam) ? "runner" : "catalog"
  );
  const [q, setQ] = useState<ExamQuestion | null | undefined>(undefined);
  // Full unfiltered bank passed to TaskQuestionCatalog (NEVER overwritten by filtered subset)
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  // Active filtered & sorted sequence used strictly for Next / Prev & QuestionNavigatorBar
  const [activeQuestions, setActiveQuestions] = useState<ExamQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(
    initialQParam ? Number(initialQParam) || 0 : 0
  );
  const [deleting, setDeleting] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const activeQuestionIdRef = React.useRef<string | null>(initialQidParam);
  const initialQParamRef = React.useRef<string | null>(initialQParam);
  const initialQidParamRef = React.useRef<string | null>(initialQidParam);
  const navQuestions = activeQuestions.length > 0 ? activeQuestions : questions;
  const navQuestionsRef = React.useRef<ExamQuestion[]>([]);

  useEffect(() => {
    navQuestionsRef.current = navQuestions;
  }, [navQuestions]);

  // Browser Back / Forward support: 1-click return to Catalog preserving URL filters, or sync exact qid
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = () => {
      const sp = new URLSearchParams(window.location.search);
      const nextQid = sp.get("qid");
      const nextQIdx = sp.get("q");
      if (!nextQid && nextQIdx === null) {
        setView("catalog");
        return;
      }
      const list = navQuestionsRef.current;
      if (list.length === 0) return;
      let idx = -1;
      if (nextQid) {
        idx = list.findIndex((item) => item.id === nextQid);
      }
      if (idx < 0 && nextQIdx !== null) {
        const parsed = Number(nextQIdx);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed < list.length) {
          idx = parsed;
        }
      }
      if (idx >= 0 && list[idx]) {
        activeQuestionIdRef.current = list[idx].id;
        setCurrentIndex(idx);
        setQ(list[idx]);
        setView("runner");
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const exam = params?.exam ?? "";
  const skill = params?.skill ?? "";
  const id = decodeURIComponent(params?.questionId ?? "");
  const normExam = canonicalExamKey(exam) || (exam.toLowerCase() as any);

  const {
    effectiveExamTier,
    allowedExams,
    examRestrictedByPlan,
    isQuestionLocked,
  } = useQuestionAccessGate(questions, exam);

  const isSim = useIsOfficialSimulator();
  const effectiveMode = isSim ? "simulator" : "practice";

  useEffect(() => {
    if (isExamKey(normExam)) {
      setActiveExam(examTypeFromKey(normExam));
      setActiveLanguage(normExam === "tcf" || normExam === "tef" ? "fr" : "en");
    }
  }, [normExam, setActiveExam, setActiveLanguage]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const resolvedCanonical = canonicalTaskCode(id, normExam, skill);
      const isTaskSlug = Boolean(findTask(resolvedCanonical));
      const liveSp = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
      if (isTaskSlug && !liveSp?.has("q") && !liveSp?.has("qid")) {
        setView("catalog");
      }
      const qidWanted = initialQidParamRef.current;
      const qIdxWanted = initialQParamRef.current;

      if (isTaskSlug) {
        const allForTask = await loadQuestionsByTask(normExam, skill, resolvedCanonical, {
          force: true,
        });
        if (!alive) return;
        const foundByQid = qidWanted
          ? allForTask.findIndex((item) => item.id === qidWanted)
          : -1;
        const activeIdx =
          foundByQid >= 0
            ? foundByQid
            : qIdxWanted !== null
            ? Math.min(Number(qIdxWanted) || 0, Math.max(0, allForTask.length - 1))
            : 0;
        const chosen = allForTask[activeIdx] || null;
        activeQuestionIdRef.current = chosen?.id ?? null;
        setQuestions(allForTask);
        setActiveQuestions(allForTask);
        setCurrentIndex(activeIdx);
        setQ(chosen);
        return;
      }

      const target = await getQuestionById(id, { exam: normExam, skill });
      if (!alive) return;
      if (!target) {
        setQ(null);
        setQuestions([]);
        setActiveQuestions([]);
        return;
      }
      const taskCode = target.task_code || id;
      const allForTask = await loadQuestionsByTask(normExam, skill, taskCode, {
        force: true,
      });
      if (!alive) return;

      const wantedId = qidWanted || target.id;
      const foundIdx = allForTask.findIndex((item) => item.id === wantedId);
      const activeIdx =
        foundIdx >= 0
          ? foundIdx
          : qIdxWanted !== null
          ? Math.min(Number(qIdxWanted) || 0, Math.max(0, allForTask.length - 1))
          : 0;
      const list = allForTask.length > 0 ? allForTask : [target];
      const chosen = list[activeIdx] || target;
      activeQuestionIdRef.current = chosen.id;
      setQuestions(list);
      setActiveQuestions(list);
      setCurrentIndex(activeIdx);
      setQ(chosen);
    })();

    return () => {
      alive = false;
    };
  }, [id, exam, normExam, skill]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [id, currentIndex]);

  const handleSelectIndex = (newIdx: number) => {
    if (!navQuestions[newIdx]) return;
    setCurrentIndex(newIdx);
    const nextQ = navQuestions[newIdx];
    activeQuestionIdRef.current = nextQ.id;
    setQ(nextQ);
    try {
      const qs = new URLSearchParams(
        typeof window !== "undefined" ? window.location.search : search.toString()
      );
      qs.set("qid", nextQ.id);
      qs.set("q", String(newIdx));
      qs.set("mode", effectiveMode);
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}?${qs.toString()}`
      );
    } catch {}
  };

  const isPteExam = exam.toLowerCase().includes("pte");
  const back = isPteExam
    ? `/practice/pte-core?skill=${skill}&mode=${effectiveMode}`
    : `/practice/${exam}/${skill}${q ? `?task=${q.task_code}` : ""}`;

  const handleDeleteCurrent = async () => {
    if (!isMounted || !q) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(`آیا از حذف دائمی سوال «${q.title}» مطمئن هستید؟`)
    ) {
      return;
    }
    setDeleting(true);
    await deleteQuestion(q.id);
    router.replace(back);
  };

  const handleOrderedQuestionsChange = React.useCallback(
    (ordered: ExamQuestion[]) => {
      setActiveQuestions((prev) => {
        if (
          prev.length === ordered.length &&
          prev.every((item, i) => item.id === ordered[i]?.id)
        ) {
          return prev;
        }
        return ordered;
      });
      const currentId = activeQuestionIdRef.current;
      if (currentId) {
        const syncedIdx = ordered.findIndex((item) => item.id === currentId);
        if (syncedIdx >= 0) {
          setCurrentIndex(syncedIdx);
        }
      }
    },
    []
  );

  if (q === undefined) {
    return <div className="p-8 text-sm text-slate-500">…</div>;
  }
  if (q === null) {
    return (
      <div className="max-w-xl mx-auto p-8 space-y-3 text-center">
        <p>سوال پیدا نشد.</p>
        <Link href={back} className="text-indigo-600 font-medium">
          بازگشت به فهرست
        </Link>
      </div>
    );
  }

  // 1. Catalog View (Default when navigating to a task from dashboard / cards)
  if (view === "catalog") {
    const resolvedCanonical = canonicalTaskCode(id, normExam, skill);
    const taskDef = findTask(resolvedCanonical) || findTask(q.task_code) || findTask(id);
    return (
      <TaskQuestionCatalog
        exam={exam}
        skill={skill}
        taskId={id}
        taskTitle={taskDef?.title || q.task_title || q.title || `Task ${id}`}
        taskTitleEn={taskDef?.title}
        taskTitleFa={taskDef?.fa}
        questions={questions}
        isLoading={questions.length === 0}
        backHref={
          isPteExam
            ? `/practice/pte-core?skill=${skill}&mode=${effectiveMode}`
            : `/practice/${exam}/${skill}`
        }
        onStartPractice={(idx, question) => {
          const list = navQuestionsRef.current.length > 0 ? navQuestionsRef.current : questions;
          const matchedIdx = list.findIndex((item) => item.id === question.id);
          const safeIdx = matchedIdx >= 0 ? matchedIdx : idx;
          activeQuestionIdRef.current = question.id;
          setCurrentIndex(safeIdx);
          setQ(question);
          setView("runner");
          try {
            const qs = new URLSearchParams(
              typeof window !== "undefined" ? window.location.search : search.toString()
            );
            qs.set("qid", question.id);
            qs.set("q", String(safeIdx));
            qs.set("mode", effectiveMode);
            window.history.pushState(
              null,
              "",
              `${window.location.pathname}?${qs.toString()}`
            );
          } catch {}
        }}
        onOrderedQuestionsChange={handleOrderedQuestionsChange}
      />
    );
  }

  // 2. Runner View (Only when candidate clicks "شروع تمرین" on a question)
  const engine = engineForTask(q.task_code);
  const displayTitle = cleanQuestionDisplayTitle(q, currentIndex + 1);
  const cleanQuestionNumber = String(q.question_number ?? "").trim();
  const hasQuestionNumber = Boolean(cleanQuestionNumber && cleanQuestionNumber !== "#");
  const cleanDifficulty = String(q.difficulty ?? "").trim();

  const handleBackToCatalog = () => {
    setView("catalog");
    if (typeof window !== "undefined") {
      try {
        const qs = new URLSearchParams(window.location.search);
        qs.delete("q");
        qs.delete("qid");
        const newQuery = qs.toString();
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${newQuery ? `?${newQuery}` : ""}`
        );
      } catch {}
      window.dispatchEvent(new CustomEvent("practice-submission-created"));
    }
  };

  if (isQuestionLocked(q as any)) {
    return (
      <div
        data-exam={isPteExam ? "pte_core" : undefined}
        className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 space-y-4"
      >
        {navQuestions.length > 0 && (
          <QuestionNavigatorBar
            currentIndex={currentIndex}
            totalCount={navQuestions.length}
            questions={navQuestions}
            onSelectIndex={handleSelectIndex}
            onBackToList={handleBackToCatalog}
            backToListHref={
              isPteExam
                ? `/practice/pte-core/${skill}/${q.task_code}?mode=${effectiveMode}`
                : back
            }
            exam={isPteExam ? "pte-core" : exam}
            skill={skill}
            taskId={q.task_code}
            questionId={q.id}
            modeParam={effectiveMode}
            isPrediction={q.is_prediction}
            difficulty={q.difficulty}
            questionNumber={q.question_number}
            title={displayTitle}
          />
        )}
        <LockedQuestionCard
          effectiveExamTier={effectiveExamTier}
          examRestrictedByPlan={examRestrictedByPlan}
          allowedExams={allowedExams}
          questionTitle={displayTitle}
          onBackToList={handleBackToCatalog}
        />
      </div>
    );
  }

  return (
    <div
      data-exam={isPteExam ? "pte_core" : undefined}
      className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 space-y-4"
    >
      {navQuestions.length > 0 && (
        <QuestionNavigatorBar
          currentIndex={currentIndex}
          totalCount={navQuestions.length}
          questions={navQuestions}
          onSelectIndex={handleSelectIndex}
          onBackToList={handleBackToCatalog}
          backToListHref={
            isPteExam
              ? `/practice/pte-core/${skill}/${q.task_code}?mode=${effectiveMode}`
              : back
          }
          exam={isPteExam ? "pte-core" : exam}
          skill={skill}
          taskId={q.task_code}
          questionId={q.id}
          modeParam={effectiveMode}
          isPrediction={q.is_prediction}
          difficulty={q.difficulty}
          questionNumber={q.question_number}
          title={displayTitle}
        />
      )}

      {!isPteExam && (
        <TaskContextBanner defaultExamKey={exam} skill={skill} taskTitle={q.task_title || displayTitle} />
      )}

      <div className="ui-card dark:!bg-slate-900 dark:!border-slate-800 !p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {!isPteExam && (
            <button
              type="button"
              onClick={handleBackToCatalog}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 transition cursor-pointer shrink-0"
              aria-label="Back to Catalog"
            >
              <span>←</span>
              <span>فهرست سوالات این تسک</span>
            </button>
          )}
          <div className="min-w-0">
            <h1 dir="ltr" className="ltr-box text-base font-bold text-slate-900 dark:text-white truncate">
              {displayTitle}
            </h1>
            <p dir="ltr" className="ltr-box text-xs text-slate-500 dark:text-slate-400 truncate">
              {q.task_title}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div dir="ltr" className="ltr-box flex items-center gap-2">
            {hasQuestionNumber && (
              <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 text-xs font-semibold border border-indigo-100 dark:border-indigo-800">
                {cleanQuestionNumber.startsWith("#") ? cleanQuestionNumber : `#${cleanQuestionNumber}`}
              </span>
            )}
            {cleanDifficulty && (
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-700">
                {cleanDifficulty}
              </span>
            )}
            {(q.exam_type === "pte" || (q.exam_type as string) === "pte-core" || exam === "pte" || exam === "pte-core") && q.is_prediction && (
              <span className="px-2.5 py-1 rounded-lg bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-300 text-xs font-semibold border border-orange-100 dark:border-orange-800">
                🔥 Core P
              </span>
            )}
          </div>

          {!isPteExam && (
            <button
              type="button"
              disabled={deleting}
              onClick={handleDeleteCurrent}
              className="px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/40 hover:bg-rose-600 hover:text-white text-rose-600 dark:text-rose-300 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            >
              {deleting ? "…" : "🗑 حذف"}
            </button>
          )}
        </div>
      </div>

      {/* Mode Status Indicator Banner (Calm Royal Indigo strip for PTE Core, unchanged for others) */}
      {isPteExam ? (
        <div
          dir="rtl"
          className={`px-3.5 py-2 rounded-xl border text-[11px] flex flex-wrap items-center justify-between gap-2 ${
            effectiveMode === "simulator"
              ? "border-indigo-500/40 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-950 dark:text-indigo-200"
              : "border-slate-200/80 dark:border-slate-800 bg-white/75 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300"
          }`}
        >
          <span className="font-medium">
            {effectiveMode === "simulator"
              ? "شبیه‌ساز رسمی Pearson PTE Core: پخش تک‌بار صوت و قفل بودن راهنما تا بررسی پاسخ."
              : "تمرین آزاد: امکان مرور راهنما، ترجمه فارسی و تکرار پخش فایل صوتی."}
          </span>
          <span
            dir="ltr"
            className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
              effectiveMode === "simulator"
                ? "bg-indigo-600 text-white"
                : "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800"
            }`}
          >
            {effectiveMode === "simulator" ? "Official Simulator" : "Practice Mode"}
          </span>
        </div>
      ) : (
        <div
          className={`p-3.5 border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs transition ${
            effectiveMode === "simulator"
              ? "bg-[var(--theme-primary)] border-[var(--theme-accent)] text-white rounded-xl shadow-xs"
              : "bg-[var(--card-bg)] border-[var(--card-border)] text-[var(--text-main)] rounded-xl shadow-xs"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span className="text-xl shrink-0">
              {effectiveMode === "simulator" ? "⏱️" : "💡"}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className={`font-extrabold text-sm ${effectiveMode === "simulator" ? "text-white" : "text-[var(--text-main)]"}`}>
                  {effectiveMode === "simulator"
                    ? "شبیه‌ساز رسمی آزمون (Official Mock Mode)"
                    : "مود تمرینی-آموزشی (Practice Mode)"}
                </span>
                <span
                  className={`text-[10px] px-2 py-0.5 font-bold ${
                    effectiveMode === "simulator"
                      ? "bg-amber-400 text-slate-950 rounded-md font-mono font-black"
                      : "bg-[var(--theme-surface)] text-[var(--theme-primary)] border border-[var(--theme-accent)]/20 rounded-full"
                  }`}
                >
                  {effectiveMode === "simulator" ? "زمان‌دار، شرایط رسمی" : "زمان آزاد، فیدبک آنی"}
                </span>
              </div>
              <p className="text-[11px] opacity-85 mt-0.5">
                {effectiveMode === "simulator"
                  ? "تایمر رسمی غیرقابل توقف است و پاسخ‌های نمونه تا پایان آزمون قفل هستند."
                  : "بدون محدودیت زمان؛ نکات کلیدی، راهنماها و پاسخ نمونه برای یادگیری آزاد در دسترس شماست."}
              </p>
            </div>
          </div>

          <span className={`text-[11px] font-mono font-semibold px-2.5 py-1 ${
            effectiveMode === "simulator"
              ? "bg-blue-900/60 text-blue-200 rounded-sm border border-blue-700/60"
              : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded-lg border border-slate-200 dark:border-slate-700"
          }`}>
            {effectiveMode === "simulator" ? "🔒 Lockdown Active" : "🔓 Assisted Mode"}
          </span>
        </div>
      )}

      {engine === "writing" && <WritingEngine key={q.id} q={q} mode={effectiveMode} />}
      {engine === "speaking" && <SpeakingEngine key={q.id} q={q} mode={effectiveMode} />}
      {engine === "fib" && <FibEngine key={q.id} q={q} mode={effectiveMode} />}
      {engine === "mcq" && <McqEngine key={q.id} q={q} mode={effectiveMode} />}

      {questions.length > 1 && (
        <div className="pt-2">
          <QuestionNavigatorBar
            currentIndex={currentIndex}
            totalCount={questions.length}
            onSelectIndex={handleSelectIndex}
            isPrediction={q.is_prediction}
            difficulty={q.difficulty}
            questionNumber={q.question_number}
            title={q.title}
            position="bottom"
          />
        </div>
      )}
    </div>
  );
}

export default function WorkspacePage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">…</div>}>
      <WorkspaceInner />
    </Suspense>
  );
}
