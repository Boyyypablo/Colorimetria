"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ExternalLink, Lock, RefreshCw } from "lucide-react";

export type PaymentOrderView = {
  id: string;
  sku: "ANALYSIS" | "REVIEW";
  provider?: string;
  amountCents: number;
  currency: string;
  status: string;
  billingType: string | null;
  checkoutUrl?: string | null;
  invoiceUrl: string | null;
  stripeSessionId?: string | null;
  pixQrCode: string | null;
  pixCopyPaste: string | null;
  analysisId: string | null;
  paidAt: string | null;
  expiresAt: string | null;
  createdAt: string;
};

type Config = {
  enabled: boolean;
  provider?: "stripe" | "asaas";
  analysisPriceCents: number;
  reviewPriceCents: number;
  analysisPriceLabel: string;
  reviewPriceLabel: string;
};

type Props = {
  sku: "ANALYSIS" | "REVIEW";
  analysisId?: string;
  title?: string;
  onPaid: (order: PaymentOrderView) => void;
};

function formatCents(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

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

const BENEFITS_BY_SKU: Record<"ANALYSIS" | "REVIEW", string[]> = {
  ANALYSIS: [
    "Sua estação pessoal entre as 12 cartelas de colorimetria",
    "Cores para usar, cores para evitar e guia prático de roupas e maquiagem",
    "7 dias de atendimento particular com consultora especialista",
  ],
  REVIEW: [
    "Atendimento individual dedicado com consultora especialista",
    "Ajustes personalizados na sua cartela e orientação para dúvidas do dia a dia",
    "Conversa particular liberada sem limite de prazo",
  ],
};

export function PaymentCheckout({ sku, analysisId, title, onPaid }: Props) {
  const [config, setConfig] = useState<Config | null>(null);
  const [order, setOrder] = useState<PaymentOrderView | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [returnNotice, setReturnNotice] = useState<
    "success_syncing" | "canceled" | null
  >(null);

  const onPaidCalledRef = useRef<string | null>(null);

  const notifyPaidOnce = useCallback(
    (paidOrder: PaymentOrderView) => {
      if (onPaidCalledRef.current === paidOrder.id) return;
      onPaidCalledRef.current = paidOrder.id;
      cleanCheckoutQueryParams();
      onPaid(paidOrder);
    },
    [onPaid],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch("/api/payments/config");
      const data = (await res.json()) as Config;
      if (!cancelled) setConfig(data);
    })().catch(() => {
      if (!cancelled) {
        setConfig({
          enabled: false,
          provider: "stripe",
          analysisPriceCents: 6700,
          reviewPriceCents: 12900,
          analysisPriceLabel: "R$ 67,00",
          reviewPriceLabel: "R$ 129,00",
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const pollPaid = useCallback(
    async (orderId: string, silent = false) => {
      if (!silent) setSyncing(true);
      setError(null);
      try {
        const res = await fetch(`/api/payments/${orderId}?sync=1`);
        const data = await res.json();
        if (!res.ok) {
          if (!silent) {
            setError(data.error || "Não foi possível verificar o pagamento.");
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
          setError("Falha de conexão ao verificar pagamento.");
        }
        return null;
      } finally {
        if (!silent) setSyncing(false);
      }
    },
    [notifyPaidOnce],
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
      const res = await fetch(`/api/payments?${qs}`);
      const data = await res.json();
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
    if (order.status !== "AWAITING_PAYMENT" && order.status !== "PENDING") return;
    const t = setInterval(() => {
      void pollPaid(order.id, true);
    }, 4000);
    return () => clearInterval(t);
  }, [order, pollPaid]);

  async function startCheckout() {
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
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível iniciar o pagamento seguro.");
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

      setError("Não foi possível abrir a página de pagamento. Tente novamente.");
    } catch {
      setError("Falha de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  if (config && !config.enabled) {
    return null;
  }

  const priceLabel =
    sku === "ANALYSIS"
      ? config?.analysisPriceLabel || formatCents(6700)
      : config?.reviewPriceLabel || formatCents(12900);

  const heading =
    title ||
    (sku === "ANALYSIS"
      ? `Análise de Colorimetria Pessoal — ${priceLabel}`
      : `Consultoria individual — ${priceLabel}`);

  if (order?.status === "PAID") {
    return (
      <div className="pay-box pay-box--ok" role="status">
        <p className="pay-box__eyebrow">Pagamento confirmado</p>
        <p className="pay-box__title">{heading}</p>
        <p className="pay-box__hint">
          Tudo certo! Seu acesso já foi liberado e está pronto para uso.
        </p>
      </div>
    );
  }

  const isPendingReturn =
    returnNotice === "success_syncing" ||
    (order &&
      (order.status === "AWAITING_PAYMENT" || order.status === "PENDING"));
  const benefits = BENEFITS_BY_SKU[sku];

  return (
    <div className="pay-box">
      <p className="pay-box__eyebrow">
        <Lock size={12} aria-hidden />
        <span>Pagamento seguro · Stripe</span>
      </p>
      <h2 className="pay-box__title">{heading}</h2>
      <p className="pay-box__hint">
        {sku === "ANALYSIS"
          ? "Pagamento único com liberação imediata da sua cartela completa e 7 dias de atendimento particular com a consultora."
          : "Pagamento único para continuar seu acompanhamento individual com a consultora especialista."}
      </p>

      <ul className="pay-box__benefits">
        {benefits.map((item) => (
          <li key={item}>
            <Check size={14} aria-hidden />
            <span>{item}</span>
          </li>
        ))}
      </ul>

      {returnNotice === "canceled" ? (
        <div className="pay-box__notice pay-box__notice--warn" role="status">
          Pagamento não concluído. Nenhuma cobrança foi feita — você pode tentar
          novamente quando quiser.
        </div>
      ) : null}

      {returnNotice === "success_syncing" ? (
        <div className="pay-box__notice pay-box__notice--info" role="status">
          Confirmando seu pagamento junto à Stripe… Assim que aprovar, seu
          acesso abre automaticamente.
        </div>
      ) : null}

      <div className="pay-box__actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={loading}
          onClick={() => void startCheckout()}
        >
          <span>
            {loading
              ? "Abrindo checkout seguro…"
              : returnNotice === "canceled"
                ? `Tentar novamente — ${priceLabel}`
                : isPendingReturn
                  ? `Continuar pagamento — ${priceLabel}`
                  : `Pagar ${priceLabel}`}
          </span>
          <ExternalLink size={15} aria-hidden />
        </button>

        {order &&
        (order.status === "AWAITING_PAYMENT" || order.status === "PENDING") ? (
          <button
            type="button"
            className="btn btn-ghost"
            disabled={syncing}
            onClick={() => void pollPaid(order.id)}
          >
            <RefreshCw size={14} aria-hidden />
            <span>{syncing ? "Verificando…" : "Já paguei — verificar"}</span>
          </button>
        ) : null}
      </div>

      <p className="pay-box__methods">
        Cartão de crédito, Pix e Link · Checkout oficial criptografado pela
        Stripe.
      </p>

      {order &&
      (order.status === "AWAITING_PAYMENT" || order.status === "PENDING") ? (
        <p className="pay-box__status">
          Aguardando confirmação do pagamento. Se você já concluiu via Pix ou
          cartão, atualizamos automaticamente a cada poucos segundos.
        </p>
      ) : null}

      {error ? (
        <p className="pay-box__error" role="alert">
          {error}
        </p>
      ) : null}

      <p className="pay-box__legal">
        Garantia de 7 dias (CDC Art. 49): você tem até 7 dias corridos após a
        compra para solicitar cancelamento e reembolso integral.
      </p>
    </div>
  );
}
