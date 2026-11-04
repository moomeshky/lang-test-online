"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  EXAM_KEYS,
  EXAM_LABEL,
  SKILL_KEYS,
  SKILL_LABEL,
  getTasks,
  findTask,
  loadAllQuestions,
  saveQuestion,
  deleteQuestion,
  getSkillMeta,
  type ExamKey,
  type SkillKey,
  type Difficulty,
  type ExamQuestion,
} from "@/lib/questionsRepo";
import AdminLayout from "@/components/admin/AdminLayout";

function ImporterInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [examType, setExamType] = useState<ExamKey>(() => {
    const e = searchParams.get("exam") as ExamKey;
    return EXAM_KEYS.includes(e) ? e : "pte";
  });
  const [skill, setSkill] = useState<SkillKey>(() => {
    const s = searchParams.get("skill") as SkillKey;
    return SKILL_KEYS.includes(s) ? s : "speaking";
  });
  const [taskCode, setTaskCode] = useState<string>(() => {
    const t = searchParams.get("task");
    return t || "ra";
  });
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Sync URL query params if TopNav changes them
  useEffect(() => {
    const e = searchParams.get("exam") as ExamKey;
    const s = searchParams.get("skill") as SkillKey;
    const t = searchParams.get("task");
    if (e && EXAM_KEYS.includes(e)) setExamType(e);
    if (s && SKILL_KEYS.includes(s)) setSkill(s);
    if (t) setTaskCode(t);
  }, [searchParams]);

  const availableTasks = getTasks(examType, skill);

  useEffect(() => {
    if (
      availableTasks.length > 0 &&
      !availableTasks.some((t) => t.code === taskCode)
    ) {
      setTaskCode(availableTasks[0].code);
    }
  }, [availableTasks, taskCode]);

  // Existing Questions List for Management & Deletion
  const [allQuestions, setAllQuestions] = useState<ExamQuestion[]>([]);
  const [manageQuery, setManageQuery] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const refreshQuestions = async () => {
    const loaded = await loadAllQuestions();
    setAllQuestions(loaded);
  };

  useEffect(() => {
    void refreshQuestions();
  }, []);

  const scopedQuestions = useMemo(() => {
    const needle = manageQuery.trim().toLowerCase();
    return allQuestions.filter(
      (q) =>
        q.exam_type === examType &&
        q.skill === skill &&
        q.task_code === taskCode &&
        (!needle ||
          `${q.title} ${q.question_number} ${q.id}`
            .toLowerCase()
            .includes(needle))
    );
  }, [allQuestions, examType, skill, taskCode, manageQuery]);

  // Mode state
  const [activeTab, setActiveTab] = useState<"ai" | "manual">("ai");

  // AI Import Inputs
  const [rawText, setRawText] = useState("");
  const [imagePreview, setImagePreview] = useState<string>("");
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState("");

  // Question Form Fields
  const [questionNumber, setQuestionNumber] = useState("#101");
  const [title, setTitle] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty>("Medium");
  const [isPrediction, setIsPrediction] = useState(true);

  // Content Fields
  const [promptText, setPromptText] = useState("");
  const [passageText, setPassageText] = useState("");
  const [audioScript, setAudioScript] = useState("");
  const [optionsStr, setOptionsStr] = useState("");
  const [correctAnswer, setCorrectAnswer] = useState("");
  const [explanationFa, setExplanationFa] = useState("");
  const [sampleAnswer, setSampleAnswer] = useState("");

  // Saving state
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState("");

  const isReadAloud = taskCode === "ra" || taskCode === "read_aloud";

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleClipboardPaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) {
          const reader = new FileReader();
          reader.onloadend = () => {
            setImagePreview(reader.result as string);
          };
          reader.readAsDataURL(file);
        }
      }
    }
  };

  const handleAiParse = async () => {
    if (!rawText.trim() && !imagePreview) {
      setParseError(
        "لطفاً متن سوال را پیست کنید یا تصویری از سوال بارگذاری نمایید."
      );
      return;
    }
    setIsParsing(true);
    setParseError("");
    setSaveSuccessMsg("");

    try {
      const res = await fetch("/api/parse-question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawText: rawText.trim(),
          imageBase64: imagePreview,
          examType,
          skill,
          taskCode,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "خطا در پردازش هوشمند سوال");
      }

      if (data.question_number) setQuestionNumber(data.question_number);
      if (data.title) setTitle(data.title);
      if (data.difficulty) setDifficulty(data.difficulty);
      if (typeof data.is_prediction === "boolean")
        setIsPrediction(data.is_prediction);

      if (isReadAloud) {
        const resolvedPassage =
          data.passage_text ||
          data.prompt_text ||
          data.audio_script ||
          data.sample_answer ||
          "";
        setPassageText(resolvedPassage);
        setPromptText(resolvedPassage);
      } else {
        if (data.prompt_text) setPromptText(data.prompt_text);
        if (data.passage_text) setPassageText(data.passage_text);
      }

      if (data.audio_script) setAudioScript(data.audio_script);
      if (data.options && Array.isArray(data.options)) {
        setOptionsStr(data.options.join("\n"));
      }
      if (data.correct_answer) {
        setCorrectAnswer(
          Array.isArray(data.correct_answer)
            ? data.correct_answer.join(", ")
            : String(data.correct_answer)
        );
      }
      if (data.explanation_fa) setExplanationFa(data.explanation_fa);
      if (data.sample_answer) setSampleAnswer(data.sample_answer);

      setActiveTab("manual");
    } catch (err) {
      setParseError(err instanceof Error ? err.message : "خطا در پردازش سوال");
    } finally {
      setIsParsing(false);
    }
  };

  const handleSaveQuestion = async () => {
    if (!title.trim()) {
      setParseError("لطفاً عنوان سوال را وارد کنید.");
      return;
    }

    setIsSaving(true);
    setParseError("");
    setSaveSuccessMsg("");

    const currentTask = findTask(taskCode);
    const cleanNum = questionNumber.replace(/[^a-zA-Z0-9_-]/g, "");
    const id = `${examType}-${taskCode}-${cleanNum || Date.now()}`;

    const optionsArray = optionsStr
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    const raText = isReadAloud
      ? passageText.trim() ||
        promptText.trim() ||
        audioScript.trim() ||
        sampleAnswer.trim()
      : "";

    const questionObj: ExamQuestion = {
      id,
      exam_type: examType,
      skill,
      task_code: taskCode,
      task_title: currentTask?.title || taskCode,
      question_number: questionNumber.startsWith("#")
        ? questionNumber
        : `#${questionNumber}`,
      title: title.trim(),
      difficulty,
      is_prediction: (examType === "pte" || (examType as string) === "pte-core") ? isPrediction : false,
      content: {
        passage_text: isReadAloud
          ? raText || undefined
          : passageText.trim() || undefined,
        prompt_text: isReadAloud
          ? raText || undefined
          : promptText.trim() || undefined,
        audio_script: audioScript.trim() || undefined,
        options: optionsArray.length > 0 ? optionsArray : undefined,
        correct_answer: correctAnswer.trim() || undefined,
        explanation_fa: explanationFa.trim() || undefined,
        sample_answer: sampleAnswer.trim() || undefined,
      },
      prep_seconds: currentTask?.prep,
      duration_seconds: currentTask?.duration,
      min_words: currentTask?.min,
      max_words: currentTask?.max,
    };

    const res = await saveQuestion(questionObj);
    await refreshQuestions();
    setIsSaving(false);

    if (res.local) {
      setSaveSuccessMsg(
        res.remote
          ? "✅ سوال با موفقیت در Supabase و حافظه محلی ذخیره شد!"
          : "✅ سوال در حافظه محلی ذخیره شد."
      );
      setTimeout(() => {
        if (!isMounted) return;
        router.push(`/practice/${examType}/${skill}/${encodeURIComponent(id)}`);
      }, 900);
    } else {
      setParseError(res.error || "خطا در ذخیره سوال");
    }
  };

  const handleDeleteQuestion = async (id: string, qTitle: string) => {
    if (
      typeof window !== "undefined" &&
      !window.confirm(`آیا از حذف دائمی سوال «${qTitle}» مطمئن هستید؟`)
    ) {
      return;
    }
    setDeletingId(id);
    await deleteQuestion(id);
    setAllQuestions((prev) => prev.filter((item) => item.id !== id));
    setDeletingId(null);
  };

  return (
    <div
      className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6"
      onPaste={handleClipboardPaste}
    >
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">
          استودیو ورود و مدیریت سوالات
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          سوالات را از سایت‌های خارجی کپی کنید یا اسکرین‌شات را مستقیم اینجا{" "}
          <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-xs font-mono">
            Ctrl+V
          </kbd>{" "}
          کنید تا با هوش مصنوعی استخراج و ذخیره شود.
        </p>
      </header>

      {/* Selectors card */}
      <div className="ui-card !p-5 dark:!bg-slate-900 dark:!border-slate-800 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              آزمون (Exam)
            </label>
            <select
              value={examType}
              onChange={(e) => setExamType(e.target.value as ExamKey)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-semibold"
            >
              {EXAM_KEYS.map((k) => (
                <option key={k} value={k}>
                  {EXAM_LABEL[k]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              مهارت (Skill)
            </label>
            <select
              value={skill}
              onChange={(e) => setSkill(e.target.value as SkillKey)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-semibold"
            >
              {SKILL_KEYS.map((s) => {
                const meta = getSkillMeta(s, examType);
                return (
                  <option key={s} value={s}>
                    {meta.title} ({meta.subFa})
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {/* Sleek Horizontal Task Selector Pills */}
        <div>
          <label className="block text-xs font-bold text-slate-500 mb-1.5">
            نوع تسک (Task Type):
          </label>
          <div className="ltr-box flex overflow-x-auto gap-2 py-1.5 px-1 scrollbar-none items-center">
            {availableTasks.map((t) => {
              const active = t.code === taskCode;
              const count = allQuestions.filter(
                (q) =>
                  q.exam_type === examType &&
                  q.skill === skill &&
                  q.task_code === t.code
              ).length;
              return (
                <button
                  key={t.code}
                  type="button"
                  onClick={() => setTaskCode(t.code)}
                  className={`shrink-0 whitespace-nowrap inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition border cursor-pointer ${
                    active
                      ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                      : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-400"
                  }`}
                >
                  <span>{t.title}</span>
                  <span
                    className={`text-[11px] px-1.5 py-0.5 rounded-full font-bold ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-slate-200/70 dark:bg-slate-800 text-slate-500"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {(examType === "pte" || (examType as string) === "pte-core") && (
          <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="flex items-center gap-2 text-xs font-bold text-orange-600 dark:text-orange-400 cursor-pointer">
              <input
                type="checkbox"
                checked={isPrediction}
                onChange={(e) => setIsPrediction(e.target.checked)}
                className="rounded w-4 h-4 text-orange-600 focus:ring-orange-500"
              />
              🔥 نشان‌گذاری به عنوان سوال پیش‌بینی ماه (Core P / Prediction)
            </label>
          </div>
        )}
      </div>

      {/* Mode selection tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("ai")}
          className={`px-4 py-2 rounded-xl text-sm font-bold transition cursor-pointer ${
            activeTab === "ai"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          ✨ حالت A: استخراج هوشمند با AI (متن یا اسکرین‌شات)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("manual")}
          className={`px-4 py-2 rounded-xl text-sm font-bold transition cursor-pointer ${
            activeTab === "manual"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          ✍️ حالت B: فرم دستی / ویرایش نهایی
        </button>
      </div>

      {/* Mode A: AI Importer */}
      {activeTab === "ai" && (
        <div className="ui-card dark:!bg-slate-900 dark:!border-slate-800 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">
              متن خام کپی شده از سایت آزمون (Raw Text):
            </label>
            <textarea
              dir="ltr"
              rows={6}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste raw text from APEUni or other exam mock test here..."
              className="ltr-box w-full p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">
              یا اسکرین‌شات از سوال (انتخاب فایل یا Paste مستقیم با Ctrl+V):
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="file"
                accept="image/*"
                onChange={handleImageChange}
                className="text-xs text-slate-500 file:me-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
              />
              {imagePreview && (
                <button
                  type="button"
                  onClick={() => setImagePreview("")}
                  className="text-xs text-rose-600 font-semibold cursor-pointer"
                >
                  ✕ پاک کردن تصویر
                </button>
              )}
            </div>
            {imagePreview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imagePreview}
                alt="Uploaded question"
                className="mt-3 max-h-52 rounded-xl border border-slate-200 dark:border-slate-700 object-contain"
              />
            )}
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-rose-500">{parseError}</span>
            <button
              type="button"
              disabled={isParsing}
              onClick={handleAiParse}
              className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition disabled:opacity-60 cursor-pointer"
            >
              {isParsing
                ? "⏳ در حال استخراج و ساختاربندی با AI..."
                : "✨ استخراج هوشمند و فرمت‌بندی با AI"}
            </button>
          </div>
        </div>
      )}

      {/* Mode B: Manual / Final Review Form */}
      {activeTab === "manual" && (
        <div className="ui-card dark:!bg-slate-900 dark:!border-slate-800 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                شماره / شناسه سوال
              </label>
              <input
                dir="ltr"
                value={questionNumber}
                onChange={(e) => setQuestionNumber(e.target.value)}
                placeholder="#338"
                className="ltr-box w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                عنوان سوال (Title)
              </label>
              <input
                dir="ltr"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Parent Teacher Conferences"
                className="ltr-box w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                سطح دشواری
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              {isReadAloud
                ? "متن کامل روانخوانی (Read Aloud Passage Text — در هر دو فیلد passage_text و prompt_text ذخیره می‌شود):"
                : "متن کامل ریدینگ یا جاهای خالی با {{1}} (Passage Text):"}
            </label>
            <textarea
              dir="ltr"
              rows={5}
              value={passageText}
              onChange={(e) => {
                setPassageText(e.target.value);
                if (isReadAloud) setPromptText(e.target.value);
              }}
              placeholder="Main reading passage or Read Aloud paragraph..."
              className="ltr-box w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-base leading-relaxed"
            />
          </div>

          {!isReadAloud && (
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                صورت سوال / متن پرامپت (Prompt Text):
              </label>
              <textarea
                dir="ltr"
                rows={3}
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                placeholder="The main task prompt or question statement..."
                className="ltr-box w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              متن صوتی / دیکته / جمله تکرار (Audio Script):
            </label>
            <textarea
              dir="ltr"
              rows={2}
              value={audioScript}
              onChange={(e) => setAudioScript(e.target.value)}
              placeholder="Transcript used for TTS audio synthesis or dictation..."
              className="ltr-box w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                گزینه‌های چهارگزینه‌ای (هر گزینه در یک سطر):
              </label>
              <textarea
                dir="ltr"
                rows={3}
                value={optionsStr}
                onChange={(e) => setOptionsStr(e.target.value)}
                placeholder="Option A&#10;Option B&#10;Option C&#10;Option D"
                className="ltr-box w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">
                پاسخ صحیح (Correct Answer):
              </label>
              <textarea
                dir="ltr"
                rows={3}
                value={correctAnswer}
                onChange={(e) => setCorrectAnswer(e.target.value)}
                placeholder="The exact correct word, option text, or sentence..."
                className="ltr-box w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              پاسخ تشریحی به زبان فارسی (Persian Explanation):
            </label>
            <textarea
              dir="rtl"
              rows={3}
              value={explanationFa}
              onChange={(e) => setExplanationFa(e.target.value)}
              placeholder="توضیح فارسی برای نکات گرامری، دایره واژگان یا تله‌های تستی..."
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">
              نمونه پاسخ عالی (Band 9 / CLB 10 / C1 Model Answer):
            </label>
            <textarea
              dir="ltr"
              rows={4}
              value={sampleAnswer}
              onChange={(e) => setSampleAnswer(e.target.value)}
              placeholder="Exemplary model answer for reference..."
              className="ltr-box w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div>
              {parseError && (
                <span className="text-xs text-rose-500">{parseError}</span>
              )}
              {saveSuccessMsg && (
                <span className="text-xs text-emerald-600 font-bold">
                  {saveSuccessMsg}
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSaveQuestion}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold shadow-sm transition disabled:opacity-60 cursor-pointer"
            >
              {isSaving ? "⏳ در حال ذخیره سوال..." : "💾 ذخیره در بانک سوالات"}
            </button>
          </div>
        </div>
      )}

      {/* Existing Questions Management & Deletion List */}
      <section className="ui-card dark:!bg-slate-900 dark:!border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h2 className="text-base font-bold">
              🗂 مدیریت سوالات موجود در این تسک ({scopedQuestions.length})
            </h2>
            <p className="text-xs text-slate-500">
              با کلیک روی «حذف»، سوال از جدول{" "}
              <code className="font-mono">exam_questions</code> در Supabase و
              بانک محلی برای همیشه حذف می‌شود.
            </p>
          </div>
          <input
            value={manageQuery}
            onChange={(e) => setManageQuery(e.target.value)}
            placeholder="جستجو در سوالات این تسک…"
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />
        </div>

        {scopedQuestions.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            سوالی در این تسک وجود ندارد.
          </p>
        ) : (
          <ul className="space-y-2 max-h-96 overflow-y-auto pe-1">
            {scopedQuestions.map((q) => (
              <li
                key={q.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40"
              >
                <Link
                  href={`/practice/${q.exam_type}/${q.skill}/${encodeURIComponent(q.id)}`}
                  className="ltr-box flex items-center gap-2.5 min-w-0 flex-1 hover:text-indigo-600 transition"
                >
                  <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-xs font-mono shrink-0">
                    {q.question_number}
                  </span>
                  <span className="text-sm font-semibold truncate">
                    {q.title}
                  </span>
                  {(q.exam_type === "pte" || (q.exam_type as string) === "pte-core") && q.is_prediction && (
                    <span className="px-2 py-0.5 rounded-md bg-orange-50 text-orange-600 text-[11px] font-semibold border border-orange-100 shrink-0">
                      🔥 Core P
                    </span>
                  )}
                </Link>

                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    href={`/practice/${q.exam_type}/${q.skill}/${encodeURIComponent(q.id)}`}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  >
                    مشاهده
                  </Link>
                  <button
                    type="button"
                    disabled={deletingId === q.id}
                    onClick={() => handleDeleteQuestion(q.id, q.title)}
                    className="px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/40 hover:bg-rose-600 hover:text-white text-rose-600 dark:text-rose-300 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                  >
                    {deletingId === q.id ? "…" : "🗑 حذف"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function QuestionImporterPage() {
  return (
    <AdminLayout activeTab="import">
      <Suspense fallback={<div className="p-8 text-sm text-slate-500">…</div>}>
        <ImporterInner />
      </Suspense>
    </AdminLayout>
  );
}
