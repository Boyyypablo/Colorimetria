import { NextResponse } from "next/server";
import {
  normalizeCurrency,
  normalizeLocale,
  resolveMarketFromRequest,
} from "@/lib/i18n/locale";
import { resolvePublicPaymentsConfig } from "@/lib/payments/config";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const detected = resolveMarketFromRequest(request);
  const { searchParams } = new URL(request.url);
  const queryLocale = normalizeLocale(searchParams.get("locale"));
  const queryCurrency = normalizeCurrency(searchParams.get("currency"));

  // Idioma e moeda são desacoplados: moeda vem do país/localização (não do idioma).
  const locale = queryLocale ?? detected.locale;
  const currency = queryCurrency ?? detected.currency;

  const config = await resolvePublicPaymentsConfig({
    locale,
    currency,
    country: detected.country,
  });

  return NextResponse.json(config, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
