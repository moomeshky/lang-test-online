import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { composeHybridR2BrochureSvg } from "@/lib/r2BrochureComposer";
import { syncCelpipS3ToS4 } from "@/lib/celpipQuestionOrdering";

const MODELS = ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.1-flash-lite"];
const CARTOON_RE = /cartoon|illustrat|watercolor|hand-drawn|ink line|sketch|drawing/i;
const CARTOON_PREFIX = "Simple naive hand-drawn 2D colored cartoon illustration, thin slightly uneven black ink pen outlines, flat bright marker fills, clean uncluttered light background: ";

const FEMALE_VOICES_SET = new Set([
  "en-US-AvaMultilingualNeural",
  "en-US-EmmaMultilingualNeural",
  "en-US-AriaNeural",
  "en-CA-ClaraNeural",
  "en-US-JennyNeural",
]);
const MALE_VOICES_SET = new Set([
  "en-US-AndrewMultilingualNeural",
  "en-US-BrianMultilingualNeural",
  "en-US-GuyNeural",
  "en-CA-LiamNeural",
  "en-US-ChristopherNeural",
]);

function getListeningSpeakerCastPhrase(taskCode: string, content: Record<string, any>): string {
  const tc = String(taskCode || "").toLowerCase();
  if (!["celpip_l1", "celpip_l2", "celpip_l3", "celpip_l5"].includes(tc)) return "";
  const sv = content?.speaker_voices;
  if (sv && typeof sv === "object") {
    const keys = tc === "celpip_l5" ? ["A", "B", "C"] : ["A", "B"];
    let f = 0;
    let m = 0;
    for (const k of keys) {
      const v = String(sv[k]?.voice || "");
      if (FEMALE_VOICES_SET.has(v)) f++;
      else if (MALE_VOICES_SET.has(v)) m++;
    }
    if (tc === "celpip_l5") {
      if (m === 2 && f === 1) return "two men and one woman";
      if (f === 2 && m === 1) return "two women and one man";
    } else {
      if (m === 1 && f === 1) return "one man and one woman";
      if (f === 2) return "two women";
      if (m === 2) return "two men";
    }
  }
  return tc === "celpip_l5" ? "three colleagues (two men and one woman)" : "one man and one woman";
}

async function genImageBytes(prompt: string): Promise<{ buf: Buffer; ct: string; ext: string }> {
  const cfAcc = process.env.CLOUDFLARE_ACCOUNT_ID;
  const cfTok = process.env.CLOUDFLARE_API_TOKEN;
  if (cfAcc && cfTok) {
    try {
      const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cfAcc}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cfTok}`, "Content-Type": "application/json" },
        signal: AbortSignal.timeout(45000),
        body: JSON.stringify({ prompt, steps: 4 }),
      });
      if (res.ok) {
        const j = await res.json();
        if (j?.result?.image) return { buf: Buffer.from(j.result.image, "base64"), ct: "image/png", ext: "png" };
      }
    } catch {}
  }
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt.slice(0, 450))}?width=800&height=600&nologo=true`;
  const r = await fetch(url, { signal: AbortSignal.timeout(45000) });
  if (!r.ok) throw new Error(`Image generation failed (HTTP ${r.status})`);
  return { buf: Buffer.from(await r.arrayBuffer()), ct: r.headers.get("content-type") || "image/jpeg", ext: "jpg" };
}

async function genR2Svg(row: any): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY");
  const c = row.content || {};
  const prompt = `Create a crisp, readable light-background vector SVG diagram (viewBox="0 0 1100 660", Arial/Helvetica, zero overlapping text) representing this CELPIP Reading Part 2 brochure/schedule verbatim:\nTitle: ${row.title}\nText:\n${c.passage_text || c.prompt_text || ""}\nReturn ONLY raw <svg ...>...</svg>.`;
  for (const m of MODELS) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(35000),
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 4096 } }),
      });
      if (!res.ok) continue;
      const txt = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      if (txt.includes("<svg") && txt.includes("</svg>")) {
        return '<?xml version="1.0" encoding="UTF-8"?>\n' + txt.slice(txt.indexOf("<svg"), txt.lastIndexOf("</svg>") + 6);
      }
    } catch {}
  }
  throw new Error("Could not generate valid R2 SVG");
}

