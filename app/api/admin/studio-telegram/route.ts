import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

async function requireAdmin(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { errorResponse: NextResponse.json({ success: false, error: "SUPABASE_SERVICE_ROLE_KEY missing" }, { status: 500 }) };
  const token = (req.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) return { errorResponse: NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 }) };
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return { errorResponse: NextResponse.json({ success: false, error: "Invalid token" }, { status: 401 }) };
  if (data.user.app_metadata?.role !== "admin") return { errorResponse: NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 }) };
  return { token };
}

function normChannel(raw: string): string | null {
  const c = raw.trim().replace(/^https?:\/\/(www\.)?(t\.me|telegram\.me)\/(s\/)?/i, "").replace(/^@+/, "").split(/[/?#]/)[0]?.trim() || "";
  return /^[A-Za-z0-9_]{3,64}$/.test(c) ? c : null;
}

async function fetchChannelText(channel: string, pages: number): Promise<string[]> {
  const seen = new Set<string>();
  const posts: string[] = [];
  let before: number | null = null;
  for (let p = 0; p < pages; p++) {
    const res = await fetch(`https://t.me/s/${encodeURIComponent(channel)}${before ? `?before=${before}` : ""}`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Telegram fetch failed (${res.status})`);
    const html = await res.text();
    const blocks = html.split(/<div[^>]*class="[^"]*tgme_widget_message\b[^"]*"[^>]*>/i).slice(1);
    if (!blocks.length) break;
    let minId = Infinity;
    for (const b of blocks) {
      const postId = b.match(/data-post="([^"]+)"/i)?.[1] || "";
      const numId = Number(postId.split("/").pop());
      if (!Number.isFinite(numId) || numId <= 0) continue;
      if (numId < minId) minId = numId;
      const rawTxt = b.match(/<div[^>]*class="[^"]*tgme_widget_message_text\b[^"]*"[^>]*>([\s\S]*?)<\/div>/i)?.[1] || "";
      const txt = rawTxt.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
      if (txt.length >= 25 && !seen.has(postId)) {
        seen.add(postId);
        posts.push(`[${postId}] ${txt.slice(0, 1200)}`);
      }
    }
    if (!Number.isFinite(minId) || (before !== null && minId >= before)) break;
    before = minId;
  }
  return posts;
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if ("errorResponse" in auth) return auth.errorResponse;
    const body = await req.json();
    const channel = normChannel(String(body?.channel || ""));
    if (!channel) return NextResponse.json({ success: false, error: "آدرس یا یوزرنیم کانال تلگرام نامعتبر است." }, { status: 400 });
    const examOverride = body?.examOverride === "pte" ? "pte" : "celpip";
    const pages = Math.max(1, Math.min(5, Math.floor(Number(body?.pages) || 1)));

    const posts = await fetchChannelText(channel, pages);
    if (!posts.length) return NextResponse.json({ success: true, rows: [], warnings: ["هیچ پست عمومی پیدا نشد (شاید کانال خصوصی است)."] });

    const origin = req.nextUrl.origin;
    const genRes = await fetch(`${origin}/api/admin/studio-generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token}` },
      body: JSON.stringify({
        text: `Telegram channel @${channel} posts:\n\n${posts.slice(0, 35).join("\n---\n")}`,
        examOverride,
      }),
    });
    const genJson = await genRes.json();
    if (!genRes.ok || !genJson?.success) {
      return NextResponse.json({ success: false, error: genJson?.error || "خطا در تولید سوالات" }, { status: 500 });
    }
    return NextResponse.json({ success: true, scannedPosts: posts.length, rows: genJson.rows || [], warnings: genJson.warnings || [] });
  } catch (e: unknown) {
    return NextResponse.json({ success: false, error: e instanceof Error ? e.message : "Unknown error" }, { status: 500 });
  }
}
