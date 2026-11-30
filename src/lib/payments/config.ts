import type { PaymentSku } from "@prisma/client";
import {
  formatMoneyFromCents,
  resolveCurrencyFromCountry,
  type AppCurrency,
  type AppLocale,
} from "@/lib/i18n/locale";
import {
  convertBrlCentsToUsdCents,
  getBrlToUsdRate,
  getCachedOrFallbackBrlToUsdRate,
  type FxRateResult,
} from "@/lib/payments/fx";

export type PaymentProviderName = "stripe" | "asaas";

export const DEFAULT_BRL_PRICES_CENTS = {
  ANALYSIS: 35000,
  CHAT_EXTENSION: 6000,
} as const;

export const CHAT_WINDOW_DAYS = 3;
export const CHAT_WINDOW_HOURS = 72;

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

export function stripePriceIdForSku(
  sku: PaymentSku,
  currency: AppCurrency = "BRL",
): string | null {
  let raw: string | undefined;
  if (sku === "ANALYSIS") {
    raw =
      currency === "USD"
        ? process.env.STRIPE_PRICE_ANALYSIS_USD
        : (process.env.STRIPE_PRICE_ANALYSIS_BRL ??
          process.env.STRIPE_PRICE_ANALYSIS);
  } else if (sku === "CHAT_EXTENSION") {
    raw =
      currency === "USD"
        ? (process.env.STRIPE_PRICE_CHAT_EXTENSION_USD ??
          process.env.STRIPE_PRICE_REVIEW_USD)
        : (process.env.STRIPE_PRICE_CHAT_EXTENSION_BRL ??
          process.env.STRIPE_PRICE_REVIEW_BRL ??
          process.env.STRIPE_PRICE_REVIEW);
  } else {
    raw =
      currency === "USD"
        ? (process.env.STRIPE_PRICE_REVIEW_USD ??
          process.env.STRIPE_PRICE_CHAT_EXTENSION_USD)
        : (process.env.STRIPE_PRICE_REVIEW_BRL ??
          process.env.STRIPE_PRICE_REVIEW);
  }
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

function parsePositiveCentsOrNull(raw: string | undefined): number | null {
  if (raw == null || raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function parsePositiveCents(raw: string | undefined, fallback: number): number {
  return parsePositiveCentsOrNull(raw) ?? fallback;
}

export function brlPriceCentsForSku(sku: PaymentSku): number {
  if (sku === "ANALYSIS") {
    const raw =
      process.env.PAYMENT_PRICE_ANALYSIS_CENTS_BRL ??
      process.env.PAYMENT_PRICE_ANALYSIS_CENTS ??
      process.env.ASAAS_ANALYSIS_PRICE_CENTS;
    return parsePositiveCents(raw, DEFAULT_BRL_PRICES_CENTS.ANALYSIS);
  }

  const raw =
    process.env.PAYMENT_PRICE_CHAT_EXTENSION_CENTS_BRL ??
    process.env.PAYMENT_PRICE_REVIEW_CENTS_BRL ??
    process.env.PAYMENT_PRICE_REVIEW_CENTS ??
    process.env.ASAAS_REVIEW_PRICE_CENTS;
  return parsePositiveCents(raw, DEFAULT_BRL_PRICES_CENTS.CHAT_EXTENSION);
}

/**
 * Calcula o preço em centavos para BRL ou USD.
 * - BRL: R$ 350 (35000) e R$ 60 (6000) com override opcional por env.
 * - USD: respeita override explícito `PAYMENT_PRICE_*_CENTS_USD` se definido;
 *   caso contrário, converte o valor em BRL usando a taxa BRL->USD (cache/ao vivo ou fallback `BRL_TO_USD_RATE`).
 */
export function priceCentsForSku(
  sku: PaymentSku,
  currency: AppCurrency = "BRL",
  brlToUsdRateOverride?: number,
): number {
  const brlCents = brlPriceCentsForSku(sku);
  if (currency === "BRL") {
    return brlCents;
  }

  const explicitUsd =
    sku === "ANALYSIS"
      ? parsePositiveCentsOrNull(process.env.PAYMENT_PRICE_ANALYSIS_CENTS_USD)
      : parsePositiveCentsOrNull(
          process.env.PAYMENT_PRICE_CHAT_EXTENSION_CENTS_USD ??
            process.env.PAYMENT_PRICE_REVIEW_CENTS_USD,
        );
  if (explicitUsd !== null) {
    return explicitUsd;
  }

  const rate = brlToUsdRateOverride ?? getCachedOrFallbackBrlToUsdRate();
  return convertBrlCentsToUsdCents(brlCents, rate);
}

/**
 * Versão assíncrona que garante taxa BRL->USD atualizada (cache 6h + API ao vivo + fallback)
 * antes de retornar o preço em USD. Usada tanto na exibição quanto no Stripe Checkout.
 */
export async function resolvePriceCentsForSku(
  sku: PaymentSku,
  currency: AppCurrency = "BRL",
): Promise<{ amountCents: number; fxRate?: number; fxSource?: FxRateResult["source"] }> {
  if (currency === "BRL") {
    return { amountCents: priceCentsForSku(sku, "BRL") };
  }

  const fx = await getBrlToUsdRate();
  return {
    amountCents: priceCentsForSku(sku, "USD", fx.rate),
    fxRate: fx.rate,
    fxSource: fx.source,
  };
}

export function formatBrlFromCents(cents: number): string {
  return formatMoneyFromCents(cents, "BRL");
}

export function formatPriceFromCents(
  cents: number,
  currency: AppCurrency = "BRL",
): string {
  return formatMoneyFromCents(cents, currency);
}

export type MarketPricingSummary = {
  currency: AppCurrency;
  analysisPriceCents: number;
  chatExtensionPriceCents: number;
  reviewPriceCents: number;
  analysisPriceLabel: string;
  chatExtensionPriceLabel: string;
  reviewPriceLabel: string;
};

export function marketPricingForCurrency(
  currency: AppCurrency,
  brlToUsdRate?: number,
): MarketPricingSummary {
  const analysisPriceCents = priceCentsForSku("ANALYSIS", currency, brlToUsdRate);
  const chatExtensionPriceCents = priceCentsForSku(
    "CHAT_EXTENSION",
    currency,
    brlToUsdRate,
  );
  const analysisPriceLabel = formatMoneyFromCents(analysisPriceCents, currency);
  const chatExtensionPriceLabel = formatMoneyFromCents(
    chatExtensionPriceCents,
    currency,
  );
  return {
    currency,
    analysisPriceCents,
    chatExtensionPriceCents,
    reviewPriceCents: chatExtensionPriceCents,
    analysisPriceLabel,
    chatExtensionPriceLabel,
    reviewPriceLabel: chatExtensionPriceLabel,
  };
}

export function publicPaymentsConfig(options?: {
  locale?: AppLocale;
  currency?: AppCurrency;
  country?: string | null;
  brlToUsdRate?: number;
  fxSource?: FxRateResult["source"];
}) {
  const locale: AppLocale = options?.locale ?? "pt";
  const currency: AppCurrency =
    options?.currency ?? resolveCurrencyFromCountry(options?.country ?? null);
  const rate = options?.brlToUsdRate ?? getCachedOrFallbackBrlToUsdRate();

  const active = marketPricingForCurrency(currency, rate);
  const brl = marketPricingForCurrency("BRL", rate);
  const usd = marketPricingForCurrency("USD", rate);

  return {
    enabled: paymentsEnabled(),
    provider: paymentProvider(),
    locale,
    currency: active.currency,
    brlToUsdRate: rate,
    fxSource: options?.fxSource ?? "fallback",
    chatWindowDays: CHAT_WINDOW_DAYS,
    chatWindowHours: CHAT_WINDOW_HOURS,
    analysisPriceCents: active.analysisPriceCents,
    chatExtensionPriceCents: active.chatExtensionPriceCents,
    reviewPriceCents: active.reviewPriceCents,
    analysisPriceLabel: active.analysisPriceLabel,
    chatExtensionPriceLabel: active.chatExtensionPriceLabel,
    reviewPriceLabel: active.reviewPriceLabel,
    markets: {
      BRL: brl,
      USD: usd,
    },
  };
}

export async function resolvePublicPaymentsConfig(options?: {
  locale?: AppLocale;
  currency?: AppCurrency;
  country?: string | null;
}) {
  const fx = await getBrlToUsdRate();
  return publicPaymentsConfig({
    ...options,
    brlToUsdRate: fx.rate,
    fxSource: fx.source,
  });
}
