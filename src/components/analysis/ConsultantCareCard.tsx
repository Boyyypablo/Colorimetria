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
import { useI18n } from "@/components/i18n/I18nProvider";
import { PaymentCheckout } from "@/components/payments/PaymentCheckout";
import type { ChatAccess } from "@/lib/desk/chat-access";
import {
  CHAT_WINDOW_DAYS,
  CONSULTANT_RESPONSE_HOURS,
  PREMIUM_CHAT_DAYS,
  PREMIUM_VIDEO_CALL_MINUTES,
} from "@/lib/desk/chat-plans";
import { chatCursor, mergeChatMessages } from "@/lib/desk/chat-merge";
import {
  deriveClientConversationState,
  formatChatWindow,
} from "@/lib/desk/chat-window";
import type { ClientChatMessage } from "@/lib/desk/client-chat";
import { PUBLIC_COMPOSER_PRIVACY_HINT } from "@/lib/desk/pii-filter";
import type { AppLocale } from "@/lib/i18n/locale";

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
  canRequestReview?: boolean;
  alreadyInReview?: boolean;
  reviewPriceLabel: string;
  paymentsEnabled?: boolean;
  initialSummary?: CareLiveSummary | null;
  onSummaryChange?: (summary: CareLiveSummary) => void;
};

