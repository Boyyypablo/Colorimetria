"use client";

import Link from "next/link";
import { useState } from "react";
import { LogOut, ShieldCheck } from "lucide-react";

type Props = {
  consultantName: string;
};

export function DeskHeader({ consultantName }: Props) {
  const [busy, setBusy] = useState<"logout" | "logout_all" | null>(null);

  async function handleLogout(allDevices: boolean) {
    setBusy(allDevices ? "logout_all" : "logout");
    try {
      await fetch(allDevices ? "/api/auth/logout-all" : "/api/auth/logout", {
        method: "POST",
      });
    } finally {
      window.location.assign("/login");
    }
  }

  return (
    <header className="desk-topbar">
      <div className="desk-topbar__inner">
        <Link href="/" className="desk-topbar__brand">
          <span className="desk-topbar__logo">Glowing</span>
          <span className="desk-topbar__tag">
            <ShieldCheck size={13} aria-hidden />
            <span>Equipe · 2FA ativo</span>
          </span>
        </Link>

        <div className="desk-topbar__actions">
          <span className="desk-topbar__user">{consultantName}</span>
          <button
            type="button"
            className="p2-btn p2-btn--secondary p2-btn--sm"
            disabled={busy !== null}
            onClick={() => void handleLogout(true)}
          >
            {busy === "logout_all"
              ? "Encerrando sessões…"
              : "Sair de todos os dispositivos"}
          </button>
          <button
            type="button"
            className="p2-btn p2-btn--ghost p2-btn--sm"
            disabled={busy !== null}
            onClick={() => void handleLogout(false)}
          >
            <LogOut size={14} aria-hidden />
            <span>{busy === "logout" ? "Saindo…" : "Sair"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
