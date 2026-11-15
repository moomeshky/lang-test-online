"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  Sparkles,
  Layers,
  RotateCcw,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Eye,
  EyeOff,
  BookOpen,
  Zap,
  Gauge,
  Check,
  X,
  FileText,
  Clock,
  Scissors,
  Copy,
  ClipboardPaste,
} from "lucide-react";
import {
  GhostBlueprint,
  GhostLevel,
  CustomTemplate,
  getAvailableBlueprints,
  fetchUserTemplates,
  persistCustomTemplate,
  removeCustomTemplate,
} from "@/lib/ghostTemplates";
import type { ExamQuestion } from "@/lib/questionsRepo";

export interface GhostWritingEditorProps {
  value: string;
  onChange: (val: string) => void;
  exam: string;
  taskId: string;
  taskTitle?: string;
  question?: ExamQuestion | null;
  sampleAnswer?: string;
  minWords?: number;
  maxWords?: number;
  disabled?: boolean;
  isSimulation?: boolean;
  placeholder?: string;
  className?: string;
  onPasteBlock?: () => void;
  /** Optional visible countdown (seconds) shown in the toolbar */
  timerSeconds?: number;
  /** Freeze the countdown (e.g. after submission) */
  timerPaused?: boolean;
  /** Change this value to reset the countdown to its full duration */
  timerResetKey?: number;
  /** Optional amber tolerance range for the word-count badge */
  warnMinWords?: number;
  warnMaxWords?: number;
  /** Optional external ref to access the underlying textarea (e.g. for FrenchAccentsToolbar) */
  textareaRef?: React.MutableRefObject<HTMLTextAreaElement | null>;
}

