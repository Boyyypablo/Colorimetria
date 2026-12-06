"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

export const THEME_STORAGE_KEY = "glowing:desk-theme";

type Theme = "light" | "dark";

function readTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function storedTheme(): string | null {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

/** O tema mora no atributo data-theme do <html> (aplicado antes da pintura pelo layout). */
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  // Sem escolha salva, acompanha o sistema.
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystem = () => {
    if (!storedTheme()) applyTheme(media.matches ? "dark" : "light");
  };
  media.addEventListener("change", onSystem);
  return () => {
    observer.disconnect();
    media.removeEventListener("change", onSystem);
  };
}

/**
 * Botão de modo escuro. Sem escolha salva, segue o sistema; ao clicar, a escolha
 * fica salva neste navegador.
 */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useSyncExternalStore<Theme>(subscribe, readTheme, () => "light");

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    applyTheme(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // modo privado: vale só nesta aba
    }
  }

  const isDark = theme === "dark";
  return (
    <button
      type="button"
      className={`theme-toggle ${className}`.trim()}
      aria-pressed={isDark}
      aria-label="Modo escuro"
      title={isDark ? "Voltar ao modo claro" : "Ativar modo escuro"}
      onClick={toggle}
    >
      {isDark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
      <span className="theme-toggle__label">{isDark ? "Modo claro" : "Modo escuro"}</span>
    </button>
  );
}
