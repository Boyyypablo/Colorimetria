/**
 * Conversor BRL -> USD com cache em memória (~6h), timeout curto (3s) e fallback via env `BRL_TO_USD_RATE`.
 * Usado tanto na exibição (/api/payments/config e páginas SSR) quanto no `unit_amount` do Stripe Checkout
 * para que o valor exibido e o valor cobrado sejam sempre idênticos.
 */

export const FX_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 horas
export const FX_TIMEOUT_MS = 3_000; // 3 segundos
export const DEFAULT_BRL_TO_USD_RATE = 0.175;

const MIN_SANE_RATE = 0.05;
const MAX_SANE_RATE = 1.0;

export type FxRateResult = {
  rate: number;
  source: "live" | "cache" | "fallback";
  fetchedAt: number;
};

type FxCacheEntry = {
  rate: number;
  fetchedAt: number;
};

const globalForFx = globalThis as typeof globalThis & {
  __glowingBrlToUsdCache?: FxCacheEntry | null;
};

function isSaneRate(value: number): boolean {
  return (
    Number.isFinite(value) &&
    value >= MIN_SANE_RATE &&
    value <= MAX_SANE_RATE
  );
}

export function fallbackBrlToUsdRate(): number {
  const raw = process.env.BRL_TO_USD_RATE?.trim();
  if (raw) {
    const parsed = Number(raw);
    if (isSaneRate(parsed)) return parsed;
  }
  return DEFAULT_BRL_TO_USD_RATE;
}

/**
 * Converte centavos em BRL para centavos em USD arredondando para dólares inteiros limpos
 * (ex.: R$ 350 * 0.175 = $61.25 -> 6100 cents = US$ 61; R$ 60 * 0.175 = $10.50 -> 1100 cents = US$ 11).
 */
export function convertBrlCentsToUsdCents(
  brlCents: number,
  brlToUsdRate: number,
): number {
  const safeCents = Number.isFinite(brlCents) && brlCents > 0 ? brlCents : 0;
  const safeRate = isSaneRate(brlToUsdRate)
    ? brlToUsdRate
    : fallbackBrlToUsdRate();
  const rawUsdCents = safeCents * safeRate;
  const roundedWholeDollarCents = Math.round(rawUsdCents / 100) * 100;
  return Math.max(100, roundedWholeDollarCents);
}

export function getCachedOrFallbackBrlToUsdRate(): number {
  const cached = globalForFx.__glowingBrlToUsdCache;
  if (cached && isSaneRate(cached.rate)) {
    return cached.rate;
  }
  return fallbackBrlToUsdRate();
}

export function clearFxCacheForTests(): void {
  globalForFx.__glowingBrlToUsdCache = null;
}

async function fetchJsonWithTimeout(
  url: string,
  fetchFn: typeof fetch,
  timeoutMs: number,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP_${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchLiveRateFromProviders(
  fetchFn: typeof fetch,
  timeoutMs: number,
): Promise<number | null> {
  // 1. Primária: AwesomeAPI (USD-BRL -> brlToUsd = 1 / bid)
  try {
    const data = (await fetchJsonWithTimeout(
      "https://economia.awesomeapi.com.br/json/last/USD-BRL",
      fetchFn,
      timeoutMs,
    )) as { USDBRL?: { bid?: string; ask?: string } } | null;
    const usdToBrl = Number(data?.USDBRL?.bid ?? data?.USDBRL?.ask);
    if (Number.isFinite(usdToBrl) && usdToBrl > 0) {
      const brlToUsd = 1 / usdToBrl;
      if (isSaneRate(brlToUsd)) return brlToUsd;
    }
  } catch {
    // tenta provedor secundário
  }

  // 2. Secundária: open.er-api.com (base BRL -> rates.USD)
  try {
    const data = (await fetchJsonWithTimeout(
      "https://open.er-api.com/v6/latest/BRL",
      fetchFn,
      timeoutMs,
    )) as { rates?: { USD?: number } } | null;
    const brlToUsd = Number(data?.rates?.USD);
    if (isSaneRate(brlToUsd)) return brlToUsd;
  } catch {
    // usa cache ou fallback
  }

  return null;
}

export async function getBrlToUsdRate(options?: {
  nowMs?: number;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  bypassLiveFetch?: boolean;
}): Promise<FxRateResult> {
  const nowMs = options?.nowMs ?? Date.now();
  const cached = globalForFx.__glowingBrlToUsdCache;

  if (
    cached &&
    isSaneRate(cached.rate) &&
    nowMs - cached.fetchedAt < FX_CACHE_TTL_MS
  ) {
    return {
      rate: cached.rate,
      source: "cache",
      fetchedAt: cached.fetchedAt,
    };
  }

  // Em testes unitários (sem fetchFn explícito), não faz chamadas externas reais à internet
  const isTestEnv =
    process.env.VITEST === "true" || process.env.NODE_ENV === "test";
  if (options?.bypassLiveFetch || (isTestEnv && !options?.fetchFn)) {
    const fallback = fallbackBrlToUsdRate();
    return { rate: fallback, source: "fallback", fetchedAt: nowMs };
  }

  const fetchFn = options?.fetchFn ?? globalThis.fetch;
  const timeoutMs = options?.timeoutMs ?? FX_TIMEOUT_MS;

  if (typeof fetchFn === "function") {
    const liveRate = await fetchLiveRateFromProviders(fetchFn, timeoutMs);
    if (liveRate !== null) {
      globalForFx.__glowingBrlToUsdCache = {
        rate: liveRate,
        fetchedAt: nowMs,
      };
      return { rate: liveRate, source: "live", fetchedAt: nowMs };
    }
  }

  // Se a API falhou mas existe uma taxa anterior em cache, reutiliza antes do fallback estático
  if (cached && isSaneRate(cached.rate)) {
    return {
      rate: cached.rate,
      source: "cache",
      fetchedAt: cached.fetchedAt,
    };
  }

  return {
    rate: fallbackBrlToUsdRate(),
    source: "fallback",
    fetchedAt: nowMs,
  };
}
