export type AppLocale = "pt" | "en";
export type AppCurrency = "BRL" | "USD";

export type MarketConfig = {
  locale: AppLocale;
  bcp47: "pt-BR" | "en-US";
  currency: AppCurrency;
  country: string | null;
};

export const LOCALE_COOKIE_NAME = "glowing_locale";
export const LOCALE_COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 365; // 1 ano

/**
 * Determina a moeda exclusivamente pela localização/país da visitante:
 * - "BR" ou país ausente (ex.: localhost) -> "BRL"
 * - Qualquer outro país identificado -> "USD"
 * Nunca muda quando a pessoa alterna o idioma manualmente (PT / EN).
 */
export function resolveCurrencyFromCountry(
  country: string | null | undefined,
): AppCurrency {
  const normalized = normalizeCountryCode(country);
  if (!normalized || normalized === "BR") {
    return "BRL";
  }
  return "USD";
}

export function buildMarketConfig(
  locale: AppLocale,
  country: string | null = null,
): MarketConfig {
  const normalizedCountry = normalizeCountryCode(country);
  return {
    locale,
    bcp47: locale === "en" ? "en-US" : "pt-BR",
    currency: resolveCurrencyFromCountry(normalizedCountry),
    country: normalizedCountry,
  };
}

/** Mantido por compatibilidade; usa país quando informado ou default BRL (pt) / USD (en). */
export function marketForLocale(
  locale: AppLocale,
  country: string | null = null,
): MarketConfig {
  const normalizedCountry = normalizeCountryCode(country);
  if (normalizedCountry) {
    return buildMarketConfig(locale, normalizedCountry);
  }
  return {
    locale,
    bcp47: locale === "en" ? "en-US" : "pt-BR",
    currency: locale === "en" ? "USD" : "BRL",
    country: null,
  };
}

export function normalizeLocale(raw: string | null | undefined): AppLocale | null {
  if (!raw) return null;
  const clean = raw.trim().toLowerCase();
  if (!clean) return null;
  if (clean === "pt" || clean.startsWith("pt-") || clean.startsWith("pt_")) {
    return "pt";
  }
  if (clean === "en" || clean.startsWith("en-") || clean.startsWith("en_")) {
    return "en";
  }
  return null;
}

export function normalizeCurrency(
  raw: string | null | undefined,
): AppCurrency | null {
  if (!raw) return null;
  const clean = raw.trim().toUpperCase();
  if (clean === "BRL") return "BRL";
  if (clean === "USD") return "USD";
  return null;
}

export function normalizeCountryCode(
  raw: string | null | undefined,
): string | null {
  if (!raw) return null;
  const clean = raw.trim().toUpperCase();
  // Ignora marcadores de país desconhecido / Tor / vazio
  if (!/^[A-Z]{2}$/.test(clean) || clean === "XX" || clean === "T1") {
    return null;
  }
  return clean;
}

/**
 * Parseia Accept-Language respeitando pesos q=... em ordem decrescente.
 * pt* -> "pt"; qualquer outro idioma válido -> "en"; vazio -> null.
 */
export function detectLocaleFromAcceptLanguage(
  header: string | null | undefined,
): AppLocale | null {
  if (!header || !header.trim()) return null;

  const entries = header
    .split(",")
    .map((part, index) => {
      const segments = part.trim().split(";");
      const tag = (segments[0] || "").trim().toLowerCase();
      let q = 1;
      for (let i = 1; i < segments.length; i += 1) {
        const s = segments[i]!.trim().toLowerCase();
        if (s.startsWith("q=")) {
          const parsed = Number(s.slice(2));
          if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
            q = parsed;
          }
        }
      }
      return { tag, q, index };
    })
    .filter((e) => e.tag && e.tag !== "*" && e.q > 0)
    .sort((a, b) => (b.q !== a.q ? b.q - a.q : a.index - b.index));

  if (entries.length === 0) return null;
  const top = entries[0]!.tag;
  if (top === "pt" || top.startsWith("pt-")) return "pt";
  return "en";
}

export function parseCookieValue(
  cookieHeader: string | null | undefined,
  cookieName: string,
): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === cookieName) {
      const rawVal = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return rawVal;
      }
    }
  }
  return null;
}

/**
 * Resolução desacoplada de idioma e moeda:
 * - Moeda (`currency`): determinada exclusivamente pelo país de geolocalização
 *   (`x-vercel-ip-country` / `cf-ipcountry`): "BR" ou ausente -> "BRL"; outro país -> "USD".
 * - Idioma (`locale`):
 *   1. Cookie manual `glowing_locale` ("pt" | "en") — altera SOMENTE o idioma.
 *   2. Header de país ("BR" -> "pt"; outro país -> "en").
 *   3. Fallback `Accept-Language` em ambiente local sem geo (pt* -> "pt"; demais -> "en").
 *   4. Fallback final: "pt".
 */
export function resolveMarketFromRequestHeaders(input: {
  cookieLocale?: string | null;
  vercelCountry?: string | null;
  cfCountry?: string | null;
  acceptLanguage?: string | null;
}): MarketConfig {
  const country =
    normalizeCountryCode(input.vercelCountry) ??
    normalizeCountryCode(input.cfCountry);

  const explicit = normalizeLocale(input.cookieLocale);
  const locale: AppLocale =
    explicit ??
    (country ? (country === "BR" ? "pt" : "en") : null) ??
    detectLocaleFromAcceptLanguage(input.acceptLanguage) ??
    "pt";

  return buildMarketConfig(locale, country);
}

export function resolveMarketFromHeadersList(headers: {
  get(name: string): string | null;
}): MarketConfig {
  const cookieHeader = headers.get("cookie");
  return resolveMarketFromRequestHeaders({
    cookieLocale: parseCookieValue(cookieHeader, LOCALE_COOKIE_NAME),
    vercelCountry: headers.get("x-vercel-ip-country"),
    cfCountry: headers.get("cf-ipcountry"),
    acceptLanguage: headers.get("accept-language"),
  });
}

export function resolveMarketFromRequest(request: Request): MarketConfig {
  return resolveMarketFromHeadersList(request.headers);
}

/**
 * Formata valores monetários no padrão editorial da Glowing:
 * - BRL: "R$ 350" (ou "R$ 350,50" se houver centavos)
 * - USD: "US$ 61" (ou "US$ 61.50" se houver centavos)
 */
export function formatMoneyFromCents(
  cents: number,
  currency: AppCurrency = "BRL",
  options?: { alwaysShowCents?: boolean },
): string {
  const safe = Number.isFinite(cents) ? Math.round(cents) : 0;
  const hasFraction = safe % 100 !== 0;
  const showFraction = Boolean(options?.alwaysShowCents) || hasFraction;
  const value = safe / 100;

  if (currency === "USD") {
    const formatted = value.toLocaleString("en-US", {
      minimumFractionDigits: showFraction ? 2 : 0,
      maximumFractionDigits: showFraction ? 2 : 0,
    });
    return `US$ ${formatted}`;
  }

  const formatted = value.toLocaleString("pt-BR", {
    minimumFractionDigits: showFraction ? 2 : 0,
    maximumFractionDigits: showFraction ? 2 : 0,
  });
  return `R$ ${formatted}`;
}