export async function POST(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ ok: false, error: "Supabase env missing" }, { status: 500 });
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data: u } = await sb.auth.getUser(token);
  if (u?.user?.app_metadata?.role !== "admin") return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });

  const body = await req.json();
  const id = String(body.id || "").trim();
  const action = String(body.action || "generate_image").trim();
  if (!id) return NextResponse.json({ ok: false, error: "Missing id" }, { status: 400 });

  const { data: row, error: rErr } = await sb.from("exam_questions").select("*").eq("id", id).single();
  if (rErr || !row) return NextResponse.json({ ok: false, error: "Row not found" }, { status: 404 });

  const c: Record<string, any> = { ...(row.content || {}) };

  if (action === "save_edit") {
    const newTitle = body.title !== undefined ? String(body.title).trim() : row.title;
    if (body.prompt_text !== undefined) c.prompt_text = String(body.prompt_text);
    if (body.image_prompt !== undefined) c.image_prompt = String(body.image_prompt);
    if (body.script !== undefined) { c.audio_script = String(body.script); c.transcript = String(body.script); }
    const { error: uErr } = await sb.from("exam_questions").update({ title: newTitle, content: c }).eq("id", id);
    if (uErr) return NextResponse.json({ ok: false, error: uErr.message }, { status: 500 });
    if (String(row.task_code || "").toLowerCase() === "celpip_s3") {
      await syncCelpipS3ToS4(sb, id);
    }
    return NextResponse.json({ ok: true, title: newTitle, content: c });
  }

  try {
    const t = String(row.task_code || "").toLowerCase();
    if (t === "celpip_r2") {
      const svg = await composeHybridR2BrochureSvg(row);
      const sp = `images/${id}_r2_${Date.now()}.svg`;
      await sb.storage.from("exam-media").upload(sp, Buffer.from(svg, "utf8"), { contentType: "image/svg+xml", upsert: true });
      c.image_url = `${sb.storage.from("exam-media").getPublicUrl(sp).data.publicUrl}?v=${Date.now()}`;
    } else if (t === "celpip_s5") {
      const opts = Array.isArray(c.compare_options) ? [...c.compare_options] : [];
      for (let i = 0; i < opts.length; i++) {
        const o = opts[i] || {};
        const lbl = o.name || o.title || `Option ${i + 1}`;
        const rawIp = String(o.image_prompt || "");
        const base = (!rawIp || CARTOON_RE.test(rawIp)) ? `${lbl}, ${(o.specs || []).slice(0, 3).join(", ")}` : rawIp;
        const img = await genImageBytes(`Clean realistic daylight product photo, natural lighting, no text: ${base}`);
        const sp = `images/${id}_opt${i + 1}_${Date.now()}.${img.ext}`;
        await sb.storage.from("exam-media").upload(sp, img.buf, { contentType: img.ct, upsert: true });
        opts[i] = { ...o, image_url: `${sb.storage.from("exam-media").getPublicUrl(sp).data.publicUrl}?v=${Date.now()}` };
      }
      c.compare_options = opts;
      if (c.compare_counter_option) {
        const co = c.compare_counter_option;
        const lbl = co.name || co.title || "Option C";
        const rawCp = String(co.image_prompt || "");
        const base = (!rawCp || CARTOON_RE.test(rawCp)) ? `${lbl}, ${(co.specs || []).slice(0, 3).join(", ")}` : rawCp;
        const img = await genImageBytes(`Clean realistic daylight product photo, natural lighting, no text: ${base}`);
        const sp = `images/${id}_optC_${Date.now()}.${img.ext}`;
        await sb.storage.from("exam-media").upload(sp, img.buf, { contentType: img.ct, upsert: true });
        c.compare_counter_option = { ...co, image_url: `${sb.storage.from("exam-media").getPublicUrl(sp).data.publicUrl}?v=${Date.now()}` };
      }
    } else {
      const base = String(c.image_prompt || c.prompt_text || row.title || "");
      const castPhrase = getListeningSpeakerCastPhrase(t, c);
      const withCast = castPhrase
        ? `Realistic Canadian everyday daylight photograph depicting strictly ${castPhrase} having a natural conversation (never the wrong gender mix), no text overlays: ${row.title || ""} — ${base}`
        : base;
      const pr = ["celpip_s3", "celpip_s4", "celpip_s8"].includes(t) && !CARTOON_RE.test(withCast) ? CARTOON_PREFIX + withCast : withCast;
      const img = await genImageBytes(pr);
      const sp = `images/${id}_${Date.now()}.${img.ext}`;
      await sb.storage.from("exam-media").upload(sp, img.buf, { contentType: img.ct, upsert: true });
      c.image_url = `${sb.storage.from("exam-media").getPublicUrl(sp).data.publicUrl}?v=${Date.now()}`;
      if (castPhrase) c.image_prompt = pr;
    }
    await sb.from("exam_questions").update({ content: c }).eq("id", id);
    if (t === "celpip_s3") {
      await syncCelpipS3ToS4(sb, id);
    }
    return NextResponse.json({ ok: true, content: c });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "Failed" }, { status: 500 });
  }
}