function formatMessageTime(iso: string, locale: AppLocale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(locale === "en" ? "en-US" : "pt-BR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function makeIdempotencyKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function draftStorageKey(analysisId: string): string {
  return `glowing:chat-draft:${analysisId}`;
}

export function ConsultantCareCard({
  analysisId,
  active,
  seasonName,
  consultantName,
  consultantNote,
  reviewPriceLabel,
  initialSummary,
  onSummaryChange,
}: Props) {
  const { locale, isEn } = useI18n();
  const [messages, setMessages] = useState<ClientChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [access, setAccess] = useState<ChatAccess | null>(
    initialSummary?.access ?? null,
  );
  const [assignedName, setAssignedName] = useState<string | null>(
    consultantName ?? null,
  );
  // Diferença entre relógio do servidor e relógio local para o contador acompanhar o servidor
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(() => {
    if (!initialSummary?.serverNow) return 0;
    const ms = new Date(initialSummary.serverNow).getTime();
    return Number.isFinite(ms) ? ms - Date.now() : 0;
  });
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const [clientLastSeenId, setClientLastSeenId] = useState<string | null>(null);
  const [visitUnreadMarkerId, setVisitUnreadMarkerId] = useState<string | null>(
    null,
  );
  const [body, setBody] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return window.sessionStorage.getItem(draftStorageKey(analysisId)) || "";
    } catch {
      return "";
    }
  });
  const [sending, setSending] = useState(false);
  const [optimisticText, setOptimisticText] = useState<string | null>(null);
  const [sendError, setSendError] = useState("");
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [renewedNotice, setRenewedNotice] = useState(false);
  const [clientTimeZone, setClientTimeZone] = useState<string | undefined>(
    undefined,
  );

  const sendingRef = useRef(false);
  const markedIdsRef = useRef<Set<string>>(new Set());
  const markerCapturedRef = useRef(false);
  const historyRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef(0);
  // Mensagens confirmadas pelo servidor: base do cursor `?after=` e da junção incremental.
  const messagesRef = useRef<ClientChatMessage[]>([]);

  // Detecta o fuso horário local do navegador após hidratação
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (tz) setClientTimeZone(tz);
      } catch {
        // mantém fallback padrão
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  // Persiste o rascunho na sessão para nunca perdê-lo se a janela vencer durante a escrita
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const key = draftStorageKey(analysisId);
      if (body.trim()) {
        window.sessionStorage.setItem(key, body);
      } else {
        window.sessionStorage.removeItem(key);
      }
    } catch {
      // ignora restrição de storage
    }
  }, [analysisId, body]);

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

  const effectiveServerNow = useMemo(
    () => new Date(nowTickMs + serverOffsetMs),
    [nowTickMs, serverOffsetMs],
  );

  const windowDisplay = useMemo(
    () =>
      access
        ? formatChatWindow(access, {
            now: effectiveServerNow,
            timeZone: clientTimeZone,
            locale,
          })
        : {
            showCounter: false,
            urgent: false,
            expired: false,
            remainingMs: null,
            compactRemaining: null,
            remainingLabel: null,
            deadlineLabel: null,
            warningText: null,
            activePlanBadge: null,
          },
    [access, effectiveServerNow, clientTimeZone, locale],
  );

  const fetchChat = useCallback(async () => {
    if (sendingRef.current) return;
    try {
      const cursor = chatCursor(messagesRef.current);
      const url = cursor
        ? `/api/analyses/${analysisId}/chat?after=${encodeURIComponent(cursor)}`
        : `/api/analyses/${analysisId}/chat`;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error("LOAD_FAILED");
      if (sendingRef.current) return;
      const data = (await res.json()) as {
        messages: ClientChatMessage[];
        incremental?: boolean;
        access?: ChatAccess;
        assignedConsultantName?: string | null;
        clientLastSeenMessageId?: string | null;
        awaitingReply?: boolean;
        hasUnreadFromConsultant?: boolean;
        firstUnreadMessageId?: string | null;
        serverNow?: string;
      };

      // Incremental: junta só o que é novo (dedup + ordem); senão substitui o histórico.
      const nextMessages = data.incremental
        ? mergeChatMessages(messagesRef.current, data.messages)
        : data.messages;
      const shouldStick =
        prevMsgCountRef.current === 0 || isHistoryNearBottom();
      const grew = nextMessages.length > prevMsgCountRef.current;
      prevMsgCountRef.current = nextMessages.length;

      messagesRef.current = nextMessages;
      setMessages(nextMessages);
      setLoadError(false);
      if (data.access) setAccess(data.access);
      if (data.assignedConsultantName !== undefined) {
        setAssignedName(data.assignedConsultantName);
      }
      if (data.serverNow) {
        const ms = new Date(data.serverNow).getTime();
        if (Number.isFinite(ms)) {
          setServerOffsetMs(ms - Date.now());
          setNowTickMs(Date.now());
        }
      }
      if (data.clientLastSeenMessageId !== undefined) {
        setClientLastSeenId(data.clientLastSeenMessageId);
      }
      if (!markerCapturedRef.current && data.firstUnreadMessageId) {
        markerCapturedRef.current = true;
        setVisitUnreadMarkerId(data.firstUnreadMessageId);
      }

      onSummaryChange?.({
        hasUnreadFromConsultant: Boolean(data.hasUnreadFromConsultant),
        awaitingReply: Boolean(data.awaitingReply),
        access: data.access ?? null,
        serverNow: data.serverNow ?? null,
      });

      if (grew && shouldStick) {
        window.requestAnimationFrame(() => {
          scrollHistoryToBottom("auto");
        });
      }
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [
    analysisId,
    isHistoryNearBottom,
    onSummaryChange,
    scrollHistoryToBottom,
  ]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      void fetchChat();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [fetchChat]);

  // Atualiza contador a cada minuto e exatamente no instante da expiração
  useEffect(() => {
    const endsIso = access?.expiresAt ?? access?.trialEndsAt;
    if (!endsIso || access?.reason !== "trial") return;

    const minuteTimer = window.setInterval(() => {
      setNowTickMs(Date.now());
    }, 60_000);

    const endsMs = new Date(endsIso).getTime();
    const delayMs = endsMs - (Date.now() + serverOffsetMs) + 250;
    let expiryTimer: number | null = null;
    if (delayMs > 0 && delayMs < 7 * 24 * 60 * 60 * 1000) {
      expiryTimer = window.setTimeout(() => {
        setNowTickMs(Date.now());
        void fetchChat();
      }, delayMs);
    }

    return () => {
      window.clearInterval(minuteTimer);
      if (expiryTimer !== null) window.clearTimeout(expiryTimer);
    };
  }, [access?.expiresAt, access?.trialEndsAt, access?.reason, serverOffsetMs, fetchChat]);

  // Atualiza ao focar a página, recuperar a conexão e em polling leve quando ativa
  useEffect(() => {
    const onRefresh = () => {
      if (document.visibilityState === "visible") {
        setNowTickMs(Date.now());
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
            serverNow: effectiveServerNow.toISOString(),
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
    effectiveServerNow,
    onSummaryChange,
  ]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const text = body.trim();
    if (!text || sending) return;

    const idemKey = pendingKey || makeIdempotencyKey();
    setPendingKey(idemKey);
    sendingRef.current = true;
    setSending(true);
    setSendError("");

    // Limpa o campo imediatamente e exibe a mensagem na conversa + indicador "enviando..."
    setBody("");
    setOptimisticText(text);
    try {
      window.sessionStorage.removeItem(draftStorageKey(analysisId));
    } catch {
      // ignora restrição de storage
    }
    window.requestAnimationFrame(() => {
      scrollHistoryToBottom("smooth");
    });

    try {
      const res = await fetch(`/api/analyses/${analysisId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: text, idempotencyKey: idemKey }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
        access?: ChatAccess;
        messages?: ClientChatMessage[];
        awaitingReply?: boolean;
        hasUnreadFromConsultant?: boolean;
        serverNow?: string;
      };

      if (data.access) setAccess(data.access);
      if (data.serverNow) {
        const ms = new Date(data.serverNow).getTime();
        if (Number.isFinite(ms)) {
          setServerOffsetMs(ms - Date.now());
          setNowTickMs(Date.now());
        }
      }

      if (!res.ok) {
        // Devolve o texto para o campo se houve erro ou expiração (402)
        setBody(text);
        throw new Error(
          data.error ||
            (isEn
              ? "Your message stayed in the box. Please try sending again."
              : "Sua mensagem ficou no campo. Tente enviar de novo."),
        );
      }

      if (data.messages) {
        prevMsgCountRef.current = data.messages.length;
        messagesRef.current = data.messages;
        setMessages(data.messages);
      }
      setOptimisticText(null);
      setPendingKey(null);
      setRenewedNotice(false);
      onSummaryChange?.({
        hasUnreadFromConsultant: Boolean(data.hasUnreadFromConsultant),
        awaitingReply: Boolean(data.awaitingReply),
        access: data.access ?? access,
        serverNow: data.serverNow ?? effectiveServerNow.toISOString(),
      });
      window.requestAnimationFrame(() => {
        scrollHistoryToBottom("smooth");
      });
    } catch (err) {
      setOptimisticText(null);
      setBody((current) => current || text);
      setSendError(
        err instanceof Error && err.message
          ? err.message
          : isEn
            ? "Your message stayed in the box. Please try sending again."
            : "Sua mensagem ficou no campo. Tente enviar de novo.",
      );
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  const displayConsultant =
    assignedName?.trim() ||
    consultantNote?.author?.trim() ||
    (isEn ? "your specialist" : "sua consultora");
  const showUnreadBadge =
    derived.hasUnreadFromConsultant || Boolean(visitUnreadMarkerId);
  const isExpired =
    Boolean(access && !access.canSend && access.reason === "expired") ||
    windowDisplay.expired;
  const isChatUnpaid = Boolean(
    access && !access.canSend && access.reason === "chat_unpaid",
  );
  const isUnpaid = Boolean(
    access && !access.canSend && access.reason === "analysis_unpaid",
  );
  const canSend =
    !isExpired && !isChatUnpaid && !isUnpaid && (access ? access.canSend : true);
  // Upgrade para o Premium: só para quem já liberou a cartela (com pagamentos ligados) e ainda não é Premium.
  const showPremiumUpsell = Boolean(
    access &&
      !access.premium &&
      access.reason !== "payments_off" &&
      access.reason !== "analysis_unpaid" &&
      access.reason !== "paid",
  );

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
              <span>
                {isEn ? "Personal Specialist Guidance" : "Atendimento reservado"}
              </span>
            </p>
            <h2 id="care-heading" className="p2-care__title font-display">
              {isEn ? "Chat with your specialist" : "Chat com a consultora"}
            </h2>
            <p className="p2-care__who">
              {isEn ? (
                <>
                  1-on-1 guidance with <strong>{displayConsultant}</strong>
                  {seasonName ? ` · ${seasonName}` : ""}
                </>
              ) : (
                <>
                  Acompanhamento com <strong>{displayConsultant}</strong>
                  {seasonName ? ` · ${seasonName}` : ""}
                </>
              )}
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
                {isEn ? "New message from specialist" : "Nova mensagem da consultora"}
              </span>
            ) : null}
            {derived.awaitingReply ? (
              <span className="p2-care__badge p2-care__badge--waiting">
                {isEn ? "Awaiting reply" : "Aguardando resposta"}
              </span>
            ) : null}
          </div>
        </header>

        {windowDisplay.showCounter ? (
          <div
            role="status"
            aria-live="polite"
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
                  {windowDisplay.urgent && windowDisplay.warningText
                    ? ` · ${windowDisplay.warningText}`
                    : ""}
                </strong>
                {windowDisplay.deadlineLabel ? (
                  <span className="p2-care__window-sub">
                    {windowDisplay.deadlineLabel}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {renewedNotice && canSend ? (
          <p
            className="rounded-lg border border-[#b9cbbd] bg-[#eff5f0] px-4 py-3 text-sm text-[#24402a]"
            role="status"
          >
            {isEn
              ? `Your chat is open (${access?.premium ? PREMIUM_CHAT_DAYS : CHAT_WINDOW_DAYS} more days). Your messages stay saved in this thread.`
              : `Chat liberado (mais ${access?.premium ? PREMIUM_CHAT_DAYS : CHAT_WINDOW_DAYS} dias). Suas mensagens ficam salvas neste fio.`}
          </p>
        ) : null}

        {derived.awaitingReply && !sending ? (
          <p className="p2-care__state-note">
            {isEn
              ? `Your message is with your specialist. Replies come within ${CONSULTANT_RESPONSE_HOURS}h.`
              : `Sua mensagem foi enviada. A consultora responde em até ${CONSULTANT_RESPONSE_HOURS}h.`}
          </p>
        ) : null}

        {loadError ? (
          <div className="p2-care__error-box" role="alert">
            <span>
              {isEn
                ? "We couldn't load your conversation. Please try again."
                : "Não conseguimos abrir sua conversa. Tente de novo."}
            </span>
            <button
              type="button"
              className="p2-btn p2-btn--secondary"
              onClick={() => void fetchChat()}
            >
              {isEn ? "Try again" : "Tentar de novo"}
            </button>
          </div>
        ) : null}

        <div
          ref={historyRef}
          className="p2-care__history"
          role="log"
          aria-label={
            isEn
              ? "Conversation history with your specialist"
              : "Histórico da conversa com a consultora"
          }
        >
          {loading && messages.length === 0 && !optimisticText ? (
            <p className="p2-care__empty">
              {isEn ? "Opening your conversation…" : "Abrindo sua conversa…"}
            </p>
          ) : messages.length === 0 && !optimisticText ? (
            <div className="p2-care__empty-wrap">
              <p className="p2-care__empty">
                {isEn
                  ? "Start a conversation about your palette — ask about clothes, makeup, hair, or pieces you already own."
                  : "Comece uma conversa sobre a sua cartela — pergunte sobre roupas, maquiagem, cabelo ou peças que você já tem."}
              </p>
              {canSend ? (
                <div className="p2-care__starters">
                  {(isEn
                    ? [
                        "Can I still wear black?",
                        "What everyday lipstick suits me?",
                        "Which hair highlights flatter my palette?",
                      ]
                    : [
                        "Posso continuar usando preto?",
                        "Qual batom fica mais bonito no dia a dia?",
                        "Que tom de mecha combina comigo?",
                      ]
                  ).map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      className="p2-care__starter-chip"
                      onClick={() => setBody(suggestion)}
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <>
              {messages.map((msg) => {
                const showMarker = visitUnreadMarkerId === msg.id;
                return (
                  <div key={msg.id} className="p2-care__msg-group">
                    {showMarker ? (
                      <div className="p2-care__unread-divider">
                        <span>{isEn ? "New messages" : "Novas mensagens"}</span>
                      </div>
                    ) : null}
                    <article
                      className={`p2-care__bubble p2-care__bubble--${msg.role}`}
                    >
                      <header className="p2-care__bubble-meta">
                        <span className="p2-care__bubble-author">
                          {msg.role === "user"
                            ? isEn
                              ? "You"
                              : "Você"
                            : msg.authorName || displayConsultant}
                        </span>
                        <time
                          dateTime={msg.createdAt}
                          className="p2-care__bubble-time"
                        >
                          {formatMessageTime(msg.createdAt, locale)}
                        </time>
                      </header>
                      <SafeMessageContent
                        body={msg.body}
                        attachments={msg.attachments}
                      />
                    </article>
                  </div>
                );
              })}
              {optimisticText ? (
                <div className="p2-care__msg-group">
                  <article className="p2-care__bubble p2-care__bubble--user p2-care__bubble--sending">
                    <header className="p2-care__bubble-meta">
                      <span className="p2-care__bubble-author">
                        {isEn ? "You" : "Você"}
                      </span>
                      <time className="p2-care__bubble-time">
                        {isEn ? "Just now" : "Agora"}
                      </time>
                    </header>
                    <SafeMessageContent body={optimisticText} attachments={[]} />
                  </article>
                </div>
              ) : null}
              {sending ? (
                <div className="p2-care__msg-group" aria-live="polite">
                  <div className="p2-care__typing">
                    <span className="p2-care__typing-dots" aria-hidden>
                      <i />
                      <i />
                      <i />
                    </span>
                    <span>
                      {isEn ? "Sending…" : "Enviando…"}
                    </span>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>

        {isChatUnpaid ? (
          <div className="p2-care__expired-cta">
            <p className="font-display text-lg text-[#1a1208]">
              {isEn
                ? `Add ${CHAT_WINDOW_DAYS} days of 1-on-1 chat with your specialist`
                : `Adicione ${CHAT_WINDOW_DAYS} dias de chat com a sua consultora`}
            </p>
            <p className="p2-care__expired-text">
              {isEn
                ? `Your palette is already unlocked. To ask a color specialist about clothes, makeup, hair, or pieces you own, open ${CHAT_WINDOW_DAYS} days of private chat for ${reviewPriceLabel}, one-time payment.`
                : `Sua cartela já está liberada. Para tirar dúvidas com uma consultora sobre roupas, maquiagem, cabelo ou peças do seu armário, abra ${CHAT_WINDOW_DAYS} dias de chat individual por ${reviewPriceLabel}, em pagamento único.`}
            </p>
            <PaymentCheckout
              sku="CHAT_EXTENSION"
              analysisId={analysisId}
              onPaid={() => {
                setRenewedNotice(true);
                void fetchChat();
              }}
            />
          </div>
        ) : isExpired ? (
          <div className="p2-care__expired-cta">
            <p className="font-display text-lg text-[#1a1208]">
              {isEn ? "Your chat period has ended" : "Seu período de chat terminou"}
            </p>
            <p className="p2-care__expired-text">
              {isEn
                ? `You can still read your conversation. Add ${CHAT_WINDOW_DAYS} more days for ${reviewPriceLabel} to keep talking.`
                : `Você ainda pode reler a conversa. Some mais ${CHAT_WINDOW_DAYS} dias por ${reviewPriceLabel} para continuar.`}
            </p>
            {body.trim() ? (
              <p className="text-xs text-[#6a5a4a]">
                {isEn
                  ? "Your unsent draft was saved on this device and will reappear once you renew."
                  : "Seu rascunho não enviado ficou salvo neste navegador e reaparecerá assim que você renovar."}
              </p>
            ) : null}
            <PaymentCheckout
              sku="CHAT_EXTENSION"
              analysisId={analysisId}
              onPaid={() => {
                setRenewedNotice(true);
                void fetchChat();
              }}
            />
          </div>
        ) : isUnpaid ? (
          <p className="p2-care__empty">
            {isEn
              ? `Unlock your reading first: it comes with ${CHAT_WINDOW_DAYS} days of chat with your specialist.`
              : `Libere a avaliação primeiro: ela já vem com ${CHAT_WINDOW_DAYS} dias de chat com a sua consultora.`}
          </p>
        ) : (
          <form className="p2-care__composer" onSubmit={onSubmit}>
            <label
              htmlFor={`care-input-${analysisId}`}
              className="p2-care__label"
            >
              {isEn ? "Message to your specialist" : "Mensagem para a sua consultora"}
            </label>
            <textarea
              id={`care-input-${analysisId}`}
              className="p2-care__textarea"
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                if (pendingKey) setPendingKey(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              rows={2}
              maxLength={2000}
              disabled={loading || sending}
              placeholder={
                isEn
                  ? "Write your question… (Enter to send)"
                  : "Escreva sua dúvida… (Enter para enviar)"
              }
              required
            />
            <p className="p2-care__privacy-hint">
              {isEn
                ? "For your safety, keep the whole conversation here — no phone numbers, emails, or external handles."
                : PUBLIC_COMPOSER_PRIVACY_HINT}
            </p>
            {sendError ? (
              <p className="p2-care__send-error" role="alert">
                {sendError}
              </p>
            ) : null}
            <div className="p2-care__composer-foot">
              <span className="p2-care__char-count">{body.length} / 2000</span>
              <button
                type="submit"
                className="p2-btn p2-btn--primary min-h-[44px]"
                disabled={loading || sending || !body.trim()}
              >
                <Send size={15} aria-hidden />
                <span>
                  {sending
                    ? isEn
                      ? "Sending…"
                      : "Enviando…"
                    : isEn
                      ? "Send to specialist"
                      : "Enviar à consultora"}
                </span>
              </button>
            </div>
          </form>
        )}

        {showPremiumUpsell ? (
          <details className="p2-care__upsell">
            <summary>
              {isEn
                ? `Prefer to talk it through on video? Go Premium (${PREMIUM_VIDEO_CALL_MINUTES}-min call + ${PREMIUM_CHAT_DAYS} days of chat)`
                : `Prefere conversar por vídeo? Conheça o Premium (videochamada de ${PREMIUM_VIDEO_CALL_MINUTES} min + ${PREMIUM_CHAT_DAYS} dias de chat)`}
            </summary>
            <PaymentCheckout
              sku="PREMIUM"
              analysisId={analysisId}
              compact
              onPaid={() => {
                setRenewedNotice(true);
                void fetchChat();
              }}
            />
          </details>
        ) : null}
      </div>

      {consultantNote ? (
        <article className="ar-note p2-care__note">
          <div className="ar-note__head">
            <p className="ar-note__author">
              {isEn ? "Specialist note" : "Nota da consultora"}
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
