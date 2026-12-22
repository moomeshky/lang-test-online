import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

async function requireAdmin(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { ok: false as const, status: 500, error: "Supabase env missing" };
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return { ok: false as const, status: 401, error: "Unauthorized" };
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data?.user) return { ok: false as const, status: 401, error: "Invalid token" };
  if (data.user.app_metadata?.role !== "admin") return { ok: false as const, status: 403, error: "Forbidden" };
  return { ok: true as const, sb };
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });

  const form = await req.formData();
  const file = form.get("file");
  const kind = String(form.get("kind") || "image");
  const qid = String(form.get("questionId") || "manual").replace(/[^a-zA-Z0-9_-]/g, "_");
  const slot = String(form.get("slot") || "").replace(/[^a-zA-Z0-9_-]/g, "_");

  if (!(file instanceof File)) {
    return NextResponse.json({ success: false, error: "No file provided" }, { status: 400 });
  }

  const folder = kind === "audio" ? "audio" : kind === "video" ? "video" : "images";
  const ext = (file.name.split(".").pop() || (kind === "audio" ? "mp3" : kind === "video" ? "mp4" : "jpg")).toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${folder}/${qid}${slot ? `_${slot}` : ""}_${Date.now()}.${ext}`;

  const buf = Buffer.from(await file.arrayBuffer());
  const { error } = await auth.sb.storage.from("exam-media").upload(path, buf, {
    contentType: file.type || "application/octet-stream",
    upsert: true,
  });
  if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });

  const { data } = auth.sb.storage.from("exam-media").getPublicUrl(path);
  return NextResponse.json({ success: true, url: `${data.publicUrl}?v=${Date.now()}`, path });
}
