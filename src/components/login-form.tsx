"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { FormEvent, useRef, useState } from "react";
import { sanitizeCallbackUrl } from "@/lib/auth/callback-url";
import { useI18n } from "@/components/i18n/I18nProvider";
import { SignatureButton } from "@/components/v3/SignatureButton";
import { V3AuthShell } from "@/components/v3/V3AuthShell";

function LockIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect
        x="3.2"
        y="7.2"
        width="9.6"
        height="6.8"
        rx="1.8"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M5.4 7.2V5.2C5.4 3.76 6.56 2.6 8 2.6C9.44 2.6 10.6 3.76 10.6 5.2V7.2"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function LoginForm() {
  const searchParams = useSearchParams();
  const { isEn } = useI18n();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorCode, setErrorCode] = useState<
    null | "invalid" | "connection"
  >(null);
  const [loading, setLoading] = useState(false);

  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);

  const errorMessage =
    errorCode === "invalid"
      ? isEn
        ? "Invalid email or password."
        : "E-mail ou senha inválidos."
      : errorCode === "connection"
        ? isEn
          ? "Connection error. Please try again."
          : "Falha de conexão. Tente novamente."
        : null;

  function togglePasswordVisibility() {
    const input = passwordRef.current;
    const start = input?.selectionStart ?? null;
    const end = input?.selectionEnd ?? null;
    setShowPassword((prev) => !prev);
    requestAnimationFrame(() => {
      if (!input) return;
      input.focus();
      if (start !== null && end !== null) {
        try {
          input.setSelectionRange(start, end);
        } catch {
          // ignore on unsupported inputs
        }
      }
    });
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (loading) return;

    if (!email.trim() || !password) {
      setErrorCode("invalid");
      if (!email.trim()) {
        emailRef.current?.focus();
      } else {
        passwordRef.current?.focus();
      }
      return;
    }

    setLoading(true);
    setErrorCode(null);
    try {
      const res = await signIn("credentials", {
        email: email.trim(),
        password,
        redirect: false,
      });
      if (res?.error || res?.ok === false) {
        setErrorCode("invalid");
        return;
      }
      const nextUrl = sanitizeCallbackUrl(searchParams.get("callbackUrl"));
      window.location.assign(nextUrl);
    } catch {
      setErrorCode("connection");
    } finally {
      setLoading(false);
    }
  }

  return (
    <V3AuthShell
      title={isEn ? "Log in" : "Entrar"}
      subtitle={
        isEn
          ? "Log in to see your analyses and palettes."
          : "Entre para ver suas análises e cartelas."
      }
      switchHref="/register"
      switchLabel={isEn ? "Sign up" : "Criar conta"}
      backdrop="/auth/login-waves.png"
    >
      <form
        className="flex flex-col gap-5"
        method="post"
        action="/login"
        onSubmit={onSubmit}
        noValidate
      >
        <div className="v3-field">
          <label htmlFor="email" className="v3-field__label">
            {isEn ? "Email" : "E-mail"}
          </label>
          <div
            className="v3-pill-input"
            data-invalid={errorCode === "invalid" ? "true" : undefined}
          >
            <span className="v3-pill-input__icon" aria-hidden="true">
              @
            </span>
            <input
              ref={emailRef}
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={isEn ? "you@email.com" : "voce@email.com"}
              aria-invalid={errorCode === "invalid" || undefined}
              aria-describedby={errorMessage ? "login-error" : undefined}
              className="v3-pill-input__control"
            />
          </div>
        </div>

        <div className="v3-field">
          <div className="v3-field__head">
            <label htmlFor="password" className="v3-field__label">
              {isEn ? "Password" : "Senha"}
            </label>
            <Link href="/esqueci-senha" className="v3-field__aside">
              {isEn ? "Forgot password?" : "Esqueceu a senha?"}
            </Link>
          </div>
          <div
            className="v3-pill-input v3-pill-input--has-toggle"
            data-invalid={errorCode === "invalid" ? "true" : undefined}
          >
            <span className="v3-pill-input__icon" aria-hidden="true">
              <LockIcon />
            </span>
            <input
              ref={passwordRef}
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              minLength={6}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={errorCode === "invalid" || undefined}
              aria-describedby={errorMessage ? "login-error" : undefined}
              className="v3-pill-input__control"
            />
            <button
              type="button"
              className="v3-pill-toggle"
              aria-label={
                showPassword
                  ? isEn
                    ? "Hide password"
                    : "Ocultar senha"
                  : isEn
                    ? "Show password"
                    : "Mostrar senha"
              }
              aria-pressed={showPassword}
              onClick={togglePasswordVisibility}
            >
              {showPassword
                ? isEn
                  ? "Hide"
                  : "Ocultar"
                : isEn
                  ? "Show"
                  : "Mostrar"}
            </button>
          </div>
        </div>

        {errorMessage ? (
          <p id="login-error" className="v3-field__error" role="alert">
            {errorMessage}
          </p>
        ) : null}

        <div className="v3-auth-submit-row">
          <SignatureButton
            type="submit"
            disabled={loading}
            reserveLabel={isEn ? "Logging in…" : "Entrando…"}
          >
            {loading
              ? isEn
                ? "Logging in…"
                : "Entrando…"
              : isEn
                ? "Log in"
                : "Entrar"}
          </SignatureButton>
        </div>

        <p className="v3-auth-footnote">
          {isEn ? "No account? " : "Não tem conta? "}
          <Link href="/register">{isEn ? "Sign up" : "Cadastre-se"}</Link>
        </p>
      </form>
    </V3AuthShell>
  );
}
