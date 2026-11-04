/**
 * Smart Model Routing for OpenRouter and LLM APIs
 *
 * Implements cost-effective model routing:
 * - Lightweight / Fast Tasks: Cost-effective models (e.g. google/gemini-2.5-flash, anthropic/claude-3-5-haiku, openai/gpt-4o-mini)
 * - Comprehensive Evaluation: Standard analytical models with strict max_tokens: 1200 to prevent runaway costs.
 */

export type ModelTaskCategory =
  | "lightweight" // prompt auditing, ghost blueprint suggestions, simple grammar hints, quick rewrite
  | "comprehensive"; // CLB scoring report, full diagnostic writing & speaking feedback

export interface ModelRoutingConfig {
  model: string;
  max_tokens: number;
  temperature: number;
  fallbackModels: string[];
}

export const DEFAULT_MODELS = {
  // Lightweight / Fast Tasks
  LIGHTWEIGHT_PRIMARY: process.env.OPENROUTER_MODEL_LIGHTWEIGHT || "google/gemini-2.5-flash",
  LIGHTWEIGHT_FALLBACKS: [
    "anthropic/claude-3-5-haiku",
    "openai/gpt-4o-mini",
    "google/gemini-2.0-flash-001",
  ],
  LIGHTWEIGHT_MAX_TOKENS: 600,

  // Comprehensive Evaluation Tasks (Strict 1200 max_tokens limit)
  COMPREHENSIVE_PRIMARY: process.env.OPENROUTER_MODEL_COMPREHENSIVE || "openai/gpt-4o-mini",
  COMPREHENSIVE_FALLBACKS: [
    "anthropic/claude-3.5-sonnet",
    "google/gemini-2.5-flash",
    "openai/gpt-4o-mini",
  ],
  COMPREHENSIVE_MAX_TOKENS: 1200,
} as const;

/**
 * Returns the recommended OpenRouter model config based on task complexity.
 */
export function getModelRoutingConfig(category: ModelTaskCategory): ModelRoutingConfig {
  if (category === "lightweight") {
    return {
      model: DEFAULT_MODELS.LIGHTWEIGHT_PRIMARY,
      max_tokens: DEFAULT_MODELS.LIGHTWEIGHT_MAX_TOKENS,
      temperature: 0.2,
      fallbackModels: [...DEFAULT_MODELS.LIGHTWEIGHT_FALLBACKS],
    };
  }

  // Comprehensive Evaluation
  return {
    model: DEFAULT_MODELS.COMPREHENSIVE_PRIMARY,
    max_tokens: DEFAULT_MODELS.COMPREHENSIVE_MAX_TOKENS, // Strictly 1200 max_tokens
    temperature: 0.2,
    fallbackModels: [...DEFAULT_MODELS.COMPREHENSIVE_FALLBACKS],
  };
}

/**
 * Estimates token consumption when LLM provider does not return exact usage.
 * Rule of thumb: ~1 token per 3.5 English/French characters + 250 overhead tokens for prompt formatting.
 */
export function estimateTokenUsage(promptText: string, outputText?: string): number {
  const promptChars = promptText ? promptText.length : 0;
  const outputChars = outputText ? outputText.length : 0;
  const estimatedPromptTokens = Math.ceil(promptChars / 3.5) + 200;
  const estimatedOutputTokens = Math.ceil(outputChars / 3.5);
  return Math.max(100, estimatedPromptTokens + estimatedOutputTokens);
}

