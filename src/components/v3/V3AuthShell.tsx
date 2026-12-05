"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { SignatureButton } from "@/components/v3/SignatureButton";

type Props = {
  title: string;
  subtitle: string;
  switchHref: string;
  switchLabel: string;
  children: ReactNode;
  /** Fundo fotográfico e só o botão de voltar — usado em /login. */
  backdrop?: string;
};

/**
 * Invólucro bento de /login e /register.
 * Sem logo no cabeçalho/formulário, sem seletor de idioma e sem foto de fundo.
 */
export function V3AuthShell({
  title,
  subtitle,
  switchHref,
  switchLabel,
  children,
  backdrop,
}: Props) {
  const { locale, isEn } = useI18n();

  return (
    <div
      className={backdrop ? "v3-auth-bg v3-auth-bg--photo" : "v3-auth-bg"}
      data-glowing-v3=""
      data-locale={locale}
      style={
        backdrop
          ? ({ ["--v3-auth-photo"]: `url("${backdrop}")` } as CSSProperties)
          : undefined
      }
    >
      <header className={backdrop ? "v3-auth-back" : "v3-nav-shell"}>
        {backdrop ? (
          <Link href="/" className="v3-auth-back__btn">
            {isEn ? "Back" : "Voltar"}
          </Link>
        ) : (
          <div className="v3-nav-wrap">
            <nav
              className="v3-nav v3-nav--auth"
              aria-label={isEn ? "Account navigation" : "Navegação de acesso"}
            >
              <Link href="/" className="v3-nav__auth-home">
                {isEn ? "Back to home" : "Voltar ao início"}
              </Link>
              <Link href={switchHref} className="v3-nav__auth-switch">
                {switchLabel}
              </Link>
            </nav>
          </div>
        )}
      </header>

      <main className="v3-auth-shell">
        <div className="v3-auth-bento">
          <div className="v3-auth-left">
            <section className="v3-auth-card" aria-labelledby="v3-auth-heading">
              <h1 id="v3-auth-heading" className="v3-auth-h1">
                {title}
              </h1>
              <p className="v3-auth-sub">{subtitle}</p>
              {children}
            </section>
          </div>

          <aside
            className="v3-auth-editorial v3-auth-editorial--panel"
            aria-label={isEn ? "About the experience" : "Sobre a experiência"}
          >
            <p className="v3-auth-editorial__eyebrow">
              {isEn ? "YOUR PALETTE" : "SUA PALETA"}
            </p>
            <h2 className="v3-auth-editorial__title">
              {isEn ? "Your colors, your way." : "Suas cores, ao seu jeito."}
            </h2>
            <p className="v3-auth-editorial__copy">
              {isEn
                ? "From makeup to your wardrobe, explore your palette with guidance from a consultant."
                : "Da maquiagem ao guarda-roupa, explore sua cartela com a orientação de uma consultora."}
            </p>
            <ul className="v3-auth-editorial__list">
              <li>{isEn ? "Free photo lighting check before payment" : "Conferência de luz grátis antes de pagar"}</li>
              <li>{isEn ? "One-time payment — zero subscriptions" : "Pagamento único — zero assinatura"}</li>
              <li>{isEn ? "9:16 pocket card + Wear × Avoid mirror" : "Cartela de bolso 9:16 + espelho Usar × Evitar"}</li>
            </ul>
            <p className="v3-auth-editorial__sig">Glowing</p>
            <SignatureButton href="/#como-funciona">
              {isEn ? "Explore the experience" : "Conhecer a experiência"}
            </SignatureButton>
          </aside>
        </div>
      </main>
    </div>
  );
}
