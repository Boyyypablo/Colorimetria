import { NextResponse } from "next/server";
import { z } from "zod";
import {
  passwordResetNotice,
  requestPasswordReset,
} from "@/lib/auth/password-reset";
import { normalizeLocale, resolveMarketFromRequest } from "@/lib/i18n/locale";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const schema = z.object({
  email: z.string().trim().email(),
  locale: z.enum(["pt", "en"]).optional(),
});

export async function POST(request: Request) {
  const detected = resolveMarketFromRequest(request);
  const ip = clientIp(request);
  const rl = rateLimit(`pwd-forgot:${ip}`, 10, 15 * 60 * 1000);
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
        error: detected.locale === "en" ? "Invalid request." : "Dados inválidos.",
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
            ? "Enter a valid email address."
            : "Informe um e-mail válido.",
      },
      { status: 400 },
    );
  }

  const locale = normalizeLocale(parsed.data.locale) ?? detected.locale;
  const outcome = await requestPasswordReset({
    email: parsed.data.email,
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
    message: passwordResetNotice(locale),
  });
}
