"use client";

import { Bell, BellOff, Clock, Search, Volume2, VolumeX } from "lucide-react";
import {
  formatDeskAccessChip,
  formatRelativeWait,
} from "@/lib/desk/chat-window";
import { formatShortDate } from "./useConsultantWorkspace";
import type { ConsultantWorkspaceVM } from "./useConsultantWorkspace";

/** Coluna 1: fila de conversas (filtros, busca, lista e paginação). */
export function ConversationQueue({ vm }: { vm: ConsultantWorkspaceVM }) {
  const {
    emptyListCopy,
    filter,
    knownTags,
    loadMoreConversations,
    loadingMore,
    nextCursor,
    notifyEnabled,
    nowDate,
    onlyMineOrUnassigned,
    openConversation,
    pendingCount,
    queueHeadingRef,
    refreshQueue,
    rowRefs,
    searchQuery,
    selectedId,
    setFilter,
    setOnlyMineOrUnassigned,
    setSearchQuery,
    setTagFilter,
    soundEnabled,
    soundWarning,
    syncState,
    tagFilter,
    toggleNotify,
    toggleSound,
    visibleConversations,
    visibleCountLabel,
  } = vm;

  return (
    <aside className="p2-desk-pro__queue" aria-label="Fila de conversas">
      <h2 ref={queueHeadingRef} tabIndex={-1} className="sr-only">
        Fila de conversas
      </h2>

      <div
        className="p2-desk-pro__filters-grid"
        role="group"
        aria-label="Filtrar conversas"
      >
        <button
          type="button"
          className={`p2-desk-pro__filter-btn${filter === "pending" ? " p2-desk-pro__filter-btn--on" : ""}`}
          aria-pressed={filter === "pending"}
          aria-label={`A responder (${pendingCount})`}
          onClick={() => setFilter("pending")}
        >
          <span>A responder</span>
          <span className="p2-desk-pro__filter-badge" aria-hidden>
            {visibleCountLabel}
          </span>
        </button>
        <button
          type="button"
          className={`p2-desk-pro__filter-btn${filter === "all" ? " p2-desk-pro__filter-btn--on" : ""}`}
          aria-pressed={filter === "all"}
          onClick={() => setFilter("all")}
        >
          Todas
        </button>
        <button
          type="button"
          className={`p2-desk-pro__filter-btn${filter === "answered" ? " p2-desk-pro__filter-btn--on" : ""}`}
          aria-pressed={filter === "answered"}
          onClick={() => setFilter("answered")}
        >
          Respondidas
        </button>
        <button
          type="button"
          className={`p2-desk-pro__filter-btn${filter === "archived" ? " p2-desk-pro__filter-btn--on" : ""}`}
          aria-pressed={filter === "archived"}
          onClick={() => setFilter("archived")}
        >
          Arquivadas
        </button>
      </div>

      <label className="p2-desk__search">
        <Search size={15} aria-hidden />
        <span className="sr-only">
          Buscar por nome, cartela ou texto das mensagens
        </span>
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Buscar nome, cartela ou mensagem…"
        />
      </label>

      <div className="p2-desk__queue-options">
        <label className="p2-desk__mine-toggle">
          <input
            type="checkbox"
            checked={onlyMineOrUnassigned}
            onChange={(e) => setOnlyMineOrUnassigned(e.target.checked)}
          />
          <span>Minhas e sem responsável</span>
        </label>
        {knownTags.length > 0 || tagFilter ? (
          <label className="p2-desk__tag-filter">
            <span className="sr-only">Filtrar por etiqueta</span>
            <select
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
            >
              <option value="">Todas as etiquetas</option>
              {knownTags.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      <div className="p2-desk-pro__sync-bar">
        <div className="p2-desk-pro__sync-state">
          <span
            className={`p2-desk-pro__sync-dot p2-desk-pro__sync-dot--${syncState}`}
            aria-hidden
          />
          <span>
            {syncState === "live"
              ? "Atualização ao vivo"
              : syncState === "offline"
                ? "Sem conexão"
                : "Atualização atrasada"}
          </span>
          {syncState !== "live" ? (
            <button
              type="button"
              className="p2-desk-pro__sync-refresh"
              onClick={() => void refreshQueue()}
            >
              Atualizar
            </button>
          ) : null}
        </div>

        <span className="p2-desk-pro__alert-btns">
          <button
            type="button"
            className={`p2-desk-pro__sound-btn${notifyEnabled ? " p2-desk-pro__sound-btn--on" : ""}`}
            aria-pressed={notifyEnabled}
            aria-label={
              notifyEnabled
                ? "Desativar notificações do navegador"
                : "Ativar notificações do navegador"
            }
            title={
              notifyEnabled
                ? "Desativar notificações do navegador"
                : "Avisar com a aba em segundo plano"
            }
            onClick={() => void toggleNotify()}
          >
            {notifyEnabled ? (
              <Bell size={17} aria-hidden />
            ) : (
              <BellOff size={17} aria-hidden />
            )}
          </button>
          <button
            type="button"
            className={`p2-desk-pro__sound-btn${soundEnabled ? " p2-desk-pro__sound-btn--on" : ""}`}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? "Silenciar avisos" : "Ativar som"}
            title={soundEnabled ? "Silenciar avisos" : "Ativar som"}
            onClick={toggleSound}
          >
            {soundEnabled ? (
              <Volume2 size={17} aria-hidden />
            ) : (
              <VolumeX size={17} aria-hidden />
            )}
          </button>
        </span>
      </div>

      {soundWarning ? (
        <p className="p2-desk-pro__sound-warn" role="status">
          {soundWarning}
        </p>
      ) : null}

      <div className="p2-desk-pro__list-scroll">
        {visibleConversations.length === 0 ? (
          <div className="p2-desk__empty">
            <p className="p2-desk__empty-title">{emptyListCopy.title}</p>
            <p className="p2-desk__empty-hint">{emptyListCopy.hint}</p>
            {emptyListCopy.canClearSearch ? (
              <button
                type="button"
                className="p2-btn p2-btn--secondary"
                onClick={() => {
                  setSearchQuery("");
                  setTagFilter("");
                }}
              >
                Limpar busca
              </button>
            ) : null}
          </div>
        ) : (
          <ul className="p2-desk__list">
            {visibleConversations.map((item) => {
              const isSelected = item.id === selectedId;
              const waitText =
                item.hasPendingReply && item.waitingSince
                  ? formatRelativeWait(item.waitingSince, nowDate)
                  : formatShortDate(item.lastMessageAt);
              const timeIso =
                (item.hasPendingReply && item.waitingSince) ||
                item.lastMessageAt ||
                undefined;
              return (
                <li key={item.id}>
                  <button
                    ref={(el) => {
                      if (el) rowRefs.current.set(item.id, el);
                      else rowRefs.current.delete(item.id);
                    }}
                    type="button"
                    aria-current={isSelected ? "true" : undefined}
                    className={`p2-desk__row${isSelected ? " p2-desk__row--on" : ""}`}
                    onClick={() => openConversation(item.id)}
                  >
                    <div className="p2-desk__row-top">
                      <span className="p2-desk__row-name">
                        {item.clientName}
                        {item.premium ? (
                          <span
                            className="desk-premium-badge"
                            title="Premium: combinar videochamada de 30 min"
                          >
                            Premium
                          </span>
                        ) : null}
                      </span>
                      {timeIso ? (
                        <time
                          dateTime={timeIso}
                          title={formatShortDate(timeIso)}
                          className="p2-desk__row-time"
                        >
                          {waitText}
                        </time>
                      ) : null}
                    </div>

                    <p className="p2-desk__row-sub">
                      {item.seasonName || "Cartela em andamento"} ·{" "}
                      {item.assignedConsultantName || "Sem responsável"}
                    </p>

                    {(() => {
                      const chip = formatDeskAccessChip(
                        {
                          accessReason: item.accessReason,
                          trialEndsAt: item.trialEndsAt,
                        },
                        { now: nowDate, locale: "pt" },
                      );
                      if (chip.tone === "none" || !chip.fullLabel) {
                        return null;
                      }
                      const toneStyle = `desk-access-chip desk-access-chip--${
                        chip.tone === "urgent" || chip.tone === "expired"
                          ? chip.tone
                          : "active"
                      }`;
                      return (
                        <div className="mt-1">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] font-medium leading-tight ${toneStyle}`}
                            aria-label={chip.fullLabel}
                            title={chip.deadlineLabel || chip.fullLabel}
                          >
                            {chip.tone === "urgent" ? (
                              <Clock size={11} aria-hidden />
                            ) : null}
                            <span className="hidden sm:inline">
                              {chip.fullLabel}
                            </span>
                            <span className="sm:hidden">
                              {chip.compactLabel}
                            </span>
                          </span>
                        </div>
                      );
                    })()}

                    {item.lastMessagePreview ? (
                      <p className="p2-desk__row-preview">
                        {item.lastMessagePreview}
                      </p>
                    ) : null}

                    <div className="p2-desk__row-badges">
                      {item.hasPendingReply ? (
                        <span className="p2-desk__pill p2-desk__pill--pending">
                          Resposta pendente
                        </span>
                      ) : null}
                      {item.hasUnreadFromClient ? (
                        <span className="p2-desk__pill p2-desk__pill--new">
                          {item.unreadForConsultant > 1
                            ? `${item.unreadForConsultant} novas mensagens`
                            : "Nova mensagem da cliente"}
                        </span>
                      ) : null}
                      {item.endingSoon ? (
                        <span className="p2-desk__pill p2-desk__pill--urgent">
                          <Clock size={12} aria-hidden />
                          Encerra em breve
                        </span>
                      ) : null}
                      {(item.tags ?? []).map((tag) => (
                        <span key={tag} className="p2-tag p2-tag--row">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {nextCursor && filter !== "pending" ? (
          <div className="p2-desk__load-more">
            <button
              type="button"
              className="p2-btn p2-btn--secondary"
              disabled={loadingMore}
              onClick={() => void loadMoreConversations()}
            >
              {loadingMore ? "Carregando…" : "Carregar mais conversas"}
            </button>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
