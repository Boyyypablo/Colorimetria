import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { hashIpForAudit } from "@/lib/security/crypto";

export type StaffAuditAction =
  | "LOGIN_SUCCESS"
  | "LOGIN_FAILED"
  | "LOGIN_LOCKED"
  | "TOTP_SETUP_STARTED"
  | "TOTP_SETUP_COMPLETED"
  | "TOTP_VERIFY_SUCCESS"
  | "TOTP_VERIFY_FAILED"
  | "BACKUP_CODE_USED"
  | "LOGOUT"
  | "LOGOUT_ALL"
  | "THREAD_ASSIGN"
  | "THREAD_TRANSFER"
  | "THREAD_ARCHIVE"
  | "THREAD_UNARCHIVE"
  | "REVIEW_SUBMITTED";

export async function writeStaffAuditLog(input: {
  actorId?: string | null;
  action: StaffAuditAction;
  targetId?: string | null;
  ip?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await prisma.staffAuditLog.create({
      data: {
        actorId: input.actorId ?? null,
        action: input.action,
        targetId: input.targetId ?? null,
        ipHash: hashIpForAudit(input.ip),
        metadata: input.metadata
          ? (input.metadata as Prisma.InputJsonValue)
          : undefined,
      },
    });
  } catch (err) {
    console.error(
      "[desk-audit]",
      input.action,
      err instanceof Error ? err.message : "unknown",
    );
  }
}
