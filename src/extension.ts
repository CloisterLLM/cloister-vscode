import * as vscode from "vscode";
import { CLOISTER_CLIENTS, CloisterClientSpec, LOCAL_RUNNERS, LocalRunnerSpec } from "./registry";
import { RunnerBridge } from "./runnerBridge";
import { ClientTreeItem, ClientsTreeProvider, RunnerTreeItem, RunnersTreeProvider, SafetyTreeProvider } from "./views";
import { openClientWebview } from "./webviewPanel";

async function pickClient(item?: ClientTreeItem): Promise<CloisterClientSpec | undefined> {
  if (item?.spec) {
    return item.spec;
  }
  const picked = await vscode.window.showQuickPick(
    CLOISTER_CLIENTS.map((c) => ({ label: c.title, description: `:${c.port}`, detail: c.description, spec: c })),
    { placeHolder: "Select a CloisterLLM client" }
  );
  return picked?.spec;
}

async function pickRunner(item?: RunnerTreeItem): Promise<LocalRunnerSpec | undefined> {
  if (item?.spec) {
    return item.spec;
  }
  const picked = await vscode.window.showQuickPick(
    LOCAL_RUNNERS.map((r) => ({ label: r.title, description: `:${r.port}`, detail: r.description, spec: r })),
    { placeHolder: "Select a local model runner" }
  );
  return picked?.spec;
}

export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel("CloisterLLM Runner");
  const bridge = new RunnerBridge(output);
  const clientsProvider = new ClientsTreeProvider();
  const runnersProvider = new RunnersTreeProvider();
  const safetyProvider = new SafetyTreeProvider();

  vscode.window.registerTreeDataProvider("cloisterllm.clientsView", clientsProvider);
  vscode.window.registerTreeDataProvider("cloisterllm.runnersView", runnersProvider);
  vscode.window.registerTreeDataProvider("cloisterllm.safetyView", safetyProvider);

  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBar.command = "cloisterllm.quickMenu";
  statusBar.tooltip = "CloisterLLM Runner — click for quick actions";
  statusBar.text = "$(shield) CloisterLLM";
  statusBar.show();

  const refreshAll = async (): Promise<void> => {
    await Promise.all([clientsProvider.refresh(), runnersProvider.refresh()]);
    const runningClients = [...clientsProvider.states.values()].filter(Boolean).length;
    const runningRunners = [...runnersProvider.states.values()].filter((s) => s.running).length;
    statusBar.text = `$(shield) CloisterLLM: ${runningClients}/${CLOISTER_CLIENTS.length} clients · ${runningRunners}/${LOCAL_RUNNERS.length} runners`;
  };

  context.subscriptions.push(
    output,
    statusBar,
    { dispose: () => bridge.dispose() },
    vscode.commands.registerCommand("cloisterllm.refresh", refreshAll),
    vscode.commands.registerCommand("cloisterllm.quickMenu", async () => {
      const action = await vscode.window.showQuickPick(
        [
          { label: "$(window) Open Client in VS Code Tab", cmd: "cloisterllm.openClientTab" },
          { label: "$(play) Start CloisterLLM Client", cmd: "cloisterllm.startClient" },
          { label: "$(cloud-download) Setup / Install Client (clone + build + run)", cmd: "cloisterllm.setupClient" },
          { label: "$(server-process) Start Local Model Runner", cmd: "cloisterllm.startRunner" },
          { label: "$(shield) Run Safety First Scan (Workspace)", cmd: "cloisterllm.scanWorkspace" },
          { label: "$(terminal) Open Interactive Runner Terminal", cmd: "cloisterllm.openTerminalManager" },
          { label: "$(stop-circle) Stop All Services", cmd: "cloisterllm.stopAll" },
        ],
        { placeHolder: "CloisterLLM Runner — Choose an action" }
      );
      if (action) {
        await vscode.commands.executeCommand(action.cmd);
      }
    }),
    vscode.commands.registerCommand("cloisterllm.setupClient", async (item?: ClientTreeItem) => {
      const spec = await pickClient(item);
      if (spec) {
        await bridge.runInTerminal([spec.id, "all"], `Setup ${spec.title}`);
      }
    }),
    vscode.commands.registerCommand("cloisterllm.startClient", async (item?: ClientTreeItem) => {
      const spec = await pickClient(item);
      if (spec) {
        await bridge.runInTerminal([spec.id, "run"], `Start ${spec.title}`);
      }
    }),
    vscode.commands.registerCommand("cloisterllm.stopClient", async (item?: ClientTreeItem) => {
      const spec = await pickClient(item);
      if (spec) {
        await bridge.runInTerminal([spec.id, "stop"], `Stop ${spec.title}`);
      }
    }),
    vscode.commands.registerCommand("cloisterllm.openClientTab", async (item?: ClientTreeItem) => {
      const spec = await pickClient(item);
      if (spec) {
        await openClientWebview(spec);
      }
    }),
    vscode.commands.registerCommand("cloisterllm.openClientBrowser", async (item?: ClientTreeItem) => {
      const spec = await pickClient(item);
      if (spec) {
        await vscode.env.openExternal(vscode.Uri.parse(`http://127.0.0.1:${spec.port}`));
      }
    }),
    vscode.commands.registerCommand("cloisterllm.scanClient", async (item?: ClientTreeItem) => {
      const spec = await pickClient(item);
      if (spec) {
        await bridge.runInTerminal(["scan", "client", spec.id], `Safety Scan ${spec.title}`);
      }
    }),
    vscode.commands.registerCommand("cloisterllm.startRunner", async (item?: RunnerTreeItem) => {
      const spec = await pickRunner(item);
      if (spec) {
        await bridge.runInTerminal(["runner", spec.id, "run"], `Start ${spec.title}`);
      }
    }),
    vscode.commands.registerCommand("cloisterllm.stopRunner", async (item?: RunnerTreeItem) => {
      const spec = await pickRunner(item);
      if (spec) {
        await bridge.runInTerminal(["runner", spec.id, "stop"], `Stop ${spec.title}`);
      }
    }),
    vscode.commands.registerCommand("cloisterllm.scanWorkspace", async () => {
      const ws = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || ".";
      await bridge.runInTerminal(["scan", "path", ws], "Safety First Workspace Scan");
    }),
    vscode.commands.registerCommand("cloisterllm.scanAllClients", async () => {
      await bridge.runInTerminal(["scan", "all"], "Safety First Scan (All Clients)");
    }),
    vscode.commands.registerCommand("cloisterllm.checkPrereqs", async () => {
      await bridge.runInTerminal(["prereqs"], "Check Prerequisites");
    }),
    vscode.commands.registerCommand("cloisterllm.stopAll", async () => {
      await bridge.runInTerminal(["stop-all"], "Stop All Services");
    }),
    vscode.commands.registerCommand("cloisterllm.openTerminalManager", async () => {
      await bridge.runInTerminal([], "Interactive CloisterLLM Runner");
    })
  );

  void refreshAll();
  const intervalSec = Math.max(
    5,
    vscode.workspace.getConfiguration("cloisterllm").get<number>("autoRefreshSeconds", 15)
  );
  const timer = setInterval(() => void refreshAll(), intervalSec * 1000);
  context.subscriptions.push({ dispose: () => clearInterval(timer) });
}

export function deactivate(): void {
  // Resources disposed via context.subscriptions
}
