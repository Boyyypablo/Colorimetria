/**
 * Estado e ações do painel de atendimentos (ConsultantWorkspace).
 * Devolve `vm`, que os componentes de apresentação recebem por props.
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  ATTACHMENT_ERRORS,
  MAX_ATTACHMENTS_PER_MESSAGE,
  validateAttachmentBatch,
} from "@/lib/desk/attachments";
import {
  filterAndSortConsultantQueue,
  formatDeskAccessChip,
  type ConsultantQueueFilter,
  type ConsultantQueueItem,
} from "@/lib/desk/chat-window";
import type { ClientDossier } from "@/lib/desk/client-dossier";
import type {
  ConsultantConversationDetail,
  ConsultantInboxPage,
  ConsultantTimelineEntry,
} from "@/lib/desk/consultant-inbox";
import {
  loadDraftStore,
  pruneDraftStore,
  saveDraftStore,
  type StoredDrafts,
} from "@/lib/desk/draft-store";
import { playSoftChime, unlockNotifyChime } from "@/lib/desk/notify-chime";
import {
  buildQuickReplies,
  extractFirstName,
  type QuickReplyRecord,
} from "@/lib/desk/quick-replies";
import type {
  ValidationFilter,
  ValidationQueueItem,
} from "@/lib/desk/validations";

export type { ValidationQueueItem };
export const preloadQuickRepliesManager = () => {
  void import("@/components/consultant/QuickRepliesManager");
};
export const preloadTransferDialog = () => {
  void import("@/components/consultant/TransferDialog");
};

type PendingImageFile = {
  id: string;
  file: File;
  previewUrl: string;
};

type ThreadDraft = {
  reply: string;
  note: string;
  files: PendingImageFile[];
  replyKey: string | null;
  noteKey: string | null;
};

export type Props = {
  currentConsultantId: string;
  isAdmin: boolean;
  initialInbox: ConsultantInboxPage;
  initialValidations: ValidationQueueItem[];
  initialValidationPendingCount: number;
  initialQuickReplies: QuickReplyRecord[];
  initialKnownTags: string[];
};

export const VALIDATION_FILTERS: Array<{
  id: ValidationFilter;
  label: string;
}> = [
  { id: "pending", label: "A validar" },
  { id: "approved", label: "Validadas" },
  { id: "all", label: "Todas" },
];

/** Junta a primeira página nova com páginas extras já carregadas (sem duplicar). */
function mergeQueuePages(
  firstPage: ConsultantQueueItem[],
  previous: ConsultantQueueItem[],
  keepExtra: boolean,
): ConsultantQueueItem[] {
  if (!keepExtra) return firstPage;
  const seen = new Set(firstPage.map((i) => i.id));
  return [...firstPage, ...previous.filter((i) => !seen.has(i.id))];
}

/** Mantém mensagens antigas já carregadas ("ver anteriores") ao atualizar as recentes. */
function mergeTimeline(
  latest: ConsultantTimelineEntry[],
  previous: ConsultantTimelineEntry[],
): ConsultantTimelineEntry[] {
  if (latest.length === 0 || previous.length === 0) return latest;
  const firstLatest = latest[0]!.createdAt;
  const ids = new Set(latest.map((m) => m.id));
  const older = previous.filter(
    (m) => !ids.has(m.id) && m.createdAt < firstLatest,
  );
  return [...older, ...latest];
}

export const VALIDATION_STATUS_LABEL: Record<string, string> = {
  PENDING: "Em preparação",
  READY: "A validar",
  NEEDS_REVIEW: "Em validação",
  APPROVED: "Validada pela equipe",
};

const EMPTY_DRAFT: ThreadDraft = {
  reply: "",
  note: "",
  files: [],
  replyKey: null,
  noteKey: null,
};

function makeKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `k-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatTimeOnly(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function useConsultantWorkspace({
  currentConsultantId,
  isAdmin,
  initialInbox,
  initialValidations,
  initialValidationPendingCount,
  initialQuickReplies,
  initialKnownTags,
}: Props) {
  const initialConversations = initialInbox.items;
  const [activeTab, setActiveTab] = useState<"conversations" | "validations">(
    "conversations",
  );
  const [conversations, setConversations] =
    useState<ConsultantQueueItem[]>(initialConversations);
  const [nextCursor, setNextCursor] = useState<string | null>(
    initialInbox.nextCursor,
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [serverPendingCount, setServerPendingCount] = useState(
    initialInbox.counts.pending,
  );
  const [consultants, setConsultants] = useState(initialInbox.consultants);
  const [serverNow, setServerNow] = useState<string>(initialInbox.serverNow);
  const [clockTick, setClockTick] = useState<number>(() =>
    new Date(initialInbox.serverNow).getTime(),
  );

  const [filter, setFilter] = useState<ConsultantQueueFilter>("pending");
  const [onlyMineOrUnassigned, setOnlyMineOrUnassigned] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [knownTags, setKnownTags] = useState<string[]>(initialKnownTags);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialConversations.find((c) => !c.archivedAt && c.hasPendingReply)?.id ??
      initialConversations.find((c) => !c.archivedAt)?.id ??
      null,
  );
  /** Último estado conhecido da conversa aberta (mesmo fora do filtro/página atual). */
  const [selectedSnapshot, setSelectedSnapshot] =
    useState<ConsultantQueueItem | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [dossierDrawerOpen, setDossierDrawerOpen] = useState(false);

  // Estado da conversa aberta
  const [messages, setMessages] = useState<ConsultantTimelineEntry[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [clientLastReadAt, setClientLastReadAt] = useState<string | null>(null);
  const [dossier, setDossier] = useState<ClientDossier | null>(null);
  const [loadingDossier, setLoadingDossier] = useState(false);
  const [dossierError, setDossierError] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState(false);
  const [hasNewBelow, setHasNewBelow] = useState(false);

  // Compositor: modo e rascunhos separados por conversa e modo
  const [composerMode, setComposerMode] = useState<"reply" | "internal_note">(
    "reply",
  );
  const [draftsByThread, setDraftsByThread] = useState<
    Record<string, ThreadDraft>
  >({});
  const [sending, setSending] = useState(false);
  const [composerError, setComposerError] = useState("");
  const [attachmentNotice, setAttachmentNotice] = useState("");
  const [liveStatus, setLiveStatus] = useState("");
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [quickReplyRecords, setQuickReplyRecords] =
    useState<QuickReplyRecord[]>(initialQuickReplies);
  const [quickManagerOpen, setQuickManagerOpen] = useState(false);
  const [quickManagerMounted, setQuickManagerMounted] = useState(false);
  if (quickManagerOpen && !quickManagerMounted) setQuickManagerMounted(true);
  const [quickFocusIdx, setQuickFocusIdx] = useState(0);

  // Ações de cabeçalho
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferMounted, setTransferMounted] = useState(false);
  if (transferOpen && !transferMounted) setTransferMounted(true);
  const [transferError, setTransferError] = useState("");

  // Polling, conexão e som
  const [syncState, setSyncState] = useState<"live" | "delayed" | "offline">(
    "live",
  );
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundWarning, setSoundWarning] = useState("");
  const [notifyEnabled, setNotifyEnabled] = useState(false);

  // Validações de cartela
  const [validations, setValidations] =
    useState<ValidationQueueItem[]>(initialValidations);
  const [validationPendingCount, setValidationPendingCount] = useState(
    initialValidationPendingCount,
  );
  const [validationFilter, setValidationFilter] =
    useState<ValidationFilter>("pending");
  const [validationQuery, setValidationQuery] = useState("");
  const [validationsError, setValidationsError] = useState(false);

  const lastSyncAtRef = useRef<number>(0);
  const queueInFlightRef = useRef(false);
  const detailReqIdRef = useRef(0);
  const seenClientMsgIdsRef = useRef<Set<string>>(
    new Set(
      initialConversations
        .map((c) => c.lastClientMessageId)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const rowRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const quickItemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const quickBtnRef = useRef<HTMLButtonElement | null>(null);
  const draftsLoadedRef = useRef(false);
  const selectedIdRef = useRef<string | null>(null);
  const queueHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const dossierBtnRef = useRef<HTMLButtonElement | null>(null);
  const transferBtnRef = useRef<HTMLButtonElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const lastMsgIdRef = useRef<string | null>(null);

  const soundPrefKey = `glowing:desk-sound:${currentConsultantId}`;
  const notifyPrefKey = `glowing:desk-notify:${currentConsultantId}`;
  const draftsKey = `glowing:desk-drafts:${currentConsultantId}`;

  // Carrega preferências e rascunhos após montagem (sem setState síncrono no effect)
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      try {
        if (window.localStorage.getItem(soundPrefKey) === "on") {
          setSoundEnabled(true);
        }
        if (
          window.localStorage.getItem(notifyPrefKey) === "on" &&
          typeof Notification !== "undefined" &&
          Notification.permission === "granted"
        ) {
          setNotifyEnabled(true);
        }
      } catch {
        /* localStorage indisponível */
      }
      const stored = loadDraftStore(draftsKey);
      if (stored) {
        setDraftsByThread((prev) => {
          const next = { ...prev };
          for (const [threadId, d] of Object.entries(stored)) {
            const cur = next[threadId] ?? EMPTY_DRAFT;
            // Rascunho já digitado nesta sessão tem prioridade sobre o salvo.
            next[threadId] = {
              ...cur,
              reply: cur.reply || d.reply,
              note: cur.note || d.note,
            };
          }
          return next;
        });
      }
      draftsLoadedRef.current = true;
    });
    return () => window.cancelAnimationFrame(raf);
  }, [soundPrefKey, notifyPrefKey, draftsKey]);

  // Persiste rascunhos de texto (não as imagens) com debounce.
  useEffect(() => {
    if (!draftsLoadedRef.current) return;
    const timer = window.setTimeout(() => {
      const toStore: StoredDrafts = {};
      for (const [threadId, d] of Object.entries(draftsByThread)) {
        if (d.reply.trim() || d.note.trim()) {
          toStore[threadId] = {
            reply: d.reply,
            note: d.note,
            savedAt: Date.now(),
          };
        }
      }
      saveDraftStore(draftsKey, pruneDraftStore(toStore));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [draftsByThread, draftsKey]);

  // Busca no servidor com debounce.
  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedQuery(searchQuery.trim()),
      300,
    );
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const selectedThread = useMemo(
    () =>
      conversations.find((c) => c.id === selectedId) ??
      (selectedSnapshot && selectedSnapshot.id === selectedId
        ? selectedSnapshot
        : null),
    [conversations, selectedId, selectedSnapshot],
  );

  /** Atualiza o item na fila (se estiver nela) e o retrato da conversa aberta. */
  const applyThreadUpdate = useCallback((item: ConsultantQueueItem) => {
    setConversations((prev) => prev.map((c) => (c.id === item.id ? item : c)));
    setSelectedSnapshot((prev) => (prev && prev.id === item.id ? item : prev));
  }, []);

  const currentDraft: ThreadDraft = selectedId
    ? (draftsByThread[selectedId] ?? EMPTY_DRAFT)
    : EMPTY_DRAFT;

  // Campo começa com 2 linhas e cresce até ~7 linhas; o histórico fica com o resto.
  const composerText =
    composerMode === "reply" ? currentDraft.reply : currentDraft.note;
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [composerText, selectedId]);

  const updateDraft = useCallback(
    (threadId: string, updater: (prev: ThreadDraft) => ThreadDraft) => {
      setDraftsByThread((prev) => ({
        ...prev,
        [threadId]: updater(prev[threadId] ?? EMPTY_DRAFT),
      }));
    },
    [],
  );

  // Contagem do servidor (todas as pendentes, não só as carregadas).
  const pendingCount = serverPendingCount;

  // O servidor já filtrou e buscou; o filtro local só reflete mudanças feitas
  // aqui (ex.: resposta enviada tira a conversa de "A responder" na hora).
  const visibleConversations = useMemo(
    () =>
      filterAndSortConsultantQueue(conversations, {
        filter,
        onlyMineOrUnassigned,
        consultantId: currentConsultantId,
      }),
    [conversations, filter, onlyMineOrUnassigned, currentConsultantId],
  );

  // Título da aba com pendências: "(3) Atendimentos".
  useEffect(() => {
    const base = "Atendimentos · Glowing Desk";
    document.title = pendingCount > 0 ? `(${pendingCount}) ${base}` : base;
  }, [pendingCount]);

  const selectedOutOfFilter = Boolean(
    selectedThread &&
    !visibleConversations.some((c) => c.id === selectedThread.id),
  );

  const suggestedFilterForSelected: {
    id: ConsultantQueueFilter;
    label: string;
  } | null = useMemo(() => {
    if (!selectedThread) return null;
    if (selectedThread.archivedAt) {
      return { id: "archived", label: "Arquivadas" };
    }
    if (selectedThread.hasPendingReply) {
      return { id: "pending", label: "A responder" };
    }
    return { id: "answered", label: "Respondidas" };
  }, [selectedThread]);

  const transferOptions = useMemo(() => {
    if (!selectedThread) return [];
    return consultants.filter(
      (c) =>
        c.id !== currentConsultantId &&
        c.id !== selectedThread.assignedConsultantId,
    );
  }, [consultants, currentConsultantId, selectedThread]);

  const quickReplies = useMemo(
    () =>
      buildQuickReplies(quickReplyRecords, {
        clientName: dossier?.clientName || selectedThread?.clientName,
        seasonName: dossier?.seasonName || selectedThread?.seasonName,
      }),
    [
      quickReplyRecords,
      dossier?.clientName,
      dossier?.seasonName,
      selectedThread?.clientName,
      selectedThread?.seasonName,
    ],
  );

  const isNearBottom = useCallback(() => {
    const el = messagesScrollRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 90;
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    setHasNewBelow(false);
    const container = messagesScrollRef.current;
    if (!container) return;
    if (typeof container.scrollTo === "function") {
      container.scrollTo({ top: container.scrollHeight, behavior });
    } else {
      container.scrollTop = container.scrollHeight;
    }
  }, []);

  const buildQueueUrl = useCallback(
    (cursor?: string | null) => {
      const params = new URLSearchParams({ filter });
      if (debouncedQuery) params.set("q", debouncedQuery);
      if (tagFilter) params.set("tag", tagFilter);
      if (onlyMineOrUnassigned) params.set("mine", "1");
      if (cursor) params.set("cursor", cursor);
      return `/api/conversations?${params.toString()}`;
    },
    [filter, debouncedQuery, tagFilter, onlyMineOrUnassigned],
  );

  // Referência estável para descartar respostas de um filtro antigo.
  const buildQueueUrlRef = useRef(buildQueueUrl);
  useEffect(() => {
    buildQueueUrlRef.current = buildQueueUrl;
  }, [buildQueueUrl]);

  const notifyNewClientMessages = useCallback(
    (items: ConsultantQueueItem[]) => {
      const fresh: ConsultantQueueItem[] = [];
      for (const item of items) {
        const msgId = item.lastClientMessageId;
        if (!msgId) continue;
        if (seenClientMsgIdsRef.current.has(msgId)) continue;
        seenClientMsgIdsRef.current.add(msgId);

        const eligibleByScope =
          !item.archivedAt &&
          (!onlyMineOrUnassigned ||
            !item.assignedConsultantId ||
            item.assignedConsultantId === currentConsultantId);
        if (eligibleByScope && item.hasUnreadFromClient) fresh.push(item);
      }
      if (fresh.length === 0) return;

      if (soundEnabled) {
        const played = playSoftChime();
        if (!played) setSoundWarning("Som indisponível neste navegador");
      }

      // Notificação do sistema só com a aba em segundo plano; sem o texto da mensagem.
      if (
        notifyEnabled &&
        typeof Notification !== "undefined" &&
        Notification.permission === "granted" &&
        document.visibilityState !== "visible"
      ) {
        const first = fresh[0]!;
        const who = extractFirstName(first.clientName) || "uma cliente";
        try {
          const n = new Notification(
            fresh.length > 1
              ? `${fresh.length} novas mensagens de clientes`
              : `Nova mensagem de ${who}`,
            {
              body: "Abra o painel para responder.",
              tag: "glowing-desk-inbox",
            },
          );
          n.onclick = () => {
            window.focus();
            n.close();
          };
        } catch {
          /* navegador sem suporte a Notification no contexto atual */
        }
      }
    },
    [currentConsultantId, onlyMineOrUnassigned, soundEnabled, notifyEnabled],
  );

  const refreshQueue = useCallback(
    async (opts?: { reset?: boolean }) => {
      if (queueInFlightRef.current && !opts?.reset) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setSyncState("offline");
        return;
      }
      queueInFlightRef.current = true;
      const requestedUrl = buildQueueUrl();
      try {
        const res = await fetch(requestedUrl, { cache: "no-store" });
        if (!res.ok) throw new Error("QUEUE_FAIL");
        const data = (await res.json()) as ConsultantInboxPage;
        // Filtro mudou enquanto a resposta vinha: descarta.
        if (requestedUrl !== buildQueueUrlRef.current()) return;
        const items = data.items || [];

        notifyNewClientMessages(items);

        setConversations((prev) =>
          mergeQueuePages(items, prev, !opts?.reset && filter !== "pending"),
        );
        if (opts?.reset) setNextCursor(data.nextCursor);
        setServerPendingCount(data.counts?.pending ?? 0);
        if (data.consultants) setConsultants(data.consultants);
        if (data.serverNow) {
          setServerNow(data.serverNow);
          setClockTick(new Date(data.serverNow).getTime());
        }
        lastSyncAtRef.current = Date.now();
        setSyncState("live");
      } catch {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          setSyncState("offline");
        } else if (
          lastSyncAtRef.current > 0 &&
          Date.now() - lastSyncAtRef.current > 30_000
        ) {
          setSyncState("delayed");
        }
      } finally {
        queueInFlightRef.current = false;
      }
    },
    [buildQueueUrl, filter, notifyNewClientMessages],
  );

  // Recarrega a fila do zero quando muda filtro, busca, etiqueta ou "minhas".
  const firstQueueLoadRef = useRef(true);
  useEffect(() => {
    if (firstQueueLoadRef.current) {
      firstQueueLoadRef.current = false;
      return;
    }
    const raf = window.requestAnimationFrame(() => {
      void refreshQueue({ reset: true });
    });
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, debouncedQuery, tagFilter, onlyMineOrUnassigned]);

  async function loadMoreConversations() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetch(buildQueueUrl(nextCursor), { cache: "no-store" });
      if (!res.ok) throw new Error("MORE_FAIL");
      const data = (await res.json()) as ConsultantInboxPage;
      setConversations((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...data.items.filter((c) => !seen.has(c.id))];
      });
      setNextCursor(data.nextCursor);
    } catch {
      setLiveStatus("Não foi possível carregar mais conversas.");
    } finally {
      setLoadingMore(false);
    }
  }

  const loadDossier = useCallback(async (threadId: string) => {
    setLoadingDossier(true);
    setDossierError(false);
    try {
      const res = await fetch(`/api/conversations/${threadId}/dossier`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("DOSSIER_FAIL");
      const data = (await res.json()) as { dossier: ClientDossier };
      if (selectedIdRef.current !== threadId) return;
      setDossier(data.dossier);
    } catch {
      if (selectedIdRef.current === threadId) setDossierError(true);
    } finally {
      if (selectedIdRef.current === threadId) setLoadingDossier(false);
    }
  }, []);

  const loadThreadDetail = useCallback(
    async (threadId: string, opts?: { silent?: boolean }) => {
      const reqId = ++detailReqIdRef.current;
      if (!opts?.silent) {
        setLoadingDetail(true);
        setDetailError(false);
      }

      const wasAtBottom = isNearBottom();
      const prevHadMessages = lastMsgIdRef.current !== null;
      try {
        const res = await fetch(`/api/conversations/${threadId}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("DETAIL_FAIL");
        const data = (await res.json()) as ConsultantConversationDetail;

        // Invalida resposta atrasada caso a consultora já tenha trocado de conversa
        if (reqId !== detailReqIdRef.current) return;

        const latestMsgs = data.messages || [];
        const lastId = latestMsgs[latestMsgs.length - 1]?.id ?? null;
        const grew = lastId !== null && lastId !== lastMsgIdRef.current;
        lastMsgIdRef.current = lastId;

        if (opts?.silent) {
          setMessages((prev) => mergeTimeline(latestMsgs, prev));
        } else {
          setMessages(latestMsgs);
          setHasOlder(data.hasOlder);
        }
        setClientLastReadAt(data.clientLastReadAt);
        setDetailError(false);
        if (data.serverNow) {
          setServerNow(data.serverNow);
          setClockTick(new Date(data.serverNow).getTime());
        }
        setSelectedSnapshot(data.thread);
        applyThreadUpdate(data.thread);

        if (data.thread.lastClientMessageId) {
          seenClientMsgIdsRef.current.add(data.thread.lastClientMessageId);
        }

        if (!opts?.silent) {
          window.requestAnimationFrame(() => scrollToBottom("auto"));
        } else if (grew && prevHadMessages) {
          if (wasAtBottom) {
            window.requestAnimationFrame(() => scrollToBottom("smooth"));
          } else {
            setHasNewBelow(true);
          }
        }

        if (data.thread.unreadForConsultant > 0) {
          // Em segundo plano: a conversa já está na tela, não espera o "lido".
          void fetch(`/api/conversations/${threadId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "mark_read" }),
          })
            .then(async (readRes) => {
              if (!readRes.ok || reqId !== detailReqIdRef.current) return;
              const readData = (await readRes.json()) as {
                thread: ConsultantQueueItem;
              };
              applyThreadUpdate(readData.thread);
            })
            .catch(() => {});
        }
      } catch {
        if (reqId === detailReqIdRef.current && !opts?.silent) {
          setDetailError(true);
        }
      } finally {
        if (reqId === detailReqIdRef.current && !opts?.silent) {
          setLoadingDetail(false);
        }
      }
    },
    [isNearBottom, scrollToBottom, applyThreadUpdate],
  );

  async function loadOlderMessages() {
    if (!selectedId || loadingOlder || messages.length === 0) return;
    const threadId = selectedId;
    const oldest = messages[0]!.createdAt;
    const container = messagesScrollRef.current;
    const prevHeight = container?.scrollHeight ?? 0;
    setLoadingOlder(true);
    try {
      const res = await fetch(
        `/api/conversations/${threadId}?before=${encodeURIComponent(oldest)}`,
        { cache: "no-store" },
      );
      if (!res.ok) throw new Error("OLDER_FAIL");
      const data = (await res.json()) as ConsultantConversationDetail;
      if (selectedIdRef.current !== threadId) return;
      setMessages((prev) => {
        const ids = new Set(prev.map((m) => m.id));
        return [...data.messages.filter((m) => !ids.has(m.id)), ...prev];
      });
      setHasOlder(data.hasOlder);
      // Mantém a posição de leitura depois de inserir acima.
      window.requestAnimationFrame(() => {
        const el = messagesScrollRef.current;
        if (el) el.scrollTop += el.scrollHeight - prevHeight;
      });
    } catch {
      setLiveStatus("Não foi possível carregar mensagens anteriores.");
    } finally {
      setLoadingOlder(false);
    }
  }

  // Carrega detalhe ao mudar de conversa
  useEffect(() => {
    selectedIdRef.current = selectedId;
    if (activeTab !== "conversations" || !selectedId) return;
    lastMsgIdRef.current = null;
    const raf = window.requestAnimationFrame(() => {
      setDossier(null);
      setMessages([]);
      setHasOlder(false);
      setClientLastReadAt(null);
      setActionError("");
      setQuickManagerOpen(false);
      void loadDossier(selectedId);
      setHasNewBelow(false);
      setComposerMode("reply");
      setComposerError("");
      setAttachmentNotice("");
      setArchiveConfirmOpen(false);
      setQuickMenuOpen(false);
      void loadThreadDetail(selectedId);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeTab, selectedId, loadThreadDetail, loadDossier]);

  // Polling a cada 15s enquanto Conversas estiver visível + foco/reconexão + relógio de 60s
  useEffect(() => {
    if (activeTab !== "conversations") return;

    const onOnline = () => {
      void refreshQueue();
      if (selectedId) void loadThreadDetail(selectedId, { silent: true });
    };
    const onOffline = () => setSyncState("offline");
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshQueue();
        if (selectedId) void loadThreadDetail(selectedId, { silent: true });
      }
    };

    window.addEventListener("focus", onOnline);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisibility);

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void refreshQueue();
      if (selectedId) void loadThreadDetail(selectedId, { silent: true });
    }, 15_000);

    const minuteTimer = window.setInterval(() => {
      setClockTick((t) => t + 60_000);
      if (
        lastSyncAtRef.current > 0 &&
        Date.now() - lastSyncAtRef.current > 30_000 &&
        navigator.onLine
      ) {
        setSyncState("delayed");
      }
    }, 60_000);

    return () => {
      window.removeEventListener("focus", onOnline);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(pollTimer);
      window.clearInterval(minuteTimer);
    };
  }, [activeTab, selectedId, refreshQueue, loadThreadDetail]);

  // Fecha gaveta do dossiê com Escape
  useEffect(() => {
    if (!dossierDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setDossierDrawerOpen(false);
        window.requestAnimationFrame(() => dossierBtnRef.current?.focus());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dossierDrawerOpen]);

  function toggleSound() {
    setSoundWarning("");
    if (soundEnabled) {
      setSoundEnabled(false);
      try {
        window.localStorage.setItem(soundPrefKey, "off");
      } catch {
        /* ignore */
      }
      return;
    }
    const ok = unlockNotifyChime();
    if (!ok) {
      setSoundWarning("Som indisponível neste navegador");
      return;
    }
    setSoundEnabled(true);
    try {
      window.localStorage.setItem(soundPrefKey, "on");
    } catch {
      /* ignore */
    }
  }

  function openConversation(threadId: string) {
    const item = conversations.find((c) => c.id === threadId) ?? null;
    setSelectedSnapshot(item);
    setSelectedId(threadId);
    setMobileDetailOpen(true);
  }

  async function toggleNotify() {
    if (notifyEnabled) {
      setNotifyEnabled(false);
      try {
        window.localStorage.setItem(notifyPrefKey, "off");
      } catch {
        /* ignore */
      }
      return;
    }
    if (typeof Notification === "undefined") {
      setSoundWarning("Notificações indisponíveis neste navegador");
      return;
    }
    const permission =
      Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
    if (permission !== "granted") {
      setSoundWarning(
        "Notificações bloqueadas. Libere nas configurações do navegador.",
      );
      return;
    }
    setSoundWarning("");
    setNotifyEnabled(true);
    try {
      window.localStorage.setItem(notifyPrefKey, "on");
    } catch {
      /* ignore */
    }
  }

  function openQuickMenu() {
    setQuickMenuOpen(true);
    setQuickFocusIdx(0);
    window.requestAnimationFrame(() => quickItemRefs.current[0]?.focus());
  }

  function closeQuickMenu(returnFocus = true) {
    setQuickMenuOpen(false);
    if (returnFocus) {
      window.requestAnimationFrame(() => quickBtnRef.current?.focus());
    }
  }

  function handleQuickMenuKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    const total = quickReplies.length;
    if (e.key === "Escape") {
      e.preventDefault();
      closeQuickMenu();
      return;
    }
    if (total === 0) return;
    let next = quickFocusIdx;
    if (e.key === "ArrowDown") next = (quickFocusIdx + 1) % total;
    else if (e.key === "ArrowUp") next = (quickFocusIdx - 1 + total) % total;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = total - 1;
    else return;
    e.preventDefault();
    setQuickFocusIdx(next);
    quickItemRefs.current[next]?.focus();
  }

  const loadValidations = useCallback(async () => {
    const params = new URLSearchParams({ status: validationFilter });
    const q = validationQuery.trim();
    if (q) params.set("q", q);
    try {
      const res = await fetch(`/api/reviews?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("VALIDATIONS_FAIL");
      const data = (await res.json()) as {
        items: ValidationQueueItem[];
        pendingCount: number;
      };
      setValidations(data.items);
      setValidationPendingCount(data.pendingCount);
      setValidationsError(false);
    } catch {
      setValidationsError(true);
    }
  }, [validationFilter, validationQuery]);

  // Validações: carrega ao abrir a aba / mudar filtro e atualiza a cada 30s.
  useEffect(() => {
    if (activeTab !== "validations") return;
    const debounce = window.setTimeout(() => void loadValidations(), 250);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadValidations();
    }, 30_000);
    return () => {
      window.clearTimeout(debounce);
      window.clearInterval(timer);
    };
  }, [activeTab, loadValidations]);

  function closeMobileDetail() {
    setMobileDetailOpen(false);
    window.requestAnimationFrame(() => {
      const target = selectedId ? rowRefs.current.get(selectedId) : null;
      if (target) target.focus();
      else queueHeadingRef.current?.focus();
    });
  }

  function insertTextIntoReply(
    textToInsert: string,
    mode: "inline" | "paragraph",
    announce?: string,
  ) {
    if (!selectedId || composerMode !== "reply") return;
    const el = textareaRef.current;
    const prevText = currentDraft.reply;
    const start = el ? el.selectionStart : prevText.length;
    const end = el ? el.selectionEnd : prevText.length;

    let nextText: string;
    let nextCursor: number;

    if (mode === "inline") {
      const before = prevText.slice(0, start);
      const after = prevText.slice(end);
      const needsSpaceBefore = before.length > 0 && !/[\s(\n]$/.test(before);
      const needsSpaceAfter = after.length > 0 && !/^[\s.,;:!?)\n]/.test(after);
      const piece = `${needsSpaceBefore ? " " : ""}${textToInsert}${needsSpaceAfter ? " " : ""}`;
      nextText = `${before}${piece}${after}`;
      nextCursor = before.length + piece.length;
    } else {
      const before = prevText.slice(0, start);
      const after = prevText.slice(end);
      const sepBefore =
        before.trim().length > 0 && !before.endsWith("\n\n")
          ? before.endsWith("\n")
            ? "\n"
            : "\n\n"
          : "";
      const sepAfter =
        after.trim().length > 0 && !after.startsWith("\n") ? "\n\n" : "";
      const piece = `${sepBefore}${textToInsert}${sepAfter}`;
      nextText = `${before}${piece}${after}`;
      nextCursor = before.length + piece.length;
    }

    if (nextText.length > 2000) {
      setComposerError(
        "O texto ultrapassaria o limite de 2.000 caracteres. Ajuste o rascunho antes de inserir.",
      );
      return;
    }

    setComposerError("");
    updateDraft(selectedId, (d) => ({
      ...d,
      reply: nextText,
      replyKey: null,
    }));

    if (announce) setLiveStatus(announce);

    window.requestAnimationFrame(() => {
      const input = textareaRef.current;
      if (input) {
        input.focus({ preventScroll: true });
        input.setSelectionRange(nextCursor, nextCursor);
      }
    });
  }

  function handleDossierUpdate(next: ClientDossier) {
    setDossier(next);
    // Etiquetas aparecem na fila: reflete na hora em todas as conversas da cliente.
    if (next.clientId) {
      const tags = next.tags;
      setConversations((prev) =>
        prev.map((c) => (c.clientId === next.clientId ? { ...c, tags } : c)),
      );
      setKnownTags((prev) => [...new Set([...prev, ...tags])]);
    }
  }

  function handleInsertColorFromDossier(colorName: string) {
    if (dossierDrawerOpen) {
      setDossierDrawerOpen(false);
    }
    insertTextIntoReply(colorName, "inline", "Cor inserida no rascunho");
  }

  function handleSelectFiles(event: ChangeEvent<HTMLInputElement>) {
    const fileList = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = "";
    if (!selectedId || fileList.length === 0) return;

    const { accepted, errors } = validateAttachmentBatch(
      fileList.map((f) => ({ name: f.name, type: f.type, size: f.size })),
      currentDraft.files.length,
    );

    setAttachmentNotice(errors.join(" · "));

    if (accepted.length > 0) {
      const added: PendingImageFile[] = accepted.map((a) => {
        const file = fileList[a.index]!;
        return {
          id: makeKey(),
          file,
          previewUrl: URL.createObjectURL(file),
        };
      });
      updateDraft(selectedId, (d) => ({
        ...d,
        files: [...d.files, ...added].slice(0, MAX_ATTACHMENTS_PER_MESSAGE),
        replyKey: null,
      }));
    }
  }

  function handleRemoveFile(fileId: string) {
    if (!selectedId) return;
    updateDraft(selectedId, (d) => {
      const target = d.files.find((f) => f.id === fileId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return {
        ...d,
        files: d.files.filter((f) => f.id !== fileId),
        replyKey: null,
      };
    });
  }

  async function submitComposer() {
    if (!selectedId || sending) return;
    const targetThreadId = selectedId;
    const targetMode = composerMode;
    const draft = draftsByThread[targetThreadId] ?? EMPTY_DRAFT;
    const text =
      targetMode === "reply" ? draft.reply.trim() : draft.note.trim();

    if (targetMode === "internal_note" && !text) return;
    if (targetMode === "reply" && !text && draft.files.length === 0) return;

    const idemKey =
      targetMode === "reply"
        ? draft.replyKey || makeKey()
        : draft.noteKey || makeKey();

    updateDraft(targetThreadId, (d) =>
      targetMode === "reply"
        ? { ...d, replyKey: idemKey }
        : { ...d, noteKey: idemKey },
    );

    setSending(true);
    setComposerError("");
    setLiveStatus(
      targetMode === "reply" && draft.files.length > 0 ? "Enviando…" : "",
    );

    try {
      let res: Response;
      if (targetMode === "reply" && draft.files.length > 0) {
        const fd = new FormData();
        fd.set("mode", "reply");
        fd.set("body", text);
        fd.set("idempotencyKey", idemKey);
        for (const item of draft.files) {
          fd.append("images", item.file, item.file.name);
        }
        res = await fetch(`/api/conversations/${targetThreadId}`, {
          method: "POST",
          body: fd,
        });
      } else {
        res = await fetch(`/api/conversations/${targetThreadId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: targetMode,
            body: text,
            idempotencyKey: idemKey,
          }),
        });
      }

      const data = (await res
        .json()
        .catch(() => ({}))) as Partial<ConsultantConversationDetail> & {
        error?: string;
      };

      if (!res.ok || !data.thread) {
        throw new Error(
          data.error ||
            (draft.files.length > 0
              ? ATTACHMENT_ERRORS.uploadFailed
              : "Não foi possível enviar a mensagem."),
        );
      }

      // Limpa somente o rascunho da conversa/modo confirmados (jamais apaga outro!)
      updateDraft(targetThreadId, (d) => {
        if (targetMode === "reply") {
          for (const f of d.files) URL.revokeObjectURL(f.previewUrl);
          return { ...d, reply: "", files: [], replyKey: null };
        }
        return { ...d, note: "", noteKey: null };
      });
      setAttachmentNotice("");

      applyThreadUpdate(data.thread);

      if (selectedIdRef.current === targetThreadId) {
        const latest = data.messages || [];
        setMessages((prev) => mergeTimeline(latest, prev));
        setClientLastReadAt(data.clientLastReadAt ?? null);
        if (data.serverNow) {
          setServerNow(data.serverNow);
          setClockTick(new Date(data.serverNow).getTime());
        }
        lastMsgIdRef.current = latest[latest.length - 1]?.id ?? null;
        window.requestAnimationFrame(() => scrollToBottom("smooth"));
      }
      // Pendência e contagem mudaram: atualiza a fila sem esperar o próximo ciclo.
      void refreshQueue();

      setLiveStatus(
        targetMode === "reply" ? "Resposta enviada" : "Nota interna salva",
      );
    } catch (err) {
      setComposerError(
        err instanceof Error
          ? err.message
          : "Não foi possível enviar a mensagem.",
      );
    } finally {
      setSending(false);
    }
  }

  function handleComposerSubmit(e: FormEvent) {
    e.preventDefault();
    void submitComposer();
  }

  function handleTextareaKeyDown(e: ReactKeyboardEvent<HTMLTextAreaElement>) {
    if (composerMode !== "reply") return;
    if (e.nativeEvent.isComposing) return;
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      void submitComposer();
    }
  }

  function applyDetail(detail: ConsultantConversationDetail) {
    applyThreadUpdate(detail.thread);
    setSelectedSnapshot(detail.thread);
    setMessages((prev) => mergeTimeline(detail.messages, prev));
    setClientLastReadAt(detail.clientLastReadAt);
  }

  async function readActionError(res: Response, fallback: string) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    return data.error || fallback;
  }

  async function handleAssign() {
    if (!selectedThread || actionBusy) return;
    setActionBusy(true);
    setActionError("");
    try {
      const res = await fetch(`/api/conversations/${selectedThread.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assign",
          expectedAssigneeId: selectedThread.assignedConsultantId,
        }),
      });
      if (res.status === 409) {
        const data = (await res.json().catch(() => ({}))) as {
          detail?: ConsultantConversationDetail;
          error?: string;
        };
        if (data.detail) {
          applyDetail(data.detail);
          const msg = `Conversa já assumida por ${data.detail.thread.assignedConsultantName || "outra consultora"}.`;
          setActionError(msg);
          setLiveStatus(msg);
          return;
        }
        const msg = data.error || "Não foi possível assumir a conversa.";
        setActionError(msg);
        setLiveStatus(msg);
        return;
      }
      if (!res.ok) {
        const msg = await readActionError(
          res,
          "Não foi possível assumir a conversa.",
        );
        setActionError(msg);
        setLiveStatus(msg);
        return;
      }
      const data = (await res.json()) as ConsultantConversationDetail;
      applyDetail(data);
      setLiveStatus("Conversa atribuída a você.");
    } catch {
      const msg = "Falha de conexão ao assumir. Tente de novo.";
      setActionError(msg);
      setLiveStatus(msg);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleArchiveToggle(action: "archive" | "unarchive") {
    if (!selectedThread || actionBusy) return;
    setActionBusy(true);
    setActionError("");
    try {
      const res = await fetch(`/api/conversations/${selectedThread.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const msg = await readActionError(
          res,
          action === "archive"
            ? "Não foi possível arquivar a conversa."
            : "Não foi possível reabrir a conversa.",
        );
        setActionError(msg);
        setLiveStatus(msg);
        return;
      }
      const data = (await res.json()) as ConsultantConversationDetail;
      applyDetail(data);
      setArchiveConfirmOpen(false);
      setLiveStatus(
        action === "archive" ? "Conversa arquivada." : "Conversa reaberta.",
      );
      void refreshQueue();
    } catch {
      const msg = "Falha de conexão. Tente de novo.";
      setActionError(msg);
      setLiveStatus(msg);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleTransferConfirm(toConsultantId: string, note: string) {
    if (!selectedThread || actionBusy) return;
    setActionBusy(true);
    setTransferError("");
    try {
      const res = await fetch(`/api/conversations/${selectedThread.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "transfer",
          toConsultantId,
          note,
          expectedAssigneeId: selectedThread.assignedConsultantId,
        }),
      });
      const data = (await res
        .json()
        .catch(() => ({}))) as Partial<ConsultantConversationDetail> & {
        error?: string;
        code?: string;
        detail?: ConsultantConversationDetail;
      };

      if (res.status === 409 && data.detail) {
        applyDetail(data.detail);
        setTransferError(
          "A responsável já mudou. Confira o novo estado e escolha o destino novamente.",
        );
        return;
      }

      if (!res.ok || !data.thread) {
        setTransferError(
          data.error || "Não foi possível encaminhar. Tente de novo.",
        );
        return;
      }

      applyDetail(data as ConsultantConversationDetail);
      void refreshQueue();

      const targetName =
        data.thread.assignedConsultantName || "outra consultora";
      setTransferOpen(false);
      setLiveStatus(`Conversa encaminhada para ${targetName}`);

      if (
        onlyMineOrUnassigned &&
        data.thread.assignedConsultantId !== currentConsultantId
      ) {
        setMobileDetailOpen(false);
        window.requestAnimationFrame(() => queueHeadingRef.current?.focus());
      } else {
        window.requestAnimationFrame(() => transferBtnRef.current?.focus());
      }
    } catch {
      setTransferError("Não foi possível encaminhar. Tente de novo.");
    } finally {
      setActionBusy(false);
    }
  }

  const nowDate = useMemo(() => new Date(clockTick), [clockTick]);

  const selectedWindowBadge = useMemo(() => {
    if (!selectedThread) return null;
    if (selectedThread.accessReason === "payments_off") {
      return { label: "Atendimento disponível", tone: "active" as const };
    }
    const chip = formatDeskAccessChip(
      {
        accessReason: selectedThread.accessReason,
        trialEndsAt: selectedThread.trialEndsAt,
      },
      { now: nowDate, locale: "pt" },
    );
    if (chip.tone === "none" || !chip.fullLabel) return null;
    return {
      label: chip.fullLabel,
      title: chip.deadlineLabel || undefined,
      tone:
        chip.tone === "urgent"
          ? ("urgent" as const)
          : chip.tone === "expired"
            ? ("muted" as const)
            : ("active" as const),
    };
  }, [selectedThread, nowDate]);

  const emptyListCopy = (() => {
    if (searchQuery.trim() || tagFilter) {
      return {
        title: "Nenhuma conversa corresponde à busca.",
        hint: "Tente o nome da cliente, a estação, um trecho da mensagem ou outra etiqueta.",
        canClearSearch: true,
      };
    }
    if (filter === "pending") {
      return {
        title: "Tudo em dia por aqui. Nenhuma conversa aguarda resposta.",
        hint: "Quando uma cliente enviar uma nova mensagem, ela aparece aqui.",
        canClearSearch: false,
      };
    }
    return {
      title: "Nenhuma conversa por aqui.",
      hint: "As mensagens das clientes aparecem nesta fila.",
      canClearSearch: false,
    };
  })();

  const canSendCurrent =
    composerMode === "internal_note"
      ? Boolean(currentDraft.note.trim())
      : Boolean(currentDraft.reply.trim() || currentDraft.files.length > 0);

  const visibleCountLabel = pendingCount > 99 ? "99+" : String(pendingCount);

  // Chat da cliente encerrado (prazo vencido sem renovação): resposta permitida, com aviso.
  const clientChatClosed = Boolean(
    selectedThread &&
    selectedThread.canClientSend === false &&
    selectedThread.accessReason !== "payments_off",
  );
  const closedShortLabel = (() => {
    if (!selectedThread || !clientChatClosed) return "";
    // Curto para caber na linha das ferramentas; a data fica no balão.
    return selectedThread.accessReason === "expired"
      ? "Chat encerrado"
      : "Chat não liberado";
  })();
  const closedBannerText = (() => {
    if (!selectedThread || !clientChatClosed) return "";
    const ends = selectedThread.trialEndsAt
      ? formatShortDate(selectedThread.trialEndsAt)
      : null;
    if (selectedThread.accessReason === "expired" && ends) {
      return `O chat desta cliente encerrou em ${ends}. Ela verá sua mensagem, mas só poderá responder se comprar mais 72h.`;
    }
    return "O chat desta cliente não está liberado. Ela verá sua mensagem, mas só poderá responder depois de liberar o chat.";
  })();

  return {
    actionBusy,
    actionError,
    activeTab,
    archiveConfirmOpen,
    attachmentNotice,
    canSendCurrent,
    clientChatClosed,
    clientLastReadAt,
    closeMobileDetail,
    closeQuickMenu,
    closedBannerText,
    closedShortLabel,
    composerError,
    composerMode,
    currentConsultantId,
    currentDraft,
    detailError,
    dossier,
    dossierBtnRef,
    dossierDrawerOpen,
    dossierError,
    emptyListCopy,
    fileInputRef,
    filter,
    handleArchiveToggle,
    handleAssign,
    handleComposerSubmit,
    handleDossierUpdate,
    handleInsertColorFromDossier,
    handleQuickMenuKeyDown,
    handleRemoveFile,
    handleSelectFiles,
    handleTextareaKeyDown,
    handleTransferConfirm,
    hasNewBelow,
    hasOlder,
    insertTextIntoReply,
    isAdmin,
    isNearBottom,
    knownTags,
    liveStatus,
    loadDossier,
    loadMoreConversations,
    loadOlderMessages,
    loadThreadDetail,
    loadValidations,
    loadingDetail,
    loadingDossier,
    loadingMore,
    loadingOlder,
    messages,
    messagesScrollRef,
    mobileDetailOpen,
    nextCursor,
    notifyEnabled,
    nowDate,
    onlyMineOrUnassigned,
    openConversation,
    openQuickMenu,
    pendingCount,
    queueHeadingRef,
    quickBtnRef,
    quickFocusIdx,
    quickItemRefs,
    quickManagerMounted,
    quickManagerOpen,
    quickMenuOpen,
    quickReplies,
    quickReplyRecords,
    refreshQueue,
    rowRefs,
    scrollToBottom,
    searchQuery,
    selectedId,
    selectedOutOfFilter,
    selectedThread,
    selectedWindowBadge,
    sending,
    serverNow,
    setActionError,
    setActiveTab,
    setArchiveConfirmOpen,
    setComposerError,
    setComposerMode,
    setDossierDrawerOpen,
    setFilter,
    setHasNewBelow,
    setOnlyMineOrUnassigned,
    setQuickManagerOpen,
    setQuickMenuOpen,
    setQuickReplyRecords,
    setSearchQuery,
    setTagFilter,
    setTransferError,
    setTransferOpen,
    setValidationFilter,
    setValidationQuery,
    soundEnabled,
    soundWarning,
    suggestedFilterForSelected,
    syncState,
    tagFilter,
    textareaRef,
    toggleNotify,
    toggleSound,
    transferBtnRef,
    transferError,
    transferMounted,
    transferOpen,
    transferOptions,
    updateDraft,
    validationFilter,
    validationPendingCount,
    validationQuery,
    validations,
    validationsError,
    visibleConversations,
    visibleCountLabel,
  };
}

export type ConsultantWorkspaceVM = ReturnType<typeof useConsultantWorkspace>;
