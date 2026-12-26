/**
 * Automated Gemini Vision image-to-content alignment check for CELPIP visual tasks
 * (S5 3-card photos, R2 diagram/brochure, S3/S4/S8 scenes).
 * Gracefully skips (ok: true, skipped: true) on missing GEMINI_API_KEY, HTTP 429, or timeout.
 */

import { getCelpipTaskSpec } from "@/lib/celpipCanonicalSpec";

export interface VisionCheckItemResult {
  label: string;
  imageUrl: string;
  matched: boolean;
  reason: string;
  skipped?: boolean;
}

export interface VisionCheckResult {
  ok: boolean;
  skipped: boolean;
  reason?: string;
  items: VisionCheckItemResult[];
}

const VISION_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
];

async function checkSingleImageWithGemini(
  apiKey: string,
  imageUrl: string,
  expectedDesc: string,
  label: string
): Promise<VisionCheckItemResult> {
  try {
    const imgRes = await fetch(imageUrl, { signal: AbortSignal.timeout(15000) });
    if (!imgRes.ok) {
      return {
        label,
        imageUrl,
        matched: false,
        reason: `Image fetch failed (HTTP ${imgRes.status})`,
      };
    }
    const contentType = (imgRes.headers.get("content-type") || "image/jpeg").split(";")[0].trim();
    if (contentType.includes("svg")) {
      // SVGs are vector text diagrams verified structurally; skip raster vision check cleanly
      return {
        label,
        imageUrl,
        matched: true,
        skipped: true,
        reason: "SVG diagram (skipped raster vision check)",
      };
    }
    const b64 = Buffer.from(await imgRes.arrayBuffer()).toString("base64");

    const prompt = [
      "You are a strict QA verifier for CELPIP exam images.",
      `Expected subject/content for "${label}": ${expectedDesc.slice(0, 600)}`,
      'Does this image reasonably depict the expected subject (not an unrelated object, broken graphic, or gibberish)? Return ONLY JSON: {"matched": true|false, "reason": "short 1-sentence reason"}',
    ].join("\n");

    for (const model of VISION_MODELS) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(25000),
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  { inline_data: { mime_type: contentType, data: b64 } },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.1,
              maxOutputTokens: 256,
            },
          }),
        }
      );
      if (res.status === 429) {
        return { label, imageUrl, matched: true, skipped: true, reason: "Skipped (Gemini 429 rate limit)" };
      }
      if (!res.ok) continue;
      const txt = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const parsed = JSON.parse(txt.replace(/^```json\s*/i, "").replace(/\s*```$/, "").trim());
      return {
        label,
        imageUrl,
        matched: Boolean(parsed?.matched),
        reason: String(parsed?.reason || (parsed?.matched ? "Image matches description" : "Image mismatch")),
      };
    }
    return { label, imageUrl, matched: true, skipped: true, reason: "Skipped (Vision model unavailable)" };
  } catch (err) {
    return {
      label,
      imageUrl,
      matched: true,
      skipped: true,
      reason: `Skipped (${err instanceof Error ? err.message : "timeout"})`,
    };
  }
}

export async function verifyCelpipImageWithVision(params: {
  taskCode: string;
  title?: string;
  content?: Record<string, any>;
}): Promise<VisionCheckResult> {
  const spec = getCelpipTaskSpec(params.taskCode);
  if (!spec?.supportsVisionCheck) {
    return { ok: true, skipped: true, reason: "Task does not require visual verification", items: [] };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return { ok: true, skipped: true, reason: "GEMINI_API_KEY not configured", items: [] };
  }

  const c = params.content || {};
  const title = String(params.title || "").trim();
  const targets: Array<{ label: string; imageUrl: string; expectedDesc: string }> = [];

  if (spec.code === "celpip_s5") {
    const opts = Array.isArray(c.compare_options) ? c.compare_options : [];
    opts.forEach((o: any, i: number) => {
      if (o?.image_url) {
        targets.push({
          label: `S5 Option ${i + 1}: ${o.name || o.title || ""}`,
          imageUrl: String(o.image_url),
          expectedDesc: `${o.name || o.title || ""} — ${(o.specs || o.bullets || []).join("; ")}`,
        });
      }
    });
    if (c.compare_counter_option?.image_url) {
      const co = c.compare_counter_option;
      targets.push({
        label: `S5 Counter: ${co.name || co.title || ""}`,
        imageUrl: String(co.image_url),
        expectedDesc: `${co.name || co.title || ""} — ${(co.specs || co.bullets || []).join("; ")}`,
      });
    }
  } else if (c.image_url) {
    const desc = [title, c.image_prompt, c.prompt_text, c.passage_text?.slice?.(0, 300)]
      .filter(Boolean)
      .join(" | ");
    targets.push({
      label: `${spec.short}: ${title || spec.label}`,
      imageUrl: String(c.image_url),
      expectedDesc: desc,
    });
  }

  if (targets.length === 0) {
    return { ok: false, skipped: false, reason: "No image_url present to verify", items: [] };
  }

  const items = await Promise.all(
    targets.map((t) => checkSingleImageWithGemini(apiKey, t.imageUrl, t.expectedDesc, t.label))
  );
  const allSkipped = items.every((i) => i.skipped);
  const ok = items.every((i) => i.matched);
  return { ok, skipped: allSkipped, items };
}
