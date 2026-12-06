"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

/** Falha ao montar uma tela: mantém o menu e oferece tentar de novo. */
export default function PainelError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest =
    error && typeof error === "object" && "digest" in error
      ? String((error as { digest?: unknown }).digest ?? "")
      : "";

  return (
    <main id="conteudo" tabIndex={-1} className="desk-main">
      <div className="shell desk-error" role="alert">
        <AlertTriangle size={22} aria-hidden />
        <h1 className="font-display desk-error__title">Não foi possível abrir esta tela</h1>
        <p className="desk-error__text">
          Pode ser uma instabilidade de conexão. Tente de novo em instantes.
          {digest ? <span className="desk-error__code"> Código: {digest}</span> : null}
        </p>
        <button type="button" className="p2-btn p2-btn--primary" onClick={() => retry()}>
          <RefreshCw size={15} aria-hidden />
          <span>Tentar de novo</span>
        </button>
      </div>
    </main>
  );
}
