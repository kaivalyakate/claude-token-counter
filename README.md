# Claude Token Counter

A VS Code extension that counts tokens in real time for multi-turn Claude conversations — locally, with no API key required.

---

## Features

### Multi-Turn Conversation View
Build a full conversation with User, Assistant, and System turns. Each message card shows its individual token count live as you type. Turns alternate roles automatically when you click **+ Add Turn**.

### Status Bar Integration
A persistent status bar item in the bottom-right corner shows the current total token count and estimated input cost at a glance. Click it to open the panel.

```
⬡ 1,234 tokens · $0.003702
```

The badge turns **amber** at 50% context usage and **red** at 80%.

### Context Usage Progress Bar & Stats
Four stat cards update in real time:
- **Total Tokens** — sum across all turns
- **Remaining** — tokens left in the context window
- **Est. Input Cost** — USD cost to send the current conversation
- **Context Used** — percentage of the context window consumed

### Compact Recommendation
A dismissible warning banner appears automatically when you exceed 70% of the model's context window, prompting you to start a new conversation or remove older turns.

### Live Pricing
Pricing is fetched from [OpenRouter](https://openrouter.ai) on startup and cached for 24 hours — no API key needed. A **refresh** link in the footer forces an immediate update. Falls back to built-in defaults silently if the network is unavailable.

---

## Supported Models

| Model | Context Window | Input | Output |
|---|---|---|---|
| Claude Sonnet 4.6 *(default)* | 1M tokens | $3.00 / 1M | $15.00 / 1M |
| Claude Opus 4.8 | 1M tokens | $5.00 / 1M | $25.00 / 1M |
| Claude Haiku 4.5 | 200K tokens | $1.00 / 1M | $5.00 / 1M |

Pricing is refreshed from OpenRouter and may differ from the table above after an update.

---

## Usage

| Action | How |
|---|---|
| Open the panel | `Cmd+Shift+Alt+C` (Mac) / `Ctrl+Shift+Alt+C` (Windows/Linux) |
| Open via Command Palette | `Cmd+Shift+P` → **Claude: Open Token Counter Chat** |
| Refresh live pricing | `Cmd+Shift+P` → **Claude: Refresh Model Pricing**, or click **refresh** in the panel footer |
| Add a conversation turn | Click **+ Add Turn** |
| Remove a turn | Click the **✕** on any message card (at least one card is always kept) |
| Change role | Use the role selector on each card (User / Assistant / System) |

---

## How It Works

Tokenization runs entirely locally using [`@anthropic-ai/tokenizer`](https://www.npmjs.com/package/@anthropic-ai/tokenizer) — the same tokenizer Anthropic uses for Claude models. **No text you type is ever sent to an API.**

The only network request the extension makes is the optional pricing fetch from OpenRouter's public model list endpoint.

---

## Project Structure

```
src/
  extension.ts          — activation entry point, command registration
  ChatPanel.ts          — VS Code WebviewPanel; all UI lives here
  statusBarService.ts   — manages the status bar item
  pricingService.ts     — fetches and caches live pricing from OpenRouter
  tokenCounterService.ts — wraps @anthropic-ai/tokenizer; per-message + conversation counting
  modelRegistry.ts      — single source of truth for model IDs, context windows, pricing
  messages.ts           — TypeScript types for the host ↔ webview postMessage protocol
```

---

## Development

```bash
npm install       # install dependencies
npm run compile   # compile TypeScript
npm run watch     # watch mode
```

Press `F5` in VS Code to launch an **Extension Development Host** with the extension loaded, or run:

```bash
code --extensionDevelopmentPath="$(pwd)"
```

---

## Requirements

- VS Code 1.85 or later
- Node.js 18+ (for the `fetch` API used in pricing updates)
