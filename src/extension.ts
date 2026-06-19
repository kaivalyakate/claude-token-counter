import * as vscode from "vscode";
import { ChatPanel } from "./ChatPanel";
import { StatusBarService } from "./statusBarService";
import { PricingService } from "./pricingService";

export function activate(context: vscode.ExtensionContext): void {
  const statusBar = new StatusBarService();
  context.subscriptions.push(statusBar);

  const pricingService = new PricingService(context);
  pricingService.initialize().then(() => {
    ChatPanel.sendPricingUpdate(pricingService.getPricingPayload());
  });

  const openChat = vscode.commands.registerCommand(
    "claudeTokenCounter.openChat",
    () => ChatPanel.createOrShow(context.extensionUri, statusBar)
  );

  const refreshPricing = vscode.commands.registerCommand(
    "claudeTokenCounter.refreshPricing",
    async () => {
      const ok = await pricingService.refresh();
      ChatPanel.sendPricingUpdate(pricingService.getPricingPayload());
      if (ok) {
        vscode.window.showInformationMessage("Claude pricing refreshed from OpenRouter.");
      } else {
        vscode.window.showWarningMessage(
          "Could not fetch live pricing — using cached or built-in values."
        );
      }
    }
  );

  context.subscriptions.push(openChat, refreshPricing);
}

export function deactivate(): void {}
