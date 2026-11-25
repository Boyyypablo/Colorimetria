import type { PaymentSku } from "@prisma/client";

export type PaymentProviderName = "stripe" | "asaas";

/** Feature flag — com false, gates liberam (dev/demo). */
export function paymentsEnabled(): boolean {
  return process.env.PAYMENTS_ENABLED === "true";
}

export function paymentProvider(): PaymentProviderName {
  const raw = process.env.PAYMENT_PROVIDER?.trim().toLowerCase();
  if (raw === "asaas") return "asaas";
  return "stripe";
}

export function stripeSecretKey(): string | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  return key || null;
}

export function stripeWebhookSecret(): string | null {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  return secret || null;
}

export function stripePriceIdForSku(sku: PaymentSku): string | null {
  const raw =
    sku === "ANALYSIS"
      ? process.env.STRIPE_PRICE_ANALYSIS
      : process.env.STRIPE_PRICE_REVIEW;
  const trimmed = raw?.trim();
  return trimmed || null;
}

export function appBaseUrl(requestUrl?: string): string {
  if (requestUrl) {
    try {
      const parsed = new URL(requestUrl);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin;
      }
    } catch {
      // ignora URL inválida e usa fallback de ambiente
    }
  }

  const configured =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.AUTH_URL?.trim() ||
    process.env.NEXTAUTH_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, "");
  }

  return "http://localhost:3000";
}

export function asaasBaseUrl(): string {
  return (
    process.env.ASAAS_BASE_URL?.replace(/\/$/, "") ||
    "https://sandbox.asaas.com/api/v3"
  );
}

export function asaasApiKey(): string | null {
  const key = process.env.ASAAS_API_KEY?.trim();
  return key || null;
}

export function asaasWebhookToken(): string | null {
  const token = process.env.ASAAS_WEBHOOK_TOKEN?.trim();
  return token || null;
}

function parsePositiveCents(raw: string | undefined, fallback: number): number {
  if (raw == null || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : fallback;
}

export function priceCentsForSku(sku: PaymentSku): number {
  if (sku === "ANALYSIS") {
    const raw =
      process.env.PAYMENT_PRICE_ANALYSIS_CENTS ??
      process.env.ASAAS_ANALYSIS_PRICE_CENTS;
    return parsePositiveCents(raw, 6700);
  }
  const raw =
    process.env.PAYMENT_PRICE_REVIEW_CENTS ??
    process.env.ASAAS_REVIEW_PRICE_CENTS;
  return parsePositiveCents(raw, 12900);
}

export function formatBrlFromCents(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function publicPaymentsConfig() {
  const analysisPriceCents = priceCentsForSku("ANALYSIS");
  const reviewPriceCents = priceCentsForSku("REVIEW");
  return {
    enabled: paymentsEnabled(),
    provider: paymentProvider(),
    analysisPriceCents,
    reviewPriceCents,
    analysisPriceLabel: formatBrlFromCents(analysisPriceCents),
    reviewPriceLabel: formatBrlFromCents(reviewPriceCents),
  };
}
