"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Sparkles,
  Save,
  Trash2,
  Edit3,
  PlusCircle,
  ExternalLink,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  Search,
  RotateCcw,
  Upload,
  Send,
  Loader2,
} from "lucide-react";
import {
  EXAM_KEYS,
  EXAM_LABEL,
  SKILL_KEYS,
  getTasks,
  findTask,
  loadAllQuestions,
  saveQuestion,
  deleteQuestion,
  getSkillMeta,
  canonicalTaskCode,
  isVisualTaskCode,
  getDefaultVisualInstruction,
  type ExamKey,
  type SkillKey,
  type Difficulty,
  type ExamQuestion,
} from "@/lib/questionsRepo";
import AdminLayout from "@/components/admin/AdminLayout";
import ExamTaskBar from "@/components/practice/ExamTaskBar";
import { getSupabaseClient } from "@/lib/supabase";

/**
 * فشرده‌سازی تصویر در سمت مرورگر (Canvas WebP/JPEG) تا حجم زیر 120KB بماند و بدون خطا در دیتابیس/کش ذخیره شود
 */
async function compressImageDataUrl(
  dataUrl: string,
  maxWidth = 950,
  quality = 0.82
): Promise<string> {
  if (typeof window === "undefined" || !dataUrl.startsWith("data:image/")) {
    return dataUrl;
  }
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      try {
        let width = img.width;
        let height = img.height;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        let compressed = canvas.toDataURL("image/webp", quality);
        if (!compressed || compressed.length >= dataUrl.length) {
          compressed = canvas.toDataURL("image/jpeg", quality);
        }
        resolve(compressed || dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * استخراج خودکار تیتر کوتاه ۳ تا ۵ کلمه‌ای از متن انگلیسی در صورتی که عنوان خالی یا مساوی کل متن باشد
 */
function buildSmartTitleFromText(text: string, taskCode: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return `${taskCode.toUpperCase()} Practice Item`;

  const stopWords = new Set([
    "the",
    "a",
    "an",
    "in",
    "on",
    "at",
    "to",
    "for",
    "of",
    "is",
    "are",
    "was",
    "were",
    "it",
    "this",
    "that",
    "hundreds",
    "millions",
    "many",
    "most",
    "some",
    "during",
    "when",
  ]);

  const firstClause = clean.split(/[.!?;,—–-]/)[0].trim();
  const words = firstClause
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean);

  const meaningful = words.filter((w) => !stopWords.has(w.toLowerCase()));
  const selected = (meaningful.length >= 3 ? meaningful : words).slice(0, 4);

  const titleCap = selected
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");

  return titleCap || `${taskCode.toUpperCase()} Passage`;
}

/**
 * ساخت لینک صحیح صفحه تمرین بر اساس ساختار روتینگ پلتفرم
 */
function getPracticeHref(
  exam: ExamKey,
  skill: SkillKey,
  taskCode: string,
  indexInTask: number
): string {
  if (exam === "pte") {
    const pteSlugMap: Record<string, string> = {
      ra: "read_aloud",
      rs: "repeat_sentence",
      di: "describe_image",
      rts: "respond_situation",
      asq: "answer_short_question",
      swt: "summarize_written_text",
      we: "write_email",
    };
    const slug = pteSlugMap[taskCode] || taskCode;
    return `/practice/pte-core/${skill}/${slug}?q=${Math.max(0, indexInTask)}`;
  }
  return `/practice/${exam}/${skill}/${taskCode}?q=${Math.max(0, indexInTask)}`;
}

function ImporterStudioInner() {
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
    return searchParams.get("task") || "ra";
  });

  const availableTasks = getTasks(examType, skill);

  useEffect(() => {
    if (
      availableTasks.length > 0 &&
      !availableTasks.some((t) => t.code === taskCode)
    ) {
      setTaskCode(availableTasks[0].code);
    }
  }, [availableTasks, taskCode]);

  const [allQuestions, setAllQuestions] = useState<ExamQuestion[]>([]);
  const [manageQuery, setManageQuery] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  // فیلدهای ورودی AI
  const [rawText, setRawText] = useState("");
  const [imagePreview, setImagePreview] = useState<string>("");
  const [isParsing, setIsParsing] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: "error" | "success" | "info";
    text: string;
  } | null>(null);

  // فیلدهای فرم سوال
  const [questionNumber, setQuestionNumber] = useState("#101");
  const [title, setTitle] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty>("Medium");
  const [isPrediction, setIsPrediction] = useState(true);
  const [passageText, setPassageText] = useState("");
  const [promptText, setPromptText] = useState("");
  const [audioScript, setAudioScript] = useState("");
  const [optionsStr, setOptionsStr] = useState("");
  const [correctAnswer, setCorrectAnswer] = useState("");
  const [explanationFa, setExplanationFa] = useState("");
  const [sampleAnswer, setSampleAnswer] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [keyPointsStr, setKeyPointsStr] = useState("");
  const [attachImageToQuestion, setAttachImageToQuestion] = useState(() =>
    isVisualTaskCode(taskCode)
  );
  const [isSaving, setIsSaving] = useState(false);

  const isVisualTask = isVisualTaskCode(taskCode);

  useEffect(() => {
    const visual = isVisualTaskCode(taskCode);
    if (!editingId) {
      setAttachImageToQuestion(visual);
      if (visual && !promptText.trim() && !passageText.trim()) {
        const defInstr = getDefaultVisualInstruction(examType, taskCode);
        setPromptText(defInstr);
        setPassageText(defInstr);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskCode, examType, editingId]);

  const refreshQuestions = async () => {
    const loaded = await loadAllQuestions(undefined, {
      columns: "full",
      force: true,
    });
    setAllQuestions(loaded);
  };

  useEffect(() => {
    void refreshQuestions();
  }, []);

  const adminTaskCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of availableTasks) {
      counts[t.code] = allQuestions.filter(
        (q) =>
          q.exam_type === examType &&
          q.skill === skill &&
          canonicalTaskCode(q.task_code, examType, skill) === t.code
      ).length;
    }
    return counts;
  }, [availableTasks, allQuestions, examType, skill]);

  const scopedQuestions = useMemo(() => {
    const needle = manageQuery.trim().toLowerCase();
    return allQuestions.filter((q) => {
      const matchTask =
        q.exam_type === examType &&
        q.skill === skill &&
        (q.task_code === taskCode ||
          canonicalTaskCode(q.task_code, examType, skill) === taskCode);
      if (!matchTask) return false;
      if (!needle) return true;
      const hay = `${q.title} ${q.question_number} ${q.content?.passage_text || ""} ${q.content?.prompt_text || ""}`.toLowerCase();
      return hay.includes(needle);
    });
  }, [allQuestions, examType, skill, taskCode, manageQuery]);

  // محاسبه خودکار شماره سوال بعدی هنگام تغییر تسک یا اضافه شدن سوال جدید
  const computeNextQuestionNumber = useMemo(() => {
    let maxNum = 100;
    scopedQuestions.forEach((q) => {
      const m = (q.question_number || "").match(/\d+/);
      if (m) {
        const val = parseInt(m[0], 10);
        if (val >= maxNum && val < 99999) maxNum = val;
      }
    });
    return `#${maxNum + 1}`;
  }, [scopedQuestions]);

  useEffect(() => {
    if (!editingId) {
      setQuestionNumber(computeNextQuestionNumber);
    }
  }, [computeNextQuestionNumber, editingId, taskCode]);

  const isReadAloud = taskCode === "ra" || taskCode === "read_aloud";
  const isAsq = taskCode === "asq" || taskCode === "answer_short_question";
  const isRepeatOrShort =
    taskCode === "rs" ||
    taskCode === "repeat_sentence" ||
    isAsq ||
    taskCode === "wfd";
  const isMcqOrFib = skill === "reading" || skill === "listening";

  const resetFormForNew = () => {
    setEditingId(null);
    setRawText("");
    setImagePreview("");
    setImageUrl("");
    setKeyPointsStr("");
    const visual = isVisualTaskCode(taskCode);
    setAttachImageToQuestion(visual);
    setQuestionNumber(computeNextQuestionNumber);
    setTitle("");
    setDifficulty("Medium");
    setIsPrediction(examType === "pte");
    const defInstr = visual ? getDefaultVisualInstruction(examType, taskCode) : "";
    setPassageText(defInstr);
    setPromptText(defInstr);
    setAudioScript("");
    setOptionsStr("");
    setCorrectAnswer("");
    setExplanationFa("");
    setSampleAnswer("");
    setStatusBanner(null);
  };

  const handleLoadForEdit = (q: ExamQuestion) => {
    setEditingId(q.id);
    setQuestionNumber(q.question_number || "#101");
    setTitle(q.title || "");
    setDifficulty(q.difficulty || "Medium");
    setIsPrediction(Boolean(q.is_prediction));
    const pText = q.content?.passage_text || q.content?.prompt_text || "";
    setPassageText(pText);
    setPromptText(q.content?.prompt_text || pText);
    setAudioScript(q.content?.audio_script || "");
    setOptionsStr(
      Array.isArray(q.content?.options) ? q.content.options.join("\n") : ""
    );
    setCorrectAnswer(
      Array.isArray(q.content?.correct_answer)
        ? q.content.correct_answer.join(", ")
        : q.content?.correct_answer || ""
    );
    setExplanationFa(q.content?.explanation_fa || "");
    setSampleAnswer(q.content?.sample_answer || "");
    const existingImg = q.content?.image_url || q.metadata?.image_url || "";
    setImageUrl(existingImg);
    setImagePreview(existingImg);
    setAttachImageToQuestion(Boolean(existingImg || isVisualTaskCode(q.task_code)));
    const existingKp =
      q.content?.image_key_elements || q.content?.key_points || [];
    setKeyPointsStr(Array.isArray(existingKp) ? existingKp.join("\n") : "");
    setStatusBanner({
      type: "info",
      text: `در حال ویرایش سوال ${q.question_number} (${q.title})`,
    });
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const rawDataUrl = reader.result as string;
        setImagePreview(rawDataUrl);
        if (isVisualTaskCode(taskCode) || attachImageToQuestion) {
          const compressed = await compressImageDataUrl(rawDataUrl);
          setImageUrl(compressed);
        }
        if (isVisualTaskCode(taskCode) && !promptText.trim()) {
          const defInstr = getDefaultVisualInstruction(examType, taskCode);
          setPromptText(defInstr);
          setPassageText(defInstr);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDirectVisualUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const rawDataUrl = reader.result as string;
        const compressed = await compressImageDataUrl(rawDataUrl);
        setImageUrl(compressed);
        setImagePreview(rawDataUrl);
        setAttachImageToQuestion(true);
        if (isVisualTaskCode(taskCode) && !promptText.trim()) {
          const defInstr = getDefaultVisualInstruction(examType, taskCode);
          setPromptText(defInstr);
          setPassageText(defInstr);
        }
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
          reader.onloadend = async () => {
            const rawDataUrl = reader.result as string;
            setImagePreview(rawDataUrl);
            if (isVisualTaskCode(taskCode) || attachImageToQuestion) {
              const compressed = await compressImageDataUrl(rawDataUrl);
              setImageUrl(compressed);
            }
            if (isVisualTaskCode(taskCode) && !promptText.trim()) {
              const defInstr = getDefaultVisualInstruction(examType, taskCode);
              setPromptText(defInstr);
              setPassageText(defInstr);
            }
            setStatusBanner({
              type: "info",
              text:
                isVisualTaskCode(taskCode) || attachImageToQuestion
                  ? "🖼️ تصویر سوال فشرده‌سازی و پیوست شد! اکنون روی «استخراج هوشمند با AI» کلیک کنید تا نکات کلیدی، تیتر و نمونه پاسخ تولید شود."
                  : "تصویر اسکرین‌شات دریافت شد. روی دکمه «استخراج هوشمند با AI» کلیک کنید.",
            });
          };
          reader.readAsDataURL(file);
        }
      }
    }
  };

  const handleAiParse = async () => {
    if (!rawText.trim() && !imagePreview) {
      setStatusBanner({
        type: "error",
        text: "لطفاً متن سوال را وارد کنید یا اسکرین‌شات را با Ctrl+V پیست نمایید.",
      });
      return;
    }

    setIsParsing(true);
    setStatusBanner(null);

    try {
      const shouldPreserveImage =
        isVisualTaskCode(taskCode) || attachImageToQuestion;

      if (imagePreview && shouldPreserveImage && !imageUrl) {
        const compressed = await compressImageDataUrl(imagePreview);
        setImageUrl(compressed);
      }

      const supabase = getSupabaseClient();
      const session = supabase ? (await supabase.auth.getSession()).data.session : null;

      const res = await fetch("/api/parse-question", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          rawText: rawText.trim(),
          imageBase64: imagePreview,
          examType,
          skill,
          taskCode,
          preserveImageAsQuestion: shouldPreserveImage,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "خطا در استخراج سوال با هوش مصنوعی");
      }

      const defaultVisualPrompt = shouldPreserveImage
        ? getDefaultVisualInstruction(examType, taskCode)
        : "";

      const extractedPassage = (
        data.passage_text ||
        data.prompt_text ||
        data.audio_script ||
        rawText ||
        defaultVisualPrompt ||
        ""
      ).trim();

      // تضمین ساخت عنوان کوتاه و تمیز (هرگز کل متن در عنوان قرار نمی‌گیرد)
      const rawCandidateTitle = (data.title || "").trim();
      const smartTitle =
        rawCandidateTitle &&
        rawCandidateTitle.split(/\s+/).length <= 8 &&
        rawCandidateTitle.length < 65 &&
        !rawCandidateTitle.toLowerCase().includes("practice question")
          ? rawCandidateTitle
          : buildSmartTitleFromText(extractedPassage, taskCode);

      setTitle(smartTitle);
      if (!editingId) {
        setQuestionNumber(computeNextQuestionNumber);
      }
      if (data.difficulty && ["Easy", "Medium", "Hard"].includes(data.difficulty)) {
        setDifficulty(data.difficulty as Difficulty);
      }

      if (isReadAloud) {
        setPassageText(extractedPassage);
        setPromptText(extractedPassage);
      } else if (isRepeatOrShort) {
        setAudioScript(data.audio_script || extractedPassage);
        setPromptText(extractedPassage);
      } else {
        setPassageText(data.passage_text || extractedPassage);
        setPromptText(data.prompt_text || extractedPassage);
      }

      if (Array.isArray(data.key_points) && data.key_points.length > 0) {
        setKeyPointsStr(data.key_points.join("\n"));
      }

      if (Array.isArray(data.options) && data.options.length > 0) {
        setOptionsStr(data.options.join("\n"));
      }
      if (data.correct_answer) {
        setCorrectAnswer(
          Array.isArray(data.correct_answer)
            ? data.correct_answer.join(", ")
            : String(data.correct_answer)
        );
      }
      setExplanationFa(
        data.explanation_fa ||
          "در پاسخ به این سوال، به پوشش نکات کلیدی، ساختار منسجم و روانی کلام دقت کنید."
      );
      if (data.sample_answer && !isReadAloud) {
        setSampleAnswer(data.sample_answer);
      }

      setStatusBanner({
        type: "success",
        text: shouldPreserveImage
          ? "✨ تحلیل تصویری با Vision AI انجام شد! تصویر سوال، نکات کلیدی روبریک و نمونه پاسخ در ستون چپ آماده ذخیره هستند."
          : "✨ استخراج هوشمند انجام شد! تمام فیلدها در ستون سمت چپ آماده بررسی و ذخیره هستند.",
      });
    } catch (err) {
      setStatusBanner({
        type: "error",
        text: err instanceof Error ? err.message : "خطا در پردازش سوال",
      });
    } finally {
      setIsParsing(false);
    }
  };

  const handleSaveQuestion = async () => {
    const fallbackVisualText =
      imageUrl.trim() || isVisualTaskCode(taskCode)
        ? getDefaultVisualInstruction(examType, taskCode)
        : "";

    const mainBodyText = (
      passageText.trim() ||
      promptText.trim() ||
      audioScript.trim() ||
      rawText.trim() ||
      fallbackVisualText
    ).trim();

    if (!mainBodyText && !imageUrl.trim()) {
      setStatusBanner({
        type: "error",
        text: "متن اصلی یا تصویر سوال نمی‌تواند خالی باشد.",
      });
      return;
    }

    setIsSaving(true);
    setStatusBanner(null);

    const currentTask = findTask(taskCode);
    const finalQuestionNum = questionNumber.trim().startsWith("#")
      ? questionNumber.trim()
      : `#${questionNumber.trim() || "101"}`;

    const cleanNum = finalQuestionNum.replace(/[^a-zA-Z0-9_-]/g, "");
    const id = editingId || `${examType}-${taskCode}-${cleanNum}-${Date.now().toString().slice(-4)}`;

    // اگر کاربر عنوان را دستی پاک کرده یا کل پاراگراف را در عنوان کپی کرده بود، خودکار کوتاهش کن
    const finalTitle =
      title.trim() && title.trim().split(/\s+/).length <= 8
        ? title.trim()
        : buildSmartTitleFromText(mainBodyText, taskCode);

    const optionsArray = optionsStr
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    const keyPointsArray = keyPointsStr
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    const finalImageUrl = imageUrl.trim() || undefined;

    const questionObj: ExamQuestion = {
      id,
      exam_type: examType,
      skill,
      task_code: taskCode,
      task_title: currentTask?.title || taskCode.toUpperCase(),
      question_number: finalQuestionNum,
      title: finalTitle,
      difficulty,
      is_prediction: examType === "pte" ? isPrediction : false,
      content: {
        passage_text: isReadAloud
          ? mainBodyText
          : passageText.trim() || mainBodyText,
        prompt_text: isReadAloud
          ? mainBodyText
          : promptText.trim() || mainBodyText,
        audio_script: isRepeatOrShort
          ? audioScript.trim() || mainBodyText
          : audioScript.trim() || undefined,
        image_url: finalImageUrl,
        image_key_elements:
          keyPointsArray.length > 0 ? keyPointsArray : undefined,
        key_points: keyPointsArray.length > 0 ? keyPointsArray : undefined,
        options: optionsArray.length > 0 ? optionsArray : undefined,
        correct_answer:
          correctAnswer.trim() ||
          (isAsq && sampleAnswer.trim() ? sampleAnswer.trim() : undefined),
        explanation_fa:
          explanationFa.trim() ||
          "به تلفظ صحیح کلمات چندسیلابی و روانی کلام توجه ویژه داشته باشید.",
        sample_answer: isReadAloud
          ? mainBodyText
          : sampleAnswer.trim() ||
            (isAsq && correctAnswer.trim() ? correctAnswer.trim() : undefined),
      },
      metadata: finalImageUrl ? { image_url: finalImageUrl } : undefined,
      prep_seconds: currentTask?.prep ?? (isReadAloud ? 35 : 25),
      duration_seconds: currentTask?.duration ?? 40,
      min_words: currentTask?.min,
      max_words: currentTask?.max,
    };

    const res = await saveQuestion(questionObj);
    await refreshQuestions();
    setIsSaving(false);

    if (res.local) {
      setStatusBanner({
        type: "success",
        text: res.remote
          ? `✅ سوال «${finalTitle}» (${finalQuestionNum}) با موفقیت در دیتابیس Supabase ذخیره شد!`
          : `✅ سوال «${finalTitle}» در حافظه مرورگر ذخیره شد.`,
      });
      setEditingId(null);
      setRawText("");
      setImagePreview("");
      setImageUrl("");
      setKeyPointsStr("");
      setTitle("");
      const defInstr = isVisualTaskCode(taskCode)
        ? getDefaultVisualInstruction(examType, taskCode)
        : "";
      setPassageText(defInstr);
      setPromptText(defInstr);
      setAudioScript("");
      setSampleAnswer("");
    } else {
      setStatusBanner({
        type: "error",
        text: res.error || "خطا در ذخیره‌سازی سوال",
      });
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
    if (editingId === id) {
      resetFormForNew();
    }
    setDeletingId(null);
  };


  const [tgChannel, setTgChannel] = useState("");
  const [tgExamType, setTgExamType] = useState<"celpip" | "pte_core">("celpip");
  const [tgPages, setTgPages] = useState(2);
  const [tgBusy, setTgBusy] = useState(false);
  const [tgResult, setTgResult] = useState<{ ok: boolean; text: string } | null>(null);

  const tgHeaders = async () => {
    const supabase = getSupabaseClient();
    const token = (await supabase?.auth.getSession())?.data.session?.access_token;
    if (!token) throw new Error("???? ????? ???? ???.");
    return { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
  };

  const handleTgJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setTgBusy(true); setTgResult(null);
    try {
      const parsed = JSON.parse(await file.text());
      const items = Array.isArray(parsed) ? parsed : parsed?.items;
      if (!Array.isArray(items)) throw new Error("???? ???? ????? JSON ????.");
      const res = await fetch("/api/admin/import-telegram-predictions", { method: "POST", headers: await tgHeaders(), body: JSON.stringify({ items }) });
      const json = await res.json();
      if (!res.ok || !json?.success) throw new Error(json?.error || "??? ?? ?????");
      setTgResult({ ok: true, text: json.message || `Added/Updated ${json.count} drafts as quarantined` });
    } catch (err) { setTgResult({ ok: false, text: err instanceof Error ? err.message : "Error" }); }
    finally { setTgBusy(false); }
  };

  const handleTgScan = async () => {
    if (!tgChannel.trim()) return setTgResult({ ok: false, text: "???? ?? ??? ????? ?? ???? ????." });
    setTgBusy(true); setTgResult(null);
    try {
      const res = await fetch("/api/admin/import-telegram-predictions", { method: "POST", headers: await tgHeaders(), body: JSON.stringify({ channel: tgChannel.trim(), exam_type: tgExamType, pages: tgPages }) });
      const json = await res.json();
      if (!res.ok || !json?.success) throw new Error(json?.error || "??? ?? ????");
      setTgResult({ ok: true, text: json.message || `Added/Updated ${json.count} drafts as quarantined` });
    } catch (err) { setTgResult({ ok: false, text: err instanceof Error ? err.message : "Error" }); }
    finally { setTgBusy(false); }
  };

  return (
    <div
      className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 text-text-main"
      onPaste={handleClipboardPaste}
      dir="rtl"
    >
      {/* ۱. هدر استودیو و انتخابگر سریع آزمون/مهارت/تسک */}
      <div className="ui-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-card-border pb-3.5">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-text-main">
              استودیو یکپارچه طراحی، استخراج و مدیریت سوالات
            </h1>
            <p className="text-xs text-text-muted mt-0.5">
              اسکرین‌شات سوال را مستقیم با{" "}
              <kbd className="px-1.5 py-0.5 rounded bg-surface border border-card-border font-en font-bold text-[11px]">
                Ctrl+V
              </kbd>{" "}
              در هر جای صفحه پیست کنید؛ شماره سوال و تیتر کوتاه به صورت خودکار تولید می‌شوند.
            </p>
          </div>

          <button
            type="button"
            onClick={resetFormForNew}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface hover:bg-surface/80 text-primary border border-primary/25 text-xs font-bold transition cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>فرم سوال جدید ({computeNextQuestionNumber})</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-text-muted mb-1">
              ۱. انتخاب آزمون (Exam)
            </label>
            <select
              value={examType}
              onChange={(e) => {
                setExamType(e.target.value as ExamKey);
                resetFormForNew();
              }}
              className="w-full px-3 py-2 rounded-xl border border-card-border bg-surface text-text-main text-sm font-bold"
            >
              {EXAM_KEYS.map((k) => (
                <option key={k} value={k}>
                  {EXAM_LABEL[k]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-text-muted mb-1">
              ۲. انتخاب مهارت (Skill)
            </label>
            <select
              value={skill}
              onChange={(e) => {
                setSkill(e.target.value as SkillKey);
                resetFormForNew();
              }}
              className="w-full px-3 py-2 rounded-xl border border-card-border bg-surface text-text-main text-sm font-bold"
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

        <div>
          <label className="block text-xs font-bold text-text-muted mb-1.5">
            ۳. انتخاب تسک (Task Type):
          </label>
          <ExamTaskBar
            items={availableTasks}
            activeId={taskCode}
            onSelect={(code) => {
              setTaskCode(code);
              setEditingId(null);
            }}
            counts={adminTaskCounts}
          />
        </div>
      </div>

      {/* بنر وضعیت عملیات */}
      {statusBanner && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs font-bold ${
            statusBanner.type === "error"
              ? "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400"
              : statusBanner.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
              : "bg-primary/10 border-primary/30 text-primary"
          }`}
        >
          <div className="flex items-center gap-2">
            {statusBanner.type === "error" ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{statusBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-xs opacity-70 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* ۲. میز کار دو ستونه (راست: ورودی اسکرین‌شات/AI | چپ: ویرایشگر زنده و ذخیره) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* ستون راست (۵ واحد): ورودی اسکرین‌شات و متن خام */}
        <div className="lg:col-span-5 ui-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-card-border pb-2.5">
            <h2 className="text-sm font-extrabold text-text-main flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-primary" />
              <span>ورودی هوشمند (اسکرین‌شات یا متن خام)</span>
            </h2>
            <span className="text-[11px] px-2 py-0.5 rounded bg-surface text-primary font-bold">
              گام اول
            </span>
          </div>

          {/* باکس Drag & Paste اسکرین‌شات */}
          <div className="rounded-xl border-2 border-dashed border-card-border hover:border-primary/50 bg-surface/40 p-4 text-center space-y-2.5 transition">
            {imagePreview ? (
              <div className="space-y-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imagePreview}
                  alt="Preview"
                  className="max-h-48 mx-auto rounded-lg border border-card-border object-contain bg-white p-1"
                />
                <div className="flex flex-col items-center gap-2 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-primary cursor-pointer bg-primary/10 px-3 py-1.5 rounded-lg border border-primary/25">
                    <input
                      type="checkbox"
                      checked={attachImageToQuestion}
                      onChange={async (e) => {
                        const checked = e.target.checked;
                        setAttachImageToQuestion(checked);
                        if (checked && imagePreview) {
                          const compressed = await compressImageDataUrl(imagePreview);
                          setImageUrl(compressed);
                        } else if (!checked && !isVisualTask) {
                          setImageUrl("");
                        }
                      }}
                      className="rounded w-3.5 h-3.5 text-primary"
                    />
                    <span>📌 ذخیره این تصویر به عنوان تصویر اصلی سوال (نمایش به داوطلب)</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setImagePreview("");
                      if (!editingId) setImageUrl("");
                    }}
                    className="text-xs text-rose-600 font-bold cursor-pointer hover:underline"
                  >
                    ✕ حذف تصویر اسکرین‌شات
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-3 space-y-2">
                <ImageIcon className="w-7 h-7 text-text-muted mx-auto opacity-75" />
                <p className="text-xs font-bold text-text-main">
                  {isVisualTask
                    ? "🖼️ تصویر نمودار، صحنه یا آگهی سوال را با Ctrl+V پیست کنید"
                    : "اسکرین‌شات را با Ctrl+V پیست کنید"}
                </p>
                <p className="text-[11px] text-text-muted">
                  یا فایل تصویر را از کامپیوتر انتخاب نمایید:
                </p>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="text-xs text-text-muted file:me-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-card file:text-primary cursor-pointer"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-text-muted mb-1">
              یا متن خام سوال را اینجا پیست کنید:
            </label>
            <textarea
              dir="ltr"
              rows={4}
              value={rawText}
              onChange={(e) => {
                const val = e.target.value;
                setRawText(val);
                // اگر کاربر متن را مستقیم پیست کرد، بلافاصله متن و تیتر پیشنهادی را هم در فرم چپ پر کن
                if (val.trim() && !passageText) {
                  setPassageText(val.trim());
                  setPromptText(val.trim());
                  if (!title) {
                    setTitle(buildSmartTitleFromText(val.trim(), taskCode));
                  }
                }
              }}
              placeholder="Paste raw English/French text here..."
              className="ltr-box w-full p-3 rounded-xl border border-card-border bg-surface text-text-main text-xs sm:text-sm font-en leading-relaxed"
            />
          </div>

          <button
            type="button"
            disabled={isParsing}
            onClick={handleAiParse}
            className="w-full py-2.5 px-4 rounded-xl bg-primary hover:opacity-95 text-white text-xs sm:text-sm font-bold shadow-2xs transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {isParsing
                ? "در حال خواندن تصویر و ساخت تیتر هوشمند..."
                : "استخراج خودکار متن و تیتر با هوش مصنوعی"}
            </span>
          </button>
        </div>

        {/* ستون چپ (۷ واحد): فرم ویرایش نهایی و ذخیره آنی */}
        <div className="lg:col-span-7 ui-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-card-border pb-2.5">
            <h2 className="text-sm font-extrabold text-text-main flex items-center gap-1.5">
              <Edit3 className="w-4 h-4 text-primary" />
              <span>
                {editingId
                  ? `ویرایش سوال موجود (${questionNumber})`
                  : "مشخصات و محتوای نهایی سوال (آماده ذخیره)"}
              </span>
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetFormForNew}
                className="text-xs text-rose-600 font-bold flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>لغو ویرایش</span>
              </button>
            )}
          </div>

          {/* ردیف ۱: شماره خودکار + عنوان کوتاه + سطح دشواری */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-bold text-text-muted mb-1">
                شناسه (خودکار)
              </label>
              <input
                dir="ltr"
                value={questionNumber}
                onChange={(e) => setQuestionNumber(e.target.value)}
                className="ltr-box w-full px-3 py-2 rounded-xl border border-card-border bg-surface text-text-main text-xs sm:text-sm font-mono font-bold font-en"
              />
            </div>

            <div className="sm:col-span-6">
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold text-text-muted">
                  عنوان کوتاه سوال (۳ تا ۵ کلمه)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setTitle(
                      buildSmartTitleFromText(
                        passageText || promptText || rawText,
                        taskCode
                      )
                    )
                  }
                  className="text-[10px] text-primary font-bold hover:underline cursor-pointer"
                >
                  ⚡ تولید تیتر از متن
                </button>
              </div>
              <input
                dir="ltr"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Fast Food Consumption Habits"
                className="ltr-box w-full px-3 py-2 rounded-xl border border-card-border bg-surface text-text-main text-xs sm:text-sm font-semibold font-en"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-bold text-text-muted mb-1">
                سطح دشواری
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                className="w-full px-2.5 py-2 rounded-xl border border-card-border bg-surface text-text-main text-xs sm:text-sm font-bold font-en"
              >
                <option value="Easy">Easy (ساده)</option>
                <option value="Medium">Medium (متوسط)</option>
                <option value="Hard">Hard (سخت)</option>
              </select>
            </div>
          </div>

          {/* باکس تصویر پیوست‌شده به سوال (Question Visual Asset) */}
          {(isVisualTask || Boolean(imageUrl) || attachImageToQuestion) && (
            <div className="p-3.5 rounded-xl border border-primary/30 bg-primary/5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-primary flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4" />
                  <span>🖼️ تصویر پیوست‌شده به سوال (Question Visual Asset)</span>
                </span>
                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-bold text-primary bg-card hover:bg-surface px-2.5 py-1 rounded-lg border border-card-border cursor-pointer transition">
                    <span>{imageUrl ? "جایگزینی تصویر" : "+ آپلود تصویر سوال"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleDirectVisualUpload}
                      className="hidden"
                    />
                  </label>
                  {imageUrl && (
                    <button
                      type="button"
                      onClick={() => setImageUrl("")}
                      className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer px-2 py-1"
                    >
                      ✕ حذف تصویر سوال
                    </button>
                  )}
                </div>
              </div>

              {imageUrl ? (
                <div className="rounded-xl bg-white p-2 border border-card-border flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageUrl}
                    alt="Question Visual Asset"
                    className="max-h-56 w-auto object-contain rounded-lg"
                  />
                </div>
              ) : (
                <p className="text-[11px] text-text-muted">
                  هنوز تصویری برای نمایش به داوطلب پیوست نشده است. تصویر نمودار، صحنه یا آگهی را با Ctrl+V پیست کنید یا از دکمه بالا آپلود نمایید.
                </p>
              )}
            </div>
          )}

          {/* متن اصلی سوال */}
          <div>
            <label className="block text-xs font-bold text-text-muted mb-1">
              {isReadAloud
                ? "متن کامل روخوانی (Read Aloud Passage):"
                : isRepeatOrShort
                ? "جمله صوتی (Audio Script / Sentence):"
                : isVisualTask || Boolean(imageUrl)
                ? "دستورالعمل نمایش‌داده‌شده بالای تصویر (Task Instruction / Prompt):"
                : "متن کامل سوال / ریدینگ (Passage / Prompt Text):"}
            </label>
            <textarea
              dir="ltr"
              rows={isVisualTask ? 3 : 5}
              value={isRepeatOrShort ? audioScript || passageText : passageText}
              onChange={(e) => {
                const val = e.target.value;
                setPassageText(val);
                setPromptText(val);
                if (isRepeatOrShort) setAudioScript(val);
                if (!title.trim()) {
                  setTitle(buildSmartTitleFromText(val, taskCode));
                }
              }}
              placeholder="Full question passage or instruction text..."
              className="ltr-box w-full p-3.5 rounded-xl border border-card-border bg-surface text-text-main text-sm sm:text-base leading-relaxed font-en"
            />
          </div>

          {/* عناصر کلیدی تصویر برای ارزیاب هوش مصنوعی */}
          {(isVisualTask || Boolean(imageUrl) || Boolean(keyPointsStr.trim())) && (
            <div>
              <label className="block text-xs font-bold text-text-muted mb-1">
                🎯 عناصر و نکات کلیدی تصویر برای ارزیاب هوش مصنوعی (Key Visual Elements / Rubric Points - هر نکته در یک سطر):
              </label>
              <textarea
                dir="ltr"
                rows={4}
                value={keyPointsStr}
                onChange={(e) => setKeyPointsStr(e.target.value)}
                placeholder={
                  examType === "tcf" || examType === "tef"
                    ? "Ex:\n- Tarif réduit pour les étudiants (25 $ par mois)\n- Ouvert du lundi au samedi de 8h à 21h\n- Certificat médical obligatoire..."
                    : "e.g.\n- Peak value in 2023 at 78%\n- Lowest point in 2015 at 22%\n- Steady upward trend across all regions..."
                }
                className="ltr-box w-full p-3 rounded-xl border border-card-border bg-surface text-text-main text-xs sm:text-sm leading-relaxed font-en"
              />
            </div>
          )}

          {/* فیلد پاسخ‌های صحیح قابل قبول برای Answer Short Question (ASQ) */}
          {isAsq && (
            <div>
              <label className="block text-xs font-bold text-emerald-700 dark:text-emerald-400 mb-1">
                🎯 پاسخ‌های صحیح قابل قبول (Accepted Answers - با ویرگول جدا کنید):
              </label>
              <input
                dir="ltr"
                value={correctAnswer}
                onChange={(e) => {
                  setCorrectAnswer(e.target.value);
                  if (!sampleAnswer.trim()) {
                    setSampleAnswer(e.target.value);
                  }
                }}
                placeholder="optometrist, ophthalmologist, optician"
                className="ltr-box w-full px-3.5 py-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/5 text-text-main text-xs sm:text-sm font-bold font-en"
              />
            </div>
          )}

          {/* نمونه پاسخ استاندارد (Sample Answer - EN / FR) */}
          {!isReadAloud && !isAsq && (skill === "speaking" || skill === "writing") && (
            <div>
              <label className="block text-xs font-bold text-text-muted mb-1">
                ⭐ نمونه پاسخ استاندارد (Sample Answer - EN / FR):
              </label>
              <textarea
                dir="ltr"
                rows={3}
                value={sampleAnswer}
                onChange={(e) => setSampleAnswer(e.target.value)}
                placeholder={
                  examType === "tcf" || examType === "tef"
                    ? "Réponse modèle de niveau NCLC 9+ en français..."
                    : "High-scoring CLB 9+ / PTE 85+ model response in English..."
                }
                className="ltr-box w-full p-3 rounded-xl border border-card-border bg-surface text-text-main text-xs sm:text-sm leading-relaxed font-en"
              />
            </div>
          )}

          {/* فیلدهای اختصاصی سوالات چهارگزینه‌ای یا جای خالی (فقط وقتی تسک مربوطه فعال است) */}
          {isMcqOrFib && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-bold text-text-muted mb-1">
                  گزینه‌ها (هر گزینه در یک خط):
                </label>
                <textarea
                  dir="ltr"
                  rows={3}
                  value={optionsStr}
                  onChange={(e) => setOptionsStr(e.target.value)}
                  className="ltr-box w-full p-2.5 rounded-xl border border-card-border bg-surface text-text-main text-xs font-en"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-text-muted mb-1">
                  پاسخ صحیح (Correct Answer):
                </label>
                <textarea
                  dir="ltr"
                  rows={3}
                  value={correctAnswer}
                  onChange={(e) => setCorrectAnswer(e.target.value)}
                  className="ltr-box w-full p-2.5 rounded-xl border border-card-border bg-surface text-text-main text-xs font-en"
                />
              </div>
            </div>
          )}

          {/* راهنمای فارسی */}
          <div>
            <label className="block text-xs font-bold text-text-muted mb-1">
              نکته آموزشی و راهنمای نمره‌گیری (اختیاری - فارسی):
            </label>
            <textarea
              dir="rtl"
              rows={2}
              value={explanationFa}
              onChange={(e) => setExplanationFa(e.target.value)}
              placeholder="نکات تلفظی یا استراتژی پاسخ‌دهی به این سوال..."
              className="w-full p-2.5 rounded-xl border border-card-border bg-surface text-text-main text-xs leading-relaxed"
            />
          </div>

          {/* چک‌باکس پیش‌بینی و دکمه ذخیره */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-card-border">
            {examType === "pte" ? (
              <label className="flex items-center gap-2 text-xs font-bold text-amber-600 dark:text-amber-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPrediction}
                  onChange={(e) => setIsPrediction(e.target.checked)}
                  className="rounded w-4 h-4 text-primary"
                />
                <span>🔥 سوال پرتکرار پیش‌بینی ماه (Core P)</span>
              </label>
            ) : (
              <div />
            )}

            <button
              type="button"
              disabled={isSaving}
              onClick={handleSaveQuestion}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold shadow-2xs transition flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>
                {isSaving
                  ? "در حال ذخیره در دیتابیس..."
                  : editingId
                  ? "به‌روزرسانی و ذخیره تغییرات"
                  : `ذخیره سوال در بانک (${questionNumber})`}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* ۳. جدول مدیریت، ویرایش و پیش‌نمایش سوالات موجود در این تسک */}
      <section className="ui-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-card-border pb-3">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-text-main">
              🗂 بانک سوالات موجود در این تسک ({scopedQuestions.length} سوال)
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              برای اصلاح عنوان یا متن هر سوال روی دکمه «ویرایش» کلیک کنید تا در فرم بالا بارگذاری شود.
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              value={manageQuery}
              onChange={(e) => setManageQuery(e.target.value)}
              placeholder="جستجو در عنوان یا متن سوالات..."
              className="w-full pr-8 pl-3 py-1.5 rounded-xl border border-card-border bg-surface text-text-main text-xs"
            />
          </div>
        </div>

        {scopedQuestions.length === 0 ? (
          <p className="text-xs text-text-muted py-8 text-center">
            هنوز سوالی در این تسک ثبت نشده است.
          </p>
        ) : (
          <div className="divide-y divide-card-border border border-card-border rounded-xl overflow-hidden">
            {scopedQuestions.map((q, idx) => {
              const bodyPreview =
                q.content?.passage_text ||
                q.content?.prompt_text ||
                q.content?.audio_script ||
                "";
              const qImgUrl = q.content?.image_url || q.metadata?.image_url;
              const practiceUrl = getPracticeHref(
                q.exam_type,
                q.skill,
                taskCode,
                idx
              );

              return (
                <div
                  key={q.id}
                  className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                    editingId === q.id
                      ? "bg-primary/10"
                      : "bg-card hover:bg-surface/50"
                  }`}
                >
                  <div
                    dir="ltr"
                    className="min-w-0 flex-1 flex items-center gap-3 text-left font-en"
                  >
                    {qImgUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={qImgUrl}
                        alt={q.title}
                        className="w-12 h-12 rounded-lg object-cover border border-card-border shrink-0 bg-white"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded bg-surface border border-card-border text-primary text-xs font-mono font-bold">
                          {q.question_number || `#${idx + 1}`}
                        </span>
                        <span className="text-sm font-bold text-text-main truncate">
                          {q.title}
                        </span>
                        {qImgUrl && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-bold border border-primary/20">
                            🖼️ Visual
                          </span>
                        )}
                        <span className="text-[11px] px-2 py-0.5 rounded bg-surface text-text-muted border border-card-border">
                          {q.difficulty}
                        </span>
                        {q.is_prediction && (
                          <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-bold border border-amber-500/25">
                            🔥 Core P
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-text-muted line-clamp-1">
                        {bodyPreview || "⚠️ بدون متن (نیاز به ویرایش)"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => handleLoadForEdit(q)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-card-border bg-surface hover:border-primary text-text-main text-xs font-bold transition cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-primary" />
                      <span>ویرایش</span>
                    </button>

                    <Link
                      href={practiceUrl}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-card-border bg-card hover:bg-surface text-text-main text-xs font-bold transition"
                    >
                      <span>تمرین</span>
                      <ExternalLink className="w-3 h-3 text-text-muted" />
                    </Link>

                    <button
                      type="button"
                      disabled={deletingId === q.id}
                      onClick={() => handleDeleteQuestion(q.id, q.title)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-600 hover:text-white text-rose-600 dark:text-rose-400 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{deletingId === q.id ? "..." : "حذف"}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default function QuestionImporterPage() {
  return (
    <AdminLayout activeTab="import">
      <Suspense
        fallback={
          <div className="p-8 text-sm text-text-muted text-center">
            در حال بارگذاری استودیو سوالات...
          </div>
        }
      >
        <ImporterStudioInner />
      </Suspense>
    </AdminLayout>
  );
}