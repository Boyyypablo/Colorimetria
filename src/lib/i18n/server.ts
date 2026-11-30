import { cookies, headers } from "next/headers";
import {
  LOCALE_COOKIE_NAME,
  resolveMarketFromRequestHeaders,
  type MarketConfig,
} from "./locale";

export async function getServerMarket(): Promise<MarketConfig> {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const cookieLocale = cookieStore.get(LOCALE_COOKIE_NAME)?.value ?? null;
  return resolveMarketFromRequestHeaders({
    cookieLocale,
    vercelCountry: headerStore.get("x-vercel-ip-country"),
    cfCountry: headerStore.get("cf-ipcountry"),
    acceptLanguage: headerStore.get("accept-language"),
  });
}