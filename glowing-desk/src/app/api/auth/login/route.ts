import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { writeStaffAuditLog } from "@/lib/security/audit";
import {
  extractClientIp,
  verifySameOriginRequest,
} from "@/lib/security/csrf";
import {
  buildLockoutKeyHashes,
  checkStaffLockout,
  clearStaffAuthFailures,
  recordStaffAuthFailure,
} from "@/lib/security/lockout";
import {
  createDeskSession,
  isStaffRole,
  setDeskSessionCookie,
} from "@/lib/security/session";

export const runtime = "nodejs";

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(200),
});

// Hash dummy para equalizar tempo quando o usuário não existe ou não é staff
const DUMMY_BCRYPT_HASH =
  "$2b$12$C6UzMDM.H6dfI/f/IKcEeO7H4Q4o6R1o8v1Q2E5h0p1w9x3y5z7a2";

export async function POST(request: Request) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 403 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Credenciais inválidas." },
      { status: 401 },
    );
  }

  const email = parsed.data.email.toLowerCase();
  const ip = extractClientIp(request);
  const lockoutKeys = buildLockoutKeyHashes({ email, ip });

  const lockState = await checkStaffLockout(lockoutKeys);
  if (lockState.locked) {
    await writeStaffAuditLog({
      action: "LOGIN_LOCKED",
      ip,
      metadata: { reason: "lockout_active" },
    });
    return NextResponse.json(
      {
        error:
          "Muitas tentativas inválidas. Acesso temporariamente bloqueado por 15 minutos.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(lockState.retryAfterSec) },
      },
    );
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      role: true,
      passwordHash: true,
      totpEnabledAt: true,
      deactivatedAt: true,
    },
  });

  const passwordValid = await bcrypt.compare(
    parsed.data.password,
    user?.passwordHash || DUMMY_BCRYPT_HASH,
  );

  // Contas USER e contas da equipe desativadas recebem exatamente a mesma resposta genérica
  const deactivated = Boolean(user?.deactivatedAt);
  if (!user || !passwordValid || !isStaffRole(user.role) || deactivated) {
    const afterFailure = await recordStaffAuthFailure(lockoutKeys);
    await writeStaffAuditLog({
      actorId: user && isStaffRole(user.role) ? user.id : null,
      action: afterFailure.locked ? "LOGIN_LOCKED" : "LOGIN_FAILED",
      ip,
      metadata: {
        nonStaffRejected: Boolean(user && !isStaffRole(user.role)),
        ...(deactivated ? { deactivatedRejected: true } : {}),
      },
    });
    if (afterFailure.locked) {
      return NextResponse.json(
        {
          error:
            "Muitas tentativas inválidas. Acesso temporariamente bloqueado por 15 minutos.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(afterFailure.retryAfterSec) },
        },
      );
    }
    return NextResponse.json(
      { error: "Credenciais inválidas." },
      { status: 401 },
    );
  }

  await clearStaffAuthFailures(lockoutKeys);

  const stage = user.totpEnabledAt ? "PENDING_2FA_VERIFY" : "PENDING_2FA_SETUP";
  const created = await createDeskSession({
    userId: user.id,
    stage,
    ip,
    userAgent: request.headers.get("user-agent"),
  });
  await setDeskSessionCookie(created.rawToken, created.expiresAt);

  await writeStaffAuditLog({
    actorId: user.id,
    action: "LOGIN_SUCCESS",
    ip,
    metadata: { stage },
  });

  return NextResponse.json({
    ok: true,
    stage,
    nextPath: stage === "PENDING_2FA_SETUP" ? "/2fa/setup" : "/2fa/verify",
  });
}
