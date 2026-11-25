/**
 * Proteção estrita contra CSRF em mutações (POST / PATCH / DELETE).
 * Exige que o cabeçalho `Origin` corresponda exatamente ao host da requisição.
 */
export function verifySameOriginRequest(request: Request): {
  ok: true;
} | {
  ok: false;
  reason: string;
} {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return { ok: true };
  }

  const originHeader = request.headers.get("origin");
  if (!originHeader) {
    return { ok: false, reason: "Cabeçalho Origin ausente." };
  }

  let originUrl: URL;
  try {
    originUrl = new URL(originHeader);
  } catch {
    return { ok: false, reason: "Origin inválido." };
  }

  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  const hostHeader = request.headers.get("host")?.trim().toLowerCase();
  const requestHost = (() => {
    try {
      return new URL(request.url).host.toLowerCase();
    } catch {
      return "";
    }
  })();

  const expectedHost = forwardedHost || hostHeader || requestHost;
  if (!expectedHost) {
    return { ok: false, reason: "Host não identificado." };
  }

  if (originUrl.host.toLowerCase() !== expectedHost) {
    return { ok: false, reason: "Origem não autorizada." };
  }

  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto && originUrl.protocol !== `${forwardedProto}:`) {
    return { ok: false, reason: "Protocolo da origem divergente." };
  }

  return { ok: true };
}

export function extractClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim() || "unknown";
  const real = request.headers.get("x-real-ip");
  if (real) return real.trim();
  return "unknown";
}
