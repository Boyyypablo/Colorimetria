import { NextResponse } from "next/server";
import { z } from "zod";
import { confirmPasswordReset } from "@/lib/auth/password-reset";
import { normalizeLocale, resolveMarketFromRequest } from "@/lib/i18n/locale";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const schema = z.object({
  email: z.string().trim().email(),
  code: z.string().trim().regex(/^\d{6}$/),
  password: z.string().min(8).max(128),
  locale: z.enum(["pt", "en"]).optional(),
});

export async function POST(request: Request) {
  const detected = resolveMarketFromRequest(request);
  const ip = clientIp(request);
  const rl = rateLimit(`pwd-reset-confirm:${ip}`, 12, 15 * 60 * 1000);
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
            ? "Check the code and choose a password with at least 8 characters."
            : "Confira o código e escolha uma senha com pelo menos 8 caracteres.",
      },
      { status: 400 },
    );
  }

  const locale = normalizeLocale(parsed.data.locale) ?? detected.locale;
  const outcome = await confirmPasswordReset({
    email: parsed.data.email,
    code: parsed.data.code,
    password: parsed.data.password,
    locale,
  });

  if (!outcome.ok) {
    return NextResponse.json(
      { error: outcome.error },
      { status: outcome.status },
    );
  }

  return NextResponse.json({ ok: true });
}
