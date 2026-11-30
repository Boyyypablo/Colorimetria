"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  LOCALE_COOKIE_MAX_AGE_SEC,
  LOCALE_COOKIE_NAME,
  buildMarketConfig,
  formatMoneyFromCents,
  type AppCurrency,
  type AppLocale,
  type MarketConfig,
} from "@/lib/i18n/locale";

type I18nContextValue = {
  market: MarketConfig;
  locale: AppLocale;
  bcp47: "pt-BR" | "en-US";
  currency: AppCurrency;
  isEn: boolean;
  setLocale: (next: AppLocale) => void;
  formatMoney: (cents: number, currencyOverride?: AppCurrency) => string;
};

const DEFAULT_MARKET = buildMarketConfig("pt", null);

const I18nContext = createContext<I18nContextValue>({
  market: DEFAULT_MARKET,
  locale: "pt",
  bcp47: "pt-BR",
  currency: "BRL",
  isEn: false,
  setLocale: () => {},
  formatMoney: (cents, cur) => formatMoneyFromCents(cents, cur ?? "BRL"),
});

export function I18nProvider({
  initialMarket,
  children,
}: {
  initialMarket: MarketConfig;
  children: ReactNode;
}) {
  const router = useRouter();
  const [overrideLocale, setOverrideLocale] = useState<AppLocale | null>(null);

  // Trocar o idioma altera SOMENTE locale/bcp47 — preserva moeda e país detectados no servidor.
  const market = useMemo<MarketConfig>(
    () =>
      overrideLocale
        ? {
            ...initialMarket,
            locale: overrideLocale,
            bcp47: overrideLocale === "en" ? "en-US" : "pt-BR",
          }
        : initialMarket,
    [overrideLocale, initialMarket],
  );

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = market.bcp47;
    }
  }, [market.bcp47]);

  const setLocale = useCallback(
    (next: AppLocale) => {
      if (next === market.locale) return;
      setOverrideLocale(next);

      if (typeof document !== "undefined") {
        const secure =
          typeof window !== "undefined" &&
          window.location.protocol === "https:"
            ? "; Secure"
            : "";
        document.cookie = `${LOCALE_COOKIE_NAME}=${encodeURIComponent(next)}; Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE_SEC}; SameSite=Lax${secure}`;
        document.documentElement.lang = next === "en" ? "en-US" : "pt-BR";
      }

      router.refresh();
    },
    [market.locale, router],
  );

  const formatMoney = useCallback(
    (cents: number, currencyOverride?: AppCurrency) =>
      formatMoneyFromCents(cents, currencyOverride ?? market.currency),
    [market.currency],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      market,
      locale: market.locale,
      bcp47: market.bcp47,
      currency: market.currency,
      isEn: market.locale === "en",
      setLocale,
      formatMoney,
    }),
    [market, setLocale, formatMoney],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
