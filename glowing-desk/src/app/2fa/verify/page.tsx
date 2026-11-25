"use client";

import { FormEvent, useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";

export default function TwoFactorVerifyPage() {
  const [mode, setMode] = useState<"totp" | "backup">("totp");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/2fa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, code: code.trim() }),
      });

      if (res.status === 401) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (data.error?.toLowerCase().includes("sessão expirada")) {
          window.location.assign("/login");
          return;
        }
        setError(data.error || "Código inválido.");
        return;
      }

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        nextPath?: string;
      };
      if (!res.ok) {
        setError(data.error || "Não foi possível validar o código.");
        return;
      }

      window.location.assign(data.nextPath || "/");
    } catch {
      setError("Falha de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="desk-auth">
      <form className="desk-auth__card" onSubmit={onSubmit} noValidate>
        <p className="desk-auth__eyebrow">
          <ShieldCheck size={13} aria-hidden />
          <span>Verificação em duas etapas</span>
        </p>
        <h1 className="desk-auth__title font-display">
          {mode === "totp"
            ? "Digite o código do autenticador"
            : "Usar código de recuperação"}
        </h1>
        <p className="desk-auth__lead">
          {mode === "totp"
            ? "Abra o Google Authenticator ou Authy e informe o código de 6 dígitos."
            : "Informe um dos 8 códigos de recuperação de uso único (formato XXXX-XXXX)."}
        </p>

        <label className="desk-auth__field">
          <span>
            {mode === "totp" ? "Código de 6 dígitos" : "Código de recuperação"}
          </span>
          <input
            type="text"
            inputMode={mode === "totp" ? "numeric" : "text"}
            autoComplete="one-time-code"
            autoFocus
            maxLength={mode === "totp" ? 6 : 16}
            value={code}
            onChange={(e) =>
              setCode(
                mode === "totp"
                  ? e.target.value.replace(/\D/g, "").slice(0, 6)
                  : e.target.value.toUpperCase(),
              )
            }
            placeholder={mode === "totp" ? "000000" : "ABCD-EFGH"}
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
          disabled={
            loading ||
            (mode === "totp" ? code.length !== 6 : code.trim().length < 8)
          }
        >
          {loading ? "Validando…" : "Entrar no painel"}
        </button>

        <button
          type="button"
          className="p2-btn p2-btn--ghost p2-btn--sm"
          onClick={() => {
            setMode((m) => (m === "totp" ? "backup" : "totp"));
            setCode("");
            setError(null);
          }}
        >
          <KeyRound size={14} aria-hidden />
          <span>
            {mode === "totp"
              ? "Perdi o aparelho — usar código de recuperação"
              : "Voltar para código do autenticador"}
          </span>
        </button>
      </form>
    </main>
  );
}
