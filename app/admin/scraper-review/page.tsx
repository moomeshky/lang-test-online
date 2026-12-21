"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Layers,
  CheckCircle2,
  Trash2,
  ExternalLink,
  Flame,
  Search,
  Check,
  AlertCircle,
  RefreshCw,
  Image as ImageIcon,
  Volume2,
  ShieldAlert,
  Database,
  ChevronRight,
  ChevronLeft,
  Award,
  ZoomIn,
  X,
} from "lucide-react";
import AdminLayout from "@/components/admin/AdminLayout";
import { FlagIcon } from "@/components/FlagIcon";
import { getAdminAuthHeaders } from "@/lib/adminAuth";

interface ScrapedQueueItem {
  id: string;
  crawler_row_id?: number;
  exam: string;
  raw_exam_type?: string;
  skill: string;
  task_id: string;
  raw_section?: string;
  title: string;
  prompt_text: string;
  passage?: string;
  transcript?: string;
  options?: unknown;
  answer_key?: unknown;
  explanation?: string;
  media_type?: string;
  image_path?: string | null;
  audio_path?: string | null;
  preview_image_url?: string | null;
  preview_audio_url?: string | null;
  prep_time_seconds?: number;
  response_time_seconds?: number;
  sample_answer?: string;
  validity?: string;
  validity_score?: number;
  appeared_in_official_exam?: boolean;
  difficulty?: string;
  source_name?: string;
  source_url?: string;
  tags?: string[];
  metadata?: {
    frequency?: "high" | "medium" | "standard";
    difficulty?: "easy" | "medium" | "hard";
    mock_set_id?: string;
  };
  extracted_at?: string;
}

const EXAM_META: Record<
  string,
  { title: string; flag: "ca" | "gb" | "fr"; color: string }
> = {
  celpip: {
    title: "CELPIP General",
    flag: "ca",
    color:
      "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border-red-200 dark:border-red-900",
  },
  "pte-core": {
    title: "PTE Core™",
    flag: "gb",
    color:
      "bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border-teal-200 dark:border-teal-900",
  },
  pte: {
    title: "PTE Core™",
    flag: "gb",
    color:
      "bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border-teal-200 dark:border-teal-900",
  },
  "tcf-canada": {
    title: "TCF Canada",
    flag: "fr",
    color:
      "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-900",
  },
  tcf: {
    title: "TCF Canada",
    flag: "fr",
    color:
      "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-900",
  },
  "tef-canada": {
    title: "TEF Canada",
    flag: "fr",
    color:
      "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-900",
  },
  tef: {
    title: "TEF Canada",
    flag: "fr",
    color:
      "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-900",
  },
};

