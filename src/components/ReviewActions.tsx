"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/components/i18n/I18nProvider";
import {
  PaymentCheckout,
  type PaymentOrderView,
} from "@/components/payments/PaymentCheckout";
import { Textarea } from "@/components/ui/textarea";

type Season = { id: string; namePt: string };

export function RequestReviewButton({ analysisId }: { analysisId: string }) {
  const router = useRouter();
  const { isEn } = useI18n();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paymentsOn, setPaymentsOn] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [paidOrderId, setPaidOrderId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/payments/config")
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        const enabled = Boolean(d.enabled);
        setPaymentsOn(enabled);
        if (enabled && typeof window !== "undefined") {
          const params = new URLSearchParams(window.location.search);
          const paymentStatus = params.get("payment_status");
          if (
            (paymentStatus === "success" || paymentStatus === "canceled") &&
            params.get("order_id")
          ) {
            setShowCheckout(true);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setPaymentsOn(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const submitReview = useCallback(
    async (orderId: string | null) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/analyses/${analysisId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "request_review",
            paymentOrderId: orderId,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (data.code === "PAYMENT_REQUIRED") {
            setShowCheckout(true);
            setPaidOrderId(null);
          }
          setError(
            data.error ||
              (isEn
                ? "We couldn't request the consultation right now."
                : "Não foi possível solicitar a consultoria individual."),
          );
          return;
        }
        setShowCheckout(false);
        router.refresh();
      } catch {
        setError(
          isEn
            ? "Connection error. Please try again."
            : "Falha de conexão. Tente novamente.",
        );
      } finally {
        setLoading(false);
      }
    },
    [analysisId, isEn, router],
  );

  const onReviewPaid = useCallback(
    (order: PaymentOrderView) => {
      setPaidOrderId(order.id);
      void submitReview(order.id);
    },
    [submitReview],
  );

  async function request() {
    if (paymentsOn && !paidOrderId) {
      setShowCheckout(true);
      return;
    }
    await submitReview(paidOrderId);
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        className="btn btn-ghost"
        onClick={() => void request()}
        disabled={loading}
      >
        {loading
          ? isEn
            ? "Requesting…"
            : "Solicitando…"
          : paymentsOn && !paidOrderId
            ? isEn
              ? "Add 3 more days of chat"
              : "Liberar mais 3 dias de chat"
            : isEn
              ? "Talk with a specialist"
              : "Solicitar acompanhamento individual"}
      </button>
      {error ? (
        <p className="text-sm text-[var(--destructive)]">{error}</p>
      ) : null}
      {showCheckout && paymentsOn ? (
        <PaymentCheckout
          sku="CHAT_EXTENSION"
          analysisId={analysisId}
          onPaid={onReviewPaid}
        />
      ) : null}
    </div>
  );
}

export function ConsultantReviewForm({
  analysisId,
  seasons,
  currentSeasonId,
}: {
  analysisId: string;
  seasons: Season[];
  currentSeasonId?: string | null;
}) {
  const router = useRouter();
  const [seasonId, setSeasonId] = useState(
    currentSeasonId || seasons[0]?.id || "",
  );
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function submit() {
    setLoading(true);
    setMsg(null);
    const res = await fetch("/api/consultant/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        analysisId,
        overrideSeasonId: seasonId,
        notes,
        approved: true,
      }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setMsg(data.error || "Não foi possível salvar a revisão.");
      return;
    }
    setMsg("Relatório aprovado.");
    router.push("/consultant");
    router.refresh();
  }

  return (
    <div className="card space-y-3 border-[var(--accent)]">
      <h2 className="font-display text-xl">Validação da consultora</h2>
      <select
        className="input"
        value={seasonId}
        onChange={(e) => setSeasonId(e.target.value)}
      >
        {seasons.map((s) => (
          <option key={s.id} value={s.id}>
            {s.namePt}
          </option>
        ))}
      </select>
      <Textarea
        className="min-h-24 bg-[#fffdf9]"
        placeholder="Notas para a usuária"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      <button
        type="button"
        className="btn btn-primary"
        onClick={submit}
        disabled={loading}
      >
        {loading ? "Salvando…" : "Aprovar com esta estação"}
      </button>
      {msg && <p className="text-sm text-[var(--ok)]">{msg}</p>}
    </div>
  );
}
