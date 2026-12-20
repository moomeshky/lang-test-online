import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { canonicalExamKey, type Difficulty, type ExamKey, type SkillKey } from "@/lib/questionsRepo";

const IMAGE_TASKS = new Set(["celpip_s3", "celpip_s4", "celpip_s5", "celpip_s8", "celpip_r2", "describe_image", "di"]);
const BUCKET = "exam-media";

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
  return { supabase };
}

function inferSkill(code: string, fallback?: string): SkillKey {
  const c = code.toLowerCase();
  if (c.startsWith("celpip_s") || ["ra", "rs", "di", "describe_image", "rts", "asq"].includes(c)) return "speaking";
  if (c.startsWith("celpip_w") || ["swt", "we", "write_email", "summarize_written_text"].includes(c)) return "writing";
  if (c.startsWith("celpip_r") || ["fib_rw", "fib_r", "mcm_r", "mcs_r", "ro"].includes(c)) return "reading";
  if (c.startsWith("celpip_l") || ["sst", "mcm_l", "fib_l", "mcs_l", "smw", "hiw", "wfd"].includes(c)) return "listening";
  const f = String(fallback || "").toLowerCase();
  return f === "speaking" || f === "writing" || f === "reading" || f === "listening" ? f : "writing";
}

function makeId(prefix: string, seed: string) {
  return `${prefix}_${crypto.createHash("sha256").update(seed.toLowerCase()).digest("hex").slice(0, 12)}`;
}

