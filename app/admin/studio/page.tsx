"use client";
import React, { useState, useEffect, useMemo } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import { catalogCache } from "@/lib/catalogCache";
import AdminLayout from "@/components/admin/AdminLayout";
import { CELPIP_20_TASKS, validateCelpipRowForPublish } from "@/lib/celpipPublishGate";
import {
  ACTIVE_ADMIN_EXAMS,
  ADMIN_EXAM_REGISTRY,
  buildAdminQuestionPracticeHref,
  getAdminTaskCapability,
  getQuestionBadgeLabels,
  getQuestionSourceBadgeText,
  normalizeAdminExamKey,
  type AdminExamKey,
} from "@/lib/adminExamRegistry";
import AdminMockManager from "@/components/admin/AdminMockManager";


function getMissingMedia(r: StudioRow): string[] {
  const c = r.content || {};
  const t = r.task_code;
  const missing: string[] = [];
  if (["celpip_r2", "celpip_s3", "celpip_s4", "celpip_s8"].includes(t) && !c.image_url) missing.push("عکس");
  if (t === "celpip_s5") {
    const opts = Array.isArray(c.compare_options) ? c.compare_options : [];
    const cnt = [opts[0]?.image_url, opts[1]?.image_url, c.compare_counter_option?.image_url].filter(Boolean).length;
    if (cnt < 3) missing.push(`${3 - cnt} عکس`);
  }
  if (["celpip_l1", "celpip_l2", "celpip_l3", "celpip_l4", "celpip_l6"].includes(t) && !c.audio_url) missing.push("صوت");
  if (t === "celpip_l5" && !c.video_url) missing.push("ویدیو");
  return missing;
}

interface StudioRow {
  id: string;
  exam_type: string;
  skill: string;
  task_code: string;
  title: string;
  status: string;
  is_prediction?: boolean;
  content: Record<string, any>;
}

function getStudioDisplayTitle(r: StudioRow): string {
  const raw = String(r.title || "").trim();
  const isGeneric =
    !raw ||
    /^(?:listening\s+to\s+)?(?:problem\s+solving|daily\s+(?:life\s+)?conversation|listening\s+for\s+information|news\s+item|discussion|viewpoints)(?:\s*:\s*(?:\(section\)|$))?$/i.test(
      raw
    );
  if (!isGeneric) return raw;
  const c = r.content || {};
  const src = String(c.transcript || c.audio_script || c.prompt_text || "")
    .replace(/\[Section\s*\d+\]/gi, "")
    .replace(/(?:Speaker\s+[A-C]|Man|Woman)\s*:/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!src) return raw || r.id;
  return `${raw || r.task_code} — ${src.slice(0, 72)}${src.length > 72 ? "…" : ""}`;
}

const QUEUE_PAGE_SIZE = 20;

