"use client";

import React, { useState } from "react";
import {
  X,
  Sparkles,
  Layers,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Plus,
  ArrowRight,
  Loader2,
  Clock,
  Eye,
  Edit2,
  Save,
  HelpCircle,
} from "lucide-react";
import {
  saveQuestion,
  type ExamKey,
  type SkillKey,
  type Difficulty,
  type ExamQuestion,
} from "@/lib/questionsRepo";
import type { ParsedQuestionItem } from "@/app/api/admin/parse-bulk-questions/route";
import { getSupabaseClient } from "@/lib/supabase";

export interface BulkQuestionImporterProps {
  isOpen: boolean;
  onClose: () => void;
  onQuestionsImported: () => void;
}

export default function BulkQuestionImporter({
  isOpen,
  onClose,
  onQuestionsImported,
}: BulkQuestionImporterProps) {
  const [rawText, setRawText] = useState("");
  const [defaultExam, setDefaultExam] = useState<ExamKey>("celpip");
  const [defaultSkill, setDefaultSkill] = useState<SkillKey>("writing");
  const [defaultDifficulty, setDefaultDifficulty] = useState<Difficulty>("Medium");

  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedItems, setParsedItems] = useState<ParsedQuestionItem[]>([]);

  const [isSaving, setIsSaving] = useState(false);
  const [saveProgress, setSaveProgress] = useState<{ current: number; total: number } | null>(null);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleParse = async () => {
    if (!rawText.trim()) {
      setParseError("لطفاً ابتدا متن سوالات را در کادر زیر پیست نمایید.");
      return;
    }

    setIsParsing(true);
    setParseError(null);
    setSaveSuccessMessage(null);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);

    try {
      const supabase = getSupabaseClient();
      const session = supabase ? (await supabase.auth.getSession()).data.session : null;

      const res = await fetch("/api/admin/parse-bulk-questions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        signal: controller.signal,
        body: JSON.stringify({
          rawText,
          defaultExam,
          defaultSkill,
          defaultDifficulty,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "خطا در پردازش سوالات");

      if (Array.isArray(data.questions) && data.questions.length > 0) {
        setParsedItems(data.questions);
      } else {
        throw new Error("هیچ سوالی از متن ورودی استخراج نشد. لطفاً قالب متن را بررسی کنید.");
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") {
        setParseError("پردازش هوشمند متن به دلیل طولانی شدن لغو شد (Timeout ۲۵ ثانیه).");
      } else {
        setParseError(err instanceof Error ? err.message : "خطا در برقراری ارتباط با سرور");
      }
    } finally {
      clearTimeout(timeoutId);
      setIsParsing(false);
    }
  };

  const handleUpdateItem = (index: number, field: keyof ParsedQuestionItem, value: any) => {
    setParsedItems((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const handleDeleteItem = (index: number) => {
    setParsedItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleAddEmptyRow = () => {
    const newItem: ParsedQuestionItem = {
      id: `bulk_${defaultExam}_${defaultSkill}_${Date.now()}_${parsedItems.length + 1}`,
      exam_type: defaultExam,
      skill: defaultSkill,
      task_code: `${defaultExam}_${defaultSkill}_1`,
      task_title: "Custom Task",
      title: `سوال دستی #${parsedItems.length + 1}`,
      difficulty: defaultDifficulty,
      frequency: "Medium",
      prompt_text: "",
      duration_seconds: defaultSkill === "writing" ? 1620 : 60,
    };
    setParsedItems((prev) => [...prev, newItem]);
  };

  const handleSaveAllToDatabase = async () => {
    if (parsedItems.length === 0) return;

    setIsSaving(true);
    setSaveProgress({ current: 0, total: parsedItems.length });
    setParseError(null);

    let successCount = 0;

    try {
      for (let i = 0; i < parsedItems.length; i++) {
        const item = parsedItems[i];
        setSaveProgress({ current: i + 1, total: parsedItems.length });

        const isPte = item.exam_type === "pte" || (item.exam_type as string) === "pte-core";
        const examQuestion: ExamQuestion = {
          id: item.id,
          exam_type: item.exam_type,
          skill: item.skill,
          task_code: item.task_code,
          task_title: item.task_title,
          title: item.title,
          difficulty: item.difficulty,
          frequency: item.frequency || "standard",
          is_prediction: false,
          curation_tier: "Standard",
          duration_seconds: item.duration_seconds,
          prep_seconds: item.prep_seconds,
          min_words: item.min_words,
          max_words: item.max_words,
          metadata: {
            frequency: "standard",
            curation_tier: "Standard",
            is_prediction: false,
          },
          content: {
            prompt_text: item.prompt_text,
            passage_text: item.passage_text,
            options: item.options,
            correct_answer: item.correct_answer,
            sample_answer: item.sample_answer,
          },
        };

        try {
          await saveQuestion(examQuestion);
          successCount++;
        } catch (err) {
          console.warn(`Failed to save question ${item.id}:`, err);
        }
      }

      setSaveSuccessMessage(`${successCount} سوال با موفقیت در دیتابیس ثبت شد.`);

      setTimeout(() => {
        onQuestionsImported();
        onClose();
      }, 1200);
    } catch (err: unknown) {
      setParseError(err instanceof Error ? err.message : "خطا در فرآیند ذخیره‌سازی دسته‌جمعی");
    } finally {
      setIsSaving(false);
      setSaveProgress(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200 overflow-y-auto"
      dir="rtl"
    >
      <div className="relative w-full max-w-5xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-6 sm:p-8 space-y-6 my-auto max-h-[92vh] flex flex-col">
        {/* Top Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-600/30">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                ثبت دسته‌جمعی سوالات (Smart Bulk Paste & AI Parser)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                متن نامنظم حاوی چند سوال را پیست کنید؛ هوش مصنوعی تفکیک و استخراج می‌کند.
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
        {saveSuccessMessage && (
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{saveSuccessMessage}</span>
          </div>
        )}

        {/* Error Alert */}
        {parseError && (
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto space-y-6 pr-1 pl-1">
          {/* Default Selectors Toolbar */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                آزمون پیش‌فرض (Default Exam):
              </label>
              <select
                value={defaultExam}
                onChange={(e) => setDefaultExam(e.target.value as ExamKey)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold focus:outline-none"
              >
                <option value="celpip">CELPIP General (کانادا)</option>
                <option value="pte">PTE Core (پیرسون)</option>
                <option value="tcf">TCF Canada (فرانسه)</option>
                <option value="tef">TEF Canada (فرانسه)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                مهارت پیش‌فرض (Default Skill):
              </label>
              <select
                value={defaultSkill}
                onChange={(e) => setDefaultSkill(e.target.value as SkillKey)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold focus:outline-none"
              >
                <option value="writing">نگارش (Writing)</option>
                <option value="speaking">گفتار (Speaking)</option>
                <option value="reading">خواندن (Reading)</option>
                <option value="listening">شنیدار (Listening)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                سطح سختی پیش‌فرض:
              </label>
              <select
                value={defaultDifficulty}
                onChange={(e) => setDefaultDifficulty(e.target.value as Difficulty)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold focus:outline-none"
              >
                <option value="Easy">ساده (Easy - CLB 5-6)</option>
                <option value="Medium">متوسط (Medium - CLB 7-8)</option>
                <option value="Hard">پیشرفته (Hard - CLB 9+)</option>
              </select>
            </div>
          </div>

          {/* Raw Text Input Section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <span>پیست متن نامنظم سوالات (Bulk Text):</span>
              </label>
              <span className="text-[11px] text-slate-400">
                پشتیبانی از فرمت‌های کپی‌شده از PDF، وب‌سایت‌های APEUni یا تست‌های آزمایشی
              </span>
            </div>

            <textarea
              dir="ltr"
              rows={7}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste raw text here... Example:
Question 1: You recently moved into a new apartment...
Question 2: Your company is considering introducing flexible working hours..."
              className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs leading-relaxed focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
            />

            <div className="flex justify-end pt-1">
              <button
                type="button"
                disabled={isParsing || !rawText.trim()}
                onClick={handleParse}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white font-bold text-xs shadow-md transition disabled:opacity-50 cursor-pointer"
              >
                {isParsing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>در حال تفکیک و استخراج هوشمند با AI…</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <span>پردازش و استخراج هوشمند با AI</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Parsed Items Review Table */}
          {parsedItems.length > 0 && (
            <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 text-xs font-bold">
                    {parsedItems.length} سوال استخراج شد
                  </span>
                  <span className="text-xs text-slate-500">
                    می‌توانید اطلاعات هر سوال را قبل از ثبت نهایی ویرایش کنید:
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleAddEmptyRow}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>افزودن ردیف دستی</span>
                </button>
              </div>

              <div className="space-y-4">
                {parsedItems.map((item, idx) => (
                  <div
                    key={item.id || idx}
                    className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shadow-2xs space-y-3.5 relative group"
                  >
                    {/* Top Row: Meta Badges and Quick Selectors */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white font-bold flex items-center justify-center text-[11px]">
                          {idx + 1}
                        </span>

                        {/* Exam selector */}
                        <select
                          value={item.exam_type}
                          onChange={(e) => handleUpdateItem(idx, "exam_type", e.target.value)}
                          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-bold text-[11px]"
                        >
                          <option value="celpip">CELPIP</option>
                          <option value="pte">PTE Core</option>
                          <option value="tcf">TCF</option>
                          <option value="tef">TEF</option>
                        </select>

                        {/* Skill selector */}
                        <select
                          value={item.skill}
                          onChange={(e) => handleUpdateItem(idx, "skill", e.target.value)}
                          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-semibold text-[11px]"
                        >
                          <option value="writing">Writing</option>
                          <option value="speaking">Speaking</option>
                          <option value="reading">Reading</option>
                          <option value="listening">Listening</option>
                        </select>

                        {/* Difficulty */}
                        <select
                          value={item.difficulty}
                          onChange={(e) => handleUpdateItem(idx, "difficulty", e.target.value)}
                          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px]"
                        >
                          <option value="Easy">Easy</option>
                          <option value="Medium">Medium</option>
                          <option value="Hard">Hard</option>
                        </select>

                        {/* Frequency */}
                        <select
                          value={item.frequency}
                          onChange={(e) => handleUpdateItem(idx, "frequency", e.target.value)}
                          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px]"
                        >
                          <option value="High">تکرار بالا (High)</option>
                          <option value="Medium">تکرار متوسط (Med)</option>
                          <option value="Low">تکرار استاندارد (Low)</option>
                        </select>
                      </div>

                      {/* Remove Row Button */}
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(idx)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition cursor-pointer"
                        title="حذف این سوال از لیست"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Title & Task Code Row */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-0.5">
                          عنوان سوال (Title):
                        </label>
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) => handleUpdateItem(idx, "title", e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-0.5">
                          کد تسک (Task Code):
                        </label>
                        <input
                          type="text"
                          value={item.task_code}
                          onChange={(e) => handleUpdateItem(idx, "task_code", e.target.value)}
                          placeholder="e.g. celpip_w1, ra, di, tcf_ee1"
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Prompt Text Textarea */}
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 mb-0.5">
                        متن کامل صورت سوال (Prompt Text):
                      </label>
                      <textarea
                        dir="ltr"
                        rows={3}
                        value={item.prompt_text}
                        onChange={(e) => handleUpdateItem(idx, "prompt_text", e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-sans leading-relaxed focus:outline-none"
                      />
                    </div>

                    {/* Passage / Sample Answer Accordion/Row */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-0.5">
                          پاساژ / متن زمینه (Passage - در صورت وجود):
                        </label>
                        <textarea
                          dir="ltr"
                          rows={2}
                          value={item.passage_text || ""}
                          onChange={(e) => handleUpdateItem(idx, "passage_text", e.target.value)}
                          placeholder="اختیاری..."
                          className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-0.5">
                          پاسخ نمونه رسمی (Band 9 Sample Answer):
                        </label>
                        <textarea
                          dir="ltr"
                          rows={2}
                          value={item.sample_answer || ""}
                          onChange={(e) => handleUpdateItem(idx, "sample_answer", e.target.value)}
                          placeholder="اختیاری..."
                          className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Actions Bar */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition cursor-pointer"
          >
            انصراف و بستن
          </button>

          {parsedItems.length > 0 && (
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSaveAllToDatabase}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/25 transition cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    در حال ذخیره... ({saveProgress?.current} از {saveProgress?.total})
                  </span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>ذخیره همه در دیتابیس (Import All to Supabase)</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

