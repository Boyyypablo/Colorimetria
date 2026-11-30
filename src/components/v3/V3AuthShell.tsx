"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { GlowingLogo } from "@/components/GlowingLogo";
import { useI18n } from "@/components/i18n/I18nProvider";
import { LocaleSwitcher } from "@/components/i18n/LocaleSwitcher";
import { SignatureButton } from "@/components/v3/SignatureButton";

type Props = {
  title: string;
  subtitle: string;
  switchHref: string;
  switchLabel: string;
  children: ReactNode;
};

/**
 * Invólucro bento glassmorphism compartilhado por /login e /register (Seção 6 · LANDING-V3-LUXURY).
 * Ordem de leitura e foco: barra compacta -> cartão principal -> cartão escuro complementar -> painel lateral.
 */
export function V3AuthShell({
  title,
  subtitle,
  switchHref,
  switchLabel,
  children,
}: Props) {
  const { locale, isEn } = useI18n();

  return (
    <div className="v3-auth-bg" data-glowing-v3="" data-locale={locale}>
      {/* Barra compacta em fluxo com logo e seletor PT/EN */}
      <header className="v3-nav-shell">
        <div className="v3-nav-wrap">
          <nav
            className="v3-nav"
            aria-label={isEn ? "Account navigation" : "Navegação de acesso"}
          >
            <Link href="/" className="v3-nav__brand" aria-label="Glowing">
              <GlowingLogo size="sm" bg="light" />
            </Link>
            <LocaleSwitcher variant="auto" />
          </nav>
        </div>
      </header>

      <main className="v3-auth-shell">
        <div className="v3-auth-bento">
          {/* Coluna esquerda: cartão principal translúcido + cartão escuro complementar */}
          <div className="v3-auth-left">
            <section className="v3-auth-card" aria-labelledby="v3-auth-heading">
              <div className="v3-auth-card__top">
                <Link href="/" className="v3-auth-card__brand">
                  Glowing
                </Link>
                <Link href={switchHref} className="v3-auth-card__switch">
                  {switchLabel}
                </Link>
              </div>

              <h1 id="v3-auth-heading" className="v3-auth-h1">
                {title}
              </h1>
              <p className="v3-auth-sub">{subtitle}</p>

              {children}
            </section>

            <aside
              className="v3-auth-dark"
              data-surface="dark"
              aria-label={isEn ? "Back to Glowing" : "Voltar ao Glowing"}
            >
              <p className="v3-auth-dark__copy">
                {isEn ? "Curious about Glowing?" : "Quer conhecer o Glowing?"}
              </p>
              <Link href="/" className="v3-auth-dark__link">
                {isEn ? "Back to home" : "Voltar ao início"}
              </Link>
            </aside>
          </div>

          {/* Coluna direita: painel editorial com orbe atrás do vidro */}
          <aside
            className="v3-auth-editorial"
            aria-label={isEn ? "About the experience" : "Sobre a experiência"}
          >
            <div className="v3-auth-orb" aria-hidden="true" />
            <div className="v3-auth-editorial__glass">
              <h2 className="v3-auth-editorial__title">
                {isEn ? "Your palette, your way." : "Sua cartela, ao seu jeito."}
              </h2>
              <p className="v3-auth-editorial__copy">
                {isEn
                  ? "From makeup to your wardrobe, explore your colors with guidance from a consultant."
                  : "Da maquiagem ao guarda-roupa, explore suas cores com a orientação de uma consultora."}
              </p>
              <p className="v3-auth-editorial__sig">Glowing</p>
              <SignatureButton href="/#como-funciona">
                {isEn ? "Explore the experience" : "Conhecer a experiência"}
              </SignatureButton>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
