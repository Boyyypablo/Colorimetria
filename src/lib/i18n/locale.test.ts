import { describe, expect, it } from "vitest";
import {
  detectLocaleFromAcceptLanguage,
  formatMoneyFromCents,
  resolveCurrencyFromCountry,
  resolveMarketFromRequestHeaders,
} from "@/lib/i18n/locale";

describe("i18n — idioma desacoplado de moeda", () => {
  it("trocar o cookie glowing_locale altera SOMENTE o idioma e preserva a moeda do país", () => {
    // Visitante no Brasil escolheu inglês -> texto EN, moeda continua BRL
    const enInBr = resolveMarketFromRequestHeaders({
      cookieLocale: "en",
      vercelCountry: "BR",
      acceptLanguage: "pt-BR,pt;q=0.9",
    });
    expect(enInBr.locale).toBe("en");
    expect(enInBr.bcp47).toBe("en-US");
    expect(enInBr.currency).toBe("BRL");
    expect(enInBr.country).toBe("BR");

    // Visitante nos EUA escolheu português -> texto PT, moeda continua USD
    const ptInUs = resolveMarketFromRequestHeaders({
      cookieLocale: "pt",
      vercelCountry: "US",
      acceptLanguage: "en-US,en;q=0.9",
    });
    expect(ptInUs.locale).toBe("pt");
    expect(ptInUs.bcp47).toBe("pt-BR");
    expect(ptInUs.currency).toBe("USD");
    expect(ptInUs.country).toBe("US");

    // Localhost sem país + cookie EN -> texto EN, moeda continua BRL
    const enLocalhost = resolveMarketFromRequestHeaders({
      cookieLocale: "en",
    });
    expect(enLocalhost.locale).toBe("en");
    expect(enLocalhost.currency).toBe("BRL");
  });

  it("primeira visita sem cookie usa país para idioma inicial e moeda (BR -> PT+BRL; exterior -> EN+USD)", () => {
    const brazil = resolveMarketFromRequestHeaders({
      vercelCountry: "BR",
      acceptLanguage: "en-US",
    });
    expect(brazil.locale).toBe("pt");
    expect(brazil.currency).toBe("BRL");
    expect(brazil.country).toBe("BR");

    const usa = resolveMarketFromRequestHeaders({
      vercelCountry: "US",
      acceptLanguage: "pt-BR",
    });
    expect(usa.locale).toBe("en");
    expect(usa.currency).toBe("USD");
    expect(usa.country).toBe("US");

    const portugal = resolveMarketFromRequestHeaders({
      cfCountry: "PT",
    });
    expect(portugal.locale).toBe("en");
    expect(portugal.currency).toBe("USD");
    expect(portugal.country).toBe("PT");
  });

  it("país ausente/inválido mantém BRL e usa Accept-Language apenas para idioma inicial", () => {
    const unknownWithEn = resolveMarketFromRequestHeaders({
      vercelCountry: "XX",
      acceptLanguage: "en-GB,en;q=0.9,pt;q=0.5",
    });
    expect(unknownWithEn.locale).toBe("en");
    expect(unknownWithEn.currency).toBe("BRL");

    const unknownWithPt = resolveMarketFromRequestHeaders({
      vercelCountry: "T1",
      acceptLanguage: "pt-BR,pt;q=0.9,en-US;q=0.8",
    });
    expect(unknownWithPt.locale).toBe("pt");
    expect(unknownWithPt.currency).toBe("BRL");

    const emptyAll = resolveMarketFromRequestHeaders({});
    expect(emptyAll.locale).toBe("pt");
    expect(emptyAll.currency).toBe("BRL");
  });

  it("resolveCurrencyFromCountry e detectLocaleFromAcceptLanguage funcionam corretamente", () => {
    expect(resolveCurrencyFromCountry(null)).toBe("BRL");
    expect(resolveCurrencyFromCountry("BR")).toBe("BRL");
    expect(resolveCurrencyFromCountry("US")).toBe("USD");
    expect(resolveCurrencyFromCountry("DE")).toBe("USD");
    expect(resolveCurrencyFromCountry("XX")).toBe("BRL");

    expect(detectLocaleFromAcceptLanguage("en;q=0.4, pt-BR;q=0.9")).toBe("pt");
    expect(detectLocaleFromAcceptLanguage("pt-BR;q=0.3, fr-FR;q=0.8")).toBe("en");
    expect(detectLocaleFromAcceptLanguage("")).toBeNull();
  });

  it("formata valores em BRL e USD no padrão Glowing", () => {
    expect(formatMoneyFromCents(35000, "BRL")).toBe("R$ 350");
    expect(formatMoneyFromCents(6000, "BRL")).toBe("R$ 60");
    expect(formatMoneyFromCents(6100, "USD")).toBe("US$ 61");
    expect(formatMoneyFromCents(1100, "USD")).toBe("US$ 11");
    expect(formatMoneyFromCents(6150, "USD")).toBe("US$ 61.50");
  });
});
