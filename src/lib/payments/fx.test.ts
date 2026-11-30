import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_BRL_TO_USD_RATE,
  FX_CACHE_TTL_MS,
  clearFxCacheForTests,
  convertBrlCentsToUsdCents,
  fallbackBrlToUsdRate,
  getBrlToUsdRate,
} from "@/lib/payments/fx";

const ORIGINAL_ENV = { ...process.env };

beforeEach(() => {
  clearFxCacheForTests();
  delete process.env.BRL_TO_USD_RATE;
});

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  clearFxCacheForTests();
});

describe("conversor BRL -> USD (fx.ts)", () => {
  it("converte R$ 350 e R$ 60 em dólares inteiros consistentes", () => {
    // 350 * 0.175 = 61.25 -> US$ 61 (6100); 60 * 0.175 = 10.50 -> US$ 11 (1100)
    expect(convertBrlCentsToUsdCents(35000, 0.175)).toBe(6100);
    expect(convertBrlCentsToUsdCents(6000, 0.175)).toBe(1100);

    // 350 * 0.20 = 70.00 -> US$ 70 (7000); 60 * 0.20 = 12.00 -> US$ 12 (1200)
    expect(convertBrlCentsToUsdCents(35000, 0.2)).toBe(7000);
    expect(convertBrlCentsToUsdCents(6000, 0.2)).toBe(1200);
  });

  it("busca cotação ao vivo na AwesomeAPI e reutiliza cache por 6h", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ USDBRL: { bid: "5.00" } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const t0 = 1_700_000_000_000;
    const first = await getBrlToUsdRate({
      nowMs: t0,
      fetchFn: fetchMock as unknown as typeof fetch,
    });
    expect(first.source).toBe("live");
    expect(first.rate).toBeCloseTo(0.2, 6);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 1 hora depois -> usa cache sem chamar API novamente
    const second = await getBrlToUsdRate({
      nowMs: t0 + 60 * 60 * 1000,
      fetchFn: fetchMock as unknown as typeof fetch,
    });
    expect(second.source).toBe("cache");
    expect(second.rate).toBeCloseTo(0.2, 6);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Após 6h -> busca novamente
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ USDBRL: { bid: "5.50" } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const third = await getBrlToUsdRate({
      nowMs: t0 + FX_CACHE_TTL_MS + 1000,
      fetchFn: fetchMock as unknown as typeof fetch,
    });
    expect(third.source).toBe("live");
    expect(third.rate).toBeCloseTo(1 / 5.5, 6);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("usa provedor secundário open.er-api.com quando AwesomeAPI falha", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("NETWORK_DOWN"))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ rates: { USD: 0.18 } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );

    const res = await getBrlToUsdRate({
      nowMs: 1_700_000_000_000,
      fetchFn: fetchMock as unknown as typeof fetch,
    });
    expect(res.source).toBe("live");
    expect(res.rate).toBeCloseTo(0.18, 6);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("cai para fallback BRL_TO_USD_RATE quando todas as APIs externas falham", async () => {
    process.env.BRL_TO_USD_RATE = "0.19";
    const fetchMock = vi.fn().mockRejectedValue(new Error("OFFLINE"));

    const res = await getBrlToUsdRate({
      nowMs: 1_700_000_000_000,
      fetchFn: fetchMock as unknown as typeof fetch,
    });
    expect(res.source).toBe("fallback");
    expect(res.rate).toBe(0.19);
    expect(fallbackBrlToUsdRate()).toBe(0.19);

    delete process.env.BRL_TO_USD_RATE;
    expect(fallbackBrlToUsdRate()).toBe(DEFAULT_BRL_TO_USD_RATE);
  });
});
