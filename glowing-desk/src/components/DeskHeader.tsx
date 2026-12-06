"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  BarChart3,
  ChevronsUpDown,
  LogOut,
  MessageSquare,
  ScrollText,
  ShieldCheck,
  UserCog,
  Users,
} from "lucide-react";

export type DeskNavKey = "inbox" | "metrics" | "team" | "audit" | "account" | "review";

type Props = {
  consultantName: string;
  isAdmin?: boolean;
  current?: DeskNavKey;
};

const NAV: Array<{
  key: DeskNavKey;
  href: string;
  label: string;
  icon: typeof MessageSquare;
  adminOnly?: boolean;
}> = [
  { key: "inbox", href: "/", label: "Atendimentos", icon: MessageSquare },
  { key: "metrics", href: "/metricas", label: "Métricas", icon: BarChart3 },
  { key: "team", href: "/admin/equipe", label: "Equipe", icon: Users, adminOnly: true },
  { key: "audit", href: "/admin/auditoria", label: "Auditoria", icon: ScrollText, adminOnly: true },
];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "G";
  const last = parts.length > 1 ? parts[parts.length - 1]![0] : "";
  return (first + last).toUpperCase();
}

/**
 * Navegação do painel: barra superior no celular/tablet, trilho de ícones entre
 * 1024–1439px e barra lateral completa a partir de 1440px (só CSS decide).
 */
function navKeyFor(pathname: string): DeskNavKey | undefined {
  if (pathname === "/") return "inbox";
  if (pathname.startsWith("/metricas")) return "metrics";
  if (pathname.startsWith("/admin/equipe")) return "team";
  if (pathname.startsWith("/admin/auditoria")) return "audit";
  if (pathname.startsWith("/conta")) return "account";
  if (pathname.startsWith("/reviews")) return "review";
  return undefined;
}

export function DeskHeader({ consultantName, isAdmin = false, current: currentProp }: Props) {
  const pathname = usePathname();
  const current = currentProp ?? navKeyFor(pathname ?? "");
  const [busy, setBusy] = useState<"logout" | "logout_all" | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        menuBtnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  async function handleLogout(allDevices: boolean) {
    setBusy(allDevices ? "logout_all" : "logout");
    try {
      await fetch(allDevices ? "/api/auth/logout-all" : "/api/auth/logout", {
        method: "POST",
      });
    } finally {
      // Recarga completa de propósito: descarta o cache do roteador com telas autenticadas.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/login");
    }
  }

  return (
    <>
      <a className="desk-skip" href="#conteudo">
        Pular para o conteúdo
      </a>
      <header className="desk-shell">
        <Link href="/" className="desk-shell__brand" aria-label="Glowing — início do painel">
          <span className="desk-shell__mark" aria-hidden>
            G
          </span>
          <span className="desk-shell__brand-copy">
            <span className="desk-shell__logo">Glowing</span>
            <span className="desk-shell__tag">
              <ShieldCheck size={12} aria-hidden />
              Equipe · 2FA ativo
            </span>
          </span>
        </Link>

        <nav className="desk-shell__nav" aria-label="Áreas do painel">
          <ul>
            {NAV.filter((n) => !n.adminOnly || isAdmin).map((n) => {
              const Icon = n.icon;
              const on = current === n.key;
              return (
                <li key={n.key}>
                  <Link
                    href={n.href}
                    className={`desk-shell__link${on ? " desk-shell__link--on" : ""}`}
                    aria-current={on ? "page" : undefined}
                    title={n.label}
                  >
                    <Icon size={18} aria-hidden />
                    <span className="desk-shell__label">{n.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <ThemeToggle className="desk-shell__theme" />

        <div className="desk-shell__account" ref={menuRef}>
          <button
            ref={menuBtnRef}
            type="button"
            className="desk-shell__user"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={`Conta de ${consultantName}`}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span className="desk-shell__avatar" aria-hidden>
              {initials(consultantName)}
            </span>
            <span className="desk-shell__user-copy">
              <span className="desk-shell__user-name">{consultantName}</span>
              <span className="desk-shell__user-role">
                {isAdmin ? "Administradora" : "Consultora"}
              </span>
            </span>
            <ChevronsUpDown size={15} aria-hidden className="desk-shell__user-chevron" />
          </button>
          {menuOpen ? (
            <div className="desk-shell__menu" role="menu">
              <Link
                href="/conta"
                role="menuitem"
                className={`desk-shell__menu-item${current === "account" ? " desk-shell__menu-item--on" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                <UserCog size={16} aria-hidden />
                <span>Minha conta e segurança</span>
              </Link>
              <hr className="desk-shell__menu-sep" />
              <button
                type="button"
                role="menuitem"
                className="desk-shell__menu-item"
                disabled={busy !== null}
                onClick={() => void handleLogout(false)}
              >
                <LogOut size={16} aria-hidden />
                <span>{busy === "logout" ? "Saindo…" : "Sair"}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="desk-shell__menu-item"
                disabled={busy !== null}
                onClick={() => void handleLogout(true)}
              >
                <LogOut size={16} aria-hidden />
                <span>
                  {busy === "logout_all"
                    ? "Encerrando sessões…"
                    : "Sair de todos os dispositivos"}
                </span>
              </button>
            </div>
          ) : null}
        </div>
      </header>
    </>
  );
}
