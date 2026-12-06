import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma, mockSend, state } = vi.hoisted(() => {
  type Thread = {
    analysisId: string;
    clientLastReadAt: Date | null;
    clientEmailNotifiedAt: Date | null;
  };
  const state = {
    message: null as null | { threadId: string; role: string; createdAt: Date },
    thread: null as null | Thread,
    user: null as null | { email: string; name: string | null; emailVerifiedAt: Date | null },
    claimCount: null as number | null,
  };
  const matchesClaim = (where: { AND: Array<{ OR: Array<Record<string, unknown>> }> }) => {
    const t = state.thread!;
    const [notified, read] = where.AND;
    const okNotified = notified!.OR.some((c) =>
      c.clientEmailNotifiedAt === null
        ? t.clientEmailNotifiedAt === null
        : t.clientEmailNotifiedAt !== null &&
          t.clientEmailNotifiedAt <= (c.clientEmailNotifiedAt as { lte: Date }).lte,
    );
    const okRead = read!.OR.some((c) =>
      c.clientLastReadAt === null
        ? t.clientLastReadAt === null
        : t.clientLastReadAt !== null &&
          t.clientLastReadAt < (c.clientLastReadAt as { lt: Date }).lt,
    );
    return okNotified && okRead;
  };
  const mockPrisma = {
    deskMessage: { findUnique: vi.fn(async () => state.message) },
    deskThread: {
      findUnique: vi.fn(async () => (state.thread ? { ...state.thread } : null)),
      updateMany: vi.fn(
        async (args: {
          where: { AND?: Array<{ OR: Array<Record<string, unknown>> }>; clientEmailNotifiedAt?: Date };
          data: { clientEmailNotifiedAt: Date | null };
        }) => {
          if (args.where.AND) {
            const ok = state.claimCount !== null ? state.claimCount > 0 : matchesClaim(args.where as never);
            if (!ok) return { count: 0 };
            state.thread!.clientEmailNotifiedAt = args.data.clientEmailNotifiedAt;
            return { count: 1 };
          }
          // devolução da reserva
          if (state.thread!.clientEmailNotifiedAt?.getTime() === args.where.clientEmailNotifiedAt?.getTime()) {
            state.thread!.clientEmailNotifiedAt = args.data.clientEmailNotifiedAt;
            return { count: 1 };
          }
          return { count: 0 };
        },
      ),
    },
    analysis: {
      findUnique: vi.fn(async () => (state.user ? { user: state.user } : null)),
    },
  };
  const mockSend = vi.fn(async () => ({ ok: true as const, provider: "dev" as const, devPreview: true }));
  return { mockPrisma, mockSend, state };
});

vi.mock("@/lib/db/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/email/mailer", () => ({
  buildAnalysisChatUrl: (id: string) => `https://app.test/analyses/${id}#consultora`,
  sendConsultantReplyEmail: (...args: unknown[]) => (mockSend as (...a: unknown[]) => unknown)(...args),
}));

import {
  processConsultantReplyEmail,
  REPLY_EMAIL_DEFAULT_GRACE_MS,
  replyEmailGraceMs,
} from "./reply-email";

const NOW = new Date("2026-12-06T15:00:00Z");
const REPLY_AT = new Date("2026-12-06T14:59:00Z");
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000);
const run = () => processConsultantReplyEmail({ threadId: "t1", messageId: "m1" }, () => NOW);

beforeEach(() => {
  vi.clearAllMocks();
  state.message = { threadId: "t1", role: "CONSULTANT", createdAt: REPLY_AT };
  state.thread = { analysisId: "a1", clientLastReadAt: minutesAgo(90), clientEmailNotifiedAt: null };
  state.user = { email: "cliente@example.com", name: "Maria Clara", emailVerifiedAt: minutesAgo(10_000) };
  state.claimCount = null;
});

describe("aviso por e-mail quando a consultora responde", () => {
  it("envia quando a cliente não leu, com o link da cartela e sem dados da consultora", async () => {
    await expect(run()).resolves.toBe("sent");
    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(mockSend).toHaveBeenCalledWith({
      to: "cliente@example.com",
      recipientName: "Maria Clara",
      locale: "pt",
      analysisUrl: "https://app.test/analyses/a1#consultora",
    });
    expect(state.thread!.clientEmailNotifiedAt).toEqual(NOW);
  });

  it("não envia se a cliente já leu a resposta", async () => {
    state.thread!.clientLastReadAt = new Date(REPLY_AT.getTime() + 5_000);
    await expect(run()).resolves.toBe("read");
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("no máximo 1 aviso a cada 30 min por conversa", async () => {
    state.thread!.clientEmailNotifiedAt = minutesAgo(29);
    await expect(run()).resolves.toBe("throttled");
    state.thread!.clientEmailNotifiedAt = minutesAgo(30);
    await expect(run()).resolves.toBe("sent");
    expect(mockSend).toHaveBeenCalledTimes(1);
  });

  it("dois avisos seguidos da mesma conversa geram um e-mail só", async () => {
    await expect(run()).resolves.toBe("sent");
    await expect(run()).resolves.toBe("throttled");
    expect(mockSend).toHaveBeenCalledTimes(1);
  });

  it("corrida perdida na reserva atômica não envia", async () => {
    state.claimCount = 0;
    await expect(run()).resolves.toBe("throttled");
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("ignora nota interna, mensagem de outra conversa e conversa inexistente", async () => {
    state.message = { threadId: "t1", role: "INTERNAL_NOTE", createdAt: REPLY_AT };
    await expect(run()).resolves.toBe("not_found");
    state.message = { threadId: "outra", role: "CONSULTANT", createdAt: REPLY_AT };
    await expect(run()).resolves.toBe("not_found");
    state.message = { threadId: "t1", role: "CONSULTANT", createdAt: REPLY_AT };
    state.thread = null;
    await expect(run()).resolves.toBe("not_found");
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("não envia para e-mail não confirmado", async () => {
    state.user!.emailVerifiedAt = null;
    await expect(run()).resolves.toBe("unverified");
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("falha do provedor devolve a vaga para a próxima resposta", async () => {
    mockSend.mockRejectedValueOnce(new Error("provedor fora"));
    await expect(run()).resolves.toBe("failed");
    expect(state.thread!.clientEmailNotifiedAt).toBeNull();
    await expect(run()).resolves.toBe("sent");
  });

  it("folga configurável entre 0 e 90 s (padrão 60 s)", () => {
    expect(replyEmailGraceMs({})).toBe(REPLY_EMAIL_DEFAULT_GRACE_MS);
    expect(replyEmailGraceMs({ DESK_REPLY_EMAIL_GRACE_SECONDS: "0" })).toBe(0);
    expect(replyEmailGraceMs({ DESK_REPLY_EMAIL_GRACE_SECONDS: "5" })).toBe(5_000);
    expect(replyEmailGraceMs({ DESK_REPLY_EMAIL_GRACE_SECONDS: "600" })).toBe(90_000);
    expect(replyEmailGraceMs({ DESK_REPLY_EMAIL_GRACE_SECONDS: "abc" })).toBe(REPLY_EMAIL_DEFAULT_GRACE_MS);
  });
});
