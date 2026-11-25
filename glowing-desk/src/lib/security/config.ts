import crypto from "node:crypto";

export const DESK_SESSION_MAX_MS = 12 * 60 * 60 * 1000; // 12 horas
export const DESK_SESSION_IDLE_MS = 2 * 60 * 60 * 1000; // 2 horas inatividade
export const DESK_LOCKOUT_WINDOW_MS = 15 * 60 * 1000; // 15 minutos
export const DESK_LOCKOUT_MAX_FAILURES = 5;

export class DeskConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DeskConfigError";
  }
}

/**
 * Segredo exclusivo do glowing-desk — NUNCA reutiliza AUTH_SECRET do site das clientes.
 */
export function getDeskAuthSecret(): string {
  const secret = process.env.DESK_AUTH_SECRET?.trim();
  if (secret && secret.length >= 16) {
    return secret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new DeskConfigError("DESK_AUTH_SECRET não configurado.");
  }
  return "dev-only-glowing-desk-auth-secret-do-not-use-in-prod";
}

/**
 * Chave de 32 bytes para AES-256-GCM dos segredos TOTP.
 * Usa DESK_TOTP_ENCRYPTION_KEY quando definida ou deriva via HKDF-SHA256 de DESK_AUTH_SECRET.
 */
export function getDeskTotpEncryptionKey(): Buffer {
  const explicit = process.env.DESK_TOTP_ENCRYPTION_KEY?.trim();
  if (explicit) {
    if (/^[0-9a-f]{64}$/i.test(explicit)) {
      return Buffer.from(explicit, "hex");
    }
    return crypto.createHash("sha256").update(explicit, "utf8").digest();
  }
  const authSecret = getDeskAuthSecret();
  return Buffer.from(
    crypto.hkdfSync(
      "sha256",
      Buffer.from(authSecret, "utf8"),
      Buffer.from("glowing-desk-salt-v1", "utf8"),
      Buffer.from("glowing-desk-totp-aes-256-gcm-v1", "utf8"),
      32,
    ),
  );
}

export function getDeskSessionCookieName(): string {
  return process.env.NODE_ENV === "production"
    ? "__Host-glowing_desk_session"
    : "glowing_desk_session";
}

export function isSecureCookieEnv(): boolean {
  return process.env.NODE_ENV === "production";
}

export function paymentsEnabled(): boolean {
  return process.env.PAYMENTS_ENABLED === "true";
}
