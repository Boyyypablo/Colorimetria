import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import type { PaymentOrder } from "@prisma/client";

const {
  mockAuth,
  mockCreateSession,
  mockRetrieveSession,
  ordersStore,
  mockAnalyses,
  mockUsers,
  resetSeq,
  makeOrder,
  mockPrisma,
} = vi.hoisted(() => {
  const mockAuth = vi.fn();
  const mockCreateSession = vi.fn();
  const mockRetrieveSession = vi.fn();
  const ordersStore = new Map<string, PaymentOrder>();
  const mockAnalyses = new Map<
    string,
    { id: string; userId: string; status: string; photoQuality: unknown }
  >();
  const mockUsers = new Map<
    string,
    { id: string; email: string; name: string | null }
  >();
  let orderSeq = 1;

  const resetSeq = () => {
    orderSeq = 1;
  };

  function makeOrder(
    partial: Partial<PaymentOrder> &
      Pick<PaymentOrder, "userId" | "sku" | "amountCents">,
  ): PaymentOrder {
    const now = new Date();
    return {
      id: partial.id ?? `ord_${orderSeq++}`,
      userId: partial.userId,
      sku: partial.sku,
      amountCents: partial.amountCents,
      currency: partial.currency ?? "BRL",
      status: partial.status ?? "PENDING",
      provider: partial.provider ?? "stripe",
      stripeSessionId: partial.stripeSessionId ?? null,
      stripePaymentIntentId: partial.stripePaymentIntentId ?? null,
      billingType: partial.billingType ?? "STRIPE_CHECKOUT",
      invoiceUrl: partial.invoiceUrl ?? null,
      analysisId: partial.analysisId ?? null,
      paidAt: partial.paidAt ?? null,
      expiresAt: partial.expiresAt ?? null,
      chatDays: partial.chatDays ?? null,
      createdAt: partial.createdAt ?? now,
      updatedAt: partial.updatedAt ?? now,
    };
  }

  function matchesWhere(
    order: PaymentOrder,
    where: Record<string, unknown>,
  ): boolean {
    for (const [key, cond] of Object.entries(where)) {
      if (key === "OR" && Array.isArray(cond)) {
        const ok = cond.some((sub) =>
          matchesWhere(order, sub as Record<string, unknown>),
        );
        if (!ok) return false;
        continue;
      }
      const val = (order as Record<string, unknown>)[key];
      if (
        cond &&
        typeof cond === "object" &&
        !Array.isArray(cond) &&
        !(cond instanceof Date)
      ) {
        const obj = cond as Record<string, unknown>;
        if ("in" in obj && Array.isArray(obj.in) && !obj.in.includes(val))
          return false;
        if ("notIn" in obj && Array.isArray(obj.notIn) && obj.notIn.includes(val))
          return false;
        if ("not" in obj && val === obj.not) return false;
        if ("gt" in obj && obj.gt instanceof Date) {
          if (!(val instanceof Date) || val.getTime() <= obj.gt.getTime())
            return false;
        }
        continue;
      }
      if (val !== cond) return false;
    }
    return true;
  }

  const mockPrisma = {
    analysis: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        return mockAnalyses.get(where.id) ?? null;
      }),
    },
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        return mockUsers.get(where.id) ?? null;
      }),
    },
    paymentOrder: {
      findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        const list = [...ordersStore.values()].filter((o) =>
          matchesWhere(o, where),
        );
        list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return list[0] ?? null;
      }),
      findUnique: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        for (const order of ordersStore.values()) {
          if (matchesWhere(order, where)) return order;
        }
        return null;
      }),
      create: vi.fn(
        async ({
          data,
        }: {
          data: Partial<PaymentOrder> &
            Pick<PaymentOrder, "userId" | "sku" | "amountCents">;
        }) => {
          const order = makeOrder(data);
          ordersStore.set(order.id, order);
          return order;
        },
      ),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<PaymentOrder>;
        }) => {
          const current = ordersStore.get(where.id);
          if (!current) throw new Error("Not found");
          const updated = { ...current, ...data, updatedAt: new Date() };
          ordersStore.set(where.id, updated);
          return updated;
        },
      ),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: Record<string, unknown>;
          data: Partial<PaymentOrder>;
        }) => {
          let count = 0;
          for (const [id, order] of ordersStore.entries()) {
            if (matchesWhere(order, where)) {
              ordersStore.set(id, { ...order, ...data, updatedAt: new Date() });
              count++;
            }
          }
          return { count };
        },
      ),
    },
  };

  return {
    mockAuth,
    mockCreateSession,
    mockRetrieveSession,
    ordersStore,
    mockAnalyses,
    mockUsers,
    resetSeq,
    makeOrder,
    mockPrisma,
  };
});

