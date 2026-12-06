"use client";

import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  PanelRight,
  UserCheck,
  X,
} from "lucide-react";
import Link from "next/link";
import { preloadTransferDialog } from "./useConsultantWorkspace";
import type { ConsultantWorkspaceVM } from "./useConsultantWorkspace";
import { ConversationComposer } from "./ConversationComposer";
import { ConversationHistory } from "./ConversationHistory";

/** Coluna 2: conversa selecionada (cabeçalho, histórico e compositor). */
export function ConversationPane({ vm }: { vm: ConsultantWorkspaceVM }) {
  const {
    actionBusy,
    actionError,
    archiveConfirmOpen,
    closeMobileDetail,
    dossierBtnRef,
    handleArchiveToggle,
    handleAssign,
    selectedOutOfFilter,
    selectedThread,
    selectedWindowBadge,
    setActionError,
    setArchiveConfirmOpen,
    setDossierDrawerOpen,
    setFilter,
    setTransferError,
    setTransferOpen,
    suggestedFilterForSelected,
    transferBtnRef,
  } = vm;

  return (
    <section className="p2-desk-pro__chat" aria-label="Conversa selecionada">
      {!selectedThread ? (
        <div className="p2-desk__empty p2-desk__empty--center">
          <p>Selecione uma conversa para ver as mensagens.</p>
        </div>
      ) : (
        <div className="p2-desk-pro__chat-inner">
          <header className="p2-desk-pro__chat-head">
            <button
              type="button"
              className="p2-desk__back-mobile"
              onClick={closeMobileDetail}
            >
              <ArrowLeft size={16} aria-hidden />
              <span>Voltar para conversas</span>
            </button>

            {selectedOutOfFilter && suggestedFilterForSelected ? (
              <div className="p2-desk-pro__filter-notice">
                <span>Esta conversa saiu do filtro atual.</span>
                <button
                  type="button"
                  className="p2-desk-pro__filter-jump"
                  onClick={() => setFilter(suggestedFilterForSelected.id)}
                >
                  Ver em {suggestedFilterForSelected.label}
                </button>
              </div>
            ) : null}

            <div className="p2-desk-pro__head-row">
              <div className="p2-desk-pro__head-identity">
                <h2 className="p2-desk-pro__client-name font-display">
                  {selectedThread.clientName}
                </h2>
                <p className="p2-desk-pro__head-sub">
                  <span>{selectedThread.seasonName || "Sem estação"}</span>
                  <span aria-hidden>·</span>
                  <span>
                    {selectedThread.assignedConsultantName || "Sem responsável"}
                  </span>
                </p>
                {selectedWindowBadge ? (
                  <span
                    title={selectedWindowBadge.title}
                    className={`p2-desk-pro__window-tag p2-desk-pro__window-tag--${selectedWindowBadge.tone}`}
                  >
                    {selectedWindowBadge.label}
                  </span>
                ) : null}
              </div>

              <div className="p2-desk-pro__head-actions">
                <button
                  ref={dossierBtnRef}
                  type="button"
                  className="p2-btn p2-btn--secondary p2-desk-pro__dossier-toggle"
                  onClick={() => setDossierDrawerOpen(true)}
                >
                  <PanelRight size={15} aria-hidden />
                  <span>Dossiê</span>
                </button>

                {!selectedThread.archivedAt &&
                !selectedThread.assignedConsultantId ? (
                  <button
                    type="button"
                    className="p2-btn p2-btn--secondary"
                    disabled={actionBusy}
                    onClick={() => void handleAssign()}
                  >
                    <UserCheck size={15} aria-hidden />
                    <span>Assumir</span>
                  </button>
                ) : null}

                {!selectedThread.archivedAt ? (
                  <button
                    ref={transferBtnRef}
                    type="button"
                    className="p2-btn p2-btn--secondary"
                    disabled={actionBusy}
                    onPointerEnter={preloadTransferDialog}
                    onFocus={preloadTransferDialog}
                    onClick={() => {
                      setTransferError("");
                      setTransferOpen(true);
                    }}
                  >
                    <ArrowRight size={15} aria-hidden />
                    <span>Encaminhar</span>
                  </button>
                ) : null}

                {selectedThread.archivedAt ? (
                  <button
                    type="button"
                    className="p2-btn p2-btn--secondary"
                    disabled={actionBusy}
                    onClick={() => void handleArchiveToggle("unarchive")}
                  >
                    <ArchiveRestore size={15} aria-hidden />
                    <span>Reabrir</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="p2-btn p2-btn--secondary"
                    disabled={actionBusy}
                    onClick={() => setArchiveConfirmOpen(true)}
                  >
                    <Archive size={15} aria-hidden />
                    <span>Arquivar</span>
                  </button>
                )}

                <Link
                  href={`/reviews/${selectedThread.analysisId}`}
                  className="p2-btn p2-btn--secondary"
                >
                  <ExternalLink size={15} aria-hidden />
                  <span>Abrir validação</span>
                </Link>
              </div>
            </div>

            {actionError ? (
              <div className="p2-desk-pro__action-error" role="alert">
                <span>{actionError}</span>
                <button
                  type="button"
                  className="p2-icon-btn"
                  aria-label="Fechar aviso"
                  onClick={() => setActionError("")}
                >
                  <X size={14} aria-hidden />
                </button>
              </div>
            ) : null}

            {archiveConfirmOpen ? (
              <div
                className="p2-desk-pro__archive-confirm"
                role="alertdialog"
                aria-label="Confirmar arquivamento"
              >
                <span>
                  Arquivar esta conversa? O histórico permanece disponível em
                  Arquivadas.
                </span>
                <div className="p2-desk-pro__archive-actions">
                  <button
                    type="button"
                    className="p2-btn p2-btn--secondary"
                    disabled={actionBusy}
                    onClick={() => setArchiveConfirmOpen(false)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="p2-btn p2-btn--primary"
                    disabled={actionBusy}
                    onClick={() => void handleArchiveToggle("archive")}
                  >
                    Confirmar
                  </button>
                </div>
              </div>
            ) : null}
          </header>

          {/* HISTÓRICO */}
          <ConversationHistory vm={vm} selectedThread={selectedThread} />

          {/* COMPOSITOR */}
          <ConversationComposer vm={vm} selectedThread={selectedThread} />
        </div>
      )}
    </section>
  );
}
