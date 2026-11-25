import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  codesStore,
  usersStore,
  sentEmails,
  resetStores,
  mockPrisma,
  mockSendVerificationCodeEmail,
} = vi.hoisted(() => {
  type CodeRow = {
    id: string;
    email: string;
    codeHash: string;
    expiresAt: Date;
    attempts: number;
    consumedAt: Date | null;
    ipHash: string | null;
    createdAt: Date;
  };
  type UserRow = {
    id: string;
    email: string;
    name: string | null;
    passwordHash: string;
    emailVerifiedAt: Date | null;
    lgpdConsentAt: Date | null;
    role: string;
    city: string | null;
    state: string | null;
    about: string | null;
    birthDate: Date | null;
    avatarPath: string | null;
  };

  const codesStore = new Map<string, CodeRow>();
  const usersStore = new Map<string, UserRow>();
  const sentEmails: Array<{ to: string; code: string; recipientName?: string | null }> = [];
  let seq = 1;

  const resetStores = () => {
    codesStore.clear();
    usersStore.clear();
    sentEmails.length = 0;
    seq = 1;
  };

  function matchesCode(row: CodeRow, where: Record<string, unknown>): boolean {
    for (const [k, cond] of Object.entries(where)) {
      const val = (row as Record<string, unknown>)[k];
      if (cond && typeof cond === "object" && !(cond instanceof Date)) {
        const obj = cond as Record<string, unknown>;
        if ("gt" in obj && obj.gt instanceof Date) {
          if (!(val instanceof Date) || val.getTime() <= obj.gt.getTime()) return false;
        }
        if ("gte" in obj && obj.gte instanceof Date) {
          if (!(val instanceof Date) || val.getTime() < obj.gte.getTime()) return false;
        }
        continue;
      }
      if (val !== cond) return false;
    }
    return true;
  }

  const emailVerificationCodeApi = {
    findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
      const list = [...codesStore.values()].filter((r) => matchesCode(r, where));
      list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return list[0] ?? null;
    }),
    count: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
      return [...codesStore.values()].filter((r) => matchesCode(r, where)).length;
    }),
    create: vi.fn(async ({ data }: { data: Omit<CodeRow, "id" | "createdAt" | "consumedAt"> & { createdAt?: Date } }) => {
      const row: CodeRow = {
        id: `code_${seq++}`,
        email: data.email,
        codeHash: data.codeHash,
        expiresAt: data.expiresAt,
        attempts: data.attempts ?? 0,
        consumedAt: null,
        ipHash: data.ipHash ?? null,
        createdAt: data.createdAt ?? new Date(),
      };
      codesStore.set(row.id, row);
      return row;
    }),
    update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<CodeRow> }) => {
      const cur = codesStore.get(where.id);
      if (!cur) throw new Error("Code not found");
      const next = { ...cur, ...data };
      codesStore.set(where.id, next);
      return next;
    }),
    updateMany: vi.fn(async ({ where, data }: { where: Record<string, unknown>; data: Partial<CodeRow> }) => {
      let count = 0;
      for (const [id, row] of codesStore.entries()) {
        if (matchesCode(row, where)) {
          codesStore.set(id, { ...row, ...data });
          count++;
        }
      }
      return { count };
    }),
    delete: vi.fn(async ({ where }: { where: { id: string } }) => {
      codesStore.delete(where.id);
      return { id: where.id };
    }),
  };

  const userApi = {
    findUnique: vi.fn(async ({ where }: { where: { email?: string; id?: string } }) => {
      for (const u of usersStore.values()) {
        if (where.email && u.email === where.email) return u;
        if (where.id && u.id === where.id) return u;
      }
      return null;
    }),
    create: vi.fn(async ({ data }: { data: Partial<UserRow> & { email: string; passwordHash: string } }) => {
      const u: UserRow = {
        id: `usr_${seq++}`,
        email: data.email,
        name: data.name ?? null,
        passwordHash: data.passwordHash,
        emailVerifiedAt: data.emailVerifiedAt ?? null,
        lgpdConsentAt: data.lgpdConsentAt ?? null,
        role: data.role ?? "USER",
        city: data.city ?? null,
        state: data.state ?? null,
        about: data.about ?? null,
        birthDate: data.birthDate ?? null,
        avatarPath: null,
      };
      usersStore.set(u.id, u);
      return u;
    }),
    update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<UserRow> }) => {
      const cur = usersStore.get(where.id);
      if (!cur) throw new Error("User not found");
      const next = { ...cur, ...data };
      usersStore.set(where.id, next);
      return next;
    }),
  };

  const mockPrisma = {
    emailVerificationCode: emailVerificationCodeApi,
    user: userApi,
    $transaction: vi.fn(async <T>(fn: (tx: { emailVerificationCode: typeof emailVerificationCodeApi; user: typeof userApi }) => Promise<T>) => {
      return fn({
        emailVerificationCode: emailVerificationCodeApi,
        user: userApi,
      });
    }),
  };

  const mockSendVerificationCodeEmail = vi.fn(
    async (input: { to: string; code: string; recipientName?: string | null }) => {
      sentEmails.push(input);
      return { ok: true as const, provider: "resend" as const, devPreview: false };
    },
  );

  return {
    codesStore,
    usersStore,
    sentEmails,
    resetStores,
    mockPrisma,
    mockSendVerificationCodeEmail,
  };
});

