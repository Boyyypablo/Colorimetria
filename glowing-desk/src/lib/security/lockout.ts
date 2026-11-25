import { prisma } from "@/lib/db/prisma";
import {
  DESK_LOCKOUT_MAX_FAILURES,
  DESK_LOCKOUT_WINDOW_MS,
} from "@/lib/security/config";
import { hashLockoutKey } from "@/lib/security/crypto";

export type LockoutCheckResult =
  | { locked: false }
  | { locked: true; retryAfterSec: number };

export function buildLockoutKeyHashes(input: {
  email?: string | null;
  ip?: string | null;
}): string[] {
  const keys: string[] = [];
  if (input.email?.trim()) {
    keys.push(hashLockoutKey("email", input.email));
  }
  if (input.ip && input.ip !== "unknown") {
    keys.push(hashLockoutKey("ip", input.ip));
  }
  return keys;
}

export async function checkStaffLockout(
  keyHashes: string[],
  now: Date = new Date(),
): Promise<LockoutCheckResult> {
  if (keyHashes.length === 0) return { locked: false };

  const rows = await prisma.staffAuthLockout.findMany({
    where: { keyHash: { in: keyHashes } },
  });

  let maxRetrySec = 0;
  for (const row of rows) {
    if (row.lockedUntil && row.lockedUntil.getTime() > now.getTime()) {
      const sec = Math.max(
        1,
        Math.ceil((row.lockedUntil.getTime() - now.getTime()) / 1000),
      );
      if (sec > maxRetrySec) maxRetrySec = sec;
    }
  }

  if (maxRetrySec > 0) {
    return { locked: true, retryAfterSec: maxRetrySec };
  }
  return { locked: false };
}

/**
 * Registra falha de autenticação (senha ou 2FA) no Supabase.
 * 5 falhas em 15 minutos travam por 15 minutos.
 */
export async function recordStaffAuthFailure(
  keyHashes: string[],
  now: Date = new Date(),
): Promise<LockoutCheckResult> {
  if (keyHashes.length === 0) return { locked: false };

  let maxRetrySec = 0;
  const windowCutoff = now.getTime() - DESK_LOCKOUT_WINDOW_MS;

  for (const keyHash of keyHashes) {
    const existing = await prisma.staffAuthLockout.findUnique({
      where: { keyHash },
    });

    const isStale =
      !existing ||
      (existing.lockedUntil && existing.lockedUntil.getTime() <= now.getTime()) ||
      existing.updatedAt.getTime() < windowCutoff;

    const nextFailures = isStale ? 1 : existing.failures + 1;
    const shouldLock = nextFailures >= DESK_LOCKOUT_MAX_FAILURES;
    const lockedUntil = shouldLock
      ? new Date(now.getTime() + DESK_LOCKOUT_WINDOW_MS)
      : null;

    await prisma.staffAuthLockout.upsert({
      where: { keyHash },
      create: {
        keyHash,
        failures: nextFailures,
        lockedUntil,
      },
      update: {
        failures: nextFailures,
        lockedUntil,
      },
    });

    if (lockedUntil) {
      const sec = Math.max(
        1,
        Math.ceil((lockedUntil.getTime() - now.getTime()) / 1000),
      );
      if (sec > maxRetrySec) maxRetrySec = sec;
    }
  }

  if (maxRetrySec > 0) {
    return { locked: true, retryAfterSec: maxRetrySec };
  }
  return { locked: false };
}

export async function clearStaffAuthFailures(
  keyHashes: string[],
): Promise<void> {
  if (keyHashes.length === 0) return;
  await prisma.staffAuthLockout.deleteMany({
    where: { keyHash: { in: keyHashes } },
  });
}
