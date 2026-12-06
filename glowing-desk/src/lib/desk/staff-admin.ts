import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import type { Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { hashBackupCode } from "@/lib/security/crypto";
import { revokeAllDeskSessionsForUser } from "@/lib/security/session";
import { generateBackupCodes } from "@/lib/security/totp";

export const STAFF_PASSWORD_MIN = 10;
const BCRYPT_COST = 12;

export type StaffRow = {
  id: string;
  name: string | null;
  email: string;
  role: Role;
  totpEnabled: boolean;
  deactivatedAt: string | null;
  createdAt: string;
  lastSeenAt: string | null;
};

export async function listStaff(): Promise<StaffRow[]> {
  const users = await prisma.user.findMany({
    where: { role: { in: ["CONSULTANT", "ADMIN"] } },
    orderBy: [{ deactivatedAt: { sort: "asc", nulls: "first" } }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      totpEnabledAt: true,
      deactivatedAt: true,
      createdAt: true,
      deskSessions: {
        orderBy: { lastSeenAt: "desc" },
        take: 1,
        select: { lastSeenAt: true },
      },
    },
  });
  return users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    totpEnabled: Boolean(u.totpEnabledAt),
    deactivatedAt: u.deactivatedAt?.toISOString() ?? null,
    createdAt: u.createdAt.toISOString(),
    lastSeenAt: u.deskSessions[0]?.lastSeenAt.toISOString() ?? null,
  }));
}

/** Senha temporária legível (sem caracteres ambíguos), mostrada uma única vez. */
export function generateTemporaryPassword(length = 14): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += alphabet[bytes[i]! % alphabet.length];
  }
  return out;
}

export function validateStaffPassword(password: string): string | null {
  if (password.length < STAFF_PASSWORD_MIN) {
    return `A senha precisa ter pelo menos ${STAFF_PASSWORD_MIN} caracteres.`;
  }
  if (password.length > 128) return "A senha é longa demais.";
  if (!/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
    return "Use letras e números na senha.";
  }
  return null;
}

export async function createStaff(input: {
  email: string;
  name: string;
  role: "CONSULTANT" | "ADMIN";
}): Promise<{ user: StaffRow; temporaryPassword: string }> {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  // Nunca promove conta de cliente: e-mail já usado = recusa.
  if (existing) throw new Error("EMAIL_IN_USE");

  const temporaryPassword = generateTemporaryPassword();
  const created = await prisma.user.create({
    data: {
      email,
      name: input.name.trim(),
      role: input.role,
      passwordHash: await bcrypt.hash(temporaryPassword, BCRYPT_COST),
    },
    select: { id: true },
  });
  const user = (await listStaff()).find((u) => u.id === created.id)!;
  return { user, temporaryPassword };
}

async function countActiveAdmins(excludeId?: string): Promise<number> {
  return prisma.user.count({
    where: {
      role: "ADMIN",
      deactivatedAt: null,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
  });
}

/** Garante que a operação não deixa a equipe sem nenhuma ADMIN ativa. */
async function assertKeepsAnAdmin(targetId: string): Promise<void> {
  const target = await prisma.user.findUnique({
    where: { id: targetId },
    select: { role: true, deactivatedAt: true },
  });
  if (target?.role === "ADMIN" && !target.deactivatedAt) {
    if ((await countActiveAdmins(targetId)) === 0) throw new Error("LAST_ADMIN");
  }
}

async function findStaff(id: string) {
  const user = await prisma.user.findFirst({
    where: { id, role: { in: ["CONSULTANT", "ADMIN"] } },
    select: { id: true, role: true, deactivatedAt: true },
  });
  if (!user) throw new Error("STAFF_NOT_FOUND");
  return user;
}

export async function setStaffActive(input: {
  targetId: string;
  actorId: string;
  active: boolean;
}): Promise<void> {
  if (input.targetId === input.actorId && !input.active) {
    throw new Error("SELF_DEACTIVATE");
  }
  await findStaff(input.targetId);
  if (!input.active) await assertKeepsAnAdmin(input.targetId);

  await prisma.user.update({
    where: { id: input.targetId },
    data: { deactivatedAt: input.active ? null : new Date() },
  });
  if (!input.active) {
    await revokeAllDeskSessionsForUser(input.targetId);
    // Conversas dela voltam para "sem responsável" para não ficarem presas.
    await prisma.deskThread.updateMany({
      where: { assignedConsultantId: input.targetId, archivedAt: null },
      data: { assignedConsultantId: null },
    });
  }
}

export async function setStaffRole(input: {
  targetId: string;
  actorId: string;
  role: "CONSULTANT" | "ADMIN";
}): Promise<void> {
  const target = await findStaff(input.targetId);
  if (target.role === input.role) return;
  if (input.role === "CONSULTANT") {
    if (input.targetId === input.actorId) throw new Error("SELF_DEMOTE");
    await assertKeepsAnAdmin(input.targetId);
  }
  await prisma.user.update({
    where: { id: input.targetId },
    data: { role: input.role },
  });
}

/** Zera o 2FA: no próximo login a pessoa configura de novo (QR + códigos novos). */
export async function resetStaffTotp(targetId: string): Promise<void> {
  await findStaff(targetId);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: targetId },
      data: { totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null },
    }),
    prisma.staffTotpBackupCode.deleteMany({ where: { userId: targetId } }),
  ]);
  await revokeAllDeskSessionsForUser(targetId);
}

