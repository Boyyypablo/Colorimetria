"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { FormEvent, useEffect, useState } from "react";
import { Label } from "@/components/ui/label";
import { GlowingLogo } from "@/components/GlowingLogo";
import { BR_UFS } from "@/lib/user-profile";

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Falha ao ler a foto"));
    reader.readAsDataURL(file);
  });
}

export default function RegisterPage() {
  const router = useRouter();
  const [step, setStep] = useState<"details" | "verify">("details");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [stateUf, setStateUf] = useState("");
  const [city, setCity] = useState("");
  const [about, setAbout] = useState("");
  const [avatarDataUrl, setAvatarDataUrl] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [lgpdConsent, setLgpdConsent] = useState(false);

  const [verificationCode, setVerificationCode] = useState("");
  const [cooldownSec, setCooldownSec] = useState(0);
  const [devPreview, setDevPreview] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  function validateStepOne(): string | null {
    if (name.trim().length < 2) {
      return "Informe seu nome completo.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return "Informe um e-mail válido.";
    }
    if (password.length < 8) {
      return "A senha precisa ter no mínimo 8 caracteres.";
    }
    if (password !== passwordConfirm) {
      return "As senhas não coincidem. Digite a mesma senha nos dois campos.";
    }
    if (!lgpdConsent) {
      return "Aceite o termo de privacidade para criar a conta.";
    }
    return null;
  }

  async function sendCodeRequest(isResend = false) {
    if (isResend) {
      setResending(true);
    } else {
      setLoading(true);
    }
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch("/api/auth/register/request-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          name: name.trim(),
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
        if (res.status === 429 && Number.isFinite(retryHeader) && retryHeader > 0) {
          setCooldownSec(retryHeader);
        }
        setError(data.error || "Não foi possível enviar o código de verificação.");
        return;
      }

      setDevPreview(Boolean(data.devPreview));
      setCooldownSec(data.cooldownSeconds ?? 60);
      setVerificationCode("");
      setStep("verify");
      setSuccess(
        isResend
          ? "Novo código enviado para o seu e-mail."
          : "Código de 6 dígitos enviado. Confira sua caixa de entrada.",
      );
    } catch {
      setError("Falha de conexão. Verifique a internet e tente novamente.");
    } finally {
      setLoading(false);
      setResending(false);
    }
  }

  async function onSubmitDetails(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const validationError = validateStepOne();
    if (validationError) {
      setError(validationError);
      return;
    }
    await sendCodeRequest(false);
  }

  async function onSubmitVerify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const cleanCode = verificationCode.replace(/\D/g, "");
    if (cleanCode.length !== 6) {
      setError("Digite os 6 dígitos do código enviado ao seu e-mail.");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        name: name.trim(),
        email: email.trim(),
        password,
        verificationCode: cleanCode,
        city: city.trim(),
        state: stateUf.trim(),
        birthDate,
        about: about.trim(),
        avatarDataUrl,
        lgpdConsent: true as const,
      };

      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      let data: { error?: string; ok?: boolean } = {};
      try {
        data = await res.json();
      } catch {
        data = {};
      }

      if (!res.ok) {
        setError(data.error || "Não foi possível criar a conta.");
        return;
      }

      setSuccess("E-mail confirmado e conta criada. Entrando…");

      const login = await signIn("credentials", {
        email: payload.email,
        password: payload.password,
        redirect: false,
      });

      if (login?.error || login?.ok === false) {
        setSuccess(null);
        setError(
          "Conta criada, mas o login automático falhou. Entre com seu e-mail e senha.",
        );
        router.push("/login");
        return;
      }

      setSuccess("Conta criada com sucesso. Redirecionando…");
      window.location.assign("/dashboard");
    } catch {
      setSuccess(null);
      setError("Falha de conexão. Verifique a internet e tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center py-10">
      <div className="shell card w-full max-w-lg space-y-5">
        <div>
          <Link href="/" className="inline-block">
            <GlowingLogo size="md" bg="light" />
          </Link>
          <p className="mt-3 text-xs uppercase tracking-[0.12em] text-[var(--muted)]">
            {step === "details" ? "Passo 1 de 2 · Seus dados" : "Passo 2 de 2 · Confirmar e-mail"}
          </p>
          <h1 className="mt-1 font-display text-3xl">
            {step === "details" ? "Criar conta" : "Verifique seu e-mail"}
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {step === "details"
              ? "Enviaremos um código de 6 dígitos para confirmar seu e-mail antes de concluir o cadastro."
              : `Enviamos um código de 6 dígitos para ${email.trim()}. Digite-o abaixo para finalizar sua conta.`}
          </p>
        </div>

        {step === "details" ? (
          <form
            method="post"
            action="/register"
            onSubmit={onSubmitDetails}
            className="space-y-4"
            noValidate
          >
            <div className="flex flex-wrap items-center gap-4">
              <div className="h-20 w-20 overflow-hidden rounded-full bg-[var(--line)]">
                {preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={preview}
                    alt="Prévia da foto"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs text-[var(--muted)]">
                    Foto
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <Label htmlFor="avatar" className="label mb-2">
                  Foto de perfil (opcional)
                </Label>
                <input
                  id="avatar"
                  name="avatar"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="input text-sm"
                  onChange={(ev) => {
                    const f = ev.target.files?.[0];
                    if (!f) {
                      setPreview(null);
                      setAvatarDataUrl("");
                      return;
                    }
                    if (f.size > 1.5 * 1024 * 1024) {
                      setError("A foto deve ter no máximo 1,5 MB.");
                      ev.target.value = "";
                      return;
                    }
                    setError(null);
                    void fileToDataUrl(f)
                      .then((url) => {
                        setPreview(url);
                        setAvatarDataUrl(url);
                      })
                      .catch(() => {
                        setPreview(null);
                        setAvatarDataUrl("");
                      });
                  }}
                />
                <p className="mt-1 text-xs text-[var(--muted)]">
                  JPEG, PNG ou WebP · máx. 1,5 MB
                </p>
              </div>
            </div>

            <div>
              <Label htmlFor="name" className="label mb-2">
                Nome completo
              </Label>
              <input
                id="name"
                name="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input"
                autoComplete="name"
              />
            </div>
            <div>
              <Label htmlFor="email" className="label mb-2">
                E-mail
              </Label>
              <input
                id="email"
                name="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input"
                autoComplete="email"
              />
            </div>
            <div>
              <Label htmlFor="password" className="label mb-2">
                Senha
              </Label>
              <input
                id="password"
                name="password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input"
                autoComplete="new-password"
              />
              <p className="mt-1 text-xs text-[var(--muted)]">
                Mínimo de 8 caracteres.
              </p>
            </div>
            <div>
              <Label htmlFor="passwordConfirm" className="label mb-2">
                Confirmar senha
              </Label>
              <input
                id="passwordConfirm"
                name="passwordConfirm"
                type="password"
                required
                minLength={8}
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                className="input"
                autoComplete="new-password"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="birthDate" className="label mb-2">
                  Data de nascimento
                </Label>
                <input
                  id="birthDate"
                  name="birthDate"
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="input"
                  autoComplete="bday"
                />
              </div>
              <div>
                <Label htmlFor="state" className="label mb-2">
                  Estado (UF)
                </Label>
                <select
                  id="state"
                  name="state"
                  className="input"
                  value={stateUf}
                  onChange={(e) => setStateUf(e.target.value)}
                >
                  <option value="">—</option>
                  {BR_UFS.map((uf) => (
                    <option key={uf} value={uf}>
                      {uf}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <Label htmlFor="city" className="label mb-2">
                Cidade
              </Label>
              <input
                id="city"
                name="city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="input"
                autoComplete="address-level2"
                placeholder="Ex.: São Paulo"
              />
            </div>

            <div>
              <Label htmlFor="about" className="label mb-2">
                Sobre você / o que busca
              </Label>
              <textarea
                id="about"
                name="about"
                rows={3}
                maxLength={500}
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                className="input min-h-[88px] resize-y"
                placeholder="Ex.: quero cartela para trabalho e looks do dia a dia…"
              />
            </div>

            <label className="auth-consent">
              <input
                id="lgpdConsent"
                name="lgpdConsent"
                type="checkbox"
                className="auth-consent__box"
                checked={lgpdConsent}
                required
                aria-required="true"
                onChange={(e) => setLgpdConsent(e.target.checked)}
              />
              <span className="auth-consent__text">
                Autorizo o tratamento dos meus dados pessoais e da imagem facial
                para colorimetria, conforme a LGPD. Posso solicitar exclusão
                posteriormente. Seus dados ficam em servidor próprio da Glowing.
              </span>
            </label>

            {error ? (
              <p className="text-sm text-red-700" role="alert">
                {error}
              </p>
            ) : null}
            {success ? (
              <p className="text-sm text-[var(--ok,#166534)]" role="status">
                {success}
              </p>
            ) : null}

            <button
              type="submit"
              className="btn btn-primary w-full"
              disabled={loading}
            >
              {loading ? "Enviando código…" : "Enviar código de verificação"}
            </button>
          </form>
        ) : (
          <form onSubmit={onSubmitVerify} className="space-y-4" noValidate>
            <div>
              <Label htmlFor="verificationCode" className="label mb-2">
                Código de 6 dígitos
              </Label>
              <input
                id="verificationCode"
                name="verificationCode"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                required
                autoFocus
                value={verificationCode}
                onChange={(e) =>
                  setVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="000000"
                className="input text-center font-mono text-2xl tracking-[0.35em]"
              />
              <p className="mt-1.5 text-xs text-[var(--muted)]">
                O código expira em 10 minutos. Verifique também a pasta de spam ou
                promoções.
              </p>
            </div>

            {devPreview ? (
              <p
                className="rounded border border-[#e6c6a0] bg-[#fdf6ec] px-3 py-2 text-xs text-[#7a4b1f]"
                role="status"
              >
                Ambiente local sem provedor de e-mail configurado: confira o código
                de 6 dígitos no console do servidor.
              </p>
            ) : null}

            {error ? (
              <p className="text-sm text-red-700" role="alert">
                {error}
              </p>
            ) : null}
            {success ? (
              <p className="text-sm text-[var(--ok,#166534)]" role="status">
                {success}
              </p>
            ) : null}

            <button
              type="submit"
              className="btn btn-primary w-full"
              disabled={loading || verificationCode.length !== 6}
            >
              {loading ? "Verificando…" : "Verificar e finalizar cadastro"}
            </button>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm">
              <button
                type="button"
                className="btn btn-ghost"
                disabled={resending || cooldownSec > 0}
                onClick={() => void sendCodeRequest(true)}
              >
                {resending
                  ? "Reenviando…"
                  : cooldownSec > 0
                    ? `Reenviar código (${cooldownSec}s)`
                    : "Reenviar código"}
              </button>

              <button
                type="button"
                className="text-sm text-[var(--muted)] underline underline-offset-2"
                onClick={() => {
                  setStep("details");
                  setError(null);
                  setSuccess(null);
                }}
              >
                Alterar dados / e-mail
              </button>
            </div>
          </form>
        )}

        <p className="text-sm text-[var(--muted)]">
          Já tem conta?{" "}
          <Link href="/login" className="underline">
            Entrar
          </Link>
        </p>
      </div>
    </main>
  );
}
