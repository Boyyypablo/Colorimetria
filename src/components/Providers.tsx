"use client";

import { SessionProvider } from "next-auth/react";
import { SparklePageFrame } from "@/components/decor/SparklePageFrame";
import { I18nProvider } from "@/components/i18n/I18nProvider";
import type { MarketConfig } from "@/lib/i18n/locale";

export function Providers({
  initialMarket,
  children,
}: {
  initialMarket: MarketConfig;
  children: React.ReactNode;
}) {
  return (
    <SessionProvider>
      <I18nProvider initialMarket={initialMarket}>
        <SparklePageFrame>{children}</SparklePageFrame>
      </I18nProvider>
    </SessionProvider>
  );
}
