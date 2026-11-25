import type { PaymentSku } from "@prisma/client";
import Stripe from "stripe";
import {
  stripePriceIdForSku,
  stripeSecretKey,
  stripeWebhookSecret,
} from "@/lib/payments/config";

export class StripeConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StripeConfigError";
  }
}

let cachedClient: { key: string; client: Stripe } | null = null;

export function getStripeClient(): Stripe {
  const key = stripeSecretKey();
  if (!key) {
    throw new StripeConfigError("STRIPE_SECRET_KEY não configurada.");
  }
  if (!cachedClient || cachedClient.key !== key) {
    cachedClient = {
      key,
      client: new Stripe(key),
    };
  }
  return cachedClient.client;
}

export function skuCheckoutCopy(sku: PaymentSku): {
  name: string;
  description: string;
} {
  if (sku === "ANALYSIS") {
    return {
      name: "Análise de Colorimetria Pessoal — Glowing",
      description:
        "Cartela completa nas 12 estações, guia personalizado de roupas e maquiagem e 7 dias de atendimento com consultora.",
    };
  }
  return {
    name: "Consultoria individual — Glowing",
    description:
      "Atendimento individual com consultora especialista e acompanhamento contínuo da sua cartela.",
  };
}

export function buildCheckoutLineItems(
  sku: PaymentSku,
  amountCents: number,
): Stripe.Checkout.SessionCreateParams.LineItem[] {
  const configuredPriceId = stripePriceIdForSku(sku);
  if (configuredPriceId) {
    return [
      {
        price: configuredPriceId,
        quantity: 1,
      },
    ];
  }

  const copy = skuCheckoutCopy(sku);
  return [
    {
      price_data: {
        currency: "brl",
        unit_amount: amountCents,
        product_data: {
          name: copy.name,
          description: copy.description,
        },
      },
      quantity: 1,
    },
  ];
}

export function buildCheckoutReturnUrls(input: {
  baseUrl: string;
  sku: PaymentSku;
  orderId: string;
  analysisId?: string | null;
}): { successUrl: string; cancelUrl: string } {
  const cleanBase = input.baseUrl.replace(/\/$/, "");
  const path = input.analysisId
    ? `/analyses/${encodeURIComponent(input.analysisId)}`
    : "/analyze";
  const hash = input.analysisId && input.sku === "REVIEW" ? "#consultora" : "";
  const encodedOrderId = encodeURIComponent(input.orderId);

  return {
    successUrl: `${cleanBase}${path}?payment_status=success&order_id=${encodedOrderId}&session_id={CHECKOUT_SESSION_ID}${hash}`,
    cancelUrl: `${cleanBase}${path}?payment_status=canceled&order_id=${encodedOrderId}${hash}`,
  };
}

export type CreateStripeSessionInput = {
  orderId: string;
  userId: string;
  userEmail: string;
  sku: PaymentSku;
  amountCents: number;
  analysisId?: string | null;
  baseUrl: string;
};

/**
 * Monta parâmetros do Stripe Hosted Checkout seguindo o blueprint oficial:
 * - mode: "payment"
 * - Dynamic Payment Methods (omite payment_method_types para o Dashboard controlar Cartão, Pix, Link etc.)
 * - locale pt-BR + metadata estruturado + return URLs com {CHECKOUT_SESSION_ID}
 */
export function buildCheckoutSessionParams(
  input: CreateStripeSessionInput,
): Stripe.Checkout.SessionCreateParams {
  const { successUrl, cancelUrl } = buildCheckoutReturnUrls({
    baseUrl: input.baseUrl,
    sku: input.sku,
    orderId: input.orderId,
    analysisId: input.analysisId,
  });

  const metadata: Record<string, string> = {
    orderId: input.orderId,
    userId: input.userId,
    analysisId: input.analysisId ?? "",
    kind: input.sku,
  };

  return {
    mode: "payment",
    locale: "pt-BR",
    customer_email: input.userEmail || undefined,
    client_reference_id: input.orderId,
    line_items: buildCheckoutLineItems(input.sku, input.amountCents),
    metadata,
    payment_intent_data: {
      metadata,
    },
    success_url: successUrl,
    cancel_url: cancelUrl,
  };
}

export async function createStripeCheckoutSession(
  input: CreateStripeSessionInput,
): Promise<Stripe.Checkout.Session> {
  const stripe = getStripeClient();
  const params = buildCheckoutSessionParams(input);
  return stripe.checkout.sessions.create(params);
}

export async function retrieveStripeCheckoutSession(
  sessionId: string,
): Promise<Stripe.Checkout.Session> {
  const stripe = getStripeClient();
  return stripe.checkout.sessions.retrieve(sessionId);
}

export function constructStripeWebhookEvent(
  rawBody: string,
  signature: string,
): Stripe.Event {
  const secret = stripeWebhookSecret();
  if (!secret) {
    throw new StripeConfigError("STRIPE_WEBHOOK_SECRET não configurado.");
  }
  return Stripe.webhooks.constructEvent(rawBody, signature, secret);
}

export function extractStripePaymentIntentId(
  paymentIntent: string | Stripe.PaymentIntent | null | undefined,
): string | null {
  if (!paymentIntent) return null;
  if (typeof paymentIntent === "string") return paymentIntent;
  return paymentIntent.id || null;
}

export function isStripeApiError(err: unknown): err is Stripe.errors.StripeError {
  return err instanceof Stripe.errors.StripeError;
}
