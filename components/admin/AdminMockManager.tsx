"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  RefreshCw,
  ArrowLeftRight,
  Save,
  Globe,
  ExternalLink,
} from "lucide-react";
import { getQuestionBadgeLabels } from "@/lib/adminExamRegistry";
import { getSupabaseClient } from "@/lib/supabase";
import { ADMIN_EXAM_REGISTRY, type AdminExamKey } from "@/lib/adminExamRegistry";
import type { AssembledMockSlot, MockDifficulty } from "@/lib/mockEngine";

interface SlotSummaryRow {
  taskCode: string;
  needed: number;
  assembled: number;
  missingMedia: number;
}

interface SavedMockRow {
  id: string;
  exam_type: string;
  mock_index: number;
  title: string;
  difficulty: MockDifficulty;
  is_free: boolean;
  status: "draft" | "published";
  total_items: number;
  duration_minutes: number;
  items: AssembledMockSlot[];
  updated_at?: string;
}

export default function AdminMockManager({ activeExam }: { activeExam: AdminExamKey }) {
  const examMeta = ADMIN_EXAM_REGISTRY[activeExam];
  const predictionBadgeLabel = getQuestionBadgeLabels(activeExam).predictionBadge;

  const [loadingList, setLoadingList] = useState(false);
  const [tableReady, setTableReady] = useState(true);
  const [tableError, setTableError] = useState<{ code?: string; message: string; hint?: string } | null>(null);
  const [savedMocks, setSavedMocks] = useState<SavedMockRow[]>([]);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Generator controls
  const [title, setTitle] = useState("");
  const [difficulty, setDifficulty] = useState<MockDifficulty>("medium");
  const [isFree, setIsFree] = useState(false);
  const [prioritizeCoreP, setPrioritizeCoreP] = useState(true);
  const [excludeExistingMocks, setExcludeExistingMocks] = useState(true);

  // Preview state
  const [previewBusy, setPreviewBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [previewPublished, setPreviewPublished] = useState(false);
  const [previewId, setPreviewId] = useState("");
  const [previewIndex, setPreviewIndex] = useState(1);
  const [previewItems, setPreviewItems] = useState<AssembledMockSlot[]>([]);
  const [previewWarnings, setPreviewWarnings] = useState<string[]>([]);
  const [slotSummary, setSlotSummary] = useState<SlotSummaryRow[]>([]);

  // Slot swapper state
  const [swappingSlotIdx, setSwappingSlotIdx] = useState<number | null>(null);
  const [swapCandidates, setSwapCandidates] = useState<
    Array<{ id: string; title: string; isPrediction: boolean; hasAudio: boolean; hasImage: boolean }>
  >([]);
  const [swapLoading, setSwapLoading] = useState(false);

  const getAuthHeaders = async () => {
    const sb = getSupabaseClient();
    const token = (await sb?.auth.getSession())?.data.session?.access_token;
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const loadMocks = useCallback(
    async (syncDefaultTitle = false) => {
      setLoadingList(true);
      try {
        const res = await fetch(`/api/admin/mock-tests?exam=${activeExam}`, {
          headers: await getAuthHeaders(),
          cache: "no-store",
        });
        const data = await res.json();
        if (res.ok && data?.ok) {
          const list = Array.isArray(data.mocks) ? data.mocks : [];
          setTableReady(data.tableReady !== false);
          setTableError(data.tableError || null);
          setSavedMocks(list);
          if (syncDefaultTitle) {
            const nextNum = list.length + 1;
            setTitle(`${ADMIN_EXAM_REGISTRY[activeExam].label} Full Mock Test ${nextNum}`);
            setIsFree(false);
          }
        } else if (!res.ok) {
          setTableReady(true);
          setTableError({
            code: String(res.status),
            message: data?.error || `HTTP ${res.status}`,
          });
        }
      } catch {}
      finally {
        setLoadingList(false);
      }
    },
    [activeExam]
  );

  useEffect(() => {
    setPreviewItems([]);
    setPreviewWarnings([]);
    setSlotSummary([]);
    setToast(null);
    setSwappingSlotIdx(null);
    setPreviewPublished(false);
    setIsFree(false);
    setTitle(`${ADMIN_EXAM_REGISTRY[activeExam].label} Full Mock Test 1`);
    void loadMocks(true);
  }, [activeExam, loadMocks]);

  const handleGeneratePreview = async () => {
    setPreviewBusy(true);
    setPreviewPublished(false);
    setToast(null);
    setSwappingSlotIdx(null);
    try {
      const res = await fetch("/api/admin/mock-tests", {
        method: "POST",
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          action: "preview",
          examType: activeExam,
          prioritizeCoreP,
          excludeExistingMocks,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "خطا در تولید پیش‌نمایش ماک");
      }
      setPreviewId(data.suggestedId || `${activeExam}_mock_${data.nextIndex || 1}`);
      setPreviewIndex(Number(data.nextIndex || 1));
      setTitle(data.suggestedTitle || `${examMeta.label} Full Mock Test ${data.nextIndex || 1}`);
      setIsFree(false);
      setPreviewItems(Array.isArray(data.items) ? data.items : []);
      setPreviewWarnings(Array.isArray(data.warnings) ? data.warnings : []);
      setSlotSummary(Array.isArray(data.slotSummary) ? data.slotSummary : []);
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در تولید پیش‌نمایش ماک",
      });
    } finally {
      setPreviewBusy(false);
    }
  };

  const handleOpenSwapper = async (slot: AssembledMockSlot) => {
    if (swappingSlotIdx === slot.slotIndex) {
      setSwappingSlotIdx(null);
      return;
    }
    setSwappingSlotIdx(slot.slotIndex);
    setSwapLoading(true);
    setSwapCandidates([]);
    try {
      const excludeIds = previewItems.map((it) => it.questionId);
      const res = await fetch("/api/admin/mock-tests", {
        method: "POST",
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          action: "slot_candidates",
          examType: activeExam,
          taskCode: slot.taskCode,
          excludeIds,
        }),
      });
      const data = await res.json();
      if (res.ok && data?.ok) {
        setSwapCandidates(Array.isArray(data.candidates) ? data.candidates : []);
      }
    } catch {}
    finally {
      setSwapLoading(false);
    }
  };

  const handleApplySwap = (
    slotIdx: number,
    cand: { id: string; title: string; isPrediction: boolean; hasAudio: boolean; hasImage: boolean }
  ) => {
    setPreviewItems((prev) =>
      prev.map((it) =>
        it.slotIndex === slotIdx
          ? {
              ...it,
              questionId: cand.id,
              title: cand.title,
              isPrediction: cand.isPrediction,
              hasAudio: cand.hasAudio,
              hasImage: cand.hasImage,
            }
          : it
      )
    );
    setSwappingSlotIdx(null);
    setPreviewPublished(false);
  };

  const handleSaveMock = async (status: "draft" | "published") => {
    if (!title.trim() || previewItems.length === 0) return;
    setSaveBusy(true);
    setToast(null);
    try {
      const res = await fetch("/api/admin/mock-tests", {
        method: "POST",
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          action: "save",
          examType: activeExam,
          id: previewId,
          mockIndex: previewIndex,
          title: title.trim(),
          difficulty,
          isFree,
          status,
          prioritizeCoreP,
          items: previewItems,
          warnings: previewWarnings,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "خطا در ذخیره ماک");
      }
      if (status === "published") {
        setPreviewPublished(true);
      } else {
        setPreviewPublished(false);
      }
      setToast({
        type: "ok",
        text:
          status === "published"
            ? `✅ ماک «${title.trim()}» با موفقیت منتشر شد.`
            : `✅ ماک «${title.trim()}» به صورت پیش‌نویس (Draft) ذخیره شد.`,
      });
      await loadMocks();
    } catch (err) {
      setToast({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در ذخیره ماک",
      });
    } finally {
      setSaveBusy(false);
    }
  };

  const handleToggleStatus = async (m: SavedMockRow) => {
    const nextStatus = m.status === "published" ? "draft" : "published";
    setToast(null);
    try {
      const res = await fetch("/api/admin/mock-tests", {
        method: "POST",
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          action: "update_status",
          examType: activeExam,
          id: m.id,
          status: nextStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || "خطا در تغییر وضعیت");
      setToast({
        type: "ok",
        text:
          nextStatus === "published"
            ? `✅ ماک «${m.title}» منتشر شد.`
            : `ماک «${m.title}» به پیش‌نویس منتقل شد.`,
      });
      await loadMocks();
    } catch (err) {
      setToast({ type: "err", text: err instanceof Error ? err.message : "خطا" });
    }
  };

  const handleDeleteDraft = async (m: SavedMockRow) => {
    if (!window.confirm(`آیا از حذف پیش‌نویس «${m.title}» مطمئن هستید؟`)) return;
    setToast(null);
    try {
      const res = await fetch("/api/admin/mock-tests", {
        method: "POST",
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          action: "delete",
          examType: activeExam,
          id: m.id,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || "خطا در حذف پیش‌نویس");
      setToast({ type: "ok", text: `پیش‌نویس «${m.title}» حذف شد.` });
      await loadMocks();
    } catch (err) {
      setToast({ type: "err", text: err instanceof Error ? err.message : "خطا" });
    }
  };

  return (
    <div className="space-y-5">
      {!tableReady && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            جدول <code dir="ltr">public.mock_tests</code> هنوز در Supabase ساخته نشده است. می‌توانید پیش‌نمایش ماک را بررسی کنید و پس از اجرای فایل{" "}
            <code dir="ltr">supabase/migrations/20261229_mock_tests.sql</code> ماک‌ها را ذخیره و منتشر نمایید.
          </span>
        </div>
      )}

      {tableError && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold space-y-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              خطا در خواندن جدول <code dir="ltr">public.mock_tests</code>
              {tableError.code ? ` (${tableError.code})` : ""}:{" "}
              <span dir="ltr" className="font-mono">{tableError.message}</span>
            </span>
          </div>
          {tableError.hint && (
            <pre
              dir="ltr"
              className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-rose-200/80 dark:border-rose-800/70 text-[11px] font-mono overflow-x-auto whitespace-pre-wrap text-slate-800 dark:text-slate-100"
            >
              {tableError.hint}
            </pre>
          )}
        </div>
      )}

      {/* Generator Controls Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <span>ساخت و مدیریت ماک کامل — {examMeta.label}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              چیدمان خودکار و بدون تکرار از بانک سوالات منتشرشده با بررسی کمبود سوال و فایل صوتی/تصویری
            </p>
          </div>
          {activeExam === "pte" && (
            <a
              href="/mock/pte-core"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold"
            >
              <span>مشاهده کاتالوگ ماک PTE Core</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500">عنوان ماک</label>
            <input
              type="text"
              dir="ltr"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setPreviewPublished(false);
              }}
              placeholder={`${examMeta.label} Full Mock Test 1`}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500">سطح سختی</label>
            <select
              value={difficulty}
              onChange={(e) => {
                setDifficulty(e.target.value as MockDifficulty);
                setPreviewPublished(false);
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium / Standard</option>
              <option value="hard">Hard</option>
            </select>
          </div>

          <div className="flex flex-col justify-center gap-2 pt-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={isFree}
                onChange={(e) => {
                  setIsFree(e.target.checked);
                  setPreviewPublished(false);
                }}
                className="rounded accent-indigo-600"
              />
              <span>ماک رایگان (Free)</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={prioritizeCoreP}
                onChange={(e) => {
                  setPrioritizeCoreP(e.target.checked);
                  setPreviewPublished(false);
                }}
                className="rounded accent-indigo-600"
              />
              <span>اولویت با سوالات {predictionBadgeLabel}</span>
            </label>
          </div>

          <div className="flex flex-col justify-between gap-2 pt-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={excludeExistingMocks}
                onChange={(e) => {
                  setExcludeExistingMocks(e.target.checked);
                  setPreviewPublished(false);
                }}
                className="rounded accent-indigo-600"
              />
              <span>حذف سوالات تکراری ماک‌های قبلی</span>
            </label>

            <button
              type="button"
              disabled={previewBusy}
              onClick={handleGeneratePreview}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>{previewBusy ? "در حال چیدمان..." : "تولید پیش‌نمایش ماک"}</span>
            </button>
          </div>
        </div>

        {toast && (
          <div
            className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold ${
              toast.type === "ok"
                ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
                : "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
            }`}
          >
            {toast.text}
          </div>
        )}
      </div>

      {/* Assembled Preview & Warnings */}
      {previewItems.length > 0 && (
        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                پیش‌نمایش چیدمان ({previewItems.length} سوال انتخاب‌شده)
              </h3>
              <p className="text-xs text-slate-500">
                می‌توانید قبل از ذخیره، هر اسلات را بررسی یا با سوال دیگری جایگزین کنید.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saveBusy}
                onClick={() => void handleSaveMock("draft")}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>ذخیره پیش‌نویس (Draft)</span>
              </button>
              <button
                type="button"
                disabled={saveBusy || previewPublished}
                onClick={() => void handleSaveMock("published")}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition ${
                  previewPublished
                    ? "bg-emerald-700/90 text-white border border-emerald-500/40 cursor-default opacity-90"
                    : "bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                }`}
              >
                {previewPublished ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>منتشر شد</span>
                  </>
                ) : (
                  <>
                    <Globe className="w-3.5 h-3.5" />
                    <span>ذخیره و انتشار در سایت</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {previewWarnings.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 space-y-1">
              <div className="font-black flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>هشدارهای کمبود سوال یا مدیا ({previewWarnings.length}):</span>
              </div>
              <ul className="list-disc ps-5 space-y-0.5">
                {previewWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Slot Summary Chips */}
          <div className="flex flex-wrap gap-1.5" dir="ltr">
            {slotSummary.map((s) => {
              const ok = s.assembled >= s.needed && s.missingMedia === 0;
              return (
                <span
                  key={s.taskCode}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold ${
                    ok
                      ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                      : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300"
                  }`}
                >
                  {s.taskCode.toUpperCase()}: {s.assembled}/{s.needed}
                  {s.missingMedia > 0 ? ` (no-media: ${s.missingMedia})` : ""}
                </span>
              );
            })}
          </div>

          {/* Slot List with Individual Swapper */}
          <div className="max-h-[380px] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {previewItems.map((slot) => (
              <div key={slot.slotIndex} className="p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0" dir="ltr">
                    <span className="font-mono text-slate-400 w-7">#{slot.slotIndex + 1}</span>
                    <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-mono font-bold uppercase">
                      {slot.taskCode}
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[280px]">
                      {slot.title || slot.questionId}
                    </span>
                    {slot.isPrediction && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[10px] font-bold">
                        {predictionBadgeLabel}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleOpenSwapper(slot)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3 h-3" />
                    <span>تعویض سوال</span>
                  </button>
                </div>

                {swappingSlotIdx === slot.slotIndex && (
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                    {swapLoading ? (
                      <div className="text-[11px] text-slate-400">در حال دریافت سوالات جایگزین...</div>
                    ) : swapCandidates.length === 0 ? (
                      <div className="text-[11px] text-slate-400">سوال جایگزین دیگری برای این تسک یافت نشد.</div>
                    ) : (
                      <div className="max-h-40 overflow-y-auto space-y-1">
                        {swapCandidates.slice(0, 15).map((cand) => (
                          <button
                            key={cand.id}
                            type="button"
                            onClick={() => handleApplySwap(slot.slotIndex, cand)}
                            dir="ltr"
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-[11px] flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                              {cand.title}
                            </span>
                            <span className="shrink-0 text-[10px] text-slate-400">
                              {cand.isPrediction ? `${predictionBadgeLabel} • ` : ""}
                              {cand.hasAudio ? "🔊 " : ""}
                              {cand.hasImage ? "🖼️ " : ""}
                              Select
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Existing Saved Mocks List */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            ماک‌های ذخیره‌شده ({savedMocks.length})
          </h3>
          <button
            type="button"
            onClick={() => void loadMocks()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? "animate-spin" : ""}`} />
            <span>بروزرسانی</span>
          </button>
        </div>

        {savedMocks.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            هنوز ماکی برای {examMeta.label} در دیتابیس ذخیره نشده است. روی «تولید پیش‌نمایش ماک» کلیک کنید.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {savedMocks.map((m) => (
              <div
                key={m.id}
                className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2" dir="ltr">
                    <span className="font-bold text-slate-900 dark:text-white">{m.title}</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                      {m.total_items} items • {m.difficulty}
                    </span>
                    {m.is_free && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                        Free
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        m.status === "published"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-amber-50 text-amber-700 border border-amber-200"
                      }`}
                    >
                      {m.status === "published" ? "منتشر شده" : "پیش‌نویس"}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleStatus(m)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{m.status === "published" ? "انتقال به پیش‌نویس" : "انتشار"}</span>
                  </button>
                  {m.status === "draft" && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteDraft(m)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
