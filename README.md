# CloisterLLM Runner for VS Code (`cloister-vscode`)

Setup, run, security-scan, and use **CloisterLLM** local AI tools directly inside **VS Code** or **VSCodium** — without leaving your editor or sending code to external clouds.

## Features
- **CloisterLLM Clients Sidebar:** One-click Setup (`clone + install + build + run`), Start, Stop, Safety Scan, and Open-in-VS-Code-Tab for:
  - **Cloister Chat** (`:3080`)
  - **Cloister DocAssist** (`:3001`)
  - **CloisterCode** (`:4096`)
- **Local Model Runners Sidebar:** Live health & loaded-model inspection for **Ollama** (`:11434`), **llama.cpp** (`:8081`), **MLX** (`:8082`), and **vLLM** (`:8000`).
- **Safety First Integration:** Trigger workspace or client Trivy vulnerability/secret/misconfig scans directly from the sidebar or Command Palette (`SAFETY_FIRST=1` enabled by default).
- **Embedded Localhost Webviews:** Open any running CloisterLLM client side-by-side in a VS Code tab with strict localhost-only CSP (`http://127.0.0.1:*` / `http://localhost:*`).
- **Live Status Bar:** Displays active client & runner counts and opens the Quick Actions menu on click.

## Build & Package (`.vsix`)
```bash
npm install
npm run typecheck
npm test
npm run build
npm run package
```

Install the resulting `.vsix` in VS Code or VSCodium:
```bash
code --install-extension cloister-vscode-0.1.0.vsix
```

## License
MIT License — Copyright (c) CloisterLLM.
