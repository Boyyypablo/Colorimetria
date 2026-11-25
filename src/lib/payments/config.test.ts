import { afterEach, describe, expect, it } from "vitest";
import {
  formatBrlFromCents,
  paymentProvider,
  paymentsEnabled,
  priceCentsForSku,
  publicPaymentsConfig,
  stripePriceIdForSku,
} from "@/lib/payments/config";

const ORIGINAL = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL };
});

describe("payments config", () => {
  it("paymentsEnabled só com true literal", () => {
    process.env.PAYMENTS_ENABLED = "true";
    expect(paymentsEnabled()).toBe(true);
    process.env.PAYMENTS_ENABLED = "false";
    expect(paymentsEnabled()).toBe(false);
    delete process.env.PAYMENTS_ENABLED;
    expect(paymentsEnabled()).toBe(false);
  });

  it("usa stripe como provedor padrão e aceita asaas explicitamente", () => {
    delete process.env.PAYMENT_PROVIDER;
    expect(paymentProvider()).toBe("stripe");
    process.env.PAYMENT_PROVIDER = "stripe";
    expect(paymentProvider()).toBe("stripe");
    process.env.PAYMENT_PROVIDER = "asaas";
    expect(paymentProvider()).toBe("asaas");
  });

  it("preços default 67 / 129", () => {
    delete process.env.PAYMENT_PRICE_ANALYSIS_CENTS;
    delete process.env.PAYMENT_PRICE_REVIEW_CENTS;
    delete process.env.ASAAS_ANALYSIS_PRICE_CENTS;
    delete process.env.ASAAS_REVIEW_PRICE_CENTS;
    expect(priceCentsForSku("ANALYSIS")).toBe(6700);
    expect(priceCentsForSku("REVIEW")).toBe(12900);
  });

  it("respeita PAYMENT_PRICE_* com precedência sobre ASAAS_*", () => {
    process.env.ASAAS_ANALYSIS_PRICE_CENTS = "9900";
    delete process.env.PAYMENT_PRICE_ANALYSIS_CENTS;
    expect(priceCentsForSku("ANALYSIS")).toBe(9900);

    process.env.PAYMENT_PRICE_ANALYSIS_CENTS = "7900";
    process.env.PAYMENT_PRICE_REVIEW_CENTS = "14900";
    expect(priceCentsForSku("ANALYSIS")).toBe(7900);
    expect(priceCentsForSku("REVIEW")).toBe(14900);
  });

  it("suporta STRIPE_PRICE_ANALYSIS e STRIPE_PRICE_REVIEW opcionais", () => {
    delete process.env.STRIPE_PRICE_ANALYSIS;
    delete process.env.STRIPE_PRICE_REVIEW;
    expect(stripePriceIdForSku("ANALYSIS")).toBeNull();
    expect(stripePriceIdForSku("REVIEW")).toBeNull();

    process.env.STRIPE_PRICE_ANALYSIS = "price_analysis_123";
    process.env.STRIPE_PRICE_REVIEW = "price_review_456";
    expect(stripePriceIdForSku("ANALYSIS")).toBe("price_analysis_123");
    expect(stripePriceIdForSku("REVIEW")).toBe("price_review_456");
  });

  it("formata BRL", () => {
    expect(formatBrlFromCents(6700)).toMatch(/67/);
  });

  it("publicPaymentsConfig não vaza secrets", () => {
    process.env.PAYMENTS_ENABLED = "true";
    process.env.ASAAS_API_KEY = "secret-should-not-appear";
    process.env.STRIPE_SECRET_KEY = "sk_test_fake_secret_should_not_appear";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_fake_secret_should_not_appear";
    const cfg = publicPaymentsConfig();
    expect(cfg.enabled).toBe(true);
    expect(cfg.provider).toBe("stripe");
    const serialized = JSON.stringify(cfg);
    expect(serialized).not.toContain("secret-should-not-appear");
    expect(serialized).not.toContain("sk_test_fake");
    expect(serialized).not.toContain("whsec_fake");
  });
});
