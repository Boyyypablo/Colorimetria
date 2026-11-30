"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { SignatureButton } from "@/components/v3/SignatureButton";
import { V3AuthShell } from "@/components/v3/V3AuthShell";

type Step = "email" | "code" | "done";

export function ForgotPasswordForm() {
  const { isEn, locale } = useI18n();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function requestCode(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/auth/password/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), locale }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        setError(data.error || (isEn ? "Could not send the code." : "Não foi possível enviar o código."));
        return;
      }
      setNotice(data.message ?? null);
      setStep("code");
    } catch {
      setError(isEn ? "Connection error. Please try again." : "Falha de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  async function confirmReset(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          code: code.trim(),
          password,
          locale,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(
          data.error ||
            (isEn ? "Could not update the password." : "Não foi possível atualizar a senha."),
        );
        return;
      }
      setStep("done");
    } catch {
      setError(isEn ? "Connection error. Please try again." : "Falha de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <V3AuthShell
      title={isEn ? "Reset password" : "Redefinir senha"}
      subtitle={
        step === "done"
          ? isEn
            ? "Your password was updated. Sign in with the new one."
            : "Senha atualizada. Entre com a nova senha."
          : isEn
            ? "Enter your email and we will send a 6-digit code."
            : "Informe seu e-mail e enviamos um código de 6 dígitos."
      }
      switchHref="/login"
      switchLabel={isEn ? "Log in" : "Entrar"}
      backdrop="/auth/login-waves.png"
    >
      {step === "done" ? (
        <div className="v3-auth-submit-row">
          <SignatureButton href="/login">{isEn ? "Log in" : "Entrar"}</SignatureButton>
        </div>
      ) : step === "email" ? (
        <form className="flex flex-col gap-5" onSubmit={requestCode} noValidate>
          <div className="v3-field">
            <label htmlFor="reset-email" className="v3-field__label">
              {isEn ? "Email" : "E-mail"}
            </label>
            <div className="v3-pill-input">
              <span className="v3-pill-input__icon" aria-hidden="true">
                @
              </span>
              <input
                id="reset-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={isEn ? "you@email.com" : "voce@email.com"}
                className="v3-pill-input__control"
              />
            </div>
          </div>
          {error ? (
            <p className="v3-field__error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="v3-auth-submit-row">
            <SignatureButton type="submit" disabled={loading} reserveLabel={isEn ? "Sending…" : "Enviando…"}>
              {loading ? (isEn ? "Sending…" : "Enviando…") : isEn ? "Send code" : "Enviar código"}
            </SignatureButton>
          </div>
          <p className="v3-auth-footnote">
            {isEn ? "Remembered it? " : "Lembrou a senha? "}
            <Link href="/login">{isEn ? "Log in" : "Entrar"}</Link>
          </p>
        </form>
      ) : (
        <form className="flex flex-col gap-5" onSubmit={confirmReset} noValidate>
          {notice ? <p className="v3-field__hint">{notice}</p> : null}
          <div className="v3-field">
            <label htmlFor="reset-code" className="v3-field__label">
              {isEn ? "Code" : "Código"}
            </label>
            <div className="v3-pill-input">
              <input
                id="reset-code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                pattern="\d{6}"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                className="v3-pill-input__control"
              />
            </div>
          </div>
          <div className="v3-field">
            <label htmlFor="reset-password" className="v3-field__label">
              {isEn ? "New password" : "Nova senha"}
            </label>
            <div className="v3-pill-input">
              <input
                id="reset-password"
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="v3-pill-input__control"
              />
            </div>
            <p className="v3-field__hint">
              {isEn ? "At least 8 characters." : "No mínimo 8 caracteres."}
            </p>
          </div>
          {error ? (
            <p className="v3-field__error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="v3-auth-submit-row">
            <SignatureButton
              type="submit"
              disabled={loading}
              reserveLabel={isEn ? "Saving…" : "Salvando…"}
            >
              {loading
                ? isEn
                  ? "Saving…"
                  : "Salvando…"
                : isEn
                  ? "Save password"
                  : "Salvar senha"}
            </SignatureButton>
          </div>
          <p className="v3-auth-footnote">
            <button
              type="button"
              className="v3-auth-textbtn"
              onClick={() => {
                setStep("email");
                setError(null);
              }}
            >
              {isEn ? "Use another email" : "Usar outro e-mail"}
            </button>
            <span aria-hidden="true"> · </span>
            <Link href="/login">{isEn ? "Log in" : "Entrar"}</Link>
          </p>
        </form>
      )}
    </V3AuthShell>
  );
}
