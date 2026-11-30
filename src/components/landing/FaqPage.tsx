"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { GlowingLogo } from "@/components/GlowingLogo";
import { useI18n } from "@/components/i18n/I18nProvider";
import { SignatureButton } from "@/components/v3/SignatureButton";
import { buildLandingFaqs } from "@/lib/landing-faqs";
import type { MarketPricingSummary } from "@/lib/payments/config";

type PaymentsConfig = {
  enabled: boolean;
  analysisPriceLabel?: string;
  chatExtensionPriceLabel?: string;
  reviewPriceLabel?: string;
  markets?: {
    BRL: MarketPricingSummary;
    USD: MarketPricingSummary;
  };
};

type Props = {
  loggedIn: boolean;
  paymentsConfig: PaymentsConfig;
  signOutSlot?: ReactNode;
};

export function FaqPage({ loggedIn, paymentsConfig, signOutSlot }: Props) {
  const { locale, currency, isEn } = useI18n();

  const activeMarketPricing = paymentsConfig.markets?.[currency];
  const renewalPriceLabel = (
    activeMarketPricing?.chatExtensionPriceLabel ??
    paymentsConfig.chatExtensionPriceLabel ??
    paymentsConfig.reviewPriceLabel ??
    ""
  ).trim();

  const faqs = buildLandingFaqs({ isEn, renewalPriceLabel });
  const primaryHref = loggedIn ? "/analyze" : "/register";
  const navCtaLabel = loggedIn
    ? isEn
      ? "New palette"
      : "Nova cartela"
    : isEn
      ? "Get started"
      : "Começar";

  return (
    <div className="landing" data-glowing-v3="" data-locale={locale}>
      <header className="v3-nav-shell">
        <div className="v3-nav-wrap">
          <nav
            className="v3-nav"
            aria-label={isEn ? "Primary navigation" : "Navegação principal"}
          >
            <Link href="/" className="v3-nav__brand" aria-label="Glowing">
              <GlowingLogo size="sm" bg="light" showTagline={false} />
            </Link>

            <div className="v3-nav__desktop">
              <Link href="/#servicos" className="v3-nav__link v3-nav__link--solo">
                {isEn ? "Services" : "Serviços"}
              </Link>
              <Link href="/#como-funciona" className="v3-nav__link v3-nav__link--solo">
                {isEn ? "How it works" : "Como funciona"}
              </Link>
              <Link href="/#precos" className="v3-nav__link v3-nav__link--solo">
                {isEn ? "Pricing" : "Preços"}
              </Link>
              <Link
                href="/duvidas"
                className="v3-nav__link v3-nav__link--solo"
                aria-current="page"
                data-active="true"
              >
                {isEn ? "FAQ" : "Dúvidas"}
              </Link>
              {loggedIn ? (
                <Link href="/dashboard" className="v3-nav__link v3-nav__link--solo">
                  {isEn ? "My palettes" : "Minhas cartelas"}
                </Link>
              ) : (
                <Link href="/login" className="v3-nav__link v3-nav__link--solo">
                  {isEn ? "Log in" : "Entrar"}
                </Link>
              )}
              {loggedIn ? signOutSlot : null}
              <SignatureButton href={primaryHref} size="sm">
                {navCtaLabel}
              </SignatureButton>
            </div>

            <div className="v3-nav__mobile">
              <SignatureButton href={primaryHref} size="sm">
                {navCtaLabel}
              </SignatureButton>
            </div>
          </nav>
        </div>
      </header>

      <main>
        <section
          className="v3-section v3-faq-page"
          aria-labelledby="faq-heading"
        >
          <div className="v3-inner">
            <div className="v3-faq">
              <header className="v3-faq__head">
                <p className="v3-eyebrow">
                  {isEn ? "Support" : "Ajuda"}
                </p>
                <h1 id="faq-heading" className="v3-h2">
                  {isEn
                    ? "Questions before you begin"
                    : "Dúvidas antes de começar"}
                </h1>
                <p className="v3-editorial-body mt-4">
                  {isEn
                    ? "From your photo to the chat, here’s what to expect at each step."
                    : "Da foto ao chat, veja o que acontece em cada etapa."}
                </p>
              </header>

              <div className="v3-faq__list">
                {faqs.map((item) => (
                  <details key={item.id}>
                    <summary>
                      <span>{item.q}</span>
                      <span className="v3-faq__icon" aria-hidden="true">
                        <span data-faq-plus>+</span>
                        <span data-faq-minus>−</span>
                      </span>
                    </summary>
                    <p className="v3-faq__answer">{item.a}</p>
                  </details>
                ))}
              </div>
            </div>

            <div className="v3-faq-page__cta">
              <SignatureButton href={primaryHref}>
                {loggedIn
                  ? isEn
                    ? "Start a new analysis"
                    : "Iniciar nova avaliação"
                  : isEn
                    ? "Start my color analysis"
                    : "Começar minha avaliação"}
              </SignatureButton>
              <Link href="/" className="v3-pill-secondary">
                {isEn ? "Back to home" : "Voltar ao início"}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="v3-footer" data-surface="dark">
        <GlowingLogo size="md" bg="dark" />
        <p className="v3-footer__copy">
          © {new Date().getFullYear()} ·{" "}
          {isEn
            ? "Glowing · Personal data kept private"
            : "Glowing · Dados tratados conforme a LGPD"}
        </p>
      </footer>
    </div>
  );
}
