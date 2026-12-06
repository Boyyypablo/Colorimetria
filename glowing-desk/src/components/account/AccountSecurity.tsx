"use client";

import { useState, type FormEvent } from "react";
import { Check, Copy, KeyRound, Laptop, LockKeyhole, ShieldCheck } from "lucide-react";

type SessionView = {
  id: string;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
};

type Props = {
  currentSessionId: string;
  passwordMin: number;
  initialBackupLeft: number;
  initialSessions: SessionView[];
};

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** "Chrome no Windows" a partir do user-agent (aproximado, só para reconhecer). */
function describeDevice(ua: string | null): string {
  if (!ua) return "Dispositivo desconhecido";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "Navegador";
  const os = /iPhone|iPad/.test(ua)
    ? "iPhone/iPad"
    : /Android/.test(ua)
      ? "Android"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS X/.test(ua)
          ? "Mac"
          : /Linux/.test(ua)
            ? "Linux"
            : "";
  return os ? `${browser} no ${os}` : browser;
}

async function postJson<T>(url: string, body?: unknown, method = "POST") {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  return { ok: res.ok, data };
}

export function AccountSecurity({
  currentSessionId,
  passwordMin,
  initialBackupLeft,
  initialSessions,
}: Props) {
  // Senha
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Códigos de backup
  const [backupLeft, setBackupLeft] = useState(initialBackupLeft);
  const [totp, setTotp] = useState("");
  const [codesBusy, setCodesBusy] = useState(false);
  const [codesErr, setCodesErr] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);

  // Sessões
  const [sessions, setSessions] = useState(initialSessions);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [sessErr, setSessErr] = useState("");

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    if (pw.next !== pw.confirm) {
      setPwMsg({ ok: false, text: "A confirmação não bate com a nova senha." });
      return;
    }
    setPwBusy(true);
    try {
      const { ok, data } = await postJson<{ ok?: boolean }>("/api/account/password", {
        currentPassword: pw.current,
        newPassword: pw.next,
      });
      if (!ok) {
        setPwMsg({ ok: false, text: data.error || "Não foi possível trocar a senha." });
        return;
      }
      setPw({ current: "", next: "", confirm: "" });
      setSessions((prev) => prev.filter((s) => s.id === currentSessionId));
      setPwMsg({
        ok: true,
        text: "Senha trocada. Os outros dispositivos foram desconectados.",
      });
    } catch {
      setPwMsg({ ok: false, text: "Falha de conexão. Tente de novo." });
    } finally {
      setPwBusy(false);
    }
  }

  async function regenerate(e: FormEvent) {
    e.preventDefault();
    setCodesErr("");
    setCopied(false);
    setCodesBusy(true);
    try {
      const { ok, data } = await postJson<{ backupCodes?: string[] }>(
        "/api/account/backup-codes",
        { code: totp.replace(/\D/g, "") },
      );
      if (!ok || !data.backupCodes) {
        setCodesErr(data.error || "Não foi possível gerar os códigos.");
        return;
      }
      setCodes(data.backupCodes);
      setBackupLeft(data.backupCodes.length);
      setTotp("");
    } catch {
      setCodesErr("Falha de conexão. Tente de novo.");
    } finally {
      setCodesBusy(false);
    }
  }

  async function copyCodes() {
    if (!codes) return;
    try {
      await navigator.clipboard.writeText(codes.join("\n"));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function revoke(id: string) {
    const isCurrent = id === currentSessionId;
    if (
      isCurrent &&
      !window.confirm("Encerrar esta sessão? Você vai precisar entrar de novo.")
    ) {
      return;
    }
    setRevoking(id);
    setSessErr("");
    try {
      const { ok, data } = await postJson<{ loggedOut?: boolean }>(
        `/api/account/sessions/${id}`,
        undefined,
        "DELETE",
      );
      if (!ok) {
        setSessErr(data.error || "Não foi possível encerrar a sessão.");
        return;
      }
      if (data.loggedOut) {
        window.location.assign("/login");
        return;
      }
      setSessions((prev) => prev.filter((s) => s.id !== id));
    } catch {
      setSessErr("Falha de conexão. Tente de novo.");
    } finally {
      setRevoking(null);
    }
  }

  return (
    <>
      <section className="desk-card">
        <h2 className="desk-card__title">
          <LockKeyhole size={16} aria-hidden /> Trocar senha
        </h2>
        <form className="desk-stack" onSubmit={changePassword}>
          <label className="desk-auth__field">
            <span>Senha atual</span>
            <input
              type="password"
              autoComplete="current-password"
              className="desk-auth__input"
              required
              value={pw.current}
              onChange={(e) => setPw({ ...pw, current: e.target.value })}
            />
          </label>
          <label className="desk-auth__field">
            <span>Nova senha</span>
            <input
              type="password"
              autoComplete="new-password"
              className="desk-auth__input"
              required
              minLength={passwordMin}
              maxLength={128}
              aria-describedby="pw-hint"
              value={pw.next}
              onChange={(e) => setPw({ ...pw, next: e.target.value })}
            />
          </label>
          <p id="pw-hint" className="desk-page__note">
            Pelo menos {passwordMin} caracteres, com letras e números.
          </p>
          <label className="desk-auth__field">
            <span>Confirmar nova senha</span>
            <input
              type="password"
              autoComplete="new-password"
              className="desk-auth__input"
              required
              value={pw.confirm}
              onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
            />
          </label>
          {pwMsg ? (
            <p
              className={pwMsg.ok ? "review-saved" : "desk-auth__error"}
              role={pwMsg.ok ? "status" : "alert"}
            >
              {pwMsg.text}
            </p>
          ) : null}
          <div>
            <button type="submit" className="p2-btn p2-btn--primary" disabled={pwBusy}>
              {pwBusy ? "Salvando…" : "Trocar senha"}
            </button>
          </div>
        </form>
      </section>

      <section className="desk-card">
        <h2 className="desk-card__title">
          <KeyRound size={16} aria-hidden /> Códigos de recuperação do 2FA
        </h2>
        <p className="desk-page__sub">
          Você tem <strong>{backupLeft}</strong>{" "}
          {backupLeft === 1 ? "código não usado" : "códigos não usados"}. Gerar
          novos invalida os anteriores.
        </p>
        {codes ? (
          <div className="desk-secret" role="status">
            <ShieldCheck size={16} aria-hidden />
            <div>
              <p>Guarde estes códigos em lugar seguro. Eles aparecem só agora.</p>
              <ul className="desk-codes">
                {codes.map((c) => (
                  <li key={c}>
                    <code>{c}</code>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="p2-btn p2-btn--secondary p2-btn--sm"
                onClick={() => void copyCodes()}
              >
                {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                <span>{copied ? "Copiados" : "Copiar todos"}</span>
              </button>
            </div>
          </div>
        ) : (
          <form className="desk-form-row" onSubmit={regenerate}>
            <label className="desk-auth__field">
              <span>Código atual do autenticador</span>
              <input
                className="desk-auth__input desk-auth__input--otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={7}
                required
                value={totp}
                onChange={(e) => setTotp(e.target.value)}
              />
            </label>
            <button type="submit" className="p2-btn p2-btn--secondary" disabled={codesBusy}>
              {codesBusy ? "Gerando…" : "Gerar novos códigos"}
            </button>
          </form>
        )}
        {codesErr ? (
          <p className="desk-auth__error" role="alert">
            {codesErr}
          </p>
        ) : null}
      </section>

      <section className="desk-card">
        <h2 className="desk-card__title">
          <Laptop size={16} aria-hidden /> Sessões ativas
        </h2>
        {sessErr ? (
          <p className="desk-auth__error" role="alert">
            {sessErr}
          </p>
        ) : null}
        <ul className="desk-sessions">
          {sessions.map((s) => {
            const isCurrent = s.id === currentSessionId;
            return (
              <li key={s.id} className="desk-sessions__item">
                <div>
                  <p className="desk-sessions__device">
                    {describeDevice(s.userAgent)}
                    {isCurrent ? <span className="desk-badge">este aparelho</span> : null}
                  </p>
                  <p className="desk-table__sub">
                    Último acesso {formatWhen(s.lastSeenAt)} · entrou{" "}
                    {formatWhen(s.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  className="p2-btn p2-btn--ghost p2-btn--sm"
                  disabled={revoking === s.id}
                  onClick={() => void revoke(s.id)}
                >
                  {revoking === s.id ? "Encerrando…" : "Encerrar"}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
