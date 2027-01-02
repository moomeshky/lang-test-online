import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  assembleMockFromPool,
  MOCK_BLUEPRINTS_BY_EXAM,
  type AssembledMockSlot,
  type MockExamKey,
  type MockTestManifest,
} from "@/lib/mockEngine";

export function getServiceSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function fetchPublishedExamPool(
  sb: SupabaseClient,
  examType: MockExamKey
) {
  const pool: Array<{
    id: string;
    task_code: string;
    skill: string;
    title: string;
    is_prediction: boolean;
    content: Record<string, any>;
  }> = [];

  for (let from = 0; from < 6000; from += 1000) {
    const { data, error } = await sb
      .from("exam_questions")
      .select("id, task_code, skill, title, is_prediction, content")
      .eq("exam_type", examType)
      .or("status.is.null,status.eq.published")
      .order("id", { ascending: true })
      .range(from, from + 999);

    if (error || !data || data.length === 0) break;
    for (const r of data as any[]) {
      pool.push({
        id: String(r.id),
        task_code: String(r.task_code || "").toLowerCase(),
        skill: String(r.skill || "").toLowerCase(),
        title: String(r.title || ""),
        is_prediction: Boolean(r.is_prediction),
        content: (r.content && typeof r.content === "object" ? r.content : {}) as Record<string, any>,
      });
    }
    if (data.length < 1000) break;
  }

  return pool;
}

/**
 * Loads published mocks from `public.mock_tests`.
 * If the table does not exist yet or has 0 published rows for this exam,
 * deterministically assembles up to 3 zero-repeat mocks from published `exam_questions`
 * (prioritizing Core P + valid media) so the mock catalog & runner work out of the box.
 */
export async function loadPublishedMocksForExam(
  sb: SupabaseClient,
  examType: MockExamKey
): Promise<MockTestManifest[]> {
  try {
    const { data, error } = await sb
      .from("mock_tests")
      .select("*")
      .eq("exam_type", examType)
      .eq("status", "published")
      .order("mock_index", { ascending: true });

    if (!error && Array.isArray(data) && data.length > 0) {
      return data.map((row: any) => ({
        id: String(row.id),
        exam_type: row.exam_type as MockExamKey,
        mock_index: Number(row.mock_index || 1),
        title: String(row.title || ""),
        difficulty: (row.difficulty || "medium") as MockTestManifest["difficulty"],
        is_free: Boolean(row.is_free) || Number(row.mock_index) === 1,
        status: "published",
        duration_minutes: Number(row.duration_minutes || MOCK_BLUEPRINTS_BY_EXAM[examType].durationMinutes),
        total_items: Number(row.total_items || (Array.isArray(row.items) ? row.items.length : 65)),
        items: Array.isArray(row.items) ? (row.items as AssembledMockSlot[]) : [],
        metadata: { ...(row.metadata || {}), source: "db" },
        created_at: row.created_at,
        updated_at: row.updated_at,
      }));
    }
  } catch {
    // Table may not be migrated yet — fall back to deterministic zero-repeat assembly
  }

  const blueprint = MOCK_BLUEPRINTS_BY_EXAM[examType];
  const pool = await fetchPublishedExamPool(sb, examType);
  if (pool.length === 0) return [];

  const usedIds = new Set<string>();
  const manifests: MockTestManifest[] = [];
  const difficulties: Array<MockTestManifest["difficulty"]> = ["medium", "hard", "standard"];

  for (let i = 1; i <= 3; i++) {
    const assembled = assembleMockFromPool({
      examType,
      pool,
      excludeIds: usedIds,
      prioritizeCoreP: true,
      seedOffset: i - 1,
    });
    if (assembled.items.length < Math.min(10, blueprint.totalItems)) break;
    for (const slot of assembled.items) usedIds.add(slot.questionId);

    manifests.push({
      id: `${examType}_mock_${i}`,
      exam_type: examType,
      mock_index: i,
      title: `${blueprint.examLabel} Full Mock Test ${i}`,
      difficulty: difficulties[(i - 1) % difficulties.length],
      is_free: i === 1,
      status: "published",
      duration_minutes: blueprint.durationMinutes,
      total_items: assembled.items.length,
      items: assembled.items,
      metadata: {
        prioritize_core_p: true,
        warnings: assembled.warnings,
        source: "auto_seeded",
      },
    });
  }

  return manifests;
}

export async function loadMockManifestById(
  sb: SupabaseClient,
  examType: MockExamKey,
  mockId: string
): Promise<MockTestManifest | null> {
  // 1. Direct DB lookup first (allows admins to preview drafts too if needed)
  try {
    const { data, error } = await sb
      .from("mock_tests")
      .select("*")
      .eq("id", mockId)
      .maybeSingle();

    if (!error && data) {
      return {
        id: String(data.id),
        exam_type: data.exam_type as MockExamKey,
        mock_index: Number(data.mock_index || 1),
        title: String(data.title || ""),
        difficulty: (data.difficulty || "medium") as MockTestManifest["difficulty"],
        is_free: Boolean(data.is_free) || Number(data.mock_index) === 1,
        status: (data.status || "published") as MockTestManifest["status"],
        duration_minutes: Number(data.duration_minutes || MOCK_BLUEPRINTS_BY_EXAM[examType].durationMinutes),
        total_items: Number(data.total_items || (Array.isArray(data.items) ? data.items.length : 65)),
        items: Array.isArray(data.items) ? (data.items as AssembledMockSlot[]) : [],
        metadata: { ...(data.metadata || {}), source: "db" },
        created_at: data.created_at,
        updated_at: data.updated_at,
      };
    }
  } catch {
    // ignore if table not migrated yet
  }

  // 2. Fallback to deterministic auto-seeded manifests
  const all = await loadPublishedMocksForExam(sb, examType);
  return all.find((m) => m.id === mockId) || null;
}

export async function hydrateQuestionsByIds(
  sb: SupabaseClient,
  questionIds: string[]
): Promise<Record<string, any>> {
  const map: Record<string, any> = {};
  const unique = Array.from(new Set(questionIds.filter(Boolean)));
  for (let i = 0; i < unique.length; i += 80) {
    const chunk = unique.slice(i, i + 80);
    const { data } = await sb
      .from("exam_questions")
      .select("*")
      .in("id", chunk);
    if (Array.isArray(data)) {
      for (const row of data) {
        map[String(row.id)] = row;
      }
    }
  }
  return map;
}
