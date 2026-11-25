import crypto from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import {
  EmailProviderError,
  sendVerificationCodeEmail,
  type SendVerificationEmailInput,
  type SendVerificationEmailResult,
} from "@/lib/email/mailer";

export const VERIFICATION_CODE_TTL_MS = 10 * 60 * 1000;
export const VERIFICATION_COOLDOWN_MS = 60 * 1000;
export const VERIFICATION_HOUR_MS = 60 * 60 * 1000;
export const VERIFICATION_MAX_PER_HOUR = 5;
export const VERIFICATION_MAX_ATTEMPTS = 5;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function generateSixDigitCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function resolveOtpPepper(secret?: string): string {
  return (
    secret ||
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "glowing-dev-otp-pepper"
  );
}

export function hashVerificationCode(
  email: string,
  code: string,
  secret?: string,
): string {
  const normalized = normalizeEmail(email);
  const cleanCode = code.trim();
  const pepper = resolveOtpPepper(secret);
  return crypto
    .createHmac("sha256", pepper)
    .update(`${normalized}:${cleanCode}`)
    .digest("hex");
}

export function verifyVerificationCodeHash(
  email: string,
  code: string,
  expectedHash: string,
  secret?: string,
): boolean {
  const clean = code.trim();
  if (!/^\d{6}$/.test(clean)) return false;
  const computed = hashVerificationCode(email, clean, secret);
  const a = Buffer.from(computed, "hex");
  const b = Buffer.from(expectedHash, "hex");
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

export function hashIpAddress(ip: string | null | undefined): string | null {
  if (!ip || ip === "unknown") return null;
  const pepper = resolveOtpPepper();
  return crypto
    .createHmac("sha256", pepper)
    .update(`ip:${ip}`)
    .digest("hex")
    .slice(0, 32);
}

export type RequestCodeOutcome =
  | {
      ok: true;
      expiresInSeconds: number;
      cooldownSeconds: number;
      devPreview: boolean;
    }
  | {
      ok: false;
      status: number;
      error: string;
      retryAfterSec?: number;
    };

export async function requestEmailVerificationCode(input: {
  email: string;
  name?: string | null;
  ip?: string | null;
  now?: Date;
  sendEmail?: (
    params: SendVerificationEmailInput,
  ) => Promise<SendVerificationEmailResult>;
}): Promise<RequestCodeOutcome> {
  const now = input.now ?? new Date();
  const email = normalizeEmail(input.email);

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existingUser) {
    return {
      ok: false,
      status: 409,
      error: "Já existe uma conta com este e-mail. Faça login.",
    };
  }

  const lastCode = await prisma.emailVerificationCode.findFirst({
    where: { email },
    orderBy: { createdAt: "desc" },
    select: { id: true, createdAt: true },
  });

  if (lastCode) {
    const elapsedMs = now.getTime() - lastCode.createdAt.getTime();
    if (elapsedMs < VERIFICATION_COOLDOWN_MS) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((VERIFICATION_COOLDOWN_MS - elapsedMs) / 1000),
      );
      return {
        ok: false,
        status: 429,
        error: `Aguarde ${retryAfterSec}s antes de solicitar um novo código.`,
        retryAfterSec,
      };
    }
  }

  const hourAgo = new Date(now.getTime() - VERIFICATION_HOUR_MS);
  const sentLastHour = await prisma.emailVerificationCode.count({
    where: {
      email,
      createdAt: { gte: hourAgo },
    },
  });

  if (sentLastHour >= VERIFICATION_MAX_PER_HOUR) {
    return {
      ok: false,
      status: 429,
      error:
        "Limite de envios atingido para este e-mail. Tente novamente mais tarde.",
      retryAfterSec: 600,
    };
  }

  const code = generateSixDigitCode();
  const codeHash = hashVerificationCode(email, code);
  const expiresAt = new Date(now.getTime() + VERIFICATION_CODE_TTL_MS);
  const ipHash = hashIpAddress(input.ip);

  // Invalida códigos anteriores não consumidos deste e-mail antes de criar o novo
  await prisma.emailVerificationCode.updateMany({
    where: { email, consumedAt: null },
    data: { consumedAt: now },
  });

  const created = await prisma.emailVerificationCode.create({
    data: {
      email,
      codeHash,
      expiresAt,
      attempts: 0,
      ipHash,
      createdAt: now,
    },
    select: { id: true },
  });

  const mailer = input.sendEmail ?? sendVerificationCodeEmail;
  try {
    const sendResult = await mailer({
      to: email,
      code,
      recipientName: input.name,
    });

    return {
      ok: true,
      expiresInSeconds: Math.round(VERIFICATION_CODE_TTL_MS / 1000),
      cooldownSeconds: Math.round(VERIFICATION_COOLDOWN_MS / 1000),
      devPreview: sendResult.devPreview,
    };
  } catch (err) {
    // Remove o código criado para não travar o cooldown caso o provedor falhe
    await prisma.emailVerificationCode
      .delete({ where: { id: created.id } })
      .catch(() => {});

    if (err instanceof EmailProviderError) {
      return {
        ok: false,
        status: err.status,
        error: err.message,
      };
    }

    return {
      ok: false,
      status: 503,
      error: "Envio de e-mail temporariamente indisponível.",
    };
  }
}

export type VerifyCodeOutcome =
  | { ok: true; codeId: string }
  | { ok: false; status: number; error: string };

/**
 * Valida o último código ativo para o e-mail, aplicando expiração e limite de 5 tentativas.
 * O consumo final (`consumedAt`) deve ser executado atomicamente na transação de criação da conta.
 */
export async function verifyEmailVerificationCode(input: {
  email: string;
  code: string;
  now?: Date;
}): Promise<VerifyCodeOutcome> {
  const now = input.now ?? new Date();
  const email = normalizeEmail(input.email);
  const cleanCode = input.code.trim();

  if (!/^\d{6}$/.test(cleanCode)) {
    return {
      ok: false,
      status: 400,
      error: "Informe o código de 6 dígitos enviado ao seu e-mail.",
    };
  }

  const record = await prisma.emailVerificationCode.findFirst({
    where: {
      email,
      consumedAt: null,
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!record) {
    return {
      ok: false,
      status: 400,
      error: "Código expirado ou inválido. Solicite um novo código.",
    };
  }

  if (record.attempts >= VERIFICATION_MAX_ATTEMPTS) {
    await prisma.emailVerificationCode.update({
      where: { id: record.id },
      data: { consumedAt: now },
    });
    return {
      ok: false,
      status: 429,
      error: "Muitas tentativas incorretas. Solicite um novo código.",
    };
  }

  const matches = verifyVerificationCodeHash(email, cleanCode, record.codeHash);
  if (!matches) {
    const nextAttempts = record.attempts + 1;
    const exhausted = nextAttempts >= VERIFICATION_MAX_ATTEMPTS;
    await prisma.emailVerificationCode.update({
      where: { id: record.id },
      data: {
        attempts: nextAttempts,
        ...(exhausted ? { consumedAt: now } : {}),
      },
    });

    if (exhausted) {
      return {
        ok: false,
        status: 429,
        error: "Muitas tentativas incorretas. Solicite um novo código.",
      };
    }

    const left = VERIFICATION_MAX_ATTEMPTS - nextAttempts;
    return {
      ok: false,
      status: 400,
      error: `Código incorreto. Você ainda tem ${left} ${left === 1 ? "tentativa" : "tentativas"}.`,
    };
  }

  return { ok: true, codeId: record.id };
}
