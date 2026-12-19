"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  Sparkles,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Clock,
  BookOpen,
  Mic,
  PenTool,
  Headphones,
  Save,
  Loader2,
  ChevronDown,
  Layers,
  ArrowRight,
} from "lucide-react";
import {
  getTasks,
  saveQuestion,
  normalizeExamQuestion,
  type ExamKey,
  type SkillKey,
  type Difficulty,
  type ExamQuestion,
} from "@/lib/questionsRepo";
import { getSupabaseClient } from "@/lib/supabase";

export interface AIQuestionGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onQuestionCreated: (created: ExamQuestion) => void;
}

const TOPIC_THEMES = [
  { id: "Workplace", label: "محیط کار و حرفه‌ای (Workplace & Careers)" },
  { id: "Technology", label: "فناوری و تحول دیجیتال (Technology & Digital Innovation)" },
  { id: "Community", label: "جامعه و زندگی شهری در کانادا (Community & Urban Living)" },
  { id: "Education", label: "آموزش و تحصیلات آکادمیک (Education & Lifelong Learning)" },
  { id: "Environment", label: "محیط زیست و پایداری (Environment & Sustainability)" },
  { id: "Health", label: "سلامت، ورزش و رفاه فردی (Health, Wellness & Lifestyle)" },
  { id: "Housing", label: "مسکن، اجاره و سکونت (Housing & Neighborhood Dilemmas)" },
  { id: "Random", label: "تصادفی / آزاد (AI Random Theme)" },
];

