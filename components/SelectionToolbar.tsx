"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { usePlatform } from "./PlatformContext";
import { playNaturalSpeech } from "@/lib/ttsClient";

const QUICK_PERSIAN_DICTIONARY: Record<string, string> = {
  malfunctioning: "دچار نقص فنی / از کار افتاده",
  "heating system": "سیستم گرمایشی",
  "property manager": "مدیر ساختمان / مدیر املاک",
  "uncomfortable temperatures": "دمای نامطبوع و آزاردهنده",
  "front desk": "پذیرش / نگهبانی ساختمان",
  resolution: "راه‌حل / تصمیم نهایی",
  timeline: "جدول زمانی / مهلت مشخص",
  "task fulfillment": "انجام کامل خواسته سوال",
  coherence: "انسجام و پیوستگی متن",
  readability: "خوانایی و روانی جملات",
  vocabulary: "دامنه لغات و واژگان",
  "urgent attention": "توجه فوری و ویژه",
  uninhabitable: "غیرقابل سکونت",
  inconvenience: "زحمت / سلب آسایش",
  reimbursement: "بازپرداخت هزینه / جبران خسارت",
  maintenance: "تعمیر و نگهداری",
  rectify: "اصلاح کردن / برطرف نمودن",
  escalate: "ارجاع به مقام بالاتر / پیگیری جدی‌تر",
};

function translateToPersianLocal(text: string): string {
  const normalized = text.trim().toLowerCase();
  if (QUICK_PERSIAN_DICTIONARY[normalized]) {
    return QUICK_PERSIAN_DICTIONARY[normalized];
  }
  for (const [key, val] of Object.entries(QUICK_PERSIAN_DICTIONARY)) {
    if (normalized.includes(key)) {
      return `${val} (عبارت کلیدی آزمون: "${key}")`;
    }
  }
  const wordCount = normalized.split(/\s+/).length;
  if (wordCount === 1) {
    return `واژه منتخب آزمون («${text.trim()}») — قابل ذخیره در بانک لغات شخصی شما`;
  }
  return `عبارت کاربردی («${text.trim().slice(0, 48)}${
    text.trim().length > 48 ? "..." : ""
  }») — مناسب برای ارتقای ساختار جملات به سطح CLB 9+`;
}

