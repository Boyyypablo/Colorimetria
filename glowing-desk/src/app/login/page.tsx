"use client";

import { FormEvent, useState } from "react";
import { Lock } from "lucide-react";

export default function DeskLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        nextPath?: string;
      };

      if (!res.ok) {
        setError(
          data.error ||
            (res.status >= 500
              ? "O painel está com um problema no servidor. Tente de novo em instantes."
              : "Credenciais inválidas."),
        );
        return;
      }

      window.location.assign(data.nextPath || "/2fa/verify");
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
          <Lock size={13} aria-hidden />
          <span>Acesso restrito · Equipe Glowing</span>
        </p>
        <h1 className="desk-auth__title font-display">Painel da Consultora</h1>
        <p className="desk-auth__lead">
          Entre com sua conta de consultora autorizada. A autenticação em duas
          etapas (2FA) é obrigatória em todos os acessos.
        </p>

        <label className="desk-auth__field">
          <span>E-mail da equipe</span>
          <input
            type="email"
            name="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="desk-auth__input"
            placeholder="consultora@glowing.com.br"
          />
        </label>

        <label className="desk-auth__field">
          <span>Senha</span>
          <input
            type="password"
            name="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="desk-auth__input"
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
          disabled={loading || !email.trim() || !password}
        >
          {loading ? "Verificando…" : "Continuar para 2FA"}
        </button>
      </form>
    </main>
  );
}
