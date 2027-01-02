import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { composeHybridR2BrochureSvg } from "@/lib/r2BrochureComposer";
import { composeDiChartSvg, hasDiChartIntent, type DiChartTypeOverride } from "@/lib/diChartComposer";
import { syncCelpipS3ToS4 } from "@/lib/celpipQuestionOrdering";

type StyleMode = "auto" | "cartoon" | "photo" | "chart_svg";

const CARTOON_RE = /cartoon|illustrat|watercolor|hand-drawn|ink line|sketch|drawing/i;
const CARTOON_PREFIX =
  "Simple naive hand-drawn 2D colored cartoon illustration, thin slightly uneven black ink pen outlines, flat bright marker fills, clean uncluttered light background: ";
const PHOTO_PREFIX =
  "Clean realistic Canadian everyday daylight photograph, natural lighting, sharp focus, strictly no text overlays or watermarks: ";

const MIN_RASTER_BYTES = 10_000;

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

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

function assertValidRasterBuffer(buf: Buffer, provider: string) {
  if (!buf || buf.length < MIN_RASTER_BYTES) {
    throw new Error(
      `${provider} returned an invalid or undersized image (${buf?.length ?? 0} bytes < ${MIN_RASTER_BYTES})`
    );
  }
  const isPng =
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isWebp =
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP";
  if (!isPng && !isJpeg && !isWebp) {
    throw new Error(`${provider} returned non-image payload (unexpected magic bytes)`);
  }
}

function assertValidSvg(svg: string, label: string) {
  const trimmed = String(svg || "").trim();
  if (trimmed.length < 200 || !trimmed.includes("<svg") || !trimmed.includes("</svg>")) {
    throw new Error(`${label} produced invalid or empty SVG payload`);
  }
}

