"use client";

import { useRef, useState } from "react";
import type { AppLocale } from "@/lib/i18n/locale";

type Props = {
  analysisId: string;
  label: string;
  locale: AppLocale;
};

/**
 * Abre o checkout da cartela (SKU ANALYSIS) sem passar pela prévia.
 * O preço continua só no servidor.
 */
export function UnlockCheckoutButton({ analysisId, label, locale }: Props) {
  const isEn = locale === "en";
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  async function start() {
    if (started.current) return;
    started.current = true;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sku: "ANALYSIS",
          analysisId,
          locale,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        url?: string | null;
        order?: {
          status?: string;
          checkoutUrl?: string | null;
          invoiceUrl?: string | null;
        };
      };

      if (!res.ok) {
        setError(
          data.error ||
            (isEn
              ? "We couldn't open checkout. Please try again."
              : "Não foi possível abrir o pagamento. Tente de novo."),
        );
        started.current = false;
        setLoading(false);
        return;
      }

      if (data.order?.status === "PAID") {
        window.location.assign(`/analyses/${analysisId}`);
        return;
      }

      const target =
        data.url || data.order?.checkoutUrl || data.order?.invoiceUrl;
      if (!target) {
        setError(
          isEn
            ? "We couldn't open checkout. Please try again."
            : "Não foi possível abrir a página de pagamento. Tente novamente.",
        );
        started.current = false;
        setLoading(false);
        return;
      }

      window.location.assign(target);
    } catch {
      setError(
        isEn
          ? "Connection error. Please try again."
          : "Falha de conexão. Tente novamente.",
      );
      started.current = false;
      setLoading(false);
    }
  }

  return (
    <div className="dash-leituras__pay">
      <button
        type="button"
        className="dash-leituras__badge dash-leituras__badge--cta"
        onClick={() => void start()}
        disabled={loading}
      >
        {loading ? (isEn ? "Opening…" : "Abrindo…") : label}
      </button>
      {error ? (
        <p className="dash-leituras__pay-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
