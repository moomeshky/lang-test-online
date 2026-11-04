import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getSupabaseServerClient } from "@/lib/supabase";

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

const DISCARDED_IDS_FILE = path.join(process.cwd(), "data", "discarded_scraped_ids.json");
const SEED_FILE = path.join(process.cwd(), "scripts", "scraper_agent", "output", "questions_seed.json");

function getDiscardedIds(): Set<string> {
  try {
    if (fs.existsSync(DISCARDED_IDS_FILE)) {
      const content = fs.readFileSync(DISCARDED_IDS_FILE, "utf-8");
      const list = JSON.parse(content);
      return new Set(Array.isArray(list) ? list : []);
    }
  } catch {
    // Ignore error
  }
  return new Set();
}

function saveDiscardedIds(set: Set<string>) {
  try {
    const dir = path.dirname(DISCARDED_IDS_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(DISCARDED_IDS_FILE, JSON.stringify(Array.from(set), null, 2), "utf-8");
  } catch (err) {
    console.error("Failed to save discarded IDs:", err);
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const examFilter = searchParams.get("exam");
    const skillFilter = searchParams.get("skill");

    let allScraped: ScrapedSeedItem[] = [];
    if (fs.existsSync(SEED_FILE)) {
      const raw = fs.readFileSync(SEED_FILE, "utf-8");
      allScraped = JSON.parse(raw);
    }

    const discarded = getDiscardedIds();

    // Also get existing question IDs from Supabase to filter out already published ones
    const publishedIds = new Set<string>();
    const supabase = getSupabaseServerClient();
    if (supabase) {
      const { data } = await supabase.from("exam_questions").select("id");
      if (data) {
        data.forEach((row) => publishedIds.add(row.id));
      }
    }

    // Filter staged items
    const staged = allScraped.filter((item) => {
      if (discarded.has(item.id)) return false;
      if (publishedIds.has(item.id)) return false;
      if (examFilter && examFilter !== "all" && item.exam !== examFilter) return false;
      if (skillFilter && skillFilter !== "all" && item.skill !== skillFilter) return false;
      return true;
    });

    return NextResponse.json({
      success: true,
      totalStaged: staged.length,
      questions: staged,
      discardedCount: discarded.size,
      publishedCount: publishedIds.size,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: msg, questions: [] }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, id, ids, question } = body;

    const discarded = getDiscardedIds();

    if (action === "discard") {
      if (id) discarded.add(id);
      if (Array.isArray(ids)) ids.forEach((i) => discarded.add(i));
      saveDiscardedIds(discarded);
      return NextResponse.json({ success: true, message: "Item(s) discarded from review queue" });
    }

    if (action === "approve") {
      if (!question) {
        return NextResponse.json({ success: false, error: "Question payload missing" }, { status: 400 });
      }

      // Format for exam_questions table
      const examTypeMap: Record<string, string> = {
        celpip: "celpip",
        "pte-core": "pte",
        pte: "pte",
        "tcf-canada": "tcf",
        tcf: "tcf",
        "tef-canada": "tef",
        tef: "tef",
      };

      const qRecord = {
        id: question.id,
        exam_type: examTypeMap[question.exam] || question.exam,
        skill: question.skill,
        task_code: question.task_id || "general",
        task_title: question.title || "Scraped Question",
        question_number: question.id,
        title: question.title,
        difficulty: (question.metadata?.difficulty ? question.metadata.difficulty.charAt(0).toUpperCase() + question.metadata.difficulty.slice(1) : "Medium"),
        is_prediction: question.metadata?.frequency === "high",
        content: {
          prompt_text: question.prompt_text,
          passage_text: question.passage || "",
          sample_answer: question.sample_answer || "",
        },
        prep_seconds: question.prep_time_seconds || 30,
        duration_seconds: question.response_time_seconds || 60,
      };

      const supabase = getSupabaseServerClient();
      if (supabase) {
        await supabase.from("exam_questions").upsert(qRecord);
      }

      return NextResponse.json({
        success: true,
        message: "Question published successfully",
        record: qRecord,
      });
    }

    return NextResponse.json({ success: false, error: "Unknown action" }, { status: 400 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

