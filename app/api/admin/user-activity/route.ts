import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

async function requireAdmin(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return { ok: false as const, status: 500, error: "Supabase env missing" };
  }

  const token = (req.headers.get("authorization") || "")
    .replace(/^Bearer\s+/i, "")
    .trim();
  if (!token) {
    return { ok: false as const, status: 401, error: "Unauthorized" };
  }

  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data?.user) {
    return { ok: false as const, status: 401, error: "Invalid token" };
  }
  if (data.user.app_metadata?.role !== "admin") {
    return { ok: false as const, status: 403, error: "Forbidden" };
  }

  return { ok: true as const, sb };
}

function normalizeExamTag(raw: unknown): string {
  const val = String(raw || "").trim().toLowerCase();
  if (val === "pte" || val === "pte-core" || val === "pte_core") return "pte_core";
  if (val === "celpip" || val === "celpip-general" || val === "celpip_general") return "celpip";
  if (val === "tcf" || val === "tcf-canada" || val === "tcf_canada") return "tcf_canada";
  if (val === "tef" || val === "tef-canada" || val === "tef_canada") return "tef_canada";
  return val || "unknown";
}

function normalizeAllowedExams(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const item of raw) {
    const val = String(item || "").trim().toLowerCase();
    if (!val) continue;
    if (val === "pte-core" || val === "pte_core" || val === "pte") seen.add("pte");
    else if (val === "celpip" || val === "celpip-general" || val === "celpip_general") seen.add("celpip");
    else if (val === "tcf" || val === "tcf-canada" || val === "tcf_canada") seen.add("tcf");
    else seen.add(val);
  }
  return Array.from(seen);
}

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { sb } = auth;
  const warnings: string[] = [];

  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const sevenDaysAgoIso = sevenDaysAgo.toISOString();
  const sevenDaysAgoMs = sevenDaysAgo.getTime();
  const todayUtc = now.toISOString().slice(0, 10);
  const monthStartUtc = `${todayUtc.slice(0, 7)}-01`;

  // 1. Load auth.users via admin API (paginated safely)
  const allUsers: any[] = [];
  try {
    const perPage = 1000;
    for (let page = 1; page <= 20; page++) {
      const { data, error } = await sb.auth.admin.listUsers({ page, perPage });
      if (error) {
        warnings.push(`auth.users: ${error.message}`);
        break;
      }
      const batch = data?.users || [];
      allUsers.push(...batch);
      if (batch.length < perPage) break;
    }
  } catch (err: any) {
    warnings.push(`auth.users: ${err?.message || "failed to list users"}`);
  }

  const userEmailMap = new Map<string, string>();
  for (const u of allUsers) {
    if (u?.id) {
      userEmailMap.set(u.id, u.email || "(بدون ایمیل)");
    }
  }

  // Sort newest registered first and take latest 30
  const sortedUsers = [...allUsers].sort((a, b) => {
    const ta = a?.created_at ? new Date(a.created_at).getTime() : 0;
    const tb = b?.created_at ? new Date(b.created_at).getTime() : 0;
    return tb - ta;
  });
  const latest30Users = sortedUsers.slice(0, 30);
  const latest30Ids = latest30Users.map((u) => u.id).filter(Boolean) as string[];

  // 2. Query public.practice_submissions (gracefully handle missing table/columns)
  let totalSubmissions = 0;
  let submissions7d = 0;
  const activeSubmitters7d = new Set<string>();
  const submissionCountByUser = new Map<string, number>();
  let recentActivity: Array<{
    id: string;
    user_id: string | null;
    email: string;
    exam_type: string;
    skill: string;
    task_code: string;
    score: number | null;
    benchmark_level: string | null;
    created_at: string | null;
  }> = [];

  try {
    const [totalRes, last7dRes, recentRes] = await Promise.all([
      sb.from("practice_submissions").select("id", { count: "exact", head: true }),
      sb
        .from("practice_submissions")
        .select("id", { count: "exact", head: true })
        .gte("created_at", sevenDaysAgoIso),
      sb
        .from("practice_submissions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(25),
    ]);

    if (totalRes.error) {
      warnings.push(`practice_submissions(count): ${totalRes.error.message}`);
    } else if (typeof totalRes.count === "number") {
      totalSubmissions = totalRes.count;
    }

    if (last7dRes.error) {
      warnings.push(`practice_submissions(7d): ${last7dRes.error.message}`);
    } else if (typeof last7dRes.count === "number") {
      submissions7d = last7dRes.count;
    }

    if (recentRes.error) {
      warnings.push(`practice_submissions(recent): ${recentRes.error.message}`);
    } else if (Array.isArray(recentRes.data)) {
      recentActivity = recentRes.data.map((row: any) => {
        const uid = typeof row.user_id === "string" ? row.user_id : null;
        const rawScore = row.overall_score ?? row.score ?? null;
        const numericScore =
          typeof rawScore === "number" && Number.isFinite(rawScore)
            ? rawScore
            : rawScore !== null && !Number.isNaN(Number(rawScore))
              ? Number(rawScore)
              : null;

        return {
          id: String(row.id || ""),
          user_id: uid,
          email: (uid && userEmailMap.get(uid)) || row.user_email || "(کاربر حذف‌شده/ناشناس)",
          exam_type: normalizeExamTag(row.exam ?? row.exam_type),
          skill: String(row.skill || "").toLowerCase(),
          task_code: String(row.task_id ?? row.task_code ?? "").trim(),
          score: numericScore,
          benchmark_level: row.benchmark_level ? String(row.benchmark_level) : null,
          created_at: row.created_at ? String(row.created_at) : null,
        };
      });
    }

    // Active submitters in last 7 days
    const { data: activeSubRows } = await sb
      .from("practice_submissions")
      .select("user_id")
      .gte("created_at", sevenDaysAgoIso)
      .limit(5000);

    if (Array.isArray(activeSubRows)) {
      for (const row of activeSubRows) {
        if (row?.user_id) activeSubmitters7d.add(String(row.user_id));
      }
    }

    // Per-user submission counts for latest 30 users
    if (latest30Ids.length > 0) {
      const { data: userSubRows } = await sb
        .from("practice_submissions")
        .select("user_id")
        .in("user_id", latest30Ids)
        .limit(10000);

      if (Array.isArray(userSubRows)) {
        for (const row of userSubRows) {
          if (!row?.user_id) continue;
          const uid = String(row.user_id);
          submissionCountByUser.set(uid, (submissionCountByUser.get(uid) || 0) + 1);
        }
      }
    }
  } catch (err: any) {
    warnings.push(`practice_submissions: ${err?.message || "query failed"}`);
  }

  // 3. Query public.user_usage_quotas for latest 30 users (today + current UTC month)
  const aiQuotaByUser = new Map<string, { today: number; month: number }>();
  if (latest30Ids.length > 0) {
    try {
      const { data: quotaRows, error: quotaErr } = await sb
        .from("user_usage_quotas")
        .select("user_id, current_date, ai_evaluations_count")
        .in("user_id", latest30Ids)
        .gte("current_date", monthStartUtc)
        .limit(5000);

      if (quotaErr) {
        warnings.push(`user_usage_quotas: ${quotaErr.message}`);
      } else if (Array.isArray(quotaRows)) {
        for (const row of quotaRows) {
          const uid = row?.user_id ? String(row.user_id) : "";
          if (!uid) continue;
          const count = Number(row.ai_evaluations_count || 0) || 0;
          const dateStr = String(row.current_date || "").slice(0, 10);
          const cur = aiQuotaByUser.get(uid) || { today: 0, month: 0 };
          cur.month += count;
          if (dateStr === todayUtc) {
            cur.today += count;
          }
          aiQuotaByUser.set(uid, cur);
        }
      }
    } catch (err: any) {
      warnings.push(`user_usage_quotas: ${err?.message || "query failed"}`);
    }
  }

  // 4. Compute active users in last 7 days (signed in OR submitted practice in last 7d)
  let activeUsers7d = 0;
  for (const u of allUsers) {
    const lastSignInMs = u?.last_sign_in_at ? new Date(u.last_sign_in_at).getTime() : 0;
    if (lastSignInMs >= sevenDaysAgoMs || (u?.id && activeSubmitters7d.has(u.id))) {
      activeUsers7d++;
    }
  }

  const recentUsers = latest30Users.map((u) => {
    const appMeta = (u?.app_metadata || {}) as Record<string, any>;
    const isAdmin = appMeta.role === "admin";
    const rawTier = isAdmin
      ? "admin"
      : String(appMeta.plan_tier || "free").trim().toLowerCase();
    const quota = aiQuotaByUser.get(u.id) || { today: 0, month: 0 };

    return {
      id: String(u.id || ""),
      email: String(u.email || "(بدون ایمیل)"),
      plan_tier: rawTier,
      allowed_exams: normalizeAllowedExams(appMeta.allowed_exams),
      email_confirmed_at: u.email_confirmed_at ? String(u.email_confirmed_at) : null,
      last_sign_in_at: u.last_sign_in_at ? String(u.last_sign_in_at) : null,
      created_at: u.created_at ? String(u.created_at) : null,
      submission_count: submissionCountByUser.get(u.id) || 0,
      ai_quota_today: quota.today,
      ai_quota_month: quota.month,
    };
  });

  return NextResponse.json(
    {
      ok: true,
      kpis: {
        totalUsers: allUsers.length,
        activeUsers7d,
        totalSubmissions,
        submissions7d,
      },
      recentUsers,
      recentActivity,
      warnings,
      generatedAt: now.toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