export default function AdminStudioPage() {
  const [activeExam, setActiveExam] = useState<AdminExamKey>("celpip");
  const [studioToolTab, setStudioToolTab] = useState<"create" | "bulk" | "quarantine" | "mocks">("create");
  const [text, setText] = useState("");
  const [loadedQuestion, setLoadedQuestion] = useState<StudioRow | null>(null);
  const [loadedSaveBusy, setLoadedSaveBusy] = useState(false);
  const [loadedStatusBusy, setLoadedStatusBusy] = useState(false);
  const [repairToast, setRepairToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [examOverride, setExamOverride] = useState<"auto" | "celpip" | "pte" | "tcf">("celpip");
  const [taskOverride, setTaskOverride] = useState("");
  const [digestCoreP, setDigestCoreP] = useState(false);
  const [bankRows, setBankRows] = useState<StudioRow[]>([]);
  const [bankLoading, setBankLoading] = useState(false);
  const [bankSearch, setBankSearch] = useState("");
  const [debouncedBankSearch, setDebouncedBankSearch] = useState("");
  const [bankPage, setBankPage] = useState(1);
  const [bankTotal, setBankTotal] = useState(0);
  const [bankTotalPages, setBankTotalPages] = useState(1);
  const [bankRefreshKey, setBankRefreshKey] = useState(0);
  const [imgData, setImgData] = useState<{ b64: string; mime: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [rows, setRows] = useState<StudioRow[]>([]);
  const [tgUrl, setTgUrl] = useState("https://t.me/s/CELPIPQuestions");
  const [tgExam, setTgExam] = useState<"celpip" | "pte">("celpip");
  const [tgPages, setTgPages] = useState(1);
  const [tgBusy, setTgBusy] = useState(false);
  const [watching, setWatching] = useState(false);
  const [watchMsg, setWatchMsg] = useState("");
  const [syncLimit, setSyncLimit] = useState(20);
  const [syncRunning, setSyncRunning] = useState(false);
  const [syncLog, setSyncLog] = useState<string[]>([]);
  const [origTask, setOrigTask] = useState("celpip_r3");
  const [origCount, setOrigCount] = useState(2);
  const [origDifficulty, setOrigDifficulty] = useState<"auto" | "easy" | "medium" | "hard">("auto");
  const [origCategory, setOrigCategory] = useState("auto");
  const [origTopic, setOrigTopic] = useState("");
  const [origPublish, setOrigPublish] = useState(false);
  const [origBusy, setOrigBusy] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [publishedCounts, setPublishedCounts] = useState<Record<string, number>>({});
  const [queueExamFilter, setQueueExamFilter] = useState<"all" | "celpip" | "pte" | "tcf">("all");
  const [queueTaskFilter, setQueueTaskFilter] = useState<string>("all");
  const [queueQaFilter, setQueueQaFilter] = useState<"all" | "ready" | "blocked">("all");
  const [queuePage, setQueuePage] = useState<number>(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{ title: string; task_code: string; content: Record<string, any> } | null>(null);
  const [saveBusyId, setSaveBusyId] = useState<string | null>(null);
  const [repairBusyId, setRepairBusyId] = useState<string | null>(null);
  const [visionBusyId, setVisionBusyId] = useState<string | null>(null);
  const [visionResults, setVisionResults] = useState<Record<string, { ok: boolean; skipped?: boolean; items: Array<{ label: string; matched: boolean; reason: string; skipped?: boolean }> }>>({});
  const [digestText, setDigestText] = useState("");
  const [digestBusy, setDigestBusy] = useState(false);
  const [digestError, setDigestError] = useState("");
  const [digestResult, setDigestResult] = useState<{
    total_found: number;
    inserted: number;
    skipped_duplicates: number;
  } | null>(null);

  const refreshQuarantineList = async () => {
    try {
      const res = await fetch("/api/admin/studio-recent", { headers: await authHeaders() });
      if (!res.ok) return;
      const json = await res.json();
      if (json.publishedCounts && typeof json.publishedCounts === "object") {
        setPublishedCounts(json.publishedCounts);
      }
      if (Array.isArray(json.rows)) {
        setRows(json.rows);
      }
    } catch {}
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/admin/studio-recent", { headers: await authHeaders() });
        if (!res.ok) return;
        const json = await res.json();
        if (alive && json.publishedCounts && typeof json.publishedCounts === "object") {
          setPublishedCounts(json.publishedCounts);
        }
        if (alive && Array.isArray(json.rows)) {
          setRows((prev) => {
            const seen = new Set(prev.map((x) => x.id));
            return [...prev, ...json.rows.filter((x: StudioRow) => !seen.has(x.id))];
          });
        }
      } catch {}
    })();
    return () => { alive = false; };
  }, []);

  const normalizeQueueExam = (examType?: string): "celpip" | "pte" | "tcf" | "other" => {
    const lower = String(examType || "").toLowerCase().trim();
    if (lower === "celpip") return "celpip";
    if (lower === "pte" || lower === "pte_core" || lower === "pte-core") return "pte";
    if (lower === "tcf" || lower === "tcf_canada" || lower === "tcf-canada") return "tcf";
    return "other";
  };

  const queueCountsByExam = useMemo(() => {
    const counts = { all: rows.length, celpip: 0, pte: 0, tcf: 0 };
    for (const r of rows) {
      const k = normalizeQueueExam(r.exam_type);
      if (k === "celpip") counts.celpip++;
      else if (k === "pte") counts.pte++;
      else if (k === "tcf") counts.tcf++;
    }
    return counts;
  }, [rows]);

  const examScopedRows = useMemo(() => {
    if (queueExamFilter === "all") return rows;
    return rows.filter((r) => normalizeQueueExam(r.exam_type) === queueExamFilter);
  }, [rows, queueExamFilter]);

  const queueCountsByTask = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of examScopedRows) {
      map[r.task_code] = (map[r.task_code] || 0) + 1;
    }
    return map;
  }, [examScopedRows]);

  const taskScopedRows = useMemo(() => {
    if (queueTaskFilter === "all") return examScopedRows;
    return examScopedRows.filter((r) => r.task_code === queueTaskFilter);
  }, [examScopedRows, queueTaskFilter]);

  const qaStatusById = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const r of rows) {
      map[r.id] = validateCelpipRowForPublish(r).ok;
    }
    return map;
  }, [rows]);

  const qaFilterCounts = useMemo(() => {
    let ready = 0;
    let blocked = 0;
    for (const r of taskScopedRows) {
      if (qaStatusById[r.id]) ready++;
      else blocked++;
    }
    return { all: taskScopedRows.length, ready, blocked };
  }, [taskScopedRows, qaStatusById]);

  const filteredRows = useMemo(() => {
    if (queueQaFilter === "all") return taskScopedRows;
    if (queueQaFilter === "ready") return taskScopedRows.filter((r) => Boolean(qaStatusById[r.id]));
    return taskScopedRows.filter((r) => !qaStatusById[r.id]);
  }, [taskScopedRows, queueQaFilter, qaStatusById]);

  useEffect(() => {
    setQueuePage(1);
  }, [queueExamFilter, queueTaskFilter, queueQaFilter]);

  const totalQueuePages = Math.max(1, Math.ceil(filteredRows.length / QUEUE_PAGE_SIZE));
  const safeQueuePage = Math.min(queuePage, totalQueuePages);
  const paginatedRows = useMemo(() => {
    const start = (safeQueuePage - 1) * QUEUE_PAGE_SIZE;
    return filteredRows.slice(start, start + QUEUE_PAGE_SIZE);
  }, [filteredRows, safeQueuePage]);

  const authHeaders = async () => {
    const sb = getSupabaseClient();
    const token = (await sb?.auth.getSession())?.data.session?.access_token;
    if (!token) throw new Error("نشست ادمین یافت نشد.");
    return { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const item = Array.from(e.clipboardData.items).find((x) => x.type.startsWith("image/"));
    if (!item) return;
    const file = item.getAsFile();
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setImgData({ b64: String(reader.result || ""), mime: file.type, name: "clipboard.png" });
    reader.readAsDataURL(file);
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setImgData({ b64: String(reader.result || ""), mime: file.type || "image/png", name: file.name });
    reader.readAsDataURL(file);
  };

  const handleGenerate = async () => {
    setBusy(true); setError(""); setWarnings([]);
    try {
      const res = await fetch("/api/admin/studio-generate", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({
          text,
          imageBase64: imgData?.b64 || "",
          imageMime: imgData?.mime || "image/png",
          examOverride,
          taskOverride,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || "خطا در تولید سوال");
      setRows((prev) => [...(data.rows || []), ...prev]);
      setWarnings(data.warnings || []);
      setImgData(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  };


  const toggleWatcher = async () => {
    const taskTypeMap: Record<string, string> = {
      di: "describe_image",
      describe_image: "describe_image",
      we: "write_email",
      write_email: "write_email",
      fib_rw: "rw_fib",
      fib_r: "r_fib",
      ro: "reorder_paragraphs",
      swt: "swt",
      sst: "sst",
      ra: "ra",
      rs: "rs",
      wfd: "wfd",
      mcm_r: "mcq",
      mcs_r: "mcq",
      mcm_l: "mcq",
      mcs_l: "mcq",
    };
    const nextEnabled = !watching;
    const mappedTaskType = taskTypeMap[taskOverride] || "describe_image";
    try {
      const r = await fetch("http://127.0.0.1:8777/api/chart-watcher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: nextEnabled,
          brand: "CLBTrack",
          task_type: mappedTaskType,
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d?.ok) {
        throw new Error(d?.error || "اتصال به ابزار لوکال روی پورت 8777 برقرار نشد.");
      }
      const isNowOn = Boolean(d.watcher_enabled);
      setWatching(isNowOn);
      setWatchMsg(
        isNowOn
          ? `فعال شد (${d.task_type || mappedTaskType})! با Win+Shift+S عکس بگیر تا خودکار در ابزار لوکال پردازش شود.`
          : "شکارچی متوقف شد."
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (!msg || /failed to fetch|networkerror|load failed|fetch/i.test(msg)) {
        setWatchMsg("ابزار لوکال در حال اجرا نیست (python scripts/media_studio.py)");
      } else {
        setWatchMsg(msg);
      }
    }
  };


  
  const startQueueSync = async () => {
    try {
      setSyncLog(["در حال اتصال به pteCrawler..."]);
      const hdrs = await authHeaders();
      const targetUrl = typeof window !== "undefined" ? window.location.origin : "https://www.clbtrack.com";
      const r = await fetch(`http://127.0.0.1:8000/api/studio-sync/start?limit=${syncLimit}&url=${encodeURIComponent(targetUrl)}`, {
        method: "POST",
        headers: hdrs,
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) throw new Error(d?.error || "شروع ارسال صف انجام نشد.");
      setSyncRunning(true);
      const timer = setInterval(async () => {
        try {
          const sr = await fetch("http://127.0.0.1:8000/api/studio-sync/status");
          const sd = await sr.json();
          if (Array.isArray(sd.log)) setSyncLog(sd.log);
          if (!sd.running) {
            clearInterval(timer);
            setSyncRunning(false);
          }
        } catch {
          clearInterval(timer);
          setSyncRunning(false);
        }
      }, 2000);
    } catch (e) {
      setSyncRunning(false);
      const msg = e instanceof Error ? e.message : "";
      setSyncLog([
        !msg || /failed to fetch|networkerror|load failed|fetch/i.test(msg)
          ? "ابزار لوکال در حال اجرا نیست (python scripts/media_studio.py / pteCrawler روی پورت 8000)"
          : msg,
      ]);
    }
  };

  const handleTelegramScan = async () => {
    setTgBusy(true); setError(""); setWarnings([]);
    try {
      const res = await fetch("/api/admin/studio-telegram", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ channel: tgUrl, examOverride: tgExam, pages: tgPages }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || "خطا در اسکن کانال تلگرام");
      setRows((prev) => [...(data.rows || []), ...prev]);
      setWarnings(data.warnings || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setTgBusy(false);
    }
  };

  const loadQuestionIntoForm = (br: StudioRow) => {
    const bodyText = String(
      br.content?.prompt_text ||
        br.content?.passage_text ||
        br.content?.audio_script ||
        br.content?.transcript ||
        br.title ||
        ""
    );
    setLoadedQuestion(br);
    setRepairToast(null);
    setText(bodyText);
    setTaskOverride(br.task_code || "");
    setStudioToolTab("create");
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab");
    if (t === "create" || t === "bulk" || t === "quarantine" || t === "mocks") {
      setStudioToolTab(t);
    }
    const ex = normalizeAdminExamKey(params.get("exam"));
    if (ex) {
      setActiveExam(ex);
      setExamOverride(ex);
      setQueueExamFilter(ex);
      setOrigTask(ex === "celpip" ? "celpip_r3" : ADMIN_EXAM_REGISTRY[ex].tasks[0]?.code || "");
    }
    const editId = (params.get("edit") || "").trim();
    if (editId) {
      let alive = true;
      (async () => {
        try {
          const hdrs = await authHeaders();
          const res = await fetch(
            `/api/admin/studio-recent?mode=single&id=${encodeURIComponent(editId)}`,
            { headers: hdrs, cache: "no-store" }
          );
          if (!res.ok) return;
          const d = await res.json();
          if (!alive || !d?.row) return;
          const row = d.row as StudioRow;
          const rowExam = normalizeAdminExamKey(row.exam_type);
          if (rowExam) {
            setActiveExam(rowExam);
            setExamOverride(rowExam);
            setQueueExamFilter(rowExam);
            setOrigTask(
              rowExam === "celpip"
                ? "celpip_r3"
                : ADMIN_EXAM_REGISTRY[rowExam].tasks[0]?.code || ""
            );
          }
          loadQuestionIntoForm(row);
          setWarnings([`سوال «${getStudioDisplayTitle(row)}» (${row.id}) در فرم بارگذاری شد.`]);
        } catch {}
      })();
      return () => {
        alive = false;
      };
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedBankSearch(bankSearch.trim());
      setBankPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [bankSearch]);

  const handleSelectStudioExam = (next: AdminExamKey) => {
    setActiveExam(next);
    setExamOverride(next);
    setTaskOverride("");
    setLoadedQuestion(null);
    setRepairToast(null);
    setBankPage(1);
    const defaultOrig =
      next === "celpip"
        ? "celpip_r3"
        : ADMIN_EXAM_REGISTRY[next].tasks[0]?.code || "";
    setOrigTask(defaultOrig);
    if (next === "celpip" || next === "pte") setTgExam(next);
    setQueueExamFilter(next);
    setQueueTaskFilter("all");
  };

  useEffect(() => {
    setBankPage(1);
  }, [activeExam, taskOverride]);

  useEffect(() => {
    if (studioToolTab !== "create") return;
    let alive = true;
    setBankLoading(true);
    (async () => {
      try {
        const hdrs = await authHeaders();
        const params = new URLSearchParams({
          mode: "bank",
          exam: activeExam,
          page: String(bankPage),
          pageSize: "20",
        });
        if (taskOverride) params.set("task", taskOverride);
        if (debouncedBankSearch) params.set("q", debouncedBankSearch);
        const r = await fetch(`/api/admin/studio-recent?${params.toString()}`, {
          headers: hdrs,
          cache: "no-store",
        });
        if (!r.ok) return;
        const d = await r.json();
        if (alive) {
          setBankRows(Array.isArray(d?.rows) ? (d.rows as StudioRow[]) : []);
          setBankTotal(Number(d?.total || 0));
          setBankTotalPages(Math.max(1, Number(d?.totalPages || 1)));
        }
      } catch {
      } finally {
        if (alive) setBankLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [activeExam, taskOverride, debouncedBankSearch, bankPage, studioToolTab, bankRefreshKey]);

  const handleImportDigest = async () => {
    if (!digestText.trim()) return;
    setDigestBusy(true);
    setDigestError("");
    setDigestResult(null);
    try {
      const res = await fetch("/api/admin/import-digest", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({
          text: digestText,
          source: "monday_weekly_digest",
          examType: activeExam,
          isPrediction: activeExam === "pte" ? digestCoreP : true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "خطا در تحلیل و ورود دایجست هفتگی");
      }
      setDigestResult({
        total_found: Number(data.total_found || 0),
        inserted: Number(data.inserted || 0),
        skipped_duplicates: Number(data.skipped_duplicates || 0),
      });
      await refreshQuarantineList();
    } catch (err) {
      setDigestError(err instanceof Error ? err.message : "خطا در ورود دایجست هفتگی");
    } finally {
      setDigestBusy(false);
    }
  };

  const [genBusyId, setGenBusyId] = useState<string | null>(null);
  const [corePBusyId, setCorePBusyId] = useState<string | null>(null);

  const handleToggleCoreP = async (row: StudioRow) => {
    const nextVal = !Boolean(row.is_prediction);
    setCorePBusyId(row.id);
    setError("");
    try {
      const res = await fetch("/api/admin/studio-row-action", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({
          id: row.id,
          action: "update",
          is_prediction: nextVal,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "خطا در تغییر تگ Core P");
      }
      setRows((prev) =>
        prev.map((x) => (x.id === row.id ? { ...x, is_prediction: nextVal } : x))
      );
      catalogCache.invalidate();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to toggle Core P");
    } finally {
      setCorePBusyId(null);
    }
  };
  const [dedupeBusyId, setDedupeBusyId] = useState<string | null>(null);
  const [dedupeBatchBusy, setDedupeBatchBusy] = useState<boolean>(false);
  const [dedupeMap, setDedupeMap] = useState<
    Record<
      string,
      {
        verdict: "EXACT_SAME" | "SIMILAR_TOPIC" | "UNIQUE";
        confidence: number;
        match_id: string | null;
        match_title: string | null;
        match_status: string | null;
        match_is_official: boolean;
        match_is_prediction: boolean;
        reason_fa: string;
        local_score: number;
      }
    >
  >({});

  const handleSemanticDedupe = async (id: string) => {
    setDedupeBusyId(id);
    setError("");
    try {
      const res = await fetch("/api/admin/studio-dedupe", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || "خطا در بررسی تکراری معنایی");
      const item = data.result || data.results?.[0];
      if (item) {
        setDedupeMap((prev) => ({ ...prev, [id]: item }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Semantic dedupe failed");
    } finally {
      setDedupeBusyId(null);
    }
  };

  const handleSemanticDedupeBatch = async (targetIds: string[]) => {
    const cleanIds = targetIds.slice(0, 25);
    if (cleanIds.length === 0) return;
    setDedupeBatchBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/studio-dedupe", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ ids: cleanIds }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || "خطا در اسکن تکراری معنایی");
      const list = Array.isArray(data.results) ? data.results : [];
      if (list.length > 0) {
        setDedupeMap((prev) => {
          const next = { ...prev };
          for (const item of list) {
            if (item?.id) next[item.id] = item;
          }
          return next;
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Batch semantic dedupe failed");
    } finally {
      setDedupeBatchBusy(false);
    }
  };
  const [audioGenBusyId, setAudioGenBusyId] = useState<string | null>(null);
  const [audioModalRow, setAudioModalRow] = useState<StudioRow | null>(null);
  const [audioModalVoice, setAudioModalVoice] = useState<string>("en-CA-ClaraNeural");
  const [audioModalText, setAudioModalText] = useState<string>("");
  const [imgModalRow, setImgModalRow] = useState<StudioRow | null>(null);
  const [imgModalPrompt, setImgModalPrompt] = useState<string>("");
  const [imgModalStyle, setImgModalStyle] = useState<"auto" | "cartoon" | "photo" | "chart_svg">("auto");
  const [imgModalChartType, setImgModalChartType] = useState<
    "auto" | "bar_vertical" | "bar_horizontal" | "dot" | "line" | "pie" | "table"
  >("auto");

  const getVoiceOptionsForRow = (row: StudioRow): { id: string; label: string }[] => {
    const e = String(row.exam_type || "").toLowerCase();
    const t = String(row.task_code || "").toLowerCase();
    if (e.includes("tcf") || t.startsWith("tcf_")) {
      return [
        { id: "fr-CA-SylvieNeural", label: "fr-CA · Sylvie (Female)" },
        { id: "fr-CA-JeanNeural", label: "fr-CA · Jean (Male)" },
        { id: "fr-FR-DeniseNeural", label: "fr-FR · Denise (Female)" },
        { id: "fr-FR-HenriNeural", label: "fr-FR · Henri (Male)" },
      ];
    }
    if (
      e.includes("pte") ||
      ["rs", "rts", "asq", "sst", "mcm_l", "fib_l", "mcs_l", "smw", "hiw", "wfd"].includes(t)
    ) {
      return [
        { id: "en-AU-WilliamNeural", label: "en-AU · William (Male)" },
        { id: "en-AU-NatashaNeural", label: "en-AU · Natasha (Female)" },
        { id: "en-GB-SoniaNeural", label: "en-GB · Sonia (Female)" },
        { id: "en-GB-RyanNeural", label: "en-GB · Ryan (Male)" },
        { id: "en-US-AriaNeural", label: "en-US · Aria (Female)" },
        { id: "en-CA-ClaraNeural", label: "en-CA · Clara (Female)" },
      ];
    }
    return [
      { id: "en-CA-ClaraNeural", label: "en-CA · Clara (Female)" },
      { id: "en-CA-LiamNeural", label: "en-CA · Liam (Male)" },
      { id: "en-US-AriaNeural", label: "en-US · Aria (Female)" },
      { id: "en-US-GuyNeural", label: "en-US · Guy (Male)" },
    ];
  };

  const openAudioGenModal = (row: StudioRow) => {
    const c = row.content || {};
    const voices = getVoiceOptionsForRow(row);
    const defaultScript = String(
      c.audio_script || c.transcript || c.listening_script || c.passage_text || c.prompt_text || ""
    ).trim();
    setAudioModalRow(row);
    setAudioModalVoice(voices[0]?.id || "en-CA-ClaraNeural");
    setAudioModalText(defaultScript);
  };

  const handleAutoGenAudio = async (
    id: string,
    opts?: { voice?: string; textOverride?: string }
  ) => {
    setAudioGenBusyId(id);
    setError("");
    try {
      const res = await fetch("/api/admin/studio-gen-audio", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({
          id,
          ...(opts?.voice ? { voice: opts.voice } : {}),
          ...(opts?.textOverride !== undefined ? { textOverride: opts.textOverride } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || "خطا در تولید فایل صوتی");
      setRows((prev) =>
        prev.map((x) =>
          x.id === id
            ? { ...x, content: data.content || { ...(x.content || {}), audio_url: data.audioUrl } }
            : x
        )
      );
      setAudioModalRow((prev) => (prev && prev.id === id ? null : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Audio generation failed");
    } finally {
      setAudioGenBusyId(null);
    }
  };

  const openImageGenModal = (row: StudioRow) => {
    const c = row.content || {};
    const tc = String(row.task_code || "").toLowerCase();
    const defaultPrompt = String(c.image_prompt || c.prompt_text || row.title || "").trim();
    const defaultStyle: "auto" | "cartoon" | "photo" | "chart_svg" =
      tc === "di" || tc === "describe_image"
        ? "chart_svg"
        : ["celpip_s3", "celpip_s4", "celpip_s8"].includes(tc)
        ? "cartoon"
        : "auto";
    setImgModalRow(row);
    setImgModalPrompt(defaultPrompt);
    setImgModalStyle(defaultStyle);
    setImgModalChartType("auto");
  };

  const handleAutoGenMedia = async (
    id: string,
    opts?: {
      customPrompt?: string;
      styleMode?: "auto" | "cartoon" | "photo" | "chart_svg";
      chartTypeOverride?: "auto" | "bar_vertical" | "bar_horizontal" | "dot" | "line" | "pie" | "table";
    }
  ) => {
    setGenBusyId(id); setError("");
    try {
      const res = await fetch("/api/admin/studio-gen-media", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({
          id,
          action: "generate_image",
          ...(opts?.customPrompt !== undefined ? { customPrompt: opts.customPrompt } : {}),
          ...(opts?.styleMode ? { styleMode: opts.styleMode } : {}),
          ...(opts?.chartTypeOverride && opts.chartTypeOverride !== "auto"
            ? { chartTypeOverride: opts.chartTypeOverride }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || "خطا در تولید مدیا");
      setRows((prev) => prev.map((x) => (x.id === id ? { ...x, content: data.content } : x)));
      setImgModalRow((prev) => (prev && prev.id === id ? null : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed");
    } finally { setGenBusyId(null); }
  };

  const handleUploadMedia = async (id: string, field: string, file?: File | null) => {
    if (!file) return;
    setError("");
    try {
      const hdrs = await authHeaders();
      delete (hdrs as Record<string, string>)["Content-Type"];
      const fd = new FormData();
      fd.append("id", id);
      fd.append("field", field);
      fd.append("file", file);
      const res = await fetch("/api/admin/studio-upload-media", { method: "POST", headers: hdrs, body: fd });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || "خطا در آپلود فایل");
      setRows((prev) => prev.map((x) => (x.id === id ? { ...x, content: data.content } : x)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    }
  };

  const handlePublish = async (id: string) => {
    const targetRow = rows.find((x) => x.id === id);
    if (targetRow) {
      const qa = validateCelpipRowForPublish(targetRow);
      if (!qa.ok) {
        setError(`انتشار مسدود شد (${qa.errors.length} خطای QA): ${qa.errors[0]}`);
        return;
      }
    }
    setError("");
    try {
      const res = await fetch("/api/admin/studio-row-action", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ id, action: "publish" }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || "خطا در انتشار سوال");
      catalogCache.invalidate();
      setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status: "published" } : r)));
      if (targetRow?.task_code) {
        setPublishedCounts((prev) => ({
          ...prev,
          [targetRow.task_code]: (prev[targetRow.task_code] || 0) + 1,
        }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در انتشار سوال");
    }
  };

  const startQuickEdit = (r: StudioRow) => {
    setExpandedId(r.id);
    setEditingId(r.id);
    setEditDraft({
      title: r.title,
      task_code: r.task_code || "",
      content: structuredClone(r.content || {}),
    });
  };

  const handleVisionCheck = async (id: string) => {
    setVisionBusyId(id);
    setError("");
    try {
      const res = await fetch("/api/admin/studio-vision-check", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || "خطا در بررسی Vision");
      if (data.vision) {
        setVisionResults((prev) => ({ ...prev, [id]: data.vision }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در بررسی Vision");
    } finally {
      setVisionBusyId(null);
    }
  };

  const handleAutoRepair = async (id: string, opts?: { forceMcq?: boolean }) => {
    const isLoadedFormItem = loadedQuestion?.id === id;
    setRepairBusyId(id);
    setError("");
    setRepairToast(null);
    if (isLoadedFormItem) setWarnings([]);
    try {
      const res = await fetch("/api/admin/studio-repair", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ id, forceMcq: Boolean(opts?.forceMcq) }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || "خطا در تکمیل خودکار");
      if (data.row) {
        const updated = data.row as StudioRow;
        setRows((prev) =>
          prev.some((r) => r.id === id)
            ? prev.map((r) => (r.id === id ? updated : r))
            : [updated, ...prev]
        );
        if (isLoadedFormItem) {
          setLoadedQuestion(updated);
          const refreshedText = String(
            updated.content?.prompt_text ||
              updated.content?.passage_text ||
              updated.content?.audio_script ||
              updated.content?.transcript ||
              updated.title ||
              ""
          );
          setText(refreshedText);
          setBankRefreshKey((k) => k + 1);
        }
      }
      const repaired = Array.isArray(data.repairedFields) && data.repairedFields.length
        ? `تکمیل شد: ${data.repairedFields.join("، ")}`
        : "مورد متنی ناقصی برای تکمیل خودکار نبود.";
      const rem = data.qa?.ok
        ? "✅ همه قوانین QA پاس شد — آماده انتشار است."
        : `موارد باقی‌مانده (${data.qa?.errors?.length || 0}): ${(data.qa?.errors || []).slice(0, 2).join(" | ")}`;
      const msg = `${repaired} — ${rem}`;
      if (isLoadedFormItem) {
        setRepairToast({ type: "success", text: msg });
      } else {
        setWarnings([msg]);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "خطا در تکمیل خودکار";
      if (isLoadedFormItem) {
        setRepairToast({ type: "error", text: msg });
      } else {
        setError(msg);
      }
    } finally {
      setRepairBusyId(null);
    }
  };

  const handleSaveLoadedQuestion = async () => {
    if (!loadedQuestion) return;
    const trimmed = text.trim();
    if (!trimmed) {
      setRepairToast({ type: "error", text: "متن سوال نمی‌تواند خالی باشد." });
      return;
    }
    setLoadedSaveBusy(true);
    setError("");
    setWarnings([]);
    setRepairToast(null);
    try {
      const nextTaskCode = (taskOverride || loadedQuestion.task_code || "").trim().toLowerCase();
      const prevContent =
        loadedQuestion.content && typeof loadedQuestion.content === "object"
          ? { ...loadedQuestion.content }
          : {};
      const nextContent: Record<string, any> = { ...prevContent };

      if (typeof prevContent.prompt_text === "string" && prevContent.prompt_text.trim()) {
        nextContent.prompt_text = trimmed;
      } else if (typeof prevContent.passage_text === "string" && prevContent.passage_text.trim()) {
        nextContent.passage_text = trimmed;
      } else if (typeof prevContent.audio_script === "string" && prevContent.audio_script.trim()) {
        nextContent.audio_script = trimmed;
      } else if (typeof prevContent.transcript === "string" && prevContent.transcript.trim()) {
        nextContent.transcript = trimmed;
      } else if (
        /^(rs|sst|mcm_l|fib_l|mcs_l|smw|hiw|wfd|celpip_l|tcf_l)/i.test(nextTaskCode)
      ) {
        nextContent.audio_script = trimmed;
      } else if (
        /^(ra|swt|fib_rw|fib_r|mcm_r|mcs_r|celpip_r|tcf_r)/i.test(nextTaskCode)
      ) {
        nextContent.passage_text = trimmed;
      } else {
        nextContent.prompt_text = trimmed;
      }

      const res = await fetch("/api/admin/studio-row-action", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({
          id: loadedQuestion.id,
          action: "update",
          task_code: nextTaskCode || undefined,
          content: nextContent,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "خطا در ذخیره ویرایش سوال");
      }

      catalogCache.invalidate();
      const updatedRow: StudioRow = data.row || {
        ...loadedQuestion,
        task_code: nextTaskCode || loadedQuestion.task_code,
        content: nextContent,
      };
      setLoadedQuestion(updatedRow);
      setRows((prev) => prev.map((r) => (r.id === updatedRow.id ? { ...r, ...updatedRow } : r)));
      setBankRows((prev) => prev.map((r) => (r.id === updatedRow.id ? { ...r, ...updatedRow } : r)));
      setBankRefreshKey((k) => k + 1);
      await refreshQuarantineList();
      setRepairToast({
        type: "success",
        text: "✅ تغییرات با موفقیت ذخیره شد.",
      });
    } catch (err) {
      setRepairToast({
        type: "error",
        text: err instanceof Error ? err.message : "خطا در ذخیره ویرایش سوال",
      });
    } finally {
      setLoadedSaveBusy(false);
    }
  };

  const handleLoadedQuestionStatus = async (action: "publish" | "quarantine") => {
    if (!loadedQuestion) return;
    setLoadedStatusBusy(true);
    setError("");
    setWarnings([]);
    setRepairToast(null);
    try {
      const res = await fetch("/api/admin/studio-row-action", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ id: loadedQuestion.id, action }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(
          data?.error || (action === "publish" ? "خطا در انتشار سوال" : "خطا در بازگشت به قرنطینه")
        );
      }
      catalogCache.invalidate();
      const nextStatus = action === "publish" ? "published" : "quarantined";
      setLoadedQuestion((prev) => (prev ? { ...prev, status: nextStatus } : null));
      setBankRefreshKey((k) => k + 1);
      await refreshQuarantineList();
      setRepairToast({
        type: "success",
        text:
          action === "publish"
            ? "✅ سوال با موفقیت در سایت منتشر شد."
            : "سوال به صف قرنطینه منتقل شد.",
      });
    } catch (err) {
      setRepairToast({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : action === "publish"
            ? "خطا در انتشار سوال"
            : "خطا در بازگشت به قرنطینه",
      });
    } finally {
      setLoadedStatusBusy(false);
    }
  };

  const [quickEditNotice, setQuickEditNotice] = useState<{ id: string; text: string; qaOk: boolean } | null>(null);

  const handleSaveQuickEdit = async (id: string) => {
    if (!editDraft) return;
    setSaveBusyId(id);
    setError("");
    setQuickEditNotice(null);
    try {
      const nextContent: Record<string, any> = {
        ...editDraft.content,
        ...(editDraft.task_code ? { task_type: editDraft.task_code } : {}),
      };
      // Keep audio_script and transcript synced when edited
      if (typeof nextContent.audio_script === "string") {
        nextContent.transcript = nextContent.audio_script;
      }
      const res = await fetch("/api/admin/studio-row-action", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({
          id,
          action: "update",
          title: editDraft.title,
          task_code: editDraft.task_code,
          content: nextContent,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || "خطا در ذخیره ویرایش");
      catalogCache.invalidate();
      let updatedRowForQa: StudioRow | null = null;
      setRows((prev) =>
        prev.map((r) => {
          if (r.id !== id) return r;
          const merged: StudioRow = {
            ...r,
            title: data.row?.title ?? editDraft.title,
            task_code: data.row?.task_code ?? editDraft.task_code,
            skill: data.row?.skill ?? r.skill,
            status: data.row?.status ?? r.status,
            is_prediction: data.row?.is_prediction ?? r.is_prediction,
            content: data.row?.content ?? nextContent,
          };
          updatedRowForQa = merged;
          return merged;
        })
      );
      if (updatedRowForQa) {
        const qaAfter = validateCelpipRowForPublish(updatedRowForQa);
        setQuickEditNotice({
          id,
          qaOk: qaAfter.ok,
          text:
            (updatedRowForQa as StudioRow).status === "published"
              ? "✅ تغییرات ذخیره شد و بلافاصله روی سایت اعمال گردید."
              : qaAfter.ok
              ? "✅ تغییرات ذخیره شد — QA تایید شد و دکمه «انتشار در سایت» فعال است."
              : `✅ تغییرات ذخیره شد (${qaAfter.errors.length} مورد QA باقی مانده).`,
        });
      }
      setBankRefreshKey((k) => k + 1);
      setEditingId(null);
      setEditDraft(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ذخیره ویرایش");
    } finally {
      setSaveBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("این سوال برای همیشه از دیتابیس حذف شود؟")) return;
    setError("");
    try {
      const res = await fetch("/api/admin/studio-row-action", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ id, action: "delete" }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || "خطا در حذف سوال");
      catalogCache.invalidate();
      setRows((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در حذف سوال");
    }
  };


  const handleGenerateOriginal = async () => {
    setOrigBusy(true); setError(""); setWarnings([]);
    try {
      const res = await fetch("/api/admin/studio-generate-original", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({
          examType: activeExam,
          taskCode: origTask,
          count: origCount,
          difficulty: origDifficulty,
          topicCategory: origCategory,
          topicHint: origTopic,
          publishNow: origPublish,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || "خطا در ساخت سوال تالیفی");
      const created = Array.isArray(data.rows) ? (data.rows as StudioRow[]) : [];
      const quarantinedOnly = created.filter((r) => r.status === "quarantined");
      if (quarantinedOnly.length > 0) {
        setRows((prev) => [...quarantinedOnly, ...prev]);
      }
      const publishedNew = created.filter((r) => r.status === "published");
      if (publishedNew.length > 0) {
        setPublishedCounts((prev) => {
          const next = { ...prev };
          for (const r of publishedNew) {
            if (r.task_code) next[r.task_code] = (next[r.task_code] || 0) + 1;
          }
          return next;
        });
      }
      setBankRefreshKey((k) => k + 1);
      setWarnings(data.warnings || []);
      setOrigTopic("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setOrigBusy(false);
    }
  };

  return (
    <AdminLayout activeTab="studio">
    <div dir="rtl" className="max-w-5xl mx-auto space-y-5" onPaste={handlePaste}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl sm:text-2xl font-bold">استودیو و قرنطینه</h1>

          {/* Single Unified Exam Switcher (NO TEF) */}
          <div
            role="tablist"
            aria-label="انتخاب آزمون فعال استودیو"
            className="inline-flex items-center gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700"
          >
            {ACTIVE_ADMIN_EXAMS.map((ex) => {
              const active = activeExam === ex.key;
              return (
                <button
                  key={ex.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectStudioExam(ex.key)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
                    active
                      ? `${ex.accentClass} shadow-xs`
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {ex.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Clean 3 Sub-Tabs (Zero Duplication) */}
        <div
          role="tablist"
          aria-label="بخش‌های استودیو"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 w-fit"
        >
          <button
            type="button"
            role="tab"
            aria-selected={studioToolTab === "create"}
            onClick={() => setStudioToolTab("create")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
              studioToolTab === "create"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            ایجاد / ویرایش سوال
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioToolTab === "bulk"}
            onClick={() => setStudioToolTab("bulk")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
              studioToolTab === "bulk"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            ایمپورت گروهی (Digest / تلگرام / Crawler)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioToolTab === "quarantine"}
            onClick={() => setStudioToolTab("quarantine")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
              studioToolTab === "quarantine"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <span>صف قرنطینه و بررسی</span>
            <span
              dir="ltr"
              className="px-1.5 py-0.5 rounded-md text-[10px] font-mono bg-amber-500/15 text-amber-700 dark:text-amber-300"
            >
              {rows.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioToolTab === "mocks"}
            onClick={() => setStudioToolTab("mocks")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
              studioToolTab === "mocks"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            ساخت و مدیریت ماک
          </button>
        </div>
      </div>

      {studioToolTab === "mocks" && <AdminMockManager activeExam={activeExam} />}

      {studioToolTab === "create" && (
        <div className="space-y-3">
          {/* ایجاد سریع سوال از متن یا اسکرین‌شات */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3.5">
            {loadedQuestion && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/70 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-extrabold text-indigo-800 dark:text-indigo-200 shrink-0">
                    سوال بارگذاری‌شده:
                  </span>
                  <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                    {getStudioDisplayTitle(loadedQuestion)}
                  </span>
                  <span dir="ltr" className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                    ({loadedQuestion.id})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLoadedQuestion(null);
                    setRepairToast(null);
                  }}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer shrink-0"
                >
                  پاک کردن انتخاب ×
                </button>
              </div>
            )}

            <textarea
              dir="auto"
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="توصیف ۲ خطی دانش‌آموز (فارسی یا انگلیسی) یا گزارش چند تسک همزمان را اینجا پیست کن... (اسکرین‌شات را هم می‌توانی با Ctrl+V همین‌جا بیندازی)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-sm bg-slate-50 dark:bg-slate-800"
            />

            <div className="flex flex-wrap gap-2.5 items-center">
              <select
                value={taskOverride}
                onChange={(e) => setTaskOverride(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm bg-slate-50 dark:bg-slate-800 max-w-full"
              >
                <option value="">تسک ({ADMIN_EXAM_REGISTRY[activeExam].shortLabel}): تشخیص خودکار</option>
                {ADMIN_EXAM_REGISTRY[activeExam].tasks.map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.label}
                  </option>
                ))}
              </select>

              <label className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm cursor-pointer bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition">
                {imgData ? `تصویر: ${imgData.name}` : "انتخاب اسکرین‌شات"}
                <input type="file" accept="image/*" className="hidden" onChange={handleFile} />
              </label>

              <button
                type="button"
                disabled={busy || (!text.trim() && !imgData)}
                onClick={handleGenerate}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm disabled:opacity-50 cursor-pointer"
              >
                {busy ? "در حال ساخت..." : "ساخت سوال + مدیا"}
              </button>

              {loadedQuestion && (
                <>
                  <button
                    type="button"
                    disabled={loadedSaveBusy || loadedStatusBusy || repairBusyId === loadedQuestion.id || !text.trim()}
                    onClick={handleSaveLoadedQuestion}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-bold text-sm disabled:opacity-50 cursor-pointer shadow-xs transition"
                  >
                    {loadedSaveBusy ? "در حال ذخیره..." : "ذخیره ویرایش"}
                  </button>

                  <button
                    type="button"
                    disabled={repairBusyId === loadedQuestion.id || loadedStatusBusy || loadedSaveBusy}
                    onClick={() => handleAutoRepair(loadedQuestion.id)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm disabled:opacity-50 cursor-pointer shadow-xs transition"
                  >
                    {repairBusyId === loadedQuestion.id
                      ? "در حال تکمیل خودکار..."
                      : "تکمیل خودکار موارد ناقص"}
                  </button>

                  {loadedQuestion.status !== "published" ? (
                    <button
                      type="button"
                      disabled={loadedStatusBusy || loadedSaveBusy || repairBusyId === loadedQuestion.id}
                      onClick={() => handleLoadedQuestionStatus("publish")}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm disabled:opacity-50 cursor-pointer shadow-xs transition"
                    >
                      {loadedStatusBusy ? "در حال انتشار..." : "انتشار در سایت"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={loadedStatusBusy || loadedSaveBusy || repairBusyId === loadedQuestion.id}
                      onClick={() => handleLoadedQuestionStatus("quarantine")}
                      className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-sm disabled:opacity-50 cursor-pointer shadow-xs transition"
                    >
                      {loadedStatusBusy ? "در حال انتقال..." : "بازگشت به قرنطینه"}
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={toggleWatcher}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold text-white cursor-pointer ${watching ? "bg-rose-600 hover:bg-rose-500" : "bg-amber-600 hover:bg-amber-500"}`}
              >
                {watching ? "توقف شکارچی اسکرین‌شات" : "شکارچی اسکرین‌شات (Win+Shift+S)"}
              </button>
            </div>

            {repairToast && (
              <div
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold ${
                  repairToast.type === "success"
                    ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
                    : "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                }`}
              >
                {repairToast.text}
              </div>
            )}

            {watchMsg && <div className="text-xs text-amber-700 dark:text-amber-300 font-semibold">{watchMsg}</div>}
            {error && <div className="text-sm text-rose-600 dark:text-rose-400 font-bold">{error}</div>}
            {warnings.map((w, i) => <div key={i} className="text-xs text-amber-600 dark:text-amber-400">{w}</div>)}
          </div>

          {/* بخش‌های کمکی تاشو (بسته به‌صورت پیش‌فرض برای خلوت نگه داشتن صفحه) */}
          <details className="rounded-2xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 group">
            <summary className="cursor-pointer select-none flex flex-wrap items-center justify-between gap-2 text-sm font-extrabold text-indigo-950 dark:text-indigo-200 list-none">
              <span>
                کارخانه ساخت سوال تالیفی (Original) + موجودی زنده {ADMIN_EXAM_REGISTRY[activeExam].tasks.length} تسک{" "}
                {ADMIN_EXAM_REGISTRY[activeExam].label}
              </span>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200">
                باز / بسته
              </span>
            </summary>

            <div className="mt-4 space-y-4">
              {/* آمار زنده سوالات منتشرشده آزمون فعال */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                    موجودی زنده سوالات منتشرشده {ADMIN_EXAM_REGISTRY[activeExam].label} (هدف: ۵۰+ برای هر تسک)
                  </div>
                  <div className="flex items-center gap-3 text-[11px] font-bold">
                    <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                      <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" /> زیر ۵۰
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" /> ۵۰+
                    </span>
                  </div>
                </div>
                <div
                  dir="ltr"
                  className={`grid gap-1.5 ${
                    activeExam === "tcf"
                      ? "grid-cols-2 sm:grid-cols-4 md:grid-cols-8"
                      : "grid-cols-4 sm:grid-cols-5 md:grid-cols-10"
                  }`}
                >
                  {ADMIN_EXAM_REGISTRY[activeExam].tasks.map((t) => {
                    const cnt = publishedCounts[t.code] ?? 0;
                    const under50 = cnt < 50;
                    const isActive = origTask === t.code;
                    return (
                      <button
                        key={t.code}
                        type="button"
                        title={`${t.label}: ${cnt} published — click to select for batch generation`}
                        onClick={() => {
                          setOrigTask(t.code);
                          setQueueExamFilter(activeExam);
                          setQueueTaskFilter(t.code);
                        }}
                        className={`px-2 py-1.5 rounded-xl border text-center transition cursor-pointer ${
                          under50
                            ? "bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200"
                            : "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                        } ${isActive ? "ring-2 ring-indigo-600 dark:ring-indigo-400" : ""}`}
                      >
                        <div className="text-[11px] font-extrabold">{t.short}</div>
                        <div className="text-xs font-mono font-bold">{cnt}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={origTask}
                  onChange={(e) => setOrigTask(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 text-sm font-bold max-w-full"
                >
                  {ADMIN_EXAM_REGISTRY[activeExam].tasks.map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.label}
                    </option>
                  ))}
                </select>

                <select
                  value={origCount}
                  onChange={(e) => setOrigCount(Math.max(1, Math.min(5, Number(e.target.value) || 1)))}
                  className="px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 text-sm font-bold"
                  title="تعداد سوال در هر دسته (۱ تا ۵)"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>بچ {n} تایی</option>
                  ))}
                </select>

                <select
                  value={origDifficulty}
                  onChange={(e) => setOrigDifficulty(e.target.value as "auto" | "easy" | "medium" | "hard")}
                  className="px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 text-sm font-bold"
                  title="سطح سختی سوال (Auto: چرخش متعادل بین Easy/Medium/Hard)"
                >
                  <option value="auto">سختی: Auto (متعادل)</option>
                  <option value="easy">Easy (CLB 6–7)</option>
                  <option value="medium">Medium (CLB 8–9)</option>
                  <option value="hard">Hard (CLB 10–12)</option>
                </select>

                <select
                  value={origCategory}
                  onChange={(e) => setOrigCategory(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 text-sm font-bold"
                  title="دسته‌بندی موضوعی (Auto: چرخش روی کم‌تکرارترین دسته)"
                >
                  <option value="auto">موضوع: Auto (کم‌تکرارترین)</option>
                  <option value="Workplace">Workplace</option>
                  <option value="Housing/Landlord">Housing/Landlord</option>
                  <option value="Healthcare">Healthcare</option>
                  <option value="Community/Events">Community/Events</option>
                  <option value="Travel/Transit">Travel/Transit</option>
                  <option value="Retail/Customer Service">Retail/Customer Service</option>
                  <option value="Education/Training">Education/Training</option>
                  <option value="Technology/Software">Technology/Software</option>
                  <option value="Environment/City Services">Environment/City Services</option>
                  <option value="Personal/Family">Personal/Family</option>
                </select>

                <input
                  type="text"
                  value={origTopic}
                  onChange={(e) => setOrigTopic(e.target.value)}
                  placeholder="موضوع پیشنهادی (اختیاری، فارسی یا انگلیسی)..."
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 text-sm"
                />

                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={origPublish}
                    onChange={(e) => setOrigPublish(e.target.checked)}
                    className="w-4 h-4 accent-indigo-600 rounded"
                  />
                  <span>انتشار مستقیم</span>
                </label>

                <button
                  type="button"
                  disabled={origBusy}
                  onClick={handleGenerateOriginal}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-bold shadow-sm transition cursor-pointer whitespace-nowrap"
                >
                  {origBusy ? "در حال ساخت..." : "ساخت سوال تالیفی"}
                </button>
              </div>
            </div>
          </details>

          {/* بانک سوالات موجود در این تسک (جستجو و صفحه‌بندی واقعی سمت سرور روی کل بانک) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                بانک سوالات موجود در این تسک ({ADMIN_EXAM_REGISTRY[activeExam].shortLabel}{taskOverride ? ` • ${taskOverride}` : ""}) — {bankTotal} مورد
              </div>
              <input
                type="text"
                value={bankSearch}
                onChange={(e) => setBankSearch(e.target.value)}
                placeholder="جستجوی سرور در عنوان، شناسه یا متن..."
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs w-64"
              />
            </div>

            {bankLoading ? (
              <div className="text-xs text-slate-400 py-4 text-center">در حال بارگذاری بانک سوالات...</div>
            ) : bankRows.length === 0 ? (
              <div className="text-xs text-slate-400 py-4 text-center">سوالی برای این انتخاب یافت نشد.</div>
            ) : (
              <>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
                  {bankRows.map((br) => {
                    const practiceHref = buildAdminQuestionPracticeHref(
                      activeExam,
                      br.skill,
                      br.task_code,
                      br.id
                    );
                    return (
                      <div key={br.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                            {getStudioDisplayTitle(br)}
                          </div>
                          <div dir="ltr" className="text-[11px] text-slate-400 font-mono truncate">
                            {br.task_code} | {br.status || "published"} | {br.id}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => loadQuestionIntoForm(br)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 font-bold cursor-pointer"
                          >
                            بارگذاری در فرم
                          </button>
                          <a
                            href={practiceHref}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold"
                          >
                            لینک تمرین ↗
                          </a>
                          <button
                            type="button"
                            onClick={async () => {
                              await handleDelete(br.id);
                              setBankRefreshKey((k) => k + 1);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-bold cursor-pointer"
                          >
                            حذف
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {bankTotalPages > 1 && (
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <button
                      type="button"
                      disabled={bankPage <= 1 || bankLoading}
                      onClick={() => setBankPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 font-bold disabled:opacity-40 cursor-pointer"
                    >
                      صفحه قبل
                    </button>
                    <span className="text-slate-500 dark:text-slate-400 font-semibold">
                      صفحه {bankPage} از {bankTotalPages} ({bankTotal} سوال)
                    </span>
                    <button
                      type="button"
                      disabled={bankPage >= bankTotalPages || bankLoading}
                      onClick={() => setBankPage((p) => Math.min(bankTotalPages, p + 1))}
                      className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 font-bold disabled:opacity-40 cursor-pointer"
                    >
                      صفحه بعد
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {studioToolTab === "bulk" && (
        <div className="space-y-3">
          {/* ورود یک‌جای دایجست هفتگی به قرنطینه (برای هر ۳ آزمون) */}
          <details open className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20 p-4">
            <summary className="cursor-pointer select-none flex flex-wrap items-center justify-between gap-2 text-sm font-extrabold text-emerald-950 dark:text-emerald-200 list-none">
              <span>ورود یک‌جای دایجست هفتگی به قرنطینه ({ADMIN_EXAM_REGISTRY[activeExam].label})</span>
              {digestResult ? (
                <span className="text-xs font-extrabold px-2.5 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-100 border border-emerald-300 dark:border-emerald-700">
                  {digestResult.total_found} پیدا شد • {digestResult.inserted} جدید • {digestResult.skipped_duplicates} تکراری
                </span>
              ) : (
                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">باز / بسته</span>
              )}
            </summary>

            <div className="mt-3 space-y-2.5">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {activeExam === "celpip"
                  ? "کل متن دایجست CELPIP را پیست کنید؛ تمام ریکال‌های W1–W2, S1–S8, R1–R4, L1–L6 تفکیک، ضدتکراری، جفت‌سازی (S3+S4) و وارد قرنطینه می‌شوند."
                  : activeExam === "pte"
                  ? "کل متن دایجست PTE Core را پیست کنید؛ ۱۹ تسک رسمی PTE Core استخراج (تسک‌های Academic حذف می‌شوند)، با متن اصلی ضدتکراری و وارد قرنطینه می‌شوند."
                  : "کل متن دایجست TCF Canada را پیست کنید؛ تمام تسک‌های CO/CE/EE/EO تفکیک و وارد قرنطینه می‌شوند."}
              </p>
              <textarea
                rows={4}
                value={digestText}
                onChange={(e) => setDigestText(e.target.value)}
                placeholder={`کل متن مارک‌داون دایجست هفتگی ${ADMIN_EXAM_REGISTRY[activeExam].label} را اینجا پیست کنید...`}
                className="w-full rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 p-3 text-xs sm:text-sm"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  {activeExam === "pte" && (
                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-800 dark:text-indigo-200 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={digestCoreP}
                        onChange={(e) => setDigestCoreP(e.target.checked)}
                        className="w-4 h-4 accent-indigo-600 rounded"
                      />
                      <span>برچسب Core P (پیش‌فرض: بانک اصلی)</span>
                    </label>
                  )}
                  <div className="text-xs text-rose-600 dark:text-rose-400 font-semibold">
                    {digestError || ""}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={digestBusy || !digestText.trim()}
                  onClick={handleImportDigest}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer whitespace-nowrap"
                >
                  {digestBusy ? "در حال تحلیل و ارسال..." : "تحلیل و ارسال همه به قرنطینه"}
                </button>
              </div>
            </div>
          </details>

          {/* اسکن کانال تلگرام */}
          <details className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
            <summary className="cursor-pointer select-none flex items-center justify-between text-sm font-extrabold text-amber-900 dark:text-amber-200 list-none">
              <span>اسکن کانال تلگرام</span>
              <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">باز / بسته</span>
            </summary>
            <div className="mt-3 flex flex-wrap gap-2.5 items-center">
              <input dir="ltr" value={tgUrl} onChange={(e) => setTgUrl(e.target.value)} placeholder="https://t.me/s/CELPIPQuestions" className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border text-sm bg-white dark:bg-slate-800" />
              <select value={tgExam} onChange={(e) => setTgExam(e.target.value as "celpip" | "pte")} className="px-3 py-2 rounded-xl border text-sm bg-white dark:bg-slate-800">
                <option value="celpip">CELPIP</option>
                <option value="pte">PTE Core</option>
              </select>
              <select value={tgPages} onChange={(e) => setTgPages(Number(e.target.value))} className="px-3 py-2 rounded-xl border text-sm bg-white dark:bg-slate-800">
                {[1,2,3,4,5].map((n) => <option key={n} value={n}>{n} صفحه</option>)}
              </select>
              <button type="button" disabled={tgBusy || !tgUrl.trim()} onClick={handleTelegramScan} className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-sm disabled:opacity-50 cursor-pointer">
                {tgBusy ? "در حال اسکن..." : "اسکن و ساخت سوالات استاندارد"}
              </button>
            </div>
          </details>

          {/* ارسال صف pteCrawler */}
          <details className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4">
            <summary className="cursor-pointer select-none flex items-center justify-between text-sm font-extrabold text-emerald-900 dark:text-emerald-200 list-none">
              <span>ارسال صف pteCrawler به استودیو</span>
              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">باز / بسته</span>
            </summary>
            <div className="mt-3 space-y-3">
              <div className="flex flex-wrap gap-2.5 items-center">
                <select value={syncLimit} onChange={(e) => setSyncLimit(Number(e.target.value))} className="px-3 py-2 rounded-xl border text-sm bg-white dark:bg-slate-800">
                  {[5, 10, 20, 50].map((n) => <option key={n} value={n}>{n} سوال بعدی</option>)}
                </select>
                <button type="button" disabled={syncRunning} onClick={startQueueSync} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm disabled:opacity-50 cursor-pointer">
                  {syncRunning ? "در حال ارسال صف..." : "ارسال صف تلگرام به استودیو"}
                </button>
              </div>
              {syncLog.length > 0 && (
                <pre dir="ltr" className="max-h-48 overflow-y-auto rounded-xl bg-slate-900 text-emerald-300 text-xs p-3 whitespace-pre-wrap">{syncLog.join("\n")}</pre>
              )}
            </div>
          </details>

          {error && <div className="text-sm text-rose-600 dark:text-rose-400 font-bold">{error}</div>}
          {warnings.map((w, i) => <div key={i} className="text-xs text-amber-600 dark:text-amber-400">{w}</div>)}
        </div>
      )}


      {studioToolTab === "quarantine" && (
      <div className="space-y-4">
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                صف قرنطینه و بررسی ({filteredRows.length} از {rows.length})
              </div>
              {(() => {
                const scanTargets = paginatedRows
                  .filter((row) => row.status !== "published")
                  .map((row) => row.id);
                if (scanTargets.length === 0) return null;
                return (
                  <button
                    type="button"
                    disabled={dedupeBatchBusy}
                    onClick={() => handleSemanticDedupeBatch(scanTargets)}
                    className="px-3 py-1 rounded-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shadow-2xs"
                    title="بررسی تکراری معنایی برای همه پیش‌نویس‌های همین صفحه با هوش مصنوعی"
                  >
                    {dedupeBatchBusy
                      ? `در حال اسکن (${scanTargets.length})...`
                      : `بررسی تکراری معنایی صفحه (${scanTargets.length})`}
                  </button>
                );
              })()}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Exam Type Filter Pills */}
              <div
                role="tablist"
                aria-label="فیلتر آزمون"
                className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                {(
                  [
                    { id: "all", label: "همه آزمون‌ها", count: queueCountsByExam.all },
                    { id: "celpip", label: "CELPIP", count: queueCountsByExam.celpip },
                    { id: "pte", label: "PTE Core", count: queueCountsByExam.pte },
                    { id: "tcf", label: "TCF Canada", count: queueCountsByExam.tcf },
                  ] as const
                ).map((opt) => {
                  const active = queueExamFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setQueueExamFilter(opt.id);
                        setQueueTaskFilter("all");
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                        active
                          ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-2xs"
                          : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/70"
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span
                        dir="ltr"
                        className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono ${
                          active
                            ? "bg-white/20 text-white dark:bg-slate-900/15 dark:text-slate-950"
                            : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {opt.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Task Filter Dropdown (scoped to selected exam) */}
              <select
                value={queueTaskFilter}
                onChange={(e) => setQueueTaskFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-bold"
              >
                <option value="all">همه تسک‌ها ({examScopedRows.length})</option>
                {(queueExamFilter === "all" || queueExamFilter === "celpip") &&
                  CELPIP_20_TASKS.map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.short} — {t.code} ({queueCountsByTask[t.code] || 0})
                    </option>
                  ))}
                {Object.keys(queueCountsByTask)
                  .filter(
                    (tc) =>
                      queueExamFilter === "pte" ||
                      queueExamFilter === "tcf" ||
                      !CELPIP_20_TASKS.some((t) => t.code === tc)
                  )
                  .sort()
                  .map((tc) => (
                    <option key={tc} value={tc}>
                      {tc} ({queueCountsByTask[tc]})
                    </option>
                  ))}
              </select>

              {/* Subtle QA Status Filter Toggle */}
              <div
                role="tablist"
                aria-label="فیلتر وضعیت QA"
                className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                {(
                  [
                    { id: "all", label: "همه", count: qaFilterCounts.all, activeCls: "bg-slate-900 text-white dark:bg-white dark:text-slate-950" },
                    { id: "ready", label: "آماده انتشار", count: qaFilterCounts.ready, activeCls: "bg-emerald-600 text-white" },
                    { id: "blocked", label: "دارای خطای QA", count: qaFilterCounts.blocked, activeCls: "bg-rose-600 text-white" },
                  ] as const
                ).map((opt) => {
                  const active = queueQaFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setQueueQaFilter(opt.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                        active
                          ? `${opt.activeCls} shadow-2xs`
                          : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/70"
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span
                        dir="ltr"
                        className={`px-1 py-0.2 rounded text-[10px] font-mono ${
                          active ? "bg-white/20 text-white dark:bg-black/15" : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {opt.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {(queueExamFilter !== "all" || queueTaskFilter !== "all" || queueQaFilter !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setQueueExamFilter("all");
                    setQueueTaskFilter("all");
                    setQueueQaFilter("all");
                  }}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                >
                  نمایش همه
                </button>
              )}
            </div>
          </div>
        </div>

        {paginatedRows.map((r) => {
          const qa = validateCelpipRowForPublish(r);
          const isEditing = editingId === r.id && editDraft !== null;
          const rowExamKey = normalizeAdminExamKey(r.exam_type) || "celpip";
          const taskCap = getAdminTaskCapability(rowExamKey, r.task_code);
          const showImageActions = Boolean(taskCap?.needsImage);
          const showAudioAction = Boolean(taskCap?.needsAudio);
          const showVideoAction = Boolean(taskCap?.needsVideo);
          return (
          <div key={r.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-base">{getStudioDisplayTitle(r)}</span>
                  {rowExamKey === "pte" ? (
                    <button
                      type="button"
                      disabled={corePBusyId === r.id}
                      onClick={() => handleToggleCoreP(r)}
                      title={
                        r.is_prediction
                          ? "حذف تگ Core P (کلیک برای تغییر)"
                          : "افزودن تگ Core P (کلیک برای تغییر)"
                      }
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border transition cursor-pointer disabled:opacity-50 ${
                        r.is_prediction
                          ? "bg-amber-500 text-slate-950 border-amber-500 shadow-2xs hover:bg-amber-400"
                          : "bg-transparent text-slate-500 dark:text-slate-400 border-slate-300 dark:border-slate-600 hover:border-amber-400 hover:text-amber-700 dark:hover:text-amber-300"
                      }`}
                    >
                      {corePBusyId === r.id ? "..." : getQuestionBadgeLabels("pte").predictionBadge}
                    </button>
                  ) : (
                    <>
                      {(() => {
                        const srcBadge = getQuestionSourceBadgeText(
                          rowExamKey,
                          r.content?.source_type,
                          r.is_prediction
                        );
                        const predBadge =
                          r.is_prediction
                            ? getQuestionBadgeLabels(rowExamKey).predictionBadge
                            : null;
                        return (
                          <>
                            {srcBadge && (
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold border bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600">
                                {srcBadge}
                              </span>
                            )}
                            {predBadge && predBadge !== srcBadge && (
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold border bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-700">
                                {predBadge}
                              </span>
                            )}
                          </>
                        );
                      })()}
                    </>
                  )}
                  {r.status !== "published" && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold border ${
                        qa.ok
                          ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-700"
                          : "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-700"
                      }`}
                    >
                      {qa.ok ? "QA Passed" : `QA Blocked (${qa.errors.length})`}
                    </span>
                  )}
                </div>
                <div dir="ltr" className="text-xs text-slate-500">
                  {r.exam_type} | {r.task_code} | {r.id}
                  {r.content?.difficulty_tier ? ` | ${String(r.content.difficulty_tier).toUpperCase()}` : ""}
                  {r.content?.topic_category ? ` | ${r.content.topic_category}` : ""}
                  {r.content?.shared_pair_id ? ` | pair:${r.content.shared_pair_id}` : ""}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedId((prev) => (prev === r.id ? null : r.id))}
                    className="px-3 py-1.5 rounded-full border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-xs font-bold cursor-pointer hover:bg-slate-100"
                  >
                    {expandedId === r.id ? "بستن محتوا" : "مشاهده محتوا"}
                  </button>
                  <button
                    type="button"
                    onClick={() => (isEditing ? (setEditingId(null), setEditDraft(null)) : startQuickEdit(r))}
                    className="px-3 py-1.5 rounded-full border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 text-xs font-bold cursor-pointer"
                  >
                    {isEditing ? "انصراف از ویرایش" : "ویرایش سریع"}
                  </button>
                  {r.status !== "published" && (
                    <button
                      type="button"
                      disabled={repairBusyId === r.id}
                      onClick={() => handleAutoRepair(r.id)}
                      className="px-3 py-1.5 rounded-full bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shadow-xs"
                      title="تکمیل و اصلاح خودکار عنوان، سوالات MCQ، جای‌خالی‌ها و فیلدهای متنی ناقص بر اساس QA Gate (بدون انتشار خودکار)"
                    >
                      {repairBusyId === r.id ? "در حال تکمیل..." : "تکمیل خودکار موارد ناقص"}
                    </button>
                  )}
                  {r.status !== "published" && /^celpip_[lr]\d+$/i.test(r.task_code) && (
                    <button
                      type="button"
                      disabled={repairBusyId === r.id}
                      onClick={() => handleAutoRepair(r.id, { forceMcq: true })}
                      className="px-3 py-1.5 rounded-full bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shadow-xs"
                      title="بازسازی اجباری سوالات MCQ (در L1 کاملاً تفکیک‌شده روی هر بخش صوتی ۲+۳+۳)"
                    >
                      {repairBusyId === r.id ? "در حال بازسازی..." : "بازسازی MCQ"}
                    </button>
                  )}
                  {["celpip_s5", "celpip_r2", "celpip_s3", "celpip_s4", "celpip_s8"].includes(r.task_code) && (
                    <button
                      type="button"
                      disabled={visionBusyId === r.id}
                      onClick={() => handleVisionCheck(r.id)}
                      className="px-2.5 py-1.5 rounded-full bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                      title="بررسی تطابق تصویر با تیتر و مشخصات توسط Gemini Vision"
                    >
                      {visionBusyId === r.id ? "در حال بررسی..." : "بررسی تصویر (Vision)"}
                    </button>
                  )}
                  {showImageActions && (
                    <>
                      <button
                        type="button"
                        disabled={genBusyId === r.id}
                        onClick={() => handleAutoGenMedia(r.id)}
                        className="px-2.5 py-1.5 rounded-full bg-fuchsia-600 hover:bg-fuchsia-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                      >
                        {genBusyId === r.id ? "در حال ساخت..." : (r.task_code === "celpip_r2" ? "ساخت SVG" : "تولید خودکار عکس")}
                      </button>
                      <button
                        type="button"
                        disabled={genBusyId === r.id}
                        onClick={() => openImageGenModal(r)}
                        className="px-2.5 py-1.5 rounded-full bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                        title="ویرایش پرامپت و انتخاب سبک تصویر (Cartoon / Photo / Chart SVG) قبل از بازتولید"
                      >
                        تنظیم پرامپت و سبک
                      </button>
                      <label className="px-2.5 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer">
                        آپلود عکس
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadMedia(r.id, "image_url", e.target.files?.[0])} />
                      </label>
                    </>
                  )}
                  {showAudioAction && (
                    <>
                      <button
                        type="button"
                        disabled={audioGenBusyId === r.id}
                        onClick={() => openAudioGenModal(r)}
                        className="px-2.5 py-1.5 rounded-full bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                        title="تولید خودکار فایل صوتی MP3 با انتخاب گوینده و پیش‌نمایش متن"
                      >
                        {audioGenBusyId === r.id ? "در حال ساخت صدا..." : "تولید خودکار صدا"}
                      </button>
                      <label className="px-2.5 py-1.5 rounded-full bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">
                        MP3
                        <input type="file" accept="audio/*" className="hidden" onChange={(e) => handleUploadMedia(r.id, "audio_url", e.target.files?.[0])} />
                      </label>
                    </>
                  )}
                  {showVideoAction && (
                    <label className="px-2.5 py-1.5 rounded-full bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer">
                      MP4
                      <input type="file" accept="video/mp4" className="hidden" onChange={(e) => handleUploadMedia(r.id, "video_url", e.target.files?.[0])} />
                    </label>
                  )}
                  {(() => {
                  const missing = r.status === "published" ? [] : getMissingMedia(r);
                  if (r.status !== "published" && !qa.ok) {
                    return (
                      <button
                        type="button"
                        disabled
                        title={qa.errors.join(" | ")}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-700 cursor-not-allowed"
                      >
                        {missing.length > 0 ? `مسدود: نیاز به ${missing.join(" و ")}` : `مسدود (${qa.errors.length} خطای QA)`}
                      </button>
                    );
                  }
                  return (
                    <button
                      type="button"
                      onClick={() => handlePublish(r.id)}
                      disabled={r.status === "published"}
                      className={`px-4 py-1.5 rounded-xl text-xs font-bold text-white ${r.status === "published" ? "bg-emerald-700" : "bg-emerald-600 hover:bg-emerald-500 cursor-pointer"}`}
                    >
                      {r.status === "published" ? "منتشر شد" : "انتشار در سایت"}
                    </button>
                  );
                })()}
                  {r.status !== "published" && (
                    <button
                      type="button"
                      disabled={dedupeBusyId === r.id || dedupeBatchBusy}
                      onClick={() => handleSemanticDedupe(r.id)}
                      className="px-2.5 py-1.5 rounded-full bg-cyan-700 hover:bg-cyan-600 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                      title="بررسی شباهت معنایی این پیش‌نویس با بانک سوالات همین تسک"
                    >
                      {dedupeBusyId === r.id ? "در حال بررسی..." : "بررسی تکراری معنایی"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(r.id)}
                    className="px-3 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                  >
                    حذف
                  </button>
                </div>
            </div>
            {dedupeMap[r.id] && (() => {
              const dm = dedupeMap[r.id];
              const isExact = dm.verdict === "EXACT_SAME";
              const isSimilar = dm.verdict === "SIMILAR_TOPIC";
              const isCurrentOfficial =
                String(r.content?.source_type || "").toLowerCase() === "official";
              return (
                <div
                  dir="rtl"
                  className={`rounded-xl border px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 ${
                    isExact
                      ? "border-rose-300 bg-rose-50/90 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
                      : isSimilar
                      ? "border-amber-300 bg-amber-50/90 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                      : "border-emerald-300 bg-emerald-50/90 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                  }`}
                >
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 font-extrabold">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-black text-white ${
                          isExact
                            ? "bg-rose-600"
                            : isSimilar
                            ? "bg-amber-600"
                            : "bg-emerald-600"
                        }`}
                      >
                        {isExact
                          ? "تکراری احتمالی"
                          : isSimilar
                          ? "موضوع مشابه"
                          : "یکتا"}
                      </span>
                      {dm.match_title && (
                        <span dir="ltr" className="font-en font-bold truncate max-w-md">
                          {dm.match_title}
                        </span>
                      )}
                      {dm.match_id && (
                        <span dir="ltr" className="font-mono text-[10px] opacity-80">
                          #{dm.match_id}
                        </span>
                      )}
                      {dm.match_is_official && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-[10px] font-bold">
                          نسخه Official (محافظت‌شده)
                        </span>
                      )}
                      {dm.match_status === "published" && !dm.match_is_official && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-700/15 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                          منتشرشده
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] opacity-90">{dm.reason_fa}</p>
                  </div>
                  {isExact && r.status !== "published" && !isCurrentOfficial && (
                    <button
                      type="button"
                      onClick={() => handleDelete(r.id)}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer shrink-0 shadow-2xs"
                    >
                      حذف این پیش‌نویس
                    </button>
                  )}
                </div>
              );
            })()}
            {visionResults[r.id] && (
              <div
                dir="ltr"
                className={`rounded-xl border px-3 py-2 text-left text-[11px] space-y-0.5 ${
                  visionResults[r.id].ok
                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"
                    : "border-rose-200 bg-rose-50/70 text-rose-900 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200"
                }`}
              >
                <div className="font-extrabold">
                  Gemini Vision Check: {visionResults[r.id].skipped ? "Skipped" : visionResults[r.id].ok ? "Matched ✓" : "Mismatch Detected ✗"}
                </div>
                {visionResults[r.id].items.map((vi, idx) => (
                  <div key={idx}>
                    • <b>{vi.label}:</b> {vi.matched ? "✓" : "✗"} {vi.reason}
                  </div>
                ))}
              </div>
            )}
            {r.status !== "published" && !qa.ok && (
              <div dir="ltr" className="rounded-xl border border-rose-200 dark:border-rose-800/80 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-2 text-left text-[11px] text-rose-800 dark:text-rose-200 space-y-0.5">
                <div className="font-extrabold">Publish Gate Blocked ({qa.errors.length}):</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {qa.errors.slice(0, 6).map((errMsg, ei) => (
                    <li key={ei}>{errMsg}</li>
                  ))}
                  {qa.errors.length > 6 && <li>... and {qa.errors.length - 6} more</li>}
                </ul>
              </div>
            )}
            {Array.isArray(qa.warnings) && qa.warnings.length > 0 && (
              <div dir="ltr" className="rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-left text-[11px] text-amber-800 dark:text-amber-200 space-y-0.5">
                <div className="font-extrabold">QA Soft Warnings ({qa.warnings.length}):</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {qa.warnings.map((wMsg, wi) => (
                    <li key={wi}>{wMsg}</li>
                  ))}
                </ul>
              </div>
            )}
            {quickEditNotice && quickEditNotice.id === r.id && (
              <div
                dir="rtl"
                className={`rounded-xl border px-3 py-2 text-xs font-bold flex items-center justify-between gap-2 ${
                  quickEditNotice.qaOk
                    ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                    : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                }`}
              >
                <span>{quickEditNotice.text}</span>
                <button
                  type="button"
                  onClick={() => setQuickEditNotice(null)}
                  className="text-xs opacity-70 hover:opacity-100 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}
            {isEditing && editDraft && (() => {
              const tc = String(editDraft.task_code || r.task_code || "").toLowerCase();
              const showPassage =
                typeof editDraft.content.passage_text === "string" ||
                ["ra", "swt", "fib_rw", "fib_r", "mcm_r", "mcs_r", "celpip_r1", "celpip_r2", "celpip_r3", "celpip_r4", "tcf_ce"].includes(tc);
              const showAudioScript =
                typeof editDraft.content.audio_script === "string" ||
                typeof editDraft.content.transcript === "string" ||
                Boolean(taskCap?.needsAudio || taskCap?.needsVideo);
              const showEmailBullets =
                Array.isArray(editDraft.content.email_bullets) || tc === "celpip_w1" || tc === "we";
              const showSurveyOptions =
                Array.isArray(editDraft.content.survey_options) || tc === "celpip_w2";
              const showS5Structured =
                tc === "celpip_s5" ||
                (Array.isArray(editDraft.content.compare_options) && editDraft.content.compare_options.length > 0);
              const showRoParagraphs =
                tc === "ro" ||
                (Array.isArray(editDraft.content.reorder_items) && editDraft.content.reorder_items.length > 0) ||
                (Array.isArray(editDraft.content.paragraphs) && editDraft.content.paragraphs.length > 0);

              const updateS5Option = (idx: number, patchObj: Record<string, any>) => {
                const prevOpts = Array.isArray(editDraft.content.compare_options)
                  ? [...editDraft.content.compare_options]
                  : [{}, {}];
                while (prevOpts.length <= idx) prevOpts.push({});
                prevOpts[idx] = { ...(prevOpts[idx] || {}), ...patchObj };
                setEditDraft({
                  ...editDraft,
                  content: { ...editDraft.content, compare_options: prevOpts },
                });
              };

              const updateS5Counter = (patchObj: Record<string, any>) => {
                const prevCounter =
                  editDraft.content.compare_counter_option &&
                  typeof editDraft.content.compare_counter_option === "object"
                    ? editDraft.content.compare_counter_option
                    : {};
                setEditDraft({
                  ...editDraft,
                  content: {
                    ...editDraft.content,
                    compare_counter_option: { ...prevCounter, ...patchObj },
                  },
                });
              };

              return (
              <div dir="ltr" className="rounded-xl border-2 border-indigo-300 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-3 text-left text-xs">
                <div className="font-extrabold text-indigo-900 dark:text-indigo-200">
                  Quick Edit (Inline Save — {r.status === "published" ? "Live Published Row" : "Quarantine Draft"})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-600 dark:text-slate-300 block">Title</label>
                    <input
                      value={editDraft.title}
                      onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-600 dark:text-slate-300 block">
                      Task Code ({ADMIN_EXAM_REGISTRY[rowExamKey].shortLabel})
                    </label>
                    <select
                      value={editDraft.task_code}
                      onChange={(e) => {
                        const nextCode = e.target.value;
                        setEditDraft({
                          ...editDraft,
                          task_code: nextCode,
                          content: { ...editDraft.content, task_type: nextCode },
                        });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900"
                    >
                      {!ADMIN_EXAM_REGISTRY[rowExamKey].tasks.some((t) => t.code === editDraft.task_code) &&
                        editDraft.task_code && (
                          <option value={editDraft.task_code}>{editDraft.task_code} (current)</option>
                        )}
                      {ADMIN_EXAM_REGISTRY[rowExamKey].tasks.map((t) => (
                        <option key={t.code} value={t.code}>
                          {t.short} — {t.code} ({t.label})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-600 dark:text-slate-300 block">Prompt Text</label>
                  <textarea
                    rows={3}
                    value={String(editDraft.content.prompt_text ?? "")}
                    onChange={(e) => setEditDraft({ ...editDraft, content: { ...editDraft.content, prompt_text: e.target.value } })}
                    className="w-full px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900"
                  />
                </div>

                {showPassage && (
                  <div className="space-y-1">
                    <label className="font-bold text-slate-600 dark:text-slate-300 block">Passage Text</label>
                    <textarea
                      rows={4}
                      value={String(editDraft.content.passage_text ?? "")}
                      onChange={(e) => setEditDraft({ ...editDraft, content: { ...editDraft.content, passage_text: e.target.value } })}
                      className="w-full px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900"
                    />
                  </div>
                )}

                {showAudioScript && (
                  <div className="space-y-1">
                    <label className="font-bold text-slate-600 dark:text-slate-300 block">Audio Script / Transcript</label>
                    <textarea
                      rows={4}
                      value={String(editDraft.content.audio_script ?? editDraft.content.transcript ?? "")}
                      onChange={(e) =>
                        setEditDraft({
                          ...editDraft,
                          content: {
                            ...editDraft.content,
                            audio_script: e.target.value,
                            transcript: e.target.value,
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900"
                    />
                  </div>
                )}

                {tc === "celpip_w1" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="font-bold text-slate-600 dark:text-slate-300 block">Email Recipient</label>
                      <input
                        value={String(editDraft.content.email_recipient || "")}
                        onChange={(e) => setEditDraft({ ...editDraft, content: { ...editDraft.content, email_recipient: e.target.value } })}
                        className="w-full px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-slate-600 dark:text-slate-300 block">Email Tone</label>
                      <select
                        value={String(editDraft.content.email_tone || "formal")}
                        onChange={(e) => setEditDraft({ ...editDraft, content: { ...editDraft.content, email_tone: e.target.value } })}
                        className="w-full px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900"
                      >
                        <option value="formal">formal</option>
                        <option value="semi-formal">semi-formal</option>
                        <option value="informal">informal</option>
                      </select>
                    </div>
                  </div>
                )}

                {showEmailBullets && (
                  <div className="space-y-1">
                    <label className="font-bold text-slate-600 dark:text-slate-300 block">Email Bullets (one per line)</label>
                    <textarea
                      rows={3}
                      value={(Array.isArray(editDraft.content.email_bullets) ? editDraft.content.email_bullets : []).join("\n")}
                      onChange={(e) =>
                        setEditDraft({
                          ...editDraft,
                          content: {
                            ...editDraft.content,
                            email_bullets: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean),
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900"
                    />
                  </div>
                )}

                {showSurveyOptions && (
                  <div className="space-y-1">
                    <label className="font-bold text-slate-600 dark:text-slate-300 block">Survey Options (one per line)</label>
                    <textarea
                      rows={2}
                      value={(Array.isArray(editDraft.content.survey_options) ? editDraft.content.survey_options : [])
                        .map((o: any) => (typeof o === "string" ? o : String(o?.text || o?.label || "")))
                        .join("\n")}
                      onChange={(e) =>
                        setEditDraft({
                          ...editDraft,
                          content: {
                            ...editDraft.content,
                            survey_options: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean),
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900"
                    />
                  </div>
                )}

                {showS5Structured && (
                  <div className="space-y-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white/80 dark:bg-slate-900/60 p-3">
                    <div className="font-extrabold text-indigo-800 dark:text-indigo-300">
                      CELPIP S5 Comparison Options &amp; Prompts
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="font-bold text-slate-600 dark:text-slate-300 block">Step 1 Selection Prompt</label>
                        <textarea
                          rows={2}
                          value={String(editDraft.content.compare_step1_prompt ?? "")}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              content: { ...editDraft.content, compare_step1_prompt: e.target.value },
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="font-bold text-slate-600 dark:text-slate-300 block">Step 2 Persuasion Prompt</label>
                        <textarea
                          rows={2}
                          value={String(editDraft.content.compare_step2_prompt ?? "")}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              content: { ...editDraft.content, compare_step2_prompt: e.target.value },
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {[0, 1].map((optIdx) => {
                        const opt = (Array.isArray(editDraft.content.compare_options) ? editDraft.content.compare_options[optIdx] : null) || {};
                        const specsArr = Array.isArray(opt.specs) ? opt.specs : Array.isArray(opt.bullets) ? opt.bullets : [];
                        return (
                          <div key={optIdx} className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 space-y-1.5 bg-slate-50/70 dark:bg-slate-950/40">
                            <div className="font-bold text-slate-700 dark:text-slate-200">Option {optIdx === 0 ? "A" : "B"}</div>
                            <input
                              placeholder="Option Title / Name"
                              value={String(opt.title ?? opt.name ?? "")}
                              onChange={(e) => updateS5Option(optIdx, { title: e.target.value, name: e.target.value })}
                              className="w-full px-2 py-1 rounded border bg-white dark:bg-slate-900"
                            />
                            <input
                              placeholder="Price (optional)"
                              value={String(opt.price ?? "")}
                              onChange={(e) => updateS5Option(optIdx, { price: e.target.value })}
                              className="w-full px-2 py-1 rounded border bg-white dark:bg-slate-900"
                            />
                            <textarea
                              rows={3}
                              placeholder="Specs / Bullets (one per line)"
                              value={specsArr.join("\n")}
                              onChange={(e) => {
                                const lines = e.target.value.split("\n").map((s) => s.trim()).filter(Boolean);
                                updateS5Option(optIdx, { specs: lines, bullets: lines });
                              }}
                              className="w-full px-2 py-1 rounded border bg-white dark:bg-slate-900"
                            />
                          </div>
                        );
                      })}
                      {(() => {
                        const co = editDraft.content.compare_counter_option || {};
                        const coSpecs = Array.isArray(co.specs) ? co.specs : Array.isArray(co.bullets) ? co.bullets : [];
                        return (
                          <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 space-y-1.5 bg-slate-50/70 dark:bg-slate-950/40">
                            <div className="font-bold text-slate-700 dark:text-slate-200">Counter Option (C)</div>
                            <input
                              placeholder="Counter Option Title / Name"
                              value={String(co.title ?? co.name ?? "")}
                              onChange={(e) => updateS5Counter({ title: e.target.value, name: e.target.value })}
                              className="w-full px-2 py-1 rounded border bg-white dark:bg-slate-900"
                            />
                            <input
                              placeholder="Price (optional)"
                              value={String(co.price ?? "")}
                              onChange={(e) => updateS5Counter({ price: e.target.value })}
                              className="w-full px-2 py-1 rounded border bg-white dark:bg-slate-900"
                            />
                            <textarea
                              rows={3}
                              placeholder="Specs / Bullets (one per line)"
                              value={coSpecs.join("\n")}
                              onChange={(e) => {
                                const lines = e.target.value.split("\n").map((s) => s.trim()).filter(Boolean);
                                updateS5Counter({ specs: lines, bullets: lines });
                              }}
                              className="w-full px-2 py-1 rounded border bg-white dark:bg-slate-900"
                            />
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}

                {showRoParagraphs && (
                  <div className="space-y-1">
                    <label className="font-bold text-slate-600 dark:text-slate-300 block">
                      Re-order Paragraphs (in correct target order, one paragraph per line)
                    </label>
                    <textarea
                      rows={5}
                      value={(Array.isArray(editDraft.content.reorder_items) && editDraft.content.reorder_items.length > 0
                        ? editDraft.content.reorder_items
                        : Array.isArray(editDraft.content.paragraphs)
                        ? editDraft.content.paragraphs.map((p: any) => (typeof p === "string" ? p : String(p?.text || "")))
                        : []
                      ).join("\n")}
                      onChange={(e) => {
                        const ordered = e.target.value.split("\n").map((s) => s.trim()).filter(Boolean);
                        const paras = ordered.map((text, idx) => ({ label: String(idx + 1), text }));
                        const order = ordered.map((_, idx) => String(idx + 1));
                        setEditDraft({
                          ...editDraft,
                          content: {
                            ...editDraft.content,
                            reorder_items: ordered,
                            paragraphs: paras,
                            correct_order: order,
                          },
                        });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900"
                    />
                  </div>
                )}

                {typeof editDraft.content.inline_cloze_text === "string" && (
                  <div className="space-y-1">
                    <label className="font-bold text-slate-600 dark:text-slate-300 block">Inline Cloze Text</label>
                    <textarea
                      rows={4}
                      value={editDraft.content.inline_cloze_text}
                      onChange={(e) => setEditDraft({ ...editDraft, content: { ...editDraft.content, inline_cloze_text: e.target.value } })}
                      className="w-full px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label className="font-bold text-slate-600 dark:text-slate-300 block">Sample Answer</label>
                  <textarea
                    rows={3}
                    value={String(editDraft.content.sample_answer ?? "")}
                    onChange={(e) => setEditDraft({ ...editDraft, content: { ...editDraft.content, sample_answer: e.target.value } })}
                    className="w-full px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-600 dark:text-slate-300 block">Prompt / Translation (Persian)</label>
                    <textarea
                      dir="rtl"
                      rows={2}
                      value={String(editDraft.content.prompt_fa ?? "")}
                      onChange={(e) => setEditDraft({ ...editDraft, content: { ...editDraft.content, prompt_fa: e.target.value } })}
                      className="w-full px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900 text-right"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-600 dark:text-slate-300 block">Explanation / Tip (Persian)</label>
                    <textarea
                      dir="rtl"
                      rows={2}
                      value={String(editDraft.content.explanation_fa ?? "")}
                      onChange={(e) => setEditDraft({ ...editDraft, content: { ...editDraft.content, explanation_fa: e.target.value } })}
                      className="w-full px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900 text-right"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saveBusyId === r.id}
                    onClick={() => handleSaveQuickEdit(r.id)}
                    className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold cursor-pointer"
                  >
                    {saveBusyId === r.id ? "در حال ذخیره..." : "ذخیره تغییرات"}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setEditingId(null); setEditDraft(null); }}
                    className="px-3 py-1.5 rounded-lg border bg-white dark:bg-slate-800 font-bold cursor-pointer"
                  >
                    انصراف
                  </button>
                </div>
              </div>
              );
            })()}
            {r.task_code === "celpip_s5" && Array.isArray(r.content?.compare_options) ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {r.content.compare_options.map((o: any, i: number) => (
                  <div key={i} className="rounded-xl border p-2 space-y-1 bg-slate-50 dark:bg-slate-800">
                    <div className="text-xs font-bold">{o.label || `Option ${i+1}`}: {o.title}</div>
                    {o.image_url && <img src={o.image_url} alt={o.name || o.title || "option"} className="w-full h-36 object-cover rounded-lg border" />}
                    <label className="inline-block px-2 py-1 rounded bg-indigo-600 text-white text-[10px] font-bold cursor-pointer">آپلود عکس<input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadMedia(r.id, `s5_opt_${i}`, e.target.files?.[0])} /></label>
                  </div>
                ))}
                {r.content?.compare_counter_option && (
                  <div className="rounded-xl border p-2 space-y-1 bg-slate-50 dark:bg-slate-800">
                    <div className="text-xs font-bold">{r.content.compare_counter_option.label || "Option C"}: {r.content.compare_counter_option.title}</div>
                    {r.content.compare_counter_option.image_url && <img src={r.content.compare_counter_option.image_url} alt={r.content.compare_counter_option.name || r.content.compare_counter_option.title || "counter"} className="w-full h-36 object-cover rounded-lg border" />}
                    <label className="inline-block px-2 py-1 rounded bg-indigo-600 text-white text-[10px] font-bold cursor-pointer">آپلود عکس<input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadMedia(r.id, "s5_counter", e.target.files?.[0])} /></label>
                  </div>
                )}
              </div>
            ) : (
              r.content?.image_url && <img src={r.content.image_url} alt={r.title} className="max-h-60 rounded-xl border" />
            )}
            {showAudioAction && r.content?.audio_url && (
              <audio controls src={r.content.audio_url} className="w-full max-w-md h-9" />
            )}
            {expandedId === r.id && (
              <div dir="ltr" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-4 space-y-3 text-left text-xs text-slate-800 dark:text-slate-100">
                {r.content?.prompt_text && <div><div className="font-bold text-slate-500 mb-1">Prompt</div><div className="whitespace-pre-wrap">{r.content.prompt_text}</div></div>}
                {r.content?.passage_text && <div><div className="font-bold text-slate-500 mb-1">Passage</div><div className="whitespace-pre-wrap max-h-56 overflow-y-auto bg-white dark:bg-slate-900 p-2.5 rounded-lg border">{r.content.passage_text}</div></div>}
                {(r.content?.inline_cloze_text || r.content?.document_2) && <div><div className="font-bold text-slate-500 mb-1">Reply / Cloze Text</div><div className="whitespace-pre-wrap max-h-48 overflow-y-auto bg-white dark:bg-slate-900 p-2.5 rounded-lg border">{r.content.inline_cloze_text || r.content.document_2}</div></div>}
                {(r.content?.audio_script || r.content?.transcript) && <div><div className="font-bold text-slate-500 mb-1">Transcript / Script</div><div className="whitespace-pre-wrap max-h-56 overflow-y-auto bg-white dark:bg-slate-900 p-2.5 rounded-lg border">{r.content.audio_script || r.content.transcript}</div></div>}
                {r.content?.audio_url && <audio controls src={r.content.audio_url} className="w-full" />}
                {r.content?.video_url && <video controls src={r.content.video_url} className="w-full max-h-64 rounded-lg border" />}
                {Array.isArray(r.content?.email_bullets) && r.content.email_bullets.length > 0 && <div><div className="font-bold text-slate-500 mb-1">Email Bullets ({r.content.email_tone || ""})</div><ul className="list-disc pl-5 space-y-0.5">{r.content.email_bullets.map((b: any, i: number) => <li key={i}>{String(b)}</li>)}</ul></div>}
                {Array.isArray(r.content?.survey_options) && r.content.survey_options.length > 0 && <div><div className="font-bold text-slate-500 mb-1">Survey Options</div><ul className="list-disc pl-5 space-y-0.5">{r.content.survey_options.map((b: any, i: number) => <li key={i}>{typeof b === "string" ? b : JSON.stringify(b)}</li>)}</ul></div>}
                {Array.isArray(r.content?.mcq_items) && r.content.mcq_items.length > 0 && (
                  <div>
                    <div className="font-bold text-slate-500 mb-1">Questions ({r.content.mcq_items.length})</div>
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      {r.content.mcq_items.map((q: any, qi: number) => (
                        <div key={qi} className="bg-white dark:bg-slate-900 p-2.5 rounded-lg border space-y-1">
                          <div className="font-semibold">{qi + 1}. {q.prompt}</div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px]">
                            {(q.options || []).map((opt: any, oi: number) => {
                              const isAns = String(oi + 1) === String(q.correct_answer);
                              return <div key={oi} className={isAns ? "font-bold text-emerald-700 dark:text-emerald-400" : "text-slate-600 dark:text-slate-300"}>{oi + 1}) {opt}{isAns ? " ✓" : ""}</div>;
                            })}
                          </div>
                          {q.explanation_fa && <div dir="rtl" className="text-right text-[11px] text-sky-700 dark:text-sky-300">{q.explanation_fa}</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {r.content?.sample_answer && <div><div className="font-bold text-slate-500 mb-1">Sample Answer</div><div className="whitespace-pre-wrap max-h-48 overflow-y-auto bg-white dark:bg-slate-900 p-2.5 rounded-lg border">{r.content.sample_answer}</div></div>}
                {r.content?.explanation_fa && <div dir="rtl" className="text-right text-sky-700 dark:text-sky-300">{r.content.explanation_fa}</div>}
              </div>
            )}
            {r.content?.image_prompt && <div dir="ltr" className="text-xs bg-slate-50 dark:bg-slate-800 p-3 rounded-xl"><b>Image Prompt:</b> {r.content.image_prompt}</div>}
            {Array.isArray(r.content?.video_prompts) && r.content.video_prompts.length > 0 && (
              <div className="space-y-1">
                <button type="button" onClick={() => navigator.clipboard.writeText(r.content.video_prompts.join("\n\n"))} className="text-xs px-3 py-1 rounded-lg bg-purple-600 text-white font-bold">
                  کپی پرامپت‌های Google Flow
                </button>
                <div dir="ltr" className="text-xs bg-slate-50 dark:bg-slate-800 p-3 rounded-xl whitespace-pre-wrap">{r.content.video_prompts.join("\n\n")}</div>
              </div>
            )}
          </div>
          );
        })}

        {filteredRows.length === 0 && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            سوالی با این فیلترها در صف قرنطینه یافت نشد.
          </div>
        )}

        {totalQueuePages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3">
            <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
              نمایش {(safeQueuePage - 1) * QUEUE_PAGE_SIZE + 1} تا{" "}
              {Math.min(safeQueuePage * QUEUE_PAGE_SIZE, filteredRows.length)} از{" "}
              <span className="font-mono font-black text-slate-900 dark:text-white">{filteredRows.length}</span> مورد
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safeQueuePage <= 1}
                onClick={() => setQueuePage((p) => Math.max(1, p - 1))}
                className="px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                صفحه قبلی
              </button>
              <span className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-extrabold text-slate-800 dark:text-slate-100">
                صفحه <span className="font-mono">{safeQueuePage}</span> از <span className="font-mono">{totalQueuePages}</span>
              </span>
              <button
                type="button"
                disabled={safeQueuePage >= totalQueuePages}
                onClick={() => setQueuePage((p) => Math.min(totalQueuePages, p + 1))}
                className="px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                صفحه بعد
              </button>
            </div>
          </div>
        )}
      </div>
      )}
    </div>

    {audioModalRow && (
      <div
        className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        onClick={() => setAudioModalRow(null)}
      >
        <div
          dir="rtl"
          className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                تولید خودکار فایل صوتی (Edge TTS)
              </h3>
              <p dir="ltr" className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate max-w-sm">
                {audioModalRow.exam_type} · {audioModalRow.task_code} · {audioModalRow.title}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAudioModalRow(null)}
              className="px-2 py-1 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              انتخاب گوینده (Voice)
            </label>
            <select
              dir="ltr"
              value={audioModalVoice}
              onChange={(e) => setAudioModalVoice(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-en font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            >
              {getVoiceOptionsForRow(audioModalRow).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              متن گفتار (پیش‌نمایش / ویرایش اختیاری)
            </label>
            <textarea
              dir="ltr"
              rows={5}
              value={audioModalText}
              onChange={(e) => setAudioModalText(e.target.value)}
              placeholder="Spoken transcript text..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-en text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setAudioModalRow(null)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              disabled={audioGenBusyId === audioModalRow.id || !audioModalText.trim()}
              onClick={() =>
                handleAutoGenAudio(audioModalRow.id, {
                  voice: audioModalVoice,
                  textOverride: audioModalText.trim(),
                })
              }
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shadow-xs"
            >
              {audioGenBusyId === audioModalRow.id ? "در حال تولید صدا..." : "ساخت و ذخیره MP3"}
            </button>
          </div>
        </div>
      </div>
    )}

    {imgModalRow && (
      <div
        className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        onClick={() => setImgModalRow(null)}
      >
        <div
          dir="rtl"
          className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                تنظیم پرامپت و سبک بازتولید تصویر
              </h3>
              <p dir="ltr" className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate max-w-sm">
                {imgModalRow.task_code} · {imgModalRow.title}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setImgModalRow(null)}
              className="px-2 py-1 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              سبک خروجی (Style Mode)
            </label>
            <div className="grid grid-cols-4 gap-1.5" dir="ltr">
              {(
                [
                  { id: "auto", label: "Auto" },
                  { id: "cartoon", label: "Cartoon" },
                  { id: "photo", label: "Photo" },
                  { id: "chart_svg", label: "Chart SVG" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setImgModalStyle(opt.id)}
                  className={`px-2.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    imgModalStyle === opt.id
                      ? "bg-fuchsia-600 text-white border-fuchsia-600 shadow-xs"
                      : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {imgModalStyle === "chart_svg" && (
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                نوع نمودار (Chart Type)
              </label>
              <select
                dir="ltr"
                value={imgModalChartType}
                onChange={(e) =>
                  setImgModalChartType(
                    e.target.value as
                      | "auto"
                      | "bar_vertical"
                      | "bar_horizontal"
                      | "dot"
                      | "line"
                      | "pie"
                      | "table"
                  )
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-en font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-fuchsia-500/40"
              >
                <option value="auto">Auto (Smart Cue / Varied)</option>
                <option value="bar_vertical">Vertical Bar</option>
                <option value="bar_horizontal">Horizontal Bar</option>
                <option value="dot">Dot Plot</option>
                <option value="line">Line Graph</option>
                <option value="pie">Pie Chart</option>
                <option value="table">Table</option>
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              پرامپت سفارشی (اختیاری — انگلیسی)
            </label>
            <textarea
              dir="ltr"
              rows={4}
              value={imgModalPrompt}
              onChange={(e) => setImgModalPrompt(e.target.value)}
              placeholder="Describe the scene, photo, or chart data..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-en text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-fuchsia-500/40"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setImgModalRow(null)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              disabled={genBusyId === imgModalRow.id}
              onClick={() =>
                handleAutoGenMedia(imgModalRow.id, {
                  customPrompt: imgModalPrompt.trim() || undefined,
                  styleMode: imgModalStyle,
                  chartTypeOverride: imgModalStyle === "chart_svg" ? imgModalChartType : "auto",
                })
              }
              className="px-4 py-2 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shadow-xs"
            >
              {genBusyId === imgModalRow.id ? "در حال تولید..." : "بازتولید تصویر"}
            </button>
          </div>
        </div>
      </div>
    )}
    </AdminLayout>
  );
}
