import { LandingHome } from "@/components/landing/LandingHome";
import { LandingSignOut } from "@/components/landing/LandingSignOut";
import { auth } from "@/lib/auth";
import { getServerMarket } from "@/lib/i18n/server";
import { appBaseUrl, resolvePublicPaymentsConfig } from "@/lib/payments/config";
import { v3FontVariables } from "@/lib/v3-fonts";

export default async function HomePage() {
  const [session, market] = await Promise.all([auth(), getServerMarket()]);
  const loggedIn = Boolean(session?.user);
  const paymentsConfig = await resolvePublicPaymentsConfig({
    locale: market.locale,
    currency: market.currency,
    country: market.country,
  });

  const baseUrl = appBaseUrl();
  const isEn = market.locale === "en";
  const priceValue = (paymentsConfig.analysisPriceCents / 100).toFixed(2);
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: "Glowing",
        url: baseUrl,
        logo: `${baseUrl}/icon.png`,
        description: isEn
          ? "Online personal color analysis among the 12 seasons with natural-light photo check, shopping tools, and 1-on-1 chat with a human consultant."
          : "Consultoria online de colorimetria pessoal entre as 12 estações com conferência de luz natural, ferramentas de bolso e chat com consultora humana.",
      },
      {
        "@type": "Product",
        name: isEn
          ? "Personal Color Analysis & 12-Season Palette"
          : "Avaliação de Colorimetria Pessoal e Cartela das 12 Estações",
        brand: {
          "@type": "Brand",
          name: "Glowing",
        },
        description: isEn
          ? "Complete 12-season color palette with Wear × Avoid mirror, 9:16 pocket card, in-store color matcher, and free photo lighting check before payment."
          : "Cartela completa entre as 12 estações com Espelho Usar × Evitar, cartela de bolso 9:16, verificador Combina comigo e conferência gratuita de foto antes do pagamento.",
        offers: {
          "@type": "Offer",
          priceCurrency: paymentsConfig.currency,
          price: priceValue,
          availability: "https://schema.org/InStock",
          url: `${baseUrl}/#precos`,
        },
      },
    ],
  };

  return (
    <main className={v3FontVariables}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />
      <LandingHome
        loggedIn={loggedIn}
        paymentsConfig={paymentsConfig}
        signOutSlot={loggedIn ? <LandingSignOut /> : undefined}
      />
    </main>
  );
}
