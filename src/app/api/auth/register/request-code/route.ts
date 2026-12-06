import { NextResponse } from "next/server";
import { z } from "zod";
import { requestEmailVerificationCode } from "@/lib/auth/email-verification";
import { normalizeLocale, resolveMarketFromRequest } from "@/lib/i18n/locale";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { redactSecrets } from "@/lib/security/redact";

export const runtime = "nodejs";

const schema = z.object({
  email: z.string().trim().email(),
  name: z.string().trim().max(80).optional().or(z.literal("")),
  locale: z.enum(["pt", "en"]).optional(),
});

export async function POST(request: Request) {
  const detected = resolveMarketFromRequest(request);
  try {
    const ip = clientIp(request);
    const rl = rateLimit(`register-otp:${ip}`, 10, 15 * 60 * 1000);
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

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          error:
            detected.locale === "en" ? "Invalid request." : "Dados inválidos.",
        },
        { status: 400 },
      );
    }

    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            detected.locale === "en"
              ? "Enter a valid email address to receive your code."
              : "Informe um e-mail válido para receber o código.",
        },
        { status: 400 },
      );
    }

    const locale = normalizeLocale(parsed.data.locale) ?? detected.locale;
    const outcome = await requestEmailVerificationCode({
      email: parsed.data.email,
      name: parsed.data.name || null,
      ip,
      locale,
    });

    if (!outcome.ok) {
      return NextResponse.json(
        { error: outcome.error },
        {
          status: outcome.status,
          ...(outcome.retryAfterSec
            ? { headers: { "Retry-After": String(outcome.retryAfterSec) } }
            : {}),
        },
      );
    }

    return NextResponse.json({
      ok: true,
      expiresInSeconds: outcome.expiresInSeconds,
      cooldownSeconds: outcome.cooldownSeconds,
      ...(outcome.devPreview ? { devPreview: true } : {}),
    });
  } catch (err) {
    console.error(
      "[auth/request-code] falhou",
      redactSecrets(err instanceof Error ? `${err.name}: ${err.message}` : String(err)).slice(0, 300),
    );
    return NextResponse.json(
      {
        error:
          detected.locale === "en"
            ? "We couldn't send the verification code."
            : "Não foi possível enviar o código de verificação.",
      },
      { status: 500 },
    );
  }
}
