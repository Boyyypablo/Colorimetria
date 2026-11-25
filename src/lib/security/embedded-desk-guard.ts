/**
 * Isolamento do app público das clientes:
 * `/consultant`, `/consultant/*`, `/api/consultant` e `/api/consultant/*`
 * retornam 404 por padrão (quando `ENABLE_EMBEDDED_CONSULTANT_DESK !== "true"`),
 * mantendo o atendimento da equipe isolado no app dedicado `glowing-desk/`.
 */

export function isEmbeddedConsultantDeskPath(pathname: string): boolean {
  return (
    pathname === "/consultant" ||
    pathname.startsWith("/consultant/") ||
    pathname === "/api/consultant" ||
    pathname.startsWith("/api/consultant/")
  );
}

export function isEmbeddedConsultantApiPath(pathname: string): boolean {
  return (
    pathname === "/api/consultant" || pathname.startsWith("/api/consultant/")
  );
}

export function shouldBlockEmbeddedConsultantDesk(
  pathname: string,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (!isEmbeddedConsultantDeskPath(pathname)) return false;
  return env.ENABLE_EMBEDDED_CONSULTANT_DESK !== "true";
}
