import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DeskSessionStage, Role } from "@prisma/client";

const {
  usersStore,
  sessionsStore,
  auditLogsStore,
  cookieJar,
  resetStores,
  mockPrisma,
} = vi.hoisted(() => {
  type UserRow = {
    id: string;
    email: string;
    name: string | null;
    role: Role;
    passwordHash: string;
    totpSecretEnc: string | null;
    totpEnabledAt: Date | null;
    totpLastStep: number | null;
  };
  type SessionRow = {
    id: string;
    tokenHash: string;
    userId: string;
    stage: DeskSessionStage;
    expiresAt: Date;
    lastSeenAt: Date;
    revokedAt: Date | null;
    ipHash: string | null;
    userAgent: string | null;
    createdAt: Date;
  };
  type LockoutRow = {
    id: string;
    keyHash: string;
    failures: number;
    lockedUntil: Date | null;
    updatedAt: Date;
  };
  type BackupRow = {
    id: string;
    userId: string;
    codeHash: string;
    usedAt: Date | null;
    createdAt: Date;
  };

  const usersStore = new Map<string, UserRow>();
  const sessionsStore = new Map<string, SessionRow>();
  const lockoutsStore = new Map<string, LockoutRow>();
  const backupCodesStore = new Map<string, BackupRow>();
  const auditLogsStore: Array<{ action: string; actorId: string | null; metadata?: unknown }> = [];
  const cookieJar = new Map<string, string>();
  let seq = 1;

  const resetStores = () => {
    usersStore.clear();
    sessionsStore.clear();
    lockoutsStore.clear();
    backupCodesStore.clear();
    auditLogsStore.length = 0;
    cookieJar.clear();
    seq = 1;
  };

  const mockPrisma = {
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id?: string; email?: string } }) => {
        for (const u of usersStore.values()) {
          if (where.id && u.id === where.id) return u;
          if (where.email && u.email === where.email) return u;
        }
        return null;
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<UserRow> }) => {
        const cur = usersStore.get(where.id);
        if (!cur) throw new Error("User not found");
        const next = { ...cur, ...data };
        usersStore.set(where.id, next);
        return next;
      }),
    },
    deskSession: {
      create: vi.fn(async ({ data }: { data: Omit<SessionRow, "id" | "createdAt" | "revokedAt"> }) => {
        const row: SessionRow = {
          id: `sess_${seq++}`,
          tokenHash: data.tokenHash,
          userId: data.userId,
          stage: data.stage,
          expiresAt: data.expiresAt,
          lastSeenAt: data.lastSeenAt,
          revokedAt: null,
          ipHash: data.ipHash ?? null,
          userAgent: data.userAgent ?? null,
          createdAt: new Date(),
        };
        sessionsStore.set(row.id, row);
        return row;
      }),
      findUnique: vi.fn(async ({ where }: { where: { tokenHash?: string; id?: string } }) => {
        for (const s of sessionsStore.values()) {
          if (
            (where.tokenHash && s.tokenHash === where.tokenHash) ||
            (where.id && s.id === where.id)
          ) {
            const user = usersStore.get(s.userId);
            if (!user) return null;
            return { ...s, user };
          }
        }
        return null;
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<SessionRow> }) => {
        const cur = sessionsStore.get(where.id);
        if (!cur) throw new Error("Session not found");
        const next = { ...cur, ...data };
        sessionsStore.set(where.id, next);
        return next;
      }),
      updateMany: vi.fn(async ({ where, data }: { where: Record<string, unknown>; data: Partial<SessionRow> }) => {
        let count = 0;
        for (const [id, s] of sessionsStore.entries()) {
          if (where.id && s.id !== where.id) continue;
          if (where.userId && s.userId !== where.userId) continue;
          if ("revokedAt" in where && where.revokedAt === null && s.revokedAt !== null) continue;
          sessionsStore.set(id, { ...s, ...data });
          count++;
        }
        return { count };
      }),
    },
    staffAuthLockout: {
      findMany: vi.fn(async ({ where }: { where: { keyHash: { in: string[] } } }) => {
        return [...lockoutsStore.values()].filter((r) =>
          where.keyHash.in.includes(r.keyHash),
        );
      }),
      findUnique: vi.fn(async ({ where }: { where: { keyHash: string } }) => {
        return lockoutsStore.get(where.keyHash) ?? null;
      }),
      upsert: vi.fn(
        async ({
          where,
          create,
          update,
        }: {
          where: { keyHash: string };
          create: { keyHash: string; failures: number; lockedUntil: Date | null };
          update: { failures: number; lockedUntil: Date | null };
        }) => {
          const cur = lockoutsStore.get(where.keyHash);
          const next: LockoutRow = cur
            ? { ...cur, ...update, updatedAt: new Date() }
            : {
                id: `lock_${seq++}`,
                keyHash: create.keyHash,
                failures: create.failures,
                lockedUntil: create.lockedUntil,
                updatedAt: new Date(),
              };
          lockoutsStore.set(where.keyHash, next);
          return next;
        },
      ),
      deleteMany: vi.fn(async ({ where }: { where: { keyHash: { in: string[] } } }) => {
        let count = 0;
        for (const k of where.keyHash.in) {
          if (lockoutsStore.delete(k)) count++;
        }
        return { count };
      }),
    },
    staffTotpBackupCode: {
      findMany: vi.fn(async ({ where }: { where: { userId: string; usedAt: null } }) => {
        return [...backupCodesStore.values()].filter(
          (r) => r.userId === where.userId && r.usedAt === null,
        );
      }),
      deleteMany: vi.fn(async ({ where }: { where: { userId: string } }) => {
        let count = 0;
        for (const [id, r] of backupCodesStore.entries()) {
          if (r.userId === where.userId) {
            backupCodesStore.delete(id);
            count++;
          }
        }
        return { count };
      }),
      createMany: vi.fn(async ({ data }: { data: Array<{ userId: string; codeHash: string }> }) => {
        for (const item of data) {
          const row: BackupRow = {
            id: `bk_${seq++}`,
            userId: item.userId,
            codeHash: item.codeHash,
            usedAt: null,
            createdAt: new Date(),
          };
          backupCodesStore.set(row.id, row);
        }
        return { count: data.length };
      }),
      updateMany: vi.fn(async ({ where, data }: { where: { id: string; usedAt: null }; data: { usedAt: Date } }) => {
        const cur = backupCodesStore.get(where.id);
        if (!cur || cur.usedAt !== null) return { count: 0 };
        backupCodesStore.set(where.id, { ...cur, usedAt: data.usedAt });
        return { count: 1 };
      }),
    },
    staffAuditLog: {
      create: vi.fn(async ({ data }: { data: { action: string; actorId: string | null; metadata?: unknown } }) => {
        auditLogsStore.push(data);
        return { id: `aud_${seq++}`, ...data };
      }),
    },
    $transaction: vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
  };

  return {
    usersStore,
    sessionsStore,
    lockoutsStore,
    backupCodesStore,
    auditLogsStore,
    cookieJar,
    resetStores,
    mockPrisma,
  };
});

