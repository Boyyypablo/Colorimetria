import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { regenerateBackupCodes } from "@/lib/desk/staff-admin";
import { guardDeskRequest } from "@/lib/security/api-guard";
import { writeStaffAuditLog } from "@/lib/security/audit";
import { decryptTotpSecret } from "@/lib/security/crypto";
import { extractClientIp } from "@/lib/security/csrf";
import {
  buildLockoutKeyHashes,
  checkStaffLockout,
  clearStaffAuthFailures,
  recordStaffAuthFailure,
} from "@/lib/security/lockout";
import { verifyTotpCode } from "@/lib/security/totp";

export const runtime = "nodejs";

const schema = z.object({ code: z.string().trim().min(6).max(12) });

/** Gera 8 códigos novos (invalida os antigos). Exige um código atual do autenticador. */
export async function POST(request: Request) {
  const guard = await guardDeskRequest(request);
  if (!guard.ok) return guard.response;
  const { session } = guard;
  const ip = extractClientIp(request);

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Digite o código de 6 dígitos do autenticador." },
      { status: 400 },
    );
  }

  const lockoutKeys = buildLockoutKeyHashes({ email: session.user.email, ip });
  const lock = await checkStaffLockout(lockoutKeys);
  if (lock.locked) {
    return NextResponse.json(
      { error: "Muitas tentativas. Aguarde 15 minutos." },
      { status: 429, headers: { "Retry-After": String(lock.retryAfterSec) } },
    );
  }

  let secret: string;
  try {
    if (!session.user.totpSecretEnc) throw new Error("NO_TOTP");
    secret = decryptTotpSecret(session.user.totpSecretEnc);
  } catch {
    return NextResponse.json(
      { error: "Erro ao validar configuração de 2FA." },
      { status: 500 },
    );
  }
  const verification = verifyTotpCode({
    secretBase32: secret,
    code: parsed.data.code,
    lastStep: session.user.totpLastStep,
  });
  if (!verification.ok) {
    await recordStaffAuthFailure(lockoutKeys);
    return NextResponse.json(
      {
        error:
          verification.reason === "replay"
            ? "Este código já foi usado. Aguarde o próximo."
            : "Código incorreto.",
      },
      { status: 401 },
    );
  }

  await clearStaffAuthFailures(lockoutKeys);
  await prisma.user.update({
    where: { id: session.user.id },
    data: { totpLastStep: verification.step },
  });
  const codes = await regenerateBackupCodes(session.user.id);
  await writeStaffAuditLog({
    actorId: session.user.id,
    action: "BACKUP_CODES_REGENERATED",
    ip,
  });
  return NextResponse.json(
    { backupCodes: codes },
    { headers: { "Cache-Control": "no-store" } },
  );
}
