import Link from "next/link";
import type { ReactNode } from "react";
import { auth, signOut } from "@/lib/auth";
import { LocaleSwitcher } from "@/components/i18n/LocaleSwitcher";
import { getServerMarket } from "@/lib/i18n/server";

type Props = {
  backHref?: string;
  backLabel?: string;
  title?: string;
  rightSlot?: ReactNode;
};

/** Cabeçalho sticky do estúdio (nova análise / resultado). */
export async function StudioHeader({
  backHref,
  backLabel,
  title,
  rightSlot,
}: Props) {
  const [session, market] = await Promise.all([auth(), getServerMarket()]);
  const isEn = market.locale === "en";
  const displayName = session?.user?.name || session?.user?.email || "";
  const resolvedBackLabel = backLabel ?? (isEn ? "Home" : "Início");

  return (
    <header className="studio-header">
      <div className="studio-header__left">
        {backHref && (
          <Link href={backHref} className="studio-header__back">
            ← {resolvedBackLabel}
          </Link>
        )}
        <span
          className={`studio-header__title ${backHref ? "" : "studio-header__title--alone"}`}
        >
          {title || "Glowing"}
        </span>
      </div>

      <div className="studio-header__right">
        {rightSlot}
        <LocaleSwitcher />
        {session?.user && (
          <>
            <div className="studio-header__avatar" aria-hidden>
              {displayName.charAt(0).toUpperCase() || "?"}
            </div>
            <span className="studio-header__name">{displayName}</span>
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
        )}
      </div>
    </header>
  );
}
