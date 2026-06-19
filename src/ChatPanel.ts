import * as vscode from "vscode";
import { MODEL_REGISTRY, getModel, getDefaultModel } from "./modelRegistry";
import { countConversationTokens } from "./tokenCounterService";
import { StatusBarService } from "./statusBarService";
import type {
  WebviewToHostMessage,
  HostToWebviewMessage,
  InitMessage,
  ConversationUpdatedMessage,
  PricingUpdatedMessage,
} from "./messages";

export class ChatPanel {
  public static readonly viewType = "claudeTokenCounter.chat";
  public static currentPanel: ChatPanel | undefined;

  private readonly _panel: vscode.WebviewPanel;
  private readonly _statusBar: StatusBarService;
  private readonly _disposables: vscode.Disposable[] = [];

  // ─── Lifecycle ─────────────────────────────────────────────────────────────

  public static createOrShow(
    extensionUri: vscode.Uri,
    statusBar: StatusBarService
  ): void {
    if (ChatPanel.currentPanel) {
      ChatPanel.currentPanel._panel.reveal(vscode.ViewColumn.One);
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      ChatPanel.viewType,
      "Claude Token Counter",
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        localResourceRoots: [vscode.Uri.joinPath(extensionUri, "media")],
        retainContextWhenHidden: true,
      }
    );

