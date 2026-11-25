import Link from "next/link";
import { auth, signOut } from "@/lib/auth";
import { getFreshUserRole, isAdminRole, isStaffRole } from "@/lib/auth-helpers";
import { GlowingLogo } from "@/components/GlowingLogo";

type AppHeaderProps = {
  /**
   * "client" (padrão) renderiza exclusivamente a navegação da área da cliente,
   * sem jamais expor links internos de consultoria/validação ou admin.
   * "staff" é usado apenas dentro das rotas internas /consultant e /admin.
   */
  variant?: "client" | "staff";
};

export async function AppHeader({ variant = "client" }: AppHeaderProps) {
  const session = await auth();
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
            showStaffNav ? "Navegação da consultora" : "Navegação principal"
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
                    Minhas cartelas
                  </Link>
                  <Link href="/conta" className="app-header__link">
                    Meu perfil
                  </Link>
                  <Link
                    href="/analyze"
                    className="app-header__link app-header__link--accent"
                  >
                    Nova cartela
                  </Link>
                </>
              )}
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
                  Sair
                </button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login" className="app-header__link">
                Entrar
              </Link>
              <Link href="/register" className="btn btn-primary app-header__cta">
                Criar conta
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
