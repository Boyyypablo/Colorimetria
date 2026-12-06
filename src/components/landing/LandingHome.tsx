"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { GlowingLogo } from "@/components/GlowingLogo";
import { useI18n } from "@/components/i18n/I18nProvider";
import { LocaleSwitcher } from "@/components/i18n/LocaleSwitcher";
import { SignatureButton } from "@/components/v3/SignatureButton";
import { DeliverablesShowcase } from "@/components/landing/DeliverablesShowcase";
import { JourneyRail } from "@/components/landing/JourneyRail";
import {
  useSplitFocusChoreography,
} from "@/components/landing/useLandingV3Motion";
import { useNavCapsule } from "@/components/landing/useNavCapsule";
import { useRevealOnScroll } from "@/components/landing/useRevealOnScroll";
import {
  LANDING_IMAGES,
  LANDING_IMAGE_QUALITY,
  LANDING_SEASON_SWATCHES,
  LANDING_V3_IMAGES,
} from "@/lib/landing-images";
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

export function LandingHome({
  loggedIn,
  paymentsConfig,
  signOutSlot,
}: Props) {
  const router = useRouter();
  const { locale, currency, isEn } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const [tickerAnimated, setTickerAnimated] = useState(false);

  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const navCapsuleRef = useRef<HTMLDivElement | null>(null);

  // Refs da Coreografia 1 (#servicos · Capítulo 01)
  const splitTriggerRef = useRef<HTMLDivElement | null>(null);
  const splitHairlineRef = useRef<HTMLDivElement | null>(null);
  const splitSharpRef = useRef<HTMLDivElement | null>(null);
  const splitVeilRef = useRef<HTMLDivElement | null>(null);
  const splitNumberRef = useRef<HTMLParagraphElement | null>(null);
  const splitCaptionRef = useRef<HTMLSpanElement | null>(null);
  const splitTitleRef = useRef<HTMLHeadingElement | null>(null);

  useSplitFocusChoreography({
    triggerRef: splitTriggerRef,
    hairlineRef: splitHairlineRef,
    sharpLayerRef: splitSharpRef,
    veilRef: splitVeilRef,
    numberRef: splitNumberRef,
    captionRef: splitCaptionRef,
    titleRef: splitTitleRef,
  });

  // Ativa animação CSS da faixa editorial apenas quando há preferência normal de movimento
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setTickerAnimated(!mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Fecha o drawer mobile no Escape e devolve foco ao acionador
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMenuOpen(false);
        menuTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  const activeMarketPricing = paymentsConfig.markets?.[currency];
  const rawAnalysisPrice = (
    activeMarketPricing?.analysisPriceLabel ??
    paymentsConfig.analysisPriceLabel ??
    ""
  ).trim();
  const rawRenewalPrice = (
    activeMarketPricing?.chatExtensionPriceLabel ??
    paymentsConfig.chatExtensionPriceLabel ??
    paymentsConfig.reviewPriceLabel ??
    ""
  ).trim();
  const hasValidAnalysisPrice = rawAnalysisPrice.length > 0;
  const hasValidRenewalPrice = rawRenewalPrice.length > 0;
  const rawListPrice = activeMarketPricing?.analysisListPriceLabel ?? null;
  const rawPremiumPrice = activeMarketPricing?.premiumPriceLabel ?? "";

  const primaryHref = loggedIn ? "/analyze" : "/register";
  const navCtaLabel = loggedIn
    ? isEn
      ? "New palette"
      : "Nova cartela"
    : isEn
      ? "Find my palette"
      : "Descobrir cartela";
  const heroPrimaryLabel = loggedIn
    ? isEn
      ? "New palette"
      : "Nova cartela"
    : isEn
      ? "Check my photo free"
      : "Conferir minha foto grátis";
  const offerCtaLabel = loggedIn
    ? isEn
      ? "Start a new analysis"
      : "Iniciar nova avaliação"
    : isEn
      ? "Check my photo & start"
      : "Conferir minha foto e começar";

  const navItems = useMemo(
    () =>
      isEn
        ? [
            { href: "#servicos", label: "Services" },
            { href: "#como-funciona", label: "How it works" },
            { href: "#precos", label: "Pricing" },
            { href: "#sobre", label: "About" },
            { href: "/duvidas", label: "FAQ" },
          ]
        : [
            { href: "#servicos", label: "Serviços" },
            { href: "#como-funciona", label: "Como funciona" },
            { href: "#precos", label: "Preços" },
            { href: "#sobre", label: "Sobre" },
            { href: "/duvidas", label: "Dúvidas" },
          ],
    [isEn],
  );

  const sectionNavItems = useMemo(
    () => navItems.filter((item) => item.href.startsWith("#")),
    [navItems],
  );

  const { activeHref, setLinkRef, selectHref } = useNavCapsule(
    sectionNavItems,
    navCapsuleRef,
  );
  useRevealOnScroll();

  const tickerTerms = isEn
    ? [
        "Personal palette",
        "Makeup",
        "Wardrobe",
        "One-on-one consultation",
      ]
    : [
        "Cartela pessoal",
        "Maquiagem",
        "Guarda-roupa",
        "Consultoria individual",
      ];

  const journeySteps = isEn
    ? [
        {
          n: "1",
          title: "Tell us what you’d like to explore.",
          desc: "Share your goals (makeup, wardrobe, hair, or skin balance) and flag makeup or dyed hair if needed.",
        },
        {
          n: "2",
          title: "Send a photo in natural light.",
          desc: "If the lighting makes it hard to read, you can send another photo at no cost before paying.",
        },
        {
          n: "3",
          title: "Open your analysis and palette.",
          desc: "Once your one-time payment is confirmed, unlock your dossier, Wear × Avoid mirror, 9:16 pocket card, and “Does it match?” tool.",
        },
        {
          n: "4",
          title: "Talk with your consultant.",
          desc: "Your palette comes with 7 days of chat with a human consultant (replies within 12h). Need more? Add 7 more days anytime.",
        },
      ]
    : [
        {
          n: "1",
          title: "Conte o que você quer explorar.",
          desc: "Informe seus objetivos (maquiagem, guarda-roupa, cabelo ou pele) e sinalize se está de make ou cabelo tingido.",
        },
        {
          n: "2",
          title: "Envie uma foto com luz natural.",
          desc: "Se a iluminação dificultar a leitura, você pode enviar outra foto sem custo antes de pagar.",
        },
        {
          n: "3",
          title: "Acesse sua avaliação e sua cartela.",
          desc: "Após confirmar o pagamento único, desbloqueie seu dossiê, o Espelho Usar × Evitar, a cartela 9:16 e o verificador “Combina comigo?”.",
        },
        {
          n: "4",
          title: "Converse com sua consultora.",
          desc: "Sua cartela vem com 7 dias de chat com uma consultora humana (resposta em até 12h). Precisa de mais? Some +7 dias quando quiser.",
        },
      ];

  const deliverables = isEn
    ? [
        {
          title: "A clear dossier of your season",
          desc: "Your palette among the 12 seasons, with temperature, depth, chroma, and contrast explained in plain language.",
        },
        {
          title: "Tools for shopping & getting dressed",
          desc: "Side-by-side Wear × Avoid mirror, 9:16 pocket palette to save on your phone, and “Does it match?” to check garments and lipsticks in-store.",
        },
        {
          title: "A human consultant, included",
          desc: "7 days of private chat to check lighting, dyed hair, makeup, or pieces you already own, with replies within 12h. Premium adds a video call.",
        },
      ]
    : [
        {
          title: "Dossiê claro da sua estação",
          desc: "Sua cartela entre as 12 estações, com temperatura, profundidade, croma e contraste explicados sem jargão técnico.",
        },
        {
          title: "Ferramentas para compras e rotina",
          desc: "Espelho Usar × Evitar, cartela de bolso 9:16 para salvar no celular e verificador “Combina comigo?” para testar roupas e batons na loja.",
        },
        {
          title: "Consultora humana incluída",
          desc: "7 dias de conversa privada para tirar dúvidas sobre luz, cabelo tingido, maquiagem e peças que você já tem, com resposta em até 12h. No Premium, tem videochamada.",
        },
      ];

  const offerBenefits = isEn
    ? [
        "Complete personal color analysis and your palette among the 12 seasons.",
        "Interactive Wear × Avoid mirror, 9:16 pocket card, and “Does it match?” tool.",
        "Practical guide for makeup, hair, wardrobe, and outfits by occasion.",
        "7 days of chat with a human consultant, replies within 12h.",
        "Free photo retake before payment and clear 7-day purchase protection.",
      ]
    : [
        "Avaliação completa de colorimetria e cartela pessoal entre as 12 estações.",
        "Espelho interativo Usar × Evitar, cartela de bolso 9:16 e verificador “Combina comigo?”.",
        "Guia prático de maquiagem, cabelo, guarda-roupa e looks por ocasião.",
        "7 dias de chat com consultora humana, resposta em até 12h.",
        "Troca gratuita de foto antes do pagamento e garantia legal de 7 dias (CDC).",
      ];

  const clientStories = isEn
    ? [
        {
          quote:
            "The analysis showed me my Soft Autumn palette, and it all made sense — I finally looked like myself.",
          name: "Juliana M.",
          place: "São Paulo",
          season: "Soft Autumn",
        },
        {
          quote:
            "I used to buy makeup that washed me out. With my True Winter palette, the shades I choose actually brighten my face.",
          name: "Camila R.",
          place: "Curitiba",
          season: "True Winter",
        },
        {
          quote:
            "The chat helped me try the palette on clothes I already own. It felt personal, not like a generic color chart.",
          name: "Fernanda L.",
          place: "Belo Horizonte",
          season: "Light Spring",
        },
        {
          quote:
            "I was skeptical about an online reading. Seeing Deep Autumn written out — and how to wear it — changed how I shop.",
          name: "Patricia S.",
          place: "Rio de Janeiro",
          season: "Deep Autumn",
        },
      ]
    : [
        {
          quote:
            "A análise revelou minha cartela de Outono Suave e tudo fez sentido — eu finalmente parecia eu mesma.",
          name: "Juliana M.",
          place: "São Paulo",
          season: "Outono Suave",
        },
        {
          quote:
            "Eu comprava maquiagem que me apagava. Com a cartela de Inverno Puro, as cores que escolho realmente iluminam o rosto.",
          name: "Camila R.",
          place: "Curitiba",
          season: "Inverno Puro",
        },
        {
          quote:
            "O chat me ajudou a aplicar a cartela nas peças que eu já tenho. Pareceu conversa de verdade, não uma tabela genérica.",
          name: "Fernanda L.",
          place: "Belo Horizonte",
          season: "Primavera Clara",
        },
        {
          quote:
            "Eu desconfiava de uma leitura online. Ver Outono Profundo explicado — e como vestir — mudou a forma como eu compro.",
          name: "Patricia S.",
          place: "Rio de Janeiro",
          season: "Outono Profundo",
        },
      ];

  const strips = isEn
    ? [
        { img: LANDING_IMAGES.stripMakeup, label: "Makeup" },
        { img: LANDING_IMAGES.stripFashion, label: "Fashion" },
        { img: LANDING_IMAGES.stripColor, label: "Personal color" },
      ]
    : [
        { img: LANDING_IMAGES.stripMakeup, label: "Maquiagem" },
        { img: LANDING_IMAGES.stripFashion, label: "Moda" },
        { img: LANDING_IMAGES.stripColor, label: "Colorimetria" },
      ];

  return (
    <div className="landing" data-glowing-v3="" data-locale={locale}>
      {/* 3.2 Cabeçalho em vidro fosco flutuante */}
      <header className="v3-nav-shell">
        <div className="v3-nav-wrap">
          <nav
            className="v3-nav"
            aria-label={isEn ? "Primary navigation" : "Navegação principal"}
          >
            <Link href="/" className="v3-nav__brand" aria-label="Glowing">
              <GlowingLogo size="sm" bg="light" showTagline={false} />
            </Link>

            <div className="v3-nav__desktop" ref={navCapsuleRef}>
              {navItems.map((item, index) => {
                const isSection = item.href.startsWith("#");
                const sectionIndex = sectionNavItems.findIndex(
                  (section) => section.href === item.href,
                );
                const isActive = isSection && activeHref === item.href;
                if (isSection) {
                  return (
                    <a
                      key={item.href}
                      ref={(node) => setLinkRef(sectionIndex, node)}
                      href={item.href}
                      className="v3-nav__link"
                      data-active={isActive ? "true" : undefined}
                      aria-current={isActive ? "true" : undefined}
                      onClick={() => selectHref(item.href)}
                    >
                      {item.label}
                    </a>
                  );
                }
                return (
                  <Link key={item.href} href={item.href} className="v3-nav__link">
                    {item.label}
                  </Link>
                );
              })}
              <LocaleSwitcher variant="inline" />
              {loggedIn ? (
                <Link href="/dashboard" className="v3-nav__link">
                  {isEn ? "My palettes" : "Minhas cartelas"}
                </Link>
              ) : (
                <Link href="/login" className="v3-nav__link">
                  {isEn ? "Log in" : "Entrar"}
                </Link>
              )}
              {loggedIn ? signOutSlot : null}
              <SignatureButton href={primaryHref} size="sm">
                {navCtaLabel}
              </SignatureButton>
            </div>

            <div className="v3-nav__mobile">
              <LocaleSwitcher variant="compact" />
              <div className="v3-nav__tablet-cta">
                <SignatureButton href={primaryHref} size="sm">
                  {navCtaLabel}
                </SignatureButton>
              </div>
              <button
                ref={menuTriggerRef}
                type="button"
                className="v3-nav__menu-btn"
                aria-expanded={menuOpen}
                aria-controls="v3-mobile-drawer"
                aria-label={
                  menuOpen
                    ? isEn
                      ? "Close menu"
                      : "Fechar menu"
                    : isEn
                      ? "Open menu"
                      : "Abrir menu"
                }
                onClick={() => setMenuOpen((prev) => !prev)}
              >
                <span aria-hidden="true">{menuOpen ? "✕" : "≡"}</span>
                <span>
                  {menuOpen ? (isEn ? "Close" : "Fechar") : "Menu"}
                </span>
              </button>
            </div>
          </nav>

          {menuOpen ? (
            <div
              id="v3-mobile-drawer"
              className="v3-nav__drawer"
              role="region"
              aria-label={isEn ? "Mobile menu" : "Menu mobile"}
            >
              {navItems.map((item) =>
                item.href.startsWith("#") ? (
                  <a
                    key={item.href}
                    href={item.href}
                    className="v3-nav__drawer-link"
                    onClick={() => setMenuOpen(false)}
                  >
                    {item.label}
                  </a>
                ) : (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="v3-nav__drawer-link"
                    onClick={() => setMenuOpen(false)}
                  >
                    {item.label}
                  </Link>
                ),
              )}
              <div className="v3-nav__drawer-actions">
                {loggedIn ? (
                  <>
                    <Link
                      href="/dashboard"
                      className="v3-pill-secondary"
                      onClick={() => setMenuOpen(false)}
                    >
                      {isEn ? "My palettes" : "Minhas cartelas"}
                    </Link>
                    {signOutSlot ? <div>{signOutSlot}</div> : null}
                  </>
                ) : (
                  <Link
                    href="/login"
                    className="v3-pill-secondary"
                    onClick={() => setMenuOpen(false)}
                  >
                    {isEn ? "Log in" : "Entrar"}
                  </Link>
                )}
                <SignatureButton
                  href={primaryHref}
                  fullWidth
                  onClick={() => setMenuOpen(false)}
                >
                  {navCtaLabel}
                </SignatureButton>
              </div>
            </div>
          ) : null}
        </div>
      </header>

      {/* 4.1 Hero — foto integral à direita e card SUA PALETA preservados, sem faixa de bolinhas */}
      <section className="v3-hero" aria-labelledby="v3-hero-heading">
        <div className="v3-hero__copy">
          <p className="v3-eyebrow">
            {isEn
              ? "Online personal color analysis · 12 seasons"
              : "Colorimetria pessoal online · 12 estações"}
          </p>
          <h1 id="v3-hero-heading" className="v3-hero__h1">
            {isEn ? (
              <>
                The right colors,
                <br />
                <em className="v3-em">reveal you</em>.
              </>
            ) : (
              <>
                As cores certas,
                <br />
                <em className="v3-em">revelam você</em>.
              </>
            )}
          </h1>
          <p className="v3-hero__lead">
            {isEn
              ? "Send a photo in natural light, discover your palette among the 12 seasons, and carry pocket tools to choose clothes and makeup with clarity."
              : "Envie uma foto em luz natural, descubra sua cartela entre as 12 estações e leve ferramentas de bolso para escolher roupas e maquiagem sem erro."}
          </p>
          <div className="v3-hero__actions">
            <SignatureButton href={primaryHref}>
              {heroPrimaryLabel}
            </SignatureButton>
            <a href="#servicos" className="v3-pill-secondary">
              {isEn ? "See what’s included" : "Ver o que recebo"}
            </a>
          </div>
          <ul
            className="v3-hero__trust"
            aria-label={isEn ? "How Glowing works" : "Diferenciais Glowing"}
          >
            <li>{isEn ? "One-time · No subscription" : "Pagamento único · Sem assinatura"}</li>
            <li>{isEn ? "Free photo check before payment" : "Foto conferida grátis antes de pagar"}</li>
            <li>{isEn ? "Human consultant · 7-day chat" : "Consultora humana · 7 dias de chat"}</li>
          </ul>
        </div>

        <div className="v3-hero__media">
          <Image
            src={LANDING_IMAGES.hero}
            alt={
              isEn
                ? "Editorial portrait in natural light — Glowing personal color consultation"
                : "Retrato editorial em luz natural — consultoria de colorimetria Glowing"
            }
            fill
            priority
            quality={LANDING_IMAGE_QUALITY}
            className="object-cover object-center"
            sizes="(max-width: 899px) 100vw, 50vw"
          />
          <div className="v3-hero__card">
            <p className="v3-hero__card-eyebrow">
              {isEn ? "YOUR PALETTE" : "SUA PALETA"}
            </p>
            <p className="v3-hero__card-title">
              {isEn ? "Deep Autumn" : "Outono Profundo"}
            </p>
          </div>
        </div>
      </section>

      {/* 4.2 Manifesto — fundo taupe + painel neumórfico (#BAB0BF → #5C525D) */}
      <section
        className="v3-manifesto-band"
        data-surface="dark"
        data-v3-reveal=""
        aria-labelledby="v3-manifesto-heading"
      >
        <div className="v3-inner v3-manifesto-band__inner">
          <div className="v3-manifesto v3-manifesto--panel">
            <div className="v3-manifesto__head">
              <p className="v3-manifesto__eyebrow">
                {isEn ? "Editorial philosophy" : "Essência Glowing"}
              </p>
              <h2 id="v3-manifesto-heading" className="v3-manifesto__title">
                {isEn ? (
                  <>
                    Colors for the life <em>you dress for</em>
                  </>
                ) : (
                  <>
                    Cores para a vida <em>que você veste</em>
                  </>
                )}
              </h2>
            </div>
            <div className="v3-manifesto__copy">
              <p>
                {isEn
                  ? "A palette comes to life in everyday choices. Use it to find new combinations in your makeup, accessories, and the pieces you already love to wear."
                  : "Uma cartela ganha vida nas escolhas do dia a dia. Use-a para descobrir novas combinações entre a maquiagem, os acessórios e as peças que você já gosta de vestir."}
              </p>
              <span className="v3-manifesto__sig">Glowing · Colorimetria</span>
            </div>
          </div>
        </div>
      </section>

      {/* 4.2 Faixa editorial em lilás-névoa de ponta a ponta (linha inteira, sem botão de pausar) */}
      <div
        className="v3-ticker-band"
        data-ticker-animated={tickerAnimated ? "true" : "false"}
      >
        <div className="v3-ticker__viewport">
          <div className="v3-ticker__track">
            <div className="v3-ticker__group">
              {[...tickerTerms, ...tickerTerms].map((term, index) => (
                <span
                  key={`a-${index}-${term}`}
                  className="inline-flex items-center gap-6"
                >
                  <span>{term}</span>
                  <span className="v3-ticker__sep" aria-hidden="true">
                    ·
                  </span>
                </span>
              ))}
            </div>
            <div
              className="v3-ticker__group v3-ticker__group--clone"
              aria-hidden="true"
            >
              {[...tickerTerms, ...tickerTerms].map((term, index) => (
                <span
                  key={`b-${index}-${term}`}
                  className="inline-flex items-center gap-6"
                >
                  <span>{term}</span>
                  <span className="v3-ticker__sep">·</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 4.3 Vitrine editorial · #servicos (Capítulos 01–03) */}
      <section
        id="servicos"
        className="v3-section"
        aria-labelledby="v3-services-heading"
      >
        <div className="v3-inner">
          <header className="v3-showcase__head">
            <h2 id="v3-services-heading" className="v3-h2">
              {isEn
                ? "From palette to personal style"
                : "Da cartela ao seu estilo"}
            </h2>
            <a href="#como-funciona" className="v3-link-tertiary">
              {isEn ? "See how it works" : "Veja como funciona"}
            </a>
          </header>

          <div className="v3-chapters">
            {/* Capítulo 01 — Colorimetria (Coreografia Anime.js 1) */}
            <article className="v3-chapter v3-chapter--one">
              <div
                ref={splitTriggerRef}
                className="v3-chapter__trigger"
                aria-hidden="true"
              />

              <div className="v3-chapter__primary">
                <div className="v3-chapter__figure">
                  <span
                    ref={splitCaptionRef}
                    className="v3-chapter__caption"
                  >
                    {isEn ? "Personal palette" : "Cartela pessoal"}
                  </span>
                  <div className="v3-chapter__frame">
                    <Image
                      src={LANDING_V3_IMAGES.splitFocus1}
                      alt={
                        isEn
                          ? "Editorial portrait with a vertical strip in focus"
                          : "Retrato editorial com uma faixa vertical em foco"
                      }
                      fill
                      unoptimized
                      loading="eager"
                      className="v3-chapter__img"
                      sizes="(max-width: 767px) 100vw, (max-width: 1199px) 50vw, 54vw"
                    />
                    {/* Camada nítida calibrada ao fio #CDC6E0 (x=172..638, y=40..920 em 864×1152) */}
                    <div
                      ref={splitSharpRef}
                      className="v3-split-sharp"
                      aria-hidden="true"
                    >
                      <Image
                        src={LANDING_V3_IMAGES.splitFocus1}
                        alt=""
                        fill
                        unoptimized
                        loading="eager"
                        className="v3-chapter__img"
                        sizes="(max-width: 767px) 100vw, (max-width: 1199px) 50vw, 54vw"
                      />
                    </div>
                    <div
                      ref={splitVeilRef}
                      className="v3-split-veil"
                      aria-hidden="true"
                    />
                    <div
                      ref={splitHairlineRef}
                      className="v3-split-hairline"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                <div className="v3-chapter__body">
                  <p
                    ref={splitNumberRef}
                    className="v3-chapter__num"
                    aria-hidden="true"
                  >
                    01
                  </p>
                  <h3 ref={splitTitleRef} className="v3-h3">
                    {isEn ? "Personal color" : "Colorimetria"}
                  </h3>
                  <p>
                    {isEn
                      ? "Your season among the 12 palettes, with temperature, depth, chroma, and contrast explained in plain language — plus the Wear × Avoid mirror on your own photo."
                      : "Sua estação entre as 12 cartelas, com temperatura, profundidade, croma e contraste explicados em linguagem simples — e o Espelho Usar × Evitar na sua própria foto."}
                  </p>
                </div>
              </div>

              <div className="v3-chapter__aside">
                <div className="v3-chapter__detail-frame">
                  <Image
                    src={LANDING_IMAGES.serviceColor}
                    alt=""
                    fill
                    loading="eager"
                    quality={LANDING_IMAGE_QUALITY}
                    className="v3-chapter__img"
                    sizes="(max-width: 767px) 100vw, (max-width: 1199px) 50vw, 36vw"
                  />
                </div>
              </div>
            </article>

            {/* Capítulo 02 — Maquiagem (retrato de beleza colorido + detalhe de tons de batom, blush e sombra) */}
            <article className="v3-chapter v3-chapter--two" data-v3-reveal="">
              <div className="v3-chapter__primary">
                <div className="v3-chapter__figure v3-chapter__figure--caption-right">
                  <span className="v3-chapter__caption">
                    {isEn ? "Beauty edit" : "Edição de beleza"}
                  </span>
                  <div className="v3-chapter__frame">
                    <Image
                      src={LANDING_V3_IMAGES.makeupEditorial}
                      alt={
                        isEn
                          ? "Close-up beauty portrait with warm blush, muted lipstick, and a copper silk scarf"
                          : "Retrato em close com blush quente, batom suave e lenço de seda cobre"
                      }
                      fill
                      unoptimized
                      loading="eager"
                      className="v3-chapter__img object-center"
                      sizes="(max-width: 767px) 100vw, (max-width: 1199px) 50vw, 54vw"
                    />
                  </div>
                </div>
              </div>

              <div className="v3-chapter__aside">
                <div className="v3-chapter__body">
                  <p className="v3-chapter__num" aria-hidden="true">
                    02
                  </p>
                  <h3 className="v3-h3">{isEn ? "Makeup" : "Maquiagem"}</h3>
                  <p>
                    {isEn
                      ? "Lipstick, blush, eyeshadow, and foundation tones matched to your natural undertone — no more buying shades that wash you out."
                      : "Tons certos de batom, blush, sombra e base para harmonizar com seu subtom natural — sem comprar outro nude que apaga o rosto."}
                  </p>
                </div>
                <div className="v3-chapter__detail-frame">
                  <Image
                    src={LANDING_V3_IMAGES.makeupShadesDetail}
                    alt={
                      isEn
                        ? "Curated lipstick, cream blush, and satin eyeshadow shades arranged on pearl travertine"
                        : "Seleção de tons de batom, blush cremoso e sombra acetinada sobre pedra clara"
                    }
                    fill
                    unoptimized
                    loading="eager"
                    className="v3-chapter__img"
                    sizes="(max-width: 767px) 100vw, (max-width: 1199px) 50vw, 36vw"
                  />
                </div>
              </div>
            </article>

            {/* Capítulo 03 — Moda e Plano personalizado (Estático) */}
            <article className="v3-chapter v3-chapter--three" data-v3-reveal="">
              <div className="v3-chapter__primary">
                <div className="v3-chapter__figure">
                  <span className="v3-chapter__caption">
                    {isEn ? "Wardrobe" : "Guarda-roupa"}
                  </span>
                  <div className="v3-chapter__frame">
                    <Image
                      src={LANDING_V3_IMAGES.modaEditorial}
                      alt={
                        isEn
                          ? "Editorial portrait in a soft knit — wardrobe and personal color"
                          : "Retrato editorial em tricô suave — guarda-roupa e colorimetria"
                      }
                      fill
                      unoptimized
                      loading="eager"
                      className="v3-chapter__img object-[center_20%]"
                      sizes="(max-width: 767px) 100vw, (max-width: 1199px) 50vw, 48vw"
                    />
                  </div>
                </div>
              </div>

              <div className="v3-chapter__aside">
                <div className="v3-chapter__body">
                  <p className="v3-chapter__num" aria-hidden="true">
                    03
                  </p>
                  <h3 className="v3-h3">{isEn ? "Fashion" : "Moda"}</h3>
                  <p>
                    {isEn
                      ? "Use your 9:16 pocket palette and the “Does it match?” tool to shop with confidence and keep pieces you already love — including black."
                      : "Use a cartela de bolso 9:16 e o verificador “Combina comigo?” para combinar peças novas e manter o que você já ama no armário — inclusive o preto."}
                  </p>

                  <div className="v3-chapter__subblock">
                    <h3 className="v3-h3">
                      {isEn ? "Personal plan" : "Plano personalizado"}
                    </h3>
                    <p>
                      {isEn
                        ? "Practical guidance tailored to your goals: everyday outfits, hair & highlights, gentle skin-tone balance, and your sister palette."
                        : "Orientações práticas conforme seus objetivos no envio: rotina, cabelo e mechas, correção suave de pele e cartela irmã."}
                    </p>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* 4.4 Experiência · #como-funciona */}
      <section
        id="como-funciona"
        className="v3-section v3-section--soft v3-experience"
        aria-labelledby="v3-experience-heading"
      >
        <div className="v3-inner">
          <header className="v3-experience__head">
            <div className="v3-experience__head-main">
              <p className="v3-eyebrow">
                {isEn ? "How it works" : "Como funciona"}
              </p>
              <h2 id="v3-experience-heading" className="v3-h2">
                {isEn
                  ? "From your first photo to your consultation"
                  : "Da primeira foto à conversa"}
              </h2>
            </div>
            <p className="v3-editorial-body v3-experience__head-lead">
              {isEn
                ? "Four calm steps — from a photo in natural light to exploring your palette one-on-one with your consultant."
                : "Quatro etapas claras — da foto em luz natural até a conversa individual para aplicar a cartela na sua rotina."}
            </p>
          </header>

          <JourneyRail
            steps={journeySteps}
            imageSrc={LANDING_V3_IMAGES.journeyNaturalLight}
            imageAlt={
              isEn
                ? "Woman at a bright table with color fabric swatches and a phone in soft natural light"
                : "Mulher à mesa com tecidos da cartela de cores e celular, em luz natural suave"
            }
            isEn={isEn}
          />

          <DeliverablesShowcase deliverables={deliverables} isEn={isEn} />
        </div>
      </section>

      {/* 4.5 A consultora · #sobre (DOM: texto antes da imagem; desktop: foto esquerda, texto direita) */}
      <section
        id="sobre"
        className="v3-section"
        data-v3-reveal=""
        aria-labelledby="v3-about-heading"
      >
        <div className="v3-inner">
          <div className="v3-about">
            <div className="v3-about__copy">
              <h2 id="v3-about-heading" className="v3-h2">
                {isEn
                  ? "Your consultant in the chat"
                  : "Sua consultora no chat"}
              </h2>
              <p className="v3-editorial-body mt-5 max-w-[44ch]">
                {isEn
                  ? "Automatic color filters often flip your season from one selfie to the next. Here, lighting is verified before you pay — and whenever you want 1-on-1 guidance, you can add 3 days of chat with a real specialist to validate nuances like olive or neutral undertones, dyed hair, and pieces you already own."
                  : "Filtros automáticos costumam mudar sua estação a cada foto. Aqui, conferimos a luz antes de cobrar — e sempre que quiser acompanhamento individual, você pode contratar 3 dias de chat com uma consultora real para validar nuances como subtom neutro ou oliva, cabelo tingido e peças que você já tem no armário."}
              </p>
              <ul className="v3-about__points">
                <li>
                  {isEn
                    ? "Free photo retake if lighting skews your undertone"
                    : "Troca de foto grátis se a luz distorcer seu subtom"}
                </li>
                <li>
                  {isEn
                    ? "Respects all skin tones, neutral & olive nuances"
                    : "Leitura cuidadosa para todos os tons de pele, inclusive neutros e oliva"}
                </li>
                <li>
                  {isEn
                    ? "Practical guidance for real stores and your existing wardrobe"
                    : "Apoio prático para compras reais e para o guarda-roupa que você já usa"}
                </li>
              </ul>
              <p className="v3-about__signoff">Glowing</p>
            </div>

            <div className="v3-about__media">
              <Image
                src={LANDING_V3_IMAGES.consultoraChat}
                alt={
                  isEn
                    ? "Woman examining a silk fabric swatch in soft natural light"
                    : "Mulher examinando um tecido de seda em luz natural suave"
                }
                fill
                unoptimized
                loading="eager"
                className="object-cover object-center"
                sizes="(max-width: 959px) 100vw, 40vw"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4.5 Investimento · #precos */}
      <section
        id="precos"
        className="v3-section v3-pricing"
        data-v3-reveal=""
        aria-labelledby="v3-pricing-heading"
      >
        <div className="v3-pricing__atmosphere" aria-hidden="true" />
        <div className="v3-inner v3-pricing__inner">
          <header className="v3-pricing__head">
            <p className="v3-eyebrow">
              {isEn ? "Investment" : "Investimento"}
            </p>
            <h2 id="v3-pricing-heading" className="v3-h2 v3-pricing__title">
              {isEn ? (
                <>
                  Your colors, with clarity
                  <em> — one-time payment</em>
                </>
              ) : (
                <>
                  Suas cores, com clareza
                  <em> — em pagamento único</em>
                </>
              )}
            </h2>
            <p className="v3-pricing__lead">
              {isEn
                ? "A human consultant for the price of an app: your complete analysis and palette come with 7 days of 1-on-1 chat."
                : "Consultora humana pelo preço de um app: sua avaliação completa e sua cartela já vêm com 7 dias de chat individual."}
            </p>
          </header>

          {!paymentsConfig.enabled ? (
            <p className="v3-pricing__beta" role="status">
              {isEn
                ? "Beta access, with no charge. In this phase, the analysis and the chat open without payment."
                : "Acesso beta sem cobrança. Nesta fase, a avaliação e o chat abrem sem pagamento."}
            </p>
          ) : null}

          <article className="v3-offer">
            <div className="v3-offer__grid">
              <div className="v3-offer__intro">
                <span className="v3-offer__badge">
                  {isEn ? "Essential" : "Essencial"}
                </span>
                <h3 className="v3-offer__title">
                  {isEn
                    ? "Personal color analysis, full palette & consultant chat"
                    : "Colorimetria pessoal, cartela completa e chat com consultora"}
                </h3>
                <ul className="v3-offer__list">
                  {offerBenefits.map((benefit) => (
                    <li key={benefit}>{benefit}</li>
                  ))}
                </ul>
              </div>

              <div className="v3-offer__buy">
                {hasValidAnalysisPrice ? (
                  <>
                    <p className="v3-offer__price-label">
                      {rawListPrice
                        ? isEn
                          ? "Launch price · One-time"
                          : "Preço de lançamento · Pagamento único"
                        : isEn
                          ? "One-time"
                          : "Pagamento único"}
                    </p>
                    {rawListPrice ? (
                      <p className="v3-offer__list-price">
                        <s>{isEn ? `was ${rawListPrice}` : `de ${rawListPrice}`}</s>
                      </p>
                    ) : null}
                    <p className="v3-offer__amount">{rawAnalysisPrice}</p>
                    <p className="v3-offer__price-meta">
                      {isEn
                        ? `Full reading + tools + 7 days of consultant chat · ${currency}`
                        : `Avaliação completa + ferramentas + 7 dias de chat com consultora · ${currency}`}
                    </p>
                    <div className="v3-offer__cta">
                      <SignatureButton href={primaryHref}>
                        {offerCtaLabel}
                      </SignatureButton>
                    </div>
                    <p className="v3-offer__note">
                      {currency === "BRL"
                        ? isEn
                          ? "You only pay after your photo passes our lighting check. Billed in Brazilian reais — check total and methods before paying."
                          : "Você só paga depois que sua foto passa pela conferência de luz. Cobrança em reais — confira o total e os meios antes de pagar."
                        : isEn
                          ? "You only pay after your photo passes our lighting check. Billed in US dollars — check the converted total before paying."
                          : "Você só paga depois que sua foto passa pela conferência de luz. Cobrança em dólares — confira o total convertido antes de pagar."}
                    </p>
                  </>
                ) : (
                  <div className="v3-offer__error" role="alert">
                    <p className="m-0 text-sm font-medium">
                      {isEn
                        ? "Pricing is unavailable right now. Please try again."
                        : "O preço está indisponível agora. Tente novamente."}
                    </p>
                    <button
                      type="button"
                      className="v3-pill-secondary"
                      onClick={() => router.refresh()}
                    >
                      {isEn ? "Try again" : "Tentar novamente"}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {rawPremiumPrice ? (
              <div className="v3-offer__renewal v3-offer__renewal--premium">
                <p className="v3-offer__renewal-label">
                  Premium · {rawPremiumPrice}
                </p>
                <p>
                  <strong>
                    {isEn
                      ? "Everything in Essential, plus a 30-minute video call. "
                      : "Tudo do Essencial, mais videochamada de 30 min. "}
                  </strong>
                  {isEn
                    ? "30 days of chat with your consultant and a re-analysis guarantee: if your season doesn't convince you, we redo it. Already have Essential? Upgrade and pay only the difference."
                    : "30 dias de chat com a consultora e garantia de reanálise: se a estação não te convencer, refazemos. Já tem o Essencial? Faça upgrade pagando só a diferença."}
                </p>
              </div>
            ) : null}

            <div className="v3-offer__renewal">
              <p className="v3-offer__renewal-label">
                {isEn ? "More chat time" : "Mais tempo de chat"}
              </p>
              <p>
                <strong>
                  {isEn
                    ? hasValidRenewalPrice
                      ? `+7 days · ${rawRenewalPrice}. `
                      : "+7 days of chat. "
                    : hasValidRenewalPrice
                      ? `+7 dias · ${rawRenewalPrice}. `
                      : "+7 dias de chat. "}
                </strong>
                {isEn
                  ? "Add 7 more days of chat whenever you want, with a one-time payment. Your history always stays available to read."
                  : "Some mais 7 dias de chat quando quiser, em pagamento avulso. Seu histórico fica sempre disponível para leitura."}
              </p>
            </div>
          </article>

          <ul className="v3-pricing__trust">
            <li>
              {isEn ? "No subscription" : "Sem assinatura"}
            </li>
            <li>
              {isEn ? "Pay when the photo is ready" : "Pague com a foto pronta"}
            </li>
            <li>
              {isEn ? "Free retake if lighting fails" : "Nova foto grátis se a luz falhar"}
            </li>
          </ul>
        </div>
      </section>

      {/* 4.5 Depoimentos — grade editorial */}
      <section
        className="v3-section v3-stories-section"
        aria-labelledby="v3-stories-heading"
      >
        <div className="v3-inner">
          <header className="v3-stories__head" data-v3-reveal="">
            <p className="v3-eyebrow">
              {isEn ? "Client stories" : "Depoimentos"}
            </p>
            <h2 id="v3-stories-heading" className="v3-h2">
              {isEn
                ? "What clients say after finding their palette"
                : "O que clientes contam depois da cartela"}
            </h2>
          </header>

          <div className="v3-stories">
            {clientStories.map((story) => (
              <figure
                key={`${story.name}-${story.season}`}
                className="v3-story"
                data-v3-reveal=""
              >
                <p className="v3-story__season">{story.season}</p>
                <blockquote>“{story.quote}”</blockquote>
                <figcaption>
                  {story.name}
                  <span aria-hidden="true"> · </span>
                  {story.place}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* Faixa final de 3 fotos com véu escuro localizado sob legendas */}
      <section
        className="v3-strip"
        data-v3-reveal=""
        aria-label={isEn ? "Editorial gallery" : "Galeria editorial"}
      >
        {strips.map(({ img, label }) => (
          <div key={label} className="v3-strip__item">
            <Image
              src={img}
              alt={label}
              fill
              loading="eager"
              quality={LANDING_IMAGE_QUALITY}
              className="object-cover"
              sizes="(max-width: 767px) 100vw, 33vw"
            />
            <p className="v3-strip__label">{label}</p>
          </div>
        ))}
      </section>

      {/* Fechamento — Specular Closing: luz pérola sobre baga + plano editorial */}
      <section
        id="comecar"
        className="v3-cta"
        data-surface="dark"
        data-v3-reveal=""
        aria-labelledby="v3-cta-heading"
      >
        <div className="v3-cta__glow" aria-hidden="true" />
        <div className="v3-cta__grain" aria-hidden="true" />

        <div className="v3-cta__layout">
          <div className="v3-cta__copy">
            <p className="v3-cta__eyebrow">
              {isEn ? "Ready to begin?" : "Pronta para começar?"}
            </p>
            <h2 id="v3-cta-heading" className="v3-cta__title">
              {isEn ? (
                <>
                  Let’s find it
                  <br />
                  <em>together.</em>
                </>
              ) : (
                <>
                  Vamos descobrir juntas
                  <br />
                  <em>a sua paleta.</em>
                </>
              )}
            </h2>
            <p className="v3-cta__lead">
              {isEn
                ? "One photo to begin. Your complete reading, personal palette, shopping tools — and 7 days of chat with a human consultant."
                : "Uma foto para começar. Avaliação completa, cartela pessoal, ferramentas de compra — e 7 dias de chat com consultora humana."}
            </p>

            <ul className="v3-cta__swatches" aria-hidden="true">
              {LANDING_SEASON_SWATCHES.map((hex) => (
                <li key={hex} style={{ background: hex }} />
              ))}
            </ul>

            <div className="v3-cta__actions">
              <SignatureButton href={primaryHref}>
                {heroPrimaryLabel}
              </SignatureButton>
              {!loggedIn ? (
                <Link
                  href="/login"
                  className="v3-pill-secondary v3-pill-secondary--dark"
                >
                  {isEn ? "I have an account" : "Já tenho conta"}
                </Link>
              ) : (
                <Link
                  href="/dashboard"
                  className="v3-pill-secondary v3-pill-secondary--dark"
                >
                  {isEn ? "My palettes" : "Minhas cartelas"}
                </Link>
              )}
            </div>

            <div className="v3-cta__meta">
              {hasValidAnalysisPrice ? (
                <p className="m-0">
                  {isEn
                    ? `Complete analysis · ${rawAnalysisPrice}`
                    : `Avaliação completa · ${rawAnalysisPrice}`}
                </p>
              ) : null}
              <p className="m-0">
                {isEn ? "Private photo · LGPD" : "Foto privada · LGPD"}
              </p>
              <p className="m-0">{isEn ? "12 seasons" : "12 estações"}</p>
            </div>
          </div>

          <div className="v3-cta__media">
            <Image
              src={LANDING_V3_IMAGES.ctaClosing}
              alt={
                isEn
                  ? "Close-up portrait with natural skin glow — Glowing color consultation"
                  : "Retrato em close com pele iluminada — consultoria de colorimetria Glowing"
              }
              fill
              unoptimized
              className="object-cover object-center"
              sizes="(max-width: 899px) 100vw, 46vw"
            />
            <div className="v3-cta__media-veil" aria-hidden="true" />
            <p className="v3-cta__media-caption">
              {isEn ? "Your colors, in real light" : "Suas cores, na luz real"}
            </p>
          </div>
        </div>
      </section>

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