export default function GhostWritingEditor({
  value,
  onChange,
  exam,
  taskId,
  taskTitle,
  question,
  sampleAnswer,
  minWords = 150,
  maxWords = 200,
  disabled = false,
  isSimulation = false,
  placeholder = "پاسخ خود را در این بخش تایپ نمایید...",
  className = "",
  onPasteBlock,
  timerSeconds,
  timerPaused = false,
  timerResetKey = 0,
  warnMinWords,
  warnMaxWords,
  textareaRef: externalTextareaRef,
}: GhostWritingEditorProps) {
  // Ghost mode toggle (OFF by default, and disabled/hidden in official simulation mode)
  const [ghostMode, setGhostMode] = useState<boolean>(false);
  const effectiveGhostMode = !isSimulation && ghostMode;
  const [level, setLevel] = useState<GhostLevel>("advanced");
  const [selectedBlueprintIndex, setSelectedBlueprintIndex] = useState<number>(0);
  const [remainingShuffles, setRemainingShuffles] = useState<number>(3);
  const [internalClipboard, setInternalClipboard] = useState<string>("");

  // Live countdown timer (resets for every question)
  const [timeLeft, setTimeLeft] = useState<number>(timerSeconds ?? 0);
  const [userPausedTimer, setUserPausedTimer] = useState<boolean>(false);
  // Reset to full duration on new question / explicit reset (Re-do)
  useEffect(() => {
    if (timerSeconds === undefined) return;
    setTimeLeft(timerSeconds);
    setUserPausedTimer(false);
  }, [timerSeconds, question?.id, timerResetKey]);
  // Tick only while not paused (paused on submission / evaluation, or manually in Practice mode)
  const effectiveTimerPaused = timerPaused || (!isSimulation && userPausedTimer);
  useEffect(() => {
    if (timerSeconds === undefined || effectiveTimerPaused) return;
    const id = setInterval(() => setTimeLeft((t) => (t > 0 ? t - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [timerSeconds, effectiveTimerPaused, question?.id, timerResetKey]);

  const isSimulatorTimeUp =
    isSimulation && timerSeconds !== undefined && timeLeft <= 0;
  const effectiveDisabled = disabled || isSimulatorTimeUp;

  useEffect(() => {
    setGhostMode(false);
    setSelectedBlueprintIndex(0);
  }, [question?.id, isSimulation]);

  // Custom templates state
  const [customTemplates, setCustomTemplates] = useState<CustomTemplate[]>([]);
  const [activeCustomTemplateId, setActiveCustomTemplateId] = useState<string | null>(null);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState<boolean>(false);
  const [newTemplateTitle, setNewTemplateTitle] = useState("");
  const [newTemplateText, setNewTemplateText] = useState("");
  const [isSavingCustom, setIsSavingCustom] = useState(false);
  const [customActionMsg, setCustomActionMsg] = useState<string | null>(null);

  // Typing stats
  const [startTime, setStartTime] = useState<number | null>(null);
  const [wpm, setWpm] = useState<number>(0);
  const [accuracy, setAccuracy] = useState<number>(100);
  const [lastCharMismatch, setLastCharMismatch] = useState<boolean>(false);

  // Refs for layer synchronization
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const backgroundRef = useRef<HTMLDivElement | null>(null);

  // Available blueprints (always dynamically matched to the current question)
  const blueprints = useMemo(() => {
    const fallbackAnswer =
      sampleAnswer ||
      question?.content?.sample_answer ||
      (question as any)?.content?.model_answer ||
      (Array.isArray((question as any)?.metadata?.sample_answers)
        ? (question as any).metadata.sample_answers[0]
        : (question as any)?.metadata?.sample_answers) ||
      (question as any)?.sample_answer;
    const passageFallback =
      question?.content?.passage_text ||
      question?.content?.prompt_text ||
      "";

    return getAvailableBlueprints(
      exam,
      taskId,
      level === "custom" ? "advanced" : level,
      fallbackAnswer,
      passageFallback
    );
  }, [exam, taskId, level, sampleAnswer, question]);

  // Load custom templates on mount or exam/task change with local state caching
  const refreshCustomTemplates = useCallback(async (force = false) => {
    try {
      const list = await fetchUserTemplates(exam, taskId, { force });
      setCustomTemplates(list);
    } catch (e) {
      console.warn("[refreshCustomTemplates error]:", e);
    }
  }, [exam, taskId]);

  useEffect(() => {
    refreshCustomTemplates(false);
  }, [refreshCustomTemplates]);

  // Active ghost text computation
  const activeGhostText = useMemo(() => {
    if (level === "custom" && activeCustomTemplateId) {
      const found = customTemplates.find((t) => t.id === activeCustomTemplateId);
      if (found) return found.template_text.trim();
    }
    const bp = blueprints[selectedBlueprintIndex % (blueprints.length || 1)];
    return bp ? bp.templateText.trim() : "";
  }, [level, activeCustomTemplateId, customTemplates, blueprints, selectedBlueprintIndex]);

  // Reset shuffle index on level change
  useEffect(() => {
    setSelectedBlueprintIndex(0);
  }, [level]);

  // Handle typing statistics and accuracy calculation
  useEffect(() => {
    if (!value) {
      setStartTime(null);
      setWpm(0);
      setAccuracy(100);
      setLastCharMismatch(false);
      return;
    }

    if (!startTime) {
      setStartTime(Date.now());
    }

    if (effectiveGhostMode && activeGhostText) {
      let correct = 0;
      const compareLen = Math.min(value.length, activeGhostText.length);

      for (let i = 0; i < compareLen; i++) {
        if (value[i] === activeGhostText[i]) {
          correct++;
        }
      }

      const acc = compareLen > 0 ? Math.round((correct / compareLen) * 100) : 100;
      setAccuracy(acc);

      // Check if the most recent character was a mismatch
      const lastIdx = value.length - 1;
      if (lastIdx >= 0 && lastIdx < activeGhostText.length) {
        setLastCharMismatch(value[lastIdx] !== activeGhostText[lastIdx]);
      } else {
        setLastCharMismatch(false);
      }
    }

    // WPM calculation
    if (startTime) {
      const elapsedMinutes = (Date.now() - startTime) / 60000;
      const wordsCount = value.trim().split(/\s+/).filter(Boolean).length;
      if (elapsedMinutes > 0.05) {
        setWpm(Math.round(wordsCount / elapsedMinutes));
      }
    }
  }, [value, effectiveGhostMode, activeGhostText, startTime]);

  // Synchronize scroll position between textarea and background ghost overlay
  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    if (backgroundRef.current) {
      backgroundRef.current.scrollTop = e.currentTarget.scrollTop;
      backgroundRef.current.scrollLeft = e.currentTarget.scrollLeft;
    }
  };

  // Handle template shuffle
  const handleShuffleBlueprint = () => {
    if (remainingShuffles <= 0) return;
    setRemainingShuffles((prev) => prev - 1);
    setSelectedBlueprintIndex((prev) => prev + 1);
  };

  // Handle save custom template
  const handleSaveCustom = async () => {
    if (!newTemplateText.trim()) return;
    setIsSavingCustom(true);
    setCustomActionMsg(null);

    try {
      const saved = await persistCustomTemplate(
        exam,
        taskId,
        newTemplateTitle.trim() || `قالب اختصاصی ${customTemplates.length + 1}`,
        newTemplateText.trim()
      );

      await refreshCustomTemplates(true);
      setActiveCustomTemplateId(saved.id);
      setLevel("custom");
      setGhostMode(true);
      setNewTemplateTitle("");
      setNewTemplateText("");
      setCustomActionMsg("قالب با موفقیت ذخیره و به عنوان شابلون جاری انتخاب شد.");

      setTimeout(() => {
        setIsCustomModalOpen(false);
        setCustomActionMsg(null);
      }, 1100);
    } catch (err: unknown) {
      setCustomActionMsg("خطا در ذخیره قالب. لطفاً دوباره تلاش کنید.");
    } finally {
      setIsSavingCustom(false);
    }
  };

  // Handle delete custom template
  const handleDeleteCustom = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await removeCustomTemplate(id);
      if (activeCustomTemplateId === id) {
        setActiveCustomTemplateId(null);
        setLevel("advanced");
      }
      await refreshCustomTemplates(true);
    } catch (err) {
      console.warn("Failed to delete custom template:", err);
    }
  };

  // Count typed words & sentences
  const words = value.trim() ? value.trim().split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const sentenceCount = value.trim()
    ? value
        .trim()
        .split(/[.!?]+/)
        .map((s) => s.trim())
        .filter(Boolean).length
    : 0;
  const isWithinLimit = wordCount >= minWords && wordCount <= maxWords;
  const isOverLimit = wordCount > maxWords;
  const isWarnLimit =
    !isWithinLimit &&
    ((warnMinWords !== undefined && wordCount >= warnMinWords && wordCount < minWords) ||
      (warnMaxWords !== undefined && wordCount > maxWords && wordCount <= warnMaxWords));
  const isHardBad = warnMinWords !== undefined || warnMaxWords !== undefined ? !isWithinLimit && !isWarnLimit && wordCount > 0 : isOverLimit;

  // Functional Cut / Copy / Paste handlers for standard Pearson PTE toolbar
  const handleCutSelection = async () => {
    const el = textareaRef.current;
    if (!el || disabled) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (start === end) return;
    const selected = value.slice(start, end);
    setInternalClipboard(selected);
    if (!isSimulation) {
      try { await navigator.clipboard.writeText(selected); } catch {}
    }
    const nextVal = value.slice(0, start) + value.slice(end);
    onChange(nextVal);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start, start);
    });
  };

  const handleCopySelection = async () => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const selected = start !== end ? value.slice(start, end) : value;
    if (!selected) return;
    setInternalClipboard(selected);
    if (!isSimulation) {
      try { await navigator.clipboard.writeText(selected); } catch {}
    }
    el.focus();
  };

  const handlePasteAtCursor = async () => {
    const el = textareaRef.current;
    if (!el || disabled) return;
    // Self-study: prefer the system clipboard (falls back to internal); simulator: internal only
    let clipText = isSimulation ? internalClipboard : "";
    if (!isSimulation) {
      try {
        clipText = await navigator.clipboard.readText();
      } catch {}
      if (!clipText) clipText = internalClipboard;
    }
    if (!clipText) return;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const nextVal = value.slice(0, start) + clipText + value.slice(end);
    onChange(nextVal);
    const nextCursor = start + clipText.length;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextCursor, nextCursor);
    });
  };

  // Render ghost shadow text overlay with character-by-character validation
  const renderGhostCharacters = () => {
    if (!effectiveGhostMode || !activeGhostText) return null;

    const nodes: React.ReactNode[] = [];
    const ghostLen = activeGhostText.length;
    const userLen = value.length;

    for (let i = 0; i < ghostLen; i++) {
      const ghostChar = activeGhostText[i];

      if (i < userLen) {
        const userChar = value[i];
        if (userChar === ghostChar) {
          // Correct character typed: rendered as transparent so foreground text is seen cleanly
          nodes.push(
            <span key={i} className="opacity-0 select-none">
              {ghostChar}
            </span>
          );
        } else {
          // Typo / Mismatch: red highlight indicator underneath
          nodes.push(
            <span
              key={i}
              className="bg-rose-500/20 text-rose-500 dark:text-rose-400 border-b-2 border-rose-500 font-bold select-none"
              title={`کاراکتر مورد انتظار: "${ghostChar === " " ? "فاصله (Space)" : ghostChar === "\n" ? "خط جدید (Enter)" : ghostChar}"`}
            >
              {ghostChar}
            </span>
          );
        }
      } else {
        // Remaining un-typed ghost text
        nodes.push(
          <span
            key={i}
            className="text-slate-400/50 dark:text-slate-500/60 select-none transition-colors duration-150"
          >
            {ghostChar}
          </span>
        );
      }
    }

    return nodes;
  };

  return (
    <div className={`w-full flex flex-col space-y-3 ${className}`}>
      {/* =========================================================================
          Toolbar 1: Ghost Writing & Shadowing Controls (Hidden in Official Simulator Mode)
          ========================================================================= */}
      {!isSimulation && (
        <div className="p-3 sm:p-4 rounded-2xl bg-gradient-to-r from-slate-50 via-indigo-50/40 to-slate-50 dark:from-slate-900 dark:via-indigo-950/20 dark:to-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
          {/* Toggle Switch */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setGhostMode((prev) => !prev)}
              dir="ltr"
              className={`inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                effectiveGhostMode
                  ? "bg-[var(--theme-primary)] justify-end"
                  : "bg-slate-300 dark:bg-slate-700 justify-start"
              }`}
              role="switch"
              aria-checked={effectiveGhostMode}
              title="فعال‌سازی یا غیرفعال‌سازی سایه‌نویسی و شابلون‌زنی"
            >
              <span className="h-5 w-5 rounded-full bg-white shadow-sm transition-all" />
            </button>

            <div className="flex items-center gap-1.5 cursor-pointer" onClick={() => setGhostMode((p) => !p)}>
              <Sparkles className={`w-4 h-4 ${effectiveGhostMode ? "text-[var(--theme-primary)] animate-pulse" : "text-slate-400"}`} />
              <span className={`text-xs font-black select-none ${effectiveGhostMode ? "text-[var(--theme-primary)] dark:text-[var(--theme-accent)]" : "text-slate-600 dark:text-slate-400"}`}>
                حالت شادوینگ و شابلون‌زنی (Ghost Mode)
              </span>
            </div>
          </div>

          {/* Level Selector & Custom Template Buttons (Visible when Ghost Mode is ON) */}
          {effectiveGhostMode && (
            <div className="flex flex-wrap items-center gap-2 animate-in fade-in duration-200">
              {/* Level Selector Pills */}
              <div className="inline-flex rounded-xl bg-white dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setLevel("standard")}
                  className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                    level === "standard"
                      ? "bg-[var(--theme-primary)] text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
                  }`}
                >
                  استاندارد (CLB 7-8)
                </button>

                <button
                  type="button"
                  onClick={() => setLevel("advanced")}
                  className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                    level === "advanced"
                      ? "bg-[var(--theme-primary)] text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
                  }`}
                >
                  پیشرفته و بند ۹+ (CLB 9-10)
                </button>

                {customTemplates.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setLevel("custom");
                      if (!activeCustomTemplateId && customTemplates[0]) {
                        setActiveCustomTemplateId(customTemplates[0].id);
                      }
                    }}
                    className={`px-3 py-1 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                      level === "custom"
                        ? "bg-[var(--theme-primary)] text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
                    }`}
                  >
                    <FileText className="w-3 h-3" />
                    <span>قالب‌های من ({customTemplates.length})</span>
                  </button>
                )}
              </div>

              {/* Shuffle Button with Counter */}
              {level !== "custom" && blueprints.length > 1 && (
                <button
                  type="button"
                  disabled={remainingShuffles <= 0}
                  onClick={handleShuffleBlueprint}
                  title={
                    remainingShuffles > 0
                      ? `تغییر نمونه انشا (${remainingShuffles} بار باقیمانده)`
                      : "سقف ۳ بار تغییر نمونه برای این تمرین مصرف شده است."
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>تغییر نمونه</span>
                  <span className="px-1.5 py-0.2 rounded-md bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px] font-mono font-bold">
                    {remainingShuffles} بار
                  </span>
                </button>
              )}

              {/* Custom Blueprint Button */}
              <button
                type="button"
                onClick={() => setIsCustomModalOpen(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900 text-xs font-bold transition cursor-pointer shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>متن دلخواه من</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          Toolbar 2: Official Pearson PTE Writing Toolbar (Cut, Copy, Paste & Word/Sentence Count)
          ========================================================================= */}
      <div
        dir="ltr"
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-100/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-en"
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCutSelection}
            disabled={disabled}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-semibold transition cursor-pointer shadow-2xs disabled:opacity-50"
            title="Cut selected text"
          >
            <Scissors className="w-3.5 h-3.5 text-slate-500" />
            <span>Cut</span>
          </button>

          <button
            type="button"
            onClick={handleCopySelection}
            disabled={disabled}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-semibold transition cursor-pointer shadow-2xs disabled:opacity-50"
            title="Copy selected text"
          >
            <Copy className="w-3.5 h-3.5 text-slate-500" />
            <span>Copy</span>
          </button>

          <button
            type="button"
            onClick={handlePasteAtCursor}
            disabled={disabled}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-semibold transition cursor-pointer shadow-2xs disabled:opacity-50"
            title="Paste text at cursor"
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-slate-500" />
            <span>Paste</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-lg font-mono font-bold border ${
              isWithinLimit
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                : isHardBad
                ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30"
                : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
            }`}
          >
            Word Count: {wordCount} / {minWords}–{maxWords} words
          </span>

          <span className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-mono text-[11px]">
            Sentences: {sentenceCount}
          </span>

          {timerSeconds !== undefined && (
            <div className="inline-flex items-center gap-1">
              <span
                className={`px-2.5 py-1 rounded-lg font-mono font-bold border ${
                  timeLeft <= 60
                    ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30"
                    : effectiveTimerPaused
                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                    : "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30"
                }`}
                title="Time remaining"
              >
                ⏱️ {String(Math.floor(timeLeft / 60)).padStart(2, "0")}:
                {String(timeLeft % 60).padStart(2, "0")}
                {isSimulatorTimeUp ? " (Time Up)" : effectiveTimerPaused ? " (Paused)" : ""}
              </span>
              {!isSimulation && (
                <>
                  <button
                    type="button"
                    onClick={() => setUserPausedTimer((p) => !p)}
                    className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-indigo-600 transition cursor-pointer"
                    title={userPausedTimer ? "ادامه تایمر" : "توقف تایمر در حالت تمرین آزاد"}
                  >
                    {userPausedTimer ? "▶ Resume" : "⏸ Pause"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUserPausedTimer(false);
                      setTimeLeft(timerSeconds);
                    }}
                    className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                    title="ریست تایمر"
                  >
                    ↺
                  </button>
                </>
              )}
            </div>
          )}

          {effectiveGhostMode && (
            <span
              className={`font-mono font-bold px-2 py-1 rounded-lg text-[11px] ${
                accuracy >= 95
                  ? "text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50"
                  : accuracy >= 85
                  ? "text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50"
                  : "text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50"
              }`}
            >
              Accuracy: {accuracy}%
            </span>
          )}
        </div>
      </div>

      {/* =========================================================================
          Main Editor Canvas: Synchronized Dual-Layer Overlay
          ========================================================================= */}
      <div className="relative w-full rounded-2xl border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-hidden shadow-xs focus-within:border-indigo-500 dark:focus-within:border-indigo-400 transition-colors">
        {/* Layer A: Ghost Shadow Overlay (Underneath) */}
        {effectiveGhostMode && activeGhostText && (
          <div
            ref={backgroundRef}
            aria-hidden="true"
            dir="ltr"
            className="absolute inset-0 p-4 sm:p-5 overflow-y-auto pointer-events-none select-none font-mono text-sm sm:text-base leading-relaxed break-words whitespace-pre-wrap z-0"
            style={{
              wordBreak: "break-word",
              tabSize: 4,
            }}
          >
            {renderGhostCharacters()}
          </div>
        )}

        {/* Layer B: Interactive Foreground Textarea (On Top) */}
        <textarea
          ref={(el) => {
            textareaRef.current = el;
            if (externalTextareaRef) {
              externalTextareaRef.current = el;
            }
          }}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={handleScroll}
          disabled={effectiveDisabled}
          onPaste={(e) => {
            // Official exam rule: only text cut/copied inside the response box may be pasted
            if (!isSimulation) return;
            e.preventDefault();
            if (disabled || !internalClipboard) {
              onPasteBlock?.();
              return;
            }
            const el = e.currentTarget;
            const start = el.selectionStart ?? value.length;
            const end = el.selectionEnd ?? value.length;
            onChange(value.slice(0, start) + internalClipboard + value.slice(end));
            const next = start + internalClipboard.length;
            requestAnimationFrame(() => el.setSelectionRange(next, next));
          }}
          onCopy={(e) => {
            if (!isSimulation) return;
            const el = e.currentTarget;
            const sel = value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0);
            if (sel) setInternalClipboard(sel);
            e.preventDefault();
          }}
          onCut={(e) => {
            if (!isSimulation) return;
            e.preventDefault();
            if (disabled) return;
            const el = e.currentTarget;
            const start = el.selectionStart ?? 0;
            const end = el.selectionEnd ?? 0;
            if (start === end) return;
            setInternalClipboard(value.slice(start, end));
            onChange(value.slice(0, start) + value.slice(end));
          }}
          spellCheck={false}
          dir="ltr"
          placeholder={effectiveGhostMode ? "" : placeholder}
          className="relative z-10 w-full min-h-[260px] max-h-[550px] p-4 sm:p-5 bg-transparent resize-y focus:outline-none font-mono text-sm sm:text-base leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 caret-indigo-600 dark:caret-indigo-400"
          style={{
            wordBreak: "break-word",
            tabSize: 4,
          }}
        />
      </div>

      {/* Methodological Guidance Hint */}
      {effectiveGhostMode && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 px-1 leading-relaxed" dir="rtl">
          💡 <strong>روش شادوینگ و سایه‌نویسی:</strong> روی شابلون محو بالا (که دقیقاً نمونه پاسخ استاندارد همین سوال است) تایپ کنید. با هر کلید صحیح، حروف شابلون جذب متن شما می‌شوند تا ساختار جملات CLB 9+ در حافظه دست و ذهن شما تثبیت گردد.
        </p>
      )}

      {/* =========================================================================
          Modal: Custom Blueprint Manager
          ========================================================================= */}
      {isCustomModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200 overflow-y-auto"
          dir="rtl"
        >
          <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-6 sm:p-7 space-y-5 my-auto max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-purple-600 text-white flex items-center justify-center shadow-md shadow-purple-500/20">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    قالب‌های انشا و شابلون‌های دلخواه من
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    قالب‌های استاندارد خود را ثبت کنید تا به صورت شابلون محو برای تایپ نمایش داده شوند.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsCustomModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Status Message */}
            {customActionMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{customActionMsg}</span>
              </div>
            )}

            {/* Modal Scrollable Body */}
            <div className="flex-1 overflow-y-auto space-y-4 pr-1 pl-1">
              {/* Form: Add New Template */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-indigo-600" />
                  <span>ثبت شابلون یا متن الگوی جدید:</span>
                </span>

                <input
                  type="text"
                  value={newTemplateTitle}
                  onChange={(e) => setNewTemplateTitle(e.target.value)}
                  placeholder="عنوان قالب (مثلاً: قالب نامه شکایت رسمی تسک ۱)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold focus:outline-none"
                />

                <textarea
                  value={newTemplateText}
                  onChange={(e) => setNewTemplateText(e.target.value)}
                  rows={6}
                  dir="ltr"
                  placeholder="Dear Mr. / In response to the survey, I strongly recommend..."
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono leading-relaxed focus:outline-none resize-y"
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isSavingCustom || !newTemplateText.trim()}
                    onClick={handleSaveCustom}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md transition disabled:opacity-50 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>{isSavingCustom ? "در حال ذخیره…" : "ذخیره و فعال‌سازی شابلون"}</span>
                  </button>
                </div>
              </div>

              {/* List: Existing Custom Templates */}
              <div className="space-y-2 pt-2">
                <span className="text-xs font-bold text-slate-500">
                  شابلون‌های ذخیره‌شده شما برای این تسک ({customTemplates.length}):
                </span>

                {customTemplates.length === 0 ? (
                  <p className="text-xs text-slate-400 p-4 text-center border border-dashed rounded-xl">
                    هنوز قالب اختصاصی ثبت نشده است. متن نمونه خود را در کادر بالا وارد کنید.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {customTemplates.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => {
                          setActiveCustomTemplateId(item.id);
                          setLevel("custom");
                          setGhostMode(true);
                          setIsCustomModalOpen(false);
                        }}
                        className={`p-3 rounded-xl border cursor-pointer transition flex items-center justify-between gap-3 text-xs ${
                          activeCustomTemplateId === item.id && level === "custom"
                            ? "bg-purple-50 dark:bg-purple-950/40 border-purple-300 text-purple-900 dark:text-purple-200 font-bold"
                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                        }`}
                      >
                        <div className="flex-1 min-w-0">
                          <p className="font-bold truncate">{item.title}</p>
                          <p className="text-[11px] text-slate-400 font-mono truncate" dir="ltr">
                            {item.template_text.slice(0, 90)}...
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => handleDeleteCustom(item.id, e)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition cursor-pointer"
                            title="حذف این قالب"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Bottom Footer */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setIsCustomModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition cursor-pointer"
              >
                بستن پنجره
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

