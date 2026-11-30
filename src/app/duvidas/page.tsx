import type { Metadata } from "next";
import { FaqPage } from "@/components/landing/FaqPage";
import { LandingSignOut } from "@/components/landing/LandingSignOut";
import { auth } from "@/lib/auth";
import { getServerMarket } from "@/lib/i18n/server";
import { resolvePublicPaymentsConfig } from "@/lib/payments/config";
import { v3FontVariables } from "@/lib/v3-fonts";

export async function generateMetadata(): Promise<Metadata> {
  const market = await getServerMarket();
  if (market.locale === "en") {
    return {
      title: "FAQ — Glowing",
      description:
        "Answers about your photo, palette, chat window, payment, and privacy at Glowing.",
    };
  }
  return {
    title: "Dúvidas — Glowing",
    description:
      "Respostas sobre foto, cartela, chat, pagamento e privacidade no Glowing.",
  };
}

export default async function DuvidasPage() {
  const [session, market] = await Promise.all([auth(), getServerMarket()]);
  const loggedIn = Boolean(session?.user);
  const paymentsConfig = await resolvePublicPaymentsConfig({
    locale: market.locale,
    currency: market.currency,
    country: market.country,
  });

  return (
    <main className={v3FontVariables}>
      <FaqPage
        loggedIn={loggedIn}
        paymentsConfig={paymentsConfig}
        signOutSlot={loggedIn ? <LandingSignOut /> : undefined}
      />
    </main>
  );
}
