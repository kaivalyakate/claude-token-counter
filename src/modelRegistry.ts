/**
 * Model Registry
 *
 * Single source of truth for all supported LLM models.
 * To add a new model or provider, add an entry here — no other files need to change.
 */

export type Provider = "anthropic";

export interface ModelDefinition {
  /** Unique key used in API calls */
  id: string;
  /** Human-readable label shown in the UI */
  label: string;
  /** Provider that owns this model */
  provider: Provider;
  /** Maximum context window in tokens (input + output combined) */
  contextWindow: number;
  /** Maximum output tokens this model can generate */
  maxOutputTokens: number;
  /** Pricing in USD per million tokens */
  pricing: {
    inputPerMillion: number;
    outputPerMillion: number;
  };
  /** Whether this model is the default selection */
  isDefault?: boolean;
}

export const MODEL_REGISTRY: ModelDefinition[] = [
  {
    id: "claude-sonnet-4-6",
    label: "Claude Sonnet 4.6",
    provider: "anthropic",
    contextWindow: 1_000_000,
    maxOutputTokens: 8_192,
    pricing: { inputPerMillion: 3.0, outputPerMillion: 15.0 },
    isDefault: true,
  },
  {
    id: "claude-opus-4-8",
    label: "Claude Opus 4.8",
    provider: "anthropic",
    contextWindow: 1_000_000,
    maxOutputTokens: 8_192,
    pricing: { inputPerMillion: 5.0, outputPerMillion: 25.0 },
  },
  {
    id: "claude-haiku-4-5",
    label: "Claude Haiku 4.5",
    provider: "anthropic",
    contextWindow: 200_000,
    maxOutputTokens: 8_192,
    pricing: { inputPerMillion: 1.0, outputPerMillion: 5.0 },
  },
];

/** Lookup a model by ID. Throws if not found. */
export function getModel(id: string): ModelDefinition {
  const model = MODEL_REGISTRY.find((m) => m.id === id);
  if (!model) {
    throw new Error(`Unknown model: "${id}"`);
  }
  return model;
}

/** Returns the default model. */
export function getDefaultModel(): ModelDefinition {
  return MODEL_REGISTRY.find((m) => m.isDefault) ?? MODEL_REGISTRY[0];
}
