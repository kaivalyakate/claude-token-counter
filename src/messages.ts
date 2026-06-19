/**
 * Shared message types for the postMessage bridge between
 * the VS Code extension host (Node.js) and the Webview (browser).
 *
 * All messages must be JSON-serializable.
 */

// ─── Webview → Extension Host ────────────────────────────────────────────────

export interface TextChangedMessage {
  type: "textChanged";
  text: string;
  modelId: string;
}

export interface ModelChangedMessage {
  type: "modelChanged";
  modelId: string;
  /** Current text in the input so the host can recount immediately */
  currentText: string;
}

export interface RecountMessage {
  type: "recount";
  messages: Array<{ role: "user" | "assistant" | "system"; text: string }>;
  modelId: string;
}

export type WebviewToHostMessage = TextChangedMessage | ModelChangedMessage | RecountMessage;

// ─── Extension Host → Webview ─────────────────────────────────────────────────

export interface TokenCountUpdatedMessage {
  type: "tokenCountUpdated";
  tokenCount: number;
  contextWindow: number;
  maxOutputTokens: number;
  estimatedInputCostUsd: number;
  /** USD per million input tokens — lets UI compute cost without needing registry */
  inputPricePerMillion: number;
  outputPricePerMillion: number;
}

export interface InitMessage {
  type: "init";
  models: Array<{
    id: string;
    label: string;
  }>;
  defaultModelId: string;
  defaultModel: {
    contextWindow: number;
    maxOutputTokens: number;
    inputPricePerMillion: number;
    outputPricePerMillion: number;
  };
}

export interface ConversationUpdatedMessage {
  type: "conversationUpdated";
  perMessage: Array<{ tokenCount: number }>;
  totalTokens: number;
  contextWindow: number;
  maxOutputTokens: number;
  totalEstimatedInputCostUsd: number;
  inputPricePerMillion: number;
  outputPricePerMillion: number;
}

export interface PricingUpdatedMessage {
  type: "pricingUpdated";
  models: Array<{ id: string; inputPerMillion: number; outputPerMillion: number }>;
  lastUpdatedLabel: string;
}

export type HostToWebviewMessage =
  | TokenCountUpdatedMessage
  | InitMessage
  | ConversationUpdatedMessage
  | PricingUpdatedMessage;
