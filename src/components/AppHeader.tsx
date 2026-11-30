import Link from "next/link";
import { auth, signOut } from "@/lib/auth";
import { getFreshUserRole, isAdminRole, isStaffRole } from "@/lib/auth-helpers";
import { GlowingLogo } from "@/components/GlowingLogo";
import { LocaleSwitcher } from "@/components/i18n/LocaleSwitcher";
import { getServerMarket } from "@/lib/i18n/server";

type AppHeaderProps = {
  variant?: "client" | "staff";
};

export async function AppHeader({ variant = "client" }: AppHeaderProps) {
  const [session, market] = await Promise.all([auth(), getServerMarket()]);
  const isEn = market.locale === "en";
  const freshRole =
    variant === "staff" && session?.user?.id
      ? await getFreshUserRole(session.user.id)
      : null;
  const showStaffNav = variant === "staff" && isStaffRole(freshRole);
  const showAdminNav = variant === "staff" && isAdminRole(freshRole);
  const displayName = session?.user?.name || session?.user?.email || "";

  return (
    <header className="app-header">
      <div className="shell app-header__inner">
        <Link
          href={showStaffNav ? "/consultant" : "/"}
          className="app-header__brand"
        >
          <GlowingLogo size="sm" bg="light" />
        </Link>

        <nav
          className="app-header__nav"
          aria-label={
            showStaffNav
              ? "Navegação da consultora"
              : isEn
                ? "Primary navigation"
                : "Navegação principal"
          }
        >
          {session ? (
            <>
              {showStaffNav ? (
                <>
                  <Link href="/consultant" className="app-header__link">
                    Fila de validação
                  </Link>
                  {showAdminNav && (
                    <Link href="/admin/ml" className="app-header__link">
                      Métricas
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <Link href="/dashboard" className="app-header__link">
                    {isEn ? "My palettes" : "Minhas cartelas"}
                  </Link>
                  <Link href="/conta" className="app-header__link">
                    {isEn ? "My profile" : "Meu perfil"}
                  </Link>
                  <Link
                    href="/analyze"
                    className="app-header__link app-header__link--accent"
                  >
                    {isEn ? "New palette" : "Nova cartela"}
                  </Link>
                </>
              )}
              {!showStaffNav ? <LocaleSwitcher /> : null}
              <span className="app-header__divider" aria-hidden />
              <span className="studio-header__avatar" aria-hidden>
                {displayName.charAt(0).toUpperCase() || "?"}
              </span>
              <form
                action={async () => {
                  "use server";
                  await signOut({ redirectTo: "/" });
                }}
              >
                <button type="submit" className="studio-header__signout">
                  {isEn ? "Sign out" : "Sair"}
                </button>
              </form>
            </>
          ) : (
            <>
              <LocaleSwitcher />
              <Link href="/login" className="app-header__link">
                {isEn ? "Sign in" : "Entrar"}
              </Link>
              <Link href="/register" className="btn btn-primary app-header__cta">
                {isEn ? "Create account" : "Criar conta"}
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
