import { beforeEach, describe, expect, it, vi } from "vitest";

type Order = {
  analysisId: string | null;
  userId: string;
  sku: "ANALYSIS" | "CHAT_EXTENSION" | "REVIEW";
  status: "PAID" | "PENDING";
  paidAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

const store: { orders: Order[]; calls: number } = { orders: [], calls: 0 };

vi.mock("@/lib/security/config", () => ({ paymentsEnabled: () => true }));

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    paymentOrder: {
      findMany: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        store.calls += 1;
        const skus = (where.sku as { in: string[] }).in;
        const ids = (where.analysisId as { in?: string[] } | string | undefined);
        return store.orders
          .filter((o) => o.status === where.status)
          .filter((o) => skus.includes(o.sku))
          .filter((o) => (where.userId ? o.userId === where.userId : true))
          .filter((o) =>
            typeof ids === "string"
              ? o.analysisId === ids
              : ids?.in
                ? ids.in.includes(o.analysisId ?? "")
                : true,
          )
          .sort((a, b) => (a.paidAt?.getTime() ?? 0) - (b.paidAt?.getTime() ?? 0));
      }),
    },
  },
}));

const { resolveChatAccess, resolveChatAccessForAnalyses } = await import(
  "@/lib/desk/chat-access"
);

const H = 60 * 60 * 1000;
const T0 = new Date("2026-12-01T12:00:00.000Z");
const at = (h: number) => new Date(T0.getTime() + h * H);
const order = (o: Partial<Order> & Pick<Order, "analysisId" | "userId" | "sku">): Order => ({
  status: "PAID",
  paidAt: at(0),
  createdAt: at(0),
  updatedAt: at(0),
  ...o,
});

describe("resolveChatAccessForAnalyses", () => {
  beforeEach(() => {
    store.calls = 0;
    store.orders = [
      // a1: análise paga + 1 extensão
      order({ analysisId: "a1", userId: "u1", sku: "ANALYSIS", paidAt: at(0) }),
      order({ analysisId: "a1", userId: "u1", sku: "CHAT_EXTENSION", paidAt: at(80) }),
      // a2: análise paga há muito tempo (janela encerrada)
      order({ analysisId: "a2", userId: "u2", sku: "ANALYSIS", paidAt: at(-500) }),
      // a3: pedido de OUTRA pessoa na análise de u3 não pode liberar acesso
      order({ analysisId: "a3", userId: "intrusa", sku: "ANALYSIS", paidAt: at(0) }),
      // pendente não conta
      order({ analysisId: "a3", userId: "u3", sku: "CHAT_EXTENSION", status: "PENDING" }),
    ];
  });

  it("dá o mesmo resultado da consulta individual, com uma consulta só", async () => {
    const now = at(100);
    const pairs = [
      { analysisId: "a1", userId: "u1" },
      { analysisId: "a2", userId: "u2" },
      { analysisId: "a3", userId: "u3" },
      { analysisId: "a4", userId: "u4" },
    ];
    const batch = await resolveChatAccessForAnalyses(pairs, now);
    expect(store.calls).toBe(1);

    for (const p of pairs) {
      const single = await resolveChatAccess(p.userId, p.analysisId, now);
      expect(batch.get(p.analysisId)).toEqual(single);
    }
  });

  it("aplica as regras de janela por análise", async () => {
    const batch = await resolveChatAccessForAnalyses(
      [
        { analysisId: "a1", userId: "u1" },
        { analysisId: "a2", userId: "u2" },
        { analysisId: "a3", userId: "u3" },
      ],
      at(100),
    );
    expect(batch.get("a1")?.canSend).toBe(true);
    expect(batch.get("a2")?.canSend).toBe(false);
    expect(batch.get("a3")?.canSend).toBe(false);
  });

  it("lista vazia não consulta o banco", async () => {
    const batch = await resolveChatAccessForAnalyses([], at(0));
    expect(batch.size).toBe(0);
    expect(store.calls).toBe(0);
  });
});