    ChatPanel.currentPanel = new ChatPanel(panel, statusBar);
  }

  public static sendPricingUpdate(msg: PricingUpdatedMessage): void {
    ChatPanel.currentPanel?._post(msg);
  }

  private constructor(panel: vscode.WebviewPanel, statusBar: StatusBarService) {
    this._panel = panel;
    this._statusBar = statusBar;
    this._panel.webview.html = this._buildHtml();

    this._postInit();

    this._panel.webview.onDidReceiveMessage(
      (raw: WebviewToHostMessage) => this._handleMessage(raw),
      null,
      this._disposables
    );

    this._panel.onDidDispose(() => this._dispose(), null, this._disposables);
  }

  private _dispose(): void {
    ChatPanel.currentPanel = undefined;
    this._panel.dispose();
    this._disposables.forEach((d) => d.dispose());
  }

  // ─── Messaging ─────────────────────────────────────────────────────────────

  private _post(message: HostToWebviewMessage): void {
    this._panel.webview.postMessage(message);
  }

  private _postInit(): void {
    const defaultModel = getDefaultModel();
    const msg: InitMessage = {
      type: "init",
      models: MODEL_REGISTRY.map(({ id, label }) => ({ id, label })),
      defaultModelId: defaultModel.id,
      defaultModel: {
        contextWindow: defaultModel.contextWindow,
        maxOutputTokens: defaultModel.maxOutputTokens,
        inputPricePerMillion: defaultModel.pricing.inputPerMillion,
        outputPricePerMillion: defaultModel.pricing.outputPerMillion,
      },
    };
    this._post(msg);
  }

  private _handleMessage(message: WebviewToHostMessage): void {
    switch (message.type) {
      case "recount": {
        const model = getModel(message.modelId);
        const { perMessage, totalTokenCount, totalEstimatedInputCostUsd } =
          countConversationTokens(
            message.messages,
            model.provider,
            model.pricing.inputPerMillion
          );

        const update: ConversationUpdatedMessage = {
          type: "conversationUpdated",
          perMessage,
          totalTokens: totalTokenCount,
          contextWindow: model.contextWindow,
          maxOutputTokens: model.maxOutputTokens,
          totalEstimatedInputCostUsd,
          inputPricePerMillion: model.pricing.inputPerMillion,
          outputPricePerMillion: model.pricing.outputPerMillion,
        };
        this._post(update);

        const pct = (totalTokenCount / model.contextWindow) * 100;
        this._statusBar.update(totalTokenCount, totalEstimatedInputCostUsd, pct);
        break;
      }

      // Legacy message types from old single-textarea UI — no-op in new UI
      case "textChanged":
      case "modelChanged":
        break;

      default: {
        const exhaustive: never = message;
        console.warn("Unhandled message type:", exhaustive);
      }
    }
  }

  // ─── HTML ──────────────────────────────────────────────────────────────────

  private _buildHtml(): string {
    return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Claude Token Counter</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    :root {
      --color-bg:        var(--vscode-editor-background);
      --color-surface:   var(--vscode-input-background);
      --color-border:    var(--vscode-input-border, #3c3c3c);
      --color-text:      var(--vscode-editor-foreground);
      --color-muted:     var(--vscode-descriptionForeground);
      --color-accent:    var(--vscode-button-background, #0e6cf6);
      --color-accent-fg: var(--vscode-button-foreground, #ffffff);
      --color-ok:        #3fb950;
      --color-warn:      #d29922;
      --color-danger:    #f85149;
      --radius:          6px;
      --font-mono:       var(--vscode-editor-font-family, "JetBrains Mono", "Fira Code", monospace);
      --font-ui:         var(--vscode-font-family, system-ui, sans-serif);
      --font-size:       var(--vscode-font-size, 13px);
    }

    body {
      background: var(--color-bg);
      color: var(--color-text);
      font-family: var(--font-ui);
      font-size: var(--font-size);
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      height: 100vh;
      overflow: hidden;
    }

    /* ── Header ─────────────────────────────────────────────────── */
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-shrink: 0;
    }

    .header-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      font-weight: 600;
    }

    .header-title .dot {
      width: 8px; height: 8px;
      border-radius: 50%;
      background: var(--color-accent);
    }

    .header-right {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .model-selector {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .model-selector label {
      font-size: 11px;
      font-weight: 500;
      color: var(--color-muted);
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }

    select {
      background: var(--color-surface);
      color: var(--color-text);
      border: 1px solid var(--color-border);
      border-radius: var(--radius);
      padding: 4px 8px;
      font-size: 12px;
      font-family: var(--font-ui);
      cursor: pointer;
      outline: none;
    }

    select:focus { border-color: var(--color-accent); }

    /* ── Compact banner ──────────────────────────────────────────── */
    .compact-banner {
      display: flex;
      align-items: center;
      gap: 8px;
      background: color-mix(in srgb, var(--color-warn) 12%, transparent);
      border: 1px solid color-mix(in srgb, var(--color-warn) 40%, transparent);
      border-radius: var(--radius);
      padding: 8px 12px;
      font-size: 12px;
      flex-shrink: 0;
    }

    .compact-banner[hidden] { display: none; }

    .compact-icon { font-size: 14px; }

    .compact-text { flex: 1; color: var(--color-warn); }

    .compact-dismiss {
      background: none;
      border: none;
      color: var(--color-muted);
      cursor: pointer;
      font-size: 14px;
      padding: 0 2px;
      line-height: 1;
    }

    .compact-dismiss:hover { color: var(--color-text); }

    /* ── Conversation list ───────────────────────────────────────── */
    .conversation {
      flex: 1;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-height: 0;
    }

    /* ── Message card ────────────────────────────────────────────── */
    .msg-card {
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius);
      overflow: hidden;
      transition: border-color 0.15s;
    }

    .msg-card:focus-within { border-color: var(--color-accent); }

    .msg-header {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 10px;
      border-bottom: 1px solid var(--color-border);
      background: color-mix(in srgb, var(--color-surface) 60%, var(--color-bg));
    }

    .role-select {
      padding: 2px 6px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      border-radius: 4px;
    }

    .role-select.role-user      { border-color: var(--color-accent); color: var(--color-accent); }
    .role-select.role-assistant { border-color: var(--color-ok); color: var(--color-ok); }
    .role-select.role-system    { border-color: var(--color-warn); color: var(--color-warn); }

    .msg-token-badge {
      margin-left: auto;
      font-size: 11px;
      font-family: var(--font-mono);
      color: var(--color-muted);
      white-space: nowrap;
    }

    .msg-delete {
      background: none;
      border: none;
      color: var(--color-muted);
      cursor: pointer;
      font-size: 13px;
      padding: 0 2px;
      line-height: 1;
      transition: color 0.15s;
    }

    .msg-delete:hover { color: var(--color-danger); }

    .msg-textarea {
      width: 100%;
      min-height: 72px;
      max-height: 240px;
      background: transparent;
      color: var(--color-text);
      border: none;
      padding: 10px 12px;
      font-family: var(--font-mono);
      font-size: 12px;
      line-height: 1.6;
      resize: vertical;
      outline: none;
    }

    .msg-textarea::placeholder { color: var(--color-muted); opacity: 0.5; }

    /* ── Add-turn button ─────────────────────────────────────────── */
    .add-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      width: 100%;
      padding: 7px;
      background: none;
      border: 1px dashed var(--color-border);
      border-radius: var(--radius);
      color: var(--color-muted);
      font-size: 12px;
      font-family: var(--font-ui);
      cursor: pointer;
      transition: border-color 0.15s, color 0.15s;
      flex-shrink: 0;
    }

    .add-btn:hover { border-color: var(--color-accent); color: var(--color-accent); }

    /* ── Progress bar ────────────────────────────────────────────── */
    .token-bar-track {
      width: 100%;
      height: 4px;
      background: var(--color-surface);
      border-radius: 99px;
      overflow: hidden;
      border: 1px solid var(--color-border);
      flex-shrink: 0;
    }

    .token-bar-fill {
      height: 100%;
      width: 0%;
      border-radius: 99px;
      background: var(--color-ok);
      transition: width 0.18s ease, background 0.18s ease;
    }

    /* ── Stats grid ──────────────────────────────────────────────── */
    .stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
      gap: 8px;
      flex-shrink: 0;
    }

    .stat-card {
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius);
      padding: 9px 12px;
      display: flex;
      flex-direction: column;
      gap: 1px;
    }

    .stat-label {
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      color: var(--color-muted);
    }

    .stat-value {
      font-size: 17px;
      font-weight: 700;
      font-family: var(--font-mono);
      letter-spacing: -0.02em;
      transition: color 0.15s;
    }

    .stat-value.warn   { color: var(--color-warn); }
    .stat-value.danger { color: var(--color-danger); }

    .stat-sub {
      font-size: 10px;
      color: var(--color-muted);
    }

    /* ── Footer ──────────────────────────────────────────────────── */
    .footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-shrink: 0;
    }

    .footer-hint {
      font-size: 11px;
      color: var(--color-muted);
      opacity: 0.6;
    }

    .pricing-info {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      color: var(--color-muted);
    }

    .pricing-info button {
      background: none;
      border: none;
      color: var(--color-accent);
      cursor: pointer;
      font-size: 11px;
      padding: 0;
      text-decoration: underline;
    }
  </style>
