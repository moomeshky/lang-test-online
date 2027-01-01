"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  Sparkles,
  RotateCcw,
  Plus,
  Trash2,
  CheckCircle2,
  Check,
  X,
  FileText,
  Scissors,
  Copy,
  ClipboardPaste,
  ChevronDown,
  ChevronUp,
  History,
} from "lucide-react";
import {
  GhostLevel,
  CustomTemplate,
  WritingHistoryEntry,
  getAvailableBlueprints,
  fetchUserTemplates,
  persistCustomTemplate,
  removeCustomTemplate,
  normalizeTemplateFormatting,
  getLocalWritingHistory,
  saveLocalWritingDraftHistory,
} from "@/lib/ghostTemplates";
import { getSupabaseClient } from "@/lib/supabase";
import { getCandidateSubmissions } from "@/lib/submissionsRepo";
import type { ExamQuestion } from "@/lib/questionsRepo";

export interface GhostWritingEditorProps {
  value: string;
  onChange: (val: string) => void;
  exam: string;
  taskId: string;
  taskTitle?: string;
  question?: ExamQuestion | null;
  sampleAnswer?: string;
  /** Optional AI golden rewrite (CLB 9+) from the latest evaluation */
  goldenRewrite?: string;
  minWords?: number;
  maxWords?: number;
  disabled?: boolean;
  isSimulation?: boolean;
  /** Hide the سایه‌نویسی toolbar completely (e.g. SST rows without sample_answer) */
  disableGhost?: boolean;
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

const MAX_HISTORY_ITEMS = 8;

function formatShortFaDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("fa-IR", { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

function makeShortPreview(text: string, maxLen = 42): string {
  const oneLine = normalizeTemplateFormatting(text).replace(/\s+/g, " ").trim();
  if (oneLine.length <= maxLen) return oneLine;
  return `${oneLine.slice(0, maxLen).trim()}…`;
}

export default function GhostWritingEditor({
  value,
  onChange,
  exam,
  taskId,
  question,
  sampleAnswer,
  goldenRewrite,
  minWords = 150,
  maxWords = 200,
  disabled = false,
  isSimulation = false,
  disableGhost = false,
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
  // سایه‌نویسی toggle (OFF by default, hidden in official simulation mode or when disabled)
  const [shadowMode, setShadowMode] = useState<boolean>(false);
  const effectiveShadowMode = !isSimulation && !disableGhost && shadowMode;
  const [guideExpanded, setGuideExpanded] = useState<boolean>(false);

  // Source selection: "system" | "golden" | "history:<id>" | "custom:<id>"
  const [selectedSource, setSelectedSource] = useState<string>("system");
  const [level, setLevel] = useState<Exclude<GhostLevel, "custom">>("advanced");
  const [selectedBlueprintIndex, setSelectedBlueprintIndex] = useState<number>(0);
  const [remainingShuffles, setRemainingShuffles] = useState<number>(3);
  const [internalClipboard, setInternalClipboard] = useState<string>("");

  // Live countdown timer (resets for every question)
  const [timeLeft, setTimeLeft] = useState<number>(timerSeconds ?? 0);
  const [userPausedTimer, setUserPausedTimer] = useState<boolean>(false);
  useEffect(() => {
    if (timerSeconds === undefined) return;
    setTimeLeft(timerSeconds);
    setUserPausedTimer(false);
  }, [timerSeconds, question?.id, timerResetKey]);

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
    setShadowMode(false);
    setGuideExpanded(false);
    setSelectedSource("system");
    setSelectedBlueprintIndex(0);
  }, [question?.id, isSimulation]);

  // Custom templates state
  const [customTemplates, setCustomTemplates] = useState<CustomTemplate[]>([]);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState<boolean>(false);
  const [newTemplateTitle, setNewTemplateTitle] = useState("");
  const [newTemplateText, setNewTemplateText] = useState("");
  const [isSavingCustom, setIsSavingCustom] = useState(false);
  const [customActionMsg, setCustomActionMsg] = useState<string | null>(null);

  // Previous attempts history (cloud submissions + localStorage fallback)
  const [historyEntries, setHistoryEntries] = useState<WritingHistoryEntry[]>([]);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const guideBoxRef = useRef<HTMLDivElement | null>(null);
  const activeWordRef = useRef<HTMLSpanElement | null>(null);
  const prevTimerPausedRef = useRef<boolean>(timerPaused);

  // Built-in / question-specific suggested blueprints (NEVER overwritten by user drafts)
  const blueprints = useMemo(() => {
    const fallbackAnswer =
      sampleAnswer ||
      question?.content?.sample_answer ||
      (question as any)?.content?.model_answer ||
      (Array.isArray((question as any)?.metadata?.sample_answers)
        ? (question as any).metadata.sample_answers[0]
        : (question as any)?.metadata?.sample_answers) ||
      (question as any)?.sample_answer;
    const isSstTask = String(taskId || "").trim().toLowerCase() === "sst";
    const passageFallback = isSstTask
      ? ""
      : question?.content?.passage_text ||
        question?.content?.prompt_text ||
        "";

    return getAvailableBlueprints(
      exam,
      taskId,
      level,
      fallbackAnswer,
      passageFallback
    );
  }, [exam, taskId, level, sampleAnswer, question]);

  // Load custom templates scoped strictly to this exercise (question?.id)
  const refreshCustomTemplates = useCallback(async (force = false) => {
    try {
      const list = await fetchUserTemplates(exam, taskId, {
        force,
        questionId: question?.id ?? null,
      });
      setCustomTemplates(
        list.map((t) => ({
          ...t,
          template_text: normalizeTemplateFormatting(t.template_text),
        }))
      );
    } catch (e) {
      console.warn("[refreshCustomTemplates error]:", e);
    }
  }, [exam, taskId, question?.id]);

  useEffect(() => {
    refreshCustomTemplates(false);
  }, [refreshCustomTemplates]);

  // Load previous writing attempts (Supabase when logged in + localStorage fallback)
  const refreshWritingHistory = useCallback(async () => {
    const qId = question?.id ? String(question.id).trim() : null;
    const localItems = getLocalWritingHistory(exam, taskId, qId);
    let cloudItems: WritingHistoryEntry[] = [];

    try {
      const supabase = getSupabaseClient();
      if (supabase) {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const userId = session?.user?.id;
        if (userId) {
          const subs = await getCandidateSubmissions(userId, {
            exam,
            skill: "writing",
            limit: 40,
          });
          const normTask = String(taskId || "").toLowerCase().trim();
          const matched = subs.filter((s) => {
            if (qId && s.question_id && String(s.question_id).trim() === qId) {
              return true;
            }
            if (!qId) {
              const st = String(s.task_id || "").toLowerCase().trim();
              return st === normTask || st.endsWith(`_${normTask}`) || st.endsWith(normTask);
            }
            return false;
          });

          cloudItems = matched
            .map((s): WritingHistoryEntry | null => {
              const txt = normalizeTemplateFormatting(s.user_response_text || "");
              if (!txt || txt.split(/\s+/).filter(Boolean).length < 5) return null;
              const fb = (s.feedback_data || {}) as Record<string, any>;
              const rewrite =
                typeof fb.model_rewrite_clb9 === "string"
                  ? normalizeTemplateFormatting(fb.model_rewrite_clb9)
                  : undefined;
              const scoreLabel =
                typeof s.overall_score === "number" && s.overall_score > 0
                  ? s.benchmark_level || `CLB ${s.overall_score}`
                  : undefined;
              return {
                id: String(s.id || `cloud_${s.created_at}`),
                text: txt,
                createdAt: s.created_at || new Date().toISOString(),
                source: "cloud",
                scoreLabel,
                goldenRewrite: rewrite || undefined,
              };
            })
            .filter((x): x is WritingHistoryEntry => x !== null);
        }
      }
    } catch {
      // Fall back silently to local history
    }

    // Merge cloud + local, deduplicating identical normalized texts (newest first, max 8)
    const seenTexts = new Set<string>();
    const merged: WritingHistoryEntry[] = [];
    for (const item of [...cloudItems, ...localItems].sort(
      (a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0)
    )) {
      const key = normalizeTemplateFormatting(item.text);
      if (!key || seenTexts.has(key)) continue;
      seenTexts.add(key);
      merged.push({ ...item, text: key });
      if (merged.length >= MAX_HISTORY_ITEMS) break;
    }

    setHistoryEntries(merged);
  }, [exam, taskId, question?.id]);

  useEffect(() => {
    refreshWritingHistory();
  }, [refreshWritingHistory]);

  // Snapshot the user's typed text into local history when an attempt is submitted (timerPaused false -> true)
  useEffect(() => {
    const wasPaused = prevTimerPausedRef.current;
    prevTimerPausedRef.current = timerPaused;
    if (!wasPaused && timerPaused && value.trim()) {
      const normalized = normalizeTemplateFormatting(value);
      if (normalized.split(/\s+/).filter(Boolean).length >= 10) {
        saveLocalWritingDraftHistory(exam, taskId, question?.id, normalized, {
          goldenRewrite,
        });
        refreshWritingHistory();
      }
    }
  }, [timerPaused, value, exam, taskId, question?.id, goldenRewrite, refreshWritingHistory]);

  // Resolved golden rewrite (live evaluation prop or latest saved submission)
  const resolvedGoldenRewrite = useMemo(() => {
    const fromProp = normalizeTemplateFormatting(goldenRewrite || "");
    if (fromProp.length > 15) return fromProp;
    const fromHistory = historyEntries.find((h) => h.goldenRewrite && h.goldenRewrite.length > 15);
    return fromHistory?.goldenRewrite ? normalizeTemplateFormatting(fromHistory.goldenRewrite) : "";
  }, [goldenRewrite, historyEntries]);

  // Reset blueprint shuffle index when level changes
  useEffect(() => {
    setSelectedBlueprintIndex(0);
  }, [level]);

  // Ensure selectedSource stays valid if a custom template is deleted or history changes
  useEffect(() => {
    if (selectedSource === "golden" && !resolvedGoldenRewrite) {
      setSelectedSource("system");
    } else if (selectedSource.startsWith("custom:")) {
      const cid = selectedSource.slice("custom:".length);
      if (!customTemplates.some((t) => t.id === cid)) {
        setSelectedSource("system");
      }
    } else if (selectedSource.startsWith("history:")) {
      const hid = selectedSource.slice("history:".length);
      if (!historyEntries.some((h) => h.id === hid)) {
        setSelectedSource("system");
      }
    }
  }, [selectedSource, resolvedGoldenRewrite, customTemplates, historyEntries]);

  // Active guide text & label (all sources pass through normalizeTemplateFormatting)
  const { activeGuideText, activeSourceLabel } = useMemo(() => {
    if (selectedSource === "golden" && resolvedGoldenRewrite) {
      return {
        activeGuideText: normalizeTemplateFormatting(resolvedGoldenRewrite),
        activeSourceLabel: "بازنویسی طلایی (CLB 9+)",
      };
    }

    if (selectedSource.startsWith("custom:")) {
      const cid = selectedSource.slice("custom:".length);
      const found = customTemplates.find((t) => t.id === cid);
      if (found) {
        return {
          activeGuideText: normalizeTemplateFormatting(found.template_text),
          activeSourceLabel: `متن دلخواه من: ${found.title}`,
        };
      }
    }

    if (selectedSource.startsWith("history:")) {
      const hid = selectedSource.slice("history:".length);
      const found = historyEntries.find((h) => h.id === hid);
      if (found) {
        const dateLabel = formatShortFaDate(found.createdAt);
        const scorePart = found.scoreLabel ? ` (${found.scoreLabel})` : "";
        return {
          activeGuideText: normalizeTemplateFormatting(found.text),
          activeSourceLabel: `تلاش قبلی${dateLabel ? ` • ${dateLabel}` : ""}${scorePart}`,
        };
      }
    }

    const bp = blueprints[selectedBlueprintIndex % (blueprints.length || 1)];
    return {
      activeGuideText: bp ? normalizeTemplateFormatting(bp.templateText) : "",
      activeSourceLabel:
        level === "advanced"
          ? "الگوی پیشنهادی سیستم (پیشرفته)"
          : "الگوی پیشنهادی سیستم (استاندارد)",
    };
  }, [
    selectedSource,
    resolvedGoldenRewrite,
    customTemplates,
    historyEntries,
    blueprints,
    selectedBlueprintIndex,
    level,
  ]);

  const guideWordCount = useMemo(
    () => (activeGuideText ? activeGuideText.split(/\s+/).filter(Boolean).length : 0),
    [activeGuideText]
  );

  // Split guide text explicitly into paragraphs (\n\n) -> lines (\n) -> word tokens
  const guideParagraphs = useMemo(() => {
    const normalized = normalizeTemplateFormatting(activeGuideText);
    if (!normalized) return [];
    let globalIdx = 0;
    return normalized
      .split(/\n{2,}/)
      .map((para) =>
        para
          .split("\n")
          .map((line) =>
            line
              .trim()
              .split(/\s+/)
              .filter(Boolean)
              .map((word) => ({ text: word, globalIdx: globalIdx++ }))
          )
          .filter((lineTokens) => lineTokens.length > 0)
      )
      .filter((paraLines) => paraLines.length > 0);
  }, [activeGuideText]);

  // Live token-by-token comparison against user's typed text
  const { typedWords, endsWithSpace, activeWordIdx, liveAccuracy } = useMemo(() => {
    const raw = value || "";
    const trailingSpace = /\s$/.test(raw);
    const wordsList = raw.trim() ? raw.trim().split(/\s+/) : [];
    const activeIdx =
      wordsList.length === 0 ? 0 : trailingSpace ? wordsList.length : wordsList.length - 1;

    // Accuracy across completed words
    const completedCount = trailingSpace ? wordsList.length : Math.max(0, wordsList.length - 1);
    let flatWords: string[] = [];
    if (completedCount > 0) {
      flatWords = guideParagraphs.flatMap((p) => p.flatMap((l) => l.map((t) => t.text)));
    }
    let matched = 0;
    const compared = Math.min(completedCount, flatWords.length);
    for (let i = 0; i < compared; i++) {
      if (wordsList[i] === flatWords[i]) matched++;
    }
    const acc = compared > 0 ? Math.round((matched / compared) * 100) : 100;

    return {
      typedWords: wordsList,
      endsWithSpace: trailingSpace,
      activeWordIdx: activeIdx,
      liveAccuracy: acc,
    };
  }, [value, guideParagraphs]);

  // Smooth container-only auto-scroll so active word stays visible without scrolling the page
  useEffect(() => {
    if (!effectiveShadowMode) return;
    const container = guideBoxRef.current;
    const activeEl = activeWordRef.current;
    if (!container || !activeEl) return;

    const cRect = container.getBoundingClientRect();
    const aRect = activeEl.getBoundingClientRect();
    const offsetTop = aRect.top - cRect.top + container.scrollTop;
    const offsetBottom = offsetTop + aRect.height;
    const viewTop = container.scrollTop;
    const viewBottom = viewTop + container.clientHeight;

    if (offsetTop < viewTop + 6) {
      container.scrollTo({ top: Math.max(0, offsetTop - 8), behavior: "smooth" });
    } else if (offsetBottom > viewBottom - 6) {
      container.scrollTo({
        top: Math.max(0, offsetBottom - container.clientHeight + 10),
        behavior: "smooth",
      });
    }
  }, [activeWordIdx, effectiveShadowMode, activeGuideText, guideExpanded]);

  // Handle template shuffle (only for system source with >1 variations)
  const handleShuffleBlueprint = () => {
    if (remainingShuffles <= 0) return;
    setRemainingShuffles((prev) => prev - 1);
    setSelectedBlueprintIndex((prev) => prev + 1);
  };

  // Handle save custom template (preserves exact newlines)
  const handleSaveCustom = async () => {
    const formatted = normalizeTemplateFormatting(newTemplateText);
    if (!formatted) return;
    setIsSavingCustom(true);
    setCustomActionMsg(null);

    try {
      const saved = await persistCustomTemplate(
        exam,
        taskId,
        newTemplateTitle.trim() || `متن دلخواه ${customTemplates.length + 1}`,
        formatted,
        question?.id ?? null
      );

      await refreshCustomTemplates(true);
      setSelectedSource(`custom:${saved.id}`);
      setShadowMode(true);
      setNewTemplateTitle("");
      setNewTemplateText("");
      setCustomActionMsg("متن با موفقیت ذخیره و به عنوان منبع سایه‌نویسی انتخاب شد.");

      setTimeout(() => {
        setIsCustomModalOpen(false);
        setCustomActionMsg(null);
      }, 1100);
    } catch {
      setCustomActionMsg("خطا در ذخیره متن. لطفاً دوباره تلاش کنید.");
    } finally {
      setIsSavingCustom(false);
    }
  };

  // Handle delete custom template
  const handleDeleteCustom = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await removeCustomTemplate(id);
      if (selectedSource === `custom:${id}`) {
        setSelectedSource("system");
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
  const isHardBad =
    warnMinWords !== undefined || warnMaxWords !== undefined
      ? !isWithinLimit && !isWarnLimit && wordCount > 0
      : isOverLimit;

  // Functional Cut / Copy / Paste handlers
  const handleCutSelection = async () => {
    const el = textareaRef.current;
    if (!el || disabled) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (start === end) return;
    const selected = value.slice(start, end);
    setInternalClipboard(selected);
    if (!isSimulation) {
      try {
        await navigator.clipboard.writeText(selected);
      } catch {}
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
      try {
        await navigator.clipboard.writeText(selected);
      } catch {}
    }
    el.focus();
  };

  const handlePasteAtCursor = async () => {
    const el = textareaRef.current;
    if (!el || disabled) return;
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

  return (
    <div className={`w-full flex flex-col space-y-3 ${className}`}>
      {/* =========================================================================
          Toolbar 1: سایه‌نویسی Controls & Source Picker (Hidden in Official Simulator Mode)
          ========================================================================= */}
      {!isSimulation && !disableGhost && (
        <div
          dir="rtl"
          className="p-3 sm:p-3.5 rounded-2xl bg-gradient-to-r from-slate-50 via-indigo-50/40 to-slate-50 dark:from-slate-900 dark:via-indigo-950/20 dark:to-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-2.5"
        >
          {/* Toggle Switch */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShadowMode((prev) => !prev)}
              dir="ltr"
              className={`inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors focus:outline-none ${
                effectiveShadowMode
                  ? "bg-[var(--theme-primary)] justify-end"
                  : "bg-slate-300 dark:bg-slate-700 justify-start"
              }`}
              role="switch"
              aria-checked={effectiveShadowMode}
              title="فعال‌سازی یا غیرفعال‌سازی سایه‌نویسی"
            >
              <span className="h-5 w-5 rounded-full bg-white shadow-sm transition-all" />
            </button>

            <div
              className="flex items-center gap-1.5 cursor-pointer"
              onClick={() => setShadowMode((p) => !p)}
            >
              <Sparkles
                className={`w-4 h-4 ${
                  effectiveShadowMode ? "text-[var(--theme-primary)]" : "text-slate-400"
                }`}
              />
              <span
                className={`text-xs font-black select-none ${
                  effectiveShadowMode
                    ? "text-[var(--theme-primary)] dark:text-[var(--theme-accent)]"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                سایه‌نویسی
              </span>
            </div>
          </div>

          {/* Source Picker, Level Pills & Custom Text Button (Visible when سایه‌نویسی is ON) */}
          {effectiveShadowMode && (
            <div className="flex flex-wrap items-center gap-2 animate-in fade-in duration-150">
              {/* Source Selector */}
              <div className="inline-flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  aria-label="انتخاب منبع سایه‌نویسی"
                  value={selectedSource}
                  onChange={(e) => setSelectedSource(e.target.value)}
                  className="max-w-[240px] sm:max-w-[300px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/30 cursor-pointer"
                >
                  <option value="system">الگوی پیشنهادی سیستم</option>
                  {resolvedGoldenRewrite && (
                    <option value="golden">✨ بازنویسی طلایی (CLB 9+)</option>
                  )}
                  {historyEntries.length > 0 && (
                    <optgroup label="تلاش‌های قبلی شما (تاریخچه)">
                      {historyEntries.map((h) => {
                        const dt = formatShortFaDate(h.createdAt);
                        const sc = h.scoreLabel ? ` [${h.scoreLabel}]` : "";
                        return (
                          <option key={h.id} value={`history:${h.id}`}>
                            {dt ? `${dt}${sc} — ` : ""}
                            {makeShortPreview(h.text, 34)}
                          </option>
                        );
                      })}
                    </optgroup>
                  )}
                  {customTemplates.length > 0 && (
                    <optgroup label="متن‌های دلخواه من">
                      {customTemplates.map((t) => (
                        <option key={t.id} value={`custom:${t.id}`}>
                          متن دلخواه: {t.title}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              {/* System Level Pills (only when system template is selected) */}
              {selectedSource === "system" && (
                <div className="inline-flex rounded-xl bg-white dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setLevel("standard")}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                      level === "standard"
                        ? "bg-[var(--theme-primary)] text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
                    }`}
                  >
                    CLB 7–8
                  </button>
                  <button
                    type="button"
                    onClick={() => setLevel("advanced")}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                      level === "advanced"
                        ? "bg-[var(--theme-primary)] text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
                    }`}
                  >
                    CLB 9–10
                  </button>
                </div>
              )}

              {/* Shuffle Button (when system has multiple variations) */}
              {selectedSource === "system" && blueprints.length > 1 && (
                <button
                  type="button"
                  disabled={remainingShuffles <= 0}
                  onClick={handleShuffleBlueprint}
                  title={
                    remainingShuffles > 0
                      ? `تغییر نمونه (${remainingShuffles} بار باقیمانده)`
                      : "سقف تغییر نمونه مصرف شده است."
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>تغییر نمونه ({remainingShuffles})</span>
                </button>
              )}

              {/* Custom Text Manager Button */}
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
          Compact 2–3 Line Live Interactive Guide Box Above the Main Textarea
          ========================================================================= */}
      {effectiveShadowMode && guideParagraphs.length > 0 && (
        <div className="rounded-2xl border border-indigo-200/90 dark:border-indigo-800/70 bg-slate-50 dark:bg-slate-900/90 shadow-xs overflow-hidden">
          <div
            dir="rtl"
            className="px-3.5 py-1.5 bg-indigo-50/80 dark:bg-indigo-950/50 border-b border-indigo-200/70 dark:border-indigo-800/60 flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-extrabold text-indigo-900 dark:text-indigo-200 truncate">
                سایه‌نویسی: {activeSourceLabel}
              </span>
              <span
                dir="ltr"
                className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-indigo-200/60 dark:border-slate-700 shrink-0"
              >
                {Math.min(activeWordIdx, guideWordCount)}/{guideWordCount}w
              </span>
              {typedWords.length > 0 && (
                <span
                  dir="ltr"
                  className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                    liveAccuracy >= 95
                      ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                      : liveAccuracy >= 85
                      ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                      : "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                  }`}
                >
                  {liveAccuracy}%
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setGuideExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:text-indigo-900 dark:hover:text-white transition cursor-pointer shrink-0"
            >
              <span>{guideExpanded ? "جمع کردن" : "نمایش بیشتر"}</span>
              {guideExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          <div
            ref={guideBoxRef}
            dir="ltr"
            className={`px-4 py-2.5 overflow-y-auto space-y-2.5 font-sans text-sm leading-relaxed text-slate-800 dark:text-slate-100 select-text transition-[max-height] duration-200 ${
              guideExpanded ? "max-h-[18rem]" : "max-h-[5.5rem]"
            }`}
          >
            {guideParagraphs.map((paraLines, pIdx) => (
              <p key={pIdx} className="m-0 leading-relaxed">
                {paraLines.map((lineTokens, lIdx) => (
                  <React.Fragment key={lIdx}>
                    {lIdx > 0 && <br />}
                    {lineTokens.map((tok, wIdx) => {
                      const idx = tok.globalIdx;
                      const typed = typedWords[idx];
                      const isActive = idx === activeWordIdx;
                      const isCompleted = idx < activeWordIdx;
                      let cls = "text-slate-700 dark:text-slate-200";
                      let tooltip: string | undefined;

                      if (isCompleted) {
                        if (typed === tok.text) {
                          cls = "text-emerald-700/75 dark:text-emerald-400/70";
                        } else {
                          cls =
                            "bg-rose-100 dark:bg-rose-950/75 text-rose-700 dark:text-rose-300 underline decoration-rose-500 decoration-2 underline-offset-2 rounded px-0.5 font-semibold";
                          tooltip = typed ? `تایپ شما: "${typed}"` : undefined;
                        }
                      } else if (isActive) {
                        const isMidWordTypo =
                          !endsWithSpace && Boolean(typed) && !tok.text.startsWith(typed);
                        if (isMidWordTypo) {
                          cls =
                            "bg-rose-600 text-white font-bold rounded-md px-1.5 py-0.5 underline decoration-white/80 decoration-2 underline-offset-2 shadow-2xs";
                          tooltip = `تایپ شما: "${typed}"`;
                        } else {
                          cls =
                            "bg-indigo-600 text-white dark:bg-indigo-500 font-bold rounded-md px-1.5 py-0.5 shadow-2xs";
                        }
                      }

                      return (
                        <React.Fragment key={idx}>
                          {wIdx > 0 ? " " : ""}
                          <span
                            ref={isActive ? activeWordRef : undefined}
                            title={tooltip}
                            className={`inline transition-colors duration-100 ${cls}`}
                          >
                            {tok.text}
                          </span>
                        </React.Fragment>
                      );
                    })}
                  </React.Fragment>
                ))}
              </p>
            ))}
          </div>
        </div>
      )}

      {/* =========================================================================
          Toolbar 2: Writing Toolbar (Cut, Copy, Paste, Word/Sentence Count & Timer)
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
        </div>
      </div>

      {/* =========================================================================
          Main Editor Canvas (Clean, Uncluttered Writing Area)
          ========================================================================= */}
      <div className="relative w-full rounded-2xl border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-hidden shadow-xs focus-within:border-indigo-500 dark:focus-within:border-indigo-400 transition-colors">
        <textarea
          ref={(el) => {
            textareaRef.current = el;
            if (externalTextareaRef) {
              externalTextareaRef.current = el;
            }
          }}
          value={value}
          onChange={(e) => onChange(e.target.value)}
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
          placeholder={placeholder}
          className="w-full min-h-[260px] max-h-[550px] p-4 sm:p-5 bg-white dark:bg-slate-950 resize-y focus:outline-none font-mono text-sm sm:text-base leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 caret-indigo-600 dark:caret-indigo-400"
          style={{
            wordBreak: "break-word",
            tabSize: 4,
          }}
        />
      </div>

      {/* =========================================================================
          Modal: Custom Text Manager (متن دلخواه من)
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
                    متن‌های دلخواه من برای سایه‌نویسی
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    متن‌های الگوی خود را با حفظ پاراگراف‌بندی ثبت کنید تا در کادر راهنمای سایه‌نویسی نمایش داده شوند.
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
              {/* Form: Add New Custom Text */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-indigo-600" />
                  <span>ثبت متن الگوی جدید:</span>
                </span>

                <input
                  type="text"
                  value={newTemplateTitle}
                  onChange={(e) => setNewTemplateTitle(e.target.value)}
                  placeholder="عنوان (مثلاً: الگوی ایمیل شکایت رسمی تسک ۱)"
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
                    <span>{isSavingCustom ? "در حال ذخیره…" : "ذخیره و انتخاب برای سایه‌نویسی"}</span>
                  </button>
                </div>
              </div>

              {/* List: Existing Custom Texts */}
              <div className="space-y-2 pt-2">
                <span className="text-xs font-bold text-slate-500">
                  متن‌های دلخواه ذخیره‌شده شما برای این تسک ({customTemplates.length}):
                </span>

                {customTemplates.length === 0 ? (
                  <p className="text-xs text-slate-400 p-4 text-center border border-dashed rounded-xl">
                    هنوز متن دلخواهی ثبت نشده است. متن نمونه خود را در کادر بالا وارد کنید.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {customTemplates.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => {
                          setSelectedSource(`custom:${item.id}`);
                          setShadowMode(true);
                          setIsCustomModalOpen(false);
                        }}
                        className={`p-3 rounded-xl border cursor-pointer transition flex items-center justify-between gap-3 text-xs ${
                          selectedSource === `custom:${item.id}`
                            ? "bg-purple-50 dark:bg-purple-950/40 border-purple-300 text-purple-900 dark:text-purple-200 font-bold"
                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                        }`}
                      >
                        <div className="flex-1 min-w-0">
                          <p className="font-bold truncate">{item.title}</p>
                          <p className="text-[11px] text-slate-400 font-mono truncate" dir="ltr">
                            {makeShortPreview(item.template_text, 90)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => handleDeleteCustom(item.id, e)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition cursor-pointer"
                            title="حذف این متن"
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
