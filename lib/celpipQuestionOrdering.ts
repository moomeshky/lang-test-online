import type { SupabaseClient } from "@supabase/supabase-js";
import { validateCelpipRowForPublish } from "@/lib/celpipPublishGate";

export const OFFICIAL_S4_PROMPT =
  "In this picture, what do you think will most probably happen next?";

export function parseNumericQuestionNumber(v: unknown): number | null {
  const s = String(v ?? "").replace(/^#+/, "").trim();
  if (!/^\d{1,6}$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function isOfficialRow(row: {
  id?: string | null;
  content?: Record<string, any> | null;
}): boolean {
  const id = String(row.id || "").trim();
  const src = String(row.content?.source_type || "").toLowerCase().trim();
  if (src === "official") return true;
  if (/^mock_/i.test(id)) return true;
  if (/^crawler_.*_s(?:0[1-9]|1[0-4])_[ab]$/i.test(id)) return true;
  return false;
}

function isValidHttpsUrl(v: unknown): boolean {
  const s = String(v || "").trim();
  return s.startsWith("https://") && !s.includes(" ") && s.length >= 12;
}

function stripUrlQuery(v: unknown): string {
  return String(v || "").trim().split("?")[0];
}

/**
 * Computes the next available question_number (max + 1) for a task_code.
 * Always starts >= 29 for CELPIP tasks that have official mock rows occupying 1-28.
 */
export async function getNextQuestionNumber(
  sb: SupabaseClient,
  taskCode: string
): Promise<number> {
  const { data: rows } = await sb
    .from("exam_questions")
    .select("id, question_number, content")
    .eq("task_code", taskCode);

  let maxNum = 0;
  let hasOfficial = false;
  for (const r of rows || []) {
    if (isOfficialRow(r)) hasOfficial = true;
    const n = parseNumericQuestionNumber(r.question_number);
    if (n !== null && n > maxNum) maxNum = n;
  }
  const baseFloor = hasOfficial || taskCode.toLowerCase().startsWith("celpip_") ? 28 : 0;
  return Math.max(baseFloor, maxNum) + 1;
}

/**
 * Shifts all OTHER non-official rows in `taskCode` with numeric question_number >= targetNum
 * up by +1 in descending order (to avoid unique-key conflicts), then sets `id` to `targetNum`.
 * Enforces targetNum >= 29 for non-official rows when official mock rows occupy 1-28.
 */
export async function shiftAndSetQuestionNumber(
  sb: SupabaseClient,
  params: {
    id: string;
    taskCode: string;
    targetNum: number;
    syncPair?: boolean;
  }
): Promise<{
  ok: boolean;
  questionNumber?: number;
  shiftedCount?: number;
  error?: string;
}> {
  const { id, taskCode, targetNum, syncPair = true } = params;
  if (!Number.isInteger(targetNum) || targetNum <= 0) {
    return { ok: false, error: "question_number must be a positive integer." };
  }

  const { data: rows, error } = await sb
    .from("exam_questions")
    .select("id, question_number, content")
    .eq("task_code", taskCode);

  if (error) return { ok: false, error: error.message };

  const list = rows || [];
  const targetRow = list.find((r) => r.id === id);
  const hasOfficial = list.some((r) => isOfficialRow(r));

  if (targetRow && isOfficialRow(targetRow)) {
    return { ok: false, error: "Cannot renumber official mock rows (1-28)." };
  }
  if ((hasOfficial || taskCode.toLowerCase().startsWith("celpip_")) && targetNum < 29) {
    return {
      ok: false,
      error: "Non-official rows must use question_number >= 29 (1-28 are reserved for official mocks).",
    };
  }

  // Find all other non-official rows with numeric question_number >= targetNum
  const toShift = list
    .filter((r) => r.id !== id && !isOfficialRow(r))
    .map((r) => ({ id: r.id, num: parseNumericQuestionNumber(r.question_number) }))
    .filter((x): x is { id: string; num: number } => x.num !== null && x.num >= targetNum)
    .sort((a, b) => b.num - a.num); // Descending order to avoid collisions

  for (const item of toShift) {
    const { error: shiftErr } = await sb
      .from("exam_questions")
      .update({ question_number: String(item.num + 1) })
      .eq("id", item.id);
    if (shiftErr) return { ok: false, error: shiftErr.message };
  }

  if (targetRow) {
    const { error: setErr } = await sb
      .from("exam_questions")
      .update({ question_number: String(targetNum) })
      .eq("id", id);
    if (setErr) return { ok: false, error: setErr.message };
  }

  // If part of an S3/S4 pair, apply the exact same renumbering/shift to the sibling task
  const tcLower = taskCode.toLowerCase();
  if (syncPair && (tcLower === "celpip_s3" || tcLower === "celpip_s4") && targetRow) {
    const siblingTask = tcLower === "celpip_s3" ? "celpip_s4" : "celpip_s3";
    const c = (targetRow.content || {}) as Record<string, any>;
    const pairId = String(c.pair_id || c.shared_pair_id || "").trim();
    const imgBase = stripUrlQuery(c.image_url);

    const { data: sibRows } = await sb
      .from("exam_questions")
      .select("id, question_number, content")
      .eq("task_code", siblingTask);

    const sibling = (sibRows || []).find((r) => {
      if (isOfficialRow(r)) return false;
      const sc = (r.content || {}) as Record<string, any>;
      const sp = String(sc.pair_id || sc.shared_pair_id || "").trim();
      if (pairId && sp && sp === pairId) return true;
      if (imgBase && stripUrlQuery(sc.image_url) === imgBase) return true;
      return false;
    });

    if (sibling) {
      await shiftAndSetQuestionNumber(sb, {
        id: sibling.id,
        taskCode: siblingTask,
        targetNum,
        syncPair: false,
      });
    }
  }

  return { ok: true, questionNumber: targetNum, shiftedCount: toShift.length };
}

/**
 * Automatically creates or updates the paired non-official celpip_s4 row whenever
 * a non-official celpip_s3 row is published or updated with a valid image_url.
 */
export async function syncCelpipS3ToS4(
  sb: SupabaseClient,
  s3RowId: string
): Promise<{
  synced: boolean;
  action?: "created" | "updated";
  s4Id?: string;
  status?: string;
  reason?: string;
}> {
  const { data: s3Row, error: s3Err } = await sb
    .from("exam_questions")
    .select("*")
    .eq("id", s3RowId)
    .single();

  if (s3Err || !s3Row) return { synced: false, reason: "S3 row not found" };
  if (String(s3Row.task_code || "").toLowerCase() !== "celpip_s3") {
    return { synced: false, reason: "Not celpip_s3" };
  }
  if (isOfficialRow(s3Row)) {
    return { synced: false, reason: "Official S3 row skipped" };
  }

  const s3Content = { ...((s3Row.content || {}) as Record<string, any>) };
  if (!isValidHttpsUrl(s3Content.image_url)) {
    return { synced: false, reason: "S3 missing valid https image_url" };
  }

  const pairId =
    String(s3Content.pair_id || s3Content.shared_pair_id || "").trim() ||
    `pair_${s3RowId}`;

  // Persist pair_id back onto S3 if it wasn't set yet
  if (s3Content.pair_id !== pairId || s3Content.shared_pair_id !== pairId) {
    s3Content.pair_id = pairId;
    s3Content.shared_pair_id = pairId;
    await sb.from("exam_questions").update({ content: s3Content }).eq("id", s3RowId);
  }

  // Locate existing paired non-official S4 row by pair_id/shared_pair_id or matching image_url
  const { data: s4Candidates } = await sb
    .from("exam_questions")
    .select("*")
    .eq("task_code", "celpip_s4");

  const s3ImgBase = stripUrlQuery(s3Content.image_url);
  const existingS4 = (s4Candidates || []).find((r) => {
    if (isOfficialRow(r)) return false;
    const rc = (r.content || {}) as Record<string, any>;
    const rp = String(rc.pair_id || rc.shared_pair_id || "").trim();
    if (rp && rp === pairId) return true;
    if (s3ImgBase && stripUrlQuery(rc.image_url) === s3ImgBase) return true;
    return false;
  });

  const existingS4Content = { ...((existingS4?.content || {}) as Record<string, any>) };
  const s4Prompt =
    typeof existingS4Content.prompt_text === "string" &&
    existingS4Content.prompt_text.trim().length >= 30
      ? existingS4Content.prompt_text.trim()
      : OFFICIAL_S4_PROMPT;

  const syncedS4Content: Record<string, any> = {
    ...existingS4Content,
    prompt_text: s4Prompt,
    image_url: s3Content.image_url,
    image_prompt: s3Content.image_prompt ?? existingS4Content.image_prompt,
    pair_id: pairId,
    shared_pair_id: pairId,
    source_type: s3Content.source_type || existingS4Content.source_type || "original",
  };
  if (s3Content.topic !== undefined) syncedS4Content.topic = s3Content.topic;
  if (s3Content.topic_category !== undefined) {
    syncedS4Content.topic_category = s3Content.topic_category;
  }
  if (s3Content.difficulty_tier !== undefined) {
    syncedS4Content.difficulty_tier = s3Content.difficulty_tier;
  }

  const s3Num = parseNumericQuestionNumber(s3Row.question_number);
  const qa = validateCelpipRowForPublish({
    exam_type: "celpip",
    task_code: "celpip_s4",
    title: s3Row.title,
    content: syncedS4Content,
  });

  const targetStatus =
    s3Row.status === "published" && qa.ok
      ? "published"
      : existingS4?.status || "quarantined";
  const targetTier = targetStatus === "published" ? "Standard" : existingS4?.curation_tier || "Standard";

  if (existingS4) {
    const patch: Record<string, any> = {
      title: s3Row.title,
      difficulty: s3Row.difficulty || existingS4.difficulty || "Medium",
      status: targetStatus,
      curation_tier: targetTier,
      content: syncedS4Content,
    };
    const { error: updErr } = await sb
      .from("exam_questions")
      .update(patch)
      .eq("id", existingS4.id);
    if (updErr) return { synced: false, reason: updErr.message };

    const existingS4Num = parseNumericQuestionNumber(existingS4.question_number);
    if (s3Num !== null && s3Num >= 29 && existingS4Num !== s3Num) {
      await shiftAndSetQuestionNumber(sb, {
        id: existingS4.id,
        taskCode: "celpip_s4",
        targetNum: s3Num,
        syncPair: false,
      });
    }
    return { synced: true, action: "updated", s4Id: existingS4.id, status: targetStatus };
  }

  // Create new paired S4 row
  const suffix = s3RowId.replace(/^(?:orig|studio|pair|gen)_?(?:celpip_)?(?:s3_)?/i, "").slice(0, 20);
  const newS4Id = `pair_s4_${suffix || Date.now().toString(36)}`;
  const targetS4Num =
    s3Num !== null && s3Num >= 29
      ? s3Num
      : await getNextQuestionNumber(sb, "celpip_s4");

  const insertRow = {
    id: newS4Id,
    exam_type: "celpip",
    skill: "speaking",
    task_code: "celpip_s4",
    task_title: "Speaking Task 4: Making Predictions",
    title: s3Row.title,
    difficulty: s3Row.difficulty || "Medium",
    question_number: String(targetS4Num),
    is_prediction: Boolean(s3Row.is_prediction),
    status: targetStatus,
    curation_tier: targetTier,
    prep_seconds: 30,
    duration_seconds: 60,
    content: syncedS4Content,
  };

  // If inserting at a specific S3 number that already exists in S4, shift S4 rows first
  if (s3Num !== null && s3Num >= 29) {
    await shiftAndSetQuestionNumber(sb, {
      id: newS4Id,
      taskCode: "celpip_s4",
      targetNum: s3Num,
      syncPair: false,
    });
  }

  const { error: insErr } = await sb.from("exam_questions").insert(insertRow);
  if (insErr) return { synced: false, reason: insErr.message };

  return { synced: true, action: "created", s4Id: newS4Id, status: targetStatus };
}
