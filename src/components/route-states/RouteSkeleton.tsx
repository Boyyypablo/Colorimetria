"use client";

import { useI18n } from "@/components/i18n/I18nProvider";

type Variant = "dashboard" | "analysis";

/**
 * Esqueleto mostrado na hora ao trocar de tela (loading.tsx), enquanto o servidor
 * monta a página. Imita o contorno da tela real para não "pular" ao carregar.
 */
export function RouteSkeleton({ variant }: { variant: Variant }) {
  const { isEn } = useI18n();
  const label =
    variant === "dashboard"
      ? isEn
        ? "Loading your palettes…"
        : "Carregando suas cartelas…"
      : isEn
        ? "Loading your palette…"
        : "Carregando sua cartela…";

  return (
    <main className="route-skel" aria-busy="true">
      <span className="sr-only" role="status">
        {label}
      </span>
      <div className="route-skel__bar" aria-hidden>
        <span className="route-skel__block route-skel__block--brand" />
        <span className="route-skel__block route-skel__block--avatar" />
      </div>

      {variant === "dashboard" ? (
        <section className="shell route-skel__shell" aria-hidden>
          <span className="route-skel__block route-skel__block--eyebrow" />
          <span className="route-skel__block route-skel__block--title" />
          <span className="route-skel__block route-skel__block--cta" />
          <div className="route-skel__grid">
            <span className="route-skel__block route-skel__block--card" />
            <span className="route-skel__block route-skel__block--card" />
            <span className="route-skel__block route-skel__block--card" />
          </div>
        </section>
      ) : (
        <section className="shell route-skel__shell" aria-hidden>
          <span className="route-skel__block route-skel__block--tabs" />
          <div className="route-skel__hero">
            <span className="route-skel__block route-skel__block--photo" />
            <div className="route-skel__lines">
              <span className="route-skel__block route-skel__block--eyebrow" />
              <span className="route-skel__block route-skel__block--title" />
              <span className="route-skel__block route-skel__block--line" />
              <span className="route-skel__block route-skel__block--line route-skel__block--short" />
              <span className="route-skel__block route-skel__block--panel" />
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
