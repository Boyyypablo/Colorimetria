"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { FormEvent, useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/i18n/I18nProvider";
import { SignatureButton } from "@/components/v3/SignatureButton";
import { V3AuthShell } from "@/components/v3/V3AuthShell";
import { BR_UFS } from "@/lib/user-profile";

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read photo"));
    reader.readAsDataURL(file);
  });
}

function UserIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="8" cy="5.2" r="2.6" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M3.2 13.4C3.8 10.9 5.65 9.6 8 9.6C10.35 9.6 12.2 10.9 12.8 13.4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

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

type InvalidField =
  | null
  | "name"
  | "email"
  | "password"
  | "passwordConfirm"
  | "avatar"
  | "lgpdConsent"
  | "verificationCode";

export function RegisterForm() {
  const router = useRouter();
  const { locale, isEn } = useI18n();
  const [step, setStep] = useState<"details" | "verify">("details");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);
  const [optionalOpen, setOptionalOpen] = useState(false);

  const [birthDate, setBirthDate] = useState("");
  const [stateUf, setStateUf] = useState("");
  const [city, setCity] = useState("");
  const [about, setAbout] = useState("");
  const [avatarDataUrl, setAvatarDataUrl] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [lgpdConsent, setLgpdConsent] = useState(false);

  const [verificationCode, setVerificationCode] = useState("");
  const [otpFocused, setOtpFocused] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [devPreview, setDevPreview] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<InvalidField>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const nameRef = useRef<HTMLInputElement | null>(null);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);
  const passwordConfirmRef = useRef<HTMLInputElement | null>(null);
  const avatarRef = useRef<HTMLInputElement | null>(null);
  const consentRef = useRef<HTMLInputElement | null>(null);
  const codeRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  // Foco previsível no campo de 6 dígitos ao avançar para etapa Código
  useEffect(() => {
    if (step === "verify") {
      requestAnimationFrame(() => {
        codeRef.current?.focus();
      });
    }
  }, [step]);

  function toggleVisibility(
    inputRef: React.RefObject<HTMLInputElement | null>,
    setter: React.Dispatch<React.SetStateAction<boolean>>,
  ) {
    const input = inputRef.current;
    const start = input?.selectionStart ?? null;
    const end = input?.selectionEnd ?? null;
    setter((prev) => !prev);
    requestAnimationFrame(() => {
      if (!input) return;
      input.focus();
      if (start !== null && end !== null) {
        try {
          input.setSelectionRange(start, end);
        } catch {
          // ignore
        }
      }
    });
  }

  function validateStepOne(): { field: InvalidField; message: string } | null {
    if (name.trim().length < 2) {
      return {
        field: "name",
        message: isEn ? "Enter your full name." : "Informe seu nome completo.",
      };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return {
        field: "email",
        message: isEn
          ? "Enter a valid email address."
          : "Informe um e-mail válido.",
      };
    }
    if (password.length < 8) {
      return {
        field: "password",
        message: isEn
          ? "Use at least 8 characters."
          : "Use pelo menos 8 caracteres.",
      };
    }
    if (password !== passwordConfirm) {
      return {
        field: "passwordConfirm",
        message: isEn
          ? "The passwords don’t match."
          : "As senhas não coincidem.",
      };
    }
    if (!lgpdConsent) {
      return {
        field: "lgpdConsent",
        message: isEn
          ? "Please accept the privacy terms to create your account."
          : "Aceite o termo de privacidade para criar a conta.",
      };
    }
    return null;
  }

  function focusField(field: InvalidField) {
    const map: Record<Exclude<InvalidField, null>, HTMLInputElement | null> = {
      name: nameRef.current,
      email: emailRef.current,
      password: passwordRef.current,
      passwordConfirm: passwordConfirmRef.current,
      avatar: avatarRef.current,
      lgpdConsent: consentRef.current,
      verificationCode: codeRef.current,
    };
    if (!field) return;
    if (field === "avatar") {
      setOptionalOpen(true);
      requestAnimationFrame(() => avatarRef.current?.focus());
      return;
    }
    map[field]?.focus();
  }

  async function sendCodeRequest(isResend = false) {
    if (loading || resending) return;
    if (isResend) {
      setResending(true);
    } else {
      setLoading(true);
    }
    setError(null);
    setInvalidField(null);
    setStatusMessage(null);

    try {
      const res = await fetch("/api/auth/register/request-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          name: name.trim(),
          locale,
        }),
      });

      let data: {
        error?: string;
        ok?: boolean;
        cooldownSeconds?: number;
        devPreview?: boolean;
      } = {};
      try {
        data = await res.json();
      } catch {
        data = {};
      }

      if (!res.ok) {
        const retryHeader = Number(res.headers.get("Retry-After") || "0");
        if (
          res.status === 429 &&
          Number.isFinite(retryHeader) &&
          retryHeader > 0
        ) {
          setCooldownSec(retryHeader);
        }
        setError(
          data.error ||
            (isEn
              ? "We couldn’t send the verification code."
              : "Não foi possível enviar o código de verificação."),
        );
        return;
      }

      setDevPreview(Boolean(data.devPreview));
      setCooldownSec(data.cooldownSeconds ?? 60);
      setVerificationCode("");
      setStep("verify");
      setStatusMessage(
        isResend
          ? isEn
            ? "We sent a new code to your email."
            : "Enviamos um novo código para seu e-mail."
          : isEn
            ? `We sent a 6-digit code to ${email.trim()}.`
            : `Enviamos um código de 6 dígitos para ${email.trim()}.`,
      );
    } catch {
      setError(
        isEn
          ? "Connection error. Please try again."
          : "Falha de conexão. Tente novamente.",
      );
    } finally {
      setLoading(false);
      setResending(false);
    }
  }

  async function onSubmitDetails(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    const validation = validateStepOne();
    if (validation) {
      setError(validation.message);
      setInvalidField(validation.field);
      focusField(validation.field);
      return;
    }
    await sendCodeRequest(false);
  }

  async function onSubmitVerify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setInvalidField(null);
    setStatusMessage(null);

    const cleanCode = verificationCode.replace(/\D/g, "");
    if (cleanCode.length !== 6) {
      setError(
        isEn
          ? "This code is invalid or has expired. Check your email or request a new code."
          : "Código inválido ou expirado. Confira o e-mail ou solicite um novo código.",
      );
      setInvalidField("verificationCode");
      codeRef.current?.focus();
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          verificationCode: cleanCode,
          locale,
          birthDate: birthDate || "",
          state: stateUf || "",
          city: city.trim() || "",
          about: about.trim() || "",
          avatarDataUrl: avatarDataUrl || "",
          lgpdConsent: true,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(
          data.error ||
            (isEn
              ? "This code is invalid or has expired. Check your email or request a new code."
              : "Código inválido ou expirado. Confira o e-mail ou solicite um novo código."),
        );
        setInvalidField("verificationCode");
        codeRef.current?.focus();
        return;
      }

      const loginRes = await signIn("credentials", {
        email: email.trim(),
        password,
        redirect: false,
      });

      if (loginRes?.error) {
        router.push("/login");
        return;
      }
      router.push("/dashboard");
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
  }

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      setOptionalOpen(true);
      setInvalidField("avatar");
      setError(
        isEn
          ? "Profile photo must be smaller than 1.5 MB."
          : "A foto de perfil precisa ter menos de 1,5 MB.",
      );
      avatarRef.current?.focus();
      return;
    }
    try {
      const url = await fileToDataUrl(file);
      setAvatarDataUrl(url);
      setPreview(url);
      setError(null);
      setInvalidField(null);
    } catch {
      setOptionalOpen(true);
      setInvalidField("avatar");
      setError(
        isEn ? "Could not read photo." : "Não foi possível ler a foto.",
      );
    }
  }

  const title =
    step === "details"
      ? isEn
        ? "Create your account"
        : "Criar conta"
      : isEn
        ? "Confirm your email."
        : "Confirme seu e-mail.";

  const subtitle =
    step === "details"
      ? isEn
        ? "We’ll send a 6-digit code to confirm your email address."
        : "Vamos enviar um código de 6 dígitos para confirmar seu e-mail."
      : isEn
        ? `We sent a 6-digit code to ${email.trim()}.`
        : `Enviamos um código de 6 dígitos para ${email.trim()}.`;

  return (
    <V3AuthShell
      title={title}
      subtitle={subtitle}
      switchHref="/login"
      switchLabel={isEn ? "Log in" : "Entrar"}
      backdrop="/auth/login-waves.png"
    >
      {step === "details" ? (
        <form
          onSubmit={onSubmitDetails}
          className="flex flex-col gap-4"
          noValidate
        >
          <ul
            className="v3-auth-trust"
            aria-label={isEn ? "What to expect" : "O que esperar"}
          >
            <li>{isEn ? "Takes 2 min" : "Leva 2 min"}</li>
            <li>{isEn ? "Free photo check" : "Foto conferida grátis"}</li>
            <li>{isEn ? "No subscription" : "Sem assinatura"}</li>
          </ul>

          <div className="v3-field">
            <label htmlFor="name" className="v3-field__label">
              {isEn ? "Full name" : "Nome completo"}
            </label>
            <div
              className="v3-pill-input"
              data-invalid={invalidField === "name" ? "true" : undefined}
            >
              <span className="v3-pill-input__icon" aria-hidden="true">
                <UserIcon />
              </span>
              <input
                ref={nameRef}
                id="name"
                name="name"
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isEn ? "Your full name" : "Seu nome completo"}
                aria-invalid={invalidField === "name" || undefined}
                aria-describedby={
                  invalidField === "name" && error
                    ? "register-error"
                    : undefined
                }
                className="v3-pill-input__control"
              />
            </div>
          </div>

          <div className="v3-field">
            <label htmlFor="email" className="v3-field__label">
              {isEn ? "Email" : "E-mail"}
            </label>
            <div
              className="v3-pill-input"
              data-invalid={invalidField === "email" ? "true" : undefined}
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
                aria-invalid={invalidField === "email" || undefined}
                aria-describedby={
                  invalidField === "email" && error
                    ? "register-error"
                    : undefined
                }
                className="v3-pill-input__control"
              />
            </div>
          </div>

          <div className="v3-field">
            <label htmlFor="password" className="v3-field__label">
              {isEn ? "Password" : "Senha"}
            </label>
            <div
              className="v3-pill-input v3-pill-input--has-toggle"
              data-invalid={invalidField === "password" ? "true" : undefined}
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
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={invalidField === "password" || undefined}
                aria-describedby={
                  invalidField === "password" && error
                    ? "password-hint register-error"
                    : "password-hint"
                }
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
                onClick={() => toggleVisibility(passwordRef, setShowPassword)}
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
            <p
              id="password-hint"
              className={`v3-field__hint${password.length >= 8 ? " v3-field__hint--ok" : ""}`}
            >
              {password.length >= 8
                ? isEn
                  ? "✓ At least 8 characters"
                  : "✓ Pelo menos 8 caracteres"
                : isEn
                  ? "Use at least 8 characters."
                  : "Use pelo menos 8 caracteres."}
            </p>
          </div>

          <div className="v3-field">
            <label htmlFor="passwordConfirm" className="v3-field__label">
              {isEn ? "Confirm password" : "Confirmar senha"}
            </label>
            <div
              className="v3-pill-input v3-pill-input--has-toggle"
              data-invalid={
                invalidField === "passwordConfirm" ? "true" : undefined
              }
            >
              <span className="v3-pill-input__icon" aria-hidden="true">
                <LockIcon />
              </span>
              <input
                ref={passwordConfirmRef}
                id="passwordConfirm"
                name="passwordConfirm"
                type={showPasswordConfirm ? "text" : "password"}
                required
                minLength={8}
                autoComplete="new-password"
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                aria-invalid={invalidField === "passwordConfirm" || undefined}
                aria-describedby={
                  invalidField === "passwordConfirm" && error
                    ? "register-error"
                    : undefined
                }
                className="v3-pill-input__control"
              />
              <button
                type="button"
                className="v3-pill-toggle"
                aria-label={
                  showPasswordConfirm
                    ? isEn
                      ? "Hide confirm password"
                      : "Ocultar confirmação de senha"
                    : isEn
                      ? "Show confirm password"
                      : "Mostrar confirmação de senha"
                }
                aria-pressed={showPasswordConfirm}
                onClick={() =>
                  toggleVisibility(passwordConfirmRef, setShowPasswordConfirm)
                }
              >
                {showPasswordConfirm
                  ? isEn
                    ? "Hide"
                    : "Ocultar"
                  : isEn
                    ? "Show"
                    : "Mostrar"}
              </button>
            </div>
          </div>

          {/* Perfil opcional em <details> nativo, inicialmente fechado */}
          <details
            className="v3-optional-details"
            open={optionalOpen}
            onToggle={(e) => setOptionalOpen(e.currentTarget.open)}
          >
            <summary>
              <span>
                {isEn
                  ? "Complete my profile (optional)"
                  : "Completar meu perfil (opcional)"}
              </span>
              <span aria-hidden="true">{optionalOpen ? "−" : "+"}</span>
            </summary>

            <div className="v3-optional-details__body">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="v3-field">
                  <label htmlFor="birthDate" className="v3-field__label">
                    {isEn ? "Birth date (optional)" : "Nascimento (opcional)"}
                  </label>
                  <input
                    id="birthDate"
                    name="birthDate"
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="v3-native-input"
                  />
                </div>
                <div className="v3-field">
                  <label htmlFor="city" className="v3-field__label">
                    {isEn ? "City (optional)" : "Cidade (opcional)"}
                  </label>
                  <input
                    id="city"
                    name="city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder={isEn ? "Your city" : "Sua cidade"}
                    className="v3-native-input"
                  />
                </div>
              </div>

              {!isEn ? (
                <div className="v3-field">
                  <label htmlFor="state" className="v3-field__label">
                    Estado (opcional)
                  </label>
                  <select
                    id="state"
                    name="state"
                    value={stateUf}
                    onChange={(e) => setStateUf(e.target.value)}
                    className="v3-native-input"
                  >
                    <option value="">Selecionar UF</option>
                    {BR_UFS.map((uf) => (
                      <option key={uf} value={uf}>
                        {uf}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div className="v3-field">
                <label htmlFor="avatar" className="v3-field__label">
                  {isEn
                    ? "Profile photo (optional)"
                    : "Foto de perfil (opcional)"}
                </label>
                <input
                  ref={avatarRef}
                  id="avatar"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarChange}
                  aria-invalid={invalidField === "avatar" || undefined}
                  className="v3-native-input"
                />
                {preview ? (
                  <div className="mt-2 flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={preview}
                      alt={isEn ? "Avatar preview" : "Prévia da foto"}
                      className="h-12 w-12 rounded-full object-cover"
                    />
                    <button
                      type="button"
                      className="v3-link-tertiary text-sm"
                      onClick={() => {
                        setAvatarDataUrl("");
                        setPreview(null);
                      }}
                    >
                      {isEn ? "Remove" : "Remover"}
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="v3-field">
                <label htmlFor="about" className="v3-field__label">
                  {isEn
                    ? "What are you looking for? (optional)"
                    : "O que busca na colorimetria? (opcional)"}
                </label>
                <textarea
                  id="about"
                  name="about"
                  value={about}
                  onChange={(e) => setAbout(e.target.value)}
                  maxLength={500}
                  className="v3-native-textarea"
                  placeholder={
                    isEn
                      ? "e.g., everyday wardrobe and natural makeup direction…"
                      : "Ex.: quero cartela para trabalho e looks do dia a dia…"
                  }
                />
              </div>
            </div>
          </details>

          {/* Consentimento LGPD fora do bloco opcional, texto preservado */}
          <label className="v3-auth-consent">
            <input
              ref={consentRef}
              id="lgpdConsent"
              name="lgpdConsent"
              type="checkbox"
              checked={lgpdConsent}
              required
              aria-required="true"
              aria-invalid={invalidField === "lgpdConsent" || undefined}
              onChange={(e) => setLgpdConsent(e.target.checked)}
            />
            <span>
              {isEn
                ? "I authorize the private processing of my personal data and portrait photo for my color analysis. I can request deletion at any time."
                : "Autorizo o tratamento dos meus dados pessoais e da imagem facial para colorimetria, conforme a LGPD. Posso solicitar exclusão posteriormente. Seus dados ficam em servidor próprio da Glowing."}
            </span>
          </label>

          {error ? (
            <p id="register-error" className="v3-field__error" role="alert">
              {error}
            </p>
          ) : null}
          {statusMessage ? (
            <p className="v3-field__success" role="status">
              {statusMessage}
            </p>
          ) : null}

          <div className="v3-auth-submit-row">
            <SignatureButton
              type="submit"
              disabled={loading}
              reserveLabel={isEn ? "Sending code…" : "Enviando código…"}
            >
              {loading
                ? isEn
                  ? "Sending code…"
                  : "Enviando código…"
                : isEn
                  ? "Send code"
                  : "Enviar código"}
            </SignatureButton>
          </div>
          <p className="v3-auth-footnote">
            {isEn ? "Already have an account? " : "Já tem conta? "}
            <Link href="/login">{isEn ? "Log in" : "Entrar"}</Link>
          </p>
        </form>
      ) : (
        <form
          onSubmit={onSubmitVerify}
          className="flex flex-col gap-5"
          noValidate
        >
          <div className="v3-field">
            <label htmlFor="verificationCode" className="v3-field__label">
              {isEn ? "6-digit code" : "Código de 6 dígitos"}
            </label>
            <div
              className="v3-otp"
              data-invalid={
                invalidField === "verificationCode" ? "true" : undefined
              }
              data-focused={otpFocused ? "true" : undefined}
              onClick={() => codeRef.current?.focus()}
            >
              <input
                ref={codeRef}
                id="verificationCode"
                name="verificationCode"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                required
                value={verificationCode}
                onFocus={() => setOtpFocused(true)}
                onBlur={() => setOtpFocused(false)}
                onChange={(e) =>
                  setVerificationCode(
                    e.target.value.replace(/\D/g, "").slice(0, 6),
                  )
                }
                aria-label={isEn ? "6-digit verification code" : "Código de verificação de 6 dígitos"}
                aria-invalid={invalidField === "verificationCode" || undefined}
                aria-describedby={
                  error ? "code-hint verify-error" : "code-hint"
                }
                className="v3-otp__input"
              />
              <div className="v3-otp__slots" aria-hidden="true">
                {Array.from({ length: 6 }).map((_, idx) => {
                  const char = verificationCode[idx] ?? "";
                  const isActive =
                    otpFocused &&
                    (idx === verificationCode.length ||
                      (verificationCode.length === 6 && idx === 5));
                  return (
                    <span
                      key={idx}
                      className={`v3-otp__slot${char ? " v3-otp__slot--filled" : ""}${isActive ? " v3-otp__slot--active" : ""}`}
                    >
                      {char || (isActive ? "" : "·")}
                    </span>
                  );
                })}
              </div>
            </div>
            <p id="code-hint" className="v3-field__hint">
              {isEn
                ? "Paste or type the 6 digits sent to your email. Expires in 10 minutes — check spam/promotions too."
                : "Cole ou digite os 6 dígitos enviados ao seu e-mail. Expira em 10 minutos — confira também spam ou promoções."}
            </p>
          </div>

          {devPreview ? (
            <p className="v3-field__success" role="status">
              {isEn
                ? "Local dev mode without email provider: check the 6-digit code in the server console."
                : "Ambiente local sem provedor de e-mail configurado: confira o código de 6 dígitos no console do servidor."}
            </p>
          ) : null}

          {error ? (
            <p id="verify-error" className="v3-field__error" role="alert">
              {error}
            </p>
          ) : null}
          {statusMessage ? (
            <p className="v3-field__success" role="status">
              {statusMessage}
            </p>
          ) : null}

          <div className="v3-auth-submit-row">
            <SignatureButton
              type="submit"
              disabled={loading || verificationCode.length !== 6}
              reserveLabel={isEn ? "Confirming…" : "Confirmando…"}
            >
              {loading
                ? isEn
                  ? "Confirming…"
                  : "Confirmando…"
                : isEn
                  ? "Confirm and create account"
                  : "Confirmar e criar conta"}
            </SignatureButton>
          </div>
          <p className="v3-auth-footnote">
            {isEn ? "Already have an account? " : "Já tem conta? "}
            <Link href="/login">{isEn ? "Log in" : "Entrar"}</Link>
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              className="v3-pill-secondary"
              disabled={resending || cooldownSec > 0}
              onClick={() => void sendCodeRequest(true)}
            >
              {resending
                ? isEn
                  ? "Resending…"
                  : "Reenviando…"
                : cooldownSec > 0
                  ? isEn
                    ? `Resend code (${cooldownSec}s)`
                    : `Reenviar código (${cooldownSec}s)`
                  : isEn
                    ? "Resend code"
                    : "Reenviar código"}
            </button>

            <button
              type="button"
              className="v3-link-tertiary text-sm"
              onClick={() => {
                setStep("details");
                setError(null);
                setInvalidField(null);
                setStatusMessage(null);
              }}
            >
              {isEn
                ? "Edit details or email address"
                : "Editar dados ou e-mail"}
            </button>
          </div>
        </form>
      )}
    </V3AuthShell>
  );
}
