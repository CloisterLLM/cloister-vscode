import * as vscode from "vscode";
import {
  CLOISTER_CLIENTS,
  CloisterClientSpec,
  LOCAL_RUNNERS,
  LocalRunnerSpec,
  ServiceProbeResult,
  probeRunner,
  probeTcpPort,
} from "./registry";

export class ClientTreeItem extends vscode.TreeItem {
  constructor(public readonly spec: CloisterClientSpec, public readonly running: boolean) {
    super(spec.title, vscode.TreeItemCollapsibleState.None);
    this.contextValue = "client";
    this.description = running ? `Running · :${spec.port}` : `Stopped · :${spec.port}`;
    this.tooltip = `${spec.title}\n${spec.description}\nRepo: ${spec.repoUrl}\nURL: http://127.0.0.1:${spec.port}`;
    this.iconPath = new vscode.ThemeIcon(
      running ? "pass-filled" : "circle-outline",
      running ? new vscode.ThemeColor("testing.iconPassed") : undefined
    );
  }
}

export class RunnerTreeItem extends vscode.TreeItem {
  constructor(public readonly spec: LocalRunnerSpec, public readonly status: ServiceProbeResult) {
    super(spec.title, vscode.TreeItemCollapsibleState.None);
    this.contextValue = "runner";
    const modelSummary = status.models.length > 0 ? ` · ${status.models.length} model(s)` : "";
    this.description = status.running
      ? `Running · :${spec.port}${modelSummary}`
      : `Stopped · :${spec.port}`;
    this.tooltip = status.models.length > 0
      ? `${spec.title} (:${spec.port})\nLoaded models:\n- ${status.models.join("\n- ")}`
      : `${spec.title} (:${spec.port})\n${spec.description}`;
    this.iconPath = new vscode.ThemeIcon(
      status.running ? "server-process" : "circle-outline",
      status.running ? new vscode.ThemeColor("testing.iconPassed") : undefined
    );
  }
}

export class ActionTreeItem extends vscode.TreeItem {
  constructor(label: string, description: string, commandId: string, icon: string) {
    super(label, vscode.TreeItemCollapsibleState.None);
    this.description = description;
    this.iconPath = new vscode.ThemeIcon(icon);
    this.command = { command: commandId, title: label };
  }
}

export class ClientsTreeProvider implements vscode.TreeDataProvider<ClientTreeItem> {
  private readonly onDidChangeEmitter = new vscode.EventEmitter<void>();
  public readonly onDidChangeTreeData = this.onDidChangeEmitter.event;
  public states = new Map<string, boolean>();

  public async refresh(): Promise<void> {
    const entries = await Promise.all(
      CLOISTER_CLIENTS.map(async (c) => [c.id, await probeTcpPort(c.port)] as const)
    );
    this.states = new Map(entries);
    this.onDidChangeEmitter.fire();
  }

  public getTreeItem(element: ClientTreeItem): vscode.TreeItem {
    return element;
  }

  public getChildren(): ClientTreeItem[] {
    return CLOISTER_CLIENTS.map((c) => new ClientTreeItem(c, this.states.get(c.id) ?? false));
  }
}

export class RunnersTreeProvider implements vscode.TreeDataProvider<RunnerTreeItem> {
  private readonly onDidChangeEmitter = new vscode.EventEmitter<void>();
  public readonly onDidChangeTreeData = this.onDidChangeEmitter.event;
  public states = new Map<string, ServiceProbeResult>();

  public async refresh(): Promise<void> {
    const entries = await Promise.all(
      LOCAL_RUNNERS.map(async (r) => [r.id, await probeRunner(r)] as const)
    );
    this.states = new Map(entries);
    this.onDidChangeEmitter.fire();
  }

  public getTreeItem(element: RunnerTreeItem): vscode.TreeItem {
    return element;
  }

  public getChildren(): RunnerTreeItem[] {
    return LOCAL_RUNNERS.map(
      (r) => new RunnerTreeItem(r, this.states.get(r.id) ?? { running: false, models: [] })
    );
  }
}

export class SafetyTreeProvider implements vscode.TreeDataProvider<ActionTreeItem> {
  public getTreeItem(element: ActionTreeItem): vscode.TreeItem {
    return element;
  }

  public getChildren(): ActionTreeItem[] {
    const safetyOn = vscode.workspace.getConfiguration("cloisterllm").get<boolean>("safetyFirst", true);
    return [
      new ActionTreeItem(
        "Safety First Scan (Workspace)",
        safetyOn ? "Gate ON" : "Gate OFF",
        "cloisterllm.scanWorkspace",
        "shield"
      ),
      new ActionTreeItem(
        "Scan All CloisterLLM Clients",
        "Trivy vuln/secret/misconfig",
        "cloisterllm.scanAllClients",
        "search"
      ),
      new ActionTreeItem(
        "Check Prerequisites",
        "Verify Node, Bun, Yarn, Docker, Trivy",
        "cloisterllm.checkPrereqs",
        "checklist"
      ),
      new ActionTreeItem(
        "Open Interactive Runner Terminal",
        "Full menu (llm_client.sh)",
        "cloisterllm.openTerminalManager",
        "terminal"
      ),
      new ActionTreeItem(
        "Stop All Services",
        "Stop all clients & model runners",
        "cloisterllm.stopAll",
        "stop-circle"
      ),
    ];
  }
}
