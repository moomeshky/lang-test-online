"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  Languages,
  Volume2,
  Highlighter,
  Bookmark,
  BookmarkCheck,
  BookOpenText,
  Eraser,
  X,
  Loader2,
} from "lucide-react";
import { usePlatform } from "@/components/PlatformContext";
import { getSupabaseClient } from "@/lib/supabase";
import { playNaturalSpeech } from "@/lib/ttsClient";
import {
  saveStudyVocabItem,
  isStudyVocabSaved,
  type StudyExamMode,
} from "@/lib/studyVocabStore";
import type { StudyLookupResponse } from "@/app/api/ai/study-lookup/route";

const HIGHLIGHT_COLORS = [
  { id: "yellow", bg: "#fef08a", label: "زرد" },
  { id: "green", bg: "#bbf7d0", label: "سبز" },
  { id: "blue", bg: "#bae6fd", label: "آبی" },
  { id: "pink", bg: "#fbcfe8", label: "صورتی" },
] as const;

const EXCLUDED_SELECTOR =
  "input, textarea, select, button, a, [contenteditable='true'], [data-no-select-popover='true'], [role='timer']";

const lookupSessionCache = new Map<string, StudyLookupResponse>();

function getClosestElement(node: Node | null): Element | null {
  if (!node) return null;
  return node.nodeType === Node.ELEMENT_NODE
    ? (node as Element)
    : node.parentElement;
}

function extractContextSentence(range: Range, selectedText: string): string {
  const el = getClosestElement(range.commonAncestorContainer);
  if (!el) return selectedText;
  const block =
    el.closest("p, li, div[data-selectable-study-text='true'], blockquote") ||
    el;
  const full = (block.textContent || "").replace(/\s+/g, " ").trim();
  if (!full || full.length <= 220) return full || selectedText;

  const idx = full.toLowerCase().indexOf(selectedText.toLowerCase());
  if (idx === -1) return full.slice(0, 220);

  // Find sentence boundaries around idx
  let start = idx;
  while (start > 0 && !/[.!?؟\n]/.test(full[start - 1])) {
    start--;
    if (idx - start > 180) break;
  }
  let end = idx + selectedText.length;
  while (end < full.length && !/[.!?؟\n]/.test(full[end])) {
    end++;
    if (end - idx > 220) break;
  }
  if (end < full.length && /[.!?؟]/.test(full[end])) end++;
  return full.slice(start, end).trim();
}

function deriveTaskCodeFromPath(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length >= 3) {
    return parts.slice(1).join("_").slice(0, 48);
  }
  return pathname.replace(/\W+/g, "_") || "general";
}

function applyHighlightToRange(range: Range, bgColor: string): boolean {
  try {
    const mark = document.createElement("mark");
    mark.setAttribute("data-study-highlight", "true");
    mark.style.backgroundColor = bgColor;
    mark.style.color = "inherit";
    mark.style.borderRadius = "3px";
    mark.style.padding = "0 2px";
    range.surroundContents(mark);
    return true;
  } catch {
    // Fallback when selection spans across inline nodes
    try {
      const fragment = range.extractContents();
      const mark = document.createElement("mark");
      mark.setAttribute("data-study-highlight", "true");
      mark.style.backgroundColor = bgColor;
      mark.style.color = "inherit";
      mark.style.borderRadius = "3px";
      mark.style.padding = "0 2px";
      mark.appendChild(fragment);
      range.insertNode(mark);
      return true;
    } catch {
      return false;
    }
  }
}

function clearHighlightsInRange(range: Range, container: Element): number {
  let removed = 0;
  const marks = Array.from(
    container.querySelectorAll("mark[data-study-highlight='true']")
  );
  for (const mark of marks) {
    let intersects = false;
    try {
      intersects = range.intersectsNode(mark);
    } catch {
      intersects = false;
    }
    if (intersects) {
      const parent = mark.parentNode;
      if (parent) {
        while (mark.firstChild) {
          parent.insertBefore(mark.firstChild, mark);
        }
        parent.removeChild(mark);
        parent.normalize();
        removed++;
      }
    }
  }
  return removed;
}

