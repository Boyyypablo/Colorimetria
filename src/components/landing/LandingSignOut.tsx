import { signOut } from "@/lib/auth";
import { getServerMarket } from "@/lib/i18n/server";

export async function LandingSignOut() {
  const market = await getServerMarket();
  const isEn = market.locale === "en";

  return (
    <form
      action={async () => {
        "use server";
        await signOut({ redirectTo: "/" });
      }}
    >
      <button type="submit" className="v3-nav__link lp-nav-link">
        {isEn ? "Sign out" : "Sair"}
      </button>
    </form>
  );
}
