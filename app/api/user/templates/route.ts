import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase";
import { createClient } from "@supabase/supabase-js";

export interface CustomTemplateRecord {
  id: string;
  user_id?: string;
  exam: string;
  skill: string;
  task_id: string;
  title: string;
  template_text: string;
  level: string;
  created_at?: string;
  updated_at?: string;
}

function getAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const exam = searchParams.get("exam")?.toLowerCase();
    const taskId = searchParams.get("taskId");
    const authHeader = req.headers.get("authorization");
    const token = authHeader?.replace(/^Bearer\s+/i, "");

    let userId: string | null = searchParams.get("userId");

    if (token) {
      try {
        const client = getSupabaseServerClient(token);
        if (client) {
          const { data: { user } } = await client.auth.getUser(token);
          if (user) userId = user.id;
        }
      } catch {}
    }

    const admin = getAdminClient();
    if (!admin) {
      return NextResponse.json({ success: true, templates: [] });
    }

    let query = admin.from("user_custom_templates").select("*").order("created_at", { ascending: false });

    if (userId) {
      query = query.eq("user_id", userId);
    }
    if (exam) {
      query = query.eq("exam", exam);
    }
    if (taskId) {
      query = query.eq("task_id", taskId);
    }

    const { data, error } = await query;
    if (error) {
      // Table may not exist yet in live Supabase - return empty list gracefully
      console.warn("[user/templates API GET notice]:", error.message);
      return NextResponse.json({ success: true, templates: [] });
    }

    return NextResponse.json({ success: true, templates: data || [] });
  } catch (err: unknown) {
    console.error("[user/templates API GET] Error:", err);
    return NextResponse.json({ success: false, error: err instanceof Error ? err.message : "Error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, exam, skill = "writing", task_id, title, template_text, level = "custom" } = body;

    if (!exam || !task_id || !template_text) {
      return NextResponse.json(
        { success: false, error: "فیلدهای exam, task_id و template_text الزامی هستند." },
        { status: 400 }
      );
    }

    const authHeader = req.headers.get("authorization");
    const token = authHeader?.replace(/^Bearer\s+/i, "");
    let userId: string | null = body.user_id || null;

    if (token) {
      try {
        const client = getSupabaseServerClient(token);
        if (client) {
          const { data: { user } } = await client.auth.getUser(token);
          if (user) userId = user.id;
        }
      } catch {}
    }

    const admin = getAdminClient();
    if (!admin) {
      return NextResponse.json(
        { success: false, error: "پیکربندی Supabase یافت نشد." },
        { status: 500 }
      );
    }

    const templatePayload = {
      ...(id ? { id } : {}),
      user_id: userId,
      exam: String(exam).toLowerCase(),
      skill: String(skill).toLowerCase(),
      task_id: String(task_id),
      title: title?.trim() || "قالب اختصاصی من",
      template_text: template_text.trim(),
      level: level || "custom",
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await admin
      .from("user_custom_templates")
      .upsert(templatePayload)
      .select("*")
      .maybeSingle();

    if (error) {
      console.warn("[user/templates API POST error]:", error.message);
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      template: data || templatePayload,
    });
  } catch (err: unknown) {
    console.error("[user/templates API POST] Exception:", err);
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "خطا در ذخیره قالب" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ success: false, error: "شناسه قالب الزامی است." }, { status: 400 });
    }

    const admin = getAdminClient();
    if (!admin) {
      return NextResponse.json({ success: false, error: "پیکربندی دیتابیس یافت نشد." }, { status: 500 });
    }

    const { error } = await admin.from("user_custom_templates").delete().eq("id", id);
    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: "قالب با موفقیت حذف شد." });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "خطا در حذف قالب" },
      { status: 500 }
    );
  }
}

