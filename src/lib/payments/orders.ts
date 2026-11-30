import type { PaymentOrder, PaymentSku } from "@prisma/client";
import type Stripe from "stripe";
import { prisma } from "@/lib/db/prisma";
import type { AppCurrency, AppLocale } from "@/lib/i18n/locale";
import {
  asaasAmountMatches,
  createAsaasPayment,
  ensureAsaasCustomer,
  getAsaasPayment,
  getAsaasPixQrCode,
  isAsaasExpiredStatus,
  isAsaasPaidStatus,
  type AsaasBillingType,
} from "@/lib/payments/asaas";
import {
  appBaseUrl,
  paymentProvider,
  paymentsEnabled,
  priceCentsForSku,
  resolvePriceCentsForSku,
} from "@/lib/payments/config";
import {
  createStripeCheckoutSession,
  extractStripePaymentIntentId,
  retrieveStripeCheckoutSession,
} from "@/lib/payments/stripe";

const REUSE_WINDOW_MS = 24 * 60 * 60 * 1000;

function dueDatePlusDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function skuLabel(
  sku: PaymentSku,
  locale: AppLocale = "pt",
): string {
  if (sku === "ANALYSIS") {
    return locale === "en"
      ? "Complete Personal Color Analysis — Glowing"
      : "Avaliação Completa de Colorimetria — Glowing";
  }
  return locale === "en"
    ? "3 more days of consultant chat — Glowing"
    : "Mais 3 dias de chat com consultora — Glowing";
}

export type CreatePaymentInput = {
  userId: string;
  userEmail: string;
  userName: string | null;
  asaasCustomerId?: string | null;
  sku: PaymentSku;
  analysisId?: string | null;
  currency?: AppCurrency;
  locale?: AppLocale;
  cpfCnpj?: string | null;
  billingType?: AsaasBillingType;
  baseUrl?: string;
};

/**
 * Localiza pedido reutilizável:
 * - ANALYSIS: reutiliza PAID (vinculado ou órfão) ou PENDING/AWAITING_PAYMENT aberto.
 * - CHAT_EXTENSION / REVIEW: NUNCA retorna um pedido PAID antigo (permite renovar +3 dias
 *   quantas vezes a cliente quiser). Só reutiliza um pedido PENDING/AWAITING_PAYMENT aberto.
 */
