import * as http from "http";
import * as net from "net";

export interface CloisterClientSpec {
  readonly id: "cloister-chat" | "cloister-docassist" | "cloister-code";
  readonly title: string;
  readonly repoUrl: string;
  readonly port: number;
  readonly healthPath: string;
  readonly description: string;
}

export interface LocalRunnerSpec {
  readonly id: "ollama" | "llama.cpp" | "mlx" | "vllm";
  readonly title: string;
  readonly port: number;
  readonly modelsPath: string;
  readonly description: string;
}

export const CLOISTER_CLIENTS: readonly CloisterClientSpec[] = [
  {
    id: "cloister-chat",
    title: "Cloister Chat",
    repoUrl: "https://github.com/CloisterLLM/cloister-chat.git",
    port: 3080,
    healthPath: "/api/config",
    description: "Hardened local AI chat workspace (Node + MongoDB)",
  },
  {
    id: "cloister-docassist",
    title: "Cloister DocAssist",
    repoUrl: "https://github.com/CloisterLLM/cloister-docassist.git",
    port: 3001,
    healthPath: "/api/ping",
    description: "Hardened local document & compliance AI assistant",
  },
  {
    id: "cloister-code",
    title: "CloisterCode",
    repoUrl: "https://github.com/CloisterLLM/cloister-code.git",
    port: 4096,
    healthPath: "/",
    description: "Hardened local AI coding agent server",
  },
] as const;

export const LOCAL_RUNNERS: readonly LocalRunnerSpec[] = [
  {
    id: "ollama",
    title: "Ollama",
    port: 11434,
    modelsPath: "/api/tags",
    description: "Local GGUF / OCI model runner",
  },
  {
    id: "llama.cpp",
    title: "llama.cpp",
    port: 8081,
    modelsPath: "/v1/models",
    description: "OpenAI-compatible GGUF inference server",
  },
  {
    id: "mlx",
    title: "MLX",
    port: 8082,
    modelsPath: "/v1/models",
    description: "Apple Silicon MLX inference server",
  },
  {
    id: "vllm",
    title: "vLLM",
    port: 8000,
    modelsPath: "/v1/models",
    description: "High-throughput OpenAI-compatible server",
  },
] as const;

export interface ServiceProbeResult {
  readonly running: boolean;
  readonly models: string[];
}

export function probeTcpPort(port: number, host = "127.0.0.1", timeoutMs = 800): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (ok: boolean) => {
      if (!settled) {
        settled = true;
        socket.destroy();
        resolve(ok);
      }
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
    socket.connect(port, host);
  });
}

export function fetchLocalJson(port: number, urlPath: string, timeoutMs = 1500): Promise<unknown | null> {
  return new Promise((resolve) => {
    const req = http.get(
      { host: "127.0.0.1", port, path: urlPath, timeout: timeoutMs },
      (res) => {
        if (!res.statusCode || res.statusCode >= 500) {
          res.resume();
          resolve(null);
          return;
        }
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
          } catch {
            resolve(null);
          }
        });
      }
    );
    req.on("timeout", () => {
      req.destroy();
      resolve(null);
    });
    req.on("error", () => resolve(null));
  });
}

export function parseModelIds(payload: unknown): string[] {
  if (!payload || typeof payload !== "object") {
    return [];
  }
  const obj = payload as Record<string, unknown>;
  if (Array.isArray(obj.data)) {
    return obj.data
      .map((item) => (item && typeof item === "object" ? (item as Record<string, unknown>).id : undefined))
      .filter((id): id is string => typeof id === "string" && id.length > 0);
  }
  if (Array.isArray(obj.models)) {
    return obj.models
      .map((item) => (item && typeof item === "object" ? (item as Record<string, unknown>).name : undefined))
      .filter((name): name is string => typeof name === "string" && name.length > 0);
  }
  return [];
}

export async function probeRunner(spec: LocalRunnerSpec): Promise<ServiceProbeResult> {
  const running = await probeTcpPort(spec.port);
  if (!running) {
    return { running: false, models: [] };
  }
  const payload = await fetchLocalJson(spec.port, spec.modelsPath);
  return { running: true, models: parseModelIds(payload) };
}

export function isValidLocalUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost")
    );
  } catch {
    return false;
  }
}
