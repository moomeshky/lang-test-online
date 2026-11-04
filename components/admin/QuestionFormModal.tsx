"use client";

import React, { useState, useEffect } from "react";
import { Plus, X, Edit3 } from "lucide-react";
import {
  saveQuestion,
  getTasks,
  type ExamKey,
  type SkillKey,
  type Difficulty,
  type ExamQuestion,
} from "@/lib/questionsRepo";

export interface QuestionFormModalProps {
  isOpen: boolean;
  initialData?: ExamQuestion;
  onClose: () => void;
  onSaved: (q: ExamQuestion) => void;
}

export default function QuestionFormModal({
  isOpen,
  initialData,
  onClose,
  onSaved,
}: QuestionFormModalProps) {
  const [examType, setExamType] = useState<ExamKey>(initialData?.exam_type || "celpip");
  const [skill, setSkill] = useState<SkillKey>(initialData?.skill || "speaking");
  const [taskCode, setTaskCode] = useState<string>(initialData?.task_code || "1");
  const [title, setTitle] = useState(initialData?.title || "");
  const [promptText, setPromptText] = useState(initialData?.content?.prompt_text || "");
  const [passageText, setPassageText] = useState(initialData?.content?.passage_text || "");
  const [sampleAnswer, setSampleAnswer] = useState(initialData?.content?.sample_answer || "");
  const [prepSeconds, setPrepSeconds] = useState(initialData?.prep_seconds || 30);
  const [durationSeconds, setDurationSeconds] = useState(initialData?.duration_seconds || 60);
  const [difficulty, setDifficulty] = useState<Difficulty>(initialData?.difficulty || "Medium");
  const [isPrediction, setIsPrediction] = useState(initialData?.is_prediction || false);
  const [isSaving, setIsSaving] = useState(false);

  const availableTasks = getTasks(examType, skill);

  useEffect(() => {
    if (availableTasks.length > 0 && !availableTasks.some((t) => t.code === taskCode)) {
      setTaskCode(availableTasks[0].code);
    }
  }, [examType, skill, availableTasks, taskCode]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);

    const activeTask = availableTasks.find((t) => t.code === taskCode);
    const qId = initialData?.id || `${examType}-${skill}-${taskCode}-${Date.now().toString(36)}`;
    const isPte = examType === "pte" || (examType as string) === "pte-core";
    const finalPrediction = isPte ? Boolean(isPrediction) : false;

    const newQuestion: ExamQuestion = {
      id: qId,
      exam_type: examType,
      skill,
      task_code: taskCode,
      task_title: activeTask?.title || "Custom Task",
      question_number: qId,
      title: title || activeTask?.title || "Untitled Question",
      difficulty,
      is_prediction: finalPrediction,
      content: {
        prompt_text: promptText,
        passage_text: passageText,
        sample_answer: sampleAnswer,
        options: initialData?.content?.options,
      },
      metadata: {
        ...initialData?.metadata,
        frequency: finalPrediction ? "high" : "standard",
        difficulty: difficulty.toLowerCase() as any,
      },
      prep_seconds: prepSeconds,
      duration_seconds: durationSeconds,
      status: initialData?.status,
      curation_tier: initialData?.curation_tier,
      quality_score: initialData?.quality_score,
      audit_notes: initialData?.audit_notes,
    };

    await saveQuestion(newQuestion);
    setIsSaving(false);
    onSaved(newQuestion);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200"
      dir="rtl"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-2xl w-full flex flex-col overflow-hidden max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            {initialData ? (
              <Edit3 className="w-5 h-5 text-indigo-600" />
            ) : (
              <Plus className="w-5 h-5 text-indigo-600" />
            )}
            <span>{initialData ? "ویرایش سوال" : "افزودن سوال جدید به بانک آزمون"}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 flex-1">
          {/* Row 1: Exam & Skill */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                آزمون هدف
              </label>
              <select
                value={examType}
                onChange={(e) => setExamType(e.target.value as ExamKey)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold focus:outline-none"
              >
                <option value="celpip">CELPIP General</option>
                <option value="pte">PTE Core™</option>
                <option value="tcf">TCF Canada</option>
                <option value="tef">TEF Canada</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                مهارت زبانی
              </label>
              <select
                value={skill}
                onChange={(e) => setSkill(e.target.value as SkillKey)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold focus:outline-none"
              >
                <option value="speaking">Speaking (گفتاری)</option>
                <option value="writing">Writing (نگارش)</option>
                <option value="reading">Reading (درک مطلب)</option>
                <option value="listening">Listening (شنیداری)</option>
              </select>
            </div>
          </div>

          {/* Row 2: Task Selection & Title */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                تسک آزمون
              </label>
              <select
                value={taskCode}
                onChange={(e) => setTaskCode(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold focus:outline-none"
              >
                {availableTasks.map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.title} ({t.fa})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                عنوان سوال
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: Task 1: Giving Advice to a Friend"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:outline-none"
              />
            </div>
          </div>

          {/* Row 3: Prompt Text */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              متن پرامپت یا صورت سوال (Prompt Text)
            </label>
            <textarea
              required
              rows={4}
              dir="ltr"
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              placeholder="Enter the official question prompt..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none font-sans"
            />
          </div>

          {/* Row 4: Reading Passage / Script (Optional) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              متن ریدینگ یا اسکریپت صوتی (Passage / Script - اختیاری)
            </label>
            <textarea
              rows={3}
              dir="ltr"
              value={passageText}
              onChange={(e) => setPassageText(e.target.value)}
              placeholder="Reading passage text (if applicable)..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:outline-none font-sans"
            />
          </div>

          {/* Row 5: Sample / Model Answer (Optional) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              پاسخ نمونه استاندارد CLB 9+ (Sample Answer - اختیاری)
            </label>
            <textarea
              rows={3}
              dir="ltr"
              value={sampleAnswer}
              onChange={(e) => setSampleAnswer(e.target.value)}
              placeholder="High-scoring model response..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:outline-none font-sans"
            />
          </div>

          {/* Row 6: Timers, Difficulty & Frequency */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                زمان آمادگی (ثانیه)
              </label>
              <input
                type="number"
                min={0}
                value={prepSeconds}
                onChange={(e) => setPrepSeconds(parseInt(e.target.value) || 0)}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                زمان پاسخ (ثانیه)
              </label>
              <input
                type="number"
                min={1}
                value={durationSeconds}
                onChange={(e) => setDurationSeconds(parseInt(e.target.value) || 60)}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                سطح دشواری
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                className="w-full px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="Easy">Easy (آسان)</option>
                <option value="Medium">Medium (متوسط)</option>
                <option value="Hard">Hard (دشوار)</option>
              </select>
            </div>
            {(examType === "pte" || (examType as string) === "pte-core") && (
              <div className="flex flex-col justify-end pb-1">
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-600 dark:text-orange-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPrediction}
                    onChange={(e) => setIsPrediction(e.target.checked)}
                    className="rounded text-orange-600 focus:ring-orange-500"
                  />
                  <span>🔥 پیش‌بینی ماه (Core P)</span>
                </label>
              </div>
            )}
          </div>

          {/* Footer Submit */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-700 transition cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition cursor-pointer disabled:opacity-50"
            >
              {isSaving ? "در حال ذخیره..." : "ذخیره سوال"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

