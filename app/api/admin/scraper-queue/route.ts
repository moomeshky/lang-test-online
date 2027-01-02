import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseServerClient } from "@/lib/supabase";
import { verifyAdminRequest } from "@/lib/verifyAdminServer";
import {
  CRAWLER_DIR,
  isCrawlerAvailable,
  queryCrawlerQueue,
  getCrawlerRowByCanonicalId,
  getCrawlerRowsByCanonicalIds,
  mapCrawlerSection,
  mapCrawlerRowToExamQuestion,
  publishCrawlerMediaFile,
} from "@/lib/crawlerBridge";
function parseTagsJson(raw: string | null | undefined): string[] {
  if (!raw || typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

interface ScrapedSeedItem {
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

interface InlineEdits {
  title?: string;
  prompt_text?: string;
  task_code?: string;
  sample_answer?: string;
  explanation_fa?: string;
}

const DISCARDED_IDS_FILE = path.join(
  process.cwd(),
  "data",
  "discarded_scraped_ids.json"
);
const SEED_FILE = path.join(
  process.cwd(),
  "scripts",
  "scraper_agent",
  "output",
  "questions_seed.json"
);

function getAdminSupabaseClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) return getSupabaseServerClient();

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getDiscardedIds(): Set<string> {
  try {
    if (fs.existsSync(DISCARDED_IDS_FILE)) {
      const content = fs.readFileSync(DISCARDED_IDS_FILE, "utf-8");
      const list = JSON.parse(content);
      return new Set(Array.isArray(list) ? list : []);
    }
  } catch {
    // Ignore read error
  }
  return new Set();
}

function saveDiscardedIds(set: Set<string>) {
  try {
    const dir = path.dirname(DISCARDED_IDS_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(
      DISCARDED_IDS_FILE,
      JSON.stringify(Array.from(set), null, 2),
      "utf-8"
    );
  } catch (err) {
    console.error("Failed to save discarded IDs:", err);
  }
}

async function fetchPublishedQuestionIds(
  supabase: SupabaseClient | null
): Promise<Set<string>> {
  const publishedIds = new Set<string>();
  if (!supabase) return publishedIds;

  try {
    const { data: crawlerRows } = await supabase
      .from("exam_questions")
      .select("id")
      .like("id", "crawler_%")
      .limit(10000);
    if (Array.isArray(crawlerRows)) {
      crawlerRows.forEach((row) => {
        if (row?.id) publishedIds.add(String(row.id));
      });
    }

    const { data: otherRows } = await supabase
      .from("exam_questions")
      .select("id")
      .limit(2000);
    if (Array.isArray(otherRows)) {
      otherRows.forEach((row) => {
        if (row?.id) publishedIds.add(String(row.id));
      });
    }
  } catch (err) {
    console.warn("[scraper-queue] Could not fetch published IDs:", err);
  }

  return publishedIds;
}

export async function GET(req: NextRequest) {
  const authCheck = await verifyAdminRequest(req);
  if (authCheck.errorResponse) return authCheck.errorResponse;

  try {
    const { searchParams } = new URL(req.url);
    const examFilter = searchParams.get("exam");
    const skillFilter = searchParams.get("skill");
    const sectionFilter = searchParams.get("section");
    const mediaFilter = searchParams.get("media");
    const validityFilter = searchParams.get("validity");
    const search = searchParams.get("search");
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, parseInt(searchParams.get("pageSize") || "20", 10) || 20)
    );

    const discarded = getDiscardedIds();
    const supabase = getAdminSupabaseClient();
    const publishedIds = await fetchPublishedQuestionIds(supabase);

    // Primary Source: Local pteCrawler SQLite DB (D:\AntiGravProj\pteCrawler)
    if (isCrawlerAvailable()) {
      const excludedIds = new Set<string>([...discarded, ...publishedIds]);
      const queryResult = queryCrawlerQueue({
        exam: examFilter,
        skill: skillFilter,
        section: sectionFilter,
        media: mediaFilter,
        validity: validityFilter,
        search,
        page,
        pageSize,
        excludedIds,
      });

      return NextResponse.json({
        success: true,
        source: "pteCrawler",
        crawlerAvailable: true,
        crawlerDir: CRAWLER_DIR,
        totalStaged: queryResult.total,
        page: queryResult.page,
        pageSize: queryResult.pageSize,
        totalPages: queryResult.totalPages,
        statsByExam: queryResult.statsByExam,
        publishedCount: publishedIds.size,
        discardedCount: discarded.size,
        questions: queryResult.items,
      });
    }

    // Legacy Fallback: static JSON seed file (for Vercel / offline deployments without local SQLite)
    let allScraped: ScrapedSeedItem[] = [];
    if (fs.existsSync(SEED_FILE)) {
      const raw = fs.readFileSync(SEED_FILE, "utf-8");
      allScraped = JSON.parse(raw);
    }

    const staged = allScraped.filter((item) => {
      if (discarded.has(item.id)) return false;
      if (publishedIds.has(item.id)) return false;
      if (examFilter && examFilter !== "all" && item.exam !== examFilter)
        return false;
      if (skillFilter && skillFilter !== "all" && item.skill !== skillFilter)
        return false;
      if (search && search.trim()) {
        const q = search.toLowerCase();
        const match =
          item.title?.toLowerCase().includes(q) ||
          item.prompt_text?.toLowerCase().includes(q) ||
          item.task_id?.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    const totalPages = Math.max(1, Math.ceil(staged.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const paged = staged.slice((safePage - 1) * pageSize, safePage * pageSize);

    return NextResponse.json({
      success: true,
      source: "seed_json",
      crawlerAvailable: false,
      totalStaged: staged.length,
      page: safePage,
      pageSize,
      totalPages,
      statsByExam: {},
      questions: paged,
      discardedCount: discarded.size,
      publishedCount: publishedIds.size,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { success: false, error: msg, questions: [] },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const authCheck = await verifyAdminRequest(req);
  if (authCheck.errorResponse) return authCheck.errorResponse;

  try {
    const body = await req.json();
    const { action, id, ids, question, edits } = body as {
      action?: string;
      id?: string;
      ids?: string[];
      question?: ScrapedSeedItem;
      edits?: InlineEdits;
    };

    const discarded = getDiscardedIds();

    if (action === "discard") {
      if (id) discarded.add(String(id));
      if (Array.isArray(ids)) ids.forEach((i) => discarded.add(String(i)));
      saveDiscardedIds(discarded);
      return NextResponse.json({
        success: true,
        message: "سوال(ها) از صف بازبینی حذف شدند.",
      });
    }

    if (action === "approve" || action === "quarantine") {
      const targetStatus = action === "quarantine" ? "quarantined" : "published";
      const supabase = getAdminSupabaseClient();
      if (!supabase) {
        return NextResponse.json(
          {
            success: false,
            error: "پیکربندی Supabase در متغیرهای محیطی یافت نشد.",
          },
          { status: 500 }
        );
      }

      const requestedIds: string[] = [];
      if (Array.isArray(ids) && ids.length > 0) {
        ids.forEach((i) => i && requestedIds.push(String(i)));
      } else if (id) {
        requestedIds.push(String(id));
      } else if (question?.id) {
        requestedIds.push(String(question.id));
      }

      if (requestedIds.length === 0) {
        return NextResponse.json(
          { success: false, error: "شناسه سوال یا داده آن ارسال نشده است." },
          { status: 400 }
        );
      }

      const recordsToUpsert: Record<string, unknown>[] = [];
      const mediaTargets = new Set<string>();

      if (isCrawlerAvailable()) {
        const rowMap =
          requestedIds.length === 1
            ? (() => {
                const r = getCrawlerRowByCanonicalId(requestedIds[0]);
                const m = new Map<string, NonNullable<typeof r>>();
                if (r) m.set(requestedIds[0], r);
                return m;
              })()
            : getCrawlerRowsByCanonicalIds(requestedIds);

        for (const reqId of requestedIds) {
          const row = rowMap.get(reqId);
          if (row) {
            const tags = parseTagsJson(row.tags_json);
            const mappedMeta = mapCrawlerSection(
              row.exam_type,
              row.skill,
              row.section,
              tags,
              row.difficulty
            );
            const effTaskCode =
              (requestedIds.length === 1 && edits?.task_code) ||
              mappedMeta.task_code;

            let imageUrl: string | null = null;
            let audioUrl: string | null = null;

            if (row.image_path) {
              const imgRes = await publishCrawlerMediaFile(
                row.image_path,
                mappedMeta.exam_type,
                effTaskCode,
                supabase
              );
              imageUrl = imgRes.url;
              if (imgRes.storageTarget !== "none") {
                mediaTargets.add(imgRes.storageTarget);
              }
            }

            if (row.audio_path) {
              const audRes = await publishCrawlerMediaFile(
                row.audio_path,
                mappedMeta.exam_type,
                effTaskCode,
                supabase
              );
              audioUrl = audRes.url;
              if (audRes.storageTarget !== "none") {
                mediaTargets.add(audRes.storageTarget);
              }
            }

            const canonical = mapCrawlerRowToExamQuestion(
              row,
              { imageUrl, audioUrl },
              {
                status: targetStatus,
                ...(requestedIds.length === 1 ? edits : undefined),
              }
            );
            recordsToUpsert.push(canonical as unknown as Record<string, unknown>);
          }
        }
      }

      // Legacy seed fallback if not found in SQLite
      if (recordsToUpsert.length === 0 && question) {
        const examTypeMap: Record<string, string> = {
          celpip: "celpip",
          "pte-core": "pte",
          pte: "pte",
          "tcf-canada": "tcf",
          tcf: "tcf",
          "tef-canada": "tef",
          tef: "tef",
        };
        const mappedExam = examTypeMap[question.exam] || question.exam;
        recordsToUpsert.push({
          id: question.id,
          exam_type: mappedExam,
          skill: question.skill,
          task_code: edits?.task_code || question.task_id || "general",
          task_title: edits?.title || question.title || "Scraped Question",
          question_number: question.id,
          title: edits?.title || question.title,
          difficulty: question.metadata?.difficulty
            ? question.metadata.difficulty.charAt(0).toUpperCase() +
              question.metadata.difficulty.slice(1)
            : "Medium",
          is_prediction: mappedExam === "pte" ? false : question.metadata?.frequency === "high",
          status: targetStatus,
          content: {
            prompt_text: edits?.prompt_text ?? question.prompt_text,
            passage_text: question.passage || "",
            sample_answer: edits?.sample_answer ?? (question.sample_answer || ""),
            explanation_fa: edits?.explanation_fa || undefined,
          },
          prep_seconds: question.prep_time_seconds || 30,
          duration_seconds: question.response_time_seconds || 60,
        });
      }

      if (recordsToUpsert.length === 0) {
        return NextResponse.json(
          {
            success: false,
            error: "هیچ سوال معتبری در مخزن کراولر برای شناسه‌های ارسالی پیدا نشد.",
          },
          { status: 404 }
        );
      }

      const { data: upsertedData, error: upsertErr } = await supabase
        .from("exam_questions")
        .upsert(recordsToUpsert, { onConflict: "id" })
        .select("id");

      if (upsertErr) {
        return NextResponse.json(
          {
            success: false,
            error: `خطا در ذخیره در Supabase: ${upsertErr.message}`,
            code: upsertErr.code,
          },
          { status: 500 }
        );
      }

      const savedCount = Array.isArray(upsertedData)
        ? upsertedData.length
        : recordsToUpsert.length;

      return NextResponse.json({
        success: true,
        status: targetStatus,
        savedCount,
        mediaTargets: Array.from(mediaTargets),
        message:
          targetStatus === "quarantined"
            ? `${savedCount} سوال با موفقیت به بخش قرنطینه منتقل شد.`
            : `${savedCount} سوال با موفقیت تایید و در بانک سوالات منتشر شد.`,
        record: recordsToUpsert[0],
      });
    }

    return NextResponse.json(
      { success: false, error: "Unknown action" },
      { status: 400 }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
