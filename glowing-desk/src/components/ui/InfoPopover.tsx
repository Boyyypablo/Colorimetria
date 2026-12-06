"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  /** Conteúdo do botão (ícone + texto curto). */
  trigger: ReactNode;
  /** Nome acessível do botão quando o gatilho é só ícone. */
  label?: string;
  /** Texto completo mostrado no balão. */
  children: ReactNode;
  tone?: "neutral" | "warning";
  /** Para onde o balão abre em relação ao botão. */
  placement?: "top-start" | "top-end";
  className?: string;
};

/**
 * Chip compacto que guarda uma explicação longa num balão (clique / Enter).
 * Fecha com Esc ou clicando fora. O texto fica também no nome acessível,
 * então leitores de tela não dependem de abrir o balão.
 */
export function InfoPopover({
  trigger,
  label,
  children,
  tone = "neutral",
  placement = "top-start",
  className = "",
}: Props) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLSpanElement | null>(null);
  const panelId = useId();

  // Mantém o balão dentro da tela (no celular o chip pode estar perto da borda).
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    panel.style.translate = "";
    const margin = 8;
    const rect = panel.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    let dx = 0;
    if (rect.left < margin) dx = margin - rect.left;
    else if (rect.right > vw - margin) dx = vw - margin - rect.right;
    if (dx !== 0) panel.style.translate = `${Math.round(dx)}px 0`;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <span ref={wrapRef} className={`info-pop info-pop--${tone} ${className}`.trim()}>
      <button
        ref={btnRef}
        type="button"
        className="info-pop__btn"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={label}
        onClick={() => setOpen((v) => !v)}
      >
        {trigger}
      </button>
      <span
        ref={panelRef}
        id={panelId}
        role="note"
        className={`info-pop__panel info-pop__panel--${placement}`}
        hidden={!open}
      >
        {children}
      </span>
    </span>
  );
}
