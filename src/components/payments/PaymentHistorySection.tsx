import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import {
  formatMoneyFromCents,
  normalizeCurrency,
  type AppCurrency,
  type AppLocale,
} from "@/lib/i18n/locale";

export type PaymentHistoryItem = {
  id: string;
  sku: "ANALYSIS" | "CHAT_EXTENSION" | "REVIEW";
  amountCents: number;
  currency?: string;
  status: string;
  billingType: string | null;
  invoiceUrl: string | null;
  analysisId: string | null;
  paidAt: string | null;
  createdAt: string;
  canResume: boolean;
};

function statusBadge(status: string, isEn: boolean): { label: string; tone: string } {
  const map: Record<string, { pt: string; en: string; tone: string }> = {
    PAID: { pt: "Pago", en: "Paid", tone: "ok" },
    AWAITING_PAYMENT: {
      pt: "Aguardando pagamento",
      en: "Awaiting payment",
      tone: "pending",
    },
    PENDING: { pt: "Em processamento", en: "Processing", tone: "pending" },
    EXPIRED: { pt: "Expirado", en: "Expired", tone: "muted" },
    CANCELLED: { pt: "Cancelado", en: "Canceled", tone: "muted" },
    REFUNDED: { pt: "Reembolsado", en: "Refunded", tone: "muted" },
  };
  const found = map[status];
  if (!found) return { label: status, tone: "muted" };
  return { label: isEn ? found.en : found.pt, tone: found.tone };
}

function billingLabel(
  billingType: string | null,
  currency: AppCurrency,
  isEn: boolean,
): string {
  if (!billingType) return "";
  if (billingType === "STRIPE_CHECKOUT") {
    if (currency === "USD") {
      return isEn ? "Card or Link (Stripe)" : "Cartão ou Link (Stripe)";
    }
    return isEn ? "Card, Pix or Link (Stripe)" : "Cartão, Pix ou Link (Stripe)";
  }
  if (billingType === "PIX") return "Pix";
  if (billingType === "CREDIT_CARD") return isEn ? "Card" : "Cartão";
  if (billingType === "UNDEFINED") return isEn ? "Pix or card" : "Pix ou cartão";
  return billingType;
}

function skuTitle(sku: PaymentHistoryItem["sku"], isEn: boolean): string {
  if (sku === "ANALYSIS") {
    return isEn ? "Full color reading & palette" : "Avaliação completa e cartela";
  }
  if (sku === "CHAT_EXTENSION") {
    return isEn ? "3 days of specialist chat" : "3 dias de chat com consultora";
  }
  return isEn ? "1-on-1 Color Consultation" : "Consultoria individual";
}

export function PaymentHistorySection({
  orders,
  paymentsOn,
  locale = "pt",
  embedded = false,
}: {
  orders: PaymentHistoryItem[];
  paymentsOn: boolean;
  locale?: AppLocale;
  embedded?: boolean;
}) {
  const isEn = locale === "en";
  const dateLocale = isEn ? "en-US" : "pt-BR";

  return (
    <div
      className={
        embedded
          ? "space-y-5"
          : "card mx-auto w-full max-w-lg space-y-4"
      }
    >
      {!embedded ? (
        <div>
          <p className="text-xs uppercase tracking-[0.12em] text-[var(--muted)]">
            {isEn ? "Billing & receipts" : "Cobranças e recibos"}
          </p>
          <h2 className="font-display text-2xl">
            {isEn ? "My payments" : "Meus pagamentos"}
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {isEn
              ? "Track your Stripe payments, resume open checkouts, or open your unlocked palette."
              : "Acompanhe o status dos seus pagamentos via Stripe (cartão, Pix e Link), retome cobranças pendentes ou acesse sua cartela liberada."}
          </p>
        </div>
      ) : null}

      <div className="pay-history__no-sub" role="status">
        <ShieldCheck size={16} aria-hidden />
        <div>
          <strong>
            {isEn
              ? "No active subscriptions"
              : "Nenhuma assinatura ativa"}
          </strong>
          <p>
            {isEn
              ? "Glowing only uses one-time payments. Nothing renews automatically on your card."
              : "O Glowing trabalha apenas com pagamentos únicos. Nada é renovado automaticamente no seu cartão."}
          </p>
        </div>
      </div>

      {!paymentsOn ? (
        <p className="pay-beta-note">
          {isEn
            ? "Beta access, with no charge. In this phase, the reading and the chat open without payment."
            : "Acesso beta sem cobrança. Nesta fase, a avaliação e o chat abrem sem pagamento."}
        </p>
      ) : null}

      {orders.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">
          {isEn ? "No payments recorded yet." : "Nenhum pagamento registrado ainda."}
        </p>
      ) : (
        <ul className="pay-history">
          {orders.map((order) => {
            const st = statusBadge(order.status, isEn);
            const cur = normalizeCurrency(order.currency) ?? "BRL";
            const method = billingLabel(order.billingType, cur, isEn);

            return (
              <li key={order.id} className="pay-history__item">
                <div className="pay-history__head">
                  <div>
                    <p className="pay-history__title">
                      {skuTitle(order.sku, isEn)}
                    </p>
                    <p className="pay-history__meta">
                      {formatMoneyFromCents(order.amountCents, cur)}
                      {method ? ` · ${method}` : ""}
                      {" · "}
                      {new Date(order.paidAt || order.createdAt).toLocaleDateString(
                        dateLocale,
                      )}
                    </p>
                  </div>
                  <span
                    className={`pay-history__badge pay-history__badge--${st.tone}`}
                  >
                    {st.label}
                  </span>
                </div>

                <div className="pay-history__actions">
                  {order.canResume && order.invoiceUrl ? (
                    <a
                      href={order.invoiceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-primary"
                    >
                      {isEn ? "Resume payment" : "Retomar pagamento"}
                    </a>
                  ) : null}
                  {order.analysisId ? (
                    <Link
                      href={`/analyses/${order.analysisId}`}
                      className="btn btn-ghost"
                    >
                      {order.status === "PAID"
                        ? isEn
                          ? "Open palette"
                          : "Abrir cartela"
                        : isEn
                          ? "View reading"
                          : "Ver leitura"}
                    </Link>
                  ) : order.sku === "ANALYSIS" && order.status === "PAID" ? (
                    <Link
                      href={`/analyze?orderId=${order.id}`}
                      className="btn btn-primary"
                    >
                      {isEn ? "Use credit in analysis" : "Usar crédito na análise"}
                    </Link>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="pay-box__legal">
        {isEn
          ? "Prices in US dollars or Brazilian reais according to the market used at checkout. Any refund period follows the terms shown at checkout."
          : "No Brasil, você tem 7 dias corridos após a compra para pedir cancelamento e reembolso integral (CDC, art. 49). Esse prazo é da compra. O chat com a consultora dura 72 horas por liberação."}
      </p>
    </div>
  );
}