vi.mock("@/lib/auth", () => ({
  auth: (...args: unknown[]) => mockAuth(...args),
}));

vi.mock("@/lib/db/prisma", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/payments/stripe", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/payments/stripe")>();
  return {
    ...actual,
    createStripeCheckoutSession: (...args: unknown[]) => mockCreateSession(...args),
    retrieveStripeCheckoutSession: (...args: unknown[]) => mockRetrieveSession(...args),
  };
});

import { POST as createPaymentRoute } from "@/app/api/payments/route";
import { GET as getPaymentRoute } from "@/app/api/payments/[id]/route";
import { POST as stripeWebhookRoute } from "@/app/api/webhooks/stripe/route";

const ORIGINAL_ENV = { ...process.env };
const TEST_WEBHOOK_SECRET = "whsec_test_unit_secret_1234567890";

function buildSignedWebhookRequest(
  event: Record<string, unknown>,
  secret = TEST_WEBHOOK_SECRET,
) {
  const payload = JSON.stringify(event);
  const signature = Stripe.webhooks.generateTestHeaderString({
    payload,
    secret,
  });
  return new Request("http://localhost:3000/api/webhooks/stripe", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "stripe-signature": signature,
    },
    body: payload,
  });
}

beforeEach(() => {
  ordersStore.clear();
  mockAnalyses.clear();
  mockUsers.clear();
  resetSeq();
  vi.clearAllMocks();

  process.env.PAYMENTS_ENABLED = "true";
  process.env.STRIPE_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
  delete process.env.PAYMENT_PRICE_ANALYSIS_CENTS;
  delete process.env.PAYMENT_PRICE_REVIEW_CENTS;

  mockUsers.set("usr_1", {
    id: "usr_1",
    email: "maria@example.com",
    name: "Maria",
  });
  mockAuth.mockResolvedValue({ user: { id: "usr_1" } });
});

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe("POST /api/payments (Stripe Hosted Checkout)", () => {
  it("REVIEW é legado: não se compra mais (acesso sem prazo)", async () => {
    mockAnalyses.set("ana_legacy", {
      id: "ana_legacy",
      userId: "usr_1",
      status: "APPROVED",
      photoQuality: { qualityBand: "boa", faceDetected: true },
    });
    const req = new Request("http://localhost:3000/api/payments", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sku: "REVIEW", analysisId: "ana_legacy" }),
    });
    const res = await createPaymentRoute(req);
    expect(res.status).toBe(400);
    expect(mockCreateSession).not.toHaveBeenCalled();
  });

  it("Essencial grava 7 dias de chat; upgrade para Premium cobra só a diferença e grava 30 dias", async () => {
    mockAnalyses.set("ana_up", {
      id: "ana_up",
      userId: "usr_1",
      status: "READY",
      photoQuality: { qualityBand: "boa", faceDetected: true },
    });
    const essential = makeOrder({
      id: "ord_essential",
      userId: "usr_1",
      sku: "ANALYSIS",
      amountCents: 14700,
      status: "PAID",
      analysisId: "ana_up",
      paidAt: new Date(),
      chatDays: 7,
    });
    ordersStore.set(essential.id, essential);

    mockCreateSession.mockResolvedValueOnce({
      id: "cs_test_upgrade",
      url: "https://checkout.stripe.com/c/pay/cs_test_upgrade",
      status: "open",
      payment_status: "unpaid",
      payment_intent: null,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });

    const res = await createPaymentRoute(
      new Request("http://localhost:3000/api/payments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sku: "PREMIUM", analysisId: "ana_up" }),
      }),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.order.sku).toBe("PREMIUM");
    expect(json.order.amountCents).toBe(39700 - 14700);
    expect(ordersStore.get(json.order.id)?.chatDays).toBe(30);
    const sessionInput = mockCreateSession.mock.calls[0]?.[0] as { upgrade?: boolean };
    expect(sessionInput.upgrade).toBe(true);

    // Já Premium: comprar o Essencial de novo é bloqueado.
    ordersStore.set(json.order.id, {
      ...ordersStore.get(json.order.id)!,
      status: "PAID",
      paidAt: new Date(),
    });
    const again = await createPaymentRoute(
      new Request("http://localhost:3000/api/payments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sku: "ANALYSIS", analysisId: "ana_up" }),
      }),
    );
    expect(again.status).toBe(409);
  });

  it("cria sessão Stripe sem exigir CPF/CNPJ (Premium cheio, sem Essencial antes)", async () => {
    mockAnalyses.set("ana_approved", {
      id: "ana_approved",
      userId: "usr_1",
      status: "APPROVED",
      photoQuality: { qualityBand: "boa", faceDetected: true },
    });

    mockCreateSession.mockResolvedValueOnce({
      id: "cs_test_review_1",
      url: "https://checkout.stripe.com/c/pay/cs_test_review_1",
      status: "open",
      payment_status: "unpaid",
      payment_intent: null,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });

    const req = new Request("http://localhost:3000/api/payments", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sku: "PREMIUM",
        analysisId: "ana_approved",
      }),
    });

    const res = await createPaymentRoute(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.url).toBe("https://checkout.stripe.com/c/pay/cs_test_review_1");
    expect(json.order.sku).toBe("PREMIUM");
    expect(json.order.provider).toBe("stripe");
    expect(json.order.amountCents).toBe(39700);
    expect(ordersStore.get(json.order.id)?.chatDays).toBe(30);
    expect(json.order.status).toBe("AWAITING_PAYMENT");
  });


  it("permite múltiplas renovações CHAT_EXTENSION mesmo já existindo pedido anterior PAID e suporta USD via país", async () => {
    mockAnalyses.set("ana_multi", {
      id: "ana_multi",
      userId: "usr_1",
      status: "APPROVED",
      photoQuality: { qualityBand: "boa", faceDetected: true },
    });

    // Já existe uma renovação paga anteriormente para a mesma análise
    const previousPaid = makeOrder({
      id: "ord_ext_paid_1",
      userId: "usr_1",
      sku: "CHAT_EXTENSION",
      amountCents: 4900,
      currency: "BRL",
      status: "PAID",
      provider: "stripe",
      analysisId: "ana_multi",
      paidAt: new Date(Date.now() - 80 * 60 * 60 * 1000),
    });
    ordersStore.set(previousPaid.id, previousPaid);

    mockCreateSession.mockResolvedValueOnce({
      id: "cs_test_ext_usd_2",
      url: "https://checkout.stripe.com/c/pay/cs_test_ext_usd_2",
      status: "open",
      payment_status: "unpaid",
      payment_intent: null,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });

    const req = new Request("http://localhost:3000/api/payments", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-vercel-ip-country": "US",
      },
      body: JSON.stringify({
        sku: "CHAT_EXTENSION",
        analysisId: "ana_multi",
      }),
    });

    const res = await createPaymentRoute(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.order.id).not.toBe(previousPaid.id);
    expect(json.order.sku).toBe("CHAT_EXTENSION");
    expect(json.order.currency).toBe("USD");
    // R$ 49 convertido pela taxa fallback do teste
    expect(json.order.amountCents).toBe(900);
    expect(ordersStore.get(json.order.id)?.chatDays).toBe(7);
    expect(json.order.status).toBe("AWAITING_PAYMENT");
  });


  it("mantém moeda BRL quando visitante no Brasil escolhe idioma EN (idioma desacoplado de moeda)", async () => {
    mockAnalyses.set("ana_br_en", {
      id: "ana_br_en",
      userId: "usr_1",
      status: "APPROVED",
      photoQuality: { qualityBand: "boa", faceDetected: true },
    });

    mockCreateSession.mockResolvedValueOnce({
      id: "cs_test_br_en",
      url: "https://checkout.stripe.com/c/pay/cs_test_br_en",
      status: "open",
      payment_status: "unpaid",
      payment_intent: null,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });

    const req = new Request("http://localhost:3000/api/payments", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-vercel-ip-country": "BR",
        cookie: "glowing_locale=en",
      },
      body: JSON.stringify({
        sku: "CHAT_EXTENSION",
        analysisId: "ana_br_en",
        locale: "en",
      }),
    });

    const res = await createPaymentRoute(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.order.currency).toBe("BRL");
    expect(json.order.amountCents).toBe(4900);
  });

  it("gera nova sessão quando a sessão pendente anterior expirou na Stripe", async () => {
    mockAnalyses.set("ana_1", {
      id: "ana_1",
      userId: "usr_1",
      status: "READY",
      photoQuality: { qualityBand: "boa", faceDetected: true },
    });

    const stale = makeOrder({
      id: "ord_stale",
      userId: "usr_1",
      sku: "ANALYSIS",
      amountCents: 14700,
      status: "AWAITING_PAYMENT",
      provider: "stripe",
      stripeSessionId: "cs_test_expired_old",
      invoiceUrl: "https://checkout.stripe.com/c/pay/cs_test_expired_old",
      analysisId: "ana_1",
      expiresAt: new Date(Date.now() + 60_000),
    });
    ordersStore.set(stale.id, stale);

    mockRetrieveSession.mockResolvedValueOnce({
      id: "cs_test_expired_old",
      status: "expired",
      payment_status: "unpaid",
      url: null,
    });

    mockCreateSession.mockResolvedValueOnce({
      id: "cs_test_fresh_new",
      url: "https://checkout.stripe.com/c/pay/cs_test_fresh_new",
      status: "open",
      payment_status: "unpaid",
      payment_intent: null,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });

    const req = new Request("http://localhost:3000/api/payments", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sku: "ANALYSIS",
        analysisId: "ana_1",
      }),
    });

    const res = await createPaymentRoute(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.url).toBe("https://checkout.stripe.com/c/pay/cs_test_fresh_new");
    expect(json.order.stripeSessionId).toBe("cs_test_fresh_new");
    expect(ordersStore.get("ord_stale")?.status).toBe("EXPIRED");
  });
});

