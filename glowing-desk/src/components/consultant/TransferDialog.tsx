"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Lock, X } from "lucide-react";

type ConsultantOption = {
  id: string;
  name: string;
};

type Props = {
  open: boolean;
  options: ConsultantOption[];
  busy: boolean;
  error: string;
  onClose: () => void;
  onConfirm: (toConsultantId: string, note: string) => void;
};

export function TransferDialog({
  open,
  options,
  busy,
  error,
  onClose,
  onConfirm,
}: Props) {
  const [targetId, setTargetId] = useState("");
  const [note, setNote] = useState("");
  const selectRef = useRef<HTMLSelectElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      if (options.length > 0) selectRef.current?.focus();
      else closeBtnRef.current?.focus();
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, busy, options.length, onClose]);

  if (!open) return null;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!targetId || busy) return;
    onConfirm(targetId, note.trim());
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
        className="p2-dialog p2-dialog--transfer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="transfer-dialog-title"
      >
        <header className="p2-dialog__head">
          <div>
            <h2
              id="transfer-dialog-title"
              className="p2-dialog__title font-display"
            >
              Encaminhar conversa
            </h2>
            <p className="p2-dialog__sub">
              Escolha quem vai continuar o atendimento.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="p2-modal__close"
            disabled={busy}
            onClick={onClose}
            aria-label="Fechar diálogo de encaminhamento"
          >
            <X size={16} aria-hidden />
          </button>
        </header>

        {options.length === 0 ? (
          <div className="p2-dialog__body">
            <p className="p2-dialog__text">
              Nenhuma consultora disponível para encaminhamento.
            </p>
            <div className="p2-dialog__actions">
              <button
                type="button"
                className="p2-btn p2-btn--secondary"
                onClick={onClose}
              >
                Fechar
              </button>
            </div>
          </div>
        ) : (
          <form className="p2-dialog__body" onSubmit={handleSubmit}>
            <div className="p2-dialog__field">
              <label htmlFor="transfer-target-select" className="p2-care__label">
                Consultora de destino
              </label>
              <select
                ref={selectRef}
                id="transfer-target-select"
                className="p2-desk__select p2-desk__select--full"
                value={targetId}
                disabled={busy}
                onChange={(e) => setTargetId(e.target.value)}
                required
              >
                <option value="">Selecione uma consultora…</option>
                {options.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="p2-dialog__field">
              <label htmlFor="transfer-note-input" className="p2-care__label">
                Motivo interno (opcional)
              </label>
              <textarea
                id="transfer-note-input"
                className="p2-care__textarea"
                rows={3}
                maxLength={500}
                value={note}
                disabled={busy}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ex.: Cliente pediu orientação específica sobre coloração de cabelo…"
              />
              <div className="p2-dialog__field-foot">
                <span className="p2-dialog__private-hint">
                  <Lock size={12} aria-hidden />
                  <span>Só a equipe vê este motivo.</span>
                </span>
                <span className="p2-care__char-count">
                  {note.length} / 500
                </span>
              </div>
            </div>

            {error ? (
              <p className="p2-care__send-error" role="alert">
                {error}
              </p>
            ) : null}

            <div className="p2-dialog__actions">
              <button
                type="button"
                className="p2-btn p2-btn--secondary"
                disabled={busy}
                onClick={onClose}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="p2-btn p2-btn--primary"
                disabled={!targetId || busy}
              >
                {busy ? "Encaminhando…" : "Confirmar encaminhamento"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
