"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Calendar, Clock, MessageCircleHeart, Send } from "lucide-react";
import { SafeMessageContent } from "@/components/desk/SafeMessageContent";
import { PaymentCheckout } from "@/components/payments/PaymentCheckout";
import { RequestReviewButton } from "@/components/ReviewActions";
import type { ChatAccess } from "@/lib/desk/chat-access";
import {
  deriveClientConversationState,
  formatChatWindow,
} from "@/lib/desk/chat-window";
import type { ClientChatMessage } from "@/lib/desk/client-chat";
import { PUBLIC_COMPOSER_PRIVACY_HINT } from "@/lib/desk/pii-filter";

export type CareLiveSummary = {
  hasUnreadFromConsultant: boolean;
  awaitingReply: boolean;
  access: ChatAccess | null;
  serverNow: string | null;
};

type Props = {
  analysisId: string;
  active: boolean;
  seasonName?: string | null;
  consultantName?: string | null;
  consultantNote?: { author: string | null; date: string; text: string } | null;
  canRequestReview: boolean;
  alreadyInReview: boolean;
  reviewPriceLabel: string;
  paymentsEnabled: boolean;
  initialSummary?: CareLiveSummary | null;
  onSummaryChange?: (summary: CareLiveSummary) => void;
};

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function ConsultantCareCard({
  analysisId,
  active,
  seasonName,
  consultantName,
  consultantNote,
  canRequestReview,
  alreadyInReview,
  reviewPriceLabel,
  paymentsEnabled,
  initialSummary,
  onSummaryChange,
}: Props) {
  const [messages, setMessages] = useState<ClientChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [access, setAccess] = useState<ChatAccess | null>(
    initialSummary?.access ?? null,
  );
  const [assignedName, setAssignedName] = useState<string | null>(
    consultantName ?? null,
  );
  const [serverNow, setServerNow] = useState<string | null>(
    initialSummary?.serverNow ?? null,
  );
  const [clientLastSeenId, setClientLastSeenId] = useState<string | null>(null);
  const [visitUnreadMarkerId, setVisitUnreadMarkerId] = useState<string | null>(
    null,
  );
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [clientTimeZone, setClientTimeZone] = useState<string | undefined>(
    undefined,
  );

  const markedIdsRef = useRef<Set<string>>(new Set());
  const markerCapturedRef = useRef(false);
  const historyRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef(0);

  const isHistoryNearBottom = useCallback(() => {
    const el = historyRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 90;
  }, []);

  const scrollHistoryToBottom = useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      const container = historyRef.current;
      if (!container) return;
      if (typeof container.scrollTo === "function") {
        container.scrollTo({ top: container.scrollHeight, behavior });
      } else {
        container.scrollTop = container.scrollHeight;
      }
    },
    [],
  );

  const derived = useMemo(
    () => deriveClientConversationState(messages, clientLastSeenId),
    [messages, clientLastSeenId],
  );

  const windowDisplay = useMemo(
    () =>
      formatChatWindow(access, {
        now: serverNow ? new Date(serverNow) : undefined,
        timeZone: clientTimeZone,
      }),
    [access, serverNow, clientTimeZone],
  );

  const fetchChat = useCallback(async () => {
    try {
      const res = await fetch(`/api/analyses/${analysisId}/chat`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("LOAD_FAILED");
      const data = (await res.json()) as {
        messages: ClientChatMessage[];
        access?: ChatAccess;
        assignedConsultantName?: string | null;
        clientLastSeenMessageId?: string | null;
        awaitingReply?: boolean;
        hasUnreadFromConsultant?: boolean;
        firstUnreadMessageId?: string | null;
        serverNow?: string;
      };

      try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (tz) setClientTimeZone(tz);
      } catch {
        /* mantém fallback Brasília */
      }

      const wasAtBottom = isHistoryNearBottom();
      const nextMsgs = data.messages || [];
      const prevCount = prevMsgCountRef.current;
      prevMsgCountRef.current = nextMsgs.length;

      setMessages(nextMsgs);
      if (data.access) setAccess(data.access);
      if (data.assignedConsultantName) {
        setAssignedName(data.assignedConsultantName);
      }
      if (data.serverNow) setServerNow(data.serverNow);
      setClientLastSeenId(data.clientLastSeenMessageId ?? null);
      setLoadError(false);

      if (!markerCapturedRef.current && data.firstUnreadMessageId) {
        setVisitUnreadMarkerId(data.firstUnreadMessageId);
        markerCapturedRef.current = true;
      }

      if (prevCount === 0 && nextMsgs.length > 0) {
        window.requestAnimationFrame(() => scrollHistoryToBottom("auto"));
      } else if (nextMsgs.length > prevCount && wasAtBottom) {
        window.requestAnimationFrame(() => scrollHistoryToBottom("smooth"));
      }

      onSummaryChange?.({
        hasUnreadFromConsultant: Boolean(data.hasUnreadFromConsultant),
        awaitingReply: Boolean(data.awaitingReply),
        access: data.access ?? null,
        serverNow: data.serverNow ?? null,
      });
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [analysisId, isHistoryNearBottom, onSummaryChange, scrollHistoryToBottom]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      void fetchChat();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [fetchChat]);

  // Atualiza ao focar a página, recuperar a conexão e em polling leve quando ativa
  useEffect(() => {
    const onRefresh = () => {
      if (document.visibilityState === "visible") {
        void fetchChat();
      }
    };
    window.addEventListener("focus", onRefresh);
    window.addEventListener("online", onRefresh);
    document.addEventListener("visibilitychange", onRefresh);

    const timer = active
      ? window.setInterval(() => {
          if (document.visibilityState === "visible") {
            void fetchChat();
          }
        }, 8000)
      : null;

    return () => {
      window.removeEventListener("focus", onRefresh);
      window.removeEventListener("online", onRefresh);
      document.removeEventListener("visibilitychange", onRefresh);
      if (timer) window.clearInterval(timer);
    };
  }, [active, fetchChat]);

  // Só confirma leitura quando a aba Consultora está ativa e visível
  useEffect(() => {
    if (!active || loading) return;
    const latestId = derived.latestConsultantMessageId;
    if (!latestId || !derived.hasUnreadFromConsultant) return;
    if (markedIdsRef.current.has(latestId)) return;

    markedIdsRef.current.add(latestId);
    void fetch(`/api/analyses/${analysisId}/chat`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mark_read", lastMessageId: latestId }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { clientLastSeenMessageId?: string | null } | null) => {
        if (data?.clientLastSeenMessageId) {
          setClientLastSeenId(data.clientLastSeenMessageId);
          onSummaryChange?.({
            hasUnreadFromConsultant: false,
            awaitingReply: derived.awaitingReply,
            access,
            serverNow,
          });
        }
      })
      .catch(() => {
        markedIdsRef.current.delete(latestId);
      });
  }, [
    active,
    loading,
    analysisId,
    derived.latestConsultantMessageId,
    derived.hasUnreadFromConsultant,
    derived.awaitingReply,
    access,
    serverNow,
    onSummaryChange,
  ]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const text = body.trim();
    if (!text || sending) return;

    const idemKey = pendingKey || makeIdempotencyKey();
    setPendingKey(idemKey);
    setSending(true);
    setSendError("");

    try {
      const res = await fetch(`/api/analyses/${analysisId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: text, idempotencyKey: idemKey }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        access?: ChatAccess;
        messages?: ClientChatMessage[];
        awaitingReply?: boolean;
        hasUnreadFromConsultant?: boolean;
        serverNow?: string;
      };

      if (data.access) setAccess(data.access);
      if (data.serverNow) setServerNow(data.serverNow);

      if (!res.ok) {
        throw new Error(
          data.error || "Sua mensagem ficou no campo. Tente enviar de novo.",
        );
      }

      if (data.messages) {
        prevMsgCountRef.current = data.messages.length;
        setMessages(data.messages);
      }
      setBody("");
      setPendingKey(null);
      onSummaryChange?.({
        hasUnreadFromConsultant: Boolean(data.hasUnreadFromConsultant),
        awaitingReply: true,
        access: data.access ?? access,
        serverNow: data.serverNow ?? serverNow,
      });
      window.requestAnimationFrame(() => {
        scrollHistoryToBottom("smooth");
      });
    } catch (err) {
      setSendError(
        err instanceof Error && err.message
          ? err.message
          : "Sua mensagem ficou no campo. Tente enviar de novo.",
      );
    } finally {
      setSending(false);
    }
  }

  const displayConsultant =
    assignedName?.trim() || consultantNote?.author?.trim() || "sua consultora";
  const showUnreadBadge =
    derived.hasUnreadFromConsultant || Boolean(visitUnreadMarkerId);
  const canSend = access ? access.canSend : true;

  return (
    <section
      id="consultora"
      className="p2-care"
      aria-labelledby="care-heading"
    >
      <div className="p2-care__card">
        <header className="p2-care__head">
          <div className="p2-care__title-group">
            <p className="p2-care__eyebrow">
              <MessageCircleHeart size={15} aria-hidden />
              <span>Atendimento reservado</span>
            </p>
            <h2 id="care-heading" className="p2-care__title font-display">
              Atendimento da consultora
            </h2>
            <p className="p2-care__who">
              Acompanhamento com <strong>{displayConsultant}</strong>
              {seasonName ? ` · ${seasonName}` : ""}
            </p>
          </div>

          <div className="p2-care__badges">
            {windowDisplay.activePlanBadge ? (
              <span className="p2-care__badge p2-care__badge--active">
                {windowDisplay.activePlanBadge}
              </span>
            ) : null}
            {showUnreadBadge ? (
              <span className="p2-care__badge p2-care__badge--new">
                Nova mensagem da consultora
              </span>
            ) : null}
            {derived.awaitingReply ? (
              <span className="p2-care__badge p2-care__badge--waiting">
                Aguardando resposta
              </span>
            ) : null}
          </div>
        </header>

        {windowDisplay.showCounter ? (
          <div
            className={`p2-care__window${windowDisplay.urgent ? " p2-care__window--urgent" : ""}${windowDisplay.expired ? " p2-care__window--expired" : ""}`}
          >
            <div className="p2-care__window-pill">
              {windowDisplay.urgent ? (
                <Clock size={16} aria-hidden />
              ) : (
                <Calendar size={16} aria-hidden />
              )}
              <div className="p2-care__window-copy">
                <strong className="p2-care__window-main">
                  {windowDisplay.remainingLabel}
                </strong>
                {windowDisplay.deadlineLabel ? (
                  <span className="p2-care__window-sub">
                    {windowDisplay.deadlineLabel}
                  </span>
                ) : null}
              </div>
            </div>
            {windowDisplay.warningText ? (
              <p className="p2-care__window-note">{windowDisplay.warningText}</p>
            ) : null}
          </div>
        ) : null}

        {derived.awaitingReply ? (
          <p className="p2-care__state-note">
            Sua mensagem está com a equipe. Você pode acompanhar a resposta por
            aqui.
          </p>
        ) : null}

        {loadError ? (
          <div className="p2-care__error-box" role="alert">
            <span>Não conseguimos abrir sua conversa. Tente de novo.</span>
            <button
              type="button"
              className="p2-btn p2-btn--secondary"
              onClick={() => void fetchChat()}
            >
              Tentar de novo
            </button>
          </div>
        ) : null}

        <div
          ref={historyRef}
          className="p2-care__history"
          role="log"
          aria-label="Histórico da conversa com a consultora"
        >
          {loading && messages.length === 0 ? (
            <p className="p2-care__empty">Abrindo sua conversa…</p>
          ) : messages.length === 0 ? (
            <p className="p2-care__empty">
              Que tal começar pela sua dúvida? Você pode perguntar sobre roupas,
              maquiagem ou como usar sua cartela.
            </p>
          ) : (
            messages.map((msg) => {
              const showMarker = visitUnreadMarkerId === msg.id;
              return (
                <div key={msg.id} className="p2-care__msg-group">
                  {showMarker ? (
                    <div className="p2-care__unread-divider">
                      <span>Novas mensagens</span>
                    </div>
                  ) : null}
                  <article
                    className={`p2-care__bubble p2-care__bubble--${msg.role}`}
                  >
                    <header className="p2-care__bubble-meta">
                      <span className="p2-care__bubble-author">
                        {msg.role === "user"
                          ? "Você"
                          : msg.authorName || displayConsultant}
                      </span>
                      <time
                        dateTime={msg.createdAt}
                        className="p2-care__bubble-time"
                      >
                        {formatMessageTime(msg.createdAt)}
                      </time>
                    </header>
                    <SafeMessageContent
                      body={msg.body}
                      attachments={msg.attachments}
                    />
                  </article>
                </div>
              );
            })
          )}
        </div>

        {!canSend && access?.reason === "expired" ? (
          <div className="p2-care__expired-cta">
            <p className="p2-care__expired-text">
              Seus 7 dias de acompanhamento incluso terminaram. Você pode reler
              suas mensagens aqui.
            </p>
            <PaymentCheckout
              sku="REVIEW"
              analysisId={analysisId}
              title={`Continuar com consultoria individual — ${reviewPriceLabel}`}
              onPaid={() => {
                void fetchChat();
              }}
            />
          </div>
        ) : !canSend && access?.reason === "analysis_unpaid" ? (
          <p className="p2-care__empty">
            Libere sua cartela primeiro para ativar os 7 dias de acompanhamento
            com a consultora.
          </p>
        ) : (
          <form className="p2-care__composer" onSubmit={onSubmit}>
            <label
              htmlFor={`care-input-${analysisId}`}
              className="p2-care__label"
            >
              Mensagem para a consultora
            </label>
            <textarea
              id={`care-input-${analysisId}`}
              className="p2-care__textarea"
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                if (pendingKey) setPendingKey(null);
              }}
              rows={3}
              maxLength={2000}
              disabled={loading || sending}
              placeholder="Ex.: Qual batom da cartela fica mais discreto no dia a dia?"
              required
            />
            <p className="p2-care__privacy-hint">
              {PUBLIC_COMPOSER_PRIVACY_HINT}
            </p>
            {sendError ? (
              <p className="p2-care__send-error" role="alert">
                {sendError}
              </p>
            ) : null}
            <div className="p2-care__composer-foot">
              <span className="p2-care__char-count">
                {body.length} / 2000
              </span>
              <button
                type="submit"
                className="p2-btn p2-btn--primary"
                disabled={loading || sending || !body.trim()}
              >
                <Send size={15} aria-hidden />
                <span>{sending ? "Enviando…" : "Enviar à consultora"}</span>
              </button>
            </div>
          </form>
        )}

        {(canRequestReview || alreadyInReview) && (
          <div className="p2-care__review-box">
            <div>
              <p className="p2-care__review-kicker">Consultoria individual</p>
              <p className="p2-care__review-text">
                {alreadyInReview
                  ? "Seu pedido de validação individual já está com a equipe Glowing."
                  : `Quer validação individual da sua foto e ajustes finos na cartela? ${reviewPriceLabel}${!paymentsEnabled ? " (gratuita no beta)" : ""}.`}
              </p>
            </div>
            {canRequestReview ? (
              <RequestReviewButton analysisId={analysisId} />
            ) : null}
          </div>
        )}
      </div>

      {consultantNote ? (
        <article className="ar-note p2-care__note">
          <div className="ar-note__head">
            <p className="ar-note__author">
              Nota da consultora
              {consultantNote.author ? ` · ${consultantNote.author}` : ""}
            </p>
            <p className="ar-note__date">{consultantNote.date}</p>
          </div>
          <p className="ar-note__text">&ldquo;{consultantNote.text}&rdquo;</p>
        </article>
      ) : null}
    </section>
  );
}
