import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { writeStaffAuditLog } from "@/lib/security/audit";
import {
  decryptTotpSecret,
  hashBackupCode,
  verifyHashTimingSafe,
} from "@/lib/security/crypto";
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
import { getDeskSession, rotateToVerifiedSession } from "@/lib/security/session";
import { verifyTotpCode } from "@/lib/security/totp";

export const runtime = "nodejs";

const verifySchema = z.object({
  mode: z.enum(["totp", "backup"]).default("totp"),
  code: z.string().trim().min(4).max(32),
});

export async function POST(request: Request) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 403 });
  }

  const session = await getDeskSession({ requireVerified: false });
  if (!session) {
    return NextResponse.json(
      { error: "Sessão expirada. Faça login novamente." },
      { status: 401 },
    );
  }
  if (!session.user.totpEnabledAt || !session.user.totpSecretEnc) {
    return NextResponse.json(
      { error: "Configure a autenticação em duas etapas primeiro." },
      { status: 400 },
    );
  }

  const ip = extractClientIp(request);
  const lockoutKeys = buildLockoutKeyHashes({ email: session.user.email, ip });
  const lockState = await checkStaffLockout(lockoutKeys);
  if (lockState.locked) {
    return NextResponse.json(
      { error: "Muitas tentativas inválidas. Aguarde 15 minutos." },
      {
        status: 429,
        headers: { "Retry-After": String(lockState.retryAfterSec) },
      },
    );
  }

  const parsed = verifySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Informe um código válido." },
      { status: 400 },
    );
  }

  const now = new Date();

  if (parsed.data.mode === "backup") {
    const computedHash = hashBackupCode(session.user.id, parsed.data.code);
    const unusedCodes = await prisma.staffTotpBackupCode.findMany({
      where: { userId: session.user.id, usedAt: null },
      select: { id: true, codeHash: true },
    });

    const match = unusedCodes.find((row) =>
      verifyHashTimingSafe(computedHash, row.codeHash),
    );

    if (!match) {
      const afterFailure = await recordStaffAuthFailure(lockoutKeys);
      await writeStaffAuditLog({
        actorId: session.user.id,
        action: "TOTP_VERIFY_FAILED",
        ip,
        metadata: { mode: "backup" },
      });
      if (afterFailure.locked) {
        return NextResponse.json(
          { error: "Muitas tentativas inválidas. Aguarde 15 minutos." },
          {
            status: 429,
            headers: { "Retry-After": String(afterFailure.retryAfterSec) },
          },
        );
      }
      return NextResponse.json(
        { error: "Código de recuperação inválido ou já utilizado." },
        { status: 401 },
      );
    }

    // Consumo atômico de uso único
    const consumed = await prisma.staffTotpBackupCode.updateMany({
      where: { id: match.id, usedAt: null },
      data: { usedAt: now },
    });
    if (consumed.count !== 1) {
      return NextResponse.json(
        { error: "Código de recuperação já utilizado." },
        { status: 401 },
      );
    }

    await clearStaffAuthFailures(lockoutKeys);
    await rotateToVerifiedSession({
      previousSessionId: session.id,
      userId: session.user.id,
      ip,
      userAgent: request.headers.get("user-agent"),
    });
    await writeStaffAuditLog({
      actorId: session.user.id,
      action: "BACKUP_CODE_USED",
      targetId: match.id,
      ip,
    });

    return NextResponse.json({ ok: true, nextPath: "/" });
  }

  let secretBase32: string;
  try {
    secretBase32 = decryptTotpSecret(session.user.totpSecretEnc);
  } catch {
    return NextResponse.json(
      { error: "Erro ao validar configuração de 2FA." },
      { status: 500 },
    );
  }

  const verification = verifyTotpCode({
    secretBase32,
    code: parsed.data.code,
    lastStep: session.user.totpLastStep,
  });

  if (!verification.ok) {
    const afterFailure = await recordStaffAuthFailure(lockoutKeys);
    await writeStaffAuditLog({
      actorId: session.user.id,
      action: "TOTP_VERIFY_FAILED",
      ip,
      metadata: { mode: "totp", reason: verification.reason },
    });
    if (afterFailure.locked) {
      return NextResponse.json(
        { error: "Muitas tentativas inválidas. Aguarde 15 minutos." },
        {
          status: 429,
          headers: { "Retry-After": String(afterFailure.retryAfterSec) },
        },
      );
    }
    return NextResponse.json(
      {
        error:
          verification.reason === "replay"
            ? "Este código já foi utilizado. Aguarde o próximo código de 30 segundos."
            : "Código incorreto. Tente novamente.",
      },
      { status: 401 },
    );
  }

  await clearStaffAuthFailures(lockoutKeys);
  await prisma.user.update({
    where: { id: session.user.id },
    data: { totpLastStep: verification.step },
  });
  await rotateToVerifiedSession({
    previousSessionId: session.id,
    userId: session.user.id,
    ip,
    userAgent: request.headers.get("user-agent"),
  });

  await writeStaffAuditLog({
    actorId: session.user.id,
    action: "TOTP_VERIFY_SUCCESS",
    ip,
  });

  return NextResponse.json({ ok: true, nextPath: "/" });
}
