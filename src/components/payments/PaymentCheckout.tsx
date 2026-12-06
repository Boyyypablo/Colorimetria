"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ExternalLink, Lock, RefreshCw } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import {
  formatMoneyFromCents,
  normalizeCurrency,
  type AppCurrency,
} from "@/lib/i18n/locale";
import {
  CHAT_WINDOW_DAYS,
  CONSULTANT_RESPONSE_HOURS,
  PREMIUM_CHAT_DAYS,
  PREMIUM_VIDEO_CALL_MINUTES,
} from "@/lib/desk/chat-plans";

export type CheckoutSku = "ANALYSIS" | "PREMIUM" | "CHAT_EXTENSION" | "REVIEW";

export type PaymentOrderView = {
  id: string;
  sku: CheckoutSku;
  provider?: string;
  amountCents: number;
  currency: string;
  status: string;
  billingType: string | null;
  checkoutUrl?: string | null;
  invoiceUrl: string | null;
  stripeSessionId?: string | null;
  analysisId: string | null;
  paidAt: string | null;
  expiresAt: string | null;
  createdAt: string;
};

type Config = {
  enabled: boolean;
  provider?: "stripe";
  locale?: "pt" | "en";
  currency?: AppCurrency;
  analysisPriceCents: number;
  chatExtensionPriceCents: number;
  reviewPriceCents: number;
  analysisPriceLabel: string;
  analysisListPriceLabel?: string | null;
  premiumPriceLabel?: string;
  chatExtensionPriceLabel: string;
  reviewPriceLabel: string;
};

/** Valor cotado pelo servidor para esta compra (ex.: upgrade Premium = só a diferença). */
type Quote = {
  amountCents: number;
  currency: string;
  upgrade?: boolean;
};

type Props = {
  sku: CheckoutSku;
  analysisId?: string;
  title?: string;
  compact?: boolean;
  onPaid: (order: PaymentOrderView) => void;
};

function cleanCheckoutQueryParams() {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  let changed = false;
  for (const param of ["payment_status", "order_id", "session_id"]) {
    if (url.searchParams.has(param)) {
      url.searchParams.delete(param);
      changed = true;
    }
  }
  if (changed) {
    const next = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(null, "", next);
  }
}

