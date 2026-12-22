"use client";

import { getSupabaseClient } from "@/lib/supabase";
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
  const [sourceType, setSourceType] = useState<"official" | "recall" | "original">(
    ((initialData?.content as Record<string, unknown> | undefined)?.source_type as "official" | "recall" | "original") ||
      (initialData?.metadata?.source_type as "official" | "recall" | "original") ||
      (initialData?.is_prediction ? "recall" : "official")
  );
  const [questionNumber, setQuestionNumber] = useState(initialData?.question_number != null ? String(initialData.question_number) : "");
  const [isSaving, setIsSaving] = useState(false);
  const [imageUrl, setImageUrl] = useState<string>(initialData?.content?.image_url || "");
  const [audioUrl, setAudioUrl] = useState<string>(initialData?.content?.audio_url || "");
  const [videoUrl, setVideoUrl] = useState<string>(initialData?.content?.video_url || "");
  const [mediaBusy, setMediaBusy] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string>("");
  const isS5Task = String(taskCode || "").toLowerCase().includes("s5") || String(initialData?.task_code || "").toLowerCase().includes("s5");
  type S5Card = { title: string; price: string; specsText: string; image_url: string };
  const toS5Card = (o: Record<string, unknown> | undefined): S5Card => ({
    title: String(o?.title || o?.name || ""),
    price: String(o?.price || ""),
    specsText: Array.isArray(o?.specs || o?.bullets) ? ((o?.specs || o?.bullets) as string[]).join("\n") : "",
    image_url: String(o?.image_url || ""),
  });
  const initOpts = (initialData?.content as Record<string, unknown> | undefined)?.compare_options as Record<string, unknown>[] | undefined;
  const initCounter = (initialData?.content as Record<string, unknown> | undefined)?.compare_counter_option as Record<string, unknown> | undefined;
  const [s5Opts, setS5Opts] = useState<[S5Card, S5Card, S5Card]>([
    toS5Card(initOpts?.[0]),
    toS5Card(initOpts?.[1]),
    toS5Card(initCounter),
  ]);

  const handleUploadS5Image = async (file: File, idx: 0 | 1 | 2) => {
    const slot = idx === 0 ? "opt1" : idx === 1 ? "opt2" : "optC";
    setMediaBusy(slot);
    setMediaError("");
    try {
      const sb = getSupabaseClient();
      const token = (await sb?.auth.getSession())?.data.session?.access_token;
      if (!token) throw new Error("نشست ادمین یافت نشد.");
      const fd = new FormData();
      fd.append("file", file);
      fd.append("kind", "image");
      fd.append("questionId", initialData?.id || "new");
      fd.append("slot", slot);
      const res = await fetch("/api/admin/upload-exam-media", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const d = await res.json();
      if (!res.ok || !d?.success) throw new Error(d?.error || "آپلود ناموفق بود");
      setS5Opts((prev) => {
        const next = [...prev] as [S5Card, S5Card, S5Card];
        next[idx] = { ...next[idx], image_url: d.url };
        return next;
      });
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : "خطا در آپلود عکس کارت S5");
    } finally {
      setMediaBusy(null);
    }
  };

  const handleUploadMedia = async (file: File, kind: "image" | "audio" | "video") => {
    setMediaBusy(kind);
    setMediaError("");
    try {
      const sb = getSupabaseClient();
      const token = (await sb?.auth.getSession())?.data.session?.access_token;
      if (!token) throw new Error("نشست ادمین یافت نشد.");
      const fd = new FormData();
      fd.append("file", file);
      fd.append("kind", kind);
      fd.append("questionId", initialData?.id || "new");
      const res = await fetch("/api/admin/upload-exam-media", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const d = await res.json();
      if (!res.ok || !d?.success) throw new Error(d?.error || "آپلود ناموفق بود");
      if (kind === "image") setImageUrl(d.url);
      if (kind === "audio") setAudioUrl(d.url);
      if (kind === "video") setVideoUrl(d.url);
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : "خطا در آپلود فایل");
    } finally {
      setMediaBusy(null);
    }
  };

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
    const finalPrediction = Boolean(isPrediction);

    const newQuestion: ExamQuestion = {
      id: qId,
      exam_type: examType,
      skill,
      task_code: taskCode,
      task_title: activeTask?.title || "Custom Task",
      question_number: questionNumber.trim() || qId,
      title: title || activeTask?.title || "Untitled Question",
      difficulty,
      is_prediction: finalPrediction,
      content: {
        ...initialData?.content,
        source_type: sourceType,
        prompt_text: promptText,
        image_url: imageUrl || undefined,
        audio_url: audioUrl || undefined,
        video_url: videoUrl || undefined,
        ...(isS5Task ? {
          compare_options: [0, 1].map((i) => {
            const orig = (initOpts?.[i] || {}) as Record<string, unknown>;
            const card = s5Opts[i];
            const specsArr = card.specsText.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
            return { ...orig, id: String(orig.id || (i === 0 ? 'opt-a' : 'opt-b')), badge: String(orig.badge || (i === 0 ? 'Option A' : 'Option B')), title: card.title, name: card.title, price: card.price || "", specs: specsArr, bullets: specsArr, image_url: card.image_url || undefined };
          }),
          compare_counter_option: (() => {
            const orig = (initCounter || {}) as Record<string, unknown>;
            const card = s5Opts[2];
            const specsArr = card.specsText.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
            return { ...orig, id: String(orig.id || 'opt-c'), badge: String(orig.badge || 'Alternative Choice'), title: card.title, name: card.title, price: card.price || "", specs: specsArr, bullets: specsArr, image_url: card.image_url || undefined };
          })(),
        } : {}),
        passage_text: passageText,
        sample_answer: sampleAnswer,
        options: initialData?.content?.options,
      },
      metadata: {
        ...initialData?.metadata,
        frequency: finalPrediction ? "high" : "standard",
        source_type: sourceType,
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
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-4xl w-full flex flex-col overflow-hidden max-h-[92vh]">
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
        {(() => {
          const mc = ((initialData?.content || {}) as Record<string, any>);
          const imgs = [
            mc.image_url && { label: "تصویر سوال", url: mc.image_url },
            mc.option_a_image && { label: "گزینه A", url: mc.option_a_image },
            mc.option_b_image && { label: "گزینه B", url: mc.option_b_image },
            mc.compare_counter_option?.image_url && { label: "گزینه C", url: mc.compare_counter_option.image_url },
          ].filter(Boolean) as { label: string; url: string }[];
          const hasAudio = Boolean(mc.audio_url);
          const hasVideo = Boolean(mc.video_url);
          if (!imgs.length && !hasAudio && !hasVideo) return null;
          return (
            <div className="admin-media-preview mb-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 space-y-3">
              <div className="text-[11px] font-bold text-slate-500">پیش‌نمایش فایل‌های مدیا</div>
              {imgs.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {imgs.map((im, idx) => (
                    <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 space-y-1">
                      <div className="text-[10px] font-bold text-slate-500">{im.label}</div>
                      <img src={im.url} alt={im.label} className="max-h-48 w-full object-contain rounded-lg" />
                      <a href={im.url} target="_blank" rel="noreferrer" dir="ltr" className="block text-[10px] text-indigo-500 underline truncate">{im.url}</a>
                    </div>
                  ))}
                </div>
              )}
              {hasAudio && (
                <div className="space-y-1">
                  <div className="text-[10px] font-bold text-slate-500">فایل صوتی</div>
                  <audio controls src={mc.audio_url} className="w-full" />
                  <a href={mc.audio_url} target="_blank" rel="noreferrer" dir="ltr" className="block text-[10px] text-indigo-500 underline truncate">{mc.audio_url}</a>
                </div>
              )}
              {hasVideo && (
                <div className="space-y-1">
                  <div className="text-[10px] font-bold text-slate-500">فایل ویدیویی</div>
                  <video controls src={mc.video_url} className="w-full max-h-56 rounded-xl bg-black" />
                  <a href={mc.video_url} target="_blank" rel="noreferrer" dir="ltr" className="block text-[10px] text-indigo-500 underline truncate">{mc.video_url}</a>
                </div>
              )}
            </div>
          );
        })()}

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
            
          
          {isS5Task && (
            <div className="col-span-full w-full rounded-xl border border-amber-300/70 bg-amber-50/40 dark:bg-amber-950/20 p-3.5 space-y-3">
              <div className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
                ویرایشگر ۳ کارت مقایسه (Speaking Task 5 — Option A / B / C)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {([0, 1, 2] as const).map((idx) => {
                  const card = s5Opts[idx];
                  const slot = idx === 0 ? "opt1" : idx === 1 ? "opt2" : "optC";
                  const label = idx === 0 ? "Option A" : idx === 1 ? "Option B" : "Option C (مخالف)";
                  return (
                    <div key={idx} className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1.5">
                      <div className="text-[10px] font-extrabold text-slate-500">{label}</div>
                      {card.image_url && <img src={card.image_url} alt={card.title || label} className="w-full h-20 object-cover rounded" />}
                      <div className="flex gap-1">
                        <label className="flex-1 text-center px-2 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-bold cursor-pointer">
                          {mediaBusy === slot ? "..." : card.image_url ? "جایگزینی عکس" : "آپلود عکس"}
                          <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleUploadS5Image(e.target.files[0], idx)} />
                        </label>
                        {card.image_url && (
                          <button type="button" onClick={() => setS5Opts((prev) => { const n = [...prev] as [S5Card, S5Card, S5Card]; n[idx] = { ...n[idx], image_url: "" }; return n; })} className="px-2 py-1 rounded bg-rose-100 text-rose-700 text-[10px] font-bold cursor-pointer">
                            حذف
                          </button>
                        )}
                      </div>
                      <input type="text" dir="ltr" placeholder="Title" value={card.title} onChange={(e) => setS5Opts((prev) => { const n = [...prev] as [S5Card, S5Card, S5Card]; n[idx] = { ...n[idx], title: e.target.value }; return n; })} className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] bg-white dark:bg-slate-800" />
                      <input type="text" dir="ltr" placeholder="Price (optional)" value={card.price} onChange={(e) => setS5Opts((prev) => { const n = [...prev] as [S5Card, S5Card, S5Card]; n[idx] = { ...n[idx], price: e.target.value }; return n; })} className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] bg-white dark:bg-slate-800" />
                      <textarea rows={3} dir="ltr" placeholder="One spec per line..." value={card.specsText} onChange={(e) => setS5Opts((prev) => { const n = [...prev] as [S5Card, S5Card, S5Card]; n[idx] = { ...n[idx], specsText: e.target.value }; return n; })} className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[10px] bg-white dark:bg-slate-800" />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Direct Media Upload / Replace / Delete */}
          <div className="col-span-full w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-3">
            <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
              مدیریت مستقیم فایل‌های مدیا (عکس / صوت / ویدیو)
            </div>
            {mediaError && <div className="text-[11px] text-rose-600 font-bold">{mediaError}</div>}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">تصویر سوال</div>
                {imageUrl && <img src={imageUrl} alt="preview" className="w-full h-20 object-cover rounded" />}
                <div className="flex gap-1.5">
                  <label className="flex-1 text-center px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold cursor-pointer">
                    {mediaBusy === "image" ? "..." : imageUrl ? "جایگزینی" : "آپلود"}
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleUploadMedia(e.target.files[0], "image")} />
                  </label>
                  {imageUrl && (
                    <button type="button" onClick={() => setImageUrl("")} className="px-2 py-1 rounded bg-rose-100 text-rose-700 text-[11px] font-bold cursor-pointer">
                      حذف
                    </button>
                  )}
                </div>
              </div>

              <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">فایل صوتی</div>
                {audioUrl && <audio controls src={audioUrl} className="w-full h-8" />}
                <div className="flex gap-1.5">
                  <label className="flex-1 text-center px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold cursor-pointer">
                    {mediaBusy === "audio" ? "..." : audioUrl ? "جایگزینی" : "آپلود"}
                    <input type="file" accept="audio/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleUploadMedia(e.target.files[0], "audio")} />
                  </label>
                  {audioUrl && (
                    <button type="button" onClick={() => setAudioUrl("")} className="px-2 py-1 rounded bg-rose-100 text-rose-700 text-[11px] font-bold cursor-pointer">
                      حذف
                    </button>
                  )}
                </div>
              </div>

              <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">ویدیو (MP4)</div>
                {videoUrl && <video controls src={videoUrl} className="w-full h-20 rounded bg-black" />}
                <div className="flex gap-1.5">
                  <label className="flex-1 text-center px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer">
                    {mediaBusy === "video" ? "..." : videoUrl ? "جایگزینی" : "آپلود"}
                    <input type="file" accept="video/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleUploadMedia(e.target.files[0], "video")} />
                  </label>
                  {videoUrl && (
                    <button type="button" onClick={() => setVideoUrl("")} className="px-2 py-1 rounded bg-rose-100 text-rose-700 text-[11px] font-bold cursor-pointer">
                      حذف
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Row 6b: Order Number & Prediction Flag (All Exams) */}
          <div className="col-span-full w-full grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 items-end">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                شماره ترتیب سوال (برای پیش‌بینی: 29 به بالا)
              </label>
              <input
                type="text"
                dir="ltr"
                value={questionNumber}
                onChange={(e) => setQuestionNumber(e.target.value)}
                placeholder="مثلاً 29"
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
            </div>
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-amber-300/70 bg-amber-50/70 dark:bg-amber-900/20 text-xs font-bold text-amber-800 dark:text-amber-200 cursor-pointer">
              <input
                type="checkbox"
                checked={isPrediction}
                onChange={(e) => setIsPrediction(e.target.checked)}
                className="rounded border-amber-400"
              />
              <span>سوال پیش‌بینی / جدید (نمایش بعد از ۲۸ سوال ماک)</span>
            </label>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                نوع منبع سوال
              </label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as "official" | "recall" | "original")}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="official">رسمی</option>
                <option value="recall">تجربه قبلی</option>
                <option value="original">تالیفی</option>
              </select>
            </div>

          </div>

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

