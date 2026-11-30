import type { ReactNode } from "react";
import { getServerMarket } from "@/lib/i18n/server";
import { v3FontVariables } from "@/lib/v3-fonts";

/**
 * Shell do app cliente logado — aplica o design system Luz Specular (Baga/Pérola)
 * em /dashboard, /analyze, /analyses/*, /conta sem alterar as URLs.
 */
export default async function ClienteLayout({
  children,
}: {
  children: ReactNode;
}) {
  const market = await getServerMarket();

  return (
    <div
      className={`${v3FontVariables} v3-app`}
      data-glowing-v3=""
      data-v3-app=""
      data-locale={market.locale}
    >
      {children}
    </div>
  );
}
