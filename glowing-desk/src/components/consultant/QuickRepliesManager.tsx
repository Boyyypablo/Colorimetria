"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2, Users, X } from "lucide-react";
import {
  QUICK_REPLY_BODY_MAX,
  QUICK_REPLY_PLACEHOLDERS,
  QUICK_REPLY_TITLE_MAX,
  canEditQuickReply,
  type QuickReplyRecord,
} from "@/lib/desk/quick-replies";

type Props = {
  open: boolean;
  records: QuickReplyRecord[];
  currentConsultantId: string;
  isAdmin: boolean;
  onChange: (records: QuickReplyRecord[]) => void;
  onClose: () => void;
};

type Editing = {
  id: string | null;
  title: string;
  body: string;
  shared: boolean;
};

const EMPTY: Editing = { id: null, title: "", body: "", shared: false };

export function QuickRepliesManager({
  open,
  records,
  currentConsultantId,
  isAdmin,
  onChange,
  onClose,
}: Props) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const titleRef = useRef<HTMLInputElement | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);

  const actor = { id: currentConsultantId, role: isAdmin ? "ADMIN" : "CONSULTANT" };

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => closeBtnRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        e.preventDefault();
        if (editing) setEditing(null);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, busy, editing, onClose]);

  if (!open) return null;

  const mine = records.filter((r) => r.ownerId === currentConsultantId);
  const team = records.filter((r) => r.ownerId === null);

  function startEdit(next: Editing) {
    setError("");
    setEditing(next);
    window.requestAnimationFrame(() => titleRef.current?.focus());
  }

  function insertPlaceholder(token: string) {
    if (!editing) return;
    const el = bodyRef.current;
    const start = el?.selectionStart ?? editing.body.length;
    const end = el?.selectionEnd ?? editing.body.length;
    const body = `${editing.body.slice(0, start)}${token}${editing.body.slice(end)}`;
    setEditing({ ...editing, body });
    window.requestAnimationFrame(() => {
      bodyRef.current?.focus();
      bodyRef.current?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editing || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = editing.id
        ? await fetch(`/api/quick-replies/${editing.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: editing.title, body: editing.body }),
          })
        : await fetch("/api/quick-replies", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: editing.title,
              body: editing.body,
              shared: editing.shared,
            }),
          });
      const data = (await res.json().catch(() => ({}))) as {
        item?: QuickReplyRecord;
        error?: string;
      };
      if (!res.ok || !data.item) {
        setError(data.error || "Não foi possível salvar.");
        return;
      }
      const item = data.item;
      onChange(
        editing.id
          ? records.map((r) => (r.id === item.id ? item : r))
          : [...records, item],
      );
      setEditing(null);
    } catch {
      setError("Falha de conexão. Tente de novo.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(record: QuickReplyRecord) {
    if (busy) return;
    if (!window.confirm(`Apagar a resposta rápida “${record.title}”?`)) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/quick-replies/${record.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error || "Não foi possível apagar.");
        return;
      }
      onChange(records.filter((r) => r.id !== record.id));
      if (editing?.id === record.id) setEditing(null);
    } catch {
      setError("Falha de conexão. Tente de novo.");
    } finally {
      setBusy(false);
    }
  }

  function renderList(list: QuickReplyRecord[], emptyText: string) {
    if (list.length === 0) {
      return <p className="p2-dossier__muted">{emptyText}</p>;
    }
    return (
      <ul className="p2-qr__list">
        {list.map((r) => {
          const editable = canEditQuickReply(r, actor);
          return (
            <li key={r.id} className="p2-qr__item">
              <div className="p2-qr__item-copy">
                <strong>{r.title}</strong>
                <span>{r.body}</span>
              </div>
              {editable ? (
                <span className="p2-qr__item-actions">
                  <button
                    type="button"
                    className="p2-icon-btn"
                    aria-label={`Editar ${r.title}`}
                    disabled={busy}
                    onClick={() =>
                      startEdit({
                        id: r.id,
                        title: r.title,
                        body: r.body,
                        shared: r.ownerId === null,
                      })
                    }
                  >
                    <Pencil size={14} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="p2-icon-btn"
                    aria-label={`Apagar ${r.title}`}
                    disabled={busy}
                    onClick={() => void remove(r)}
                  >
                    <Trash2 size={14} aria-hidden />
                  </button>
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div
      className="p2-dialog-backdrop p2-dialog-backdrop--sheet"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="p2-dialog p2-dialog--wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="qr-dialog-title"
      >
        <header className="p2-dialog__head">
          <div>
            <h2 id="qr-dialog-title" className="p2-dialog__title font-display">
              Respostas rápidas
            </h2>
            <p className="p2-dialog__sub">
              Modelos que você insere no chat. Use marcadores para personalizar.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="p2-modal__close"
            disabled={busy}
            onClick={onClose}
            aria-label="Fechar respostas rápidas"
          >
            <X size={16} aria-hidden />
          </button>
        </header>

        <div className="p2-dialog__body p2-qr">
          {error ? (
            <p className="p2-care__send-error" role="alert">
              {error}
            </p>
          ) : null}

          {editing ? (
            <form className="p2-qr__form" onSubmit={save}>
              <div className="p2-dialog__field">
                <label htmlFor="qr-title" className="p2-care__label">
                  Título
                </label>
                <input
                  ref={titleRef}
                  id="qr-title"
                  className="p2-dossier__input"
                  maxLength={QUICK_REPLY_TITLE_MAX}
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  required
                />
              </div>
              <div className="p2-dialog__field">
                <label htmlFor="qr-body" className="p2-care__label">
                  Texto
                </label>
                <textarea
                  ref={bodyRef}
                  id="qr-body"
                  className="p2-care__textarea"
                  rows={5}
                  maxLength={QUICK_REPLY_BODY_MAX}
                  value={editing.body}
                  onChange={(e) => setEditing({ ...editing, body: e.target.value })}
                  required
                />
                <div className="p2-qr__tokens" aria-label="Inserir marcador">
                  {QUICK_REPLY_PLACEHOLDERS.map((p) => (
                    <button
                      key={p.token}
                      type="button"
                      className="p2-tag p2-tag--soft p2-qr__token"
                      title={`Vira: ${p.hint}`}
                      onClick={() => insertPlaceholder(p.token)}
                    >
                      {p.token}
                    </button>
                  ))}
                </div>
              </div>
              {!editing.id && isAdmin ? (
                <label className="p2-dossier__check">
                  <input
                    type="checkbox"
                    checked={editing.shared}
                    onChange={(e) =>
                      setEditing({ ...editing, shared: e.target.checked })
                    }
                  />
                  <span>Resposta da equipe (todas as consultoras veem)</span>
                </label>
              ) : null}
              <div className="p2-dialog__actions">
                <button
                  type="button"
                  className="p2-btn p2-btn--secondary"
                  disabled={busy}
                  onClick={() => setEditing(null)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="p2-btn p2-btn--primary"
                  disabled={
                    busy ||
                    editing.title.trim().length < 2 ||
                    editing.body.trim().length < 2
                  }
                >
                  {busy ? "Salvando…" : "Salvar"}
                </button>
              </div>
            </form>
          ) : (
            <>
              <section>
                <div className="p2-qr__section-head">
                  <h3 className="p2-dossier__label">Minhas respostas</h3>
                  <button
                    type="button"
                    className="p2-btn p2-btn--secondary p2-btn--sm"
                    onClick={() => startEdit({ ...EMPTY })}
                  >
                    <Plus size={14} aria-hidden />
                    <span>Nova resposta</span>
                  </button>
                </div>
                {renderList(mine, "Você ainda não criou respostas próprias.")}
              </section>
              <section>
                <div className="p2-qr__section-head">
                  <h3 className="p2-dossier__label">
                    <Users size={13} aria-hidden /> Da equipe
                  </h3>
                  {isAdmin ? (
                    <button
                      type="button"
                      className="p2-btn p2-btn--secondary p2-btn--sm"
                      onClick={() => startEdit({ ...EMPTY, shared: true })}
                    >
                      <Plus size={14} aria-hidden />
                      <span>Nova da equipe</span>
                    </button>
                  ) : null}
                </div>
                {renderList(team, "Nenhuma resposta da equipe.")}
                {!isAdmin ? (
                  <p className="p2-dialog__private-hint">
                    Só administradoras editam as respostas da equipe.
                  </p>
                ) : null}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
