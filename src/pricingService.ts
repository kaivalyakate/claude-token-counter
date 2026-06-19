import * as vscode from "vscode";
import { MODEL_REGISTRY } from "./modelRegistry";
import type { PricingUpdatedMessage } from "./messages";

const CACHE_KEY = "pricingCache_v1";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const OPENROUTER_URL = "https://openrouter.ai/api/v1/models";

// Maps OpenRouter model IDs to our registry IDs
const OR_ID_MAP: Record<string, string> = {
  "anthropic/claude-sonnet-4-6": "claude-sonnet-4-6",
  "anthropic/claude-opus-4-8": "claude-opus-4-8",
  "anthropic/claude-haiku-4-5": "claude-haiku-4-5",
};

interface PricingCache {
  fetchedAt: number;
  lastUpdatedLabel: string;
  models: Array<{ id: string; inputPerMillion: number; outputPerMillion: number }>;
}

export class PricingService {
  private _context: vscode.ExtensionContext;
  private _lastUpdatedLabel = "built-in defaults";

  constructor(context: vscode.ExtensionContext) {
    this._context = context;
  }

  get lastUpdatedLabel(): string {
    return this._lastUpdatedLabel;
  }

  async initialize(): Promise<void> {
    const cached = this._context.globalState.get<PricingCache>(CACHE_KEY);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      this._apply(cached);
      return;
    }
    await this.refresh();
  }

  async refresh(): Promise<boolean> {
    try {
      const res = await fetch(OPENROUTER_URL, {
        headers: { "HTTP-Referer": "vscode-claude-token-counter" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const json = (await res.json()) as {
        data: Array<{
          id: string;
          pricing: { prompt: string; completion: string };
        }>;
      };

      const models: PricingCache["models"] = [];
      for (const item of json.data) {
        const registryId = OR_ID_MAP[item.id];
        if (!registryId) continue;
        models.push({
          id: registryId,
          inputPerMillion: parseFloat(item.pricing.prompt) * 1_000_000,
          outputPerMillion: parseFloat(item.pricing.completion) * 1_000_000,
        });
      }

      const now = Date.now();
      const label = new Date(now).toLocaleString();
      const cache: PricingCache = { fetchedAt: now, lastUpdatedLabel: label, models };
      await this._context.globalState.update(CACHE_KEY, cache);
      this._apply(cache);
      return true;
    } catch {
      return false;
    }
  }

  getPricingPayload(): PricingUpdatedMessage {
    return {
      type: "pricingUpdated",
      models: MODEL_REGISTRY.map(({ id, pricing }) => ({
        id,
        inputPerMillion: pricing.inputPerMillion,
        outputPerMillion: pricing.outputPerMillion,
      })),
      lastUpdatedLabel: this._lastUpdatedLabel,
    };
  }

  private _apply(cache: PricingCache): void {
    for (const { id, inputPerMillion, outputPerMillion } of cache.models) {
      const entry = MODEL_REGISTRY.find((m) => m.id === id);
      if (entry) {
        entry.pricing.inputPerMillion = inputPerMillion;
        entry.pricing.outputPerMillion = outputPerMillion;
      }
    }
    this._lastUpdatedLabel = cache.lastUpdatedLabel;
  }
}