function renderOptionsPreview(options: unknown) {
  if (!Array.isArray(options) || options.length === 0) return null;
  const first = options[0];

  if (first && typeof first === "object" && "blank" in first && "choices" in first) {
    return (
      <div className="space-y-1.5" dir="ltr">
        {(options as { blank: number; choices: string[] }[]).map((g, idx) => (
          <div key={idx} className="text-xs flex flex-wrap items-center gap-1.5">
            <span className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
              Blank {g.blank ?? idx + 1}
            </span>
            <span className="text-slate-600 dark:text-slate-300">
              {Array.isArray(g.choices) ? g.choices.join(" | ") : ""}
            </span>
          </div>
        ))}
      </div>
    );
  }

  if (first && typeof first === "object" && "question" in first && "choices" in first) {
    return (
      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1" dir="ltr">
        {(options as { question: number; choices: string[] }[]).map((qItem, idx) => (
          <div key={idx} className="text-xs flex flex-wrap items-center gap-1.5">
            <span className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300">
              Q{qItem.question ?? idx + 1}
            </span>
            <span className="text-slate-600 dark:text-slate-300">
              {Array.isArray(qItem.choices) ? qItem.choices.join(" | ") : ""}
            </span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300" dir="ltr">
      {options.map((opt, idx) => (
        <li
          key={idx}
          className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/70"
        >
          {String(opt)}
        </li>
      ))}
    </ul>
  );
}

export default function ScraperReviewPage() {
  const [items, setItems] = useState<ScrapedQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [examFilter, setExamFilter] = useState("all");
  const [skillFilter, setSkillFilter] = useState("all");
  const [mediaFilter, setMediaFilter] = useState("all");
  const [validityFilter, setValidityFilter] = useState("all");
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [totalStaged, setTotalStaged] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [statsByExam, setStatsByExam] = useState<Record<string, number>>({});
  const [publishedCount, setPublishedCount] = useState(0);
  const [discardedCount, setDiscardedCount] = useState(0);
  const [crawlerAvailable, setCrawlerAvailable] = useState(false);
  const [crawlerDir, setCrawlerDir] = useState("");

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchQueue = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (examFilter !== "all") qs.set("exam", examFilter);
      if (skillFilter !== "all") qs.set("skill", skillFilter);
      if (mediaFilter !== "all") qs.set("media", mediaFilter);
      if (validityFilter !== "all") qs.set("validity", validityFilter);
      if (debouncedSearch) qs.set("search", debouncedSearch);
      qs.set("page", String(page));
      qs.set("pageSize", String(pageSize));

      const authHeaders = await getAdminAuthHeaders();
      const res = await fetch(`/api/admin/scraper-queue?${qs.toString()}`, {
        headers: authHeaders,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setItems(data.questions || []);
        setTotalStaged(data.totalStaged ?? (data.questions || []).length);
        setTotalPages(data.totalPages || 1);
        setStatsByExam(data.statsByExam || {});
        setPublishedCount(data.publishedCount || 0);
        setDiscardedCount(data.discardedCount || 0);
        setCrawlerAvailable(Boolean(data.crawlerAvailable));
        setCrawlerDir(data.crawlerDir || "");
        setSelectedIds(new Set());
      } else {
        setActionMessage({
          type: "error",
          text: data.error || "خطا در دریافت صف بازبینی خزشگر.",
        });
      }
    } catch {
      setActionMessage({
        type: "error",
        text: "خطا در دریافت صف بازبینی خزشگر.",
      });
    } finally {
      setLoading(false);
    }
  }, [examFilter, skillFilter, mediaFilter, validityFilter, debouncedSearch, page]);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectPage = () => {
    if (selectedIds.size === items.length && items.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map((i) => i.id)));
    }
  };

  const handleSingleAction = async (
    item: ScrapedQueueItem,
    action: "approve" | "quarantine" | "discard"
  ) => {
    setActionInProgress(item.id);
    try {
      const authHeaders = await getAdminAuthHeaders({ "Content-Type": "application/json" });
      const res = await fetch("/api/admin/scraper-queue", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          action,
          id: item.id,
          question: item,
        }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setItems((prev) => prev.filter((i) => i.id !== item.id));
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(item.id);
          return next;
        });
        setTotalStaged((c) => Math.max(0, c - 1));
        if (action === "discard") {
          setDiscardedCount((c) => c + 1);
        } else {
          setPublishedCount((c) => c + 1);
        }
        setActionMessage({
          type: "success",
          text:
            action === "approve"
              ? `سوال «${item.title}» تایید و به بانک سوالات منتشر شد.`
              : action === "quarantine"
              ? `سوال «${item.title}» به بخش قرنطینه منتقل شد.`
              : `سوال «${item.title}» از صف بازبینی حذف شد.`,
        });
      } else {
        setActionMessage({
          type: "error",
          text: data.error || "خطا در اجرای عملیات روی سوال.",
        });
      }
    } catch {
      setActionMessage({
        type: "error",
        text: "خطا در برقراری ارتباط با سرور.",
      });
    } finally {
      setActionInProgress(null);
      setTimeout(() => setActionMessage(null), 4000);
    }
  };

  const handleBatchAction = async (
    action: "approve" | "quarantine" | "discard"
  ) => {
    const targetIds = Array.from(selectedIds);
    if (targetIds.length === 0) return;

    const actionLabel =
      action === "approve"
        ? "تایید و انتشار"
        : action === "quarantine"
        ? "انتقال به قرنطینه"
        : "رد و حذف";

    if (
      !confirm(
        `آیا از ${actionLabel} ${targetIds.length} سوال انتخاب‌شده اطمینان دارید؟`
      )
    ) {
      return;
    }

    setActionInProgress("batch");
    try {
      const authHeaders = await getAdminAuthHeaders({ "Content-Type": "application/json" });
      const res = await fetch("/api/admin/scraper-queue", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ action, ids: targetIds }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setActionMessage({
          type: "success",
          text:
            data.message ||
            `${targetIds.length} سوال با موفقیت ${actionLabel} شدند.`,
        });
        await fetchQueue();
      } else {
        setActionMessage({
          type: "error",
          text: data.error || "خطا در عملیات دسته‌جمعی.",
        });
      }
    } catch {
      setActionMessage({
        type: "error",
        text: "خطا در برقراری ارتباط با سرور.",
      });
    } finally {
      setActionInProgress(null);
      setTimeout(() => setActionMessage(null), 4500);
    }
  };

  const totalPendingAllExams = Object.values(statsByExam).reduce(
    (acc, n) => acc + n,
    0
  );

  return (
    <AdminLayout activeTab="scraper">
      <div className="space-y-6">
        {/* Header & Connection Status */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                <Layers className="w-6 h-6 text-amber-500" />
                <span>صف بازبینی و اتصال مخزن کراولر</span>
              </h1>
              {crawlerAvailable ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  <Database className="w-3.5 h-3.5" />
                  <span>متصل به pteCrawler (SQLite + Media)</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <Database className="w-3.5 h-3.5" />
                  <span>حالت بذر محلی (Seed JSON)</span>
                </span>
              )}
            </div>

            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              بازبینی سوالات و فایل‌های صوتی/تصویری مخزن{" "}
              {crawlerDir ? (
                <code className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400" dir="ltr">
                  {crawlerDir}
                </code>
              ) : (
                "کراولر"
              )}{" "}
              پیش از انتقال نهایی و انتشار در پلتفرم داوطلبان
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-xs px-3 py-2 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <span className="text-slate-500">در صف:</span>
              <strong className="text-indigo-600 dark:text-indigo-400">
                {totalStaged.toLocaleString("fa-IR")}
              </strong>
              <span className="text-slate-300 dark:text-slate-600">|</span>
              <span className="text-slate-500">منتشرشده:</span>
              <strong className="text-emerald-600 dark:text-emerald-400">
                {publishedCount.toLocaleString("fa-IR")}
              </strong>
              <span className="text-slate-300 dark:text-slate-600">|</span>
              <span className="text-slate-500">ردشده:</span>
              <strong className="text-rose-600 dark:text-rose-400">
                {discardedCount.toLocaleString("fa-IR")}
              </strong>
            </div>

            <button
              type="button"
              onClick={fetchQueue}
              className="p-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 transition cursor-pointer"
              title="بارگذاری مجدد صف"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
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
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{actionMessage.text}</span>
          </div>
        )}

        {/* Exam Quick Tabs + Filter Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4">
          {/* Exam Tabs */}
          <div className="flex items-center gap-2 flex-wrap">
            {[
              { id: "all", label: "همه آزمون‌ها", count: totalPendingAllExams },
              { id: "celpip", label: "CELPIP", count: statsByExam.celpip ?? 0 },
              { id: "pte", label: "PTE Core", count: statsByExam.pte ?? 0 },
              { id: "tcf", label: "TCF Canada", count: statsByExam.tcf ?? 0 },
              { id: "tef", label: "TEF Canada", count: statsByExam.tef ?? 0 },
            ].map((tab) => {
              const active = examFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setExamFilter(tab.id);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs font-bold border transition cursor-pointer ${
                    active
                      ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                      : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400"
                  }`}
                >
                  <span>{tab.label}</span>
                  {crawlerAvailable && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                        active
                          ? "bg-white/20 text-white"
                          : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      {tab.count.toLocaleString("fa-IR")}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="جستجو در عنوان، متن سوال، تسک یا منبع..."
                className="w-full px-4 py-2.5 ps-10 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-3 pointer-events-none" />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={skillFilter}
                onChange={(e) => {
                  setSkillFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold focus:outline-none"
              >
                <option value="all">همه مهارت‌ها</option>
                <option value="speaking">Speaking</option>
                <option value="writing">Writing</option>
                <option value="reading">Reading</option>
                <option value="listening">Listening</option>
              </select>

              <select
                value={mediaFilter}
                onChange={(e) => {
                  setMediaFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold focus:outline-none"
              >
                <option value="all">همه مدیاها</option>
                <option value="has_media">دارای تصویر یا صوت</option>
                <option value="image">فقط دارای تصویر</option>
                <option value="audio">فقط دارای صوت</option>
              </select>

              <select
                value={validityFilter}
                onChange={(e) => {
                  setValidityFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold focus:outline-none"
              >
                <option value="all">همه سطوح اعتبار</option>
                <option value="official_verified">فقط منابع رسمی (Official)</option>
                <option value="high_standard">کیفیت بالا (85+)</option>
              </select>
            </div>
          </div>

          {/* Selection & Batch Actions Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={items.length > 0 && selectedIds.size === items.length}
                  onChange={toggleSelectPage}
                  className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                />
                <span>انتخاب همه موارد این صفحه ({items.length})</span>
              </label>
              {selectedIds.size > 0 && (
                <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  {selectedIds.size} مورد انتخاب شده
                </span>
              )}
            </div>

            {selectedIds.size > 0 && (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleBatchAction("approve")}
                  disabled={actionInProgress === "batch"}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>تایید و انتشار انتخاب‌شده‌ها ({selectedIds.size})</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleBatchAction("quarantine")}
                  disabled={actionInProgress === "batch"}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>انتقال به قرنطینه</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleBatchAction("discard")}
                  disabled={actionInProgress === "batch"}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>رد و حذف</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Staged Items List */}
        {loading ? (
          <div className="py-16 text-center text-slate-400">
            <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-xs">در حال بارگذاری سوالات از مخزن کراولر...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/80 text-emerald-600 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
              موردی با این فیلتر در صف بازبینی وجود ندارد
            </h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              فیلترها را تغییر دهید یا از دکمه بارگذاری مجدد استفاده کنید.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => {
              const meta = EXAM_META[item.exam] || EXAM_META.celpip;
              const isProcessing = actionInProgress === item.id;
              const isSelected = selectedIds.has(item.id);
              const isOfficial = Boolean(
                item.appeared_in_official_exam || item.validity === "official_verified"
              );
              const isPrediction = item.metadata?.frequency === "high" || isOfficial;
              const optionsNode = renderOptionsPreview(item.options);

              return (
                <div
                  key={item.id}
                  className={`bg-white dark:bg-slate-900 border rounded-3xl p-5 sm:p-6 shadow-xs space-y-4 transition ${
                    isSelected
                      ? "border-indigo-500 ring-2 ring-indigo-500/20"
                      : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  {/* Top Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(item.id)}
                        className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                      />

                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border ${meta.color}`}
                      >
                        <FlagIcon country={meta.flag} className="w-3.5 h-2 rounded-xs" />
                        <span dir="ltr">{meta.title}</span>
                      </span>

                      <span className="text-xs font-bold uppercase text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                        {item.skill}
                      </span>

                      <span
                        className="text-xs font-mono text-indigo-600 dark:text-indigo-400 px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-900"
                        dir="ltr"
                      >
                        {item.task_id}
                        {item.raw_section && item.raw_section !== item.task_id
                          ? ` (${item.raw_section})`
                          : ""}
                      </span>

                      {isOfficial && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                          <Award className="w-3 h-3" />
                          <span>Official Exam</span>
                        </span>
                      )}

                      {isPrediction && !isOfficial && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                          <Flame className="w-3 h-3" />
                          <span>High Frequency</span>
                        </span>
                      )}

                      {typeof item.validity_score === "number" && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                          اعتبار: {item.validity_score}/100
                        </span>
                      )}

                      {item.preview_image_url && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                          <ImageIcon className="w-3 h-3" />
                          <span>تصویر</span>
                        </span>
                      )}

                      {item.preview_audio_url && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                          <Volume2 className="w-3 h-3" />
                          <span>صوت</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-slate-400">
                      {item.source_name && (
                        <span className="font-semibold text-slate-500 dark:text-slate-300">
                          {item.source_name}
                        </span>
                      )}
                      {item.source_url && (
                        <a
                          href={item.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 hover:text-indigo-600 transition"
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Title & Content */}
                  <div className="space-y-3">
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-white" dir="ltr">
                      {item.title}
                    </h3>

                    {/* Media Previews (Image + Audio) */}
                    {(item.preview_image_url || item.preview_audio_url) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {item.preview_image_url && (
                          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                            <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
                              <span className="inline-flex items-center gap-1">
                                <ImageIcon className="w-3.5 h-3.5 text-sky-500" />
                                پیش‌نمایش تصویر
                              </span>
                              <button
                                type="button"
                                onClick={() => setZoomImageUrl(item.preview_image_url || null)}
                                className="inline-flex items-center gap-1 text-indigo-600 hover:underline cursor-pointer"
                              >
                                <ZoomIn className="w-3 h-3" />
                                بزرگنمایی
                              </button>
                            </div>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={item.preview_image_url}
                              alt={item.title}
                              onClick={() => setZoomImageUrl(item.preview_image_url || null)}
                              className="max-h-60 w-auto mx-auto rounded-xl border border-slate-200 dark:border-slate-700 object-contain cursor-zoom-in bg-white"
                            />
                          </div>
                        )}

                        {item.preview_audio_url && (
                          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 flex flex-col justify-center">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500">
                              <Volume2 className="w-3.5 h-3.5 text-purple-500" />
                              پخش فایل صوتی سوال
                            </span>
                            <audio
                              controls
                              preload="none"
                              src={item.preview_audio_url}
                              className="w-full h-10"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Prompt Box */}
                    {item.prompt_text && (
                      <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
                        <span className="text-[10px] font-bold text-slate-400 block mb-1">
                          صورت سوال / متن (Prompt):
                        </span>
                        <p
                          className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed font-sans whitespace-pre-wrap"
                          dir="ltr"
                        >
                          {item.prompt_text}
                        </p>
                      </div>
                    )}

                    {/* Transcript if present */}
                    {item.transcript && (
                      <details className="p-3 rounded-2xl bg-purple-50/40 dark:bg-purple-950/20 border border-purple-200/60 dark:border-purple-900/40">
                        <summary className="text-[11px] font-bold text-purple-700 dark:text-purple-300 cursor-pointer select-none">
                          مشاهده متن فایل صوتی (Transcript)
                        </summary>
                        <p
                          className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed font-sans whitespace-pre-wrap mt-2"
                          dir="ltr"
                        >
                          {item.transcript}
                        </p>
                      </details>
                    )}

                    {/* Options / Gaps */}
                    {optionsNode && (
                      <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 space-y-1.5">
                        <span className="text-[10px] font-bold text-slate-400 block">
                          گزینه‌ها / جاهای خالی (Options):
                        </span>
                        {optionsNode}
                      </div>
                    )}

                    {/* Answer Key / Sample Answer / Explanation */}
                    {(item.answer_key !== undefined ||
                      item.sample_answer ||
                      item.explanation) && (
                      <div className="p-3.5 rounded-2xl bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-900/40 space-y-2">
                        {item.answer_key !== undefined && !item.sample_answer && (
                          <div>
                            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 block mb-0.5">
                              کلید پاسخ (Answer Key):
                            </span>
                            <p className="text-xs font-mono text-emerald-800 dark:text-emerald-200" dir="ltr">
                              {Array.isArray(item.answer_key)
                                ? item.answer_key.join(" | ")
                                : typeof item.answer_key === "object"
                                ? JSON.stringify(item.answer_key)
                                : String(item.answer_key)}
                            </p>
                          </div>
                        )}
                        {item.sample_answer && (
                          <div>
                            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 block mb-0.5">
                              نمونه پاسخ (Model Answer):
                            </span>
                            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-sans" dir="ltr">
                              {item.sample_answer}
                            </p>
                          </div>
                        )}
                        {item.explanation && (
                          <div>
                            <span className="text-[10px] font-bold text-slate-500 block mb-0.5">
                              توضیح (Explanation):
                            </span>
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed" dir="ltr">
                              {item.explanation}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Actions Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="text-[11px] text-slate-400">
                      شناسه: <code className="font-mono text-[10px]">{item.id}</code>
                      {item.crawler_row_id ? ` • ردیف #${item.crawler_row_id}` : ""}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleSingleAction(item, "discard")}
                        disabled={isProcessing}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 border border-rose-200 dark:border-rose-900/50 transition cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>رد و حذف</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSingleAction(item, "quarantine")}
                        disabled={isProcessing}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 border border-amber-200 dark:border-amber-900/50 transition cursor-pointer disabled:opacity-50"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>انتقال به قرنطینه</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSingleAction(item, "approve")}
                        disabled={isProcessing}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs shadow-emerald-600/20 transition cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                        <span>
                          {isProcessing ? "در حال انتشار..." : "تایید و انتشار به سایت"}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-5 py-3 text-xs">
            <span className="text-slate-500">
              صفحه {page.toLocaleString("fa-IR")} از {totalPages.toLocaleString("fa-IR")} (مجموع{" "}
              {totalStaged.toLocaleString("fa-IR")} سوال)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
                <span>قبلی</span>
              </button>
              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => {
                  setPage((p) => Math.min(totalPages, p + 1));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold disabled:opacity-40 cursor-pointer"
              >
                <span>بعدی</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Lightbox for zoomed image */}
        {zoomImageUrl && (
          <div
            onClick={() => setZoomImageUrl(null)}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4 cursor-zoom-out"
          >
            <button
              type="button"
              onClick={() => setZoomImageUrl(null)}
              className="fixed top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20"
            >
              <X className="w-5 h-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomImageUrl}
              alt="Zoomed Crawler Media"
              className="max-h-[90vh] max-w-[92vw] object-contain rounded-xl shadow-2xl border border-white/15 bg-white"
            />
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