export async function findReusableOrder(input: {
  userId: string;
  sku: PaymentSku;
  analysisId?: string | null;
}): Promise<PaymentOrder | null> {
  const now = new Date();

  if (input.sku === "ANALYSIS") {
    if (input.analysisId) {
      const paidForAnalysis = await prisma.paymentOrder.findFirst({
        where: {
          userId: input.userId,
          sku: "ANALYSIS",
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
        sku: "ANALYSIS",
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

  if (input.sku === "ANALYSIS") {
    if (input.analysisId) {
      const openForAnalysis = await prisma.paymentOrder.findFirst({
        where: {
          userId: input.userId,
          sku: "ANALYSIS",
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
        sku: "ANALYSIS",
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
  if (sku === "ANALYSIS" && analysisId && !order.analysisId) {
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
  const { amountCents } = await resolvePriceCentsForSku(input.sku, currency);
  const baseUrl = input.baseUrl || appBaseUrl();

  if (reusable && reusable.status === "PAID" && input.sku === "ANALYSIS") {
    return attachAnalysisIdIfOrphan(reusable, input.sku, input.analysisId);
  }

  // Se houver sessão Stripe ainda aberta e válida, reutiliza preservando total e moeda originais.
  // Se a sessão expirou ou ficou inválida, marca o pedido antigo como EXPIRED e gera uma nova sessão.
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

      if (existingSession.status === "open" && existingSession.url) {
        const updated = await prisma.paymentOrder.update({
          where: { id: reusable.id },
          data: {
            invoiceUrl: existingSession.url,
            expiresAt: existingSession.expires_at
              ? new Date(existingSession.expires_at * 1000)
              : reusable.expiresAt,
            ...(input.sku === "ANALYSIS" &&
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

async function createAsaasPaymentOrder(
  input: CreatePaymentInput,
  reusable: PaymentOrder | null,
): Promise<PaymentOrder> {
  if (
    reusable &&
    ((reusable.status === "PAID" && input.sku === "ANALYSIS") ||
      (reusable.provider === "asaas" &&
        (reusable.status === "PENDING" ||
          reusable.status === "AWAITING_PAYMENT") &&
        (reusable.invoiceUrl || reusable.pixCopyPaste)))
  ) {
    return attachAnalysisIdIfOrphan(reusable, input.sku, input.analysisId);
  }

  if (!input.cpfCnpj) {
    throw new Error("CPF/CNPJ obrigatório para cobrança Asaas.");
  }

  const amountCents = priceCentsForSku(input.sku, "BRL");
  const billingType: AsaasBillingType = input.billingType || "PIX";
  const expiresAt = new Date(Date.now() + REUSE_WINDOW_MS);

  const customer = await ensureAsaasCustomer({
    existingId: input.asaasCustomerId ?? null,
    name: input.userName || input.userEmail.split("@")[0] || "Cliente",
    email: input.userEmail,
    cpfCnpj: input.cpfCnpj,
  });

  if (customer.id !== input.asaasCustomerId) {
    await prisma.user.update({
      where: { id: input.userId },
      data: { asaasCustomerId: customer.id },
    });
  }

  const order = await prisma.paymentOrder.create({
    data: {
      userId: input.userId,
      sku: input.sku,
      amountCents,
      currency: "BRL",
      status: "PENDING",
      provider: "asaas",
      asaasCustomerId: customer.id,
      billingType,
      analysisId: input.analysisId ?? null,
      expiresAt,
    },
  });

  try {
    const payment = await createAsaasPayment({
      customerId: customer.id,
      valueReais: amountCents / 100,
      description: skuLabel(input.sku, "pt"),
      externalReference: order.id,
      billingType,
      dueDate: dueDatePlusDays(1),
    });

    let pixQrCode: string | null = null;
    let pixCopyPaste: string | null = null;
    if (billingType === "PIX" || billingType === "UNDEFINED") {
      try {
        const pix = await getAsaasPixQrCode(payment.id);
        pixQrCode = pix.encodedImage || null;
        pixCopyPaste = pix.payload || null;
      } catch {
        // cartão / falha pontual de QR — invoiceUrl ainda serve
      }
    }

    return prisma.paymentOrder.update({
      where: { id: order.id },
      data: {
        asaasPaymentId: payment.id,
        status: "AWAITING_PAYMENT",
        invoiceUrl: payment.invoiceUrl || payment.bankSlipUrl || null,
        pixQrCode,
        pixCopyPaste,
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

  if (paymentProvider() === "asaas") {
    return createAsaasPaymentOrder(input, reusable);
  }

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

export async function syncOrderFromAsaas(
  order: PaymentOrder,
): Promise<PaymentOrder> {
  if (!order.asaasPaymentId) return order;
  if (order.status === "PAID" || order.status === "REFUNDED") return order;

  await confirmAsaasPaymentFromProvider(order.asaasPaymentId);
  return (
    (await prisma.paymentOrder.findUnique({ where: { id: order.id } })) ?? order
  );
}

/**
 * Confirma o webhook no Asaas antes de mudar o pedido.
 * O corpo do POST não define status nem valor.
 */
export async function confirmAsaasPaymentFromProvider(
  asaasPaymentId: string,
): Promise<"updated" | "missing" | "mismatch"> {
  const payment = await getAsaasPayment(asaasPaymentId);
  const byPaymentId = await prisma.paymentOrder.findUnique({
    where: { asaasPaymentId: payment.id },
  });
  const byReference = payment.externalReference
    ? await prisma.paymentOrder.findUnique({
        where: { id: payment.externalReference },
      })
    : null;

  if (byPaymentId && byReference && byPaymentId.id !== byReference.id) {
    return "mismatch";
  }

  const order = byPaymentId ?? byReference;
  if (!order) return "missing";
  if (order.asaasPaymentId && order.asaasPaymentId !== payment.id) {
    return "mismatch";
  }
  if (!asaasAmountMatches(order.amountCents, payment.value)) {
    return "mismatch";
  }

  await applyStatusToOrder(order, payment.status, payment.id);
  return "updated";
}

export async function syncPaymentOrder(
  order: PaymentOrder,
): Promise<PaymentOrder> {
  if (order.status === "PAID" || order.status === "REFUNDED") return order;
  if (order.stripeSessionId || order.provider === "stripe") {
    return syncOrderFromStripe(order);
  }
  if (order.asaasPaymentId) {
    return syncOrderFromAsaas(order);
  }
  return order;
}

export async function applyAsaasPaymentStatus(
  orderIdOrExternalRef: string,
  asaasStatus: string,
  asaasPaymentId?: string,
): Promise<PaymentOrder> {
  const existing =
    (asaasPaymentId
      ? await prisma.paymentOrder.findUnique({ where: { asaasPaymentId } })
      : null) ||
    (await prisma.paymentOrder.findUnique({
      where: { id: orderIdOrExternalRef },
    }));

  if (!existing) {
    throw new Error("PaymentOrder não encontrada.");
  }

  return applyStatusToOrder(existing, asaasStatus, asaasPaymentId);
}

async function applyStatusToOrder(
  order: PaymentOrder,
  asaasStatus: string,
  asaasPaymentId?: string,
): Promise<PaymentOrder> {
  if (isAsaasPaidStatus(asaasStatus)) {
    if (order.status === "PAID") return order;
    return prisma.paymentOrder.update({
      where: { id: order.id },
      data: {
        status: "PAID",
        paidAt: new Date(),
        ...(asaasPaymentId && !order.asaasPaymentId
          ? { asaasPaymentId }
          : {}),
      },
    });
  }

  if (asaasStatus.toUpperCase() === "REFUNDED") {
    return prisma.paymentOrder.update({
      where: { id: order.id },
      data: { status: "REFUNDED" },
    });
  }

  if (isAsaasExpiredStatus(asaasStatus)) {
    if (order.status === "PAID") return order;
    return prisma.paymentOrder.update({
      where: { id: order.id },
      data: {
        status: asaasStatus.toUpperCase() === "DELETED" ? "CANCELLED" : "EXPIRED",
      },
    });
  }

  return order;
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
  if (order.sku !== "ANALYSIS") {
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
    sku: { in: ["ANALYSIS", "CHAT_EXTENSION", "REVIEW"] as PaymentSku[] },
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
      "Pagamento da avaliação ou renovação do chat necessário antes de solicitar.",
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
  if (order.sku !== "ANALYSIS") {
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
    pixQrCode: order.pixQrCode,
    pixCopyPaste: order.pixCopyPaste,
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
