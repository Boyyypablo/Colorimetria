"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";

/**
 * Falha ao montar uma tela (error.tsx). `retry` (Next 16.3+) busca de novo e
 * re-renderiza só este trecho. Em produção a mensagem do servidor não vem para o
 * navegador; mostramos só o código (`digest`) para cruzar com os logs.
 */
export function RouteError({
  error,
  retry,
  backHref,
}: {
  error: unknown;
  retry: () => void;
  backHref?: string;
}) {
  const { isEn } = useI18n();

  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest =
    error && typeof error === "object" && "digest" in error
      ? String((error as { digest?: unknown }).digest ?? "")
      : "";

  return (
    <main className="route-error">
      <div className="shell route-error__box" role="alert">
        <AlertTriangle size={22} aria-hidden className="route-error__icon" />
        <h1 className="font-display route-error__title">
          {isEn ? "We couldn't open this page" : "Não foi possível abrir esta tela"}
        </h1>
        <p className="route-error__text">
          {isEn
            ? "It may be a brief connection issue. Please try again in a moment."
            : "Pode ser uma instabilidade de conexão. Tente de novo em instantes."}
          {digest ? (
            <span className="route-error__code">
              {" "}
              {isEn ? "Code" : "Código"}: {digest}
            </span>
          ) : null}
        </p>
        <div className="route-error__actions">
          <button
            type="button"
            className="p2-btn p2-btn--primary"
            onClick={() => retry()}
          >
            <RefreshCw size={15} aria-hidden />
            <span>{isEn ? "Try again" : "Tentar de novo"}</span>
          </button>
          {backHref ? (
            <Link href={backHref} className="p2-btn p2-btn--secondary">
              {isEn ? "Back to my palettes" : "Voltar às minhas cartelas"}
            </Link>
          ) : null}
        </div>
      </div>
    </main>
  );
}
