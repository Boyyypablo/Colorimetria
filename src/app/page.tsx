import { LandingHome } from "@/components/landing/LandingHome";
import { LandingSignOut } from "@/components/landing/LandingSignOut";
import { auth } from "@/lib/auth";
import { getServerMarket } from "@/lib/i18n/server";
import { resolvePublicPaymentsConfig } from "@/lib/payments/config";
import { v3FontVariables } from "@/lib/v3-fonts";

export default async function HomePage() {
  const [session, market] = await Promise.all([auth(), getServerMarket()]);
  const loggedIn = Boolean(session?.user);
  const paymentsConfig = await resolvePublicPaymentsConfig({
    locale: market.locale,
    currency: market.currency,
    country: market.country,
  });

  return (
    <main className={v3FontVariables}>
      <LandingHome
        loggedIn={loggedIn}
        paymentsConfig={paymentsConfig}
        signOutSlot={loggedIn ? <LandingSignOut /> : undefined}
      />
    </main>
  );
}
