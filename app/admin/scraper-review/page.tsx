"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Layers,
  CheckCircle2,
  Trash2,
  ExternalLink,
  Flame,
  Clock,
  Sparkles,
  Search,
  Filter,
  Check,
  X,
  AlertCircle,
  FileText,
  RefreshCw,
  Send,
} from "lucide-react";
import AdminLayout from "@/components/admin/AdminLayout";
import { FlagIcon } from "@/components/FlagIcon";

interface ScrapedQueueItem {
  id: string;
  exam: string;
  skill: string;
  task_id: string;
  title: string;
  prompt_text: string;
  passage?: string;
  prep_time_seconds?: number;
  response_time_seconds?: number;
  sample_answer?: string;
  metadata?: {
    frequency?: "high" | "medium" | "standard";
    difficulty?: "easy" | "medium" | "hard";
    mock_set_id?: string;
  };
  extracted_at?: string;
  source_url?: string;
}

const EXAM_META: Record<string, { title: string; flag: "ca" | "gb" | "fr"; color: string }> = {
  celpip: { title: "CELPIP General", flag: "ca", color: "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border-red-200 dark:border-red-900" },
  "pte-core": { title: "PTE Core™", flag: "gb", color: "bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border-teal-200 dark:border-teal-900" },
  pte: { title: "PTE Core™", flag: "gb", color: "bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border-teal-200 dark:border-teal-900" },
  "tcf-canada": { title: "TCF Canada", flag: "fr", color: "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-900" },
  tcf: { title: "TCF Canada", flag: "fr", color: "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-900" },
  "tef-canada": { title: "TEF Canada", flag: "fr", color: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-900" },
  tef: { title: "TEF Canada", flag: "fr", color: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-900" },
};

export default function ScraperReviewPage() {
  const [items, setItems] = useState<ScrapedQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [examFilter, setExamFilter] = useState("all");
  const [skillFilter, setSkillFilter] = useState("all");
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const fetchQueue = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/scraper-queue");
      if (res.ok) {
        const data = await res.json();
        setItems(data.questions || []);
      }
    } catch {
      setActionMessage({ type: "error", text: "خطا در دریافت صف بازبینی خزشگر." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueue();
  }, []);

  const handleApprove = async (item: ScrapedQueueItem) => {
    setActionInProgress(item.id);
    try {
      const res = await fetch("/api/admin/scraper-queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve", question: item }),
      });

      if (res.ok) {
        setItems((prev) => prev.filter((i) => i.id !== item.id));
        setActionMessage({ type: "success", text: `سوال «${item.title}» تایید و به بانک سوالات منتشر شد.` });
      } else {
        setActionMessage({ type: "error", text: "خطا در انتشار سوال." });
      }
    } catch {
      setActionMessage({ type: "error", text: "خطا در برقراری ارتباط با سرور." });
    } finally {
      setActionInProgress(null);
      setTimeout(() => setActionMessage(null), 3500);
    }
  };

  const handleDiscard = async (id: string) => {
    setActionInProgress(id);
    try {
      const res = await fetch("/api/admin/scraper-queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "discard", id }),
      });

      if (res.ok) {
        setItems((prev) => prev.filter((i) => i.id !== id));
        setActionMessage({ type: "success", text: "سوال از صف بازبینی حذف شد." });
      } else {
        setActionMessage({ type: "error", text: "خطا در رد سوال." });
      }
    } catch {
      setActionMessage({ type: "error", text: "خطا در برقراری ارتباط با سرور." });
    } finally {
      setActionInProgress(null);
      setTimeout(() => setActionMessage(null), 3000);
    }
  };

  const handleApproveAllFiltered = async () => {
    if (!confirm(`آیا از تایید و انتشار تمام ${filteredItems.length} سوال انتخاب شده اطمینان دارید؟`)) return;

    setActionInProgress("all");
    let successCount = 0;

    for (const item of filteredItems) {
      try {
        const res = await fetch("/api/admin/scraper-queue", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "approve", question: item }),
        });
        if (res.ok) successCount++;
      } catch {
        // Continue
      }
    }

    setActionMessage({ type: "success", text: `${successCount} سوال با موفقیت به بانک آزمون اضافه شدند.` });
    setActionInProgress(null);
    fetchQueue();
    setTimeout(() => setActionMessage(null), 4000);
  };

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (examFilter !== "all" && item.exam !== examFilter) return false;
      if (skillFilter !== "all" && item.skill !== skillFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = item.title?.toLowerCase().includes(q);
        const matchesPrompt = item.prompt_text?.toLowerCase().includes(q);
        const matchesTask = item.task_id?.toLowerCase().includes(q);
        if (!matchesTitle && !matchesPrompt && !matchesTask) return false;
      }
      return true;
    });
  }, [items, examFilter, skillFilter, searchQuery]);

  return (
    <AdminLayout activeTab="scraper">
      <div className="space-y-6">
        {/* Header & Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              <Layers className="w-6 h-6 text-amber-500" />
              <span>صف بازبینی و انتشار خزشگر خودکار</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              بررسی سوالات جمع‌آوری‌شده توسط ربات خزشگر، تایید کیفیت و انتشار آنی به پلتفرم داوطلبان
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchQueue}
              className="p-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 transition cursor-pointer"
              title="بارگذاری مجدد صف"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            {filteredItems.length > 0 && (
              <button
                type="button"
                onClick={handleApproveAllFiltered}
                disabled={actionInProgress === "all"}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>تایید دسته‌جمعی ({filteredItems.length})</span>
              </button>
            )}
          </div>
        </div>

        {/* Feedback Alert */}
        {actionMessage && (
          <div
            className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center gap-2 animate-in fade-in duration-150 ${
              actionMessage.type === "success"
                ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 text-emerald-700 dark:text-emerald-300"
                : "bg-rose-50 dark:bg-rose-950/50 border-rose-200 text-rose-700 dark:text-rose-300"
            }`}
          >
            {actionMessage.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600" />
            )}
            <span>{actionMessage.text}</span>
          </div>
        )}

        {/* Filter Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجو در متن یا عنوان سوالات خزش‌شده..."
                className="w-full px-4 py-2.5 ps-10 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-3 pointer-events-none" />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={examFilter}
                onChange={(e) => setExamFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold focus:outline-none"
              >
                <option value="all">همه آزمون‌ها</option>
                <option value="celpip">CELPIP General</option>
                <option value="pte-core">PTE Core™</option>
                <option value="tcf-canada">TCF Canada</option>
                <option value="tef-canada">TEF Canada</option>
              </select>

              <select
                value={skillFilter}
                onChange={(e) => setSkillFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold focus:outline-none"
              >
                <option value="all">همه مهارت‌ها</option>
                <option value="speaking">Speaking</option>
                <option value="writing">Writing</option>
                <option value="reading">Reading</option>
                <option value="listening">Listening</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
            <span>تعداد موارد در صف تایید: {filteredItems.length} سوال</span>
            <span>منبع: خزشگر خودکار Playwright + DuckDuckGo</span>
          </div>
        </div>

        {/* Staged Items List */}
        {loading ? (
          <div className="py-16 text-center text-slate-400">
            <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-xs">در حال بارگذاری صف استیجینگ...</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/80 text-emerald-600 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
              صف بازبینی خالی است!
            </h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              تمام سوالات خزش‌شده تایید و به پلتفرم منتقل شده‌اند. برای جمع‌آوری سوالات جدید، خزشگر را اجرا نمایید:
              <br />
              <code className="text-indigo-600 font-mono text-[11px] mt-1 inline-block">
                python scripts/scraper_agent/agent.py --auto-crawl
              </code>
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredItems.map((item) => {
              const meta = EXAM_META[item.exam] || EXAM_META.celpip;
              const isProcessing = actionInProgress === item.id;
              const isPrediction = item.metadata?.frequency === "high";

              return (
                <div
                  key={item.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4 hover:border-slate-300 dark:hover:border-slate-700 transition"
                >
                  {/* Top Bar: Exam, Skill, Tags, Source */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border ${meta.color}`}>
                        <FlagIcon country={meta.flag} className="w-3.5 h-2 rounded-xs" />
                        <span dir="ltr">{meta.title}</span>
                      </span>

                      <span className="text-xs font-bold uppercase text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                        {item.skill}
                      </span>

                      <span className="text-xs font-mono text-slate-400">
                        تسک: {item.task_id}
                      </span>

                      {isPrediction && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                          <Flame className="w-3 h-3" />
                          <span>Real Exam</span>
                        </span>
                      )}

                      {item.metadata?.difficulty && (
                        <span className="text-[10px] text-slate-400 font-mono px-2 py-0.5 rounded bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                          سطح: {item.metadata.difficulty}
                        </span>
                      )}
                    </div>

                    {item.source_url && (
                      <a
                        href={item.source_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-indigo-600 transition"
                      >
                        <span className="truncate max-w-[200px]" dir="ltr">
                          {item.source_url}
                        </span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    )}
                  </div>

                  {/* Question Content */}
                  <div className="space-y-2.5">
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                      {item.title}
                    </h3>

                    {/* Prompt Box */}
                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
                      <span className="text-[10px] font-bold text-slate-400 block mb-1">
                        صورت سوال (Prompt Text):
                      </span>
                      <p className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed font-sans whitespace-pre-wrap" dir="ltr">
                        {item.prompt_text}
                      </p>
                    </div>

                    {/* Reading Passage if available */}
                    {item.passage && (
                      <div className="p-3.5 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200/50 dark:border-indigo-900/40">
                        <span className="text-[10px] font-bold text-indigo-500 block mb-1">
                          متن ریدینگ (Passage):
                        </span>
                        <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed font-sans line-clamp-4" dir="ltr">
                          {item.passage}
                        </p>
                      </div>
                    )}

                    {/* Sample Answer if available */}
                    {item.sample_answer && (
                      <div className="p-3.5 rounded-2xl bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-900/40">
                        <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 block mb-1">
                          نمونه پاسخ استخراج‌شده (Model Answer):
                        </span>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-sans line-clamp-3" dir="ltr">
                          {item.sample_answer}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Actions Toolbar */}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="text-[11px] text-slate-400">
                      شناسه: <code className="font-mono text-[10px]">{item.id}</code>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleDiscard(item.id)}
                        disabled={isProcessing}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 border border-rose-200 dark:border-rose-900/50 transition cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>رد و حذف</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleApprove(item)}
                        disabled={isProcessing}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs shadow-emerald-600/20 transition cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                        <span>{isProcessing ? "در حال انتشار..." : "تایید و انتشار به سایت"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

