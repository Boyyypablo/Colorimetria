"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import {
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { ResilientPhoto } from "@/components/ui/ResilientPhoto";
import {
  formatChatWindow,
  formatDeskAccessChip,
  type ConsultantQueueItem,
} from "@/lib/desk/chat-window";
import type { ClientDossier, ClientNoteView } from "@/lib/desk/client-dossier";

type Props = {
  thread: ConsultantQueueItem | null;
  dossier: ClientDossier | null;
  serverNow: string | null;
  loading: boolean;
  error: boolean;
  composerMode: "reply" | "internal_note";
  composerDisabled: boolean;
  currentConsultantId: string;
  isAdmin: boolean;
  knownTags: string[];
  isDrawer?: boolean;
  onCloseDrawer?: () => void;
  onRetry: () => void;
  onInsertColor: (colorName: string) => void;
  onDossierUpdate: (next: ClientDossier) => void;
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

function formatMoney(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: currency || "BRL",
    }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency}`;
  }
}

function formatDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

async function readError(res: Response, fallback: string): Promise<string> {
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return data.error || fallback;
}

export function ClientDossierPanel({
  thread,
  dossier,
  serverNow,
  loading,
  error,
  composerMode,
  composerDisabled,
  currentConsultantId,
  isAdmin,
  knownTags,
  isDrawer = false,
  onCloseDrawer,
  onRetry,
  onInsertColor,
  onDossierUpdate,
}: Props) {
  const [bioExpanded, setBioExpanded] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [notePinned, setNotePinned] = useState(false);
  const [tagDraft, setTagDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [panelError, setPanelError] = useState("");
  const tagListId = useId();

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
    dossier?.memberSince ? `cliente desde ${formatDate(dossier.memberSince)}` : null,
  ].filter(Boolean);

  const longBio = Boolean(dossier?.about && dossier.about.length > 140);
  const displayedBio =
    dossier?.about && longBio && !bioExpanded
      ? `${dossier.about.slice(0, 140).trimEnd()}…`
      : dossier?.about;

  const clientId = dossier?.clientId ?? null;
  const tagSuggestions = knownTags.filter((t) => !dossier?.tags.includes(t));

  function replaceNotes(notes: ClientNoteView[]) {
    if (!dossier) return;
    const sorted = [...notes].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
    onDossierUpdate({ ...dossier, notes: sorted });
  }

  async function addNote(e: FormEvent) {
    e.preventDefault();
    if (!clientId || !dossier || busy) return;
    const body = noteDraft.trim();
    if (!body) return;
    setBusy(true);
    setPanelError("");
    try {
      const res = await fetch(`/api/clients/${clientId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body, pinned: notePinned }),
      });
      if (!res.ok) {
        setPanelError(await readError(res, "Não foi possível salvar a nota."));
        return;
      }
      const data = (await res.json()) as { note: ClientNoteView };
      replaceNotes([data.note, ...dossier.notes]);
      setNoteDraft("");
      setNotePinned(false);
    } catch {
      setPanelError("Falha de conexão ao salvar a nota.");
    } finally {
      setBusy(false);
    }
  }

  async function togglePin(note: ClientNoteView) {
    if (!clientId || !dossier || busy) return;
    setBusy(true);
    setPanelError("");
    try {
      const res = await fetch(`/api/clients/${clientId}/notes/${note.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned: !note.pinned }),
      });
      if (!res.ok) {
        setPanelError(await readError(res, "Não foi possível fixar a nota."));
        return;
      }
      const data = (await res.json()) as { note: ClientNoteView };
      replaceNotes(dossier.notes.map((n) => (n.id === note.id ? data.note : n)));
    } catch {
      setPanelError("Falha de conexão.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteNote(note: ClientNoteView) {
    if (!clientId || !dossier || busy) return;
    if (!window.confirm("Apagar esta nota da cliente?")) return;
    setBusy(true);
    setPanelError("");
    try {
      const res = await fetch(`/api/clients/${clientId}/notes/${note.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setPanelError(await readError(res, "Não foi possível apagar a nota."));
        return;
      }
      replaceNotes(dossier.notes.filter((n) => n.id !== note.id));
    } catch {
      setPanelError("Falha de conexão.");
    } finally {
      setBusy(false);
    }
  }

  async function changeTag(label: string, method: "POST" | "DELETE") {
    if (!clientId || !dossier || busy) return;
    const clean = label.trim();
    if (!clean) return;
    setBusy(true);
    setPanelError("");
    try {
      const res = await fetch(`/api/clients/${clientId}/tags`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: clean }),
      });
      if (!res.ok) {
        setPanelError(await readError(res, "Não foi possível salvar a etiqueta."));
        return;
      }
      const data = (await res.json()) as { tags: string[] };
      onDossierUpdate({ ...dossier, tags: data.tags });
      if (method === "POST") setTagDraft("");
    } catch {
      setPanelError("Falha de conexão.");
    } finally {
      setBusy(false);
    }
  }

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

          {panelError ? (
            <p className="p2-care__send-error" role="alert">
              {panelError}
            </p>
          ) : null}

          {/* Etiquetas */}
          {clientId ? (
            <section className="p2-dossier__section">
              <h3 className="p2-dossier__label">Etiquetas da equipe</h3>
              {dossier.tags.length > 0 ? (
                <ul className="p2-dossier__tags">
                  {dossier.tags.map((tag) => (
                    <li key={tag} className="p2-tag">
                      <span>{tag}</span>
                      <button
                        type="button"
                        className="p2-tag__remove"
                        aria-label={`Remover etiqueta ${tag}`}
                        disabled={busy}
                        onClick={() => void changeTag(tag, "DELETE")}
                      >
                        <X size={11} aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="p2-dossier__muted">Nenhuma etiqueta.</p>
              )}
              <form
                className="p2-dossier__inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void changeTag(tagDraft, "POST");
                }}
              >
                <label className="sr-only" htmlFor={`${tagListId}-input`}>
                  Nova etiqueta
                </label>
                <input
                  id={`${tagListId}-input`}
                  className="p2-dossier__input"
                  list={tagListId}
                  maxLength={32}
                  placeholder="Nova etiqueta (ex.: noiva)"
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                />
                <datalist id={tagListId}>
                  {tagSuggestions.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
                <button
                  type="submit"
                  className="p2-btn p2-btn--secondary p2-btn--sm"
                  disabled={busy || tagDraft.trim().length < 2}
                >
                  <Plus size={14} aria-hidden />
                  <span>Adicionar</span>
                </button>
              </form>
            </section>
          ) : null}

          {/* Notas da equipe sobre a cliente */}
          {clientId ? (
            <section className="p2-dossier__section">
              <h3 className="p2-dossier__label">
                Notas sobre a cliente{" "}
                <span className="p2-dossier__label-hint">
                  · valem para todas as análises dela
                </span>
              </h3>
              {dossier.notes.length > 0 ? (
                <ul className="p2-dossier__notes">
                  {dossier.notes.map((note) => {
                    const canDelete =
                      isAdmin || note.authorId === currentConsultantId;
                    return (
                      <li
                        key={note.id}
                        className={`p2-client-note${note.pinned ? " p2-client-note--pinned" : ""}`}
                      >
                        <p className="p2-client-note__body">{note.body}</p>
                        <div className="p2-client-note__meta">
                          <span>
                            {note.authorName || "Equipe"} ·{" "}
                            {formatDate(note.createdAt)}
                          </span>
                          <span className="p2-client-note__actions">
                            <button
                              type="button"
                              className="p2-icon-btn"
                              disabled={busy}
                              aria-label={note.pinned ? "Desafixar nota" : "Fixar nota no topo"}
                              title={note.pinned ? "Desafixar" : "Fixar no topo"}
                              onClick={() => void togglePin(note)}
                            >
                              {note.pinned ? (
                                <PinOff size={13} aria-hidden />
                              ) : (
                                <Pin size={13} aria-hidden />
                              )}
                            </button>
                            {canDelete ? (
                              <button
                                type="button"
                                className="p2-icon-btn"
                                disabled={busy}
                                aria-label="Apagar nota"
                                title="Apagar"
                                onClick={() => void deleteNote(note)}
                              >
                                <Trash2 size={13} aria-hidden />
                              </button>
                            ) : null}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="p2-dossier__muted">Nenhuma nota ainda.</p>
              )}
              <form className="p2-dossier__note-form" onSubmit={addNote}>
                <label className="sr-only" htmlFor={`${tagListId}-note`}>
                  Nova nota sobre a cliente
                </label>
                <textarea
                  id={`${tagListId}-note`}
                  className="p2-dossier__input"
                  rows={2}
                  maxLength={1000}
                  placeholder="Ex.: prefere tons discretos no trabalho"
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                />
                <div className="p2-dossier__note-form-foot">
                  <label className="p2-dossier__check">
                    <input
                      type="checkbox"
                      checked={notePinned}
                      onChange={(e) => setNotePinned(e.target.checked)}
                    />
                    <span>Fixar no topo</span>
                  </label>
                  <button
                    type="submit"
                    className="p2-btn p2-btn--secondary p2-btn--sm"
                    disabled={busy || !noteDraft.trim()}
                  >
                    Salvar nota
                  </button>
                </div>
              </form>
            </section>
          ) : null}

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

          {/* Objetivos, intenção e contexto */}
          <section className="p2-dossier__section">
            <h3 className="p2-dossier__label">O que ela pediu</h3>
            {dossier.goals.length > 0 ? (
              <ul className="p2-dossier__goal-list">
                {dossier.goals.map((g) => (
                  <li key={g} className="p2-tag p2-tag--soft">
                    {g}
                  </li>
                ))}
              </ul>
            ) : null}
            <dl className="p2-dossier__facts">
              <div>
                <dt>Intenção</dt>
                <dd>{dossier.intention || "Não informado"}</dd>
              </div>
              <div>
                <dt>Contexto</dt>
                <dd>{dossier.contextLabel || "Não informado"}</dd>
              </div>
            </dl>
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

            <dl className="p2-dossier__facts">
              {dossier.overrideSeasonName ? (
                <div>
                  <dt>Prevista pela análise</dt>
                  <dd>
                    {dossier.predictedSeasonName || "—"} → ajustada pela equipe
                  </dd>
                </div>
              ) : null}
              {dossier.analysisStatus ? (
                <div>
                  <dt>Validação</dt>
                  <dd>{dossier.analysisStatus}</dd>
                </div>
              ) : null}
              {dossier.confidence != null ? (
                <div>
                  <dt>Confiança da análise</dt>
                  <dd>{Math.round(dossier.confidence * 100)}%</dd>
                </div>
              ) : null}
              {dossier.undertoneLabel ? (
                <div>
                  <dt>Subtom</dt>
                  <dd>{dossier.undertoneLabel}</dd>
                </div>
              ) : null}
            </dl>

            {dossier.photoQualityNotes.length > 0 ? (
              <ul className="p2-dossier__photo-notes">
                {dossier.photoQualityNotes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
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
              {thread.premium ? (
                <div>
                  <dt>Plano</dt>
                  <dd>
                    <span className="desk-premium-badge">Premium</span>{" "}
                    Combinar a videochamada de 30 min pelo chat. Tem garantia de reanálise.
                  </dd>
                </div>
              ) : null}
              <div>
                <dt>Janela do chat</dt>
                <dd>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium desk-access-chip desk-access-chip--${
                      accessChip?.tone === "urgent" || accessChip?.tone === "expired"
                        ? accessChip.tone
                        : "active"
                    }`}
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

          {/* Pagamentos */}
          <details className="p2-dossier__section p2-dossier__details">
            <summary className="p2-dossier__label">
              Pagamentos ({dossier.payments.length})
            </summary>
            {dossier.payments.length === 0 ? (
              <p className="p2-dossier__muted">Nenhum pagamento registrado.</p>
            ) : (
              <ul className="p2-dossier__rows">
                {dossier.payments.map((p) => (
                  <li key={p.id} className="p2-dossier__row">
                    <span>
                      <strong>{p.skuLabel}</strong>
                      <span className="p2-dossier__row-sub">
                        {formatDate(p.paidAt ?? p.createdAt)}
                      </span>
                    </span>
                    <span className="p2-dossier__row-end">
                      {formatMoney(p.amountCents, p.currency)}
                      <span
                        className={`p2-dossier__status p2-dossier__status--${p.status === "PAID" ? "ok" : "muted"}`}
                      >
                        {p.statusLabel}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </details>

          {/* Análises anteriores */}
          <details className="p2-dossier__section p2-dossier__details">
            <summary className="p2-dossier__label">
              Outras análises ({dossier.previousAnalyses.length})
            </summary>
            {dossier.previousAnalyses.length === 0 ? (
              <p className="p2-dossier__muted">Esta é a primeira análise.</p>
            ) : (
              <ul className="p2-dossier__rows">
                {dossier.previousAnalyses.map((a) => (
                  <li key={a.id} className="p2-dossier__row">
                    <Link href={`/reviews/${a.id}`} className="p2-dossier__row-link">
                      <strong>{a.seasonName || "Sem estação"}</strong>
                      <span className="p2-dossier__row-sub">
                        {formatDate(a.createdAt)} · {a.status}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </details>

          {/* Feedback da cliente */}
          <details className="p2-dossier__section p2-dossier__details">
            <summary className="p2-dossier__label">
              Feedback da cliente ({dossier.feedback.length})
            </summary>
            {dossier.feedback.length === 0 ? (
              <p className="p2-dossier__muted">Nenhum feedback ainda.</p>
            ) : (
              <ul className="p2-dossier__rows">
                {dossier.feedback.map((f) => (
                  <li key={f.id} className="p2-dossier__row">
                    <span className="p2-dossier__feedback">
                      {f.helped ? (
                        <ThumbsUp size={13} aria-label="Ajudou" />
                      ) : (
                        <ThumbsDown size={13} aria-label="Não ajudou" />
                      )}
                      <span>
                        <strong>{f.target}</strong>
                        {f.note ? (
                          <span className="p2-dossier__row-sub">{f.note}</span>
                        ) : null}
                      </span>
                    </span>
                    <span className="p2-dossier__row-sub">
                      {formatDate(f.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </details>
        </div>
      ) : null}
    </div>
  );
}
