import type { PaymentSku } from "@prisma/client";
import Stripe from "stripe";
import type { AppCurrency, AppLocale } from "@/lib/i18n/locale";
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

export function skuCheckoutCopy(
  sku: PaymentSku,
  locale: AppLocale = "pt",
): {
  name: string;
  description: string;
} {
  if (sku === "ANALYSIS") {
    if (locale === "en") {
      return {
        name: "Full color reading and palette — Glowing",
        description:
          "Complete personal color reading, your 12-season palette, interactive mirror, pocket card, and wardrobe & makeup guide.",
      };
    }
    return {
      name: "Avaliação completa e cartela — Glowing",
      description:
        "Avaliação completa de colorimetria, sua cartela pessoal nas 12 estações, espelho interativo, cartela de bolso e guia de guarda-roupa e maquiagem.",
    };
  }

  if (locale === "en") {
    return {
      name: "3 days of consultant chat — Glowing",
      description:
        "One-time unlock adding 3 days (72 hours) of one-on-one chat with your color consultant.",
    };
  }
  return {
    name: "3 dias de chat com consultora — Glowing",
    description:
      "Liberação avulsa de 3 dias (72 horas) de chat individual com sua consultora de colorimetria.",
  };
}

export function buildCheckoutLineItems(
  sku: PaymentSku,
  amountCents: number,
  options?: { currency?: AppCurrency; locale?: AppLocale },
): Stripe.Checkout.SessionCreateParams.LineItem[] {
  const currency: AppCurrency = options?.currency ?? "BRL";
  const locale: AppLocale =
    options?.locale ?? (currency === "USD" ? "en" : "pt");

  const configuredPriceId = stripePriceIdForSku(sku, currency);
  if (configuredPriceId) {
    return [
      {
        price: configuredPriceId,
        quantity: 1,
      },
    ];
  }

  const copy = skuCheckoutCopy(sku, locale);
  return [
    {
      price_data: {
        currency: currency.toLowerCase(),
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
  const isChatRenewal =
    input.sku === "CHAT_EXTENSION" || input.sku === "REVIEW";
  const hash = input.analysisId && isChatRenewal ? "#consultora" : "";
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
  currency?: AppCurrency;
  locale?: AppLocale;
  analysisId?: string | null;
  baseUrl: string;
};

/**
 * Monta parâmetros do Stripe Hosted Checkout:
 * - mode: "payment"
 * - Dynamic Payment Methods (omite payment_method_types para o Dashboard controlar Cartão, Pix, Link etc.)
 * - Multi-moeda (brl + pt-BR ou usd + en) + metadata estruturado + return URLs com {CHECKOUT_SESSION_ID}
 */
export function buildCheckoutSessionParams(
  input: CreateStripeSessionInput,
): Stripe.Checkout.SessionCreateParams {
  const currency: AppCurrency = input.currency ?? "BRL";
  const locale: AppLocale =
    input.locale ?? (currency === "USD" ? "en" : "pt");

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
    currency,
    locale,
  };

  return {
    mode: "payment",
    locale: locale === "en" ? "en" : "pt-BR",
    customer_email: input.userEmail || undefined,
    client_reference_id: input.orderId,
    line_items: buildCheckoutLineItems(input.sku, input.amountCents, {
      currency,
      locale,
    }),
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