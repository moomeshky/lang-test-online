"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  BookOpen,
  Plus,
  Search,
  Filter,
  Edit3,
  Trash2,
  CheckCircle2,
  XCircle,
  Eye,
  Flame,
  Clock,
  Sparkles,
  ArrowRight,
  X,
  Check,
  AlertCircle,
  Layers,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
} from "lucide-react";
import AdminLayout from "@/components/admin/AdminLayout";
import QuestionFormModal from "@/components/admin/QuestionFormModal";
import { getSupabaseClient } from "@/lib/supabase";
import {
  loadAllQuestions,
  saveQuestion,
  deleteQuestion,
  getTasks,
  EXAM_KEYS,
  SKILL_KEYS,
  type ExamKey,
  type SkillKey,
  type Difficulty,
  type ExamQuestion,
  resolveSourceType,
} from "@/lib/questionsRepo";
import { FlagIcon } from "@/components/FlagIcon";
import BulkQuestionImporter from "@/components/admin/BulkQuestionImporter";
import AIQuestionGeneratorModal from "@/components/admin/AIQuestionGeneratorModal";

const EXAM_DATA: Record<ExamKey, { title: string; flag: "ca" | "gb" | "fr"; color: string }> = {
  celpip: { title: "CELPIP General", flag: "ca", color: "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border-red-200 dark:border-red-900" },
  pte: { title: "PTE Core™", flag: "gb", color: "bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border-teal-200 dark:border-teal-900" },
  tcf: { title: "TCF Canada", flag: "fr", color: "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-900" },
  tef: { title: "TEF Canada", flag: "fr", color: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-900" },
};

export default function AdminQuestionsPage() {
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedExam, setSelectedExam] = useState<string>("all");
  const [selectedSkill, setSelectedSkill] = useState<string>("all");
  const [selectedFrequency, setSelectedFrequency] = useState<string>("all");
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [selectedSource, setSelectedSource] = useState<string>("all");
  const [selectedTask, setSelectedTask] = useState<string>("all");
  const [taskNumFilter, setTaskNumFilter] = useState<string>("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);

  // Inactive IDs set (stored in localStorage)
  const [inactiveIds, setInactiveIds] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    try {
      const raw = localStorage.getItem("lang_inactive_questions");
      return new Set(raw ? JSON.parse(raw) : []);
    } catch {
      return new Set();
    }
  });

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);
  const [isAIGeneratorOpen, setIsAIGeneratorOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<ExamQuestion | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [unpublishingId, setUnpublishingId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  const loadQuestionsData = async () => {
    setLoading(true);
    try {
      const all = await loadAllQuestions();
      setQuestions(all);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQuestionsData();
  }, []);

  const toggleActiveStatus = (id: string) => {
    const next = new Set(inactiveIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setInactiveIds(next);
    localStorage.setItem("lang_inactive_questions", JSON.stringify(Array.from(next)));
    setActionMessage({
      type: "success",
      text: next.has(id) ? "وضعیت سوال به غیرفعال تغییر یافت." : "سوال فعال شد.",
    });
    setTimeout(() => setActionMessage(null), 3000);
  };

  const handleUnpublish = async (id: string) => {
    setUnpublishingId(id);
    try {
      const sb = getSupabaseClient();
      const token = (await sb?.auth.getSession())?.data.session?.access_token;
      if (!token) throw new Error("نشست ادمین یافت نشد.");
      const res = await fetch("/api/admin/studio-row-action", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id, action: "unpublish" }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || "خطا در بازگشت به استودیو");
      setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, status: "quarantined" } : q)));
      setActionMessage({ type: "success", text: "سوال به صف قرنطینه /admin/studio منتقل شد (بدون حذف محتوا یا مدیا)." });
    } catch (err) {
      setActionMessage({ type: "error", text: err instanceof Error ? err.message : "خطا در بازگشت به استودیو." });
    } finally {
      setUnpublishingId(null);
      setTimeout(() => setActionMessage(null), 3500);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("آیا از حذف این سوال از سامانه اطمینان دارید؟")) return;
    setDeletingId(id);
    try {
      await deleteQuestion(id);
      setQuestions((prev) => prev.filter((q) => q.id !== id));
      setActionMessage({ type: "success", text: "سوال با موفقیت حذف شد." });
    } catch {
      setActionMessage({ type: "error", text: "خطا در حذف سوال." });
    } finally {
      setDeletingId(null);
      setTimeout(() => setActionMessage(null), 3000);
    }
  };

  const handleToggleCoreP = async (q: ExamQuestion) => {

    const nextIsPrediction = !q.is_prediction;
    const updatedQ: ExamQuestion = {
      ...q,
      is_prediction: nextIsPrediction,
      frequency: nextIsPrediction ? "high" : "standard",
      curation_tier: nextIsPrediction ? "Predicted" : "Standard",
      metadata: {
        ...(q.metadata || {}),
        is_prediction: nextIsPrediction,
        is_core_p: nextIsPrediction,
        frequency: nextIsPrediction ? "high" : "standard",
        curation_tier: nextIsPrediction ? "Predicted" : "Standard",
      },
    };

    // Optimistically update local state
    setQuestions((prev) =>
      prev.map((item) => (item.id === q.id ? updatedQ : item))
    );

    try {
      await saveQuestion(updatedQ);
      setActionMessage({
        type: "success",
        text: nextIsPrediction
          ? `سوال «${q.title || q.id}» به Core P (پیش‌بینی ماه) تغییر یافت.`
          : `نشان Core P از سوال «${q.title || q.id}» برداشته شد.`,
      });
    } catch {
      // Revert if error
      setQuestions((prev) =>
        prev.map((item) => (item.id === q.id ? q : item))
      );
      setActionMessage({
        type: "error",
        text: "خطا در به‌روزرسانی وضعیت Core P سوال.",
      });
    } finally {
      setTimeout(() => setActionMessage(null), 3000);
    }
  };

  // Filtered list
  const availableTasks = useMemo(() => {
    const s = new Set<string>();
    for (const q of questions) {
      if (selectedExam !== "all" && q.exam_type !== selectedExam) continue;
      if (selectedSkill !== "all" && q.skill !== selectedSkill) continue;
      if (q.task_code) s.add(q.task_code);
    }
    return Array.from(s).sort();
  }, [questions, selectedExam, selectedSkill]);

  const taskPositionMap = useMemo(() => {
    const map = new Map<string, number>();
    const counters = new Map<string, number>();
    for (const q of questions) {
      if ((q.status || "published") !== "published") continue;
      const k = q.task_code || "";
      const next = (counters.get(k) || 0) + 1;
      counters.set(k, next);
      map.set(q.id, next);
    }
    return map;
  }, [questions]);

  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      if (selectedExam !== "all" && q.exam_type !== selectedExam) return false;
      if (selectedSkill !== "all" && q.skill !== selectedSkill) return false;
      if (selectedFrequency !== "all") {
        const freq = q.metadata?.frequency || (q.is_prediction ? "high" : "standard");
        if (freq !== selectedFrequency) return false;
      }
      if (selectedStatus !== "all" && (q.status || "published") !== selectedStatus) return false;
      if (selectedSource !== "all" && resolveSourceType(q) !== selectedSource) return false;
      if (selectedTask !== "all" && q.task_code !== selectedTask) return false;
      if (taskNumFilter.trim()) {
        const want = taskNumFilter.trim().replace(/^#+/, "");
        const pos = String(taskPositionMap.get(q.id) || "");
        const qnum = String(q.question_number || "").replace(/^#+/, "");
        if (pos !== want && qnum !== want) return false;
      }
      if (selectedDifficulty !== "all" && q.difficulty.toLowerCase() !== selectedDifficulty.toLowerCase()) {
        return false;
      }
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesTitle = q.title?.toLowerCase().includes(query);
        const matchesId = q.id?.toLowerCase().includes(query);
        const matchesPrompt = q.content?.prompt_text?.toLowerCase().includes(query);
        const matchesTask = q.task_title?.toLowerCase().includes(query) || q.task_code?.toLowerCase().includes(query);
        if (!matchesTitle && !matchesId && !matchesPrompt && !matchesTask) return false;
      }
      return true;
    });
  }, [questions, selectedExam, selectedSkill, selectedFrequency, selectedDifficulty, selectedStatus, selectedSource, selectedTask, taskNumFilter, taskPositionMap, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / pageSize));
  const paginatedQuestions = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredQuestions.slice(start, start + pageSize);
  }, [filteredQuestions, currentPage]);


  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const toggleSelectAllVisible = () => {
    const ids = paginatedQuestions.map((q) => q.id);
    const allSel = ids.length > 0 && ids.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSel) ids.forEach((id) => next.delete(id));
      else ids.forEach((id) => next.add(id));
      return next;
    });
  };
  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    if (!ids.length) return;
    if (!confirm(`آیا از حذف دائمی ${ids.length} سوال انتخاب‌شده مطمئن هستید؟`)) return;
    setBulkBusy(true);
    try {
      await Promise.all(ids.map((id) => deleteQuestion(id)));
      const del = new Set(ids);
      setQuestions((prev) => prev.filter((q) => !del.has(q.id)));
      setSelectedIds(new Set());
      setActionMessage({ type: "success", text: `${ids.length} سوال با موفقیت حذف شد.` });
    } catch {
      setActionMessage({ type: "error", text: "خطا در حذف دسته‌جمعی." });
    } finally {
      setBulkBusy(false);
    }
  };
  const handleBulkStatus = async (status: "published" | "quarantined") => {
    const ids = Array.from(selectedIds);
    if (!ids.length) return;
    setBulkBusy(true);
    try {
      const targets = questions.filter((q) => selectedIds.has(q.id));
      const updated = await Promise.all(targets.map(async (q) => {
        const u = { ...q, status };
        await saveQuestion(u);
        return u;
      }));
      const map = new Map(updated.map((u) => [u.id, u]));
      setQuestions((prev) => prev.map((q) => map.get(q.id) || q));
      setSelectedIds(new Set());
      setActionMessage({ type: "success", text: `${ids.length} سوال به «${status === "published" ? "منتشرشده" : "قرنطینه"}» تغییر یافت.` });
    } catch {
      setActionMessage({ type: "error", text: "خطا در تغییر وضعیت دسته‌جمعی." });
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <AdminLayout activeTab="questions">
      <div className="space-y-6">
        {/* Top Header & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              <BookOpen className="w-6 h-6 text-indigo-600" />
              <span>مدیریت بانک جامع سوالات</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              مشاهده، ویرایش، افزودن، تغییر وضعیت فعال/غیرفعال و حذف سوالات آزمون‌های CELPIP, PTE Core, TCF و TEF
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Tool 0: Quarantine Box */}
            <Link
              href="/admin/questions/quarantine"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-bold border border-amber-300/60 dark:border-amber-800 transition cursor-pointer shadow-2xs"
            >
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>صندوق قرنطینه و نیازمند بررسی</span>
            </Link>

            {/* Tool 1: Smart Bulk Paste & Importer */}
            <button
              type="button"
              onClick={() => setIsBulkImportOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-slate-700 transition cursor-pointer shadow-2xs"
            >
              <Layers className="w-4 h-4 text-indigo-500" />
              <span>ثبت دسته‌جمعی سوالات (Bulk Import)</span>
            </button>

            {/* Tool 2: Standard AI Question Generator */}
            <button
              type="button"
              onClick={() => setIsAIGeneratorOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-purple-600 via-indigo-600 to-indigo-700 hover:from-purple-700 hover:to-indigo-800 text-white text-xs font-bold shadow-md shadow-purple-600/20 transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>تولید هوشمند سوال با AI</span>
            </button>

            {/* Manual Add Single Question */}
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>افزودن دستی سوال</span>
            </button>
          </div>
        </div>

        {/* Action Alert Feedback */}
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

        {/* Filter Controls Toolbar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="جستجو در متن سوال، عنوان، شناسه، یا تسک..."
                className="w-full px-4 py-2.5 ps-10 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none transition"
              />
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-3 pointer-events-none" />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute end-3 top-3 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Quick Filter Selectors */}
            <div className="flex items-center gap-2 flex-wrap">
              {/* Exam Filter */}
              <select
                value={selectedExam}
                onChange={(e) => {
                  setSelectedExam(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold focus:outline-none"
              >
                <option value="all">همه آزمون‌ها</option>
                <option value="celpip">CELPIP General</option>
                <option value="pte">PTE Core™</option>
                <option value="tcf">TCF Canada</option>
                <option value="tef">TEF Canada</option>
              </select>

              {/* Skill Filter */}
              <select
                value={selectedSkill}
                onChange={(e) => {
                  setSelectedSkill(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold focus:outline-none"
              >
                <option value="all">همه مهارت‌ها</option>
                <option value="speaking">Speaking (گفتاری)</option>
                <option value="writing">Writing (نگارش)</option>
                <option value="reading">Reading (درک مطلب)</option>
                <option value="listening">Listening (شنیداری)</option>
              </select>

              {/* Frequency Filter */}
              <select
                value={selectedTask}
                onChange={(e) => setSelectedTask(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700"
              >
                <option value="all">همه تسک‌ها</option>
                {availableTasks.map((tc) => (
                  <option key={tc} value={tc}>{tc}</option>
                ))}
              </select>

              {/* Difficulty Filter */}
              <input
                type="text"
                dir="ltr"
                value={taskNumFilter}
                onChange={(e) => setTaskNumFilter(e.target.value)}
                placeholder="شماره # (مثلاً 34)"
                className="w-36 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700"
              />
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700"
              >
                <option value="all">همه وضعیت‌ها</option>
                <option value="published">منتشرشده</option>
                <option value="quarantined">قرنطینه</option>
              </select>
              <select
                value={selectedSource}
                onChange={(e) => setSelectedSource(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700"
              >
                <option value="all">همه منابع</option>
                <option value="official">رسمی</option>
                <option value="recall">تجربه قبلی</option>
                <option value="original">تالیفی</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
            <span>
              نمایش {filteredQuestions.length} سوال از مجموع {questions.length} سوال
            </span>
            <span>
              صفحه {currentPage} از {totalPages}
            </span>
          </div>
        </div>

        {/* Main Questions Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto no-scrollbar">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60">
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={paginatedQuestions.length > 0 && paginatedQuestions.every((q) => selectedIds.has(q.id))} onChange={toggleSelectAllVisible} className="w-4 h-4 rounded" />
              <span>انتخاب همه در این صفحه ({paginatedQuestions.length})</span>
            </label>
            {selectedIds.size > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-indigo-600">{selectedIds.size} انتخاب شده</span>
                <button type="button" disabled={bulkBusy} onClick={() => handleBulkStatus("published")} className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold">انتشار ({selectedIds.size})</button>
                <button type="button" disabled={bulkBusy} onClick={() => handleBulkStatus("quarantined")} className="px-3 py-1 rounded-lg bg-amber-600 text-white text-xs font-bold">قرنطینه ({selectedIds.size})</button>
                <button type="button" disabled={bulkBusy} onClick={handleBulkDelete} className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold">حذف دسته‌جمعی ({selectedIds.size})</button>
              </div>
            )}
          </div>
          <table className="w-full text-xs text-start">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
                  <th className="px-3 py-3 w-10"></th>
                    <th className="py-3 px-4 font-bold text-start">آزمون و مهارت</th>
                  <th className="py-3 px-4 font-bold text-start">عنوان تسک و سوال</th>
                  <th className="py-3 px-4 font-bold text-start">بخشی از متن پرامپت</th>
                  <th className="py-3 px-4 font-bold text-start">شماره و منبع</th>
                  <th className="py-3 px-4 font-bold text-center">وضعیت</th>
                  <th className="py-3 px-4 font-bold text-center">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                      <span>در حال بارگذاری سوالات...</span>
                    </td>
                  </tr>
                ) : paginatedQuestions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      هیچ سوالی با این فیلترها یافت نشد.
                    </td>
                  </tr>
                ) : (
                  paginatedQuestions.map((q) => {
                    const isInactive = inactiveIds.has(q.id);
                    const examMeta = EXAM_DATA[q.exam_type] || EXAM_DATA.celpip;
                    const isPte = q.exam_type === "pte" || (q.exam_type as string) === "pte-core";
                    const isCoreP = isPte && (q.is_prediction || q.metadata?.frequency === "high");

                    return (
                      <tr
                        key={q.id}
                        className={`transition hover:bg-slate-50/80 dark:hover:bg-slate-800/50 ${
                          isInactive ? "opacity-60 bg-slate-50/40 dark:bg-slate-950/40" : ""
                        }`}
                      >
                        <td className="px-3 py-3 w-10"><input type="checkbox" checked={selectedIds.has(q.id)} onChange={() => toggleSelect(q.id)} className="w-4 h-4 rounded cursor-pointer" /></td>
                    {/* Exam & Skill */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex flex-col gap-1">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold border w-fit ${examMeta.color}`}
                            >
                              <FlagIcon country={examMeta.flag} className="w-3.5 h-2 rounded-xs" />
                              <span dir="ltr">{examMeta.title}</span>
                            </span>
                            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase">
                              {q.skill}
                            </span>
                          </div>
                        </td>

                        {/* Title & Task */}
                        <td className="py-3.5 px-4 max-w-xs">
                          <p className="font-bold text-slate-900 dark:text-white line-clamp-1">
                            {q.title || q.task_title || q.id}
                          </p>
                          <span className="text-[10px] text-slate-400 font-mono block">
                            کد: {q.task_code} · #{q.id.slice(0, 14)}
                          </span>
                        </td>

                        {/* Prompt excerpt */}
                        <td className="py-3.5 px-4 max-w-sm">
                          <p className="text-slate-600 dark:text-slate-300 text-[11px] line-clamp-2 leading-relaxed" dir="ltr">
                            {q.content?.prompt_text || q.content?.passage_text || "بدون متن پرامپت"}
                          </p>
                        </td>

                        {/* Frequency & Difficulty */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex flex-col gap-1.5">
                            {isPte ? (
                              <button
                                type="button"
                                onClick={() => handleToggleCoreP(q)}
                                className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full border transition cursor-pointer active:scale-95 w-fit ${
                                  isCoreP
                                    ? "bg-orange-50 text-orange-700 dark:bg-orange-950/80 dark:text-orange-300 border-orange-300 dark:border-orange-800 hover:bg-orange-100"
                                    : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border-slate-300 dark:border-slate-700 hover:border-orange-400 hover:text-orange-600"
                                }`}
                                title={isCoreP ? "کلیک برای حذف از پیش‌بینی‌های Core P" : "کلیک برای افزودن فوری به پیش‌بینی‌های Core P"}
                              >
                                <Flame className={`w-3 h-3 ${isCoreP ? "text-orange-500 fill-orange-500" : "text-slate-400"}`} />
                                <span>{isCoreP ? "Core P ✓" : "Core P +"}</span>
                              </button>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-medium">Standard</span>
                            )}
                            <span className="text-[10px] font-mono text-slate-500">
                              سطح: {q.difficulty}
                            </span>
                          </div>
                        </td>

                        {/* Status Toggle */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleActiveStatus(q.id)}
                            className={`px-2.5 py-1 rounded-xl text-[10px] font-bold transition cursor-pointer inline-flex items-center gap-1 ${
                              isInactive
                                ? "bg-slate-200 dark:bg-slate-800 text-slate-500 hover:bg-slate-300"
                                : "bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100"
                            }`}
                            title="تغییر وضعیت فعال / غیرفعال"
                          >
                            {isInactive ? <XCircle className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                            <span>{isInactive ? "غیرفعال" : "فعال"}</span>
                          </button>
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {(q.status || "published") === "published" && (
                              <button
                                type="button"
                                onClick={() => handleUnpublish(q.id)}
                                disabled={unpublishingId === q.id}
                                className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-700 text-[11px] font-bold transition cursor-pointer disabled:opacity-40"
                                title="خروج از انتشار و انتقال به صف قرنطینه استودیو برای ویرایش یا ترمیم"
                              >
                                {unpublishingId === q.id ? "..." : "برگشت به استودیو"}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setEditingQuestion(q)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 transition cursor-pointer"
                              title="ویرایش سوال"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(q.id)}
                              disabled={deletingId === q.id}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition cursor-pointer disabled:opacity-40"
                              title="حذف دائمی سوال"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-40 transition cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
                <span>صفحه قبل</span>
              </button>

              <span className="font-semibold text-slate-600 dark:text-slate-300">
                صفحه {currentPage} از {totalPages}
              </span>

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-40 transition cursor-pointer"
              >
                <span>صفحه بعد</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Add New Question Modal */}
      {isAddModalOpen && (
        <QuestionFormModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          onSaved={(newQ) => {
            setQuestions((prev) => [newQ, ...prev]);
            setIsAddModalOpen(false);
            setActionMessage({ type: "success", text: "سوال جدید با موفقیت به بانک سوالات افزوده شد." });
            setTimeout(() => setActionMessage(null), 3000);
          }}
        />
      )}

      {/* Edit Question Modal */}
      {editingQuestion && (
        <QuestionFormModal
          isOpen={!!editingQuestion}
          initialData={editingQuestion}
          onClose={() => setEditingQuestion(null)}
          onSaved={(updatedQ) => {
            setQuestions((prev) => prev.map((q) => (q.id === updatedQ.id ? updatedQ : q)));
            setEditingQuestion(null);
            setActionMessage({ type: "success", text: "تغییرات سوال ذخیره شد." });
            setTimeout(() => setActionMessage(null), 3000);
          }}
        />
      )}

      {/* Tool 1: Smart Bulk Paste & Importer Modal */}
      <BulkQuestionImporter
        isOpen={isBulkImportOpen}
        onClose={() => setIsBulkImportOpen(false)}
        onQuestionsImported={() => {
          loadQuestionsData();
          setActionMessage({
            type: "success",
            text: "سوالات با موفقیت به صورت دسته‌جمعی به بانک اضافه شدند.",
          });
          setTimeout(() => setActionMessage(null), 3000);
        }}
      />

      {/* Tool 2: Standard AI Question Generator Modal */}
      <AIQuestionGeneratorModal
        isOpen={isAIGeneratorOpen}
        onClose={() => setIsAIGeneratorOpen(false)}
        onQuestionCreated={(newQ) => {
          loadQuestionsData();
          setActionMessage({
            type: "success",
            text: `سوال جدید با موفقیت توسط هوش مصنوعی تولید و ذخیره شد: "${newQ.title}"`,
          });
          setTimeout(() => setActionMessage(null), 3500);
        }}
      />
    </AdminLayout>
  );
}


