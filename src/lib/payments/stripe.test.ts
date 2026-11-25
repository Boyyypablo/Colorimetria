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

describe("stripe checkout params", () => {
  it("monta Checkout Session com Dynamic Payment Methods (sem payment_method_types fixo) e preço dinâmico BRL", () => {
    delete process.env.STRIPE_PRICE_ANALYSIS;

    const params = buildCheckoutSessionParams({
      orderId: "ord_123",
      userId: "usr_456",
      userEmail: "cliente@example.com",
      sku: "ANALYSIS",
      amountCents: 6700,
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
    expect(item?.price_data?.unit_amount).toBe(6700);
    expect(item?.price_data?.product_data?.name).toBe(
      "Análise de Colorimetria Pessoal — Glowing",
    );
  });

  it("usa STRIPE_PRICE_REVIEW quando configurado em env e redireciona para #consultora", () => {
    process.env.STRIPE_PRICE_REVIEW = "price_test_review_01";

    const params = buildCheckoutSessionParams({
      orderId: "ord_rev_1",
      userId: "usr_1",
      userEmail: "cliente@example.com",
      sku: "REVIEW",
      amountCents: 12900,
      analysisId: "ana_1",
      baseUrl: "https://glowing.example.com/",
    });

    expect("payment_method_types" in params).toBe(false);
    expect(params.line_items).toEqual([
      { price: "price_test_review_01", quantity: 1 },
    ]);
    expect(params.success_url).toBe(
      "https://glowing.example.com/analyses/ana_1?payment_status=success&order_id=ord_rev_1&session_id={CHECKOUT_SESSION_ID}#consultora",
    );
    expect(params.cancel_url).toBe(
      "https://glowing.example.com/analyses/ana_1?payment_status=canceled&order_id=ord_rev_1#consultora",
    );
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

  it("segue estritamente a regra de marca Glowing nos rótulos dos SKUs", () => {
    const analysis = skuCheckoutCopy("ANALYSIS");
    const review = skuCheckoutCopy("REVIEW");
    const combined = `${analysis.name} ${analysis.description} ${review.name} ${review.description}`;

    expect(analysis.name).toBe("Análise de Colorimetria Pessoal — Glowing");
    expect(review.name).toBe("Consultoria individual — Glowing");
    expect(combined).not.toMatch(/revisão humana|\bia\b|algoritmo|robô|sistema sozinho|estimativa automática|\bdesk\b/i);
  });

  it("buildCheckoutLineItems respeita valor configurável em centavos", () => {
    delete process.env.STRIPE_PRICE_REVIEW;
    const items = buildCheckoutLineItems("REVIEW", 15900);
    expect(items[0]?.price_data?.unit_amount).toBe(15900);
    expect(items[0]?.price_data?.currency).toBe("brl");
  });
});
