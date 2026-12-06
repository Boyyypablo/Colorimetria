import type { PaymentOrder, PaymentSku } from "@prisma/client";
import type Stripe from "stripe";
import { prisma } from "@/lib/db/prisma";
import type { AppCurrency, AppLocale } from "@/lib/i18n/locale";
import {
  appBaseUrl,
  paymentsEnabled,
  resolvePriceCentsForSku,
} from "@/lib/payments/config";
import {
  createStripeCheckoutSession,
  extractStripePaymentIntentId,
  retrieveStripeCheckoutSession,
} from "@/lib/payments/stripe";
import {
  CHAT_WINDOW_DAYS,
  chatDaysForSku,
  isUnlockSku,
} from "@/lib/desk/chat-plans";

const REUSE_WINDOW_MS = 24 * 60 * 60 * 1000;

export function skuLabel(
  sku: PaymentSku,
  locale: AppLocale = "pt",
): string {
  if (sku === "ANALYSIS") {
    return locale === "en"
      ? "Essential personal color analysis — Glowing"
      : "Colorimetria Essencial — Glowing";
  }
  if (sku === "PREMIUM") {
    return locale === "en"
      ? "Premium personal color analysis — Glowing"
      : "Colorimetria Premium — Glowing";
  }
  return locale === "en"
    ? `${CHAT_WINDOW_DAYS} more days of consultant chat — Glowing`
    : `+${CHAT_WINDOW_DAYS} dias de chat com consultora — Glowing`;
}

/**
 * Upgrade Essencial → Premium: quem já pagou o Essencial desta análise paga só a diferença.
 * Retorna o valor do upgrade ou null quando não se aplica (sem Essencial pago ou moeda diferente).
 */
export async function premiumUpgradeAmountCents(input: {
  userId: string;
  analysisId: string | null | undefined;
  currency: AppCurrency;
  premiumAmountCents: number;
}): Promise<number | null> {
  if (!input.analysisId) return null;
  const paidEssential = await prisma.paymentOrder.findFirst({
    where: {
      userId: input.userId,
      analysisId: input.analysisId,
      sku: "ANALYSIS",
      status: "PAID",
      currency: input.currency,
    },
    orderBy: { paidAt: "desc" },
    select: { amountCents: true },
  });
  if (!paidEssential) return null;
  // Stripe exige valor mínimo; o upgrade nunca fica abaixo de 1/4 do Premium.
  return Math.max(
    input.premiumAmountCents - paidEssential.amountCents,
    Math.round(input.premiumAmountCents / 4),
  );
}

export type CreatePaymentInput = {
  userId: string;
  userEmail: string;
  userName: string | null;
  sku: PaymentSku;
  analysisId?: string | null;
  currency?: AppCurrency;
  locale?: AppLocale;
  baseUrl?: string;
};

/**
 * Localiza pedido reutilizável:
 * - ANALYSIS / PREMIUM: reutiliza PAID (vinculado ou órfão) ou PENDING/AWAITING_PAYMENT aberto do mesmo SKU.
 * - CHAT_EXTENSION / REVIEW: NUNCA retorna um pedido PAID antigo (permite renovar +7 dias
 *   quantas vezes a cliente quiser). Só reutiliza um pedido PENDING/AWAITING_PAYMENT aberto.
 */