vi.mock("@/lib/db/prisma", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/email/mailer", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/email/mailer")>();
  return {
    ...actual,
    sendVerificationCodeEmail: (...args: Parameters<typeof actual.sendVerificationCodeEmail>) =>
      mockSendVerificationCodeEmail(...args),
  };
});

import {
  generateSixDigitCode,
  hashVerificationCode,
  requestEmailVerificationCode,
  VERIFICATION_COOLDOWN_MS,
  verifyEmailVerificationCode,
  verifyVerificationCodeHash,
} from "@/lib/auth/email-verification";
import { POST as requestCodeRoute } from "@/app/api/auth/register/request-code/route";
import { POST as registerRoute } from "@/app/api/auth/register/route";

const ORIGINAL_ENV = { ...process.env };

beforeEach(() => {
  resetStores();
  vi.clearAllMocks();
  process.env.AUTH_SECRET = "test-secret-for-otp-hashing";
});

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe("email verification helpers", () => {
  it("gera código de 6 dígitos e valida hash com timingSafeEqual", () => {
    const code = generateSixDigitCode();
    expect(code).toMatch(/^\d{6}$/);

    const hash = hashVerificationCode("Ana@Example.com ", code);
    expect(hash).not.toContain(code);
    expect(verifyVerificationCodeHash("ana@example.com", code, hash)).toBe(true);
    expect(verifyVerificationCodeHash("ana@example.com", "000000", hash)).toBe(false);
    expect(verifyVerificationCodeHash("outro@example.com", code, hash)).toBe(false);
  });

  it("respeita cooldown de 60s, limite de 5 códigos/hora e bloqueia e-mail já cadastrado", async () => {
    const baseTime = new Date("2026-11-25T10:00:00Z");

    const first = await requestEmailVerificationCode({
      email: "nova@example.com",
      name: "Nova",
      now: baseTime,
    });
    expect(first.ok).toBe(true);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]!.code).toMatch(/^\d{6}$/);

    // Imediatamente após (dentro de 60s) -> 429 cooldown
    const tooSoon = await requestEmailVerificationCode({
      email: "nova@example.com",
      now: new Date(baseTime.getTime() + 15_000),
    });
    expect(tooSoon.ok).toBe(false);
    if (!tooSoon.ok) {
      expect(tooSoon.status).toBe(429);
      expect(tooSoon.retryAfterSec).toBe(45);
    }

    // 4 envios adicionais espaçados em > 60s (total 5 na hora)
    for (let i = 1; i <= 4; i++) {
      const r = await requestEmailVerificationCode({
        email: "nova@example.com",
        now: new Date(baseTime.getTime() + i * (VERIFICATION_COOLDOWN_MS + 5_000)),
      });
      expect(r.ok).toBe(true);
    }

    // 6º envio na mesma hora -> 429
    const sixth = await requestEmailVerificationCode({
      email: "nova@example.com",
      now: new Date(baseTime.getTime() + 5 * (VERIFICATION_COOLDOWN_MS + 5_000)),
    });
    expect(sixth.ok).toBe(false);
    if (!sixth.ok) {
      expect(sixth.status).toBe(429);
    }

    // E-mail já cadastrado -> 409
    await mockPrisma.user.create({
      data: { email: "jaexiste@example.com", passwordHash: "hash" },
    });
    const dup = await requestEmailVerificationCode({
      email: "jaexiste@example.com",
      now: baseTime,
    });
    expect(dup).toMatchObject({ ok: false, status: 409 });
  });

  it("bloqueia código expirado e excede limite após 5 tentativas incorretas", async () => {
    const t0 = new Date("2026-11-25T12:00:00Z");
    await requestEmailVerificationCode({ email: "teste@example.com", now: t0 });
    const issuedCode = sentEmails[0]!.code;

    // Expirado após 10 min + 1s
    const expired = await verifyEmailVerificationCode({
      email: "teste@example.com",
      code: issuedCode,
      now: new Date(t0.getTime() + 10 * 60 * 1000 + 1000),
    });
    expect(expired).toMatchObject({ ok: false, status: 400 });

    // 5 tentativas erradas dentro do prazo
    const wrongCode = issuedCode === "111111" ? "222222" : "111111";
    for (let i = 1; i <= 4; i++) {
      const attempt = await verifyEmailVerificationCode({
        email: "teste@example.com",
        code: wrongCode,
        now: new Date(t0.getTime() + i * 1000),
      });
      expect(attempt).toMatchObject({ ok: false, status: 400 });
    }
    const fifthAttempt = await verifyEmailVerificationCode({
      email: "teste@example.com",
      code: wrongCode,
      now: new Date(t0.getTime() + 5000),
    });
    expect(fifthAttempt).toMatchObject({ ok: false, status: 429 });

    // Mesmo o código correto agora foi invalidado/consumido
    const afterLock = await verifyEmailVerificationCode({
      email: "teste@example.com",
      code: issuedCode,
      now: new Date(t0.getTime() + 6000),
    });
    expect(afterLock).toMatchObject({ ok: false, status: 400 });
  });
});

