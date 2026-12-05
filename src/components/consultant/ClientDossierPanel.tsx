"use client";

import { useState } from "react";
import { RefreshCw, UserRound, X } from "lucide-react";
import { ResilientPhoto } from "@/components/ui/ResilientPhoto";
import {
  formatChatWindow,
  formatDeskAccessChip,
  type ConsultantQueueItem,
} from "@/lib/desk/chat-window";
import type { ClientDossier } from "@/lib/desk/consultant-inbox";

type Props = {
  thread: ConsultantQueueItem | null;
  dossier: ClientDossier | null;
  serverNow: string | null;
  loading: boolean;
  error: boolean;
  composerMode: "reply" | "internal_note";
  composerDisabled: boolean;
  isDrawer?: boolean;
  onCloseDrawer?: () => void;
  onRetry: () => void;
  onInsertColor: (colorName: string) => void;
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.charAt(0).toUpperCase();
  return `${parts[0]!.charAt(0)}${parts[parts.length - 1]!.charAt(0)}`.toUpperCase();
}

function isVeryLightHex(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return false;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 205;
}

export function ClientDossierPanel({
  thread,
  dossier,
  serverNow,
  loading,
  error,
  composerMode,
  composerDisabled,
  isDrawer = false,
  onCloseDrawer,
  onRetry,
  onInsertColor,
}: Props) {
  const [bioExpanded, setBioExpanded] = useState(false);

  const windowInfo = thread
    ? formatChatWindow(
        {
          canSend:
            thread.accessReason === "trial" ||
            thread.accessReason === "paid" ||
            thread.accessReason === "payments_off",
          reason: thread.accessReason,
          trialEndsAt: thread.trialEndsAt,
          daysLeft: 0,
        },
        { now: serverNow ? new Date(serverNow) : undefined },
      )
    : null;

  const accessChip = thread
    ? formatDeskAccessChip(
        {
          accessReason: thread.accessReason,
          trialEndsAt: thread.trialEndsAt,
        },
        { now: serverNow ? new Date(serverNow) : undefined, locale: "pt" },
      )
    : null;

  const accessStatusText = (() => {
    if (!thread) return "";
    if (accessChip?.fullLabel) return accessChip.fullLabel;
    if (thread.accessReason === "payments_off") return "Atendimento disponível";
    return windowInfo?.remainingLabel || "Atendimento disponível";
  })();

  const locationBit = [dossier?.city, dossier?.state].filter(Boolean).join("/");
  const metaSegments = [
    dossier?.age != null ? `${dossier.age} anos` : null,
    locationBit || null,
  ].filter(Boolean);

  const longBio = Boolean(dossier?.about && dossier.about.length > 140);
  const displayedBio =
    dossier?.about && longBio && !bioExpanded
      ? `${dossier.about.slice(0, 140).trimEnd()}…`
      : dossier?.about;

  return (
    <div className="p2-dossier">
      <header className="p2-dossier__head">
        <h2
          id={isDrawer ? "dossier-drawer-title" : undefined}
          className="p2-dossier__title font-display"
        >
          Dossiê da cliente
        </h2>
        {isDrawer && onCloseDrawer ? (
          <button
            type="button"
            className="p2-modal__close"
            onClick={onCloseDrawer}
          >
            <X size={16} aria-hidden />
            <span>Fechar dossiê</span>
          </button>
        ) : null}
      </header>

      {!thread ? (
        <p className="p2-dossier__empty">
          Selecione uma conversa para ver o dossiê da cliente.
        </p>
      ) : loading && !dossier ? (
        <div className="p2-dossier__skeleton" aria-busy="true" aria-label="Carregando dossiê">
          <div className="p2-skel p2-skel--profile" />
          <div className="p2-skel p2-skel--line" />
          <div className="p2-skel p2-skel--line p2-skel--short" />
          <div className="p2-skel p2-skel--swatches" />
        </div>
      ) : error && !dossier ? (
        <div className="p2-dossier__error" role="alert">
          <p>Não foi possível carregar o dossiê</p>
          <button
            type="button"
            className="p2-btn p2-btn--secondary"
            onClick={onRetry}
          >
            <RefreshCw size={14} aria-hidden />
            <span>Tentar de novo</span>
          </button>
        </div>
      ) : dossier ? (
        <div className="p2-dossier__sections">
          {/* Perfil */}
          <section className="p2-dossier__section p2-dossier__profile">
            <div className="p2-dossier__avatar">
              {dossier.avatarUrl ? (
                <ResilientPhoto
                  src={dossier.avatarUrl}
                  alt={`Foto de ${dossier.clientName}`}
                  className="p2-dossier__avatar-img"
                  variant="thumb"
                />
              ) : (
                <span className="p2-dossier__avatar-fallback" aria-hidden>
                  {dossier.clientName !== "Cliente" ? (
                    getInitials(dossier.clientName)
                  ) : (
                    <UserRound size={22} />
                  )}
                </span>
              )}
            </div>
            <div className="p2-dossier__profile-copy">
              <p className="p2-dossier__name">{dossier.clientName}</p>
              {metaSegments.length > 0 ? (
                <p className="p2-dossier__meta">{metaSegments.join(" · ")}</p>
              ) : null}
            </div>
          </section>

          {/* Sobre */}
          <section className="p2-dossier__section">
            <h3 className="p2-dossier__label">Sobre</h3>
            <p className="p2-dossier__value">
              {displayedBio || "Não informado"}
            </p>
            {longBio ? (
              <button
                type="button"
                className="p2-dossier__more"
                onClick={() => setBioExpanded((v) => !v)}
              >
                {bioExpanded ? "Ver menos" : "Ver mais"}
              </button>
            ) : null}
          </section>

          {/* Intenção da análise */}
          <section className="p2-dossier__section">
            <h3 className="p2-dossier__label">Intenção da análise</h3>
            <p className="p2-dossier__value">
              {dossier.intention || "Não informado"}
            </p>
          </section>

          {/* Contexto */}
          <section className="p2-dossier__section">
            <h3 className="p2-dossier__label">Contexto</h3>
            <p className="p2-dossier__value">
              {dossier.contextLabel || "Não informado"}
            </p>
          </section>

          {/* Cartela */}
          <section className="p2-dossier__section">
            <h3 className="p2-dossier__label">Cartela</h3>
            <p className="p2-dossier__season">
              {dossier.seasonName || "Estação em andamento"}
            </p>
            {dossier.seasonDescription ? (
              <p className="p2-dossier__desc">{dossier.seasonDescription}</p>
            ) : null}

            {dossier.swatches.length === 0 ? (
              <p className="p2-dossier__muted">
                Cores da cartela ainda indisponíveis
              </p>
            ) : (
              <>
                {composerMode === "internal_note" && !composerDisabled ? (
                  <p className="p2-dossier__hint">
                    Disponível ao responder à cliente
                  </p>
                ) : null}
                <div className="p2-dossier__swatches">
                  {dossier.swatches.map((swatch) => {
                    const isLight = isVeryLightHex(swatch.hex);
                    if (composerDisabled) {
                      return (
                        <div key={swatch.hex} className="p2-dossier__swatch-static">
                          <span
                            className={`p2-dossier__swatch-chip${isLight ? " p2-dossier__swatch-chip--light" : ""}`}
                            style={{ background: swatch.hex }}
                            aria-hidden
                          />
                          <span className="p2-dossier__swatch-name">
                            {swatch.name}
                          </span>
                        </div>
                      );
                    }
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        className="p2-dossier__swatch-btn"
                        disabled={composerMode === "internal_note"}
                        aria-label={`Inserir ${swatch.name} na resposta`}
                        onClick={() => onInsertColor(swatch.name)}
                      >
                        <span
                          className={`p2-dossier__swatch-chip${isLight ? " p2-dossier__swatch-chip--light" : ""}`}
                          style={{ background: swatch.hex }}
                          aria-hidden
                        />
                        <span className="p2-dossier__swatch-name">
                          {swatch.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </section>

          {/* Acompanhamento */}
          <section className="p2-dossier__section">
            <h3 className="p2-dossier__label">Acompanhamento</h3>
            <dl className="p2-dossier__facts">
              <div>
                <dt>Responsável</dt>
                <dd>{thread.assignedConsultantName || "Sem responsável"}</dd>
              </div>
              <div>
                <dt>Estado</dt>
                <dd>
                  {thread.archivedAt
                    ? "Arquivada"
                    : thread.hasPendingReply
                      ? "Resposta pendente"
                      : "Respondida"}
                </dd>
              </div>
              <div>
                <dt>Janela do chat</dt>
                <dd>
                  <span
                    className={
                      accessChip?.tone === "urgent"
                        ? "inline-flex items-center rounded-full bg-[#f6e5de] px-2.5 py-0.5 text-xs font-medium text-[#1a1208]"
                        : accessChip?.tone === "expired"
                          ? "inline-flex items-center rounded-full bg-[#ede6d8] px-2.5 py-0.5 text-xs font-medium text-[#5c4d3e]"
                          : "inline-flex items-center rounded-full bg-[#eef4f0] px-2.5 py-0.5 text-xs font-medium text-[#2c4734]"
                    }
                  >
                    {accessStatusText}
                  </span>
                </dd>
              </div>
              {windowInfo?.deadlineLabel ? (
                <div>
                  <dt>Encerramento</dt>
                  <dd>{windowInfo.deadlineLabel}</dd>
                </div>
              ) : null}
            </dl>
          </section>
        </div>
      ) : null}
    </div>
  );
}
