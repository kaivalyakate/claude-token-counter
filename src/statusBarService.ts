import * as vscode from "vscode";

export class StatusBarService implements vscode.Disposable {
  private readonly _item: vscode.StatusBarItem;

  constructor() {
    this._item = vscode.window.createStatusBarItem(
      vscode.StatusBarAlignment.Right,
      100
    );
    this._item.command = "claudeTokenCounter.openChat";
    this._item.tooltip = "Claude Token Counter — click to open";
    this._item.text = "⬡ — tokens";
    this._item.show();
  }

  update(tokenCount: number, costUsd: number, pct: number): void {
    const fmt = (n: number) => n.toLocaleString("en-US");
    this._item.text = `⬡ ${fmt(tokenCount)} tokens · $${costUsd.toFixed(6)}`;

    if (pct > 80) {
      this._item.backgroundColor = new vscode.ThemeColor(
        "statusBarItem.errorBackground"
      );
    } else if (pct > 50) {
      this._item.backgroundColor = new vscode.ThemeColor(
        "statusBarItem.warningBackground"
      );
    } else {
      this._item.backgroundColor = undefined;
    }
  }

  dispose(): void {
    this._item.dispose();
  }
}