export default function SelectionToolbar() {
  const { activeExam, addVocabItem } = usePlatform();

  const [selectedText, setSelectedText] = useState("");
  const [coords, setCoords] = useState<{ x: number; y: number } | null>(null);
  const [faTooltip, setFaTooltip] = useState<string | null>(null);
  const [isLoadingFa, setIsLoadingFa] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  const updateSelection = useCallback(() => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      setSelectedText("");
      setCoords(null);
      setFaTooltip(null);
      setStatusToast(null);
      return;
    }

    const text = selection.toString().trim();
    if (text.length < 2) {
      setSelectedText("");
      setCoords(null);
      setFaTooltip(null);
      setStatusToast(null);
      return;
    }

    try {
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      const centerX = Math.max(
        140,
        Math.min(window.innerWidth - 140, rect.left + rect.width / 2)
      );
      const topY = Math.max(58, rect.top - 12);

      setSelectedText(text);
      setCoords({ x: centerX, y: topY });
    } catch {
      // Ignore selection range errors
    }
  }, []);

  useEffect(() => {
    const handleMouseUp = (e: MouseEvent) => {
      if (toolbarRef.current && toolbarRef.current.contains(e.target as Node)) {
        return;
      }
      setTimeout(updateSelection, 15);
    };

    const handleKeyUp = () => {
      setTimeout(updateSelection, 15);
    };

    document.addEventListener("mouseup", handleMouseUp);
    document.addEventListener("keyup", handleKeyUp);
    return () => {
      document.removeEventListener("mouseup", handleMouseUp);
      document.removeEventListener("keyup", handleKeyUp);
    };
  }, [updateSelection]);

  if (!selectedText || !coords) return null;

  const handleSpeak = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const voice =
      activeExam === "TCF" || activeExam === "TEF"
        ? "fr-CA-JeanNeural"
        : "en-CA-LiamNeural";
    setStatusToast("🔊 در حال ارتباط با سرور صوت و پخش...");
    playNaturalSpeech(selectedText, { voice })
      .then(() => {
        setTimeout(() => setStatusToast(null), 2000);
      })
      .catch(() => {
        setStatusToast("خطا در برقراری ارتباط با سرویس صوت");
        setTimeout(() => setStatusToast(null), 2000);
      });
  };

  const handleTranslateFa = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (faTooltip) {
      setFaTooltip(null);
      return;
    }
    setIsLoadingFa(true);
    const localResult = translateToPersianLocal(selectedText);
    setFaTooltip(localResult);

    // Optional live translation refinement via MyMemory free endpoint
    try {
      const sourceLang =
        activeExam === "TCF" || activeExam === "TEF" ? "fr" : "en";
      const res = await fetch(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
          selectedText.slice(0, 180)
        )}&langpair=${sourceLang}|fa`
      );
      if (res.ok) {
        const data = await res.json();
        const translated = data?.responseData?.translatedText;
        if (translated && typeof translated === "string") {
          setFaTooltip(translated);
        }
      }
    } catch {
      // Keep local dictionary translation on network fallback
    } finally {
      setIsLoadingFa(false);
    }
  };

  const handleSaveVocab = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const translation = faTooltip || translateToPersianLocal(selectedText);
    addVocabItem(selectedText, translation);
    setStatusToast("✓ ذخیره در لغات انجام شد");
    setTimeout(() => setStatusToast(null), 2200);
  };

  return (
    <div
      ref={toolbarRef}
      style={{
        left: `${coords.x}px`,
        top: `${coords.y}px`,
        transform: "translate(-50%, -100%)",
      }}
      className="fixed z-50 flex flex-col items-center pointer-events-auto select-none"
    >
      {/* Floating Circular Button Group: Learning Tools (Pronunciation, Persian Translation, Add to Vocabulary) */}
      <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-slate-900/95 text-white shadow-2xl border border-slate-700 backdrop-blur-md">
        {/* a) TTS Speak Button */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleSpeak}
          title="تلفظ صوتی (TTS Speak)"
          className="w-8 h-8 rounded-full bg-sky-500/20 hover:bg-sky-500 text-sky-200 hover:text-white border border-sky-400/30 flex items-center justify-center text-xs font-bold transition cursor-pointer"
        >
          🔊
        </button>

        {/* b) "FA" Persian Translation Button */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleTranslateFa}
          title="ترجمه به فارسی (FA Translation)"
          className={`w-8 h-8 rounded-full border flex items-center justify-center text-xs font-extrabold transition cursor-pointer ${
            faTooltip
              ? "bg-emerald-500 text-white border-emerald-400"
              : "bg-emerald-500/20 hover:bg-emerald-500 text-emerald-200 hover:text-white border-emerald-400/30"
          }`}
        >
          FA
        </button>

        {/* c) "+" Save to Vocabulary Button (ذخیره در لغات) */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleSaveVocab}
          title="ذخیره در لغات (Save to Vocabulary)"
          className="w-8 h-8 rounded-full bg-amber-500/20 hover:bg-amber-500 text-amber-200 hover:text-slate-950 border border-amber-400/30 flex items-center justify-center text-sm font-black transition cursor-pointer"
        >
          +
        </button>
      </div>

      {/* Caret pointer */}
      <div className="w-2.5 h-2.5 bg-slate-900 rotate-45 -mt-1 border-r border-b border-slate-700" />

      {/* RTL Persian Translation / Status Tooltip below the buttons */}
      {(faTooltip || statusToast) && (
        <div
          dir="rtl"
          className="mt-2 max-w-xs sm:max-w-sm px-3.5 py-2.5 rounded-xl bg-slate-900/95 text-white border border-slate-700 shadow-2xl text-xs leading-relaxed text-end"
        >
          {statusToast && (
            <div className="font-bold text-emerald-400 mb-1">{statusToast}</div>
          )}
          {faTooltip && (
            <div>
              <span className="text-[10px] font-bold text-sky-400 block mb-0.5">
                {isLoadingFa ? "در حال ترجمه دقیق..." : "معنی و کاربرد به فارسی:"}
              </span>
              <p className="text-slate-100 font-medium">{faTooltip}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