export function PaymentCheckout({
  sku,
  analysisId,
  title,
  compact = false,
  onPaid,
}: Props) {
  const { locale, currency, isEn } = useI18n();
  const [config, setConfig] = useState<Config | null>(null);
  const [configError, setConfigError] = useState(false);
  const [configReloadTick, setConfigReloadTick] = useState(0);
  const [order, setOrder] = useState<PaymentOrderView | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [returnNotice, setReturnNotice] = useState<
    "success_syncing" | "canceled" | null
  >(null);

  const onPaidCalledRef = useRef<string | null>(null);
  const isRenewal = sku === "CHAT_EXTENSION" || sku === "REVIEW";
  const isPremium = sku === "PREMIUM";

  const notifyPaidOnce = useCallback(
    (paidOrder: PaymentOrderView) => {
      if (onPaidCalledRef.current === paidOrder.id) return;
      onPaidCalledRef.current = paidOrder.id;
      cleanCheckoutQueryParams();
      onPaid(paidOrder);
    },
    [onPaid],
  );

  // Carrega preços oficiais do servidor para o mercado atual
  useEffect(() => {
    let cancelled = false;

    (async () => {
      const qs = new URLSearchParams({ locale });
      const res = await fetch(`/api/payments/config?${qs}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("CONFIG_LOAD_FAILED");
      const data = (await res.json()) as Config;
      if (!cancelled) {
        setConfig(data);
        setConfigError(false);
      }
    })().catch(() => {
      if (!cancelled) {
        setConfig(null);
        setConfigError(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [locale, currency, configReloadTick]);

  const pollPaid = useCallback(
    async (orderId: string, silent = false) => {
      if (!silent) setSyncing(true);
      setError(null);
      try {
        const res = await fetch(`/api/payments/${orderId}?sync=1`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          if (!silent) {
            setError(
              data.error ||
                (isEn
                  ? "We couldn't verify your payment right now."
                  : "Não foi possível verificar o pagamento."),
            );
          }
          return null;
        }
        const fetched = data.order as PaymentOrderView | undefined;
        if (fetched) {
          setOrder(fetched);
          if (fetched.status === "PAID") {
            setReturnNotice(null);
            notifyPaidOnce(fetched);
          }
          return fetched;
        }
        return null;
      } catch {
        if (!silent) {
          setError(
            isEn
              ? "Connection error while checking payment. You can try again."
              : "Falha de conexão ao verificar pagamento. Tente consultar novamente.",
          );
        }
        return null;
      } finally {
        if (!silent) setSyncing(false);
      }
    },
    [isEn, notifyPaidOnce],
  );

  // Carrega pedido existente e reconcilia retorno da Stripe (?payment_status=success|canceled&order_id=...)
  useEffect(() => {
    if (!config?.enabled) return;
    let cancelled = false;

    const params =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search)
        : null;
    const paymentStatus = params?.get("payment_status");
    const returnOrderId = params?.get("order_id");

    (async () => {
      if (paymentStatus === "canceled") {
        if (!cancelled) setReturnNotice("canceled");
      }

      if (paymentStatus === "success" && returnOrderId) {
        if (!cancelled) setReturnNotice("success_syncing");
        const synced = await pollPaid(returnOrderId);
        if (!cancelled && synced) {
          if (synced.sku === sku) {
            return;
          }
        }
      }

      const qs = new URLSearchParams({ sku });
      if (analysisId) qs.set("analysisId", analysisId);
      const res = await fetch(`/api/payments?${qs}`, { cache: "no-store" });
      const data = await res.json();
      if (!cancelled && data.quote) setQuote(data.quote as Quote);
      if (cancelled || !data.order) return;
      const existing = data.order as PaymentOrderView;
      setOrder(existing);
      if (existing.status === "PAID") {
        setReturnNotice(null);
        notifyPaidOnce(existing);
      } else if (
        paymentStatus === "success" &&
        (existing.status === "AWAITING_PAYMENT" || existing.status === "PENDING")
      ) {
        await pollPaid(existing.id);
      }
    })().catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [config?.enabled, sku, analysisId, notifyPaidOnce, pollPaid]);

  useEffect(() => {
    if (!order || order.status === "PAID") return;
    if (order.status !== "AWAITING_PAYMENT" && order.status !== "PENDING")
      return;
    const t = setInterval(() => {
      void pollPaid(order.id, true);
    }, 4000);
    return () => clearInterval(t);
  }, [order, pollPaid]);

  async function startCheckout() {
    if (!config) return;
    setLoading(true);
    setError(null);
    setReturnNotice(null);
    cleanCheckoutQueryParams();

    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sku,
          analysisId: analysisId || null,
          locale,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error ||
            (isEn
              ? "We couldn't open checkout. Please try again in a moment."
              : "Não foi possível abrir o pagamento. Tente de novo em instantes."),
        );
        return;
      }

      const created = data.order as PaymentOrderView;
      setOrder(created);

      if (created.status === "PAID") {
        notifyPaidOnce(created);
        return;
      }

      const targetUrl = data.url || created.checkoutUrl || created.invoiceUrl;
      if (targetUrl) {
        window.location.assign(targetUrl);
        return;
      }

      setError(
        isEn
          ? "We couldn't open checkout. Please try again in a moment."
          : "Não foi possível abrir a página de pagamento. Tente novamente.",
      );
    } catch {
      setError(
        isEn
          ? "Connection error. Please try again."
          : "Falha de conexão. Tente novamente.",
      );
    } finally {
      setLoading(false);
    }
  }

  if (config && !config.enabled) {
    return null;
  }

  if (configError) {
    return (
      <div className="pay-box" role="alert">
        <p className="pay-box__error">
          {isEn
            ? "We couldn’t load the price. Try again."
            : "Não foi possível carregar o preço. Tentar novamente."}
        </p>
        <div className="pay-box__actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setConfigError(false);
              setConfigReloadTick((n) => n + 1);
            }}
          >
            <RefreshCw size={14} aria-hidden />
            <span>{isEn ? "Try again" : "Tentar novamente"}</span>
          </button>
        </div>
      </div>
    );
  }

  const hasOpenOrder = Boolean(
    order &&
      (order.status === "AWAITING_PAYMENT" || order.status === "PENDING"),
  );
  // Se já existe pedido aberto ou pago, preserva sua moeda e total originais
  const effectiveCurrency: AppCurrency =
    order && (hasOpenOrder || order.status === "PAID")
      ? (normalizeCurrency(order.currency) ?? currency)
      : (config?.currency ?? currency);

  const quoteMatches =
    quote && normalizeCurrency(quote.currency) === (config?.currency ?? currency);
  const isUpgrade = isPremium && Boolean(quote?.upgrade && quoteMatches);

  const priceLabel =
    order && (hasOpenOrder || order.status === "PAID")
      ? formatMoneyFromCents(order.amountCents, effectiveCurrency)
      : quote && quoteMatches
        ? formatMoneyFromCents(quote.amountCents, effectiveCurrency)
        : sku === "ANALYSIS"
          ? config?.analysisPriceLabel || ""
          : isPremium
            ? config?.premiumPriceLabel || ""
            : config?.chatExtensionPriceLabel || config?.reviewPriceLabel || "";

  // "de R$ 197" só antes de existir pedido (o pedido guarda o valor que vale).
  const listPriceLabel =
    sku === "ANALYSIS" && !order ? (config?.analysisListPriceLabel ?? null) : null;

  const heading =
    title ||
    (sku === "ANALYSIS"
      ? isEn
        ? "Essential color analysis"
        : "Colorimetria Essencial"
      : isPremium
        ? isUpgrade
          ? isEn
            ? "Upgrade to Premium"
            : "Upgrade para o Premium"
          : isEn
            ? "Premium color analysis"
            : "Colorimetria Premium"
        : isEn
          ? `+${CHAT_WINDOW_DAYS} days of specialist chat`
          : `+${CHAT_WINDOW_DAYS} dias de chat com consultora`);

  if (order?.status === "PAID") {
    return (
      <div className="pay-box pay-box--ok" role="status">
        <p className="pay-box__eyebrow">
          {isEn
            ? `Payment confirmed · ${effectiveCurrency}`
            : `Pagamento confirmado · ${effectiveCurrency}`}
        </p>
        <p className="pay-box__title">{heading}</p>
        <p className="pay-box__hint">
          {isRenewal
            ? isEn
              ? `All set. ${CHAT_WINDOW_DAYS} more days of specialist chat are open.`
              : `Tudo certo. Mais ${CHAT_WINDOW_DAYS} dias de chat com a consultora estão abertos.`
            : isPremium
              ? isEn
                ? `All set. You're Premium: ${PREMIUM_CHAT_DAYS} days of chat are open. Your consultant will schedule the video call with you in the chat.`
                : `Tudo certo. Você é Premium: ${PREMIUM_CHAT_DAYS} dias de chat abertos. A consultora combina a videochamada com você pelo chat.`
              : isEn
                ? `All set. Your palette is open, plus ${CHAT_WINDOW_DAYS} days of chat with your consultant.`
                : `Tudo certo. Sua cartela está aberta, com ${CHAT_WINDOW_DAYS} dias de chat com a consultora.`}
        </p>
      </div>
    );
  }

  const benefits = isRenewal
    ? isEn
      ? [
          `${CHAT_WINDOW_DAYS} more days of 1-on-1 chat with your specialist`,
          `Replies within ${CONSULTANT_RESPONSE_HOURS}h`,
          "Conversation history kept open to reread anytime",
        ]
      : [
          `Mais ${CHAT_WINDOW_DAYS} dias de chat individual com a consultora`,
          `Resposta em até ${CONSULTANT_RESPONSE_HOURS}h`,
          "Histórico da conversa salvo para reler quando quiser",
        ]
    : isPremium
      ? isEn
        ? [
            isUpgrade ? "Everything you already have, plus:" : "Everything in Essential, plus:",
            `${PREMIUM_VIDEO_CALL_MINUTES}-minute video call with your consultant`,
            `${PREMIUM_CHAT_DAYS} days of chat (replies within ${CONSULTANT_RESPONSE_HOURS}h)`,
            "Re-analysis guarantee: if your season doesn't feel right, we redo it",
          ]
        : [
            isUpgrade ? "Tudo o que você já tem, mais:" : "Tudo do Essencial, mais:",
            `Videochamada de ${PREMIUM_VIDEO_CALL_MINUTES} min com a consultora`,
            `${PREMIUM_CHAT_DAYS} dias de chat (resposta em até ${CONSULTANT_RESPONSE_HOURS}h)`,
            "Garantia de reanálise: se a estação não te convencer, refazemos",
          ]
      : isEn
        ? [
            "Your season among the 12 palettes, checked by a consultant",
            "Interactive mirror, pocket palette and outfits by occasion",
            `${CHAT_WINDOW_DAYS} days of chat with a human consultant (replies within ${CONSULTANT_RESPONSE_HOURS}h)`,
          ]
        : [
            "Sua estação entre as 12 cartelas, conferida por consultora",
            "Espelho interativo, cartela de bolso e looks por ocasião",
            `${CHAT_WINDOW_DAYS} dias de chat com consultora humana (resposta em até ${CONSULTANT_RESPONSE_HOURS}h)`,
          ];

  const isConfirmingReturn = returnNotice === "success_syncing";
  const ctaDisabled = loading || !config || !priceLabel || isConfirmingReturn;

  const ctaText = loading
    ? isEn
      ? "Opening checkout…"
      : "Abrindo o checkout…"
    : !priceLabel
      ? isEn
        ? "Loading price…"
        : "Carregando preço…"
      : returnNotice === "canceled"
        ? isEn
          ? `Try again — ${priceLabel}`
          : `Tentar novamente — ${priceLabel}`
        : hasOpenOrder
          ? isEn
            ? `Continue to payment — ${priceLabel}`
            : `Continuar pagamento — ${priceLabel}`
          : isRenewal
            ? isEn
              ? `Add ${CHAT_WINDOW_DAYS} days of chat · ${priceLabel}`
              : `Liberar +${CHAT_WINDOW_DAYS} dias de chat · ${priceLabel}`
            : isPremium
              ? isEn
                ? `${isUpgrade ? "Upgrade" : "Go Premium"} · ${priceLabel}`
                : `${isUpgrade ? "Fazer upgrade" : "Quero o Premium"} · ${priceLabel}`
              : isEn
                ? `Unlock my color analysis · ${priceLabel}`
                : `Liberar minha avaliação · ${priceLabel}`;

  return (
    <div className={`pay-box${compact ? " pay-box--compact" : ""}`}>
      <p className="pay-box__eyebrow">
        <Lock size={12} aria-hidden />
        <span>
          {isEn
            ? `One-time payment · No subscription · ${effectiveCurrency}`
            : `Pagamento único · Sem assinatura · ${effectiveCurrency}`}
        </span>
      </p>
      <h2 className="pay-box__title">{heading}</h2>
      {priceLabel ? (
        <p className="pay-box__price">
          {listPriceLabel ? (
            <s className="pay-box__price-list">
              {isEn ? `was ${listPriceLabel}` : `de ${listPriceLabel}`}
            </s>
          ) : null}
          <strong>{listPriceLabel ? (isEn ? `now ${priceLabel}` : `por ${priceLabel}`) : priceLabel}</strong>
          {listPriceLabel ? (
            <span className="pay-box__price-tag">
              {isEn ? "Launch price" : "Preço de lançamento"}
            </span>
          ) : isUpgrade ? (
            <span className="pay-box__price-tag">
              {isEn ? "You only pay the difference" : "Você paga só a diferença"}
            </span>
          ) : null}
        </p>
      ) : null}
      {!compact ? (
        <>
          <p className="pay-box__hint">
            {isRenewal
              ? isEn
                ? `One payment adds ${CHAT_WINDOW_DAYS} days of private chat with your specialist. If your chat is still open, the days are added to the end.`
                : `Um pagamento avulso soma ${CHAT_WINDOW_DAYS} dias de chat com a sua consultora. Se o chat ainda estiver aberto, os dias entram no fim do prazo atual.`
              : isPremium
                ? isEn
                  ? "For when you want to talk it through live: the consultant reviews your palette with you on video."
                  : "Para quem quer conversar ao vivo: a consultora repassa a cartela com você por vídeo."
                : isEn
                  ? `One payment unlocks your full reading, personal palette and tools, with ${CHAT_WINDOW_DAYS} days of chat with a human consultant.`
                  : `Um pagamento único libera sua avaliação completa, cartela pessoal e ferramentas, com ${CHAT_WINDOW_DAYS} dias de chat com consultora humana.`}
          </p>

          <ul className="pay-box__benefits">
            {benefits.map((item) => (
              <li key={item}>
                <Check size={14} aria-hidden />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {returnNotice === "canceled" ? (
        <div className="pay-box__notice pay-box__notice--warn" role="status">
          {isEn
            ? "Payment wasn’t completed. No charge was made. You can try again whenever you wish."
            : "Pagamento não concluído. Nenhuma cobrança foi feita. Você pode tentar de novo quando quiser."}
        </div>
      ) : null}

      {isConfirmingReturn ? (
        <div className="pay-box__notice pay-box__notice--info" role="status">
          {isRenewal
            ? isEn
              ? `Confirming your payment. When it clears, ${CHAT_WINDOW_DAYS} more days of chat open.`
              : `Confirmando o pagamento. Quando a confirmação chegar, mais ${CHAT_WINDOW_DAYS} dias de chat abrem.`
            : isEn
              ? "Confirming your payment. When it clears, your palette opens."
              : "Confirmando o pagamento. Quando a confirmação chegar, sua cartela abre."}
        </div>
      ) : null}

      <div className="pay-box__actions">
        <button
          type="button"
          className="btn btn-primary min-h-[44px]"
          disabled={ctaDisabled}
          onClick={() => void startCheckout()}
        >
          <span>{ctaText}</span>
          <ExternalLink size={15} aria-hidden />
        </button>

        {hasOpenOrder && order ? (
          <button
            type="button"
            className="btn btn-ghost min-h-[44px]"
            disabled={syncing}
            onClick={() => void pollPaid(order.id)}
          >
            <RefreshCw size={14} aria-hidden />
            <span>
              {syncing
                ? isEn
                  ? "Checking…"
                  : "Verificando…"
                : isEn
                  ? "I've paid — check"
                  : "Já paguei — verificar"}
            </span>
          </button>
        ) : null}
      </div>

      <p className="pay-box__methods">
        {effectiveCurrency === "BRL"
          ? isEn
            ? "Card, Pix or Link · Encrypted checkout by Stripe (BRL)."
            : "Cartão, Pix ou Link · Checkout criptografado pela Stripe."
          : isEn
            ? "Card or Link · Encrypted checkout by Stripe (USD)."
            : "Cartão ou Link · Checkout criptografado pela Stripe (USD)."}
      </p>

      {hasOpenOrder ? (
        <p className="pay-box__status">
          {effectiveCurrency === "BRL"
            ? isEn
              ? "Waiting for payment confirmation. This screen updates automatically in a few seconds."
              : "Aguardando a confirmação do pagamento. Se você já pagou no Pix ou no cartão, esta tela atualiza em alguns segundos."
            : isEn
              ? "Waiting for payment confirmation. If you already paid, this screen updates in a few seconds."
              : "Aguardando a confirmação do pagamento. Se você já pagou, esta tela atualiza em alguns segundos."}
        </p>
      ) : null}

      {error ? (
        <p className="pay-box__error" role="alert">
          {error}
        </p>
      ) : null}

      <p className="pay-box__legal">
        {effectiveCurrency === "BRL"
          ? isEn
            ? "Billed in Brazilian reais (BRL). In Brazil, online purchases carry a 7-day statutory withdrawal period (CDC, art. 49). The chat days count from payment confirmation."
            : "No Brasil, você tem 7 dias corridos após a compra para pedir cancelamento e reembolso integral (CDC, art. 49). Esse prazo é da compra. Os dias de chat contam a partir da confirmação do pagamento."
          : isEn
            ? "Prices in US dollars (USD). The chat days are your time with a specialist. Any refund period is the one shown at checkout."
            : "Valores convertidos para dólares americanos (USD). Os dias de chat são o período com sua consultora."}
      </p>
    </div>
  );
}
