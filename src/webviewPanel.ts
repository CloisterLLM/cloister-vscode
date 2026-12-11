import * as vscode from "vscode";
import { CloisterClientSpec, isValidLocalUrl } from "./registry";

const activePanels = new Map<string, vscode.WebviewPanel>();

export function openClientWebview(client: CloisterClientSpec): void {
  const url = `http://127.0.0.1:${client.port}`;
  if (!isValidLocalUrl(url)) {
    vscode.window.showErrorMessage(`Refused to open non-local URL: ${url}`);
    return;
  }

  const existing = activePanels.get(client.id);
  if (existing) {
    existing.reveal(vscode.ViewColumn.Beside);
    return;
  }

  const panel = vscode.window.createWebviewPanel(
    `cloisterllm.${client.id}`,
    client.title,
    vscode.ViewColumn.Beside,
    {
      enableScripts: true,
      retainContextWhenHidden: true,
    }
  );

  panel.webview.html = buildWebviewHtml(client.title, url);
  panel.webview.onDidReceiveMessage((msg: { command?: string }) => {
    if (msg.command === "openExternal") {
      vscode.env.openExternal(vscode.Uri.parse(url));
    } else if (msg.command === "reload") {
      panel.webview.html = buildWebviewHtml(client.title, url);
    }
  });

  panel.onDidDispose(() => {
    activePanels.delete(client.id);
  });
  activePanels.set(client.id, panel);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildWebviewHtml(title: string, url: string): string {
  const safeTitle = escapeHtml(title);
  const safeUrl = escapeHtml(url);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src http://127.0.0.1:* http://localhost:*; style-src 'unsafe-inline'; script-src 'unsafe-inline';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    html, body { margin: 0; padding: 0; height: 100%; overflow: hidden; background: var(--vscode-editor-background); color: var(--vscode-foreground); font-family: var(--vscode-font-family); }
    .toolbar { display: flex; align-items: center; justify-content: space-between; padding: 6px 12px; border-bottom: 1px solid var(--vscode-panel-border); font-size: 12px; }
    .toolbar .actions { display: flex; gap: 8px; }
    button { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border: none; padding: 4px 10px; border-radius: 3px; cursor: pointer; font-size: 12px; }
    button:hover { background: var(--vscode-button-hoverBackground); }
    iframe { width: 100%; height: calc(100% - 35px); border: none; background: #fff; }
  </style>
</head>
<body>
  <div class="toolbar">
    <span><strong>${safeTitle}</strong> &mdash; ${safeUrl}</span>
    <div class="actions">
      <button onclick="vscode.postMessage({ command: 'reload' })">Reload</button>
      <button onclick="vscode.postMessage({ command: 'openExternal' })">Open in Browser</button>
    </div>
  </div>
  <iframe src="${safeUrl}" title="${safeTitle}"></iframe>
  <script>const vscode = acquireVsCodeApi();</script>
</body>
</html>`;
}
