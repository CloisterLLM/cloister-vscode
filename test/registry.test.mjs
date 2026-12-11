import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { execFileSync } from "node:child_process";

// Compile registry.ts to a temp CJS module for pure Node testing
execFileSync("npx", [
  "esbuild",
  "src/registry.ts",
  "--bundle",
  "--platform=node",
  "--format=cjs",
  "--outfile=dist/registry.test.cjs",
]);

const registry = (await import("../dist/registry.test.cjs")).default ?? (await import("../dist/registry.test.cjs"));

test("CLOISTER_CLIENTS contains exactly the 3 hardened CloisterLLM clients", () => {
  assert.deepEqual(
    registry.CLOISTER_CLIENTS.map((c) => c.id),
    ["cloister-chat", "cloister-docassist", "cloister-code"]
  );
  for (const c of registry.CLOISTER_CLIENTS) {
    assert.ok(c.repoUrl.startsWith("https://github.com/CloisterLLM/"));
    assert.ok(c.port > 0);
  }
});

test("LOCAL_RUNNERS contains all 4 local runners", () => {
  assert.deepEqual(
    registry.LOCAL_RUNNERS.map((r) => r.id),
    ["ollama", "llama.cpp", "mlx", "vllm"]
  );
});

test("parseModelIds handles OpenAI /v1/models and Ollama /api/tags payloads", () => {
  assert.deepEqual(
    registry.parseModelIds({ data: [{ id: "qwen2.5-3b" }, { id: "llama3.2-3b" }] }),
    ["qwen2.5-3b", "llama3.2-3b"]
  );
  assert.deepEqual(
    registry.parseModelIds({ models: [{ name: "qwen2.5:3b" }] }),
    ["qwen2.5:3b"]
  );
  assert.deepEqual(registry.parseModelIds(null), []);
});

test("isValidLocalUrl allows only localhost/127.0.0.1 HTTP(S) URLs", () => {
  assert.equal(registry.isValidLocalUrl("http://127.0.0.1:3080"), true);
  assert.equal(registry.isValidLocalUrl("http://localhost:4096"), true);
  assert.equal(registry.isValidLocalUrl("https://evil.example.com"), false);
  assert.equal(registry.isValidLocalUrl("javascript:alert(1)"), false);
  assert.equal(registry.isValidLocalUrl("file:///etc/passwd"), false);
});

test("probeRunner detects a live local HTTP server and parses its models", async () => {
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ data: [{ id: "cloister-test-3b" }] }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    const res = await registry.probeRunner({
      id: "mlx",
      title: "MLX",
      port,
      modelsPath: "/v1/models",
      description: "test",
    });
    assert.equal(res.running, true);
    assert.deepEqual(res.models, ["cloister-test-3b"]);
  } finally {
    server.close();
  }
});
