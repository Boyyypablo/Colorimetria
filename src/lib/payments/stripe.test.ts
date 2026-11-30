import { afterEach, describe, expect, it } from "vitest";
import {
  buildCheckoutLineItems,
  buildCheckoutReturnUrls,
  buildCheckoutSessionParams,
  skuCheckoutCopy,
} from "@/lib/payments/stripe";

const ORIGINAL = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL };
});

describe("stripe checkout params (BRL e USD)", () => {
  it("monta Checkout Session BRL com Dynamic Payment Methods (sem payment_method_types fixo)", () => {
    delete process.env.STRIPE_PRICE_ANALYSIS;
    delete process.env.STRIPE_PRICE_ANALYSIS_BRL;

    const params = buildCheckoutSessionParams({
      orderId: "ord_123",
      userId: "usr_456",
      userEmail: "cliente@example.com",
      sku: "ANALYSIS",
      amountCents: 35000,
      currency: "BRL",
      locale: "pt",
      analysisId: "ana_789",
      baseUrl: "http://localhost:3000",
    });

    expect(params.mode).toBe("payment");
    expect(params.locale).toBe("pt-BR");
    expect("payment_method_types" in params).toBe(false);
    expect(params.customer_email).toBe("cliente@example.com");
    expect(params.client_reference_id).toBe("ord_123");
    expect(params.metadata).toEqual({
      orderId: "ord_123",
      userId: "usr_456",
      analysisId: "ana_789",
      kind: "ANALYSIS",
      currency: "BRL",
      locale: "pt",
    });
    expect(params.payment_intent_data?.metadata).toEqual(params.metadata);
    expect(params.success_url).toBe(
      "http://localhost:3000/analyses/ana_789?payment_status=success&order_id=ord_123&session_id={CHECKOUT_SESSION_ID}",
    );
    expect(params.cancel_url).toBe(
      "http://localhost:3000/analyses/ana_789?payment_status=canceled&order_id=ord_123",
    );

    const item = params.line_items?.[0];
    expect(item?.quantity).toBe(1);
    expect(item?.price_data?.currency).toBe("brl");
    expect(item?.price_data?.unit_amount).toBe(35000);
    expect(item?.price_data?.product_data?.name).toBe(
      "Avaliação completa e cartela — Glowing",
    );
  });

  it("monta Checkout Session USD em inglês para cliente no exterior", () => {
    delete process.env.STRIPE_PRICE_ANALYSIS_USD;
    delete process.env.STRIPE_PRICE_CHAT_EXTENSION_USD;

    const analysisParams = buildCheckoutSessionParams({
      orderId: "ord_us_1",
      userId: "usr_us",
      userEmail: "client@example.com",
      sku: "ANALYSIS",
      amountCents: 7900,
      currency: "USD",
      locale: "en",
      analysisId: "ana_us",
      baseUrl: "https://glowing.example.com/",
    });

    expect(analysisParams.locale).toBe("en");
    expect("payment_method_types" in analysisParams).toBe(false);
    expect(analysisParams.line_items?.[0]?.price_data?.currency).toBe("usd");
    expect(analysisParams.line_items?.[0]?.price_data?.unit_amount).toBe(7900);
    expect(analysisParams.line_items?.[0]?.price_data?.product_data?.name).toBe(
      "Full color reading and palette — Glowing",
    );

    const renewParams = buildCheckoutSessionParams({
      orderId: "ord_us_2",
      userId: "usr_us",
      userEmail: "client@example.com",
      sku: "CHAT_EXTENSION",
      amountCents: 1500,
      currency: "USD",
      locale: "en",
      analysisId: "ana_us",
      baseUrl: "https://glowing.example.com/",
    });

    expect(renewParams.line_items?.[0]?.price_data?.currency).toBe("usd");
    expect(renewParams.line_items?.[0]?.price_data?.unit_amount).toBe(1500);
    expect(renewParams.success_url).toContain("#consultora");
    expect(renewParams.cancel_url).toContain("#consultora");
  });

  it("usa STRIPE_PRICE_CHAT_EXTENSION_USD quando configurado", () => {
    process.env.STRIPE_PRICE_CHAT_EXTENSION_USD = "price_test_ext_usd";
    const items = buildCheckoutLineItems("CHAT_EXTENSION", 1500, {
      currency: "USD",
      locale: "en",
    });
    expect(items).toEqual([{ price: "price_test_ext_usd", quantity: 1 }]);
  });

  it("monta URLs para /analyze quando não há analysisId", () => {
    const urls = buildCheckoutReturnUrls({
      baseUrl: "http://localhost:3000",
      sku: "ANALYSIS",
      orderId: "ord_9",
      analysisId: null,
    });
    expect(urls.successUrl).toBe(
      "http://localhost:3000/analyze?payment_status=success&order_id=ord_9&session_id={CHECKOUT_SESSION_ID}",
    );
    expect(urls.cancelUrl).toBe(
      "http://localhost:3000/analyze?payment_status=canceled&order_id=ord_9",
    );
  });

  it("segue estritamente a regra de marca Glowing nos rótulos PT e EN dos SKUs", () => {
    const copies = [
      skuCheckoutCopy("ANALYSIS", "pt"),
      skuCheckoutCopy("ANALYSIS", "en"),
      skuCheckoutCopy("CHAT_EXTENSION", "pt"),
      skuCheckoutCopy("CHAT_EXTENSION", "en"),
    ];
    const combined = copies.map((c) => `${c.name} ${c.description}`).join(" ");

    expect(combined).not.toMatch(
      /revisão humana|human review|\bia\b|\bai\b|algoritmo|algorithm|robô|robot|sistema sozinho|estimativa automática|\bdesk\b|cor certa|cor errada|right color|wrong color/i,
    );
  });
});
