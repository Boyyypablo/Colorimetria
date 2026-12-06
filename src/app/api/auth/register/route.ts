import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  normalizeEmail,
  verifyEmailVerificationCode,
} from "@/lib/auth/email-verification";
import { prisma } from "@/lib/db/prisma";
import { normalizeLocale, resolveMarketFromRequest } from "@/lib/i18n/locale";
import { BR_UFS, parseBirthDateInput } from "@/lib/user-profile";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { saveUserImage } from "@/lib/storage/local";
import { redactSecrets } from "@/lib/security/redact";

const schema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
  name: z.string().trim().min(2).max(80),
  verificationCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Informe o código de 6 dígitos."),
  locale: z.enum(["pt", "en"]).optional(),
  city: z.string().trim().min(2).max(80).optional().or(z.literal("")),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .refine(
      (v) => !v || (BR_UFS as readonly string[]).includes(v) || v.length <= 40,
      "UF inválida",
    )
    .optional()
    .or(z.literal("")),
  birthDate: z.string().optional().or(z.literal("")),
  about: z.string().trim().max(500).optional().or(z.literal("")),
  avatarDataUrl: z.string().max(2_100_000).optional().or(z.literal("")),
  lgpdConsent: z.literal(true),
});

function parseDataUrl(dataUrl: string): { buffer: Buffer; ext: string } | null {
  const m = /^data:(image\/(jpeg|jpg|png|webp));base64,(.+)$/i.exec(dataUrl);
  if (!m) return null;
  const mime = m[2]!.toLowerCase();
  const ext = mime === "jpg" || mime === "jpeg" ? "jpg" : mime;
  try {
    const buffer = Buffer.from(m[3]!, "base64");
    if (buffer.length < 32 || buffer.length > 1.5 * 1024 * 1024) return null;
    return { buffer, ext };
  } catch {
    return null;
  }
}

class CodeAlreadyConsumedError extends Error {
  constructor() {
    super("CODE_ALREADY_CONSUMED");
  }
}

export async function POST(request: Request) {
  const detected = resolveMarketFromRequest(request);
  try {
    const rl = rateLimit(`register:${clientIp(request)}`, 10, 15 * 60 * 1000);
    if (!rl.ok) {
      return NextResponse.json(
        {
          error:
            detected.locale === "en"
              ? "Too many attempts. Please wait a few minutes."
              : "Muitas tentativas. Aguarde alguns minutos.",
        },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
      );
    }

    const body = await request.json();
    const parsed = schema.safeParse(body);
    const locale =
      normalizeLocale(
        typeof body === "object" && body !== null && "locale" in body
          ? String((body as { locale?: unknown }).locale ?? "")
          : null,
      ) ?? detected.locale;
    const isEn = locale === "en";

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: isEn
            ? "Invalid details. Fill in name, email, password (8+ chars), 6-digit code, and accept the privacy terms."
            : "Dados inválidos. Preencha nome, e-mail, senha (8+), código de 6 dígitos e aceite o termo.",
        },
        { status: 400 },
      );
    }

    const email = normalizeEmail(parsed.data.email);
    const birthDate = parsed.data.birthDate
      ? parseBirthDateInput(parsed.data.birthDate)
      : null;
    if (parsed.data.birthDate && !birthDate) {
      return NextResponse.json(
        {
          error: isEn ? "Invalid birth date." : "Data de nascimento inválida.",
        },
        { status: 400 },
      );
    }

    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) {
      return NextResponse.json(
        {
          error: isEn
            ? "An account with this email already exists. Please sign in."
            : "Já existe uma conta com este e-mail. Faça login.",
        },
        { status: 409 },
      );
    }

    const verification = await verifyEmailVerificationCode({
      email,
      code: parsed.data.verificationCode,
      locale,
    });
    if (!verification.ok) {
      return NextResponse.json(
        { error: verification.error },
        { status: verification.status },
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const now = new Date();

    let user: { id: string };
    try {
      user = await prisma.$transaction(async (tx) => {
        const consumed = await tx.emailVerificationCode.updateMany({
          where: {
            id: verification.codeId,
            consumedAt: null,
            expiresAt: { gt: now },
          },
          data: { consumedAt: now },
        });
        if (consumed.count !== 1) {
          throw new CodeAlreadyConsumedError();
        }

        return tx.user.create({
          data: {
            email,
            name: parsed.data.name,
            passwordHash,
            emailVerifiedAt: now,
            lgpdConsentAt: now,
            role: "USER",
            city: parsed.data.city?.trim() || null,
            state: parsed.data.state?.trim() || null,
            about: parsed.data.about?.trim() || null,
            birthDate,
          },
          select: { id: true },
        });
      });
    } catch (err) {
      if (err instanceof CodeAlreadyConsumedError) {
        return NextResponse.json(
          {
            error: isEn
              ? "Code expired or already used. Please request a new code."
              : "Código expirado ou já utilizado. Solicite um novo código.",
          },
          { status: 400 },
        );
      }
      throw err;
    }

    if (parsed.data.avatarDataUrl) {
      const parsedImg = parseDataUrl(parsed.data.avatarDataUrl);
      if (parsedImg) {
        const avatarPath = await saveUserImage(
          user.id,
          parsedImg.buffer,
          parsedImg.ext,
        );
        await prisma.user.update({
          where: { id: user.id },
          data: { avatarPath },
        });
      }
    }

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    console.error(
      "[auth/register] falhou",
      redactSecrets(err instanceof Error ? `${err.name}: ${err.message}` : String(err)).slice(0, 300),
    );
    return NextResponse.json(
      {
        error:
          detected.locale === "en"
            ? "We couldn't create your account."
            : "Não foi possível criar a conta.",
      },
      { status: 500 },
    );
  }
}
