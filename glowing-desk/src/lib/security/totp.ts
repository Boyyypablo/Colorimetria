import crypto from "node:crypto";
import QRCode from "qrcode";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BACKUP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem 0/O/1/I

export const TOTP_PERIOD_SEC = 30;
export const TOTP_DIGITS = 6;

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) {
      throw new Error("Segredo Base32 inválido.");
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

export function generateTotpBase32Secret(byteLength = 20): string {
  return base32Encode(crypto.randomBytes(byteLength));
}

export function computeHotp(secretBytes: Buffer, counter: number): string {
  const counterBuf = Buffer.alloc(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  counterBuf.writeUInt32BE(high, 0);
  counterBuf.writeUInt32BE(low, 4);

  const hmac = crypto
    .createHmac("sha1", secretBytes)
    .update(counterBuf)
    .digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const binary =
    ((hmac[offset]! & 0x7f) << 24) |
    ((hmac[offset + 1]! & 0xff) << 16) |
    ((hmac[offset + 2]! & 0xff) << 8) |
    (hmac[offset + 3]! & 0xff);

  const otp = binary % 10 ** TOTP_DIGITS;
  return String(otp).padStart(TOTP_DIGITS, "0");
}

export function getTotpStep(timestampMs: number = Date.now()): number {
  return Math.floor(timestampMs / 1000 / TOTP_PERIOD_SEC);
}

export function generateTotpCode(
  secretBase32: string,
  timestampMs: number = Date.now(),
): string {
  const secretBytes = base32Decode(secretBase32);
  return computeHotp(secretBytes, getTotpStep(timestampMs));
}

/**
 * Valida código TOTP RFC 6238 (SHA-1, 6 dígitos, período 30s, janela ±1)
 * com proteção anti-replay via `lastStep`.
 */
export function verifyTotpCode(input: {
  secretBase32: string;
  code: string;
  timestampMs?: number;
  lastStep?: number | null;
  window?: number;
}): { ok: true; step: number } | { ok: false; reason: "invalid" | "replay" } {
  const cleanCode = input.code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(cleanCode)) {
    return { ok: false, reason: "invalid" };
  }

  let secretBytes: Buffer;
  try {
    secretBytes = base32Decode(input.secretBase32);
  } catch {
    return { ok: false, reason: "invalid" };
  }

  const currentStep = getTotpStep(input.timestampMs ?? Date.now());
  const window = input.window ?? 1;
  const inputBuf = Buffer.from(cleanCode, "utf8");

  let matchedStep: number | null = null;
  for (let offset = -window; offset <= window; offset += 1) {
    const step = currentStep + offset;
    if (step < 0) continue;
    const expected = computeHotp(secretBytes, step);
    const expectedBuf = Buffer.from(expected, "utf8");
    if (crypto.timingSafeEqual(inputBuf, expectedBuf)) {
      matchedStep = step;
      break;
    }
  }

  if (matchedStep === null) {
    return { ok: false, reason: "invalid" };
  }

  if (
    typeof input.lastStep === "number" &&
    matchedStep <= input.lastStep
  ) {
    return { ok: false, reason: "replay" };
  }

  return { ok: true, step: matchedStep };
}

export function buildOtpAuthUri(input: {
  issuer?: string;
  accountName: string;
  secretBase32: string;
}): string {
  const issuer = input.issuer || "Glowing Desk";
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(input.accountName)}`;
  const params = new URLSearchParams({
    secret: input.secretBase32,
    issuer,
    algorithm: "SHA1",
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SEC),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export async function generateQrCodeDataUrl(otpAuthUri: string): Promise<string> {
  return QRCode.toDataURL(otpAuthUri, {
    width: 240,
    margin: 2,
    color: {
      dark: "#1a1208",
      light: "#fffdf9",
    },
  });
}

export function generateBackupCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    let raw = "";
    for (let j = 0; j < 8; j += 1) {
      raw += BACKUP_ALPHABET[crypto.randomInt(0, BACKUP_ALPHABET.length)]!;
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4)}`);
  }
  return codes;
}
