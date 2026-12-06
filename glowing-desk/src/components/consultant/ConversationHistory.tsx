"use client";

import {
  ArrowDown,
  ArrowRight,
  CheckCheck,
  Lock,
  RefreshCw,
} from "lucide-react";
import { formatDayDividerLabel } from "@/lib/desk/chat-window";
import { SafeMessageContent } from "@/components/desk/SafeMessageContent";
import { formatTimeOnly } from "./useConsultantWorkspace";
import type { ConsultantWorkspaceVM } from "./useConsultantWorkspace";

/** Histórico de mensagens da conversa selecionada. */
export function ConversationHistory({
  vm,
  selectedThread,
}: {
  vm: ConsultantWorkspaceVM;
  selectedThread: NonNullable<ConsultantWorkspaceVM["selectedThread"]>;
}) {
  const {
    clientLastReadAt,
    detailError,
    hasNewBelow,
    hasOlder,
    isNearBottom,
    loadOlderMessages,
    loadThreadDetail,
    loadingDetail,
    loadingOlder,
    messages,
    messagesScrollRef,
    nowDate,
    scrollToBottom,
    setHasNewBelow,
  } = vm;

  return (
    <div className="p2-desk-pro__history-wrap">
      <div
        ref={messagesScrollRef}
        className="p2-desk-pro__messages"
        onScroll={() => {
          if (hasNewBelow && isNearBottom()) {
            setHasNewBelow(false);
          }
        }}
      >
        {loadingDetail && messages.length === 0 ? (
          <p className="p2-care__empty">Abrindo conversa…</p>
        ) : detailError && messages.length === 0 ? (
          <div className="p2-care__error-box" role="alert">
            <span>Não foi possível carregar o histórico.</span>
            <button
              type="button"
              className="p2-btn p2-btn--secondary"
              onClick={() => void loadThreadDetail(selectedThread.id)}
            >
              <RefreshCw size={14} aria-hidden />
              <span>Tentar de novo</span>
            </button>
          </div>
        ) : messages.length === 0 ? (
          <p className="p2-care__empty">
            Ainda não há mensagens nesta conversa.
          </p>
        ) : (
          <>
            {hasOlder ? (
              <div className="p2-desk-pro__older">
                <button
                  type="button"
                  className="p2-btn p2-btn--secondary p2-btn--sm"
                  disabled={loadingOlder}
                  onClick={() => void loadOlderMessages()}
                >
                  {loadingOlder ? "Carregando…" : "Ver mensagens anteriores"}
                </button>
              </div>
            ) : null}
            {messages.map((entry, idx) => {
              const dayLabel = formatDayDividerLabel(entry.createdAt, {
                now: nowDate,
              });
              const prevDayLabel =
                idx > 0
                  ? formatDayDividerLabel(messages[idx - 1]!.createdAt, {
                      now: nowDate,
                    })
                  : null;
              const showDay = dayLabel && dayLabel !== prevDayLabel;

              return (
                <div key={entry.id} className="p2-care__msg-group">
                  {showDay ? (
                    <div className="p2-desk-pro__day-divider">
                      <span>{dayLabel}</span>
                    </div>
                  ) : null}

                  {entry.kind === "transfer" ? (
                    <div className="p2-desk-pro__transfer-event">
                      <div className="p2-desk-pro__transfer-line">
                        <ArrowRight size={14} aria-hidden />
                        <span>
                          Encaminhada para <strong>{entry.toName}</strong>
                        </span>
                        <time
                          dateTime={entry.createdAt}
                          className="p2-care__bubble-time"
                        >
                          {formatTimeOnly(entry.createdAt)}
                        </time>
                      </div>
                      {entry.note ? (
                        <p className="p2-desk-pro__transfer-note">
                          <span className="p2-desk-pro__transfer-note-label">
                            Motivo interno:
                          </span>{" "}
                          {entry.note}
                        </p>
                      ) : null}
                    </div>
                  ) : entry.kind === "internal_note" ? (
                    <article className="p2-desk-pro__note-card">
                      <header className="p2-desk-pro__note-head">
                        <span className="p2-desk-pro__note-tag">
                          <Lock size={12} aria-hidden />
                          <span>Nota interna — invisível à cliente</span>
                        </span>
                        <span className="p2-desk-pro__note-meta">
                          {entry.authorName || "Equipe"} ·{" "}
                          <time dateTime={entry.createdAt}>
                            {formatTimeOnly(entry.createdAt)}
                          </time>
                        </span>
                      </header>
                      <p className="p2-care__bubble-body">{entry.body}</p>
                    </article>
                  ) : (
                    <article
                      className={`p2-care__bubble p2-care__bubble--${entry.kind === "client" ? "consultant" : "user"}`}
                    >
                      <header className="p2-care__bubble-meta">
                        <span className="p2-care__bubble-author">
                          {entry.authorName ||
                            (entry.kind === "client"
                              ? selectedThread.clientName
                              : "Consultora")}
                        </span>
                        <time
                          dateTime={entry.createdAt}
                          className="p2-care__bubble-time"
                        >
                          {formatTimeOnly(entry.createdAt)}
                        </time>
                      </header>
                      <SafeMessageContent
                        body={entry.body}
                        attachments={entry.attachments}
                      />
                      {entry.kind === "consultant" &&
                      clientLastReadAt &&
                      entry.createdAt <= clientLastReadAt ? (
                        <p className="p2-desk-pro__read-mark">
                          <CheckCheck size={12} aria-hidden />
                          <span>Lida pela cliente</span>
                        </p>
                      ) : null}
                    </article>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>

      {hasNewBelow ? (
        <button
          type="button"
          className="p2-desk-pro__jump-new"
          onClick={() => scrollToBottom("smooth")}
        >
          <ArrowDown size={14} aria-hidden />
          <span>Ir para novas mensagens</span>
        </button>
      ) : null}
    </div>
  );
}
