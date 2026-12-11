import * as fs from "fs";
import * as path from "path";
import * as vscode from "vscode";

export class RunnerBridge {
  private terminal: vscode.Terminal | undefined;
  private readonly output: vscode.OutputChannel;

  constructor(output: vscode.OutputChannel) {
    this.output = output;
  }

  public resolveRunnerScript(): string | undefined {
    const cfg = vscode.workspace.getConfiguration("cloisterllm");
    const configured = (cfg.get<string>("runnerScriptPath") || "").trim();
    if (configured && fs.existsSync(configured)) {
      return configured;
    }

    const folders = vscode.workspace.workspaceFolders || [];
    for (const folder of folders) {
      const candidates = [
        path.join(folder.uri.fsPath, "bin", "llm_client.sh"),
        path.join(folder.uri.fsPath, "llm_client.sh"),
      ];
      for (const candidate of candidates) {
        if (fs.existsSync(candidate)) {
          return candidate;
        }
      }
    }
    return undefined;
  }

  public getEnvOverrides(): Record<string, string> {
    const cfg = vscode.workspace.getConfiguration("cloisterllm");
    const env: Record<string, string> = {};
    const wsDir = (cfg.get<string>("workspaceDir") || "").trim();
    if (wsDir) {
      env.WORKSPACE_DIR = wsDir;
    }
    const safetyFirst = cfg.get<boolean>("safetyFirst", true);
    env.SAFETY_FIRST = safetyFirst ? "1" : "0";
    return env;
  }

  public async runInTerminal(args: string[], label: string): Promise<void> {
    const scriptPath = this.resolveRunnerScript();
    if (!scriptPath) {
      const picked = await vscode.window.showErrorMessage(
        "CloisterLLM Runner script (bin/llm_client.sh) was not found in the open workspace.",
        "Select Script Path"
      );
      if (picked === "Select Script Path") {
        const uris = await vscode.window.showOpenDialog({
          canSelectMany: false,
          openLabel: "Select llm_client.sh",
          filters: { "Shell Script": ["sh"] },
        });
        if (uris && uris[0]) {
          await vscode.workspace
            .getConfiguration("cloisterllm")
            .update("runnerScriptPath", uris[0].fsPath, vscode.ConfigurationTarget.Global);
          return this.runInTerminal(args, label);
        }
      }
      return;
    }

    if (!this.terminal || this.terminal.exitStatus !== undefined) {
      this.terminal = vscode.window.createTerminal({
        name: "CloisterLLM Runner",
        cwd: path.dirname(path.dirname(scriptPath)),
        env: this.getEnvOverrides(),
      });
    }

    const quotedArgs = [scriptPath, ...args].map((a) => `'${a.replace(/'/g, "'\\''")}'`).join(" ");
    this.output.appendLine(`[CloisterLLM] ${label}: bash ${quotedArgs}`);
    this.terminal.show(true);
    this.terminal.sendText(`bash ${quotedArgs}`);
  }

  public dispose(): void {
    this.terminal?.dispose();
  }
}
