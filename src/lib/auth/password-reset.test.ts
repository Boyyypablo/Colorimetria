import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
};

const { codes, users, sent, prisma } = vi.hoisted(() => {
  const codes: CodeRow[] = [];
  const users = new Map<string, UserRow>();
  const sent: Array<{ to: string; code: string; purpose?: string }> = [];

  function matches(code: CodeRow, where: Record<string, unknown> | undefined) {
    if (!where) return true;
    if (typeof where.id === "string" && code.id !== where.id) return false;
    if (typeof where.email === "string" && code.email !== where.email) return false;
    if ("consumedAt" in where && where.consumedAt === null && code.consumedAt !== null) {
      return false;
    }
    const expiresAt = where.expiresAt as { gt?: Date } | undefined;
    if (expiresAt?.gt && !(code.expiresAt > expiresAt.gt)) return false;
    return true;
  }

  type Tx = {
    user: {
      update: (args: {
        where: { id: string };
        data: Partial<UserRow>;
      }) => Promise<UserRow>;
    };
    emailVerificationCode: {
      updateMany: (args: {
        where: Record<string, unknown>;
        data: Partial<CodeRow>;
      }) => Promise<{ count: number }>;
    };
  };

  const prisma = {
    user: {
      findUnique: async ({ where }: { where: { email: string } }) =>
        users.get(where.email) ?? null,
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<UserRow>;
      }) => {
        const user = [...users.values()].find((row) => row.id === where.id);
        if (!user) throw new Error("user missing");
        Object.assign(user, data);
        return user;
      },
    },
    emailVerificationCode: {
      findFirst: async ({ where }: { where?: Record<string, unknown> }) => {
        const rows = codes
          .filter((code) => matches(code, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return rows[0] ?? null;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Partial<CodeRow>;
      }) => {
        let count = 0;
        for (const code of codes) {
          if (!matches(code, where)) continue;
          Object.assign(code, data);
          count += 1;
        }
        return { count };
      },
      create: async ({ data }: { data: Omit<CodeRow, "id" | "consumedAt" | "attempts"> & Partial<CodeRow> }) => {
        const row: CodeRow = {
          id: `code-${codes.length + 1}`,
          consumedAt: null,
          attempts: 0,
          ipHash: data.ipHash ?? null,
          email: data.email,
          codeHash: data.codeHash,
          expiresAt: data.expiresAt,
          createdAt: data.createdAt,
        };
        codes.push(row);
        return { id: row.id };
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<CodeRow>;
      }) => {
        const row = codes.find((code) => code.id === where.id);
        if (!row) throw new Error("code missing");
        Object.assign(row, data);
        return row;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const index = codes.findIndex((code) => code.id === where.id);
        if (index >= 0) codes.splice(index, 1);
      },
    },
    $transaction: async (fn: (tx: Tx) => Promise<unknown>) => fn(prisma as Tx),
  };

  return { codes, users, sent, prisma };
});

vi.mock("@/lib/db/prisma", () => ({ prisma }));
vi.mock("@/lib/email/mailer", () => ({
  EmailProviderError: class EmailProviderError extends Error {
    status = 502;
  },
  sendVerificationCodeEmail: vi.fn(async (input: { to: string; code: string; purpose?: string }) => {
    sent.push(input);
    return { ok: true, provider: "dev", devPreview: true };
  }),
}));

import {
  confirmPasswordReset,
  requestPasswordReset,
  resetStorageEmail,
} from "@/lib/auth/password-reset";

describe("password reset", () => {
  beforeEach(() => {
    codes.splice(0, codes.length);
    users.clear();
    sent.splice(0, sent.length);
  });

  it("não revela conta inexistente e não envia código", async () => {
    const outcome = await requestPasswordReset({
      email: "ninguem@example.com",
      locale: "pt",
    });
    expect(outcome.ok).toBe(true);
    expect(sent).toHaveLength(0);
    expect(codes).toHaveLength(0);
  });

  it("envia código só para conta existente e troca a senha", async () => {
    users.set("ana@example.com", {
      id: "user-1",
      email: "ana@example.com",
      name: "Ana",
      passwordHash: "old",
    });

    const requested = await requestPasswordReset({
      email: "Ana@example.com",
      locale: "pt",
    });
    expect(requested.ok).toBe(true);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe("ana@example.com");
    expect(sent[0]?.purpose).toBe("reset");
    expect(codes[0]?.email).toBe(resetStorageEmail("ana@example.com"));

    const confirmed = await confirmPasswordReset({
      email: "ana@example.com",
      code: sent[0]!.code,
      password: "senha-nova-8",
      locale: "pt",
    });
    expect(confirmed.ok).toBe(true);
    const user = users.get("ana@example.com");
    expect(user?.passwordHash).not.toBe("old");
    expect(await bcrypt.compare("senha-nova-8", user!.passwordHash)).toBe(true);
    expect(codes[0]?.consumedAt).toBeInstanceOf(Date);

    const reused = await confirmPasswordReset({
      email: "ana@example.com",
      code: sent[0]!.code,
      password: "outra-senha-8",
      locale: "pt",
    });
    expect(reused.ok).toBe(false);
  });
});
