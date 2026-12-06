import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { DeskSessionStage, Role } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import {
  DESK_SESSION_IDLE_MS,
  DESK_SESSION_MAX_MS,
  getDeskSessionCookieName,
  isSecureCookieEnv,
} from "@/lib/security/config";
import { hashIpForAudit, hashSessionToken } from "@/lib/security/crypto";

export const ALLOWED_STAFF_ROLES: ReadonlySet<Role> = new Set([
  "CONSULTANT",
  "ADMIN",
]);

export function isStaffRole(role: Role | null | undefined): boolean {
  return Boolean(role && ALLOWED_STAFF_ROLES.has(role));
}

/** ADMIN gerencia equipe, auditoria e respostas rápidas da equipe; CONSULTANT não. */
export function isAdminRole(role: Role | null | undefined): boolean {
  return role === "ADMIN";
}

export type ActiveDeskSession = {
  id: string;
  stage: DeskSessionStage;
  expiresAt: Date;
  lastSeenAt: Date;
  user: {
    id: string;
    email: string;
    name: string | null;
    role: Role;
    totpEnabledAt: Date | null;
    totpLastStep: number | null;
    totpSecretEnc: string | null;
    deactivatedAt: Date | null;
  };
};

export function isDeskSessionExpiredOrIdle(
  session: {
    revokedAt: Date | null;
    expiresAt: Date;
    lastSeenAt: Date;
  },
  now: Date = new Date(),
): boolean {
  if (session.revokedAt) return true;
  if (session.expiresAt.getTime() <= now.getTime()) return true;
  if (now.getTime() - session.lastSeenAt.getTime() > DESK_SESSION_IDLE_MS) {
    return true;
  }
  return false;
}

export async function createDeskSession(input: {
  userId: string;
  stage: DeskSessionStage;
  ip?: string | null;
  userAgent?: string | null;
  now?: Date;
}): Promise<{ sessionId: string; rawToken: string; expiresAt: Date }> {
  const now = input.now ?? new Date();
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(now.getTime() + DESK_SESSION_MAX_MS);

  const created = await prisma.deskSession.create({
    data: {
      tokenHash,
      userId: input.userId,
      stage: input.stage,
      expiresAt,
      lastSeenAt: now,
      ipHash: hashIpForAudit(input.ip),
      userAgent: input.userAgent?.slice(0, 240) || null,
    },
    select: { id: true },
  });

  return { sessionId: created.id, rawToken, expiresAt };
}

export async function setDeskSessionCookie(
  rawToken: string,
  expiresAt: Date,
): Promise<void> {
  const jar = await cookies();
  jar.set(getDeskSessionCookieName(), rawToken, {
    httpOnly: true,
    secure: isSecureCookieEnv(),
    sameSite: "strict",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearDeskSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(getDeskSessionCookieName(), "", {
    httpOnly: true,
    secure: isSecureCookieEnv(),
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
}

export async function validateDeskSessionToken(
  rawToken: string | null | undefined,
  options?: { requireVerified?: boolean; touch?: boolean; now?: Date },
): Promise<ActiveDeskSession | null> {
  if (!rawToken || rawToken.length < 20) return null;

  const now = options?.now ?? new Date();
  const requireVerified = options?.requireVerified ?? true;
  const touch = options?.touch ?? true;

  const tokenHash = hashSessionToken(rawToken);
  const session = await prisma.deskSession.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          totpEnabledAt: true,
          totpLastStep: true,
          totpSecretEnc: true,
          deactivatedAt: true,
        },
      },
    },
  });

  if (!session) return null;
  if (!isStaffRole(session.user.role)) return null;
  // Conta desativada pelo ADMIN: nenhuma sessão vale, mesmo que ainda não revogada.
  if (session.user.deactivatedAt) return null;

  if (isDeskSessionExpiredOrIdle(session, now)) {
    if (!session.revokedAt) {
      await prisma.deskSession
        .updateMany({
          where: { id: session.id, revokedAt: null },
          data: { revokedAt: now },
        })
        .catch(() => {});
    }
    return null;
  }

  if (requireVerified) {
    if (session.stage !== "VERIFIED" || !session.user.totpEnabledAt) {
      return null;
    }
  }

  // Atualiza lastSeenAt no máximo a cada 60s para economizar conexões no pooler
  if (touch && now.getTime() - session.lastSeenAt.getTime() >= 60_000) {
    await prisma.deskSession
      .update({
        where: { id: session.id },
        data: { lastSeenAt: now },
      })
      .catch(() => {});
  }

  return {
    id: session.id,
    stage: session.stage,
    expiresAt: session.expiresAt,
    lastSeenAt: session.lastSeenAt,
    user: session.user,
  };
}

export async function getDeskSession(options?: {
  requireVerified?: boolean;
  touch?: boolean;
}): Promise<ActiveDeskSession | null> {
  const jar = await cookies();
  const rawToken = jar.get(getDeskSessionCookieName())?.value;
  return validateDeskSessionToken(rawToken, options);
}

export async function revokeDeskSession(sessionId: string): Promise<void> {
  await prisma.deskSession.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllDeskSessionsForUser(
  userId: string,
): Promise<number> {
  const res = await prisma.deskSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return res.count;
}

/** Sessões ativas (não revogadas, não expiradas) da pessoa — tela "Minha conta". */
export async function listActiveDeskSessions(
  userId: string,
  now: Date = new Date(),
): Promise<
  Array<{
    id: string;
    userAgent: string | null;
    createdAt: Date;
    lastSeenAt: Date;
    expiresAt: Date;
  }>
> {
  const rows = await prisma.deskSession.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: now } },
    orderBy: { lastSeenAt: "desc" },
    select: {
      id: true,
      userAgent: true,
      createdAt: true,
      lastSeenAt: true,
      expiresAt: true,
      revokedAt: true,
    },
    take: 50,
  });
  return rows
    .filter((r) => !isDeskSessionExpiredOrIdle(r, now))
    .map((r) => ({
      id: r.id,
      userAgent: r.userAgent,
      createdAt: r.createdAt,
      lastSeenAt: r.lastSeenAt,
      expiresAt: r.expiresAt,
    }));
}

/**
 * Depois do 2FA: emite um token NOVO já verificado e revoga o da etapa de login.
 * Evita fixação de sessão (um token capturado antes do 2FA nunca vira sessão válida).
 */
export async function rotateToVerifiedSession(input: {
  previousSessionId: string;
  userId: string;
  ip?: string | null;
  userAgent?: string | null;
}): Promise<void> {
  const created = await createDeskSession({
    userId: input.userId,
    stage: "VERIFIED",
    ip: input.ip,
    userAgent: input.userAgent,
  });
  await revokeDeskSession(input.previousSessionId);
  await setDeskSessionCookie(created.rawToken, created.expiresAt);
}