describe("API /api/auth/register/request-code + /api/auth/register", () => {
  it("exige código válido de 6 dígitos, grava emailVerifiedAt e consome o código uma única vez", async () => {
    const reqCode = new Request("http://localhost:3000/api/auth/register/request-code", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "203.0.113.10",
      },
      body: JSON.stringify({
        email: "Cliente.Nova@Example.com",
        name: "Clara",
      }),
    });

    const codeRes = await requestCodeRoute(reqCode);
    expect(codeRes.status).toBe(200);
    const codeJson = await codeRes.json();
    expect(codeJson.ok).toBe(true);
    expect(codeJson.code).toBeUndefined();
    expect(sentEmails).toHaveLength(1);
    const otp = sentEmails[0]!.code;

    // Tentativa sem código -> 400
    const badRes = await registerRoute(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.11",
        },
        body: JSON.stringify({
          name: "Clara",
          email: "cliente.nova@example.com",
          password: "Password123!",
          lgpdConsent: true,
        }),
      }),
    );
    expect(badRes.status).toBe(400);

    // Cadastro com código válido -> 201 + emailVerifiedAt preenchido
    const okRes = await registerRoute(
      new Request("http://localhost:3000/api/auth/register", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.12",
        },
        body: JSON.stringify({
          name: "Clara",
          email: "cliente.nova@example.com",
          password: "Password123!",
          verificationCode: otp,
          lgpdConsent: true,
        }),
      }),
    );
    expect(okRes.status).toBe(201);
    const createdUser = [...usersStore.values()][0];
    expect(createdUser?.email).toBe("cliente.nova@example.com");
    expect(createdUser?.emailVerifiedAt).toBeInstanceOf(Date);

    // Código foi consumido e não pode ser reutilizado
    const consumedRow = [...codesStore.values()][0];
    expect(consumedRow?.consumedAt).toBeInstanceOf(Date);
  });
});
