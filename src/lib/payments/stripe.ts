import type { PaymentSku } from "@prisma/client";
import Stripe from "stripe";
import type { AppCurrency, AppLocale } from "@/lib/i18n/locale";
import {
  stripePriceIdForSku,
  stripeSecretKey,
  stripeWebhookSecret,
} from "@/lib/payments/config";
import {
  CHAT_WINDOW_DAYS,
  CONSULTANT_RESPONSE_HOURS,
  PREMIUM_CHAT_DAYS,
  PREMIUM_VIDEO_CALL_MINUTES,
} from "@/lib/desk/chat-plans";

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
  options?: { upgrade?: boolean },
): {
  name: string;
  description: string;
} {
  if (sku === "ANALYSIS") {
    if (locale === "en") {
      return {
        name: "Essential color analysis — Glowing",
        description: `Your 12-season palette, interactive mirror, pocket card, outfits and makeup guide, plus ${CHAT_WINDOW_DAYS} days of chat with a human consultant (replies within ${CONSULTANT_RESPONSE_HOURS}h).`,
      };
    }
    return {
      name: "Colorimetria Essencial — Glowing",
      description: `Sua cartela nas 12 estações, espelho interativo, cartela de bolso, looks e guia de maquiagem, com ${CHAT_WINDOW_DAYS} dias de chat com consultora humana (resposta em até ${CONSULTANT_RESPONSE_HOURS}h).`,
    };
  }

  if (sku === "PREMIUM") {
    if (locale === "en") {
      return {
        name: options?.upgrade
          ? "Upgrade to Premium — Glowing"
          : "Premium color analysis — Glowing",
        description: `Everything in Essential, plus a ${PREMIUM_VIDEO_CALL_MINUTES}-minute video call with your consultant, ${PREMIUM_CHAT_DAYS} days of chat and a free re-analysis guarantee.`,
      };
    }
    return {
      name: options?.upgrade
        ? "Upgrade para o Premium — Glowing"
        : "Colorimetria Premium — Glowing",
      description: `Tudo do Essencial, mais videochamada de ${PREMIUM_VIDEO_CALL_MINUTES} min com a consultora, ${PREMIUM_CHAT_DAYS} dias de chat e garantia de reanálise.`,
    };
  }

  if (locale === "en") {
    return {
      name: `+${CHAT_WINDOW_DAYS} days of consultant chat — Glowing`,
      description: `One-time payment adding ${CHAT_WINDOW_DAYS} days of one-on-one chat with your color consultant.`,
    };
  }
  return {
    name: `+${CHAT_WINDOW_DAYS} dias de chat com consultora — Glowing`,
    description: `Pagamento avulso que soma ${CHAT_WINDOW_DAYS} dias de chat individual com a sua consultora de colorimetria.`,
  };
}

export function buildCheckoutLineItems(
  sku: PaymentSku,
  amountCents: number,
  options?: { currency?: AppCurrency; locale?: AppLocale; upgrade?: boolean },
): Stripe.Checkout.SessionCreateParams.LineItem[] {
  const currency: AppCurrency = options?.currency ?? "BRL";
  const locale: AppLocale =
    options?.locale ?? (currency === "USD" ? "en" : "pt");

  // Upgrade cobra a diferença: nunca usa o Price ID fixo do Premium.
  const configuredPriceId = options?.upgrade
    ? null
    : stripePriceIdForSku(sku, currency);
  if (configuredPriceId) {
    return [
      {
        price: configuredPriceId,
        quantity: 1,
      },
    ];
  }

  const copy = skuCheckoutCopy(sku, locale, { upgrade: options?.upgrade });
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
  /** Upgrade Essencial → Premium (cobra a diferença). */
  upgrade?: boolean;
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
    ...(input.upgrade ? { upgrade: "1" } : {}),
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
      upgrade: input.upgrade,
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