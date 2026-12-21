"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  ShieldAlert,
  ArrowRight,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Archive,
  Edit3,
  Trash2,
  Search,
  Filter,
  Check,
  Sparkles,
  ExternalLink,
  Info,
} from "lucide-react";
import AdminLayout from "@/components/admin/AdminLayout";
import QuestionFormModal from "@/components/admin/QuestionFormModal";
import { FlagIcon } from "@/components/FlagIcon";
import { getAdminAuthHeaders } from "@/lib/adminAuth";
import {
  EXAM_KEYS,
  SKILL_KEYS,
  type ExamKey,
  type SkillKey,
  type ExamQuestion,
} from "@/lib/questionsRepo";

interface AuditStats {
  published: number;
  quarantined: number;
  archived: number;
  total: number;
}

export default function QuarantinePage() {
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [stats, setStats] = useState<AuditStats>({
    published: 0,
    quarantined: 0,
    archived: 0,
    total: 0,
  });
  const [loading, setLoading] = useState(true);
  const [isAuditing, setIsAuditing] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<"quarantined" | "archived" | "all">("quarantined");
  const [selectedExam, setSelectedExam] = useState<string>("all");
  const [selectedSkill, setSelectedSkill] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [actionMessage, setActionMessage] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  // Modal editing
  const [editingQuestion, setEditingQuestion] = useState<ExamQuestion | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const fetchQuarantineData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("status", selectedStatus);
      if (selectedExam !== "all") params.set("exam", selectedExam);
      if (selectedSkill !== "all") params.set("skill", selectedSkill);

      const authHeaders = await getAdminAuthHeaders();
      const res = await fetch(`/api/admin/audit-questions?${params.toString()}`, {
        headers: authHeaders,
      });
      const data = await res.json();

      if (data.success) {
        setQuestions(data.questions || []);
        if (data.stats) {
          setStats(data.stats);
        }
      } else {
        setActionMessage({
          type: "error",
          text: data.error || "خطا در دریافت لیست سوالات قرنطینه",
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "خطا در برقراری ارتباط با سرور";
      setActionMessage({ type: "error", text: msg });
    } finally {
      setLoading(false);
    }
  }, [selectedStatus, selectedExam, selectedSkill]);

  useEffect(() => {
    fetchQuarantineData();
  }, [fetchQuarantineData]);

  // Run full QA audit across question bank
  const handleRunFullAudit = async () => {
    if (!confirm("آیا می‌خواهید موتور ارزیابی کیفیت و دسته‌بندی خودکار روی تمام بانک سوالات اجرا شود؟")) {
      return;
    }

    setIsAuditing(true);
    setActionMessage({
      type: "info",
      text: "در حال بررسی و اعتبارسنجی خودکار کل بانک سوالات...",
    });

    try {
      const authHeaders = await getAdminAuthHeaders({ "Content-Type": "application/json" });
      const res = await fetch("/api/admin/audit-questions", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ runAll: true }),
      });
      const data = await res.json();

      if (data.success) {
        const s = data.summary;
        setActionMessage({
          type: "success",
          text: `ارزیابی با موفقیت انجام شد: ${data.audited_count} سوال بررسی گردید (${s.quarantined} در قرنطینه، ${s.official_replicas} گلچین رسمی، ${s.published} تایید شده).`,
        });
        await fetchQuarantineData();
      } else {
        setActionMessage({
          type: "error",
          text: data.error || "خطا در اجرای ارزیابی خودکار",
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "خطا در اجرای ارزیابی";
      setActionMessage({ type: "error", text: msg });
    } finally {
      setIsAuditing(false);
    }
  };

  // Quick action: Publish (Approve), Archive (Trash), or Quarantine
  const handleQuickAction = async (questionId: string, action: "publish" | "archive" | "quarantine") => {
    setProcessingId(questionId);
    try {
      const authHeaders = await getAdminAuthHeaders({ "Content-Type": "application/json" });
      const res = await fetch("/api/admin/audit-questions", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ questionId, action }),
      });
      const data = await res.json();

      if (data.success) {
        setActionMessage({
          type: "success",
          text: action === "publish"
            ? "سوال با موفقیت تایید و در کاتالوگ داوطلبان منتشر شد."
            : action === "archive"
            ? "سوال به زباله‌دان / بایگانی منتقل گردید."
            : "سوال به صندوق قرنطینه منتقل شد.",
        });
        // Remove or update in local list
        setQuestions((prev) => prev.filter((q) => q.id !== questionId));
        // Update stats
        setStats((prev) => ({
          ...prev,
          quarantined: action === "publish" || action === "archive" ? Math.max(0, prev.quarantined - 1) : prev.quarantined,
          published: action === "publish" ? prev.published + 1 : prev.published,
          archived: action === "archive" ? prev.archived + 1 : prev.archived,
        }));
      } else {
        setActionMessage({
          type: "error",
          text: data.error || "خطا در تغییر وضعیت سوال",
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "خطای شبکه";
      setActionMessage({ type: "error", text: msg });
    } finally {
      setProcessingId(null);
    }
  };

  // Filtered in-memory questions by search query
  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return questions;

    return questions.filter((item) => {
      const text = `${item.title || ""} ${item.id || ""} ${item.task_code || ""} ${
        item.content?.prompt_text || ""
      } ${item.audit_notes || ""}`.toLowerCase();
      return text.includes(q);
    });
  }, [questions, searchQuery]);

  return (
    <AdminLayout activeTab="questions">
      <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 py-8" dir="rtl">
        {/* Top Header & Breadcrumb */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Link
                href="/admin/questions"
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-indigo-600 transition"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>بازگشت به مدیریت سوالات</span>
              </Link>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
              <ShieldAlert className="w-7 h-7 text-amber-500" />
              <span>صندوق قرنطینه و پالایش سوالات (Quality Quarantine)</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              سوالات ناقص، کوتاه، دارای خطا در گزینه‌ها یا تگ‌های خراب به طور خودکار به این بخش منتقل می‌شوند تا به داوطلبان نمایش داده نشوند.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={handleRunFullAudit}
              disabled={isAuditing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-600 to-indigo-600 hover:from-amber-700 hover:to-indigo-700 text-white text-xs font-bold shadow-md shadow-amber-600/20 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isAuditing ? "animate-spin" : ""}`} />
              <span>{isAuditing ? "در حال اجرای ارزیابی خودکار..." : "اجرای مجدد ارزیابی کل بانک (Audit Bank)"}</span>
            </button>
          </div>
        </div>

        {/* Action Alert Feedback */}
        {actionMessage && (
          <div
            className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 animate-in fade-in duration-150 ${
              actionMessage.type === "success"
                ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 text-emerald-700 dark:text-emerald-300"
                : actionMessage.type === "error"
                ? "bg-rose-50 dark:bg-rose-950/50 border-rose-200 text-rose-700 dark:text-rose-300"
                : "bg-blue-50 dark:bg-blue-950/50 border-blue-200 text-blue-700 dark:text-blue-300"
            }`}
          >
            <div className="flex items-center gap-2">
              {actionMessage.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : actionMessage.type === "error" ? (
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              ) : (
                <Info className="w-4 h-4 text-blue-600" />
              )}
              <span>{actionMessage.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionMessage(null)}
              className="text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
            >
              بستن
            </button>
          </div>
        )}

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/60 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">سوالات در قرنطینه</p>
              <p className="text-2xl font-black text-amber-600 dark:text-amber-400 font-mono mt-0.5">
                {stats.quarantined}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/60 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">منتشر شده در کاتالوگ</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono mt-0.5">
                {stats.published}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">بایگانی / زباله‌دان</p>
              <p className="text-2xl font-black text-slate-600 dark:text-slate-400 font-mono mt-0.5">
                {stats.archived}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 flex items-center justify-center">
              <Archive className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/60 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">کل بانک سوالات (exam_questions)</p>
              <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400 font-mono mt-0.5">
                {stats.total}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Toolbar & Filters */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 shadow-xs space-y-3">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            {/* Search */}
            <div className="relative flex-1 max-w-md">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجو در متن، پرامپت، علت قرنطینه، تسک یا شناسه..."
                className="w-full px-4 py-2 ps-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-2.5 pointer-events-none" />
            </div>

            {/* Filter Dropdowns */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {/* Status Tab Toggle */}
              <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setSelectedStatus("quarantined")}
                  className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                    selectedStatus === "quarantined"
                      ? "bg-amber-600 text-white shadow-2xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  }`}
                >
                  صندوق قرنطینه
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedStatus("archived")}
                  className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                    selectedStatus === "archived"
                      ? "bg-slate-800 text-white dark:bg-slate-700 shadow-2xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  }`}
                >
                  بایگانی شده
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedStatus("all")}
                  className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                    selectedStatus === "all"
                      ? "bg-indigo-600 text-white shadow-2xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  }`}
                >
                  همه
                </button>
              </div>

              {/* Exam Select */}
              <select
                value={selectedExam}
                onChange={(e) => setSelectedExam(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium"
              >
                <option value="all">همه آزمون‌ها</option>
                <option value="celpip">CELPIP General</option>
                <option value="pte">PTE Core™</option>
                <option value="tcf">TCF Canada</option>
                <option value="tef">TEF Canada</option>
              </select>

              {/* Skill Select */}
              <select
                value={selectedSkill}
                onChange={(e) => setSelectedSkill(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium"
              >
                <option value="all">همه مهارت‌ها</option>
                <option value="speaking">گفتاری (Speaking)</option>
                <option value="writing">نگارش (Writing)</option>
                <option value="reading">درک مطلب (Reading)</option>
                <option value="listening">شنیداری (Listening)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Questions List */}
        {loading ? (
          <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="w-8 h-8 border-3 border-amber-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs sm:text-sm text-slate-500">در حال واکشی اطلاعات صندوق قرنطینه...</p>
          </div>
        ) : filteredList.length === 0 ? (
          <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              {selectedStatus === "quarantined"
                ? "عالی است! هیچ سوالی در صندوق قرنطینه وجود ندارد."
                : "هیچ سوالی با این فیلترها یافت نشد."}
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              تمام سوالات آزمون تایید شده و طبق استانداردهای کیفی در کاتالوگ داوطلبان قرار دارند.
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {filteredList.map((q) => {
              const quality = typeof q.quality_score === "number" ? q.quality_score : 50;
              const isQuarantined = q.status === "quarantined";
              const isArchived = q.status === "archived";

              return (
                <div
                  key={q.id}
                  className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-600 transition shadow-xs space-y-3"
                >
                  {/* Row 1: Header + Badges */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      {/* Exam & Skill Badge */}
                      <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 uppercase">
                        {q.exam_type} • {q.skill} • {q.task_code}
                      </span>

                      {/* Status Badge */}
                      {isQuarantined && (
                        <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1">
                          <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                          <span>قرنطینه شده</span>
                        </span>
                      )}

                      {isArchived && (
                        <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          بایگانی شده
                        </span>
                      )}

                      {/* Quality Score Badge */}
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-mono font-bold ${
                          quality >= 70
                            ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 border border-emerald-200"
                            : quality >= 40
                            ? "bg-amber-50 dark:bg-amber-950/50 text-amber-700 border border-amber-200"
                            : "bg-rose-50 dark:bg-rose-950/50 text-rose-700 border border-rose-200"
                        }`}
                      >
                        امتیاز کیفی: {quality}/100
                      </span>

                      {/* ID */}
                      <span className="text-[11px] font-mono text-slate-400" dir="ltr">
                        #{q.id}
                      </span>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-2">
                      {/* Approve & Publish */}
                      <button
                        type="button"
                        onClick={() => handleQuickAction(q.id, "publish")}
                        disabled={processingId === q.id}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs transition cursor-pointer disabled:opacity-50"
                        title="تایید دستی و انتشار در کاتالوگ داوطلبان"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>تایید و انتشار</span>
                      </button>

                      {/* Edit Modal */}
                      <button
                        type="button"
                        onClick={() => setEditingQuestion(q)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold border border-slate-200 dark:border-slate-700 transition cursor-pointer"
                        title="ویرایش محتوای سوال"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>ویرایش</span>
                      </button>

                      {/* Archive / Trash */}
                      {!isArchived && (
                        <button
                          type="button"
                          onClick={() => handleQuickAction(q.id, "archive")}
                          disabled={processingId === q.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                          title="انتقال به زباله‌دان / بایگانی"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>بایگانی</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Title & Prompt Text */}
                  <div className="space-y-1.5">
                    <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      {q.title || "بدون عنوان"}
                    </h4>
                    {q.content?.prompt_text ? (
                      <p
                        className="text-xs text-slate-600 dark:text-slate-400 font-sans line-clamp-2 leading-relaxed bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800"
                        dir="ltr"
                      >
                        {q.content.prompt_text}
                      </p>
                    ) : (
                      <p className="text-xs text-rose-500 font-bold">
                        ⚠️ این سوال فاقد متن پرامپت (صورت سوال) است!
                      </p>
                    )}
                  </div>

                  {/* Audit Notes (Reason for Quarantine) */}
                  {q.audit_notes && (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-300/40 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <span className="font-bold">علت قرنطینه و نیاز به بررسی: </span>
                        <span>{q.audit_notes}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Modal: Edit Question */}
        {editingQuestion && (
          <QuestionFormModal
            isOpen={!!editingQuestion}
            initialData={editingQuestion}
            onClose={() => setEditingQuestion(null)}
            onSaved={async (savedQ) => {
              setEditingQuestion(null);
              setActionMessage({
                type: "success",
                text: "تغییرات سوال ذخیره شد. سوال مجدداً ارزیابی شد.",
              });
              await fetchQuarantineData();
            }}
          />
        )}
      </div>
    </AdminLayout>
  );
}

