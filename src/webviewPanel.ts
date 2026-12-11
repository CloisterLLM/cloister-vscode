import * as vscode from "vscode";
import { CloisterClientSpec, isValidLocalUrl, probeTcpPort } from "./registry";

const activePanels = new Map<string, vscode.WebviewPanel>();

export async function openClientWebview(client: CloisterClientSpec): Promise<void> {
  const url = `http://127.0.0.1:${client.port}`;
  if (!isValidLocalUrl(url)) {
    vscode.window.showErrorMessage(`Refused to open non-local URL: ${url}`);
    return;
  }

  const running = await probeTcpPort(client.port);

  const existing = activePanels.get(client.id);
  if (existing) {
    existing.webview.html = buildWebviewHtml(client.title, url, running);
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

  panel.webview.html = buildWebviewHtml(client.title, url, running);
  panel.webview.onDidReceiveMessage(async (msg: { command?: string }) => {
    if (msg.command === "openExternal") {
      await vscode.env.openExternal(vscode.Uri.parse(url));
    } else if (msg.command === "startClient") {
      await vscode.commands.executeCommand("cloisterllm.startClient", { spec: client });
    } else if (msg.command === "reload") {
      const up = await probeTcpPort(client.port);
      panel.webview.html = buildWebviewHtml(client.title, url, up);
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

function buildWebviewHtml(title: string, url: string, running: boolean): string {
  const safeTitle = escapeHtml(title);
  const safeUrl = escapeHtml(url);
  const bodyContent = running
    ? `<iframe src="${safeUrl}" title="${safeTitle}"></iframe>`
    : `<div class="offline">
         <h2>${safeTitle} is not running on ${safeUrl}</h2>
         <p>Start the local service first, then click Reload to connect inside VS Code.</p>
         <div class="offline-actions">
           <button onclick="vscode.postMessage({ command: 'startClient' })">Start ${safeTitle}</button>
           <button onclick="vscode.postMessage({ command: 'reload' })">Check Again</button>
         </div>
       </div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src http://127.0.0.1:* http://localhost:*; style-src 'unsafe-inline'; script-src 'unsafe-inline';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    html, body { margin: 0; padding: 0; height: 100%; overflow: hidden; background: var(--vscode-editor-background); color: var(--vscode-foreground); font-family: var(--vscode-font-family); }
    .toolbar { display: flex; align-items: center; justify-content: space-between; padding: 6px 12px; border-bottom: 1px solid var(--vscode-panel-border); font-size: 12px; gap: 8px; }
    .toolbar .hint { opacity: 0.75; font-size: 11px; }
    .toolbar .actions { display: flex; gap: 8px; }
    button { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border: none; padding: 4px 10px; border-radius: 3px; cursor: pointer; font-size: 12px; }
    button:hover { background: var(--vscode-button-hoverBackground); }
    iframe { width: 100%; height: calc(100% - 35px); border: none; background: #fff; }
    .offline { display: flex; flex-direction: column; align-items: center; justify-content: center; height: calc(100% - 35px); text-align: center; padding: 24px; }
    .offline-actions { display: flex; gap: 10px; margin-top: 12px; }
  </style>
</head>
<body>
  <div class="toolbar">
    <span><strong>${safeTitle}</strong> &mdash; ${safeUrl} <span class="hint">(if embedding is blocked by security headers, use Open in Browser)</span></span>
    <div class="actions">
      <button onclick="vscode.postMessage({ command: 'reload' })">Reload</button>
      <button onclick="vscode.postMessage({ command: 'openExternal' })">Open in Browser</button>
    </div>
  </div>
  ${bodyContent}
  <script>const vscode = acquireVsCodeApi();</script>
</body>
</html>`;
}
