import { NextResponse } from "next/server";
import { z } from "zod";
import { changeOwnPassword } from "@/lib/desk/staff-admin";
import { guardDeskRequest } from "@/lib/security/api-guard";
import { writeStaffAuditLog } from "@/lib/security/audit";
import { extractClientIp } from "@/lib/security/csrf";
import {
  buildLockoutKeyHashes,
  checkStaffLockout,
  clearStaffAuthFailures,
  recordStaffAuthFailure,
} from "@/lib/security/lockout";

export const runtime = "nodejs";

const schema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(1).max(128),
});

export async function POST(request: Request) {
  const guard = await guardDeskRequest(request);
  if (!guard.ok) return guard.response;
  const { session } = guard;
  const ip = extractClientIp(request);

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  // Mesma proteção contra tentativa e erro do login.
  const lockoutKeys = buildLockoutKeyHashes({ email: session.user.email, ip });
  const lock = await checkStaffLockout(lockoutKeys);
  if (lock.locked) {
    return NextResponse.json(
      { error: "Muitas tentativas. Aguarde 15 minutos." },
      { status: 429, headers: { "Retry-After": String(lock.retryAfterSec) } },
    );
  }

  try {
    await changeOwnPassword({
      userId: session.user.id,
      currentPassword: parsed.data.currentPassword,
      newPassword: parsed.data.newPassword,
      keepSessionId: session.id,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "WRONG_PASSWORD") {
      await recordStaffAuthFailure(lockoutKeys);
      return NextResponse.json({ error: "Senha atual incorreta." }, { status: 401 });
    }
    if (msg.startsWith("WEAK_PASSWORD:")) {
      return NextResponse.json(
        { error: msg.slice("WEAK_PASSWORD:".length) },
        { status: 400 },
      );
    }
    if (msg === "SAME_PASSWORD") {
      return NextResponse.json(
        { error: "A nova senha precisa ser diferente da atual." },
        { status: 400 },
      );
    }
    throw err;
  }

  await clearStaffAuthFailures(lockoutKeys);
  await writeStaffAuditLog({
    actorId: session.user.id,
    action: "PASSWORD_CHANGED",
    ip,
  });
  return NextResponse.json({ ok: true });
}