describe("POST /api/webhooks/stripe", () => {
  it("rejeita assinatura inválida com 400", async () => {
    const req = new Request("http://localhost:3000/api/webhooks/stripe", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "stripe-signature": "t=123,v1=assinatura_invalida",
      },
      body: JSON.stringify({ id: "evt_bad", type: "checkout.session.completed" }),
    });

    const res = await stripeWebhookRoute(req);
    expect(res.status).toBe(400);
  });

  it("checkout.session.completed com payment_status='unpaid' (Pix pendente) NÃO libera acesso", async () => {
    const order = makeOrder({
      id: "ord_pix_pending",
      userId: "usr_1",
      sku: "ANALYSIS",
      amountCents: 6700,
      status: "AWAITING_PAYMENT",
      stripeSessionId: "cs_test_pix_1",
    });
    ordersStore.set(order.id, order);

    const req = buildSignedWebhookRequest({
      id: "evt_pix_unpaid",
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_pix_1",
          status: "complete",
          payment_status: "unpaid",
          payment_intent: "pi_pix_1",
          client_reference_id: order.id,
          metadata: { orderId: order.id },
        },
      },
    });

    const res = await stripeWebhookRoute(req);
    expect(res.status).toBe(200);
    expect(ordersStore.get(order.id)?.status).toBe("AWAITING_PAYMENT");
    expect(ordersStore.get(order.id)?.paidAt).toBeNull();
    expect(ordersStore.get(order.id)?.stripePaymentIntentId).toBe("pi_pix_1");
  });

  it("checkout.session.completed com payment_status='paid' marca PAID e é idempotente em reenvios", async () => {
    const order = makeOrder({
      id: "ord_card_1",
      userId: "usr_1",
      sku: "ANALYSIS",
      amountCents: 6700,
      status: "AWAITING_PAYMENT",
      stripeSessionId: "cs_test_card_1",
    });
    ordersStore.set(order.id, order);

    const event = {
      id: "evt_card_paid",
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_card_1",
          status: "complete",
          payment_status: "paid",
          payment_intent: "pi_card_1",
          client_reference_id: order.id,
          metadata: { orderId: order.id },
        },
      },
    };

    const res1 = await stripeWebhookRoute(buildSignedWebhookRequest(event));
    expect(res1.status).toBe(200);
    const firstPaidAt = ordersStore.get(order.id)?.paidAt;
    expect(ordersStore.get(order.id)?.status).toBe("PAID");
    expect(firstPaidAt).toBeInstanceOf(Date);
    expect(ordersStore.get(order.id)?.stripePaymentIntentId).toBe("pi_card_1");

    // Reenvio duplicado do mesmo webhook
    const res2 = await stripeWebhookRoute(buildSignedWebhookRequest(event));
    expect(res2.status).toBe(200);
    expect(ordersStore.get(order.id)?.status).toBe("PAID");
    expect(ordersStore.get(order.id)?.paidAt?.getTime()).toBe(firstPaidAt?.getTime());
  });

  it("trata async_payment_succeeded, async_payment_failed, expired e charge.refunded", async () => {
    const oSuccess = makeOrder({
      id: "ord_async_ok",
      userId: "usr_1",
      sku: "ANALYSIS",
      amountCents: 6700,
      status: "AWAITING_PAYMENT",
      stripeSessionId: "cs_async_ok",
    });
    const oFail = makeOrder({
      id: "ord_async_fail",
      userId: "usr_1",
      sku: "ANALYSIS",
      amountCents: 6700,
      status: "AWAITING_PAYMENT",
      stripeSessionId: "cs_async_fail",
    });
    const oExpired = makeOrder({
      id: "ord_exp",
      userId: "usr_1",
      sku: "REVIEW",
      amountCents: 12900,
      status: "AWAITING_PAYMENT",
      stripeSessionId: "cs_exp",
    });
    ordersStore.set(oSuccess.id, oSuccess);
    ordersStore.set(oFail.id, oFail);
    ordersStore.set(oExpired.id, oExpired);

    await stripeWebhookRoute(
      buildSignedWebhookRequest({
        id: "evt_async_ok",
        object: "event",
        type: "checkout.session.async_payment_succeeded",
        data: {
          object: {
            id: "cs_async_ok",
            status: "complete",
            payment_status: "paid",
            payment_intent: "pi_async_ok",
            metadata: { orderId: oSuccess.id },
          },
        },
      }),
    );
    expect(ordersStore.get(oSuccess.id)?.status).toBe("PAID");

    await stripeWebhookRoute(
      buildSignedWebhookRequest({
        id: "evt_async_fail",
        object: "event",
        type: "checkout.session.async_payment_failed",
        data: {
          object: {
            id: "cs_async_fail",
            status: "complete",
            payment_status: "unpaid",
            payment_intent: "pi_async_fail",
            metadata: { orderId: oFail.id },
          },
        },
      }),
    );
    expect(ordersStore.get(oFail.id)?.status).toBe("CANCELLED");

    await stripeWebhookRoute(
      buildSignedWebhookRequest({
        id: "evt_expired",
        object: "event",
        type: "checkout.session.expired",
        data: {
          object: {
            id: "cs_exp",
            status: "expired",
            payment_status: "unpaid",
            metadata: { orderId: oExpired.id },
          },
        },
      }),
    );
    expect(ordersStore.get(oExpired.id)?.status).toBe("EXPIRED");

    await stripeWebhookRoute(
      buildSignedWebhookRequest({
        id: "evt_refund",
        object: "event",
        type: "charge.refunded",
        data: {
          object: {
            id: "ch_1",
            payment_intent: "pi_async_ok",
            metadata: {},
          },
        },
      }),
    );
    expect(ordersStore.get(oSuccess.id)?.status).toBe("REFUNDED");
  });
});

