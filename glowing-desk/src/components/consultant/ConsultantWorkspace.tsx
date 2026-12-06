"use client";

import dynamic from "next/dynamic";
import { MessageSquare } from "lucide-react";
import { ClientDossierPanel } from "@/components/consultant/ClientDossierPanel";
import { type Props, useConsultantWorkspace } from "./useConsultantWorkspace";
import { ConversationPane } from "./ConversationPane";
import { ConversationQueue } from "./ConversationQueue";
import { ValidationsTab } from "./ValidationsTab";

/*
 * Diálogos que não aparecem na primeira tela: carregados sob demanda (next/dynamic)
 * e montados só a partir da primeira abertura (os preloads ficam no hook).
 */
const QuickRepliesManager = dynamic(
  () =>
    import("@/components/consultant/QuickRepliesManager").then(
      (m) => m.QuickRepliesManager,
    ),
  { ssr: false },
);
const TransferDialog = dynamic(
  () =>
    import("@/components/consultant/TransferDialog").then(
      (m) => m.TransferDialog,
    ),
  { ssr: false },
);

/**
 * Painel de atendimentos. O estado e as ações ficam em useConsultantWorkspace;
 * as colunas (fila, conversa, dossiê) e a aba de validações são componentes de apresentação.
 */
export function ConsultantWorkspace(props: Props) {
  const vm = useConsultantWorkspace(props);
  const {
    actionBusy,
    activeTab,
    composerMode,
    currentConsultantId,
    dossier,
    dossierBtnRef,
    dossierDrawerOpen,
    dossierError,
    handleDossierUpdate,
    handleInsertColorFromDossier,
    handleTransferConfirm,
    isAdmin,
    knownTags,
    liveStatus,
    loadDossier,
    loadingDossier,
    mobileDetailOpen,
    pendingCount,
    quickBtnRef,
    quickManagerMounted,
    quickManagerOpen,
    quickReplyRecords,
    selectedId,
    selectedThread,
    serverNow,
    setActiveTab,
    setDossierDrawerOpen,
    setQuickManagerOpen,
    setQuickReplyRecords,
    setTransferOpen,
    transferBtnRef,
    transferError,
    transferMounted,
    transferOpen,
    transferOptions,
    validationPendingCount,
    visibleCountLabel,
  } = vm;

  return (
    <section
      id="conteudo"
      tabIndex={-1}
      className={
        activeTab === "conversations"
          ? "p2-consultant-shell p2-consultant-shell--wide"
          : "shell p2-consultant-page__shell"
      }
    >
      <header className="p2-consultant-page__head">
        <div>
          <p className="dash-leituras__eyebrow">Painel da consultora</p>
          <h1 className="font-display p2-consultant-page__title">
            Atendimentos
          </h1>
        </div>
        <div
          className="p2-desk__tabs"
          role="tablist"
          aria-label="Áreas de atendimento"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "conversations"}
            className={`p2-desk__tab${activeTab === "conversations" ? " p2-desk__tab--on" : ""}`}
            onClick={() => setActiveTab("conversations")}
          >
            <MessageSquare size={16} aria-hidden />
            <span>Conversas</span>
            {pendingCount > 0 ? (
              <span
                className="p2-desk__tab-count"
                aria-label={`${pendingCount} conversas aguardando resposta`}
              >
                {visibleCountLabel}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "validations"}
            className={`p2-desk__tab${activeTab === "validations" ? " p2-desk__tab--on" : ""}`}
            onClick={() => setActiveTab("validations")}
          >
            <span>Validações de cartela</span>
            {validationPendingCount > 0 ? (
              <span
                className="p2-desk__tab-count"
                aria-label={`${validationPendingCount} cartelas a validar`}
              >
                {validationPendingCount > 99 ? "99+" : validationPendingCount}
              </span>
            ) : null}
          </button>
        </div>
      </header>

      <div className="p2-desk">
        {/* Status acessível discreto (anunciado uma vez) */}
        <p className="sr-only" role="status" aria-live="polite">
          {liveStatus}
        </p>

        {activeTab === "conversations" ? (
          <div
            className={`p2-desk-pro${mobileDetailOpen ? " p2-desk-pro--mobile-detail" : ""}`}
          >
            {/* COLUNA 1: FILA */}
            <ConversationQueue vm={vm} />

            {/* COLUNA 2: CONVERSA */}
            <ConversationPane vm={vm} />

            {/* COLUNA 3: DOSSIÊ (desktop >= 1280px) */}
            <aside
              className="p2-desk-pro__dossier"
              aria-label="Dossiê da cliente"
            >
              <ClientDossierPanel
                thread={selectedThread}
                dossier={dossier}
                serverNow={serverNow}
                loading={loadingDossier}
                error={dossierError}
                composerMode={composerMode}
                composerDisabled={Boolean(selectedThread?.archivedAt)}
                currentConsultantId={currentConsultantId}
                isAdmin={isAdmin}
                knownTags={knownTags}
                onRetry={() => {
                  if (selectedId) void loadDossier(selectedId);
                }}
                onInsertColor={handleInsertColorFromDossier}
                onDossierUpdate={handleDossierUpdate}
              />
            </aside>
          </div>
        ) : (
          <ValidationsTab vm={vm} />
        )}
      </div>

      {/* Gaveta lateral de Dossiê (< 1280px) */}
      {dossierDrawerOpen ? (
        <div
          className="p2-drawer-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setDossierDrawerOpen(false);
              window.requestAnimationFrame(() =>
                dossierBtnRef.current?.focus(),
              );
            }
          }}
        >
          <div
            className="p2-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dossier-drawer-title"
          >
            <ClientDossierPanel
              thread={selectedThread}
              dossier={dossier}
              serverNow={serverNow}
              loading={loadingDossier}
              error={dossierError}
              composerMode={composerMode}
              composerDisabled={Boolean(selectedThread?.archivedAt)}
              currentConsultantId={currentConsultantId}
              isAdmin={isAdmin}
              knownTags={knownTags}
              isDrawer
              onCloseDrawer={() => {
                setDossierDrawerOpen(false);
                window.requestAnimationFrame(() =>
                  dossierBtnRef.current?.focus(),
                );
              }}
              onRetry={() => {
                if (selectedId) void loadDossier(selectedId);
              }}
              onInsertColor={handleInsertColorFromDossier}
              onDossierUpdate={handleDossierUpdate}
            />
          </div>
        </div>
      ) : null}

      {/* Gerenciar respostas rápidas */}
      {quickManagerMounted ? (
        <QuickRepliesManager
          open={quickManagerOpen}
          records={quickReplyRecords}
          currentConsultantId={currentConsultantId}
          isAdmin={isAdmin}
          onChange={setQuickReplyRecords}
          onClose={() => {
            setQuickManagerOpen(false);
            window.requestAnimationFrame(() => quickBtnRef.current?.focus());
          }}
        />
      ) : null}

      {/* Diálogo Encaminhar conversa */}
      {transferMounted ? (
        <TransferDialog
          open={transferOpen}
          options={transferOptions}
          busy={actionBusy}
          error={transferError}
          onClose={() => {
            setTransferOpen(false);
            window.requestAnimationFrame(() => transferBtnRef.current?.focus());
          }}
          onConfirm={(toId, note) => void handleTransferConfirm(toId, note)}
        />
      ) : null}
    </section>
  );
}
