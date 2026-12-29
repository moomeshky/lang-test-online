import { NextRequest, NextResponse } from "next/server";
import { getModelRoutingConfig } from "@/lib/modelRouter";
import { checkQuotaGuard, resolveUserFromRequest } from "@/lib/quotaGuard";

export interface SmartRewriteReason {
  original: string;
  changed: string;
  explanation_fa: string;
}

export interface SmartRewriteResponse {
  rewrittenText: string;
  reasons: SmartRewriteReason[];
}

export async function POST(request: NextRequest) {
  try {
    const resolved = await resolveUserFromRequest(request);
    const isAuthenticated =
      Boolean(resolved.token) &&
      Boolean(resolved.userId) &&
      !resolved.userId.startsWith("guest_") &&
      resolved.userId !== "anonymous_guest";

    if (!isAuthenticated) {
      return NextResponse.json(
        { error: "برای استفاده از بازنویسی هوشمند، ورود به حساب کاربری الزامی است." },
        { status: 401 }
      );
    }

    const guard = await checkQuotaGuard(request, {
      explicitUserId: resolved.userId,
      skill: "writing",
    });
    if (!guard.allowed && guard.response) {
      return guard.response;
    }

    const body = await request.json();
    const {
      text,
      modelId = "openai/gpt-4o-mini",
      goals = [],
      selectedPassages = [],
      customInstruction = "",
      examLang = "EN",
    } = body as {
      text?: string;
      modelId?: string;
      goals?: string[];
      selectedPassages?: string[];
      customInstruction?: string;
      examLang?: "EN" | "FR";
    };

    if (!text || !text.trim()) {
      return NextResponse.json(
        { error: "Text is required for smart rewrite." },
        { status: 400 }
      );
    }

    const apiKey = process.env.OPENROUTER_API_KEY;

    // Fallback smart rewrite if OPENROUTER_API_KEY is not configured locally
    if (!apiKey) {
      const upgraded =
        examLang === "FR"
          ? text
              .replace(/\bBonjour\b/g, "Cher(e) ami(e)")
              .replace(/\btrès bon\b/gi, "exceptionnel")
              .replace(/\bmais\b/g, "néanmoins")
              .trim() +
            "\n\nDans l'attente de ta confirmation, je t'adresse mes amitiés les plus chaleureuses."
          : text
              .replace(/\bI want to tell you\b/gi, "I am writing to formally inform you")
              .replace(/\bvery bad\b/gi, "severely disruptive")
              .replace(/\bplease fix\b/gi, "I kindly request that you rectify")
              .trim() +
            "\n\nI appreciate your prompt attention to this urgent matter and look forward to your confirmation.";

      const fallbackResponse: SmartRewriteResponse = {
        rewrittenText: upgraded,
        reasons: [
          {
            original: examLang === "FR" ? "Expressions simples" : "Basic phrasing",
            changed:
              examLang === "FR"
                ? "Connecteurs et lexique NCLC 9+ (néanmoins, chaleureuses)"
                : "CLB 9+ formal register and discourse markers",
            explanation_fa:
              "واژگان ساده با عبارات رسمی‌تر و ساختارهای سطح بالا جایگزین شدند تا نمره Lexique / Vocabulary افزایش یابد.",
          },
          {
            original: "Closing sentence",
            changed: "Polished formal sign-off transition",
            explanation_fa:
              "یک جمله پایانی استاندارد و منسجم اضافه شد تا ساختار نامه (Organisation) کامل شود.",
          },
        ],
      };
      return NextResponse.json(fallbackResponse);
    }

    const systemPrompt = `You are an expert bilingual Writing Coach for CELPIP/PTE (English) and TCF/TEF (French).
Rewrite the user's text in ${examLang === "FR" ? "French" : "English"} according to the selected goals: ${goals.join(", ") || "CLB 9+ / C1 polish"}.
${
  selectedPassages.length > 0
    ? `Focus primarily on improving these selected passages while keeping the rest of the text intact:\n${selectedPassages
        .map((p, i) => `${i + 1}) "${p}"`)
        .join("\n")}`
    : "Improve the entire text while preserving the author's core meaning."
}
${customInstruction ? `Additional user instruction (in Persian/English): ${customInstruction}` : ""}

Return ONLY a valid JSON object matching this exact schema:
{
  "rewrittenText": "The full rewritten text in ${examLang === "FR" ? "French" : "English"}",
  "reasons": [
    {
      "original": "original phrase",
      "changed": "upgraded phrase",
      "explanation_fa": "Clear Persian explanation of why this change improves the score"
    }
  ]
}`;

    // Smart Model Routing for Lightweight Task
    const modelConfig = getModelRoutingConfig("lightweight");

    const openRouterRes = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: modelId && modelId !== "openai/gpt-4o-mini" ? modelId : modelConfig.model,
          max_tokens: modelConfig.max_tokens,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: text },
          ],
          temperature: modelConfig.temperature,
        }),
      }
    );

    if (!openRouterRes.ok) {
      const errText = await openRouterRes.text();
      return NextResponse.json(
        { error: `OpenRouter error (${openRouterRes.status}): ${errText}` },
        { status: openRouterRes.status }
      );
    }

    const completion = await openRouterRes.json();
    const rawContent = completion?.choices?.[0]?.message?.content;
    if (!rawContent) {
      return NextResponse.json(
        { error: "Empty response from AI rewrite model." },
        { status: 502 }
      );
    }

    const parsed: SmartRewriteResponse = JSON.parse(rawContent);
    await guard.recordSuccess();
    return NextResponse.json(parsed);
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Unexpected rewrite error",
      },
      { status: 500 }
    );
  }
}

