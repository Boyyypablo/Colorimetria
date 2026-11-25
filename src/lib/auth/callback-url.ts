/**
 * Valida `callbackUrl` de redirecionamento pós-login contra Open Redirect.
 * Aceita apenas caminhos relativos internos seguros (começando com `/`, sem `//`,
 * sem contrabarra, sem caracteres de controle e sem loops para `/login` ou `/register`).
 */
export function sanitizeCallbackUrl(
  raw: string | null | undefined,
  fallback = "/dashboard",
): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback;
  if (/[\r\n\t\0\\]/.test(trimmed)) return fallback;

  try {
    const base = new URL("https://glowing.internal");
    const resolved = new URL(trimmed, base);
    if (resolved.origin !== base.origin) return fallback;
    if (
      resolved.pathname === "/login" ||
      resolved.pathname.startsWith("/login/") ||
      resolved.pathname === "/register" ||
      resolved.pathname.startsWith("/register/")
    ) {
      return fallback;
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}
