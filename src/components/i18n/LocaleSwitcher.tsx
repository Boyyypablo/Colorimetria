"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/i18n/I18nProvider";
import type { AppLocale } from "@/lib/i18n/locale";

type Props = {
  className?: string;
  /**
   * "auto": inline em >= 768px (md:) e botão compacto no mobile (AppHeader / StudioHeader).
   * "inline": sempre exibe "PT / EN" (ex.: dentro de .lp-nav-desktop que usa 960px).
   * "compact": sempre exibe botão >= 44x44px (ex.: dentro de .lp-nav-mobile-actions).
   */
  variant?: "auto" | "inline" | "compact";
};

/**
 * Seletor discreto apenas de idioma (desacoplado da moeda):
 * - Desktop: "PT / EN" com peso e sublinhado no ativo.
 * - Mobile: botão >= 44x44px exibindo "PT" ou "EN", abrindo menu "Português" / "English",
 *   fechamento por Escape e devolução de foco ao acionador. Sem bandeiras nem moeda.
 */
export function LocaleSwitcher({ className = "", variant = "auto" }: Props) {
  const { locale, isEn, setLocale } = useI18n();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const groupLabel = isEn ? "Language" : "Idioma";
  const currentCode = locale === "en" ? "EN" : "PT";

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

  const inlineVisibility =
    variant === "inline"
      ? "inline-flex"
      : variant === "compact"
        ? "hidden"
        : "hidden md:inline-flex";
  const compactVisibility =
    variant === "compact"
      ? "relative"
      : variant === "inline"
        ? "hidden"
        : "relative md:hidden";

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      {/* Desktop: controle textual discreto "PT / EN" */}
      <div
        role="group"
        aria-label={groupLabel}
        className={`${inlineVisibility} items-center gap-1 text-[13px] tracking-[0.04em] text-[#4a3a2b]`}
      >
        <button
          type="button"
          onClick={() => setLocale("pt")}
          aria-pressed={locale === "pt"}
          className={`min-h-[32px] rounded px-1.5 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9e4f2c] ${
            locale === "pt"
              ? "font-semibold text-[#1a1208] underline decoration-[#9e4f2c] decoration-[1.5px] underline-offset-4"
              : "font-normal text-[#6a5a4a] hover:text-[#1a1208]"
          }`}
        >
          PT
        </button>
        <span aria-hidden className="text-[#c9b9a6]">
          /
        </span>
        <button
          type="button"
          onClick={() => setLocale("en")}
          aria-pressed={locale === "en"}
          className={`min-h-[32px] rounded px-1.5 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9e4f2c] ${
            locale === "en"
              ? "font-semibold text-[#1a1208] underline decoration-[#9e4f2c] decoration-[1.5px] underline-offset-4"
              : "font-normal text-[#6a5a4a] hover:text-[#1a1208]"
          }`}
        >
          EN
        </button>
      </div>

      {/* Mobile: botão >= 44x44px com menu acessível */}
      <div className={compactVisibility}>
        <button
          ref={triggerRef}
          type="button"
          aria-label={`${groupLabel}: ${currentCode}`}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-[#ded3c3] bg-[#fffdf9] px-2.5 text-[13px] font-medium text-[#1a1208] transition-colors hover:border-[#b8603a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9e4f2c]"
        >
          {currentCode}
        </button>

        {open ? (
          <div
            ref={menuRef}
            role="menu"
            aria-label={groupLabel}
            className="absolute right-0 top-[calc(100%+6px)] z-50 min-w-[160px] rounded-lg border border-[#e4d9c9] bg-[#fffdf9] p-1.5 shadow-lg"
          >
            <button
              type="button"
              role="menuitemradio"
              aria-checked={locale === "pt"}
              onClick={() => choose("pt")}
              className={`flex min-h-[44px] w-full items-center justify-between rounded-md px-3 text-left text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9e4f2c] ${
                locale === "pt"
                  ? "bg-[#f4ece0] font-semibold text-[#1a1208]"
                  : "text-[#4a3a2b] hover:bg-[#faf5ec]"
              }`}
            >
              <span>Português</span>
              {locale === "pt" ? (
                <span aria-hidden className="text-[#9e4f2c]">
                  ✓
                </span>
              ) : null}
            </button>
            <button
              type="button"
              role="menuitemradio"
              aria-checked={locale === "en"}
              onClick={() => choose("en")}
              className={`flex min-h-[44px] w-full items-center justify-between rounded-md px-3 text-left text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9e4f2c] ${
                locale === "en"
                  ? "bg-[#f4ece0] font-semibold text-[#1a1208]"
                  : "text-[#4a3a2b] hover:bg-[#faf5ec]"
              }`}
            >
              <span>English</span>
              {locale === "en" ? (
                <span aria-hidden className="text-[#9e4f2c]">
                  ✓
                </span>
              ) : null}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