</head>
<body>

  <!-- Header -->
  <div class="header">
    <div class="header-title">
      <div class="dot"></div>
      Token Counter
    </div>
    <div class="header-right">
      <div class="model-selector">
        <label for="model-select">Model</label>
        <select id="model-select"></select>
      </div>
    </div>
  </div>

  <!-- Compact warning (shown when context > 70%) -->
  <div class="compact-banner" id="compact-banner" hidden>
    <span class="compact-icon">⚠</span>
    <span class="compact-text" id="compact-text">
      You're at X% of the context window. Consider starting a new conversation or removing older turns.
    </span>
    <button class="compact-dismiss" id="compact-dismiss" title="Dismiss">✕</button>
  </div>

  <!-- Conversation -->
  <div class="conversation" id="conversation"></div>

  <!-- Add turn button -->
  <button class="add-btn" id="add-btn">+ Add Turn</button>

  <!-- Progress bar -->
  <div class="token-bar-track">
    <div class="token-bar-fill" id="token-fill"></div>
  </div>

  <!-- Stats -->
  <div class="stats">
    <div class="stat-card">
      <div class="stat-label">Total Tokens</div>
      <div class="stat-value" id="stat-tokens">0</div>
      <div class="stat-sub" id="stat-context">of — context window</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Remaining</div>
      <div class="stat-value" id="stat-remaining">—</div>
      <div class="stat-sub">tokens available</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Est. Input Cost</div>
      <div class="stat-value" id="stat-cost">$0.000000</div>
      <div class="stat-sub" id="stat-price-label">per 1M tokens</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Context Used</div>
      <div class="stat-value" id="stat-pct">0%</div>
      <div class="stat-sub">of context window</div>
    </div>
  </div>

  <!-- Footer -->
  <div class="footer">
    <span class="footer-hint">Tokenization runs locally — no API calls</span>
    <div class="pricing-info">
      <span id="pricing-label">Pricing: built-in defaults</span>
      <button id="refresh-pricing-btn">refresh</button>
    </div>
  </div>

  <script>
    const vscode = acquireVsCodeApi();

    // ── DOM refs ──────────────────────────────────────────────────
    const modelSelect     = document.getElementById('model-select');
    const conversation    = document.getElementById('conversation');
    const addBtn          = document.getElementById('add-btn');
    const tokenFill       = document.getElementById('token-fill');
    const statTokens      = document.getElementById('stat-tokens');
    const statContext     = document.getElementById('stat-context');
    const statRemaining   = document.getElementById('stat-remaining');
    const statCost        = document.getElementById('stat-cost');
    const statPriceLabel  = document.getElementById('stat-price-label');
    const statPct         = document.getElementById('stat-pct');
    const compactBanner   = document.getElementById('compact-banner');
    const compactText     = document.getElementById('compact-text');
    const compactDismiss  = document.getElementById('compact-dismiss');
    const pricingLabel    = document.getElementById('pricing-label');
    const refreshPricingBtn = document.getElementById('refresh-pricing-btn');

    // ── State ──────────────────────────────────────────────────────
    let currentModelId = '';
    let compactDismissed = false;
    let cardCount = 0;

    // ── Helpers ───────────────────────────────────────────────────
    function fmt(n) { return n.toLocaleString('en-US'); }

    function getMessages() {
      return Array.from(conversation.querySelectorAll('.msg-card')).map(card => ({
        role: card.querySelector('.role-select').value,
        text: card.querySelector('.msg-textarea').value,
      }));
    }

    function sendRecount() {
      vscode.postMessage({
        type: 'recount',
        messages: getMessages(),
        modelId: currentModelId,
      });
    }

    // ── Card factory ──────────────────────────────────────────────
    function createCard(role = 'user', text = '') {
      const id = ++cardCount;
      const card = document.createElement('div');
      card.className = 'msg-card';
      card.dataset.cardId = id;

      const roleColors = { user: 'role-user', assistant: 'role-assistant', system: 'role-system' };

      card.innerHTML = \`
        <div class="msg-header">
          <select class="role-select \${roleColors[role] || 'role-user'}">
            <option value="user"\${role === 'user' ? ' selected' : ''}>User</option>
            <option value="assistant"\${role === 'assistant' ? ' selected' : ''}>Assistant</option>
            <option value="system"\${role === 'system' ? ' selected' : ''}>System</option>
          </select>
          <span class="msg-token-badge" id="badge-\${id}">0 tokens</span>
          <button class="msg-delete" title="Remove turn">✕</button>
        </div>
        <textarea class="msg-textarea" placeholder="Type message…" spellcheck="false">\${escHtml(text)}</textarea>
      \`;

      const roleSelect = card.querySelector('.role-select');
      roleSelect.addEventListener('change', () => {
        roleSelect.className = 'role-select ' + (roleColors[roleSelect.value] || 'role-user');
        sendRecount();
      });

      card.querySelector('.msg-textarea').addEventListener('input', sendRecount);

      card.querySelector('.msg-delete').addEventListener('click', () => {
        if (conversation.querySelectorAll('.msg-card').length === 1) return; // keep at least one
        card.remove();
        sendRecount();
      });

      return card;
    }

    function escHtml(str) {
      return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    }

    // ── Add first card on load ────────────────────────────────────
    conversation.appendChild(createCard('user'));

    // ── Add turn button ───────────────────────────────────────────
    addBtn.addEventListener('click', () => {
      // Alternate between user and assistant
      const cards = conversation.querySelectorAll('.msg-card');
      const lastRole = cards.length > 0
        ? cards[cards.length - 1].querySelector('.role-select').value
        : 'user';
      const nextRole = lastRole === 'user' ? 'assistant' : 'user';
      conversation.appendChild(createCard(nextRole));
      conversation.lastElementChild.querySelector('.msg-textarea').focus();
      sendRecount();
    });

    // ── Compact dismiss ───────────────────────────────────────────
    compactDismiss.addEventListener('click', () => {
      compactDismissed = true;
      compactBanner.hidden = true;
    });

    // ── Refresh pricing button ────────────────────────────────────
    refreshPricingBtn.addEventListener('click', () => {
      vscode.postMessage({ type: 'modelChanged', modelId: currentModelId, currentText: '' });
      // Trigger the VS Code command via the extension
      vscode.postMessage({ type: 'refreshPricing' });
    });

    // ── Model change ──────────────────────────────────────────────
    modelSelect.addEventListener('change', () => {
      currentModelId = modelSelect.value;
      compactDismissed = false;
      sendRecount();
    });

    // ── Update stats UI ───────────────────────────────────────────
    function updateStats({ totalTokens, contextWindow, totalEstimatedInputCostUsd, inputPricePerMillion }) {
      const remaining = Math.max(contextWindow - totalTokens, 0);
      const pct = Math.min((totalTokens / contextWindow) * 100, 100);

      tokenFill.style.width = pct + '%';
      tokenFill.style.background = pct > 80 ? 'var(--color-danger)'
                                 : pct > 50 ? 'var(--color-warn)'
                                 :             'var(--color-ok)';

      const cls = pct > 80 ? 'stat-value danger' : pct > 50 ? 'stat-value warn' : 'stat-value';
      statTokens.className    = cls;
      statRemaining.className = cls;
      statPct.className       = cls;

      statTokens.textContent    = fmt(totalTokens);
      statContext.textContent   = 'of ' + fmt(contextWindow) + ' context window';
      statRemaining.textContent = fmt(remaining);
      statCost.textContent      = '$' + totalEstimatedInputCostUsd.toFixed(6);
      statPriceLabel.textContent= '$' + inputPricePerMillion.toFixed(2) + ' / 1M input tokens';
      statPct.textContent       = pct.toFixed(1) + '%';

      // Compact banner
      if (!compactDismissed && pct > 70) {
        compactText.textContent =
          'You\\'re at ' + pct.toFixed(0) + '% of the context window. ' +
          'Consider starting a new conversation or removing older turns.';
        compactBanner.hidden = false;
      } else if (compactDismissed || pct <= 70) {
        if (!compactDismissed) compactBanner.hidden = true;
      }
    }

    // ── Extension → Webview messages ──────────────────────────────
    window.addEventListener('message', (event) => {
      const msg = event.data;

      if (msg.type === 'init') {
        modelSelect.innerHTML = '';
        msg.models.forEach(({ id, label }) => {
          const opt = document.createElement('option');
          opt.value = id;
          opt.textContent = label;
          if (id === msg.defaultModelId) opt.selected = true;
          modelSelect.appendChild(opt);
        });
        currentModelId = msg.defaultModelId;
        updateStats({
          totalTokens: 0,
          contextWindow: msg.defaultModel.contextWindow,
          totalEstimatedInputCostUsd: 0,
          inputPricePerMillion: msg.defaultModel.inputPricePerMillion,
        });
        return;
      }

      if (msg.type === 'conversationUpdated') {
        // Update per-card token badges
        const cards = conversation.querySelectorAll('.msg-card');
        msg.perMessage.forEach((item, i) => {
          const card = cards[i];
          if (!card) return;
          const badge = card.querySelector('.msg-token-badge');
          if (badge) badge.textContent = fmt(item.tokenCount) + ' tokens';
        });

        updateStats(msg);
        return;
      }

      if (msg.type === 'pricingUpdated') {
        pricingLabel.textContent = 'Pricing: ' + msg.lastUpdatedLabel;
        // Re-trigger a recount so cost reflects updated rates
        sendRecount();
        return;
      }
    });
  </script>
</body>
</html>`;
  }
}
