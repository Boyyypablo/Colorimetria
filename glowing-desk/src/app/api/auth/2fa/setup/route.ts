import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { writeStaffAuditLog } from "@/lib/security/audit";
import {
  decryptTotpSecret,
  encryptTotpSecret,
  hashBackupCode,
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
import {
  buildOtpAuthUri,
  generateBackupCodes,
  generateQrCodeDataUrl,
  generateTotpBase32Secret,
  verifyTotpCode,
} from "@/lib/security/totp";

export const runtime = "nodejs";

const confirmSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, "Digite os 6 dígitos do aplicativo."),
});

export async function GET() {
  const session = await getDeskSession({ requireVerified: false });
  if (!session) {
    return NextResponse.json(
      { error: "Sessão expirada. Faça login novamente." },
      { status: 401 },
    );
  }
  if (session.user.totpEnabledAt || session.stage !== "PENDING_2FA_SETUP") {
    return NextResponse.json(
      { error: "Autenticação em duas etapas já configurada." },
      { status: 409 },
    );
  }

  let secretBase32: string;
  if (session.user.totpSecretEnc) {
    try {
      secretBase32 = decryptTotpSecret(session.user.totpSecretEnc);
    } catch {
      secretBase32 = generateTotpBase32Secret();
      await prisma.user.update({
        where: { id: session.user.id },
        data: { totpSecretEnc: encryptTotpSecret(secretBase32) },
      });
    }
  } else {
    secretBase32 = generateTotpBase32Secret();
    await prisma.user.update({
      where: { id: session.user.id },
      data: { totpSecretEnc: encryptTotpSecret(secretBase32) },
    });
    await writeStaffAuditLog({
      actorId: session.user.id,
      action: "TOTP_SETUP_STARTED",
    });
  }

  const otpAuthUri = buildOtpAuthUri({
    issuer: "Glowing Desk",
    accountName: session.user.email,
    secretBase32,
  });
  const qrDataUrl = await generateQrCodeDataUrl(otpAuthUri);

  return NextResponse.json({
    accountName: session.user.email,
    manualKey: secretBase32,
    qrDataUrl,
  });
}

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
  if (session.user.totpEnabledAt || session.stage !== "PENDING_2FA_SETUP") {
    return NextResponse.json(
      { error: "Autenticação em duas etapas já configurada." },
      { status: 409 },
    );
  }
  if (!session.user.totpSecretEnc) {
    return NextResponse.json(
      { error: "Carregue o QR Code antes de confirmar o código." },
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

  const parsed = confirmSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Digite os 6 dígitos exibidos no aplicativo autenticador." },
      { status: 400 },
    );
  }

  let secretBase32: string;
  try {
    secretBase32 = decryptTotpSecret(session.user.totpSecretEnc);
  } catch {
    return NextResponse.json(
      { error: "Não foi possível validar o segredo. Recarregue a página." },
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
      metadata: { stage: "setup", reason: verification.reason },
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
      { error: "Código inválido. Confira o relógio do aparelho e tente novamente." },
      { status: 401 },
    );
  }

  await clearStaffAuthFailures(lockoutKeys);

  const backupCodes = generateBackupCodes(8);
  const now = new Date();

  await prisma.$transaction([
    prisma.staffTotpBackupCode.deleteMany({
      where: { userId: session.user.id },
    }),
    prisma.staffTotpBackupCode.createMany({
      data: backupCodes.map((code) => ({
        userId: session.user.id,
        codeHash: hashBackupCode(session.user.id, code),
      })),
    }),
    prisma.user.update({
      where: { id: session.user.id },
      data: {
        totpEnabledAt: now,
        totpLastStep: verification.step,
      },
    }),
  ]);
  await rotateToVerifiedSession({
    previousSessionId: session.id,
    userId: session.user.id,
    ip,
    userAgent: request.headers.get("user-agent"),
  });

  await writeStaffAuditLog({
    actorId: session.user.id,
    action: "TOTP_SETUP_COMPLETED",
    ip,
    metadata: { backupCodesCount: backupCodes.length },
  });

  return NextResponse.json({
    ok: true,
    backupCodes,
  });
}
