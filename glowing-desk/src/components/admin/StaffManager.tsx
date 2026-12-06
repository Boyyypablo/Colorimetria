"use client";

import { useState, type FormEvent } from "react";
import { Check, Copy, KeyRound, UserPlus } from "lucide-react";
import type { StaffRow } from "@/lib/desk/staff-admin";

type Props = { initialStaff: StaffRow[]; currentUserId: string };

type Action = "deactivate" | "reactivate" | "reset_totp" | "set_role";

const CONFIRM: Record<Exclude<Action, "set_role">, (name: string) => string> = {
  deactivate: (n) =>
    `Desativar ${n}? O acesso é cortado na hora e as conversas dela voltam para "sem responsável".`,
  reactivate: (n) => `Reativar o acesso de ${n}?`,
  reset_totp: (n) =>
    `Resetar o 2FA de ${n}? As sessões dela caem e, no próximo login, ela configura o autenticador de novo.`,
};

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function StaffManager({ initialStaff, currentUserId }: Props) {
  const [staff, setStaff] = useState(initialStaff);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [form, setForm] = useState({ name: "", email: "", role: "CONSULTANT" });
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<{ email: string; password: string } | null>(
    null,
  );
  const [copied, setCopied] = useState(false);

  async function act(user: StaffRow, action: Action, role?: "CONSULTANT" | "ADMIN") {
    const name = user.name || user.email;
    if (action !== "set_role" && !window.confirm(CONFIRM[action](name))) return;
    if (
      action === "set_role" &&
      !window.confirm(
        role === "ADMIN"
          ? `Tornar ${name} administradora? Ela poderá gerenciar a equipe.`
          : `Tirar o acesso de administradora de ${name}?`,
      )
    ) {
      return;
    }
    setBusyId(user.id);
    setError("");
    try {
      const res = await fetch(`/api/admin/staff/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "set_role" ? { action, role } : { action }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: StaffRow | null;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Não foi possível concluir a ação.");
        return;
      }
      if (data.user) {
        setStaff((prev) => prev.map((u) => (u.id === user.id ? data.user! : u)));
      }
      setStatus("Alteração salva.");
    } catch {
      setError("Falha de conexão. Tente de novo.");
    } finally {
      setBusyId(null);
    }
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError("");
    setCreated(null);
    setCopied(false);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: StaffRow;
        temporaryPassword?: string;
        error?: string;
      };
      if (!res.ok || !data.user || !data.temporaryPassword) {
        setError(data.error || "Não foi possível criar a conta.");
        return;
      }
      setStaff((prev) => [...prev, data.user!]);
      setCreated({ email: data.user.email, password: data.temporaryPassword });
      setForm({ name: "", email: "", role: "CONSULTANT" });
    } catch {
      setError("Falha de conexão. Tente de novo.");
    } finally {
      setCreating(false);
    }
  }

  async function copyPassword() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.password);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <p className="sr-only" role="status" aria-live="polite">
        {status}
      </p>
      {error ? (
        <p className="p2-care__send-error" role="alert">
          {error}
        </p>
      ) : null}

      <section className="desk-card">
        <h2 className="desk-card__title">
          <UserPlus size={16} aria-hidden /> Nova pessoa na equipe
        </h2>
        <form className="desk-form-row" onSubmit={create}>
          <label className="desk-auth__field">
            <span>Nome</span>
            <input
              className="desk-auth__input"
              required
              minLength={2}
              maxLength={80}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label className="desk-auth__field">
            <span>E-mail</span>
            <input
              className="desk-auth__input"
              type="email"
              required
              maxLength={160}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </label>
          <label className="desk-auth__field">
            <span>Papel</span>
            <select
              className="desk-auth__input"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              <option value="CONSULTANT">Consultora</option>
              <option value="ADMIN">Administradora</option>
            </select>
          </label>
          <button type="submit" className="p2-btn p2-btn--primary" disabled={creating}>
            {creating ? "Criando…" : "Criar conta"}
          </button>
        </form>

        {created ? (
          <div className="desk-secret" role="status">
            <KeyRound size={16} aria-hidden />
            <div>
              <p>
                Conta criada para <strong>{created.email}</strong>. Senha temporária
                (aparece só agora):
              </p>
              <p className="desk-secret__value">
                <code>{created.password}</code>
                <button
                  type="button"
                  className="p2-btn p2-btn--secondary p2-btn--sm"
                  onClick={() => void copyPassword()}
                >
                  {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                  <span>{copied ? "Copiada" : "Copiar"}</span>
                </button>
              </p>
              <p className="desk-page__note">
                Envie por um canal seguro. No primeiro acesso ela configura o 2FA e
                pode trocar a senha em “Minha conta”.
              </p>
            </div>
          </div>
        ) : null}
      </section>

      <section className="desk-card">
        <h2 className="desk-card__title">Pessoas ({staff.length})</h2>
        <div className="desk-table-wrap">
          <table className="desk-table">
            <thead>
              <tr>
                <th scope="col">Nome</th>
                <th scope="col">Papel</th>
                <th scope="col">2FA</th>
                <th scope="col">Último acesso</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {staff.map((u) => {
                const isSelf = u.id === currentUserId;
                const busy = busyId === u.id;
                return (
                  <tr key={u.id} className={u.deactivatedAt ? "desk-table__row--off" : ""}>
                    <th scope="row">
                      {u.name || "—"}
                      {isSelf ? <span className="desk-badge">você</span> : null}
                      <span className="desk-table__sub">{u.email}</span>
                    </th>
                    <td>{u.role === "ADMIN" ? "Administradora" : "Consultora"}</td>
                    <td>{u.totpEnabled ? "Ativo" : "Pendente"}</td>
                    <td>{formatDate(u.lastSeenAt)}</td>
                    <td>{u.deactivatedAt ? "Desativada" : "Ativa"}</td>
                    <td className="desk-table__actions">
                      {u.deactivatedAt ? (
                        <button
                          type="button"
                          className="p2-btn p2-btn--secondary p2-btn--sm"
                          disabled={busy}
                          onClick={() => void act(u, "reactivate")}
                        >
                          Reativar
                        </button>
                      ) : (
                        <>
                          {u.totpEnabled ? (
                            <button
                              type="button"
                              className="p2-btn p2-btn--ghost p2-btn--sm"
                              disabled={busy}
                              onClick={() => void act(u, "reset_totp")}
                            >
                              Resetar 2FA
                            </button>
                          ) : null}
                          {!isSelf ? (
                            <>
                              <button
                                type="button"
                                className="p2-btn p2-btn--ghost p2-btn--sm"
                                disabled={busy}
                                onClick={() =>
                                  void act(
                                    u,
                                    "set_role",
                                    u.role === "ADMIN" ? "CONSULTANT" : "ADMIN",
                                  )
                                }
                              >
                                {u.role === "ADMIN" ? "Tornar consultora" : "Tornar admin"}
                              </button>
                              <button
                                type="button"
                                className="p2-btn p2-btn--secondary p2-btn--sm"
                                disabled={busy}
                                onClick={() => void act(u, "deactivate")}
                              >
                                Desativar
                              </button>
                            </>
                          ) : null}
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
