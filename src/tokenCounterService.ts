/**
 * TokenCounterService
 *
 * Abstraction layer over tokenizer implementations.
 * Currently uses @anthropic-ai/tokenizer for Claude models.
 *
 * To add a new provider's tokenizer in the future, add a branch here
 * keyed on the Provider type from modelRegistry.ts.
 */

import { countTokens } from "@anthropic-ai/tokenizer";
import type { Provider } from "./modelRegistry";

export interface TokenCountResult {
  count: number;
  /** Estimated cost in USD for sending this many input tokens */
  estimatedInputCostUsd: number;
}

/**
 * Count tokens in a string for a given provider.
 *
 * @param text - The text to tokenize
 * @param provider - The model provider (determines which tokenizer to use)
 * @param inputPricePerMillion - USD price per 1M input tokens for cost estimation
 */
export function countTextTokens(
  text: string,
  provider: Provider,
  inputPricePerMillion: number
): TokenCountResult {
  let count: number;

  switch (provider) {
    case "anthropic":
      count = countTokens(text);
      break;

    // Future providers:
    // case "openai":
    //   count = openAiCountTokens(text, modelId);
    //   break;

    default: {
      // TypeScript exhaustive check — adding a new Provider without a case here
      // will cause a compile error, which is intentional.
      const exhaustiveCheck: never = provider;
      throw new Error(`No tokenizer registered for provider: ${exhaustiveCheck}`);
    }
  }

  const estimatedInputCostUsd = (count / 1_000_000) * inputPricePerMillion;

  return { count, estimatedInputCostUsd };
}

export interface ConversationCountResult {
  perMessage: Array<{ tokenCount: number }>;
  totalTokenCount: number;
  totalEstimatedInputCostUsd: number;
}

export function countConversationTokens(
  messages: Array<{ role: string; text: string }>,
  provider: Provider,
  inputPricePerMillion: number
): ConversationCountResult {
  const perMessage = messages.map(({ text }) => {
    const { count } = countTextTokens(text, provider, inputPricePerMillion);
    return { tokenCount: count };
  });

  const totalTokenCount = perMessage.reduce((sum, m) => sum + m.tokenCount, 0);
  const totalEstimatedInputCostUsd = (totalTokenCount / 1_000_000) * inputPricePerMillion;

  return { perMessage, totalTokenCount, totalEstimatedInputCostUsd };
}