export async function findReusableOrder(input: {
  userId: string;
  sku: PaymentSku;
  analysisId?: string | null;
}): Promise<PaymentOrder | null> {
  const now = new Date();
  const unlock = isUnlockSku(input.sku);

  if (unlock) {
    if (input.analysisId) {
      const paidForAnalysis = await prisma.paymentOrder.findFirst({
        where: {
          userId: input.userId,
          sku: input.sku,
          status: "PAID",
          analysisId: input.analysisId,
        },
        orderBy: { paidAt: "desc" },
      });
      if (paidForAnalysis) return paidForAnalysis;
    }

    const paidOrphan = await prisma.paymentOrder.findFirst({
      where: {
        userId: input.userId,
        sku: input.sku,
        status: "PAID",
        analysisId: null,
      },
      orderBy: { paidAt: "desc" },
    });
    if (paidOrphan) return paidOrphan;
  }

  if (
    (input.sku === "CHAT_EXTENSION" || input.sku === "REVIEW") &&
    input.analysisId
  ) {
    const openExtension = await prisma.paymentOrder.findFirst({
      where: {
        userId: input.userId,
        sku: input.sku,
        analysisId: input.analysisId,
        status: { in: ["PENDING", "AWAITING_PAYMENT"] },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      orderBy: { createdAt: "desc" },
    });
    if (openExtension) return openExtension;
    return null;
  }

  if (unlock) {
    if (input.analysisId) {
      const openForAnalysis = await prisma.paymentOrder.findFirst({
        where: {
          userId: input.userId,
          sku: input.sku,
          analysisId: input.analysisId,
          status: { in: ["PENDING", "AWAITING_PAYMENT"] },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        orderBy: { createdAt: "desc" },
      });
      if (openForAnalysis) return openForAnalysis;
    }

    const open = await prisma.paymentOrder.findFirst({
      where: {
        userId: input.userId,
        sku: input.sku,
        status: { in: ["PENDING", "AWAITING_PAYMENT"] },
        analysisId: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      orderBy: { createdAt: "desc" },
    });
    if (open) return open;
  }

  return null;
}

async function attachAnalysisIdIfOrphan(
  order: PaymentOrder,
  sku: PaymentSku,
  analysisId?: string | null,
): Promise<PaymentOrder> {
  if (isUnlockSku(sku) && analysisId && !order.analysisId) {
    return prisma.paymentOrder.update({
      where: { id: order.id },
      data: { analysisId },
    });
  }
  return order;
}

async function createStripePaymentOrder(
  input: CreatePaymentInput,
  reusable: PaymentOrder | null,
): Promise<PaymentOrder> {
  const currency: AppCurrency = input.currency ?? "BRL";
  const locale: AppLocale =
    input.locale ?? (currency === "USD" ? "en" : "pt");
  const listed = await resolvePriceCentsForSku(input.sku, currency);
  const upgradeCents =
    input.sku === "PREMIUM"
      ? await premiumUpgradeAmountCents({
          userId: input.userId,
          analysisId: input.analysisId,
          currency,
          premiumAmountCents: listed.amountCents,
        })
      : null;
  const amountCents = upgradeCents ?? listed.amountCents;
  const baseUrl = input.baseUrl || appBaseUrl();

  if (reusable && reusable.status === "PAID" && isUnlockSku(input.sku)) {
    return attachAnalysisIdIfOrphan(reusable, input.sku, input.analysisId);
  }

  // Se houver sessão Stripe ainda aberta e válida (mesmo valor e moeda), reutiliza.
  // Se a sessão expirou, ficou inválida ou o preço mudou, marca o pedido antigo como EXPIRED e gera outra.
  const samePrice =
    reusable?.amountCents === amountCents && reusable?.currency === currency;
  if (
    reusable &&
    reusable.provider === "stripe" &&
    reusable.stripeSessionId &&
    (reusable.status === "PENDING" || reusable.status === "AWAITING_PAYMENT")
  ) {
    try {
      const existingSession = await retrieveStripeCheckoutSession(
        reusable.stripeSessionId,
      );
      if (existingSession.payment_status === "paid") {
        const reconciled = await applyStripeCheckoutSession(
          existingSession,
          "sync",
        );
        if (reconciled) {
          return attachAnalysisIdIfOrphan(
            reconciled,
            input.sku,
            input.analysisId,
          );
        }
      }

      if (samePrice && existingSession.status === "open" && existingSession.url) {
        const updated = await prisma.paymentOrder.update({
          where: { id: reusable.id },
          data: {
            invoiceUrl: existingSession.url,
            expiresAt: existingSession.expires_at
              ? new Date(existingSession.expires_at * 1000)
              : reusable.expiresAt,
            ...(isUnlockSku(input.sku) &&
            input.analysisId &&
            !reusable.analysisId
              ? { analysisId: input.analysisId }
              : {}),
          },
        });
        return updated;
      }

      await prisma.paymentOrder.updateMany({
        where: {
          id: reusable.id,
          status: { in: ["PENDING", "AWAITING_PAYMENT"] },
        },
        data: { status: "EXPIRED" },
      });
    } catch {
      await prisma.paymentOrder.updateMany({
        where: {
          id: reusable.id,
          status: { in: ["PENDING", "AWAITING_PAYMENT"] },
        },
        data: { status: "EXPIRED" },
      });
    }
  }

  const fallbackExpiresAt = new Date(Date.now() + REUSE_WINDOW_MS);
  const order = await prisma.paymentOrder.create({
    data: {
      userId: input.userId,
      sku: input.sku,
      amountCents,
      currency,
      status: "PENDING",
      provider: "stripe",
      billingType: "STRIPE_CHECKOUT",
      analysisId: input.analysisId ?? null,
      expiresAt: fallbackExpiresAt,
      chatDays: chatDaysForSku(input.sku),
    },
  });

  try {
    const session = await createStripeCheckoutSession({
      orderId: order.id,
      userId: input.userId,
      userEmail: input.userEmail,
      sku: input.sku,
      amountCents,
      currency,
      locale,
      analysisId: input.analysisId ?? null,
      baseUrl,
      upgrade: upgradeCents !== null,
    });

    if (!session.url) {
      throw new Error("Stripe não retornou URL de checkout.");
    }

    const paymentIntentId = extractStripePaymentIntentId(
      session.payment_intent,
    );

    return prisma.paymentOrder.update({
      where: { id: order.id },
      data: {
        stripeSessionId: session.id,
        ...(paymentIntentId ? { stripePaymentIntentId: paymentIntentId } : {}),
        status: "AWAITING_PAYMENT",
        invoiceUrl: session.url,
        expiresAt: session.expires_at
          ? new Date(session.expires_at * 1000)
          : fallbackExpiresAt,
      },
    });
  } catch (err) {
    await prisma.paymentOrder.update({
      where: { id: order.id },
      data: { status: "CANCELLED" },
    });
    throw err;
  }
}

export async function createOrReusePaymentOrder(
  input: CreatePaymentInput,
): Promise<PaymentOrder> {
  if (!paymentsEnabled()) {
    throw new Error("Pagamentos desabilitados (PAYMENTS_ENABLED).");
  }

  if (
    (input.sku === "CHAT_EXTENSION" || input.sku === "REVIEW") &&
    !input.analysisId
  ) {
    throw new Error("analysisId obrigatório para renovação do chat.");
  }

  const reusable = await findReusableOrder({
    userId: input.userId,
    sku: input.sku,
    analysisId: input.analysisId,
  });

  return createStripePaymentOrder(input, reusable);
}

export type StripeSessionTrigger =
  | "completed"
  | "async_payment_succeeded"
  | "async_payment_failed"
  | "expired"
  | "sync";

async function findOrderForStripeSession(
  session: Pick<
    Stripe.Checkout.Session,
    "id" | "client_reference_id" | "metadata"
  >,
): Promise<PaymentOrder | null> {
  if (session.id) {
    const bySession = await prisma.paymentOrder.findUnique({
      where: { stripeSessionId: session.id },
    });
    if (bySession) return bySession;
  }

  const refId =
    session.metadata?.orderId?.trim() ||
    session.client_reference_id?.trim() ||
    null;
  if (refId) {
    return prisma.paymentOrder.findUnique({ where: { id: refId } });
  }

  return null;
}

async function markOrderPaidIdempotent(
  order: PaymentOrder,
  ids: { stripeSessionId?: string | null; stripePaymentIntentId?: string | null },
): Promise<PaymentOrder> {
  const sessionPatch =
    ids.stripeSessionId && !order.stripeSessionId
      ? { stripeSessionId: ids.stripeSessionId }
      : {};
  const piPatch =
    ids.stripePaymentIntentId && !order.stripePaymentIntentId
      ? { stripePaymentIntentId: ids.stripePaymentIntentId }
      : {};

  if (order.status === "PAID" || order.status === "REFUNDED") {
    if (Object.keys(sessionPatch).length > 0 || Object.keys(piPatch).length > 0) {
      return prisma.paymentOrder.update({
        where: { id: order.id },
        data: { ...sessionPatch, ...piPatch },
      });
    }
    return order;
  }

  await prisma.paymentOrder.updateMany({
    where: {
      id: order.id,
      status: { notIn: ["PAID", "REFUNDED"] },
    },
    data: {
      status: "PAID",
      paidAt: new Date(),
      ...sessionPatch,
      ...piPatch,
    },
  });

  const fresh = await prisma.paymentOrder.findUnique({
    where: { id: order.id },
  });
  return fresh ?? order;
}

/**
 * Reconcilia estado de uma Checkout Session da Stripe de forma estritamente idempotente.
 * Nunca libera acesso se `payment_status !== "paid"` em `checkout.session.completed` / `sync`.
 */
export async function applyStripeCheckoutSession(
  session: Pick<
    Stripe.Checkout.Session,
    | "id"
    | "status"
    | "payment_status"
    | "payment_intent"
    | "client_reference_id"
    | "metadata"
  >,
  trigger: StripeSessionTrigger,
): Promise<PaymentOrder | null> {
  const existing = await findOrderForStripeSession(session);
  if (!existing) return null;

  const paymentIntentId = extractStripePaymentIntentId(session.payment_intent);

  if (trigger === "async_payment_succeeded") {
    return markOrderPaidIdempotent(existing, {
      stripeSessionId: session.id,
      stripePaymentIntentId: paymentIntentId,
    });
  }

  if (trigger === "completed" || trigger === "sync") {
    if (session.payment_status === "paid") {
      return markOrderPaidIdempotent(existing, {
        stripeSessionId: session.id,
        stripePaymentIntentId: paymentIntentId,
      });
    }

    if (trigger === "sync" && session.status === "expired") {
      await prisma.paymentOrder.updateMany({
        where: {
          id: existing.id,
          status: { in: ["PENDING", "AWAITING_PAYMENT"] },
        },
        data: { status: "EXPIRED" },
      });
      return (
        (await prisma.paymentOrder.findUnique({ where: { id: existing.id } })) ??
        existing
      );
    }

    if (paymentIntentId && !existing.stripePaymentIntentId) {
      return prisma.paymentOrder.update({
        where: { id: existing.id },
        data: { stripePaymentIntentId: paymentIntentId },
      });
    }
    return existing;
  }

  if (trigger === "async_payment_failed") {
    await prisma.paymentOrder.updateMany({
      where: {
        id: existing.id,
        status: { in: ["PENDING", "AWAITING_PAYMENT"] },
      },
      data: {
        status: "CANCELLED",
        ...(paymentIntentId && !existing.stripePaymentIntentId
          ? { stripePaymentIntentId: paymentIntentId }
          : {}),
      },
    });
    return (
      (await prisma.paymentOrder.findUnique({ where: { id: existing.id } })) ??
      existing
    );
  }

  if (trigger === "expired") {
    await prisma.paymentOrder.updateMany({
      where: {
        id: existing.id,
        status: { in: ["PENDING", "AWAITING_PAYMENT"] },
      },
      data: { status: "EXPIRED" },
    });
    return (
      (await prisma.paymentOrder.findUnique({ where: { id: existing.id } })) ??
      existing
    );
  }

  return existing;
}

export async function applyStripeChargeRefunded(
  charge: Pick<Stripe.Charge, "payment_intent" | "metadata">,
): Promise<PaymentOrder | null> {
  const paymentIntentId = extractStripePaymentIntentId(charge.payment_intent);

  let existing: PaymentOrder | null = null;
  if (paymentIntentId) {
    existing = await prisma.paymentOrder.findUnique({
      where: { stripePaymentIntentId: paymentIntentId },
    });
  }
  if (!existing && charge.metadata?.orderId) {
    existing = await prisma.paymentOrder.findUnique({
      where: { id: charge.metadata.orderId },
    });
  }
  if (!existing) return null;

  if (existing.status === "REFUNDED") return existing;

  await prisma.paymentOrder.updateMany({
    where: {
      id: existing.id,
      status: { not: "REFUNDED" },
    },
    data: { status: "REFUNDED" },
  });

  return (
    (await prisma.paymentOrder.findUnique({ where: { id: existing.id } })) ??
    existing
  );
}

export async function syncOrderFromStripe(
  order: PaymentOrder,
): Promise<PaymentOrder> {
  if (!order.stripeSessionId) return order;
  if (order.status === "PAID" || order.status === "REFUNDED") return order;

  const session = await retrieveStripeCheckoutSession(order.stripeSessionId);
  const updated = await applyStripeCheckoutSession(session, "sync");
  return updated ?? order;
}

export async function syncPaymentOrder(
  order: PaymentOrder,
): Promise<PaymentOrder> {
  if (order.status === "PAID" || order.status === "REFUNDED") return order;
  return syncOrderFromStripe(order);
}

/** Consome order ANALYSIS PAID sem analysisId — vincula à análise criada. */
export async function consumeAnalysisOrder(input: {
  orderId: string;
  userId: string;
  analysisId: string;
}): Promise<PaymentOrder> {
  const order = await prisma.paymentOrder.findUnique({
    where: { id: input.orderId },
  });
  if (!order || order.userId !== input.userId) {
    throw new Error("Pedido de pagamento inválido.");
  }
  if (!isUnlockSku(order.sku)) {
    throw new Error("Pedido não é de análise.");
  }
  if (order.status !== "PAID") {
    throw new Error("Pagamento ainda não confirmado.");
  }
  if (order.analysisId && order.analysisId !== input.analysisId) {
    throw new Error("Este pagamento já foi usado em outra análise.");
  }
  if (order.analysisId === input.analysisId) return order;

  return prisma.paymentOrder.update({
    where: { id: order.id },
    data: { analysisId: input.analysisId },
  });
}

export async function assertReviewOrderPaid(input: {
  userId: string;
  analysisId: string;
  orderId?: string | null;
}): Promise<PaymentOrder | null> {
  if (!paymentsEnabled()) return null;

  const whereBase = {
    userId: input.userId,
    sku: { in: ["CHAT_EXTENSION", "REVIEW"] as PaymentSku[] },
    status: "PAID" as const,
    analysisId: input.analysisId,
  };

  const order = input.orderId
    ? await prisma.paymentOrder.findFirst({
        where: { ...whereBase, id: input.orderId },
      })
    : await prisma.paymentOrder.findFirst({
        where: whereBase,
        orderBy: { paidAt: "desc" },
      });

  if (!order) {
    throw new Error(
      "Pagamento do acesso ao chat com a consultora necessário antes de solicitar.",
    );
  }
  return order;
}

export async function assertAnalysisOrderReady(input: {
  userId: string;
  orderId: string;
}): Promise<PaymentOrder> {
  if (!paymentsEnabled()) {
    throw new Error("Pagamentos desabilitados.");
  }
  const order = await prisma.paymentOrder.findUnique({
    where: { id: input.orderId },
  });
  if (!order || order.userId !== input.userId) {
    throw new Error("Pedido de pagamento inválido.");
  }
  if (!isUnlockSku(order.sku)) {
    throw new Error("Pedido não é de análise.");
  }
  if (order.status !== "PAID") {
    throw new Error("Pagamento da análise ainda não confirmado.");
  }
  if (order.analysisId) {
    throw new Error("Este pagamento já foi usado.");
  }
  return order;
}

export function serializePaymentOrder(order: PaymentOrder) {
  return {
    id: order.id,
    sku: order.sku,
    provider: order.provider,
    amountCents: order.amountCents,
    currency: order.currency,
    status: order.status,
    billingType: order.billingType,
    checkoutUrl: order.invoiceUrl,
    invoiceUrl: order.invoiceUrl,
    stripeSessionId: order.stripeSessionId,
    analysisId: order.analysisId,
    paidAt: order.paidAt,
    expiresAt: order.expiresAt,
    createdAt: order.createdAt,
  };
}

export async function listUserPaymentHistory(userId: string) {
  const orders = await prisma.paymentOrder.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  const nowMs = Date.now();
  return orders.map((o) => {
    const isOpen =
      (o.status === "AWAITING_PAYMENT" || o.status === "PENDING") &&
      (!o.expiresAt || o.expiresAt.getTime() > nowMs);
    return {
      id: o.id,
      sku: o.sku,
      provider: o.provider,
      amountCents: o.amountCents,
      currency: o.currency === "USD" ? ("USD" as const) : ("BRL" as const),
      status: o.status,
      billingType: o.billingType,
      invoiceUrl: o.invoiceUrl,
      analysisId: o.analysisId,
      paidAt: o.paidAt ? o.paidAt.toISOString() : null,
      createdAt: o.createdAt.toISOString(),
      canResume: Boolean(isOpen && o.invoiceUrl),
    };
  });
}
