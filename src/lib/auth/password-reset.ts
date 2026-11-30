import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db/prisma";
import {
  EmailProviderError,
  sendVerificationCodeEmail,
  type SendVerificationEmailInput,
  type SendVerificationEmailResult,
} from "@/lib/email/mailer";
import type { AppLocale } from "@/lib/i18n/locale";
import { rateLimit } from "@/lib/rate-limit";
import {
  VERIFICATION_CODE_TTL_MS,
  VERIFICATION_COOLDOWN_MS,
  VERIFICATION_HOUR_MS,
  VERIFICATION_MAX_PER_HOUR,
  generateSixDigitCode,
  hashIpAddress,
  hashVerificationCode,
  normalizeEmail,
  verifyEmailVerificationCode,
} from "@/lib/auth/email-verification";

/** Chave separada do código de cadastro, para os dois fluxos não se apagarem. */
export function resetStorageEmail(email: string): string {
  return `reset:${normalizeEmail(email)}`;
}

export function passwordResetNotice(locale?: AppLocale): string {
  return locale === "en"
    ? "If an account exists for this email, we sent a 6-digit code. It lasts 10 minutes."
    : "Se existir uma conta com esse e-mail, enviamos um código de 6 dígitos. Ele vale por 10 minutos.";
}

type Fail = { ok: false; status: number; error: string; retryAfterSec?: number };

export async function requestPasswordReset(input: {
  email: string;
  ip?: string | null;
  locale?: AppLocale;
  now?: Date;
  sendEmail?: (
    params: SendVerificationEmailInput,
  ) => Promise<SendVerificationEmailResult>;
}): Promise<{ ok: true } | Fail> {
  const now = input.now ?? new Date();
  const email = normalizeEmail(input.email);
  const isEn = input.locale === "en";
  const storageEmail = resetStorageEmail(email);

  const pace = rateLimit(
    `pwd-reset:${storageEmail}`,
    1,
    VERIFICATION_COOLDOWN_MS,
  );
  const hour = rateLimit(
    `pwd-reset-hour:${storageEmail}`,
    VERIFICATION_MAX_PER_HOUR,
    VERIFICATION_HOUR_MS,
  );
  const blocked = !pace.ok ? pace : !hour.ok ? hour : null;
  if (blocked && !blocked.ok) {
    return {
      ok: false,
      status: 429,
      retryAfterSec: blocked.retryAfterSec,
      error: isEn
        ? `Please wait ${blocked.retryAfterSec}s before requesting a new code.`
        : `Aguarde ${blocked.retryAfterSec}s antes de solicitar um novo código.`,
    };
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true },
  });
  if (!user) return { ok: true };

  const code = generateSixDigitCode();
  const codeHash = hashVerificationCode(storageEmail, code);
  const expiresAt = new Date(now.getTime() + VERIFICATION_CODE_TTL_MS);

  await prisma.emailVerificationCode.updateMany({
    where: { email: storageEmail, consumedAt: null },
    data: { consumedAt: now },
  });

  const created = await prisma.emailVerificationCode.create({
    data: {
      email: storageEmail,
      codeHash,
      expiresAt,
      attempts: 0,
      ipHash: hashIpAddress(input.ip),
      createdAt: now,
    },
    select: { id: true },
  });

  const mailer = input.sendEmail ?? sendVerificationCodeEmail;
  try {
    await mailer({
      to: email,
      code,
      recipientName: user.name,
      locale: input.locale ?? "pt",
      purpose: "reset",
    });
    return { ok: true };
  } catch (err) {
    await prisma.emailVerificationCode
      .delete({ where: { id: created.id } })
      .catch(() => {});
    console.error(
      "[password-reset] envio falhou",
      err instanceof EmailProviderError ? err.status : "unknown",
    );
    return { ok: true };
  }
}

class CodeAlreadyConsumedError extends Error {}

export async function confirmPasswordReset(input: {
  email: string;
  code: string;
  password: string;
  locale?: AppLocale;
}): Promise<{ ok: true } | Fail> {
  const email = normalizeEmail(input.email);
  const isEn = input.locale === "en";
  const password = input.password;

  if (password.length < 8 || password.length > 128) {
    return {
      ok: false,
      status: 400,
      error: isEn
        ? "Password must be between 8 and 128 characters."
        : "A senha precisa ter entre 8 e 128 caracteres.",
    };
  }

  const verification = await verifyEmailVerificationCode({
    email: resetStorageEmail(email),
    code: input.code,
    locale: input.locale,
  });
  if (!verification.ok) return verification;

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (!user) {
    return {
      ok: false,
      status: 400,
      error: isEn
        ? "Code expired or invalid. Please request a new code."
        : "Código expirado ou inválido. Solicite um novo código.",
    };
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const now = new Date();

  try {
    await prisma.$transaction(async (tx) => {
      const consumed = await tx.emailVerificationCode.updateMany({
        where: {
          id: verification.codeId,
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) throw new CodeAlreadyConsumedError();
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash },
      });
    });
  } catch (err) {
    if (err instanceof CodeAlreadyConsumedError) {
      return {
        ok: false,
        status: 400,
        error: isEn
          ? "Code expired or invalid. Please request a new code."
          : "Código expirado ou inválido. Solicite um novo código.",
      };
    }
    throw err;
  }

  return { ok: true };
}
