import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Aviso assinado do painel (glowing-desk) para o app da cliente: "a consultora
 * respondeu na conversa X". O app da cliente decide se manda e-mail.
 * Cópia idêntica nos dois apps (ver shared-copies.test.ts).
 */
export const DESK_NOTIFY_PATH = "/api/internal/desk/reply-notify";
export const DESK_NOTIFY_HEADER = "x-glowing-desk-signature";
/** Janela aceita entre o carimbo de tempo da assinatura e o relógio local. */
export const DESK_NOTIFY_MAX_SKEW_SECONDS = 300;
const MIN_SECRET_LENGTH = 32;

/** Segredo compartilhado (`DESK_NOTIFY_SECRET`, 32+ caracteres). Sem ele, o aviso fica desligado. */
export function deskNotifySecret(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const secret = env.DESK_NOTIFY_SECRET?.trim();
  return secret && secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

function mac(secret: string, timestamp: number, body: string): Buffer {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest();
}

/** Valor do cabeçalho: `t=<unix>,v1=<hmac-sha256 hex de "t.body">`. */
export function signDeskNotify(
  secret: string,
  body: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): string {
  return `t=${nowSeconds},v1=${mac(secret, nowSeconds, body).toString("hex")}`;
}

export function verifyDeskNotify(
  secret: string,
  header: string | null | undefined,
  body: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): boolean {
  if (!header) return false;
  const match = /^t=(\d{1,12}),v1=([0-9a-f]{64})$/.exec(header.trim());
  if (!match) return false;
  const timestamp = Number(match[1]);
  if (Math.abs(nowSeconds - timestamp) > DESK_NOTIFY_MAX_SKEW_SECONDS) return false;
  const expected = mac(secret, timestamp, body);
  const received = Buffer.from(match[2]!, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}
