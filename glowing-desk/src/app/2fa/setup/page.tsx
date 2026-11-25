"use client";

import { FormEvent, useEffect, useState } from "react";
import { Check, Copy, ShieldAlert } from "lucide-react";

type SetupData = {
  accountName: string;
  manualKey: string;
  qrDataUrl: string;
};

export default function TwoFactorSetupPage() {
  const [setup, setSetup] = useState<SetupData | null>(null);
  const [code, setCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/2fa/setup");
        if (res.status === 401) {
          window.location.assign("/login");
          return;
        }
        if (res.status === 409) {
          window.location.assign("/2fa/verify");
          return;
        }
        const data = (await res.json()) as SetupData & { error?: string };
        if (!res.ok) {
          if (!cancelled) {
            setError(data.error || "Não foi possível carregar o QR Code.");
          }
          return;
        }
        if (!cancelled) setSetup(data);
      } catch {
        if (!cancelled) setError("Falha de conexão ao preparar o 2FA.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const clean = code.replace(/\D/g, "");
    if (clean.length !== 6) {
      setError("Digite os 6 dígitos exibidos no aplicativo autenticador.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/2fa/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: clean }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        backupCodes?: string[];
      };
      if (!res.ok) {
        setError(data.error || "Código inválido.");
        return;
      }
      setBackupCodes(data.backupCodes ?? []);
    } catch {
      setError("Falha de conexão. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  async function copyBackups() {
    if (!backupCodes) return;
    try {
      await navigator.clipboard.writeText(backupCodes.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Não foi possível copiar automaticamente. Anote os códigos.");
    }
  }

  if (backupCodes) {
    return (
      <main className="desk-auth">
        <div className="desk-auth__card desk-auth__card--wide">
          <p className="desk-auth__eyebrow">
            <ShieldAlert size={13} aria-hidden />
            <span>2FA ativado · Guarde seus códigos</span>
          </p>
          <h1 className="desk-auth__title font-display">
            Códigos de recuperação
          </h1>
          <p className="desk-auth__lead">
            Estes 8 códigos de uso único são exibidos <strong>uma única vez</strong>.
            Guarde-os em local seguro caso perca acesso ao seu aplicativo
            autenticador.
          </p>

          <div className="desk-auth__backups" role="list">
            {backupCodes.map((c) => (
              <span key={c} role="listitem">
                {c}
              </span>
            ))}
          </div>

          <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
            <button
              type="button"
              className="p2-btn p2-btn--secondary"
              onClick={() => void copyBackups()}
            >
              {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
              <span>{copied ? "Códigos copiados" : "Copiar códigos"}</span>
            </button>
            <button
              type="button"
              className="p2-btn p2-btn--primary"
              onClick={() => window.location.assign("/")}
            >
              Já guardei — abrir painel
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="desk-auth">
      <form
        className="desk-auth__card desk-auth__card--wide"
        onSubmit={onSubmit}
        noValidate
      >
        <p className="desk-auth__eyebrow">
          <ShieldAlert size={13} aria-hidden />
          <span>Configuração obrigatória de segurança</span>
        </p>
        <h1 className="desk-auth__title font-display">
          Ative o autenticador (2FA)
        </h1>
        <p className="desk-auth__lead">
          Escaneie o QR Code abaixo no Google Authenticator, Authy ou 1Password
          e digite o código de 6 dígitos gerado para liberar seu acesso ao
          painel.
        </p>

        {loading ? (
          <p className="desk-auth__lead">Preparando QR Code…</p>
        ) : setup ? (
          <div className="desk-auth__qr-wrap">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={setup.qrDataUrl}
              alt="QR Code para configurar 2FA no aplicativo autenticador"
              width={216}
              height={216}
            />
            <p className="desk-auth__manual">Chave manual: {setup.manualKey}</p>
          </div>
        ) : null}

        <label className="desk-auth__field">
          <span>Código de 6 dígitos</span>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) =>
              setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
            }
            placeholder="000000"
            className="desk-auth__input desk-auth__input--otp"
          />
        </label>

        {error ? (
          <p className="desk-auth__error" role="alert">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          className="p2-btn p2-btn--primary"
          disabled={submitting || loading || code.length !== 6}
        >
          {submitting ? "Ativando…" : "Confirmar e ativar 2FA"}
        </button>
      </form>
    </main>
  );
}
