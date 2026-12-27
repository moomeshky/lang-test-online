import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { syncCelpipS3ToS4 } from "@/lib/celpipQuestionOrdering";

export async function POST(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ ok: false, error: "Supabase env missing" }, { status: 500 });

  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data: userData } = await sb.auth.getUser(token);
  if (userData?.user?.app_metadata?.role !== "admin") {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }

  const form = await req.formData();
  const id = String(form.get("id") || "").trim();
  const field = String(form.get("field") || "image_url").trim();
  const file = form.get("file");
  if (!id || !(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "Missing id or file" }, { status: 400 });
  }

  const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
  const folder = field === "audio_url" ? "audio" : field === "video_url" ? "videos" : "images";
  const storagePath = `${folder}/${id}_${field}_${Date.now()}.${ext}`;
  const buf = Buffer.from(await file.arrayBuffer());

  const { error: upErr } = await sb.storage.from("exam-media").upload(storagePath, buf, {
    contentType: file.type || "application/octet-stream",
    upsert: true,
  });
  if (upErr) return NextResponse.json({ ok: false, error: upErr.message }, { status: 500 });

  const publicUrl = `${sb.storage.from("exam-media").getPublicUrl(storagePath).data.publicUrl}?v=${Date.now()}`;
  const { data: row, error: rErr } = await sb.from("exam_questions").select("task_code, content").eq("id", id).single();
  if (rErr) return NextResponse.json({ ok: false, error: rErr.message }, { status: 404 });

  const c: Record<string, any> = { ...(row.content || {}) };
  if (field === "s5_opt_0" || field === "s5_opt_1") {
    const idx = field === "s5_opt_0" ? 0 : 1;
    const opts = Array.isArray(c.compare_options) ? [...c.compare_options] : [{}, {}];
    opts[idx] = { ...(opts[idx] || {}), image_url: publicUrl };
    c.compare_options = opts;
  } else if (field === "s5_counter") {
    c.compare_counter_option = { ...(c.compare_counter_option || {}), image_url: publicUrl };
  } else {
    c[field] = publicUrl;
    if (field === "video_url") delete c.image_url;
  }

  const { error: uErr } = await sb.from("exam_questions").update({ content: c }).eq("id", id);
  if (uErr) return NextResponse.json({ ok: false, error: uErr.message }, { status: 500 });

  if (String(row.task_code || "").toLowerCase() === "celpip_s3" && field === "image_url") {
    await syncCelpipS3ToS4(sb, id);
  }

  return NextResponse.json({ ok: true, url: publicUrl, field, content: c });
}
