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
import {
  CHAT_WINDOW_DAYS,
  CHAT_WINDOW_HOURS,
  CONSULTANT_RESPONSE_HOURS,
  PREMIUM_CHAT_DAYS,
  PREMIUM_VIDEO_CALL_MINUTES,
} from "@/lib/desk/chat-plans";

/** Provedor único de pagamento: Stripe Hosted Checkout. */
export type PaymentProviderName = "stripe";

/**
 * Preços em centavos de BRL (dez/2026):
 * - ANALYSIS (Essencial): R$ 147 de lançamento, ancorado em "de R$ 197" (preço cheio).
 *   Fim do lançamento: definir PAYMENT_PRICE_ANALYSIS_CENTS_BRL=19700 (a âncora some sozinha).
 * - PREMIUM: R$ 397 (videochamada + 30 dias de chat + garantia de reanálise).
 * - CHAT_EXTENSION: R$ 49 por +7 dias.
 */
export const DEFAULT_BRL_PRICES_CENTS = {
  ANALYSIS: 14700,
  PREMIUM: 39700,
  CHAT_EXTENSION: 4900,
} as const;

/** Preço "de" (âncora) do Essencial. Só aparece quando é maior que o preço cobrado. */
export const DEFAULT_BRL_ANALYSIS_LIST_PRICE_CENTS = 19700;

export {
  CHAT_WINDOW_DAYS,
  CHAT_WINDOW_HOURS,
  CONSULTANT_RESPONSE_HOURS,
  PREMIUM_CHAT_DAYS,
  PREMIUM_VIDEO_CALL_MINUTES,
};

/** Feature flag — com false, gates liberam (dev/demo). */
export function paymentsEnabled(): boolean {
  return process.env.PAYMENTS_ENABLED === "true";
}

export function paymentProvider(): PaymentProviderName {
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
  } else if (sku === "PREMIUM") {
    raw =
      currency === "USD"
        ? process.env.STRIPE_PRICE_PREMIUM_USD
        : process.env.STRIPE_PRICE_PREMIUM_BRL;
  } else if (sku === "CHAT_EXTENSION") {
    // Sem fallback para STRIPE_PRICE_REVIEW*: esses Price IDs eram da oferta antiga (R$ 70 / 72h).
    raw =
      currency === "USD"
        ? process.env.STRIPE_PRICE_CHAT_EXTENSION_USD
        : process.env.STRIPE_PRICE_CHAT_EXTENSION_BRL;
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

function parsePositiveCentsOrNull(raw: string | undefined): number | null {
  if (raw == null || raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function parsePositiveCents(raw: string | undefined, fallback: number): number {
  return parsePositiveCentsOrNull(raw) ?? fallback;
}

/**
 * Override só pelos nomes com sufixo _BRL. Os nomes antigos sem sufixo
 * (PAYMENT_PRICE_ANALYSIS_CENTS / PAYMENT_PRICE_REVIEW_CENTS) fixavam a oferta antiga e são ignorados.
 */
export function brlPriceCentsForSku(sku: PaymentSku): number {
  if (sku === "ANALYSIS") {
    return parsePositiveCents(
      process.env.PAYMENT_PRICE_ANALYSIS_CENTS_BRL,
      DEFAULT_BRL_PRICES_CENTS.ANALYSIS,
    );
  }
  if (sku === "PREMIUM") {
    return parsePositiveCents(
      process.env.PAYMENT_PRICE_PREMIUM_CENTS_BRL,
      DEFAULT_BRL_PRICES_CENTS.PREMIUM,
    );
  }
  return parsePositiveCents(
    process.env.PAYMENT_PRICE_CHAT_EXTENSION_CENTS_BRL,
    DEFAULT_BRL_PRICES_CENTS.CHAT_EXTENSION,
  );
}

/** Preço "de" do Essencial em BRL, ou null quando não há desconto a mostrar. */
export function brlAnalysisListPriceCents(): number | null {
  const list = parsePositiveCents(
    process.env.PAYMENT_PRICE_ANALYSIS_LIST_CENTS_BRL,
    DEFAULT_BRL_ANALYSIS_LIST_PRICE_CENTS,
  );
  return list > brlPriceCentsForSku("ANALYSIS") ? list : null;
}

/**
 * Calcula o preço em centavos para BRL ou USD.
 * - BRL: Essencial R$ 147, Premium R$ 397 e extensão R$ 49, com override opcional por env.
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

  const explicitUsd = parsePositiveCentsOrNull(
    sku === "ANALYSIS"
      ? process.env.PAYMENT_PRICE_ANALYSIS_CENTS_USD
      : sku === "PREMIUM"
        ? process.env.PAYMENT_PRICE_PREMIUM_CENTS_USD
        : process.env.PAYMENT_PRICE_CHAT_EXTENSION_CENTS_USD,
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
  /** Preço "de" do Essencial (âncora), null sem desconto. */
  analysisListPriceCents: number | null;
  analysisListPriceLabel: string | null;
  premiumPriceCents: number;
  premiumPriceLabel: string;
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
  const brlList = brlAnalysisListPriceCents();
  const analysisListPriceCents =
    brlList === null
      ? null
      : currency === "BRL"
        ? brlList
        : convertBrlCentsToUsdCents(
            brlList,
            brlToUsdRate ?? getCachedOrFallbackBrlToUsdRate(),
          );
  const premiumPriceCents = priceCentsForSku("PREMIUM", currency, brlToUsdRate);
  const chatExtensionPriceLabel = formatMoneyFromCents(
    chatExtensionPriceCents,
    currency,
  );
  return {
    currency,
    analysisPriceCents,
    analysisListPriceCents:
      analysisListPriceCents !== null && analysisListPriceCents > analysisPriceCents
        ? analysisListPriceCents
        : null,
    analysisListPriceLabel:
      analysisListPriceCents !== null && analysisListPriceCents > analysisPriceCents
        ? formatMoneyFromCents(analysisListPriceCents, currency)
        : null,
    premiumPriceCents,
    premiumPriceLabel: formatMoneyFromCents(premiumPriceCents, currency),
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
    premiumChatDays: PREMIUM_CHAT_DAYS,
    premiumVideoCallMinutes: PREMIUM_VIDEO_CALL_MINUTES,
    consultantResponseHours: CONSULTANT_RESPONSE_HOURS,
    analysisPriceCents: active.analysisPriceCents,
    analysisListPriceCents: active.analysisListPriceCents,
    analysisListPriceLabel: active.analysisListPriceLabel,
    premiumPriceCents: active.premiumPriceCents,
    premiumPriceLabel: active.premiumPriceLabel,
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
