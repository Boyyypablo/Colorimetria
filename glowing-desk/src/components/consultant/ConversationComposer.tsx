"use client";

import {
  AlertTriangle,
  ArchiveRestore,
  ImagePlus,
  Lock,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { MAX_ATTACHMENTS_PER_MESSAGE } from "@/lib/desk/attachments";
import { InfoPopover } from "@/components/ui/InfoPopover";
import { PUBLIC_COMPOSER_PRIVACY_HINT } from "@/lib/desk/pii-filter";
import { preloadQuickRepliesManager } from "./useConsultantWorkspace";
import type { ConsultantWorkspaceVM } from "./useConsultantWorkspace";

/** Compositor: resposta à cliente ou nota interna, anexos e respostas rápidas. */
export function ConversationComposer({
  vm,
  selectedThread,
}: {
  vm: ConsultantWorkspaceVM;
  selectedThread: NonNullable<ConsultantWorkspaceVM["selectedThread"]>;
}) {
  const {
    actionBusy,
    attachmentNotice,
    canSendCurrent,
    clientChatClosed,
    closeQuickMenu,
    closedBannerText,
    closedShortLabel,
    composerError,
    composerMode,
    currentDraft,
    fileInputRef,
    handleArchiveToggle,
    handleComposerSubmit,
    handleQuickMenuKeyDown,
    handleRemoveFile,
    handleSelectFiles,
    handleTextareaKeyDown,
    insertTextIntoReply,
    openQuickMenu,
    quickBtnRef,
    quickFocusIdx,
    quickItemRefs,
    quickMenuOpen,
    quickReplies,
    sending,
    setComposerError,
    setComposerMode,
    setQuickManagerOpen,
    setQuickMenuOpen,
    textareaRef,
    updateDraft,
  } = vm;

  return (
    <>
      {selectedThread.archivedAt ? (
        <div className="p2-desk-pro__archived-bar">
          <span>
            Esta conversa está arquivada. Reabra para enviar novas mensagens.
          </span>
          <button
            type="button"
            className="p2-btn p2-btn--primary"
            disabled={actionBusy}
            onClick={() => void handleArchiveToggle("unarchive")}
          >
            <ArchiveRestore size={15} aria-hidden />
            <span>Reabrir</span>
          </button>
        </div>
      ) : (
        <form
          className={`p2-desk-pro__composer${composerMode === "internal_note" ? " p2-desk-pro__composer--note" : ""}`}
          onSubmit={handleComposerSubmit}
        >
          <div className="p2-desk-pro__composer-bar">
            <div
              className="p2-desk-pro__mode-switch"
              role="group"
              aria-label="Modo de envio"
            >
              <button
                type="button"
                className={`p2-desk-pro__mode-btn${composerMode === "reply" ? " p2-desk-pro__mode-btn--on" : ""}`}
                aria-pressed={composerMode === "reply"}
                onClick={() => {
                  setComposerMode("reply");
                  setComposerError("");
                }}
              >
                Responder
              </button>
              <button
                type="button"
                className={`p2-desk-pro__mode-btn p2-desk-pro__mode-btn--note${composerMode === "internal_note" ? " p2-desk-pro__mode-btn--on" : ""}`}
                aria-pressed={composerMode === "internal_note"}
                onClick={() => {
                  setComposerMode("internal_note");
                  setQuickMenuOpen(false);
                  setComposerError("");
                }}
              >
                <Lock size={13} aria-hidden />
                <span>Nota interna</span>
              </button>
            </div>

            <div className="p2-desk-pro__composer-tools">
              {composerMode === "reply" ? (
                <>
                  <div className="p2-desk-pro__quick-wrap">
                    <button
                      ref={quickBtnRef}
                      type="button"
                      className="p2-desk-pro__tool-btn"
                      aria-haspopup="menu"
                      aria-expanded={quickMenuOpen}
                      onClick={() =>
                        quickMenuOpen ? closeQuickMenu() : openQuickMenu()
                      }
                      onKeyDown={(e) => {
                        if (e.key === "ArrowDown" && !quickMenuOpen) {
                          e.preventDefault();
                          openQuickMenu();
                        }
                      }}
                    >
                      <Sparkles size={15} aria-hidden />
                      <span className="p2-desk-pro__tool-label">
                        Respostas rápidas
                      </span>
                    </button>
                    {quickMenuOpen ? (
                      <div
                        className="p2-desk-pro__quick-menu"
                        role="menu"
                        aria-label="Modelos de respostas rápidas"
                        onKeyDown={handleQuickMenuKeyDown}
                      >
                        {quickReplies.length === 0 ? (
                          <p className="p2-desk-pro__quick-empty">
                            Nenhuma resposta rápida ainda.
                          </p>
                        ) : null}
                        {quickReplies.map((tpl, idx) => (
                          <button
                            key={tpl.id}
                            ref={(el) => {
                              quickItemRefs.current[idx] = el;
                            }}
                            type="button"
                            role="menuitem"
                            tabIndex={idx === quickFocusIdx ? 0 : -1}
                            className="p2-desk-pro__quick-item"
                            onClick={() => {
                              closeQuickMenu(false);
                              insertTextIntoReply(
                                tpl.body,
                                "paragraph",
                                "Resposta rápida inserida",
                              );
                            }}
                          >
                            <strong>
                              {tpl.label}
                              {tpl.shared ? (
                                <span className="p2-desk-pro__quick-badge">
                                  equipe
                                </span>
                              ) : null}
                            </strong>
                            <span>{tpl.body}</span>
                          </button>
                        ))}
                        <button
                          type="button"
                          role="menuitem"
                          tabIndex={-1}
                          className="p2-desk-pro__quick-manage"
                          onPointerEnter={preloadQuickRepliesManager}
                          onFocus={preloadQuickRepliesManager}
                          onClick={() => {
                            closeQuickMenu(false);
                            setQuickManagerOpen(true);
                          }}
                        >
                          <Settings2 size={14} aria-hidden />
                          <span>Gerenciar respostas rápidas</span>
                        </button>
                      </div>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    className="p2-desk-pro__tool-btn"
                    disabled={
                      sending ||
                      currentDraft.files.length >= MAX_ATTACHMENTS_PER_MESSAGE
                    }
                    aria-label={`Adicionar imagens (${currentDraft.files.length} de ${MAX_ATTACHMENTS_PER_MESSAGE})`}
                    title="Adicionar imagens"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <ImagePlus size={15} aria-hidden />
                    <span className="p2-desk-pro__tool-label">Imagem</span>
                    {currentDraft.files.length > 0 ? (
                      <span className="p2-desk-pro__tool-count" aria-hidden>
                        {currentDraft.files.length}/
                        {MAX_ATTACHMENTS_PER_MESSAGE}
                      </span>
                    ) : null}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="sr-only"
                    onChange={handleSelectFiles}
                  />
                </>
              ) : null}

              {composerMode === "reply" && clientChatClosed ? (
                <InfoPopover
                  tone="warning"
                  placement="top-end"
                  label={`${closedShortLabel}. ${closedBannerText}`}
                  trigger={
                    <>
                      <AlertTriangle size={14} aria-hidden />
                      <span>{closedShortLabel}</span>
                    </>
                  }
                >
                  {closedBannerText}
                </InfoPopover>
              ) : null}
            </div>
          </div>

          <label htmlFor="consultant-composer-input" className="sr-only">
            {composerMode === "reply"
              ? "Mensagem para a cliente"
              : "Escreva uma nota para a equipe"}
          </label>
          <textarea
            ref={textareaRef}
            id="consultant-composer-input"
            className="p2-care__textarea p2-desk-pro__textarea"
            rows={2}
            maxLength={2000}
            value={
              composerMode === "reply" ? currentDraft.reply : currentDraft.note
            }
            onChange={(e) => {
              const val = e.target.value;
              updateDraft(selectedThread.id, (d) =>
                composerMode === "reply"
                  ? { ...d, reply: val, replyKey: null }
                  : { ...d, note: val, noteKey: null },
              );
            }}
            onKeyDown={handleTextareaKeyDown}
            placeholder={
              composerMode === "reply"
                ? "Escreva sua orientação para a cliente…"
                : "Nota interna — só a equipe vê…"
            }
          />

          {composerMode === "reply" && currentDraft.files.length > 0 ? (
            <div className="p2-desk-pro__draft-files">
              <div className="p2-desk-pro__draft-thumbs">
                {currentDraft.files.map((item) => (
                  <div key={item.id} className="p2-desk-pro__draft-thumb">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="p2-desk-pro__draft-img"
                    />
                    <button
                      type="button"
                      className="p2-desk-pro__draft-remove"
                      aria-label={`Remover ${item.file.name}`}
                      onClick={() => handleRemoveFile(item.id)}
                    >
                      <X size={12} aria-hidden />
                    </button>
                  </div>
                ))}
              </div>
              <p className="p2-desk-pro__draft-hint">
                Escolha imagens sem dados de contato visíveis.
              </p>
            </div>
          ) : null}

          {attachmentNotice ? (
            <p className="p2-care__send-error" role="status">
              {attachmentNotice}
            </p>
          ) : null}

          {composerError ? (
            <p className="p2-care__send-error" role="alert">
              {composerError}
            </p>
          ) : null}

          <div className="p2-desk-pro__composer-foot">
            <div className="p2-desk-pro__composer-meta">
              {composerMode === "reply" ? (
                <InfoPopover
                  label={`Privacidade: ${PUBLIC_COMPOSER_PRIVACY_HINT}`}
                  trigger={<ShieldCheck size={15} aria-hidden />}
                >
                  {PUBLIC_COMPOSER_PRIVACY_HINT}
                </InfoPopover>
              ) : (
                <span className="p2-desk-pro__note-tag">
                  <Lock size={13} aria-hidden />
                  Só a equipe vê
                </span>
              )}
              <span className="p2-care__char-count">
                {
                  (composerMode === "reply"
                    ? currentDraft.reply
                    : currentDraft.note
                  ).length
                }{" "}
                / 2000
              </span>
              {composerMode === "reply" ? (
                <span className="p2-desk-pro__shortcut">
                  Ctrl + Enter envia
                </span>
              ) : null}
            </div>

            <button
              type="submit"
              className={
                composerMode === "internal_note"
                  ? "p2-btn p2-btn--espresso"
                  : "p2-btn p2-btn--primary"
              }
              disabled={sending || !canSendCurrent}
            >
              {composerMode === "internal_note" ? (
                <>
                  <Lock size={15} aria-hidden />
                  <span>{sending ? "Salvando…" : "Salvar nota interna"}</span>
                </>
              ) : (
                <>
                  <Send size={15} aria-hidden />
                  <span>
                    {sending
                      ? "Enviando…"
                      : clientChatClosed
                        ? "Enviar mesmo assim"
                        : "Enviar resposta"}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </>
  );
}
