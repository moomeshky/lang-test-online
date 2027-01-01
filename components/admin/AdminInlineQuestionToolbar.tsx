"use client";

import React, { useEffect, useState } from "react";
import { ArchiveRestore, ExternalLink, Trash2, Check, X } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import { catalogCache } from "@/lib/catalogCache";
import { normalizeAdminExamKey } from "@/lib/adminExamRegistry";

export interface AdminInlineQuestionToolbarProps {
  questionId?: string | null;
  exam?: string | null;
  onQuarantined?: (id: string) => void;
  onDeleted?: (id: string) => void;
  className?: string;
}

export default function AdminInlineQuestionToolbar({
  questionId,
  exam,
  onQuarantined,
  onDeleted,
  className = "",
}: AdminInlineQuestionToolbarProps) {
  const [isAdmin, setIsAdmin] = useState(false);
  const [busyAction, setBusyAction] = useState<"quarantine" | "delete" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [doneState, setDoneState] = useState<"quarantined" | "deleted" | null>(null);

  useEffect(() => {
    let alive = true;
    const sb = getSupabaseClient();
    if (!sb) return;

    const checkSession = async () => {
      try {
        const { data } = await sb.auth.getSession();
        const role = data?.session?.user?.app_metadata?.role;
        if (alive) setIsAdmin(role === "admin");
      } catch {
        if (alive) setIsAdmin(false);
      }
    };

    checkSession();
    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      if (alive) setIsAdmin(session?.user?.app_metadata?.role === "admin");
    });

    return () => {
      alive = false;
      sub?.subscription?.unsubscribe();
    };
  }, []);

  // Reset inline states whenever the user switches to a different question
  useEffect(() => {
    setConfirmDelete(false);
    setStatusMsg(null);
    setDoneState(null);
    setBusyAction(null);
  }, [questionId]);

  // Auto-cancel delete confirm after 5 seconds
  useEffect(() => {
    if (!confirmDelete) return;
    const t = setTimeout(() => setConfirmDelete(false), 5000);
    return () => clearTimeout(t);
  }, [confirmDelete]);

  if (!isAdmin || !questionId) return null;

  const examKey = normalizeAdminExamKey(exam) || "celpip";
  const studioEditHref = `/admin/studio?tab=create&exam=${examKey}&edit=${encodeURIComponent(questionId)}`;

  const runAdminAction = async (action: "quarantine" | "delete") => {
    setBusyAction(action);
    setStatusMsg(null);
    try {
      const sb = getSupabaseClient();
      const token = (await sb?.auth.getSession())?.data.session?.access_token;
      if (!token) throw new Error("نشست ادمین یافت نشد.");

      const res = await fetch("/api/admin/studio-row-action", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: questionId, action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "عملیات انجام نشد.");
      }

      catalogCache.invalidate();
      if (action === "quarantine") {
        setDoneState("quarantined");
        setStatusMsg({ type: "ok", text: "به قرنطینه منتقل شد" });
        onQuarantined?.(questionId);
      } else {
        setDoneState("deleted");
        setConfirmDelete(false);
        setStatusMsg({ type: "ok", text: "حذف شد" });
        onDeleted?.(questionId);
      }
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در انجام عملیات",
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      dir="rtl"
      className={`flex flex-wrap items-center gap-1 sm:gap-1.5 max-w-full px-2 py-1 rounded-lg border border-dashed border-slate-300/90 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-900/80 text-[10px] sm:text-[11px] font-bold ${className}`}
      title={`Admin Quick Actions — ID: ${questionId}`}
    >
      <span className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-400 dark:text-slate-500 px-1 select-none shrink-0">
        Admin
      </span>

      {doneState ? (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md ${
            doneState === "deleted"
              ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
              : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
          }`}
        >
          <Check className="w-3 h-3" />
          <span>{statusMsg?.text}</span>
        </span>
      ) : (
        <>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => runAdminAction("quarantine")}
            className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/90 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 dark:text-amber-300 dark:border-amber-800/80 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <ArchiveRestore className="w-3 h-3 shrink-0" />
            <span>{busyAction === "quarantine" ? "..." : "بازگشت به قرنطینه"}</span>
          </button>

          <a
            href={studioEditHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/90 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 dark:text-indigo-300 dark:border-indigo-800/80 transition whitespace-nowrap"
          >
            <span>ویرایش / مدیا در استودیو</span>
            <ExternalLink className="w-3 h-3 shrink-0" />
          </a>

          {confirmDelete ? (
            <span className="inline-flex items-center gap-1">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => runAdminAction("delete")}
                className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Trash2 className="w-3 h-3 shrink-0" />
                <span>{busyAction === "delete" ? "..." : "مطمئنی؟ تایید حذف"}</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                aria-label="لغو حذف"
                className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ) : (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/90 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 dark:text-rose-300 dark:border-rose-800/80 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Trash2 className="w-3 h-3 shrink-0" />
              <span>حذف</span>
            </button>
          )}
        </>
      )}

      {statusMsg?.type === "err" && (
        <span className="text-[10px] text-rose-600 dark:text-rose-400 px-1">
          {statusMsg.text}
        </span>
      )}
    </div>
  );
}
