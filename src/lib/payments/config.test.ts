import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  brlAnalysisListPriceCents,
  formatBrlFromCents,
  formatPriceFromCents,
  paymentProvider,
  paymentsEnabled,
  priceCentsForSku,
  publicPaymentsConfig,
  stripePriceIdForSku,
} from "@/lib/payments/config";
import { clearFxCacheForTests } from "@/lib/payments/fx";

const ORIGINAL = { ...process.env };

beforeEach(() => {
  clearFxCacheForTests();
});

afterEach(() => {
  process.env = { ...ORIGINAL };
  clearFxCacheForTests();
});

describe("payments config (BRL base + USD convertido)", () => {
  it("paymentsEnabled só com true literal", () => {
    process.env.PAYMENTS_ENABLED = "true";
    expect(paymentsEnabled()).toBe(true);
    process.env.PAYMENTS_ENABLED = "false";
    expect(paymentsEnabled()).toBe(false);
    delete process.env.PAYMENTS_ENABLED;
    expect(paymentsEnabled()).toBe(false);
  });

  it("stripe é o único provedor de pagamento", () => {
    expect(paymentProvider()).toBe("stripe");
  });

  it("preços default: Essencial R$ 147 (de R$ 197), Premium R$ 397, extensão R$ 49 e USD convertido", () => {
    delete process.env.PAYMENT_PRICE_ANALYSIS_CENTS_BRL;
    delete process.env.PAYMENT_PRICE_ANALYSIS_CENTS_USD;
    delete process.env.PAYMENT_PRICE_ANALYSIS_CENTS;
    delete process.env.PAYMENT_PRICE_CHAT_EXTENSION_CENTS_BRL;
    delete process.env.PAYMENT_PRICE_CHAT_EXTENSION_CENTS_USD;
    delete process.env.PAYMENT_PRICE_REVIEW_CENTS_BRL;
    delete process.env.PAYMENT_PRICE_REVIEW_CENTS_USD;
    delete process.env.PAYMENT_PRICE_REVIEW_CENTS;
    delete process.env.PAYMENT_PRICE_PREMIUM_CENTS_BRL;
    delete process.env.PAYMENT_PRICE_ANALYSIS_LIST_CENTS_BRL;
    process.env.BRL_TO_USD_RATE = "0.175";

    expect(priceCentsForSku("ANALYSIS", "BRL")).toBe(14700);
    expect(priceCentsForSku("PREMIUM", "BRL")).toBe(39700);
    expect(priceCentsForSku("CHAT_EXTENSION", "BRL")).toBe(4900);
    expect(brlAnalysisListPriceCents()).toBe(19700);

    // 147 * 0.175 = 25.7 -> US$ 26; 397 * 0.175 = 69.5 -> US$ 69/70; 49 * 0.175 = 8.6 -> US$ 9
    expect(priceCentsForSku("ANALYSIS", "USD")).toBe(2600);
    expect(priceCentsForSku("CHAT_EXTENSION", "USD")).toBe(900);
  });

  it("nomes antigos de env (oferta R$ 150 / R$ 70) são ignorados; âncora some quando o preço sobe", () => {
    process.env.PAYMENT_PRICE_ANALYSIS_CENTS = "15000";
    process.env.PAYMENT_PRICE_REVIEW_CENTS = "7000";
    process.env.STRIPE_PRICE_REVIEW_BRL = "price_old_review";
    expect(priceCentsForSku("ANALYSIS", "BRL")).toBe(14700);
    expect(priceCentsForSku("CHAT_EXTENSION", "BRL")).toBe(4900);
    expect(stripePriceIdForSku("CHAT_EXTENSION", "BRL")).toBeNull();

    process.env.PAYMENT_PRICE_ANALYSIS_CENTS_BRL = "19700";
    expect(brlAnalysisListPriceCents()).toBeNull();
    expect(publicPaymentsConfig({ currency: "BRL" }).analysisListPriceLabel).toBeNull();
  });

  it("respeita overrides opcionais por moeda nas env vars", () => {
    process.env.PAYMENT_PRICE_ANALYSIS_CENTS_BRL = "39000";
    process.env.PAYMENT_PRICE_CHAT_EXTENSION_CENTS_BRL = "7000";
    process.env.PAYMENT_PRICE_ANALYSIS_CENTS_USD = "8900";
    process.env.PAYMENT_PRICE_CHAT_EXTENSION_CENTS_USD = "1900";

    expect(priceCentsForSku("ANALYSIS", "BRL")).toBe(39000);
    expect(priceCentsForSku("CHAT_EXTENSION", "BRL")).toBe(7000);
    expect(priceCentsForSku("ANALYSIS", "USD")).toBe(8900);
    expect(priceCentsForSku("CHAT_EXTENSION", "USD")).toBe(1900);
  });

  it("suporta Price IDs opcionais da Stripe por moeda", () => {
    delete process.env.STRIPE_PRICE_ANALYSIS;
    delete process.env.STRIPE_PRICE_ANALYSIS_BRL;
    delete process.env.STRIPE_PRICE_ANALYSIS_USD;
    delete process.env.STRIPE_PRICE_CHAT_EXTENSION_BRL;
    delete process.env.STRIPE_PRICE_CHAT_EXTENSION_USD;
    delete process.env.STRIPE_PRICE_REVIEW;
    delete process.env.STRIPE_PRICE_REVIEW_BRL;
    delete process.env.STRIPE_PRICE_REVIEW_USD;

    expect(stripePriceIdForSku("ANALYSIS", "BRL")).toBeNull();
    expect(stripePriceIdForSku("CHAT_EXTENSION", "USD")).toBeNull();

    process.env.STRIPE_PRICE_ANALYSIS_BRL = "price_brl_analysis";
    process.env.STRIPE_PRICE_ANALYSIS_USD = "price_usd_analysis";
    process.env.STRIPE_PRICE_CHAT_EXTENSION_USD = "price_usd_chat";

    expect(stripePriceIdForSku("ANALYSIS", "BRL")).toBe("price_brl_analysis");
    expect(stripePriceIdForSku("ANALYSIS", "USD")).toBe("price_usd_analysis");
    expect(stripePriceIdForSku("CHAT_EXTENSION", "USD")).toBe("price_usd_chat");
  });

  it("formata BRL e USD corretamente", () => {
    expect(formatBrlFromCents(15000)).toBe("R$ 150");
    expect(formatPriceFromCents(2600, "USD")).toBe("US$ 26");
  });

  it("publicPaymentsConfig mantém idioma desacoplado de moeda e não vaza secrets", () => {
    process.env.PAYMENTS_ENABLED = "true";
    process.env.BRL_TO_USD_RATE = "0.2";
    process.env.STRIPE_SECRET_KEY = "sk_test_fake_secret_should_not_appear";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_fake_secret_should_not_appear";

    // Visitante no Brasil escolheu inglês -> locale EN mas moeda BRL (R$ 147 de R$ 197 / R$ 49)
    const cfgEnBr = publicPaymentsConfig({
      locale: "en",
      currency: "BRL",
      country: "BR",
    });
    expect(cfgEnBr.enabled).toBe(true);
    expect(cfgEnBr.locale).toBe("en");
    expect(cfgEnBr.currency).toBe("BRL");
    expect(cfgEnBr.analysisPriceLabel).toBe("R$ 147");
    expect(cfgEnBr.analysisListPriceLabel).toBe("R$ 197");
    expect(cfgEnBr.premiumPriceLabel).toBe("R$ 397");
    expect(cfgEnBr.chatExtensionPriceLabel).toBe("R$ 49");
    expect(cfgEnBr.chatWindowDays).toBe(7);
    expect(cfgEnBr.premiumChatDays).toBe(30);

    // Visitante nos EUA -> USD convertido de BRL com taxa 0.2 (147 -> US$ 29 / 49 -> US$ 10)
    const cfgUs = publicPaymentsConfig({
      locale: "en",
      currency: "USD",
      country: "US",
    });
    expect(cfgUs.currency).toBe("USD");
    expect(cfgUs.analysisPriceLabel).toBe("US$ 29");
    expect(cfgUs.chatExtensionPriceLabel).toBe("US$ 10");

    const serialized = JSON.stringify({ cfgEnBr, cfgUs });
    expect(serialized).not.toContain("secret-should-not-appear");
    expect(serialized).not.toContain("sk_test_fake");
    expect(serialized).not.toContain("whsec_fake");
  });
});