function sanitizePollinationsPrompt(raw: string): string {
  return String(raw || "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 450);
}

async function genImageBytes(prompt: string): Promise<{ buf: Buffer; ct: string; ext: string }> {
  const cfAcc = process.env.CLOUDFLARE_ACCOUNT_ID;
  const cfTok = process.env.CLOUDFLARE_API_TOKEN;
  const providerErrors: string[] = [];

  if (cfAcc && cfTok) {
    const cfUrl = `https://api.cloudflare.com/client/v4/accounts/${cfAcc}/ai/run/@cf/black-forest-labs/flux-1-schnell`;
    for (let attempt = 0; attempt <= 2; attempt++) {
      try {
        const res = await fetch(cfUrl, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${cfTok}`,
            "Content-Type": "application/json",
          },
          signal: AbortSignal.timeout(45000),
          body: JSON.stringify({
            prompt,
            steps: 4,
            width: 1024,
            height: 768,
          }),
        });
        if (res.ok) {
          const j = await res.json();
          if (j?.result?.image) {
            const buf = Buffer.from(j.result.image, "base64");
            assertValidRasterBuffer(buf, "Cloudflare flux-1-schnell");
            return { buf, ct: "image/png", ext: "png" };
          }
          const msg = `Cloudflare flux-1-schnell attempt ${attempt + 1}: missing result.image`;
          console.warn("[studio-gen-media]", msg);
          providerErrors.push(msg);
          break;
        }
        const errBody = await res.text().catch(() => "");
        const msg = `Cloudflare flux-1-schnell HTTP ${res.status} (attempt ${attempt + 1}): ${errBody.slice(0, 160)}`;
        console.warn("[studio-gen-media]", msg);
        providerErrors.push(msg);
        if ((res.status === 429 || res.status >= 500) && attempt < 2) {
          await sleep(1500 * (attempt + 1));
          continue;
        }
        break;
      } catch (err) {
        const msg = `Cloudflare flux-1-schnell network/error (attempt ${attempt + 1}): ${err instanceof Error ? err.message : String(err)}`;
        console.warn("[studio-gen-media]", msg);
        providerErrors.push(msg);
        if (attempt < 2) {
          await sleep(1500 * (attempt + 1));
          continue;
        }
      }
    }
  }

  const sanitized = sanitizePollinationsPrompt(prompt);
  const pollUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(sanitized)}?width=1024&height=768&nologo=true`;
  for (let attempt = 0; attempt <= 2; attempt++) {
    try {
      const r = await fetch(pollUrl, { signal: AbortSignal.timeout(45000) });
      if (r.ok) {
        const buf = Buffer.from(await r.arrayBuffer());
        assertValidRasterBuffer(buf, "Pollinations");
        const ct = (r.headers.get("content-type") || "image/jpeg").split(";")[0].trim();
        const ext = ct.includes("png") ? "png" : ct.includes("webp") ? "webp" : "jpg";
        return { buf, ct, ext };
      }
      const msg = `Pollinations HTTP ${r.status} (attempt ${attempt + 1})`;
      console.warn("[studio-gen-media]", msg);
      providerErrors.push(msg);
      if ((r.status === 429 || r.status >= 500) && attempt < 2) {
        await sleep(1500 * (attempt + 1));
        continue;
      }
      break;
    } catch (err) {
      const msg = `Pollinations network/error (attempt ${attempt + 1}): ${err instanceof Error ? err.message : String(err)}`;
      console.warn("[studio-gen-media]", msg);
      providerErrors.push(msg);
      if (attempt < 2) {
        await sleep(1500 * (attempt + 1));
        continue;
      }
    }
  }

  throw new Error(`Image generation failed: ${providerErrors.join(" | ") || "all providers failed"}`);
}

function normalizeStyleMode(raw: unknown): StyleMode {
  const s = String(raw || "auto").trim().toLowerCase();
  if (s === "cartoon" || s === "photo" || s === "chart_svg") return s;
  return "auto";
}

function normalizeChartTypeOverride(raw: unknown): DiChartTypeOverride {
  const s = String(raw || "auto").trim().toLowerCase();
  if (
    s === "bar_vertical" ||
    s === "bar_horizontal" ||
    s === "dot" ||
    s === "line" ||
    s === "pie" ||
    s === "table"
  ) {
    return s;
  }
  return "auto";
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
  const customPrompt = typeof body.customPrompt === "string" ? body.customPrompt.trim() : "";
  const styleMode = normalizeStyleMode(body.styleMode);
  const chartTypeOverride = normalizeChartTypeOverride(body.chartTypeOverride);
  if (!id) return NextResponse.json({ ok: false, error: "Missing id" }, { status: 400 });

  const { data: row, error: rErr } = await sb.from("exam_questions").select("*").eq("id", id).single();
  if (rErr || !row) return NextResponse.json({ ok: false, error: "Row not found" }, { status: 404 });

  const c: Record<string, any> = { ...(row.content || {}) };

  if (action === "save_edit") {
    const newTitle = body.title !== undefined ? String(body.title).trim() : row.title;
    if (body.prompt_text !== undefined) c.prompt_text = String(body.prompt_text);
    if (body.image_prompt !== undefined) c.image_prompt = String(body.image_prompt);
    if (body.script !== undefined) {
      c.audio_script = String(body.script);
      c.transcript = String(body.script);
    }
    const { error: uErr } = await sb.from("exam_questions").update({ title: newTitle, content: c }).eq("id", id);
    if (uErr) return NextResponse.json({ ok: false, error: uErr.message }, { status: 500 });
    if (String(row.task_code || "").toLowerCase() === "celpip_s3") {
      await syncCelpipS3ToS4(sb, id);
    }
    try { revalidatePath("/practice", "layout"); } catch {}
    return NextResponse.json({ ok: true, title: newTitle, content: c });
  }

  try {
    const t = String(row.task_code || "").toLowerCase();
    const isDiTask = t === "di" || t === "describe_image";

    if (t === "celpip_r2" && styleMode === "auto") {
      const svg = await composeHybridR2BrochureSvg(row);
      assertValidSvg(svg, "CELPIP R2 Brochure SVG");
      const sp = `images/${id}_r2_${Date.now()}.svg`;
      const { error: upErr } = await sb.storage
        .from("exam-media")
        .upload(sp, Buffer.from(svg, "utf8"), { contentType: "image/svg+xml", upsert: true });
      if (upErr) throw new Error(`Storage upload failed: ${upErr.message}`);
      c.image_url = `${sb.storage.from("exam-media").getPublicUrl(sp).data.publicUrl}?v=${Date.now()}`;
    } else if (
      styleMode === "chart_svg" ||
      (styleMode === "auto" && isDiTask && hasDiChartIntent(row, customPrompt))
    ) {
      const { svg, chartType } = await composeDiChartSvg(
        row,
        customPrompt || undefined,
        chartTypeOverride
      );
      assertValidSvg(svg, `PTE Core DI ${chartType} SVG`);
      const sp = `images/${id}_di_${Date.now()}.svg`;
      const { error: upErr } = await sb.storage
        .from("exam-media")
        .upload(sp, Buffer.from(svg, "utf8"), { contentType: "image/svg+xml", upsert: true });
      if (upErr) throw new Error(`Storage upload failed: ${upErr.message}`);
      c.image_url = `${sb.storage.from("exam-media").getPublicUrl(sp).data.publicUrl}?v=${Date.now()}`;
      if (customPrompt) c.image_prompt = customPrompt;
    } else if (t === "celpip_s5" && !customPrompt && styleMode === "auto") {
      const opts = Array.isArray(c.compare_options) ? [...c.compare_options] : [];
      for (let i = 0; i < opts.length; i++) {
        const o = opts[i] || {};
        const lbl = o.name || o.title || `Option ${i + 1}`;
        const rawIp = String(o.image_prompt || "");
        const base =
          !rawIp || CARTOON_RE.test(rawIp)
            ? `${lbl}, ${(o.specs || []).slice(0, 3).join(", ")}`
            : rawIp;
        const img = await genImageBytes(
          `Clean realistic daylight product photo, natural lighting, no text: ${base}`
        );
        const sp = `images/${id}_opt${i + 1}_${Date.now()}.${img.ext}`;
        const { error: upErr } = await sb.storage
          .from("exam-media")
          .upload(sp, img.buf, { contentType: img.ct, upsert: true });
        if (upErr) throw new Error(`Storage upload failed: ${upErr.message}`);
        opts[i] = {
          ...o,
          image_url: `${sb.storage.from("exam-media").getPublicUrl(sp).data.publicUrl}?v=${Date.now()}`,
        };
      }
      c.compare_options = opts;
      if (c.compare_counter_option) {
        const co = c.compare_counter_option;
        const lbl = co.name || co.title || "Option C";
        const rawCp = String(co.image_prompt || "");
        const base =
          !rawCp || CARTOON_RE.test(rawCp)
            ? `${lbl}, ${(co.specs || []).slice(0, 3).join(", ")}`
            : rawCp;
        const img = await genImageBytes(
          `Clean realistic daylight product photo, natural lighting, no text: ${base}`
        );
        const sp = `images/${id}_optC_${Date.now()}.${img.ext}`;
        const { error: upErr } = await sb.storage
          .from("exam-media")
          .upload(sp, img.buf, { contentType: img.ct, upsert: true });
        if (upErr) throw new Error(`Storage upload failed: ${upErr.message}`);
        c.compare_counter_option = {
          ...co,
          image_url: `${sb.storage.from("exam-media").getPublicUrl(sp).data.publicUrl}?v=${Date.now()}`,
        };
      }
    } else {
      const base = customPrompt || String(c.image_prompt || c.prompt_text || row.title || "");
      const castPhrase = customPrompt ? "" : getListeningSpeakerCastPhrase(t, c);
      const withCast = castPhrase
        ? `Realistic Canadian everyday daylight photograph depicting strictly ${castPhrase} having a natural conversation (never the wrong gender mix), no text overlays: ${row.title || ""} — ${base}`
        : base;

      let finalPrompt = withCast;
      if (styleMode === "cartoon") {
        finalPrompt = CARTOON_RE.test(withCast) ? withCast : CARTOON_PREFIX + withCast;
      } else if (styleMode === "photo") {
        const stripped = withCast.replace(CARTOON_PREFIX, "").trim();
        finalPrompt = /^clean realistic/i.test(stripped) ? stripped : PHOTO_PREFIX + stripped;
      } else {
        // auto
        finalPrompt =
          ["celpip_s3", "celpip_s4", "celpip_s8"].includes(t) && !CARTOON_RE.test(withCast)
            ? CARTOON_PREFIX + withCast
            : withCast;
      }

      const img = await genImageBytes(finalPrompt);
      const sp = `images/${id}_${Date.now()}.${img.ext}`;
      const { error: upErr } = await sb.storage
        .from("exam-media")
        .upload(sp, img.buf, { contentType: img.ct, upsert: true });
      if (upErr) throw new Error(`Storage upload failed: ${upErr.message}`);
      c.image_url = `${sb.storage.from("exam-media").getPublicUrl(sp).data.publicUrl}?v=${Date.now()}`;
      if (customPrompt || castPhrase) c.image_prompt = finalPrompt;
    }

    await sb.from("exam_questions").update({ content: c }).eq("id", id);
    if (t === "celpip_s3") {
      await syncCelpipS3ToS4(sb, id);
    }
    try { revalidatePath("/practice", "layout"); } catch {}
    return NextResponse.json({ ok: true, content: c });
  } catch (e) {
    console.error("[studio-gen-media] Failed for row", id, e);
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Failed" },
      { status: 500 }
    );
  }
}
