"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { GlowingLogo } from "@/components/GlowingLogo";
import { useI18n } from "@/components/i18n/I18nProvider";
import { LocaleSwitcher } from "@/components/i18n/LocaleSwitcher";
import { SignatureButton } from "@/components/v3/SignatureButton";
import {
  useExperienceChoreography,
  useSplitFocusChoreography,
} from "@/components/landing/useLandingV3Motion";
import {
  LANDING_IMAGES,
  LANDING_IMAGE_QUALITY,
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

  // Refs da Coreografia 1 (#servicos · Capítulo 01)
  const splitTriggerRef = useRef<HTMLDivElement | null>(null);
  const splitHairlineRef = useRef<HTMLDivElement | null>(null);
  const splitSharpRef = useRef<HTMLDivElement | null>(null);
  const splitVeilRef = useRef<HTMLDivElement | null>(null);
  const splitNumberRef = useRef<HTMLParagraphElement | null>(null);
  const splitCaptionRef = useRef<HTMLSpanElement | null>(null);
  const splitTitleRef = useRef<HTMLHeadingElement | null>(null);

  // Refs da Coreografia 2 (#como-funciona)
  const expTriggerRef = useRef<HTMLDivElement | null>(null);
  const expThreadRef = useRef<HTMLDivElement | null>(null);
  const expPhotoRef = useRef<HTMLDivElement | null>(null);
  const expStepRefs = useRef<Array<HTMLLIElement | null>>([]);
  const expBadgeRefs = useRef<Array<HTMLSpanElement | null>>([]);

  useSplitFocusChoreography({
    triggerRef: splitTriggerRef,
    hairlineRef: splitHairlineRef,
    sharpLayerRef: splitSharpRef,
    veilRef: splitVeilRef,
    numberRef: splitNumberRef,
    captionRef: splitCaptionRef,
    titleRef: splitTitleRef,
  });

  useExperienceChoreography({
    triggerRef: expTriggerRef,
    threadRef: expThreadRef,
    photoLayerRef: expPhotoRef,
    stepRefs: expStepRefs,
    badgeRefs: expBadgeRefs,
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

  const primaryHref = loggedIn ? "/analyze" : "/register";
  const navCtaLabel = loggedIn
    ? isEn
      ? "New palette"
      : "Nova cartela"
    : isEn
      ? "Get started"
      : "Começar";
  const heroPrimaryLabel = loggedIn
    ? isEn
      ? "New palette"
      : "Nova cartela"
    : isEn
      ? "Start my palette"
      : "Começar minha cartela";
  const offerCtaLabel = loggedIn
    ? isEn
      ? "Start a new analysis"
      : "Iniciar nova avaliação"
    : isEn
      ? "Start my color analysis"
      : "Começar minha avaliação";

  const navItems = isEn
    ? [
        { href: "#servicos", label: "Services" },
        { href: "#como-funciona", label: "How it works" },
        { href: "#precos", label: "Pricing" },
        { href: "#sobre", label: "About" },
        { href: "#duvidas", label: "FAQ" },
      ]
    : [
        { href: "#servicos", label: "Serviços" },
        { href: "#como-funciona", label: "Como funciona" },
        { href: "#precos", label: "Preços" },
        { href: "#sobre", label: "Sobre" },
        { href: "#duvidas", label: "Dúvidas" },
      ];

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
          desc: "Start with makeup, your wardrobe, or ideas for combining colors.",
        },
        {
          n: "2",
          title: "Send a photo in natural light.",
          desc: "If the lighting makes it hard to read, you can send another photo at no cost before paying.",
        },
        {
          n: "3",
          title: "Open your analysis and palette.",
          desc: "Once payment is confirmed, open your guide and explore ways to try your colors.",
        },
        {
          n: "4",
          title: "Chat with your consultant.",
          desc: "Payment confirmation also starts 3 days, or 72 hours, of one-on-one chat.",
        },
      ]
    : [
        {
          n: "1",
          title: "Conte o que você quer explorar.",
          desc: "Escolha por onde quer começar, entre maquiagem, guarda-roupa e ideias de combinação.",
        },
        {
          n: "2",
          title: "Envie uma foto com luz natural.",
          desc: "Se a iluminação dificultar a leitura, você pode enviar outra foto sem custo antes de pagar.",
        },
        {
          n: "3",
          title: "Acesse sua avaliação e sua cartela.",
          desc: "Após confirmar o pagamento, abra seu dossiê e veja formas de experimentar as cores.",
        },
        {
          n: "4",
          title: "Converse com sua consultora.",
          desc: "A confirmação do pagamento também inicia 3 dias, ou 72 horas, de chat individual.",
        },
      ];

  const deliverables = isEn
    ? [
        {
          title: "A guide to your season",
          desc: "Your palette among the 12 seasons, with shades and characteristics that explain the selection.",
        },
        {
          title: "Makeup and wardrobe ideas",
          desc: "Makeup suggestions, clothing colors, and combinations for your wardrobe.",
        },
        {
          title: "One-on-one chat with a consultant",
          desc: "Three days of one-on-one chat to discuss questions and examples from your everyday life.",
        },
      ]
    : [
        {
          title: "Dossiê da sua estação",
          desc: "Sua cartela entre as 12 estações, com os tons e características que ajudam a entender a seleção.",
        },
        {
          title: "Ideias de maquiagem e guarda-roupa",
          desc: "Sugestões de maquiagem, cores de roupa e combinações para o guarda-roupa.",
        },
        {
          title: "Chat individual com uma consultora",
          desc: "Três dias de conversa individual para trazer dúvidas e exemplos da sua rotina.",
        },
      ];

  const offerBenefits = isEn
    ? [
        "Personal color analysis and your palette among the 12 seasons.",
        "Makeup and wardrobe guide to bring your palette into everyday life.",
        "3 days (72 hours) of one-on-one chat from payment confirmation.",
      ]
    : [
        "Avaliação completa de colorimetria e cartela pessoal entre as 12 estações.",
        "Guia de maquiagem e guarda-roupa para aplicar sua cartela.",
        "3 dias (72 horas) de chat individual desde a confirmação do pagamento.",
      ];

  const faqRenewalAnswerPt = hasValidRenewalPrice
    ? `O histórico fica disponível para leitura. Se quiser continuar, libere mais 3 dias (72 horas) por ${rawRenewalPrice}, em um pagamento avulso. O prazo começa quando o pagamento é confirmado.`
    : "O histórico fica disponível para leitura. Você confere o valor da renovação no chat para liberar mais 3 dias (72 horas), com o prazo começando assim que o pagamento for confirmado.";

  const faqRenewalAnswerEn = hasValidRenewalPrice
    ? `You can still read your conversation. If you’d like to continue, add 3 days (72 hours) for ${rawRenewalPrice} with a one-time payment. The new window starts when payment is confirmed.`
    : "You can still read your conversation. You can check the renewal price in your chat to add 3 days (72 hours), starting when payment is confirmed.";

  const faqs = isEn
    ? [
        {
          id: "photo",
          q: "How should I take my photo? Can I replace it?",
          a: "Send a front-facing photo in natural light, with your face visible and no filters. If the lighting or framing makes it difficult to read, you can send another photo at no cost before paying.",
        },
        {
          id: "team",
          q: "Who provides the analysis and supports me?",
          a: "Glowing provides your personal color analysis and palette. In the chat, a color consultant from our team helps you understand your palette and try combinations in everyday life.",
        },
        {
          id: "palette",
          q: "What comes with my palette?",
          a: "Your palette among the 12 seasons, an explanation of its characteristics, and ideas for using your colors in clothing and makeup. Find it in My palettes.",
        },
        {
          id: "window-start",
          q: "When do my 3 days of chat start?",
          a: "Your 72 hours begin when payment for your analysis is confirmed and run continuously from that moment.",
        },
        {
          id: "window-end",
          q: "What happens when the chat ends?",
          a: faqRenewalAnswerEn,
        },
        {
          id: "payment",
          q: "How does payment work in Brazil and abroad?",
          a: "In Brazil, you’re charged in Brazilian reais. Outside Brazil, the amount is converted to US dollars. You’ll see the total and available payment methods before you pay.",
        },
        {
          id: "privacy",
          q: "How does Glowing handle my photo and personal data?",
          a: "Your photo stays in Glowing’s private area, accessible to your account and authorized team members. When you upload it, you’ll see the consent request for using your photo in the analysis under Brazil’s General Data Protection Law (LGPD).",
        },
      ]
    : [
        {
          id: "photo",
          q: "Como devo tirar a foto? Posso trocar depois?",
          a: "Envie uma foto de frente, em luz natural, com o rosto visível e sem filtro. Se a luz ou o enquadramento dificultar a leitura, você pode enviar outra foto sem custo antes de pagar.",
        },
        {
          id: "team",
          q: "Quem faz a avaliação e me acompanha?",
          a: "O Glowing oferece a avaliação de colorimetria e a cartela. No chat, uma consultora especialista da equipe ajuda você a entender a cartela e experimentar combinações no dia a dia.",
        },
        {
          id: "palette",
          q: "O que vem na minha cartela?",
          a: "Sua cartela entre as 12 estações, uma explicação sobre suas características e ideias de como usar as cores em roupas e maquiagem. Encontre o material em Minhas cartelas.",
        },
        {
          id: "window-start",
          q: "Quando começam os 3 dias de chat?",
          a: "As 72 horas começam assim que o pagamento da avaliação é confirmado e correm continuamente a partir desse momento.",
        },
        {
          id: "window-end",
          q: "O que acontece quando o chat encerra?",
          a: faqRenewalAnswerPt,
        },
        {
          id: "payment",
          q: "Como funciona o pagamento no Brasil e no exterior?",
          a: "No Brasil, a cobrança é em reais. No exterior, o valor é convertido em dólares americanos. Você confere o total e os meios de pagamento disponíveis antes de pagar.",
        },
        {
          id: "privacy",
          q: "Como o Glowing trata minha foto e meus dados?",
          a: "Sua foto fica na área privada do Glowing, com acesso restrito à sua conta e à equipe autorizada. No envio, você vê o pedido de consentimento para o uso da foto na avaliação, conforme a LGPD.",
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
              <GlowingLogo size="sm" bg="light" />
            </Link>

            <div className="v3-nav__desktop">
              {navItems.map((item) => (
                <a key={item.href} href={item.href} className="v3-nav__link">
                  {item.label}
                </a>
              ))}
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
              {navItems.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="v3-nav__drawer-link"
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </a>
              ))}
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
              ? "Personal color & image consultation"
              : "Consultoria em colorimetria & imagem"}
          </p>
          <h1 id="v3-hero-heading" className="v3-hero__h1">
            {isEn ? (
              <>
                What you wear,
                <br />
                <em className="v3-em">reveals you</em>.
              </>
            ) : (
              <>
                O que te veste,
                <br />
                <em className="v3-em">te revela</em>.
              </>
            )}
          </h1>
          <p className="v3-hero__lead">
            {isEn
              ? "Discover your color palette, refine your makeup and wardrobe choices, and explore combinations with your consultant."
              : "Descubra sua cartela de cores, explore combinações para maquiagem e guarda-roupa e conte com uma consultora especialista no chat."}
          </p>
          <div className="v3-hero__actions">
            <SignatureButton href={primaryHref}>
              {heroPrimaryLabel}
            </SignatureButton>
            <a href="#servicos" className="v3-pill-secondary">
              {isEn ? "View services" : "Ver serviços"}
            </a>
          </div>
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
            className="object-cover object-top"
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

      {/* 4.2 Manifesto editorial em fundo ameixa-veludo com luz atmosférica e textura sutil */}
      <section
        className="v3-manifesto-band"
        data-surface="dark"
        aria-labelledby="v3-manifesto-heading"
      >
        <div className="v3-manifesto-band__bg" aria-hidden="true">
          <Image
            src={LANDING_V3_IMAGES.motionGlow1}
            alt=""
            fill
            unoptimized
            loading="eager"
            className="object-cover object-center"
            sizes="100vw"
          />
        </div>
        <div className="v3-inner v3-manifesto-band__inner">
          <div className="v3-manifesto">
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
                      ? "Discover your palette among the 12 seasons and explore temperature, intensity, and contrast through your shades."
                      : "Conheça sua cartela entre as 12 estações e explore temperatura, intensidade e contraste a partir dos seus tons."}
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
            <article className="v3-chapter v3-chapter--two">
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
                          ? "Color beauty portrait highlighting rosewood lipstick, dusty-rose blush, and plum satin eyeshadow"
                          : "Retrato de beleza em cores destacando batom rosa-malva, blush rosado e sombra acetinada ameixa"
                      }
                      fill
                      unoptimized
                      loading="eager"
                      className="v3-chapter__img object-top"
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
                      ? "Try lipstick, blush, and eyeshadow shades in the finishes you like to wear."
                      : "Experimente tons de batom, blush e sombra no acabamento que você gosta de usar."}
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
            <article className="v3-chapter v3-chapter--three">
              <div className="v3-chapter__primary">
                <div className="v3-chapter__figure">
                  <span className="v3-chapter__caption">
                    {isEn ? "Wardrobe" : "Guarda-roupa"}
                  </span>
                  <div className="v3-chapter__frame">
                    <Image
                      src={LANDING_V3_IMAGES.splitFocus2}
                      alt={
                        isEn
                          ? "Editorial portrait highlighting draped fabric"
                          : "Retrato editorial com tecido drapeado em destaque"
                      }
                      fill
                      unoptimized
                      loading="eager"
                      className="v3-chapter__img"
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
                      ? "Pair your shades and neutrals with pieces you already own."
                      : "Combine seus tons e neutros com as peças que já fazem parte do guarda-roupa."}
                  </p>

                  <div className="v3-chapter__subblock">
                    <h3 className="v3-h3">
                      {isEn ? "Personal plan" : "Plano personalizado"}
                    </h3>
                    <p>
                      {isEn
                        ? "Use the guidance in your analysis to explore combinations that work in everyday life."
                        : "Use as orientações da sua avaliação para explorar combinações que façam sentido na sua rotina."}
                    </p>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* 4.4 Experiência · #como-funciona (Coreografia Anime.js 2) */}
      <section
        id="como-funciona"
        className="v3-section v3-section--soft v3-experience"
        aria-labelledby="v3-experience-heading"
      >
        <div
          ref={expTriggerRef}
          className="v3-experience__trigger"
          aria-hidden="true"
        />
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

          <div className="v3-experience__stage">
            <Image
              src={LANDING_V3_IMAGES.journeyNaturalLight}
              alt={
                isEn
                  ? "Woman in natural window light comparing silk color swatches beside a color palette and phone"
                  : "Mulher em luz natural próxima à janela comparando tecidos da cartela de cores com o celular ao lado"
              }
              fill
              unoptimized
              loading="eager"
              className="object-cover object-center"
              sizes="(max-width: 767px) 100vw, 90vw"
            />
            <div
              ref={expPhotoRef}
              className="v3-experience__motion-layer"
              aria-hidden="true"
            >
              <Image
                src={LANDING_V3_IMAGES.journeyNaturalLight}
                alt=""
                fill
                unoptimized
                loading="eager"
                className="object-cover object-center"
                sizes="(max-width: 767px) 100vw, 90vw"
              />
            </div>
          </div>

          <div className="v3-journey">
            <div
              ref={expThreadRef}
              className="v3-journey__thread"
              aria-hidden="true"
            />
            <ol className="v3-journey__list">
              {journeySteps.map((step, index) => (
                <li
                  key={step.n}
                  ref={(el) => {
                    expStepRefs.current[index] = el;
                  }}
                  className="v3-journey__step"
                >
                  <span
                    ref={(el) => {
                      expBadgeRefs.current[index] = el;
                    }}
                    className="v3-journey__badge"
                    aria-hidden="true"
                  >
                    {step.n}
                  </span>
                  <div className="v3-journey__content">
                    <h3>{step.title}</h3>
                    <p>{step.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="v3-deliverables">
            <h3 className="v3-h3">
              {isEn ? "What you get" : "O que você recebe"}
            </h3>
            <ul className="v3-deliverables__grid">
              {deliverables.map((item) => (
                <li key={item.title} className="v3-deliverables__item">
                  <strong>{item.title}</strong>
                  <p>{item.desc}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 4.5 A consultora · #sobre (DOM: texto antes da imagem; desktop: foto esquerda, texto direita) */}
      <section
        id="sobre"
        className="v3-section"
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
                  ? "Bring a piece you own, a makeup question, or an occasion you’re getting ready for. Your consultant helps you explore your palette in everyday situations."
                  : "Traga uma peça, uma dúvida de maquiagem ou uma ocasião que está chegando. Sua consultora ajuda você a explorar a cartela em situações da sua rotina."}
              </p>
              <p className="v3-about__signoff">Glowing</p>
            </div>

            <div className="v3-about__media">
              <Image
                src={LANDING_IMAGES.about}
                alt=""
                fill
                loading="eager"
                quality={LANDING_IMAGE_QUALITY}
                className="object-cover"
                sizes="(max-width: 959px) 100vw, 40vw"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4.5 Investimento · #precos (cartão pérola único sobre fundo suave + faixa névoa) */}
      <section
        id="precos"
        className="v3-section v3-section--soft"
        aria-labelledby="v3-pricing-heading"
      >
        <div className="v3-inner">
          <header className="mb-10 max-w-[580px]">
            <h2 id="v3-pricing-heading" className="v3-h2">
              {isEn ? "Your investment" : "Seu investimento"}
            </h2>
          </header>

          {!paymentsConfig.enabled ? (
            <p className="mb-6 rounded-xl border border-[var(--v3-lavender)] bg-[var(--v3-paper)] px-4 py-3 text-sm text-[var(--v3-ink)]">
              {isEn
                ? "Beta access, with no charge. In this phase, the analysis and the chat open without payment."
                : "Acesso beta sem cobrança. Nesta fase, a avaliação e o chat abrem sem pagamento."}
            </p>
          ) : null}

          <article className="v3-offer">
            <div className="v3-offer__grid">
              <h3 className="v3-h3 v3-offer__title">
                {isEn
                  ? "Complete personal color analysis"
                  : "Avaliação completa de colorimetria"}
              </h3>

              <div className="v3-offer__price">
                {hasValidAnalysisPrice ? (
                  <>
                    <p className="v3-offer__amount">{rawAnalysisPrice}</p>
                    <p className="v3-offer__price-meta">
                      {isEn
                        ? `One-time payment · ${currency}`
                        : `Pagamento único · ${currency}`}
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

              <ul className="v3-offer__list">
                {offerBenefits.map((benefit) => (
                  <li key={benefit}>{benefit}</li>
                ))}
              </ul>

              <div className="v3-offer__cta">
                {hasValidAnalysisPrice ? (
                  <SignatureButton href={primaryHref}>
                    {offerCtaLabel}
                  </SignatureButton>
                ) : null}
                <p className="v3-offer__note">
                  {currency === "BRL"
                    ? isEn
                      ? "Billed in Brazilian reais. You’ll see the total and available payment methods before you pay."
                      : "Cobrança em reais. Você confere o total e os meios de pagamento disponíveis antes de pagar."
                    : isEn
                      ? "Billed in US dollars. The amount follows the available exchange rate, and you’ll see the total before you pay."
                      : "Cobrança em dólares americanos. A conversão acompanha a cotação disponível, e você confere o total antes de pagar."}
                </p>
              </div>
            </div>

            <div className="v3-offer__renewal">
              <p>
                <strong>
                  {isEn
                    ? hasValidRenewalPrice
                      ? `3 more days of chat · ${rawRenewalPrice}. `
                      : "3 more days of chat. "
                    : hasValidRenewalPrice
                      ? `Mais 3 dias de chat · ${rawRenewalPrice}. `
                      : "Mais 3 dias de chat. "}
                </strong>
                {isEn
                  ? "When your chat closes, you can add another 72 hours with a one-time payment. Your conversation stays available to read."
                  : "Quando a conversa encerrar, você pode abrir mais 72 horas com um pagamento avulso. Seu histórico continua disponível para leitura."}
              </p>
            </div>
          </article>
        </div>
      </section>

      {/* 4.5 Depoimento editorial — papel, coluna estreita, sem retrato e sem estrelas */}
      <section
        className="v3-section"
        aria-label={isEn ? "Client story" : "Depoimento"}
      >
        <div className="v3-inner">
          <figure className="v3-story">
            <p className="v3-eyebrow">
              {isEn ? "Client story" : "Depoimento"}
            </p>
            <blockquote>
              {isEn
                ? "“The analysis showed me my Soft Autumn palette, and it all made sense — I finally looked like myself.”"
                : "“A análise revelou minha cartela de Outono Suave e tudo fez sentido — eu finalmente parecia eu mesma.”"}
            </blockquote>
            <figcaption>Juliana M. · São Paulo</figcaption>
          </figure>
        </div>
      </section>

      {/* 4.6 FAQ · #duvidas — 7 chaves estáveis nativas em details/summary */}
      <section
        id="duvidas"
        className="v3-section border-t border-[var(--v3-mist)]"
        aria-labelledby="faq-heading"
      >
        <div className="v3-inner">
          <div className="v3-faq">
            <header className="v3-faq__head">
              <h2 id="faq-heading" className="v3-h2">
                {isEn
                  ? "Questions before you begin"
                  : "Dúvidas antes de começar"}
              </h2>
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
        </div>
      </section>

      {/* Faixa final de 3 fotos com véu escuro localizado sob legendas */}
      <section
        className="v3-strip"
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

      {/* Fechamento em fundo ameixa-carvão com botão assinatura */}
      <section id="comecar" className="v3-cta" data-surface="dark">
        <p className="v3-cta__eyebrow">
          {isEn ? "Ready to begin?" : "Pronta para começar?"}
        </p>
        <h2 className="v3-cta__title">
          {isEn ? (
            <>
              Let’s find it <em>together.</em>
            </>
          ) : (
            <>
              Vamos descobrir juntas <em>a sua paleta.</em>
            </>
          )}
        </h2>
        <p className="v3-cta__lead">
          {isEn
            ? "One photo to begin. The full analysis, your palette, and 3 days of one-on-one chat with your consultant."
            : "Uma foto para começar. A avaliação completa, a cartela e 3 dias de chat individual com a sua consultora."}
        </p>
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
          <p className="m-0">{isEn ? "Private photo · LGPD" : "Foto privada · LGPD"}</p>
          <p className="m-0">{isEn ? "12 seasons" : "12 estações"}</p>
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