vi.mock("@/lib/db/prisma", () => ({
  prisma: mockPrisma,
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => {
      const value = cookieJar.get(name);
      return value ? { name, value } : undefined;
    },
    set: (name: string, value: string) => {
      if (!value) cookieJar.delete(name);
      else cookieJar.set(name, value);
    },
  })),
}));

import {
  decryptTotpSecret,
  encryptTotpSecret,
  hashBackupCode,
} from "@/lib/security/crypto";
import { verifySameOriginRequest } from "@/lib/security/csrf";
import {
  buildOtpAuthUri,
  generateBackupCodes,
  generateQrCodeDataUrl,
  generateTotpBase32Secret,
  generateTotpCode,
  verifyTotpCode,
} from "@/lib/security/totp";
import {
  createDeskSession,
  revokeAllDeskSessionsForUser,
  validateDeskSessionToken,
} from "@/lib/security/session";
import {
  DESK_SESSION_IDLE_MS,
  DESK_SESSION_MAX_MS,
  getDeskSessionCookieName,
} from "@/lib/security/config";
import { isInternalNoteMarker } from "@/lib/desk/attachments";
import { computeSharedWaitingSince } from "@/lib/desk/consultant-inbox";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { POST as verify2faRoute } from "@/app/api/auth/2fa/verify/route";