describe("GET /api/payments/[id]?sync=1", () => {
  it("reconcilia pedido pendente via stripe.checkout.sessions.retrieve quando pago", async () => {
    const order = makeOrder({
      id: "ord_sync_1",
      userId: "usr_1",
      sku: "ANALYSIS",
      amountCents: 6700,
      status: "AWAITING_PAYMENT",
      provider: "stripe",
      stripeSessionId: "cs_sync_1",
    });
    ordersStore.set(order.id, order);

    mockRetrieveSession.mockResolvedValueOnce({
      id: "cs_sync_1",
      status: "complete",
      payment_status: "paid",
      payment_intent: "pi_sync_1",
      client_reference_id: order.id,
      metadata: { orderId: order.id },
    });

    const req = new Request("http://localhost:3000/api/payments/ord_sync_1?sync=1");
    const res = await getPaymentRoute(req, {
      params: Promise.resolve({ id: "ord_sync_1" }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.order.status).toBe("PAID");
    expect(mockRetrieveSession).toHaveBeenCalledWith("cs_sync_1");

    // Segunda chamada com sync=1 não chama Stripe novamente (já está PAID)
    mockRetrieveSession.mockClear();
    const res2 = await getPaymentRoute(req, {
      params: Promise.resolve({ id: "ord_sync_1" }),
    });
    expect(res2.status).toBe(200);
    expect(mockRetrieveSession).not.toHaveBeenCalled();
  });
});
