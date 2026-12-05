import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { createAiProxyHandler } from "../../../scripts/ai-local-proxy.mjs";

const TEST_TOKEN = "token-secreto-para-teste-local-123456";

type MockResponse = {
  status: number;
  headers: Record<string, string | number>;
  body: string;
};

async function invokeHandler(
  handler: ReturnType<typeof createAiProxyHandler>,
  opts: {
    method: string;
    url: string;
    headers?: Record<string, string>;
    body?: string;
  },
): Promise<MockResponse> {
  const req = Readable.from(opts.body ? [Buffer.from(opts.body, "utf8")] : []) as Readable & {
    method: string;
    url: string;
    headers: Record<string, string>;
    socket: { remoteAddress: string };
  };
  req.method = opts.method;
  req.url = opts.url;
  req.headers = opts.headers ?? {};
  req.socket = { remoteAddress: "127.0.0.1" };

  let status = 200;
  let headers: Record<string, string | number> = {};
  let body = "";

  const res = {
    writeHead(code: number, hdrs?: Record<string, string | number>) {
      status = code;
      headers = hdrs ?? {};
    },
    end(chunk?: string | Buffer) {
      if (chunk) body += chunk.toString();
    },
  };

  await handler(req, res);
  return { status, headers, body };
}

describe("ai-local-proxy", () => {
  const captured: Array<{ url: string; body: Record<string, unknown> | null }> = [];

  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    const bodyText = typeof init?.body === "string" ? init.body : null;
    captured.push({
      url,
      body: bodyText ? (JSON.parse(bodyText) as Record<string, unknown>) : null,
    });

    if (url.endsWith("/api/version")) {
      return new Response(JSON.stringify({ version: "0.6.0-mock" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url.endsWith("/v1/chat/completions")) {
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                role: "assistant",
                content: "Para Inverno Brilhante, aposte em tons frios vivos.",
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response("Not found", { status: 404 });
  };

  const handler = createAiProxyHandler({
    token: TEST_TOKEN,
    ollamaHost: "http://127.0.0.1:11434",
    allowedModels: ["qwen2.5:7b"],
    fetchImpl: mockFetch,
  });

  it("responde /health sem exigir token", async () => {
    const res = await invokeHandler(handler, { method: "GET", url: "/health" });
    expect(res.status).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ ok: true, ollamaReachable: true });
  });

  it("bloqueia /v1/chat/completions sem token ou com token inválido (401)", async () => {
    const resNoAuth = await invokeHandler(handler, {
      method: "POST",
      url: "/v1/chat/completions",
      body: JSON.stringify({ model: "qwen2.5:7b", messages: [] }),
    });
    expect(resNoAuth.status).toBe(401);

    const resWrong = await invokeHandler(handler, {
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: "Bearer token-errado-1234567890" },
      body: JSON.stringify({ model: "qwen2.5:7b", messages: [] }),
    });
    expect(resWrong.status).toBe(401);
  });

  it("bloqueia rotas administrativas do Ollama mesmo com token válido (404)", async () => {
    const res = await invokeHandler(handler, {
      method: "POST",
      url: "/api/delete",
      headers: { authorization: `Bearer ${TEST_TOKEN}` },
      body: JSON.stringify({ name: "qwen2.5:7b" }),
    });
    expect(res.status).toBe(404);
  });

  it("rejeita modelo fora da allowlist (403)", async () => {
    const res = await invokeHandler(handler, {
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${TEST_TOKEN}` },
      body: JSON.stringify({
        model: "outro-modelo:latest",
        messages: [{ role: "user", content: "Oi" }],
      }),
    });
    expect(res.status).toBe(403);
  });

  it("encaminha /v1/chat/completions autenticado e força stream: false", async () => {
    captured.length = 0;
    const res = await invokeHandler(handler, {
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${TEST_TOKEN}` },
      body: JSON.stringify({
        model: "qwen2.5:7b",
        stream: true,
        messages: [{ role: "user", content: "Qual cor usar?" }],
      }),
    });

    expect(res.status).toBe(200);
    const data = JSON.parse(res.body) as {
      choices: Array<{ message: { content: string } }>;
    };
    expect(data.choices[0]?.message.content).toContain("Inverno Brilhante");
    expect(captured[0]?.url).toBe("http://127.0.0.1:11434/v1/chat/completions");
    expect(captured[0]?.body?.stream).toBe(false);
  });
});