const ORIGINAL_ENV = { ...process.env };

beforeEach(() => {
  resetStores();
  vi.clearAllMocks();
  process.env.DESK_AUTH_SECRET = "unit-test-exclusive-desk-secret-9876543210";
  delete process.env.DESK_TOTP_ENCRYPTION_KEY;
});

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe("AES-256-GCM TOTP encryption", () => {
  it("criptografa e descriptografa com IV aleatório e rejeita adulteração", () => {
    const key = crypto.randomBytes(32);
    const secret = generateTotpBase32Secret();

    const enc1 = encryptTotpSecret(secret, key);
    const enc2 = encryptTotpSecret(secret, key);

    expect(enc1).not.toBe(enc2);
    expect(enc1).not.toContain(secret);
    expect(decryptTotpSecret(enc1, key)).toBe(secret);
    expect(decryptTotpSecret(enc2, key)).toBe(secret);

    // Chave incorreta falha
    expect(() => decryptTotpSecret(enc1, crypto.randomBytes(32))).toThrow();

    // Adulteração do ciphertext falha na tag GCM
    const parts = enc1.split(":");
    const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:AAAA${parts[3]!.slice(4)}`;
    expect(() => decryptTotpSecret(tampered, key)).toThrow();
  });
});

describe("TOTP RFC 6238 + anti-replay + QR code", () => {
  it("valida janela ±1, bloqueia replay do mesmo step e gera QR code", async () => {
    const secret = generateTotpBase32Secret();
    const t0 = 1_760_000_000_000;
    const codeNow = generateTotpCode(secret, t0);
    const codePrev = generateTotpCode(secret, t0 - 30_000);

    const ok1 = verifyTotpCode({ secretBase32: secret, code: codeNow, timestampMs: t0 });
    expect(ok1.ok).toBe(true);
    if (!ok1.ok) throw new Error("expected ok");

    // Reuso do mesmo step -> bloqueado por anti-replay
    const replay = verifyTotpCode({
      secretBase32: secret,
      code: codeNow,
      timestampMs: t0,
      lastStep: ok1.step,
    });
    expect(replay).toEqual({ ok: false, reason: "replay" });

    // Janela anterior válida quando ainda sem lastStep
    const okPrev = verifyTotpCode({
      secretBase32: secret,
      code: codePrev,
      timestampMs: t0,
    });
    expect(okPrev.ok).toBe(true);

    // Código errado rejeitado
    const wrong = verifyTotpCode({
      secretBase32: secret,
      code: codeNow === "000000" ? "999999" : "000000",
      timestampMs: t0,
    });
    expect(wrong).toEqual({ ok: false, reason: "invalid" });

    // URI + QR Code PNG Data URL
    const uri = buildOtpAuthUri({ accountName: "ana@glowing.com.br", secretBase32: secret });
    expect(uri).toContain("otpauth://totp/");
    const qr = await generateQrCodeDataUrl(uri);
    expect(qr.startsWith("data:image/png;base64,")).toBe(true);
  });
});

describe("CSRF Origin check", () => {
  it("permite GET sem Origin, exige Origin exato em mutações e bloqueia cross-origin", () => {
    expect(
      verifySameOriginRequest(new Request("https://desk.glowing.com.br/api/conversations")).ok,
    ).toBe(true);

    expect(
      verifySameOriginRequest(
        new Request("https://desk.glowing.com.br/api/auth/login", {
          method: "POST",
        }),
      ).ok,
    ).toBe(false);

    expect(
      verifySameOriginRequest(
        new Request("https://desk.glowing.com.br/api/auth/login", {
          method: "POST",
          headers: {
            host: "desk.glowing.com.br",
            origin: "https://evil.example.com",
          },
        }),
      ).ok,
    ).toBe(false);

    expect(
      verifySameOriginRequest(
        new Request("https://desk.glowing.com.br/api/auth/login", {
          method: "POST",
          headers: {
            host: "desk.glowing.com.br",
            origin: "https://desk.glowing.com.br",
          },
        }),
      ).ok,
    ).toBe(true);
  });
});

describe("Login staff-only, lockout no Supabase, 2FA backup codes e DeskSession", () => {
  it("rejeita conta USER com erro genérico e trava após 5 falhas (429 + Retry-After)", async () => {
    const passwordHash = await bcrypt.hash("SenhaForte123!", 4);
    usersStore.set("u_client", {
      id: "u_client",
      email: "cliente@example.com",
      name: "Cliente",
      role: "USER",
      passwordHash,
      totpSecretEnc: null,
      totpEnabledAt: null,
      totpLastStep: null,
    });

    for (let attempt = 1; attempt <= 5; attempt++) {
      const req = new Request("http://localhost:3001/api/auth/login", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "localhost:3001",
          origin: "http://localhost:3001",
          "x-forwarded-for": "198.51.100.77",
        },
        body: JSON.stringify({
          email: "cliente@example.com",
          password: "SenhaForte123!",
        }),
      });
      const res = await loginRoute(req);
      if (attempt < 5) {
        expect(res.status).toBe(401);
        const body = await res.json();
        expect(body.error).toBe("Credenciais inválidas.");
      } else {
        expect(res.status).toBe(429);
        expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
      }
    }

    // 6ª tentativa bloqueada imediatamente pelo lockout no banco
    const lockedRes = await loginRoute(
      new Request("http://localhost:3001/api/auth/login", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "localhost:3001",
          origin: "http://localhost:3001",
          "x-forwarded-for": "198.51.100.77",
        },
        body: JSON.stringify({
          email: "cliente@example.com",
          password: "SenhaForte123!",
        }),
      }),
    );
    expect(lockedRes.status).toBe(429);
    expect(sessionsStore.size).toBe(0);
    expect(auditLogsStore.some((a) => a.action === "LOGIN_LOCKED")).toBe(true);
  });

  it("valida código de recuperação de uso único e bloqueia reutilização", async () => {
    const secret = generateTotpBase32Secret();
    const passwordHash = await bcrypt.hash("StaffPass123!", 4);
    const backupList = generateBackupCodes(8);
    expect(backupList).toHaveLength(8);

    usersStore.set("u_staff", {
      id: "u_staff",
      email: "consultora@glowing.com.br",
      name: "Consultora",
      role: "CONSULTANT",
      passwordHash,
      totpSecretEnc: encryptTotpSecret(secret),
      totpEnabledAt: new Date(),
      totpLastStep: null,
    });
    await mockPrisma.staffTotpBackupCode.createMany({
      data: backupList.map((c) => ({
        userId: "u_staff",
        codeHash: hashBackupCode("u_staff", c),
      })),
    });

    const created = await createDeskSession({
      userId: "u_staff",
      stage: "PENDING_2FA_VERIFY",
    });
    cookieJar.set(getDeskSessionCookieName(), created.rawToken);

    // Sessão ainda PENDING_2FA_VERIFY não passa em requireVerified=true
    expect(
      await validateDeskSessionToken(created.rawToken, { requireVerified: true }),
    ).toBeNull();

    // Usa o primeiro código de recuperação
    const res1 = await verify2faRoute(
      new Request("http://localhost:3001/api/auth/2fa/verify", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "localhost:3001",
          origin: "http://localhost:3001",
        },
        body: JSON.stringify({ mode: "backup", code: backupList[0] }),
      }),
    );
    expect(res1.status).toBe(200);

    // Token rotacionado após o 2FA: o da etapa de login deixa de valer
    // (anti-fixação) e o cookie passa a ter um token novo já VERIFIED.
    expect(
      await validateDeskSessionToken(created.rawToken, { requireVerified: false }),
    ).toBeNull();
    const rotatedToken = cookieJar.get(getDeskSessionCookieName());
    expect(rotatedToken).toBeTruthy();
    expect(rotatedToken).not.toBe(created.rawToken);
    expect(
      await validateDeskSessionToken(rotatedToken!, { requireVerified: true }),
    ).not.toBeNull();

    // Tentar reutilizar o mesmo código de recuperação em nova sessão falha
    const created2 = await createDeskSession({
      userId: "u_staff",
      stage: "PENDING_2FA_VERIFY",
    });
    cookieJar.set(getDeskSessionCookieName(), created2.rawToken);

    const res2 = await verify2faRoute(
      new Request("http://localhost:3001/api/auth/2fa/verify", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "localhost:3001",
          origin: "http://localhost:3001",
        },
        body: JSON.stringify({ mode: "backup", code: backupList[0] }),
      }),
    );
    expect(res2.status).toBe(401);
  });

  it("expira sessão após 12h, por inatividade > 2h e ao revogar todos os dispositivos", async () => {
    const t0 = new Date("2026-11-25T10:00:00Z");
    usersStore.set("u_admin", {
      id: "u_admin",
      email: "admin@glowing.com.br",
      name: "Admin",
      role: "ADMIN",
      passwordHash: "hash",
      totpSecretEnc: encryptTotpSecret(generateTotpBase32Secret()),
      totpEnabledAt: t0,
      totpLastStep: null,
    });

    const s1 = await createDeskSession({
      userId: "u_admin",
      stage: "VERIFIED",
      now: t0,
    });
    const s2 = await createDeskSession({
      userId: "u_admin",
      stage: "VERIFIED",
      now: t0,
    });

    // Ativa dentro da janela
    expect(
      await validateDeskSessionToken(s1.rawToken, {
        now: new Date(t0.getTime() + 30 * 60 * 1000),
        touch: false,
      }),
    ).not.toBeNull();

    // Inativa após > 2h sem atividade
    expect(
      await validateDeskSessionToken(s1.rawToken, {
        now: new Date(t0.getTime() + DESK_SESSION_IDLE_MS + 1000),
        touch: false,
      }),
    ).toBeNull();

    // Expirada após > 12h mesmo com atividade recente
    const sess2Row = sessionsStore.get(s2.sessionId)!;
    sess2Row.lastSeenAt = new Date(t0.getTime() + DESK_SESSION_MAX_MS - 1000);
    expect(
      await validateDeskSessionToken(s2.rawToken, {
        now: new Date(t0.getTime() + DESK_SESSION_MAX_MS + 1000),
        touch: false,
      }),
    ).toBeNull();

    // Revogação global ("Sair de todos os dispositivos")
    const s3 = await createDeskSession({
      userId: "u_admin",
      stage: "VERIFIED",
      now: t0,
    });
    const revoked = await revokeAllDeskSessionsForUser("u_admin");
    expect(revoked).toBeGreaterThanOrEqual(1);
    expect(
      await validateDeskSessionToken(s3.rawToken, { now: t0, touch: false }),
    ).toBeNull();
  });

  it("preserva isolamento de notas internas sem afetar waitingSince", () => {
    expect(isInternalNoteMarker({ __internal: "note" })).toBe(true);
    expect(isInternalNoteMarker([])).toBe(false);

    const t1 = new Date("2026-11-25T10:00:00Z");
    const t2 = new Date("2026-11-25T10:05:00Z");
    const waiting = computeSharedWaitingSince([
      { role: "CLIENT", createdAt: t1 },
      { role: "SYSTEM", createdAt: t2 },
    ]);
    expect(waiting).toBe(t1.toISOString());
  });
});