export default function SelectableTextPopover() {
  const pathname = usePathname() || "";
  const { activeExam, activeLanguage, practiceMode, examMode, addVocabItem } =
    usePlatform();

  const [isOpen, setIsOpen] = useState(false);
  const [selectedText, setSelectedText] = useState("");
  const [contextSentence, setContextSentence] = useState("");
  const [studyUnlocked, setStudyUnlocked] = useState(false);
  const [position, setPosition] = useState<{
    x: number;
    y: number;
    placement: "above" | "below";
  } | null>(null);

  const [activePanel, setActivePanel] = useState<
    "none" | "translate" | "grammar" | "highlight"
  >("none");
  const [lookupResult, setLookupResult] = useState<StudyLookupResponse | null>(
    null
  );
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [isLookupLoading, setIsLookupLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const popoverRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const containerRef = useRef<Element | null>(null);

  // Determine the 3 platform modes cleanly
  const isMockRoute = /^\/practice\/celpip\/mocks\/[^/]+/.test(pathname);
  const isSimulatorMode =
    !isMockRoute && (practiceMode === "simulator" || examMode === "simulation");
  const resolvedMode: StudyExamMode = isMockRoute
    ? "mock"
    : isSimulatorMode
    ? "simulator"
    : "practice";

  // Full learning tools are allowed ONLY in Practice & Learning Mode, OR inside explicitly unlocked post-submission/report blocks
  const allowFullStudyTools = resolvedMode === "practice" || studyUnlocked;

  const isFrenchExam =
    activeLanguage === "fr" ||
    activeExam === "TCF" ||
    activeExam === "TEF" ||
    pathname.includes("/tcf") ||
    pathname.includes("/tef");

  const closePopover = useCallback(() => {
    setIsOpen(false);
    setActivePanel("none");
    setLookupResult(null);
    setLookupError(null);
    setToastMsg(null);
    savedRangeRef.current = null;
    containerRef.current = null;
  }, []);

  const inspectSelection = useCallback(() => {
    if (typeof window === "undefined") return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      closePopover();
      return;
    }

    const text = selection.toString().replace(/\s+/g, " ").trim();
    if (text.length < 2 || text.length > 140) {
      closePopover();
      return;
    }

    const range = selection.getRangeAt(0);
    const startEl = getClosestElement(range.startContainer);
    const endEl = getClosestElement(range.endContainer);
    if (!startEl || !endEl) {
      closePopover();
      return;
    }

    // Must be inside a container marked with data-selectable-study-text="true"
    const startStudy = startEl.closest("[data-selectable-study-text='true']");
    const endStudy = endEl.closest("[data-selectable-study-text='true']");
    if (!startStudy || startStudy !== endStudy) {
      closePopover();
      return;
    }

    // Exclude inputs, buttons, links, timers, etc.
    if (
      startEl.closest(EXCLUDED_SELECTOR) ||
      endEl.closest(EXCLUDED_SELECTOR)
    ) {
      closePopover();
      return;
    }

    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      closePopover();
      return;
    }

    const halfWidth = 175;
    const clampedX = Math.max(
      halfWidth + 12,
      Math.min(window.innerWidth - halfWidth - 12, rect.left + rect.width / 2)
    );
    const nearTop = rect.top < 150;
    const placement: "above" | "below" = nearTop ? "below" : "above";
    const anchorY = nearTop ? rect.bottom + 10 : rect.top - 10;

    savedRangeRef.current = range.cloneRange();
    containerRef.current = startStudy;

    const unlocked =
      startStudy.getAttribute("data-study-unlocked") === "true";
    const sentence = extractContextSentence(range, text);

    setSelectedText(text);
    setContextSentence(sentence);
    setStudyUnlocked(unlocked);
    setPosition({ x: clampedX, y: anchorY, placement });
    setActivePanel("none");
    setLookupResult(null);
    setLookupError(null);
    setToastMsg(null);
    setIsSaved(isStudyVocabSaved(text, activeExam));
    setIsOpen(true);
  }, [activeExam, closePopover]);

  useEffect(() => {
    const handleMouseUp = (e: MouseEvent) => {
      if (popoverRef.current?.contains(e.target as Node)) return;
      setTimeout(inspectSelection, 20);
    };

    const handleDblClick = (e: MouseEvent) => {
      if (popoverRef.current?.contains(e.target as Node)) return;
      setTimeout(inspectSelection, 20);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closePopover();
        return;
      }
      if (e.shiftKey || e.key === "ArrowLeft" || e.key === "ArrowRight") {
        setTimeout(inspectSelection, 20);
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        // Let mouseup re-evaluate if user starts a new selection
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closePopover();
      }
    };

    document.addEventListener("mouseup", handleMouseUp);
    document.addEventListener("dblclick", handleDblClick);
    document.addEventListener("keyup", handleKeyUp);
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mouseup", handleMouseUp);
      document.removeEventListener("dblclick", handleDblClick);
      document.removeEventListener("keyup", handleKeyUp);
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [inspectSelection, closePopover]);

  // Close popover on route change
  useEffect(() => {
    closePopover();
  }, [pathname, closePopover]);

  const fetchLookup = useCallback(async (forceRefresh = false) => {
    const cacheKey = `${isFrenchExam ? "fr" : "en"}|${activeExam}|${selectedText.toLowerCase()}|${contextSentence.slice(0, 80)}`;
    if (!forceRefresh) {
      const cached = lookupSessionCache.get(cacheKey);
      if (cached && cached.translation_fa?.trim()) {
        setLookupError(null);
        setLookupResult(cached);
        return cached;
      }
    }

    setIsLookupLoading(true);
    setLookupError(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      try {
        const sb = getSupabaseClient();
        if (sb) {
          const {
            data: { session },
          } = await sb.auth.getSession();
          if (session?.access_token) {
            headers.Authorization = `Bearer ${session.access_token}`;
          }
        }
      } catch {}

      const res = await fetch("/api/ai/study-lookup", {
        method: "POST",
        headers,
        body: JSON.stringify({
          text: selectedText,
          contextSentence,
          exam: activeExam,
          language: isFrenchExam ? "fr" : "en",
        }),
      });
      const raw = (await res.json().catch(() => ({}))) as Partial<StudyLookupResponse> & {
        message?: string;
        error?: string;
      };

      const trFa = typeof raw?.translation_fa === "string" ? raw.translation_fa.trim() : "";
      if (!res.ok || !trFa) {
        const errMsg =
          (typeof raw?.message === "string" && raw.message.trim()) ||
          (res.status === 429
            ? "سقف درخواست‌های ترجمه در این ساعت تکمیل شد. لطفاً کمی بعد دوباره تلاش کنید."
            : "سرویس ترجمه هوشمند موقتاً در دسترس نیست. لطفاً دوباره تلاش کنید.");
        setLookupResult(null);
        setLookupError(errMsg);
        return null;
      }

      const data: StudyLookupResponse = {
        translation_fa: trFa,
        synonyms: Array.isArray(raw.synonyms) ? raw.synonyms : [],
        grammar_note_fa:
          typeof raw.grammar_note_fa === "string" ? raw.grammar_note_fa.trim() : "",
        source: raw.source === "local" ? "local" : "ai",
      };
      lookupSessionCache.set(cacheKey, data);
      setLookupResult(data);
      return data;
    } catch {
      setLookupResult(null);
      setLookupError("خطا در برقراری ارتباط با سرویس ترجمه. لطفاً دوباره تلاش کنید.");
      return null;
    } finally {
      setIsLookupLoading(false);
    }
  }, [selectedText, contextSentence, activeExam, isFrenchExam]);

  const handleOpenTranslate = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (activePanel === "translate") {
      setActivePanel("none");
      return;
    }
    setActivePanel("translate");
    await fetchLookup();
  };

  const handleOpenGrammar = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (activePanel === "grammar") {
      setActivePanel("none");
      return;
    }
    setActivePanel("grammar");
    await fetchLookup();
  };

  const handleSpeak = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isSpeaking) return;
    setIsSpeaking(true);
    try {
      const voice = isFrenchExam ? "fr-CA-JeanNeural" : "en-CA-LiamNeural";
      await playNaturalSpeech(selectedText, { voice, rate: "+0%" });
    } catch {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(selectedText);
          u.lang = isFrenchExam ? "fr-CA" : "en-CA";
          window.speechSynthesis.speak(u);
        } catch {}
      }
    } finally {
      setIsSpeaking(false);
    }
  };

  const handleHighlight = (e: React.MouseEvent, color: string) => {
    e.preventDefault();
    e.stopPropagation();
    const range = savedRangeRef.current;
    if (!range) return;
    const ok = applyHighlightToRange(range, color);
    if (ok) {
      window.getSelection()?.removeAllRanges();
      setToastMsg("متن هایلایت شد");
      setTimeout(() => closePopover(), 550);
    }
  };

  const handleClearHighlight = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const range = savedRangeRef.current;
    const container = containerRef.current;
    if (!range || !container) return;
    const count = clearHighlightsInRange(range, container);
    window.getSelection()?.removeAllRanges();
    setToastMsg(count > 0 ? "هایلایت پاک شد" : "هایلایتی در این بخش یافت نشد");
    setTimeout(() => closePopover(), 650);
  };

  const handleSaveWord = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    let res = lookupResult;
    if (!res) {
      res = await fetchLookup();
    }
    const translation = res?.translation_fa || selectedText;
    saveStudyVocabItem({
      text: selectedText,
      translation,
      synonyms: res?.synonyms,
      grammarNote: res?.grammar_note_fa,
      contextSentence,
      exam: activeExam,
      taskCode: deriveTaskCodeFromPath(pathname),
      mode: resolvedMode,
    });
    addVocabItem(selectedText, translation);
    setIsSaved(true);
    setToastMsg("در بانک لغات شما ذخیره شد ✓");
  };

  if (!isOpen || !position || !selectedText) return null;

  return (
    <div
      ref={popoverRef}
      dir="rtl"
      role="dialog"
      aria-label="ابزار مطالعه متن انتخاب‌شده"
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
        transform:
          position.placement === "above"
            ? "translate(-50%, -100%)"
            : "translate(-50%, 0%)",
      }}
      className="fixed z-50 w-max max-w-[min(94vw,420px)] rounded-2xl bg-slate-900/95 text-white border border-slate-700/90 shadow-2xl backdrop-blur-md p-2 space-y-2 animate-in fade-in zoom-in-95 duration-150 select-none"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Primary Action Bar */}
      <div className="flex items-center gap-1 flex-wrap">
        {allowFullStudyTools ? (
          <>
            <button
              type="button"
              onClick={handleOpenTranslate}
              className={`h-8 px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                activePanel === "translate"
                  ? "bg-emerald-600 text-white"
                  : "hover:bg-slate-800 text-slate-100"
              }`}
              title="ترجمه در بافت جمله و مترادف‌های آزمون"
            >
              <Languages className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>ترجمه و مترادف</span>
            </button>

            <button
              type="button"
              onClick={handleSpeak}
              disabled={isSpeaking}
              className="h-8 px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 hover:bg-slate-800 text-slate-100 transition cursor-pointer disabled:opacity-60"
              title={isFrenchExam ? "تلفظ فرانسوی" : "تلفظ انگلیسی"}
            >
              {isSpeaking ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400 shrink-0" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              )}
              <span>تلفظ</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setActivePanel((p) => (p === "highlight" ? "none" : "highlight"));
              }}
              className={`h-8 px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                activePanel === "highlight"
                  ? "bg-amber-500 text-slate-950"
                  : "hover:bg-slate-800 text-slate-100"
              }`}
              title="هایلایت کردن متن"
            >
              <Highlighter className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>هایلایت</span>
            </button>

            <button
              type="button"
              onClick={handleSaveWord}
              className={`h-8 px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                isSaved
                  ? "bg-indigo-600 text-white"
                  : "hover:bg-slate-800 text-slate-100"
              }`}
              title="ذخیره در بانک لغات"
            >
              {isSaved ? (
                <BookmarkCheck className="w-3.5 h-3.5 text-indigo-200 shrink-0" />
              ) : (
                <Bookmark className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              )}
              <span>{isSaved ? "ذخیره شد" : "ذخیره"}</span>
            </button>

            <button
              type="button"
              onClick={handleOpenGrammar}
              className={`h-8 px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                activePanel === "grammar"
                  ? "bg-violet-600 text-white"
                  : "hover:bg-slate-800 text-slate-100"
              }`}
              title="نکته گرامری و کاربرد در جمله"
            >
              <BookOpenText className="w-3.5 h-3.5 text-violet-400 shrink-0" />
              <span>گرامر</span>
            </button>
          </>
        ) : (
          /* Exam Simulator & Full Mock Exam: Lightweight Highlight ONLY */
          <div className="flex items-center gap-1.5 px-1">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-300 pl-1">
              <Highlighter className="w-3.5 h-3.5 text-amber-300" />
              <span>هایلایت آزمون:</span>
            </span>
            {HIGHLIGHT_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={(e) => handleHighlight(e, c.bg)}
                title={`هایلایت ${c.label}`}
                style={{ backgroundColor: c.bg }}
                className="w-5 h-5 rounded-full border border-white/40 hover:scale-110 transition cursor-pointer"
              />
            ))}
            <button
              type="button"
              onClick={handleClearHighlight}
              title="پاک کردن هایلایت"
              className="h-7 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition"
            >
              <Eraser className="w-3 h-3" />
              <span>پاک کردن</span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={closePopover}
          aria-label="بستن"
          className="h-7 w-7 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white inline-flex items-center justify-center transition cursor-pointer ms-auto shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Practice Mode Highlight Swatch Row */}
      {allowFullStudyTools && activePanel === "highlight" && (
        <div className="pt-2 border-t border-slate-700/80 flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            {HIGHLIGHT_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={(e) => handleHighlight(e, c.bg)}
                title={`هایلایت ${c.label}`}
                style={{ backgroundColor: c.bg }}
                className="w-6 h-6 rounded-full border-2 border-white/40 hover:scale-110 transition cursor-pointer"
              />
            ))}
          </div>
          <button
            type="button"
            onClick={handleClearHighlight}
            className="h-7 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition"
          >
            <Eraser className="w-3 h-3" />
            <span>پاک کردن هایلایت</span>
          </button>
        </div>
      )}

      {/* Context Translation & Synonyms Panel */}
      {allowFullStudyTools && activePanel === "translate" && (
        <div className="pt-2 border-t border-slate-700/80 px-1.5 space-y-2 text-xs max-w-[380px]">
          <div dir="ltr" className="text-[11px] font-en font-bold text-emerald-300 truncate">
            &ldquo;{selectedText}&rdquo;
          </div>
          {isLookupLoading ? (
            <div className="flex items-center gap-2 text-slate-300 py-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
              <span>در حال تحلیل ترجمه در بافت جمله…</span>
            </div>
          ) : lookupError ? (
            <div className="space-y-1.5 py-0.5">
              <p className="text-amber-300 leading-relaxed font-medium">
                {lookupError}
              </p>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  void fetchLookup(true);
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 text-[11px] font-bold transition cursor-pointer"
              >
                ↻ تلاش مجدد
              </button>
            </div>
          ) : lookupResult ? (
            <>
              <p className="text-slate-100 leading-relaxed font-medium">
                {lookupResult.translation_fa}
              </p>
              {lookupResult.synonyms.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-bold text-slate-400">
                    مترادف‌های کاربردی آزمون:
                  </div>
                  <div dir="ltr" className="flex flex-wrap gap-1.5">
                    {lookupResult.synonyms.map((syn, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-emerald-200 font-en text-[11px] font-semibold"
                      >
                        {syn}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="text-slate-400 py-0.5">
              ترجمه‌ای یافت نشد.
            </p>
          )}
        </div>
      )}

      {/* Grammar / Usage Note Panel */}
      {allowFullStudyTools && activePanel === "grammar" && (
        <div className="pt-2 border-t border-slate-700/80 px-1.5 space-y-1.5 text-xs max-w-[380px]">
          <div dir="ltr" className="text-[11px] font-en font-bold text-violet-300 truncate">
            &ldquo;{selectedText}&rdquo;
          </div>
          {isLookupLoading ? (
            <div className="flex items-center gap-2 text-slate-300 py-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-400" />
              <span>در حال استخراج نکته گرامری…</span>
            </div>
          ) : lookupError ? (
            <div className="space-y-1.5 py-0.5">
              <p className="text-amber-300 leading-relaxed font-medium">
                {lookupError}
              </p>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  void fetchLookup(true);
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-violet-300 text-[11px] font-bold transition cursor-pointer"
              >
                ↻ تلاش مجدد
              </button>
            </div>
          ) : lookupResult ? (
            <p className="text-slate-100 leading-relaxed">
              {lookupResult.grammar_note_fa || "نکته گرامری جداگانه‌ای برای این عبارت ثبت نشد."}
            </p>
          ) : (
            <p className="text-slate-400 py-0.5">
              نکته گرامری یافت نشد.
            </p>
          )}
        </div>
      )}

      {/* Toast confirmation */}
      {toastMsg && (
        <div className="pt-1.5 border-t border-slate-700/80 px-1.5 text-[11px] font-bold text-emerald-300 text-center">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