export async function changeOwnPassword(input: {
  userId: string;
  currentPassword: string;
  newPassword: string;
  keepSessionId: string;
}): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { passwordHash: true },
  });
  if (!user) throw new Error("STAFF_NOT_FOUND");
  const ok = await bcrypt.compare(input.currentPassword, user.passwordHash);
  if (!ok) throw new Error("WRONG_PASSWORD");
  const invalid = validateStaffPassword(input.newPassword);
  if (invalid) throw new Error(`WEAK_PASSWORD:${invalid}`);
  if (await bcrypt.compare(input.newPassword, user.passwordHash)) {
    throw new Error("SAME_PASSWORD");
  }

  await prisma.user.update({
    where: { id: input.userId },
    data: { passwordHash: await bcrypt.hash(input.newPassword, BCRYPT_COST) },
  });
  // Encerra as outras sessões; a atual continua.
  await prisma.deskSession.updateMany({
    where: {
      userId: input.userId,
      revokedAt: null,
      id: { not: input.keepSessionId },
    },
    data: { revokedAt: new Date() },
  });
}

export async function regenerateBackupCodes(userId: string): Promise<string[]> {
  const codes = generateBackupCodes(8);
  await prisma.$transaction([
    prisma.staffTotpBackupCode.deleteMany({ where: { userId } }),
    prisma.staffTotpBackupCode.createMany({
      data: codes.map((code) => ({ userId, codeHash: hashBackupCode(userId, code) })),
    }),
  ]);
  return codes;
}

export async function countUnusedBackupCodes(userId: string): Promise<number> {
  return prisma.staffTotpBackupCode.count({ where: { userId, usedAt: null } });
}

export type AuditRow = {
  id: string;
  action: string;
  actorName: string | null;
  targetId: string | null;
  metadata: Prisma.JsonValue | null;
  createdAt: string;
};

export const AUDIT_PAGE_SIZE = 50;

export async function listAuditLog(input: {
  actorId?: string;
  action?: string;
  from?: Date;
  to?: Date;
  cursor?: string;
}): Promise<{ rows: AuditRow[]; nextCursor: string | null }> {
  const where: Prisma.StaffAuditLogWhereInput = {
    ...(input.actorId ? { actorId: input.actorId } : {}),
    ...(input.action ? { action: input.action } : {}),
    ...(input.from || input.to
      ? {
          createdAt: {
            ...(input.from ? { gte: input.from } : {}),
            ...(input.to ? { lte: input.to } : {}),
          },
        }
      : {}),
  };
  const rows = await prisma.staffAuditLog.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: AUDIT_PAGE_SIZE + 1,
    ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
    select: {
      id: true,
      action: true,
      targetId: true,
      metadata: true,
      createdAt: true,
      actor: { select: { name: true, email: true } },
    },
  });
  const hasMore = rows.length > AUDIT_PAGE_SIZE;
  const page = hasMore ? rows.slice(0, AUDIT_PAGE_SIZE) : rows;
  return {
    rows: page.map((r) => ({
      id: r.id,
      action: r.action,
      actorName: r.actor?.name?.trim() || r.actor?.email || null,
      targetId: r.targetId,
      metadata: r.metadata,
      createdAt: r.createdAt.toISOString(),
    })),
    nextCursor: hasMore ? page[page.length - 1]!.id : null,
  };
}
