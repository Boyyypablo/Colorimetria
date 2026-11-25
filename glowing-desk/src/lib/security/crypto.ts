import crypto from "node:crypto";
import {
  getDeskAuthSecret,
  getDeskTotpEncryptionKey,
} from "@/lib/security/config";

const ENC_VERSION = "v1";

/**
 * Criptografa segredo TOTP com AES-256-GCM (IV aleatório 12 bytes + auth tag 16 bytes).
 */
export function encryptTotpSecret(
  plaintext: string,
  key: Buffer = getDeskTotpEncryptionKey(),
): string {
  if (key.length !== 32) {
    throw new Error("Chave AES-256-GCM deve ter 32 bytes.");
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${ENC_VERSION}:${iv.toString("base64url")}:${tag.toString("base64url")}:${ciphertext.toString("base64url")}`;
}

export function decryptTotpSecret(
  encoded: string,
  key: Buffer = getDeskTotpEncryptionKey(),
): string {
  if (key.length !== 32) {
    throw new Error("Chave AES-256-GCM deve ter 32 bytes.");
  }
  const parts = encoded.split(":");
  if (parts.length !== 4 || parts[0] !== ENC_VERSION) {
    throw new Error("Formato de segredo TOTP inválido.");
  }
  const iv = Buffer.from(parts[1]!, "base64url");
  const tag = Buffer.from(parts[2]!, "base64url");
  const ciphertext = Buffer.from(parts[3]!, "base64url");
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error("Parâmetros GCM inválidos.");
  }

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function hashSessionToken(
  rawToken: string,
  secret: string = getDeskAuthSecret(),
): string {
  return crypto
    .createHmac("sha256", secret)
    .update(`session:${rawToken}`)
    .digest("hex");
}

export function normalizeBackupCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function hashBackupCode(
  userId: string,
  rawCode: string,
  secret: string = getDeskAuthSecret(),
): string {
  const normalized = normalizeBackupCode(rawCode);
  return crypto
    .createHmac("sha256", secret)
    .update(`backup:${userId}:${normalized}`)
    .digest("hex");
}

export function verifyHashTimingSafe(
  computedHex: string,
  expectedHex: string,
): boolean {
  const a = Buffer.from(computedHex, "hex");
  const b = Buffer.from(expectedHex, "hex");
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function hashLockoutKey(
  scope: "email" | "ip",
  value: string,
  secret: string = getDeskAuthSecret(),
): string {
  const norm = scope === "email" ? value.trim().toLowerCase() : value.trim();
  return crypto
    .createHmac("sha256", secret)
    .update(`lockout:${scope}:${norm}`)
    .digest("hex");
}

export function hashIpForAudit(
  ip: string | null | undefined,
  secret: string = getDeskAuthSecret(),
): string | null {
  if (!ip || ip === "unknown") return null;
  return crypto
    .createHmac("sha256", secret)
    .update(`audit-ip:${ip.trim()}`)
    .digest("hex")
    .slice(0, 32);
}
