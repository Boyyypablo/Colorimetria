"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/i18n/I18nProvider";
import type { AppLocale } from "@/lib/i18n/locale";

type Props = {
  className?: string;
  /** Mantido por compatibilidade; o controle é sempre a bandeira ativa + menu. */
  variant?: "auto" | "inline" | "compact";
};

function FlagBR({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 16"
      width="22"
      height="15"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="24" height="16" rx="2" fill="#009B3A" />
      <path d="M12 2.2 21.2 8 12 13.8 2.8 8Z" fill="#FEDF00" />
      <circle cx="12" cy="8" r="3.35" fill="#002776" />
      <path
        d="M9.1 7.35c.85.55 1.85.9 2.9.9 1.05 0 2.05-.35 2.9-.9"
        fill="none"
        stroke="#fff"
        strokeWidth="0.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function FlagUS({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 16"
      width="22"
      height="15"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="24" height="16" rx="2" fill="#B22234" />
      <path
        d="M0 2.3h24M0 4.6h24M0 6.9h24M0 9.2h24M0 11.5h24M0 13.8h24"
        stroke="#fff"
        strokeWidth="1.15"
      />
      <rect width="10.2" height="8.5" fill="#3C3B6E" />
    </svg>
  );
}

/** Seletor de idioma: só a bandeira do país ativo. Usar apenas na landing (/). */
export function LocaleSwitcher({ className = "" }: Props) {
  const { locale, isEn, setLocale } = useI18n();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const groupLabel = isEn ? "Language" : "Idioma";

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (
        target &&
        !menuRef.current?.contains(target) &&
        !triggerRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [open]);

  const choose = (next: AppLocale) => {
    setLocale(next);
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`${groupLabel}: ${locale === "en" ? "English" : "Português"}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full transition-colors hover:bg-[var(--v3-soft,#faeaef)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v3-baga,#6b2d45)]"
      >
        {locale === "en" ? <FlagUS /> : <FlagBR />}
      </button>

      {open ? (
        <div
          ref={menuRef}
          role="menu"
          aria-label={groupLabel}
          className="absolute right-0 top-[calc(100%+6px)] z-50 min-w-[180px] rounded-2xl border border-[color-mix(in_srgb,var(--v3-baga,#6b2d45)_14%,transparent)] bg-[var(--v3-paper,#f7f4f6)] p-1.5 shadow-lg"
        >
          <button
            type="button"
            role="menuitemradio"
            aria-checked={locale === "pt"}
            onClick={() => choose("pt")}
            className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v3-baga,#6b2d45)] ${
              locale === "pt"
                ? "bg-[var(--v3-soft,#faeaef)] font-semibold text-[var(--v3-ink,#24181c)]"
                : "text-[var(--v3-velvet,#4a3d41)] hover:bg-[var(--v3-soft,#faeaef)]"
            }`}
          >
            <FlagBR />
            <span>Português</span>
          </button>
          <button
            type="button"
            role="menuitemradio"
            aria-checked={locale === "en"}
            onClick={() => choose("en")}
            className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v3-baga,#6b2d45)] ${
              locale === "en"
                ? "bg-[var(--v3-soft,#faeaef)] font-semibold text-[var(--v3-ink,#24181c)]"
                : "text-[var(--v3-velvet,#4a3d41)] hover:bg-[var(--v3-soft,#faeaef)]"
            }`}
          >
            <FlagUS />
            <span>English</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
