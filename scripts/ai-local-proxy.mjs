#!/usr/bin/env node
/**
 * Proxy HTTP autenticado na frente do Ollama local.
 *
 * Expõe APENAS rotas seguras compatíveis com OpenAI:
 * - GET  /health               (status leve; não exige token)
 * - GET  /v1/models            (exige Authorization: Bearer <token>)
 * - POST /v1/chat/completions  (exige Authorization: Bearer <token>)
 *
 * Bloqueia rotas administrativas do Ollama (/api/pull, /api/delete, /api/create, etc.).
 *
 * Uso:
 *   npm run ai:server
 */

import http from "node:http";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const MAX_BODY_BYTES = 256 * 1024;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQ = 40;

function cleanEnv(value) {
  return String(value ?? "")
    .trim()
    .replace(/^["']|["']$/g, "");
}

function sha256(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

function tokensEqual(provided, expected) {
  if (!provided || !expected) return false;
  return crypto.timingSafeEqual(sha256(provided), sha256(expected));
}

function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (typeof header !== "string") return "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readRawBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("BODY_TOO_LARGE"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function parseAllowedModels(raw) {
  return cleanEnv(raw)
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
}

/**
 * Cria o handler HTTP autenticado para o Ollama local.
 * Exportado para permitir testes unitários sem abrir sockets.
 *
 * @param {{
 *   token: string;
 *   ollamaHost?: string;
 *   allowedModels?: string[];
 *   timeoutMs?: number;
 *   maxReqPerMin?: number;
 *   fetchImpl?: typeof fetch;
 * }} opts
 */
export function createAiProxyHandler(opts) {
  const token = cleanEnv(opts.token);
  const ollamaHost = cleanEnv(opts.ollamaHost || "http://127.0.0.1:11434").replace(
    /\/$/,
    "",
  );
  const allowedModels = opts.allowedModels ?? [];
  const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : 55_000;
  const maxReqPerMin =
    Number(opts.maxReqPerMin) > 0 ? Number(opts.maxReqPerMin) : RATE_LIMIT_MAX_REQ;
  const doFetch = opts.fetchImpl ?? fetch;

  const rateBuckets = new Map();

  function checkRateLimit(req) {
    const ip =
      String(req.headers["cf-connecting-ip"] || "").trim() ||
      String(req.headers["x-forwarded-for"] || "")
        .split(",")[0]
        .trim() ||
      req.socket?.remoteAddress ||
      "local";

    const now = Date.now();
    const bucket = rateBuckets.get(ip);
    if (!bucket || now - bucket.start >= RATE_LIMIT_WINDOW_MS) {
      rateBuckets.set(ip, { start: now, count: 1 });
      return true;
    }
    if (bucket.count >= maxReqPerMin) return false;
    bucket.count += 1;
    return true;
  }

  return async function handleAiProxyRequest(req, res) {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    const pathname = url.pathname;
    const method = (req.method || "GET").toUpperCase();

    if (method === "GET" && pathname === "/health") {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 3000);
        const probe = await doFetch(`${ollamaHost}/api/version`, {
          signal: ctrl.signal,
        });
        clearTimeout(timer);
        sendJson(res, 200, { ok: true, ollamaReachable: probe.ok });
      } catch {
        sendJson(res, 200, { ok: true, ollamaReachable: false });
      }
      return;
    }

    const isAllowedRoute =
      (method === "POST" && pathname === "/v1/chat/completions") ||
      (method === "GET" && pathname === "/v1/models");

    if (!isAllowedRoute) {
      sendJson(res, 404, { error: "Rota não permitida neste proxy." });
      return;
    }

    if (!checkRateLimit(req)) {
      sendJson(res, 429, { error: "Muitas requisições. Aguarde um momento." });
      return;
    }

    const providedToken = extractBearerToken(req);
    if (!tokensEqual(providedToken, token)) {
      sendJson(res, 401, { error: "Token inválido ou ausente." });
      return;
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);

    try {
      if (method === "GET" && pathname === "/v1/models") {
        const upstream = await doFetch(`${ollamaHost}/v1/models`, {
          method: "GET",
          signal: ctrl.signal,
        });
        const text = await upstream.text();
        res.writeHead(upstream.status, {
          "Content-Type":
            upstream.headers.get("content-type") || "application/json",
          "Cache-Control": "no-store",
        });
        res.end(text);
        return;
      }

      // POST /v1/chat/completions
      let rawBody;
      try {
        rawBody = await readRawBody(req, MAX_BODY_BYTES);
      } catch (err) {
        if (err instanceof Error && err.message === "BODY_TOO_LARGE") {
          sendJson(res, 413, { error: "Payload muito grande." });
          return;
        }
        throw err;
      }

      let parsed;
      try {
        parsed = JSON.parse(rawBody);
      } catch {
        sendJson(res, 400, { error: "JSON inválido." });
        return;
      }

      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        sendJson(res, 400, { error: "Corpo da requisição inválido." });
        return;
      }

      if (
        allowedModels.length > 0 &&
        typeof parsed.model === "string" &&
        !allowedModels.includes(parsed.model)
      ) {
        sendJson(res, 403, { error: "Modelo não permitido neste servidor." });
        return;
      }

      // Força stream: false para compatibilidade com a rota serverless do chat
      const forwardPayload = JSON.stringify({
        ...parsed,
        stream: false,
      });

      const upstream = await doFetch(`${ollamaHost}/v1/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: forwardPayload,
        signal: ctrl.signal,
      });

      const text = await upstream.text();
      res.writeHead(upstream.status, {
        "Content-Type":
          upstream.headers.get("content-type") || "application/json",
        "Cache-Control": "no-store",
      });
      res.end(text);
    } catch (err) {
      const isAbort = err instanceof Error && err.name === "AbortError";
      sendJson(res, isAbort ? 504 : 502, {
        error: isAbort
          ? "Tempo limite excedido aguardando o Ollama local."
          : "Não foi possível conectar ao Ollama local. Verifique se o Ollama está aberto.",
      });
    } finally {
      clearTimeout(timer);
    }
  };
}

/**
 * Cria o servidor proxy autenticado para o Ollama local.
 *
 * @param {{
 *   token: string;
 *   ollamaHost?: string;
 *   allowedModels?: string[];
 *   timeoutMs?: number;
 *   maxReqPerMin?: number;
 *   fetchImpl?: typeof fetch;
 * }} opts
 * @returns {http.Server}
 */
export function createAiProxyServer(opts) {
  return http.createServer(createAiProxyHandler(opts));
}

function isMainModule() {
  if (!process.argv[1]) return false;
  return path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
}

if (isMainModule()) {
  dotenv.config({ path: ".env" });
  dotenv.config({ path: ".env.local", override: true });

  const token =
    cleanEnv(process.env.AI_PROXY_TOKEN) ||
    cleanEnv(process.env.CONSULTANT_CHAT_AI_API_KEY) ||
    cleanEnv(process.env.OPENAI_API_KEY);

  if (token.length < 16) {
    console.error("ERRO: Defina um token forte (>= 16 caracteres) em AI_PROXY_TOKEN ou CONSULTANT_CHAT_AI_API_KEY no .env.");
    console.error('Gere um token com: node -e "console.log(require(\'crypto\').randomBytes(24).toString(\'hex\'))"');
    process.exit(1);
  }

  const host = cleanEnv(process.env.AI_PROXY_HOST) || "127.0.0.1";
  const port = Number(process.env.AI_PROXY_PORT) || 11435;
  const ollamaHost =
    cleanEnv(process.env.OLLAMA_HOST) || "http://127.0.0.1:11434";
  const allowedModels = parseAllowedModels(process.env.AI_PROXY_ALLOWED_MODELS);

  const server = createAiProxyServer({
    token,
    ollamaHost,
    allowedModels,
  });

  server.listen(port, host, () => {
    console.log(`[ai-proxy] Rodando em http://${host}:${port}`);
    console.log(`[ai-proxy] Encaminhando para Ollama em ${ollamaHost}`);
    console.log(
      `[ai-proxy] Modelos permitidos: ${
        allowedModels.length > 0 ? allowedModels.join(", ") : "qualquer modelo instalado"
      }`,
    );
    console.log("[ai-proxy] Rotas ativas: GET /health, GET /v1/models, POST /v1/chat/completions");
  });
}
