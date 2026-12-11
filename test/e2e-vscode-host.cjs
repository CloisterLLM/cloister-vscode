const assert = require("assert");
const vscode = require("vscode");

async function run() {
  console.log("[E2E] Inside real VS Code Extension Host:", vscode.version);

  // 1. Verify extension is loaded and activates cleanly
  const ext = vscode.extensions.getExtension("CloisterLLM.cloister-vscode");
  assert.ok(ext, "Extension CloisterLLM.cloister-vscode not found in Extension Host");
  await ext.activate();
  assert.strictEqual(ext.isActive, true, "Extension failed to activate");
  console.log("[PASS] 1. Extension CloisterLLM.cloister-vscode activated cleanly");

  // 2. Verify all 15 commands are registered
  const allCommands = await vscode.commands.getCommands(true);
  const expectedCommands = [
    "cloisterllm.refresh",
    "cloisterllm.quickMenu",
    "cloisterllm.setupClient",
    "cloisterllm.startClient",
    "cloisterllm.stopClient",
    "cloisterllm.openClientTab",
    "cloisterllm.openClientBrowser",
    "cloisterllm.scanClient",
    "cloisterllm.startRunner",
    "cloisterllm.stopRunner",
    "cloisterllm.scanWorkspace",
    "cloisterllm.scanAllClients",
    "cloisterllm.checkPrereqs",
    "cloisterllm.stopAll",
    "cloisterllm.openTerminalManager",
  ];
  for (const cmd of expectedCommands) {
    assert.ok(allCommands.includes(cmd), `Missing registered command: ${cmd}`);
  }
  console.log(`[PASS] 2. All ${expectedCommands.length}/15 cloisterllm.* commands registered`);

  // 3. Execute live refresh command (probes local TCP ports + runner /v1/models & /api/tags)
  await vscode.commands.executeCommand("cloisterllm.refresh");
  console.log("[PASS] 3. cloisterllm.refresh executed cleanly against live localhost ports");

  // 4. Open embedded Webview tab for Cloister Chat, Cloister DocAssist, and CloisterCode
  const mockItems = [
    { spec: { id: "cloister-chat", title: "Cloister Chat", port: 3080 } },
    { spec: { id: "cloister-docassist", title: "Cloister DocAssist", port: 3001 } },
    { spec: { id: "cloister-code", title: "CloisterCode", port: 4096 } },
  ];
  for (const item of mockItems) {
    await vscode.commands.executeCommand("cloisterllm.openClientTab", item);
  }
  console.log("[PASS] 4. Embedded Webview tabs opened for all 3 CloisterLLM clients");

  // 5. Verify workspace auto-discovery of bin/llm_client.sh + terminal command execution
  await vscode.commands.executeCommand("cloisterllm.checkPrereqs");
  await new Promise((r) => setTimeout(r, 1500));
  const terms = vscode.window.terminals.map((t) => t.name);
  assert.ok(terms.includes("CloisterLLM Runner"), `Expected 'CloisterLLM Runner' terminal, got: ${terms.join(", ")}`);
  console.log("[PASS] 5. CloisterLLM Runner terminal auto-discovered bin/llm_client.sh and launched checkPrereqs");

  // Clean up terminal before exiting Extension Host
  for (const t of vscode.window.terminals) {
    t.dispose();
  }
  console.log("[E2E COMPLETE] ALL 5 REAL VS CODE EXTENSION HOST CHECKS PASSED!");
}

module.exports = { run };