async function generateCloudflareImage(prompt: string): Promise<Buffer | null> {
  const acc = process.env.CLOUDFLARE_ACCOUNT_ID;
  const tok = process.env.CLOUDFLARE_API_TOKEN;
  if (!acc || !tok) return null;
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${acc}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
    method: "POST",
    headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: prompt.slice(0, 1000), steps: 4 }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const b64 = data?.result?.image;
  return b64 ? Buffer.from(b64, "base64") : null;
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if ("errorResponse" in auth) return auth.errorResponse;
    const { supabase } = auth;
    const body = await req.json();
    const text = String(body?.text || "").trim();
    const imageBase64 = String(body?.imageBase64 || "").trim();
    const imageMime = String(body?.imageMime || "image/png").trim();
    const examOverride = String(body?.examOverride || "auto").toLowerCase();
    const taskOverride = String(body?.taskOverride || "").trim().toLowerCase();

    if (!text && !imageBase64) return NextResponse.json({ success: false, error: "متن یا اسکرین‌شات الزامی است." }, { status: 400 });
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return NextResponse.json({ success: false, error: "GEMINI_API_KEY missing" }, { status: 500 });

    const sys = [
      "You are an official CELPIP & PTE Core exam question studio engine.",
      "Input may be Persian or English student recall text (1-2 lines OR mentioning MULTIPLE tasks) and/or a screenshot.",
      examOverride !== "auto" ? `FORCE exam_type="${examOverride}".` : "Auto-detect exam_type (celpip or pte).",
      taskOverride ? `FORCE task_code="${taskOverride}".` : "Auto-detect ALL distinct exam tasks mentioned and return ONE draft object per task.",
      "STRICT OFFICIAL RULES:",
      "- Ground image_prompt FIRST in every concrete detail the student described; fill gaps only if sparse.",
      "- celpip_s3 or celpip_s4: ALWAYS output BOTH celpip_s3 (Describing a Scene) AND celpip_s4 (Making Predictions) as two items sharing the exact same title stem and identical image_prompt (busy 5-8 person scene with 1-2 mid-action prediction clues).",
      "- celpip_s5: Include content.compare_options (2 options A/B with title & bullets) and content.compare_counter_option.",
      "- celpip_s8: image_prompt MUST be unmistakably bizarre/unusual/quirky (never ordinary).",
      "- celpip_r2: image_prompt MUST specify a clean flat brochure/schedule diagram WITH readable English headings/labels.",
      "- celpip_l4 (~220 words), celpip_l5 (~310 words, 3 speakers A/B/C + 6 sequential 8s-10s Google Flow prompts in content.video_prompts), celpip_l6 (~400 words).",
      "- Valid CELPIP codes: celpip_w1, celpip_w2, celpip_s1..celpip_s8, celpip_r1..celpip_r4, celpip_l1..celpip_l6. PTE codes: ra, rs, di, rts, asq, swt, we, fib_rw, mcm_r, ro, fib_r, mcs_r, sst, mcm_l, fib_l, mcs_l, smw, hiw, wfd.",
      'Return ONLY valid JSON array: [{ "exam_type": "celpip"|"pte", "skill": string, "task_code": string, "task_title": string, "title": string, "difficulty": "Easy"|"Medium"|"Hard", "content": { "prompt_text": string, "passage_text"?: string, "audio_script"?: string, "image_prompt"?: string, "video_prompts"?: string[], "compare_options"?: any[], "compare_counter_option"?: any, "sample_answer"?: string, "explanation_fa"?: string } }]',
    ].join("\n");

    const parts: Array<Record<string, unknown>> = [{ text: `${sys}\n\nUSER INPUT:\n${text || "(see attached screenshot)"}` }];
    if (imageBase64) parts.push({ inline_data: { mime_type: imageMime, data: imageBase64.replace(/^data:[^;]+;base64,/, "") } });

    const gRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { temperature: 0.4, responseMimeType: "application/json" } }),
    });
    if (!gRes.ok) throw new Error(`Gemini error ${gRes.status}`);
    const gJson = await gRes.json();
    const rawStr = String(gJson?.candidates?.[0]?.content?.parts?.[0]?.text || "[]").replace(/^```json\s*/i, "").replace(/\s*```$/, "").trim();
    const drafts = JSON.parse(rawStr);
    if (!Array.isArray(drafts) || !drafts.length) return NextResponse.json({ success: true, rows: [], warnings: ["No exam task detected."] });

    const warnings: string[] = [];
    const hasCf = !!(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN);
    if (!hasCf) warnings.push("CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN تنظیم نشده؛ پرامپت عکس ذخیره شد.");

    // Group S3+S4 under one shared_pair_id and generate ONE shared image
    let sharedPairId: string | null = null;
    let sharedImageUrl: string | null = null;
    const rows = [];

    for (const d of drafts) {
      const examRaw = String(d.exam_type || "celpip").toLowerCase();
      const exam_type: ExamKey = examRaw === "celpip" ? "celpip" : examRaw === "pte" || examRaw === "pte_core" ? "pte" : (canonicalExamKey(examRaw) as ExamKey) || "celpip";
      const task_code = String(d.task_code || "celpip_w1").toLowerCase().trim();
      const skill = inferSkill(task_code, d.skill);
      const title = String(d.title || `${exam_type.toUpperCase()} ${task_code}`).trim().slice(0, 140);
      const c = d.content && typeof d.content === "object" ? { ...d.content } : {};
      const difficulty: Difficulty = d.difficulty === "Hard" ? "Hard" : d.difficulty === "Easy" ? "Easy" : "Medium";
      const isPair = task_code === "celpip_s3" || task_code === "celpip_s4";
      if (isPair && !sharedPairId) sharedPairId = makeId("pair", title).slice(5);
      if (isPair) c.shared_pair_id = sharedPairId;

      const id = isPair ? `${task_code === "celpip_s3" ? "pair_s3" : "pair_s4"}_${sharedPairId}` : makeId("studio", `${exam_type}|${task_code}|${title}|${String(c.prompt_text || "").slice(0, 120)}`);

      if (IMAGE_TASKS.has(task_code) && c.image_prompt && hasCf) {
        if (isPair && sharedImageUrl) {
          c.image_url = sharedImageUrl;
        } else {
          const buf = await generateCloudflareImage(String(c.image_prompt));
          if (buf) {
            const storagePath = `images/${id}.png`;
            const { error: upErr } = await supabase.storage.from(BUCKET).upload(storagePath, buf, { contentType: "image/png", upsert: true });
            if (!upErr) {
              const pubUrl = supabase.storage.from(BUCKET).getPublicUrl(storagePath).data.publicUrl;
              c.image_url = pubUrl;
              if (isPair) sharedImageUrl = pubUrl;
            }
          }
        }
      }

      rows.push({
        id,
        exam_type,
        skill,
        task_code,
        task_title: String(d.task_title || title).trim().slice(0, 140),
        title,
        difficulty,
        is_prediction: true,
        status: "quarantined" as const,
        curation_tier: "Needs Review" as const,
        quality_score: 0,
        audit_notes: "Created via Admin Question Studio v2 (pending review).",
        content: c,
      });
    }

    const { error } = await supabase.from("exam_questions").upsert(rows, { onConflict: "id" });
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, rows, warnings });
  } catch (e: unknown) {
    return NextResponse.json({ success: false, error: e instanceof Error ? e.message : "Unknown error" }, { status: 500 });
  }
}
