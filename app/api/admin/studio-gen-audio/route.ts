import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { EdgeTTS } from "@andresaya/edge-tts";

const MIN_MP3_BYTES = 2_000;

const EXAM_VOICES: Record<"celpip" | "pte" | "tcf", string[]> = {
  celpip: [
    "en-CA-ClaraNeural",
    "en-CA-LiamNeural",
    "en-US-AriaNeural",
    "en-US-GuyNeural",
  ],
  pte: [
    "en-AU-WilliamNeural",
    "en-AU-NatashaNeural",
    "en-GB-SoniaNeural",
    "en-GB-RyanNeural",
    "en-US-AriaNeural",
    "en-CA-ClaraNeural",
  ],
  tcf: [
    "fr-CA-SylvieNeural",
    "fr-CA-JeanNeural",
    "fr-FR-DeniseNeural",
    "fr-FR-HenriNeural",
  ],
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeExamBucket(examType?: string | null, taskCode?: string | null): "celpip" | "pte" | "tcf" {
  const e = String(examType || "").trim().toLowerCase();
  const t = String(taskCode || "").trim().toLowerCase();
  if (e.includes("tcf") || t.startsWith("tcf_")) return "tcf";
  if (e.includes("pte") || ["rs", "rts", "asq", "sst", "mcm_l", "fib_l", "mcs_l", "smw", "hiw", "wfd"].includes(t)) {
    return "pte";
  }
  return "celpip";
}

function cleanSpokenText(raw: string): string {
  return String(raw || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\uFEFF]/g, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function resolveSpokenText(content: Record<string, any>, textOverride?: string): string {
  const candidates = [
    textOverride,
    content?.audio_script,
    content?.transcript,
    content?.listening_script,
    content?.passage_text,
    content?.prompt_text,
    content?.prompt,
  ];
  for (const cand of candidates) {
    if (typeof cand === "string") {
      const cleaned = cleanSpokenText(cand);
      if (cleaned.length >= 2) return cleaned;
    }
  }
  return "";
}

async function synthesizeEdgeMp3(
  text: string,
  primaryVoice: string,
  fallbackVoices: string[]
): Promise<{ buf: Buffer; voice: string }> {
  const voiceQueue = Array.from(new Set([primaryVoice, ...fallbackVoices].filter(Boolean)));
  const errors: string[] = [];

  for (const voice of voiceQueue) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const tts = new EdgeTTS();
        const result = await tts.generate(text, voice, { rate: "+0%" });
        const buf = Buffer.from(result.audio);
        if (buf.length >= MIN_MP3_BYTES) {
          return { buf, voice };
        }
        const msg = `${voice} attempt ${attempt + 1}: undersized audio (${buf.length} bytes < ${MIN_MP3_BYTES})`;
        console.warn("[studio-gen-audio]", msg);
        errors.push(msg);
      } catch (err) {
        const msg = `${voice} attempt ${attempt + 1}: ${err instanceof Error ? err.message : String(err)}`;
        console.warn("[studio-gen-audio]", msg);
        errors.push(msg);
      }
      if (attempt === 0) {
        await sleep(1200);
      }
    }
  }

  throw new Error(`TTS synthesis failed across all voices: ${errors.slice(0, 4).join(" | ")}`);
}

export async function POST(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return NextResponse.json({ ok: false, error: "Supabase env missing" }, { status: 500 });
  }

  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data: userData } = await sb.auth.getUser(token);
  if (userData?.user?.app_metadata?.role !== "admin") {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const id = String(body?.id || "").trim();
    const requestedVoice = typeof body?.voice === "string" ? body.voice.trim() : "";
    const textOverride = typeof body?.textOverride === "string" ? body.textOverride : undefined;

    if (!id) {
      return NextResponse.json({ ok: false, error: "Missing question id" }, { status: 400 });
    }

    const { data: row, error: rErr } = await sb
      .from("exam_questions")
      .select("id, exam_type, task_code, title, content")
      .eq("id", id)
      .single();

    if (rErr || !row) {
      return NextResponse.json({ ok: false, error: rErr?.message || "Row not found" }, { status: 404 });
    }

    const c: Record<string, any> = { ...(row.content || {}) };
    const spokenText = resolveSpokenText(c, textOverride);
    if (!spokenText) {
      return NextResponse.json(
        {
          ok: false,
          error: "متن قابل خواندن (audio_script / transcript / prompt_text) برای این سوال یافت نشد.",
        },
        { status: 400 }
      );
    }

    const examBucket = normalizeExamBucket(row.exam_type, row.task_code);
    const examVoiceList = EXAM_VOICES[examBucket];
    const primaryVoice = requestedVoice || examVoiceList[0];

    const { buf, voice: usedVoice } = await synthesizeEdgeMp3(
      spokenText,
      primaryVoice,
      examVoiceList
    );

    const ts = Date.now();
    const storagePath = `audio/${id}_${ts}.mp3`;
    const { error: upErr } = await sb.storage
      .from("exam-media")
      .upload(storagePath, buf, {
        contentType: "audio/mpeg",
        upsert: true,
      });

    if (upErr) {
      return NextResponse.json(
        { ok: false, error: `Storage upload failed: ${upErr.message}` },
        { status: 500 }
      );
    }

    const audioUrl = `${sb.storage.from("exam-media").getPublicUrl(storagePath).data.publicUrl}?v=${ts}`;
    c.audio_url = audioUrl;
    if (textOverride && cleanSpokenText(textOverride)) {
      c.audio_script = spokenText;
      if (!c.transcript) c.transcript = spokenText;
    } else if (!c.audio_script) {
      c.audio_script = spokenText;
    }

    const { error: uErr } = await sb
      .from("exam_questions")
      .update({ content: c })
      .eq("id", id);

    if (uErr) {
      return NextResponse.json(
        { ok: false, error: `DB update failed: ${uErr.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      audioUrl,
      voice: usedVoice,
      bytes: buf.length,
      content: c,
    });
  } catch (err) {
    console.error("[studio-gen-audio] Error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Audio generation failed" },
      { status: 500 }
    );
  }
}
