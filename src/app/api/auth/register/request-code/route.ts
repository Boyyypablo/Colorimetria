import { NextResponse } from "next/server";
import { z } from "zod";
import { requestEmailVerificationCode } from "@/lib/auth/email-verification";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const schema = z.object({
  email: z.string().trim().email(),
  name: z.string().trim().max(80).optional().or(z.literal("")),
});

export async function POST(request: Request) {
  try {
    const ip = clientIp(request);
    const rl = rateLimit(`register-otp:${ip}`, 10, 15 * 60 * 1000);
    if (!rl.ok) {
      return NextResponse.json(
        { error: "Muitas tentativas. Aguarde alguns minutos." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }

    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Informe um e-mail válido para receber o código." },
        { status: 400 },
      );
    }

    const outcome = await requestEmailVerificationCode({
      email: parsed.data.email,
      name: parsed.data.name || null,
      ip,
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
  } catch {
    return NextResponse.json(
      { error: "Não foi possível enviar o código de verificação." },
      { status: 500 },
    );
  }
}