export default function AIQuestionGeneratorModal({
  isOpen,
  onClose,
  onQuestionCreated,
}: AIQuestionGeneratorModalProps) {
  const [exam, setExam] = useState<ExamKey>("celpip");
  const [skill, setSkill] = useState<SkillKey>("writing");
  const [taskCode, setTaskCode] = useState<string>("");
  const [targetBenchmark, setTargetBenchmark] = useState<string>("CLB 9");
  const [difficulty, setDifficulty] = useState<Difficulty>("Medium");
  const [topicTheme, setTopicTheme] = useState<string>("Workplace");
  const [customInstructions, setCustomInstructions] = useState<string>("");

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedQuestion, setGeneratedQuestion] = useState<ExamQuestion | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Available tasks dynamically populated for selected exam & skill
  const availableTasks = useMemo(() => {
    return getTasks(exam, skill);
  }, [exam, skill]);

  // Set default taskCode when available tasks change
  useEffect(() => {
    if (availableTasks.length > 0) {
      setTaskCode(availableTasks[0].code);
    } else {
      setTaskCode(`${exam}_${skill}_1`);
    }
  }, [availableTasks, exam, skill]);

  // Automatically adjust default benchmark label based on exam language
  useEffect(() => {
    if (exam === "tcf" || exam === "tef") {
      setTargetBenchmark("NCLC 7 (B2)");
    } else {
      setTargetBenchmark("CLB 9");
    }
  }, [exam]);

  if (!isOpen) return null;

  const currentTaskDef = availableTasks.find((t) => t.code === taskCode);

  const handleGenerate = async () => {
    setIsGenerating(true);
    setError(null);
    setSaveSuccess(false);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);

    try {
      const supabase = getSupabaseClient();
      const session = supabase ? (await supabase.auth.getSession()).data.session : null;

      const res = await fetch("/api/admin/generate-question", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        signal: controller.signal,
        body: JSON.stringify({
          exam,
          skill,
          taskCode,
          taskTitle: currentTaskDef ? `${currentTaskDef.title} (${currentTaskDef.fa})` : undefined,
          targetBenchmark,
          difficulty,
          topicTheme: topicTheme === "Random" ? "Canadian Workplace or Society" : topicTheme,
          customInstructions: customInstructions.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "خطا در تولید هوشمند سوال");

      if (data.question) {
        setGeneratedQuestion(data.question);
      } else {
        throw new Error("پاسخ دریافتی نامعتبر است.");
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") {
        setError("زمان پاسخگویی هوش مصنوعی بیش از حد طول کشید (Timeout ۲۵ ثانیه). لطفاً مجدداً امتحان کنید.");
      } else {
        setError(err instanceof Error ? err.message : "خطا در برقراری ارتباط با سرویس هوش مصنوعی");
      }
    } finally {
      clearTimeout(timeoutId);
      setIsGenerating(false);
    }
  };

  const handleApproveAndSave = async () => {
    if (!generatedQuestion) return;

    setIsSaving(true);
    setError(null);
    setSaveSuccess(false);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);

    try {
      const isPte = generatedQuestion.exam_type === "pte" || (generatedQuestion.exam_type as string) === "pte-core";
      const isPrediction = isPte ? Boolean(generatedQuestion.is_prediction) : false;
      const cleanMeta = { ...(generatedQuestion.metadata || {}) };
      if (!isPte) {
        delete cleanMeta.is_prediction;
        delete cleanMeta.is_core_p;
      }

      const payload = {
        ...generatedQuestion,
        exam: generatedQuestion.exam_type,
        skill: generatedQuestion.skill,
        task_id: String(generatedQuestion.task_code),
        title: generatedQuestion.title,
        prompt_text: generatedQuestion.content.prompt_text || "",
        passage: generatedQuestion.content.passage_text || null,
        options: generatedQuestion.content.options || null,
        is_prediction: isPrediction,
        metadata: {
          difficulty: generatedQuestion.difficulty,
          frequency: isPrediction ? "High" : (generatedQuestion.frequency || "High"),
          duration_seconds: generatedQuestion.duration_seconds,
          prep_seconds: generatedQuestion.prep_seconds,
          min_words: generatedQuestion.min_words,
          max_words: generatedQuestion.max_words,
          sample_answer: generatedQuestion.content.sample_answer,
          explanation_fa: generatedQuestion.content.explanation_fa,
          task_title: generatedQuestion.task_title,
          ...cleanMeta,
        },
      };

      const res = await fetch("/api/admin/save-question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "خطا در ذخیره سوال در دیتابیس");
      }

      // Sync to local repository for instant cache availability
      const savedRecord: ExamQuestion = data.question ? normalizeExamQuestion(data.question) : generatedQuestion;
      try {
        await saveQuestion(savedRecord);
      } catch (localErr) {
        console.warn("[saveQuestion local sync]", localErr);
      }

      setSaveSuccess(true);

      // Auto-refresh the question list and close modal after visual confirmation
      setTimeout(() => {
        onQuestionCreated(savedRecord);
        onClose();
        setGeneratedQuestion(null);
        setSaveSuccess(false);
      }, 1000);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") {
        setError("عملیات ذخیره به دلیل طولانی شدن لغو شد (Timeout ۲۵ ثانیه). لطفاً مجدداً امتحان کنید.");
      } else {
        setError(err instanceof Error ? err.message : "خطا در ذخیره سوال در دیتابیس");
      }
    } finally {
      clearTimeout(timeoutId);
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200 overflow-y-auto"
      dir="rtl"
    >
      <div className="relative w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-6 sm:p-8 space-y-6 my-auto max-h-[92vh] flex flex-col">
        {/* Modal Top Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-purple-500/25">
              <Sparkles className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                تولید استاندارد سوال با هوش مصنوعی (AI Question Generator)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                بر اساس آخرین بلوپرینت‌ها و سنجه‌های رسمی CELPIP, PTE Core, TCF و TEF Canada
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Success Alert */}
        {saveSuccess && (
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>سوال با موفقیت در بانک سوالات ذخیره شد.</span>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Scrollable Body Container */}
        <div className="flex-1 overflow-y-auto space-y-6 pr-1 pl-1">
          {/* Generation Configuration Grid */}
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* 1. Exam */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                  آزمون هدف:
                </label>
                <select
                  value={exam}
                  onChange={(e) => setExam(e.target.value as ExamKey)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold focus:outline-none"
                >
                  <option value="celpip">CELPIP General (🇨🇦)</option>
                  <option value="pte">PTE Core (🇬🇧/🇨🇦)</option>
                  <option value="tcf">TCF Canada (🇫🇷)</option>
                  <option value="tef">TEF Canada (🇫🇷)</option>
                </select>
              </div>

              {/* 2. Skill */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                  مهارت آزمون:
                </label>
                <select
                  value={skill}
                  onChange={(e) => setSkill(e.target.value as SkillKey)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold focus:outline-none"
                >
                  <option value="writing">نگارش (Writing)</option>
                  <option value="speaking">گفتار (Speaking)</option>
                  <option value="reading">خواندن (Reading)</option>
                  <option value="listening">شنیدار (Listening)</option>
                </select>
              </div>

              {/* 3. Task Type (Populated dynamically) */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                  نوع تسک (Task Type):
                </label>
                <select
                  value={taskCode}
                  onChange={(e) => setTaskCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold focus:outline-none"
                >
                  {availableTasks.map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.title} ({t.fa})
                    </option>
                  ))}
                  {availableTasks.length === 0 && (
                    <option value={`${exam}_${skill}_1`}>تسک عمومی ۱</option>
                  )}
                </select>
              </div>

              {/* 4. Target Benchmark */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                  سطح سنجه (Benchmark):
                </label>
                <select
                  value={targetBenchmark}
                  onChange={(e) => setTargetBenchmark(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-indigo-600 dark:text-indigo-400 focus:outline-none"
                >
                  {exam === "tcf" || exam === "tef" ? (
                    <>
                      <option value="NCLC 5 (B1)">NCLC 5 (سطح B1)</option>
                      <option value="NCLC 7 (B2)">NCLC 7 (سطح B2)</option>
                      <option value="NCLC 8 (B2+)">NCLC 8 (سطح B2+)</option>
                      <option value="NCLC 9+ (C1)">NCLC 9+ (سطح C1 عالی)</option>
                    </>
                  ) : (
                    <>
                      <option value="CLB 7">CLB 7 (سطح پایه‌ای مهاجرت)</option>
                      <option value="CLB 8">CLB 8 (سطح مطلوب)</option>
                      <option value="CLB 9">CLB 9 (امتیاز کامل اکسپرس اینتری)</option>
                      <option value="CLB 10+">CLB 10+ (سطح تسلط نیتیو)</option>
                    </>
                  )}
                </select>
              </div>
            </div>

            {/* Second Row: Theme & Custom Instructions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                  موضوع و تم محتوایی (Topic Theme):
                </label>
                <select
                  value={topicTheme}
                  onChange={(e) => setTopicTheme(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold focus:outline-none"
                >
                  {TOPIC_THEMES.map((theme) => (
                    <option key={theme.id} value={theme.id}>
                      {theme.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                  دستورالعمل‌های اختصاصی ادمین (اختیاری):
                </label>
                <input
                  type="text"
                  value={customInstructions}
                  onChange={(e) => setCustomInstructions(e.target.value)}
                  placeholder="مثلاً: در مورد پروپوزال دورکاری یا شکایت به شهرداری بنویس..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none"
                />
              </div>
            </div>

            {/* Trigger Button */}
            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={isGenerating}
                onClick={handleGenerate}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 via-indigo-600 to-indigo-700 hover:from-purple-700 hover:to-indigo-800 text-white font-bold text-xs shadow-md transition disabled:opacity-50 cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>در حال طراحی سوال رسمی با هوش مصنوعی…</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <span>تولید سوال جدید با AI</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Generated Question Preview Card */}
          {generatedQuestion && (
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border-2 border-indigo-500/40 shadow-lg space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 text-xs font-black uppercase">
                    {generatedQuestion.exam_type.toUpperCase()} • {generatedQuestion.skill.toUpperCase()}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 text-xs font-bold">
                    {targetBenchmark}
                  </span>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {generatedQuestion.task_title}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    {generatedQuestion.duration_seconds ? `${Math.round(generatedQuestion.duration_seconds / 60)} min` : "Auto"}
                  </span>
                </div>
              </div>

              {/* Title & Prompt Text */}
              <div className="space-y-2">
                <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                  {generatedQuestion.title}
                </h4>

                <div
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 font-sans text-xs sm:text-sm text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed"
                  dir={exam === "tcf" || exam === "tef" ? "ltr" : "ltr"}
                >
                  {generatedQuestion.content.prompt_text}
                </div>
              </div>

              {/* Passage text if Reading or Listening */}
              {generatedQuestion.content.passage_text && (
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-400">متن پاساژ / مکالمه:</span>
                  <div
                    className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-mono text-slate-700 dark:text-slate-300 leading-relaxed max-h-48 overflow-y-auto"
                    dir="ltr"
                  >
                    {generatedQuestion.content.passage_text}
                  </div>
                </div>
              )}

              {/* Options if MCQ */}
              {generatedQuestion.content.options && generatedQuestion.content.options.length > 0 && (
                <div className="space-y-1.5" dir="ltr">
                  <span className="text-[11px] font-bold text-slate-400" dir="rtl">گزینه‌ها:</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {generatedQuestion.content.options.map((opt, i) => {
                      const isCorrect = Array.isArray(generatedQuestion.content.correct_answer)
                        ? generatedQuestion.content.correct_answer.some((ans) => typeof ans === "string" && opt.includes(ans))
                        : typeof generatedQuestion.content.correct_answer === "string" && Boolean(generatedQuestion.content.correct_answer)
                        ? opt.includes(generatedQuestion.content.correct_answer)
                        : false;

                      return (
                        <div
                          key={i}
                          className={`p-2.5 rounded-lg border text-xs font-mono ${
                            isCorrect
                              ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-800 dark:text-emerald-300 font-bold"
                              : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                          }`}
                        >
                          {opt}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Sample Band 9/C1 Answer */}
              {generatedQuestion.content.sample_answer && (
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>نمونه پاسخ ممتاز (Official Band 9+ / C1 Model Response):</span>
                  </span>
                  <div
                    className="p-3.5 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/40 text-xs sm:text-sm text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed font-sans"
                    dir="ltr"
                  >
                    {generatedQuestion.content.sample_answer}
                  </div>
                </div>
              )}

              {/* Persian Strategic Explanation */}
              {generatedQuestion.content.explanation_fa && (
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-amber-50/60 dark:bg-amber-950/20 p-3 rounded-xl border border-amber-200/60">
                  💡 <strong>تحلیل اگزمینر:</strong> {generatedQuestion.content.explanation_fa}
                </p>
              )}

              {/* Action Buttons: Regenerate & Approve/Save */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <button
                  type="button"
                  disabled={isGenerating || isSaving}
                  onClick={handleGenerate}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>تولید مجدد (Regenerate)</span>
                </button>

                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleApproveAndSave}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/25 transition cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>در حال ذخیره در دیتابیس…</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>تایید و افزودن به بانک سوالات (Approve & Save)</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Bottom Close */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition cursor-pointer"
          >
            بستن پنجره
          </button>
        </div>
      </div>
    </div>
  );
}

