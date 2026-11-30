"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Clock,
  ExternalLink,
  ImagePlus,
  Lock,
  MessageSquare,
  PanelRight,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { ClientDossierPanel } from "@/components/consultant/ClientDossierPanel";
import { TransferDialog } from "@/components/consultant/TransferDialog";
import { SafeMessageContent } from "@/components/desk/SafeMessageContent";
import {
  ATTACHMENT_ERRORS,
  MAX_ATTACHMENTS_PER_MESSAGE,
  validateAttachmentBatch,
} from "@/lib/desk/attachments";
import {
  filterAndSortConsultantQueue,
  formatDayDividerLabel,
  formatDeskAccessChip,
  formatRelativeWait,
  type ConsultantQueueFilter,
  type ConsultantQueueItem,
} from "@/lib/desk/chat-window";
import type {
  ClientDossier,
  ConsultantTimelineEntry,
} from "@/lib/desk/consultant-inbox";
import { playSoftChime, unlockNotifyChime } from "@/lib/desk/notify-chime";
import { PUBLIC_COMPOSER_PRIVACY_HINT } from "@/lib/desk/pii-filter";
import { buildQuickReplies } from "@/lib/desk/quick-replies";

export type ValidationQueueItem = {
  id: string;
  clientName: string;
  seasonName: string | null;
  status: "PENDING" | "READY" | "NEEDS_REVIEW" | "APPROVED";
  confidence: number | null;
  createdAt: string;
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

type Props = {
  currentConsultantId: string;
  initialConversations: ConsultantQueueItem[];
  initialConsultants: Array<{ id: string; name: string }>;
  initialValidations: ValidationQueueItem[];
  initialServerNow: string;
};

const VALIDATION_STATUS_LABEL: Record<string, string> = {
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
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `k-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatTimeOnly(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatShortDate(iso: string | null): string {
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

export function ConsultantWorkspace({
  currentConsultantId,
  initialConversations,
  initialConsultants,
  initialValidations,
  initialServerNow,
}: Props) {
  const [activeTab, setActiveTab] = useState<"conversations" | "validations">(
    "conversations",
  );
  const [conversations, setConversations] =
    useState<ConsultantQueueItem[]>(initialConversations);
  const [consultants] = useState(initialConsultants);
  const [serverNow, setServerNow] = useState<string>(initialServerNow);
  const [clockTick, setClockTick] = useState<number>(() =>
    new Date(initialServerNow).getTime(),
  );

  const [filter, setFilter] = useState<ConsultantQueueFilter>("pending");
  const [onlyMineOrUnassigned, setOnlyMineOrUnassigned] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialConversations.find((c) => !c.archivedAt && c.hasPendingReply)?.id ??
      initialConversations.find((c) => !c.archivedAt)?.id ??
      null,
  );
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [dossierDrawerOpen, setDossierDrawerOpen] = useState(false);

  // Estado da conversa aberta
  const [messages, setMessages] = useState<ConsultantTimelineEntry[]>([]);
  const [dossier, setDossier] = useState<ClientDossier | null>(null);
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

  // Ações de cabeçalho
  const [actionBusy, setActionBusy] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferError, setTransferError] = useState("");

  // Polling, conexão e som
  const [syncState, setSyncState] = useState<"live" | "delayed" | "offline">(
    "live",
  );
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundWarning, setSoundWarning] = useState("");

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
  const queueHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const dossierBtnRef = useRef<HTMLButtonElement | null>(null);
  const transferBtnRef = useRef<HTMLButtonElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef(0);

  const soundPrefKey = `glowing:desk-sound:${currentConsultantId}`;

  // Carrega preferência de som após montagem (sem setState síncrono no effect)
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      try {
        if (window.localStorage.getItem(soundPrefKey) === "on") {
          setSoundEnabled(true);
        }
      } catch {
        /* localStorage indisponível */
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [soundPrefKey]);

  const selectedThread = useMemo(
    () => conversations.find((c) => c.id === selectedId) ?? null,
    [conversations, selectedId],
  );

  const currentDraft: ThreadDraft = selectedId
    ? draftsByThread[selectedId] ?? EMPTY_DRAFT
    : EMPTY_DRAFT;

  const updateDraft = useCallback(
    (threadId: string, updater: (prev: ThreadDraft) => ThreadDraft) => {
      setDraftsByThread((prev) => ({
        ...prev,
        [threadId]: updater(prev[threadId] ?? EMPTY_DRAFT),
      }));
    },
    [],
  );

  const pendingCount = useMemo(
    () =>
      conversations.filter(
        (c) =>
          !c.archivedAt &&
          c.hasPendingReply &&
          (!onlyMineOrUnassigned ||
            !c.assignedConsultantId ||
            c.assignedConsultantId === currentConsultantId),
      ).length,
    [conversations, onlyMineOrUnassigned, currentConsultantId],
  );

  const visibleConversations = useMemo(
    () =>
      filterAndSortConsultantQueue(conversations, {
        filter,
        query: searchQuery,
        onlyMineOrUnassigned,
        consultantId: currentConsultantId,
      }),
    [
      conversations,
      filter,
      searchQuery,
      onlyMineOrUnassigned,
      currentConsultantId,
    ],
  );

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
      buildQuickReplies({
        clientName: dossier?.clientName || selectedThread?.clientName,
        seasonName: dossier?.seasonName || selectedThread?.seasonName,
      }),
    [dossier?.clientName, dossier?.seasonName, selectedThread?.clientName, selectedThread?.seasonName],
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

  const refreshQueue = useCallback(async () => {
    if (queueInFlightRef.current) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setSyncState("offline");
      return;
    }
    queueInFlightRef.current = true;
    try {
      const res = await fetch("/api/consultant/conversations", {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("QUEUE_FAIL");
      const data = (await res.json()) as {
        items: ConsultantQueueItem[];
        serverNow?: string;
      };
      const items = data.items || [];

      // Detecta novas mensagens de clientes elegíveis para tocar 1 chime deduplicado
      let hasBrandNewClientMsg = false;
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
        if (eligibleByScope && item.hasUnreadFromClient) {
          hasBrandNewClientMsg = true;
        }
      }

      if (hasBrandNewClientMsg && soundEnabled) {
        const played = playSoftChime();
        if (!played) {
          setSoundWarning("Som indisponível neste navegador");
        }
      }

      setConversations(items);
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
  }, [currentConsultantId, onlyMineOrUnassigned, soundEnabled]);

  const loadThreadDetail = useCallback(
    async (threadId: string, opts?: { silent?: boolean }) => {
      const reqId = ++detailReqIdRef.current;
      if (!opts?.silent) {
        setLoadingDetail(true);
        setDetailError(false);
      }

      const wasAtBottom = isNearBottom();
      try {
        const res = await fetch(`/api/consultant/conversations/${threadId}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("DETAIL_FAIL");
        const data = (await res.json()) as {
          thread: ConsultantQueueItem;
          messages: ConsultantTimelineEntry[];
          dossier: ClientDossier;
          serverNow?: string;
        };

        // Invalida resposta atrasada caso a consultora já tenha trocado de conversa
        if (reqId !== detailReqIdRef.current) return;

        const nextMsgs = data.messages || [];
        const grew = nextMsgs.length > prevMsgCountRef.current;
        prevMsgCountRef.current = nextMsgs.length;

        setMessages(nextMsgs);
        setDossier(data.dossier);
        setDetailError(false);
        if (data.serverNow) {
          setServerNow(data.serverNow);
          setClockTick(new Date(data.serverNow).getTime());
        }
        setConversations((prev) =>
          prev.map((item) => (item.id === threadId ? data.thread : item)),
        );

        if (data.thread.lastClientMessageId) {
          seenClientMsgIdsRef.current.add(data.thread.lastClientMessageId);
        }

        if (!opts?.silent) {
          window.requestAnimationFrame(() => scrollToBottom("auto"));
        } else if (grew) {
          if (wasAtBottom) {
            window.requestAnimationFrame(() => scrollToBottom("smooth"));
          } else {
            setHasNewBelow(true);
          }
        }

        if (data.thread.unreadForConsultant > 0) {
          const readRes = await fetch(
            `/api/consultant/conversations/${threadId}`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "mark_read" }),
            },
          );
          if (readRes.ok && reqId === detailReqIdRef.current) {
            const readData = (await readRes.json()) as {
              thread: ConsultantQueueItem;
            };
            setConversations((prev) =>
              prev.map((item) =>
                item.id === threadId ? readData.thread : item,
              ),
            );
          }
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
    [isNearBottom, scrollToBottom],
  );

  // Carrega detalhe ao mudar de conversa
  useEffect(() => {
    if (activeTab !== "conversations" || !selectedId) return;
    prevMsgCountRef.current = 0;
    const raf = window.requestAnimationFrame(() => {
      setDossier(null);
      setMessages([]);
      setHasNewBelow(false);
      setComposerMode("reply");
      setComposerError("");
      setAttachmentNotice("");
      setArchiveConfirmOpen(false);
      setQuickMenuOpen(false);
      void loadThreadDetail(selectedId);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeTab, selectedId, loadThreadDetail]);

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
    setSelectedId(threadId);
    setMobileDetailOpen(true);
  }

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
      const needsSpaceBefore =
        before.length > 0 && !/[\s(\n]$/.test(before);
      const needsSpaceAfter =
        after.length > 0 && !/^[\s.,;:!?)\n]/.test(after);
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
        res = await fetch(`/api/consultant/conversations/${targetThreadId}`, {
          method: "POST",
          body: fd,
        });
      } else {
        res = await fetch(`/api/consultant/conversations/${targetThreadId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: targetMode,
            body: text,
            idempotencyKey: idemKey,
          }),
        });
      }

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        thread?: ConsultantQueueItem;
        messages?: ConsultantTimelineEntry[];
        dossier?: ClientDossier;
        serverNow?: string;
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

      setConversations((prev) =>
        prev.map((item) =>
          item.id === targetThreadId ? data.thread! : item,
        ),
      );

      if (selectedId === targetThreadId) {
        setMessages(data.messages || []);
        if (data.dossier) setDossier(data.dossier);
        if (data.serverNow) {
          setServerNow(data.serverNow);
          setClockTick(new Date(data.serverNow).getTime());
        }
        prevMsgCountRef.current = (data.messages || []).length;
        window.requestAnimationFrame(() => scrollToBottom("smooth"));
      }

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

  async function handleAssign() {
    if (!selectedThread || actionBusy) return;
    setActionBusy(true);
    try {
      const res = await fetch(
        `/api/consultant/conversations/${selectedThread.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "assign",
            expectedAssigneeId: selectedThread.assignedConsultantId,
          }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        code?: string;
        detail?: {
          thread: ConsultantQueueItem;
          messages: ConsultantTimelineEntry[];
          dossier: ClientDossier;
        };
        thread?: ConsultantQueueItem;
        messages?: ConsultantTimelineEntry[];
        dossier?: ClientDossier;
      };
      if (res.status === 409 && data.detail) {
        setConversations((prev) =>
          prev.map((item) =>
            item.id === selectedThread.id ? data.detail!.thread : item,
          ),
        );
        setMessages(data.detail.messages);
        setDossier(data.detail.dossier);
        setLiveStatus(
          `Conversa já assumida por ${data.detail.thread.assignedConsultantName || "outra consultora"}.`,
        );
        return;
      }
      if (!res.ok || !data.thread) return;
      setConversations((prev) =>
        prev.map((item) =>
          item.id === selectedThread.id ? data.thread! : item,
        ),
      );
      if (data.messages) setMessages(data.messages);
      if (data.dossier) setDossier(data.dossier);
      setLiveStatus("Conversa atribuída a você.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleArchiveToggle(action: "archive" | "unarchive") {
    if (!selectedThread || actionBusy) return;
    setActionBusy(true);
    try {
      const res = await fetch(
        `/api/consultant/conversations/${selectedThread.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        },
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        thread: ConsultantQueueItem;
        messages: ConsultantTimelineEntry[];
        dossier: ClientDossier;
      };
      setConversations((prev) =>
        prev.map((item) =>
          item.id === selectedThread.id ? data.thread : item,
        ),
      );
      setMessages(data.messages || []);
      setDossier(data.dossier);
      setArchiveConfirmOpen(false);
      setLiveStatus(
        action === "archive" ? "Conversa arquivada." : "Conversa reaberta.",
      );
    } finally {
      setActionBusy(false);
    }
  }

  async function handleTransferConfirm(toConsultantId: string, note: string) {
    if (!selectedThread || actionBusy) return;
    setActionBusy(true);
    setTransferError("");
    try {
      const res = await fetch(
        `/api/consultant/conversations/${selectedThread.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "transfer",
            toConsultantId,
            note,
            expectedAssigneeId: selectedThread.assignedConsultantId,
          }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
        detail?: {
          thread: ConsultantQueueItem;
          messages: ConsultantTimelineEntry[];
          dossier: ClientDossier;
        };
        thread?: ConsultantQueueItem;
        messages?: ConsultantTimelineEntry[];
        dossier?: ClientDossier;
      };

      if (res.status === 409 && data.detail) {
        setConversations((prev) =>
          prev.map((item) =>
            item.id === selectedThread.id ? data.detail!.thread : item,
          ),
        );
        setMessages(data.detail.messages);
        setDossier(data.detail.dossier);
        setTransferError(
          "A responsável já mudou. Confira o novo estado e escolha o destino novamente.",
        );
        return;
      }

      if (!res.ok || !data.thread) {
        setTransferError("Não foi possível encaminhar. Tente de novo.");
        return;
      }

      setConversations((prev) =>
        prev.map((item) =>
          item.id === selectedThread.id ? data.thread! : item,
        ),
      );
      if (data.messages) setMessages(data.messages);
      if (data.dossier) setDossier(data.dossier);

      const targetName =
        data.thread.assignedConsultantName || "outra consultora";
      setTransferOpen(false);
      setLiveStatus(`Conversa encaminhada para ${targetName}`);

      if (onlyMineOrUnassigned && data.thread.assignedConsultantId !== currentConsultantId) {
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
    if (searchQuery.trim()) {
      return {
        title: "Nenhuma conversa corresponde à busca.",
        hint: "Tente buscar pelo nome da cliente ou pela estação da cartela.",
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

  return (
    <section
      className={
        activeTab === "conversations"
          ? "p2-consultant-shell p2-consultant-shell--wide"
          : "shell p2-consultant-page__shell"
      }
    >
      <header className="p2-consultant-page__head">
        <p className="dash-leituras__eyebrow">Painel da consultora</p>
        <h1 className="font-display p2-consultant-page__title">Atendimentos</h1>
      </header>

      <div className="p2-desk">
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
            {initialValidations.length > 0 ? (
              <span className="p2-desk__tab-count">
                {initialValidations.length}
              </span>
            ) : null}
          </button>
        </div>

        {/* Status acessível discreto (anunciado uma vez) */}
        <p className="sr-only" role="status" aria-live="polite">
          {liveStatus}
        </p>

        {activeTab === "conversations" ? (
          <div
            className={`p2-desk-pro${mobileDetailOpen ? " p2-desk-pro--mobile-detail" : ""}`}
          >
            {/* COLUNA 1: FILA */}
            <aside className="p2-desk-pro__queue" aria-label="Fila de conversas">
              <h2
                ref={queueHeadingRef}
                tabIndex={-1}
                className="sr-only"
              >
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
                <span className="sr-only">Buscar por nome ou cartela</span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por nome ou cartela…"
                />
              </label>

              <label className="p2-desk__mine-toggle">
                <input
                  type="checkbox"
                  checked={onlyMineOrUnassigned}
                  onChange={(e) => setOnlyMineOrUnassigned(e.target.checked)}
                />
                <span>Minhas e sem responsável</span>
              </label>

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

                <button
                  type="button"
                  className={`p2-desk-pro__sound-btn${soundEnabled ? " p2-desk-pro__sound-btn--on" : ""}`}
                  aria-pressed={soundEnabled}
                  aria-label={
                    soundEnabled ? "Silenciar avisos" : "Ativar som"
                  }
                  title={soundEnabled ? "Silenciar avisos" : "Ativar som"}
                  onClick={toggleSound}
                >
                  {soundEnabled ? (
                    <Volume2 size={17} aria-hidden />
                  ) : (
                    <VolumeX size={17} aria-hidden />
                  )}
                </button>
              </div>

              {soundWarning ? (
                <p className="p2-desk-pro__sound-warn" role="status">
                  {soundWarning}
                </p>
              ) : null}

              <div className="p2-desk-pro__list-scroll">
                {visibleConversations.length === 0 ? (
                  <div className="p2-desk__empty">
                    <p className="p2-desk__empty-title">
                      {emptyListCopy.title}
                    </p>
                    <p className="p2-desk__empty-hint">{emptyListCopy.hint}</p>
                    {emptyListCopy.canClearSearch ? (
                      <button
                        type="button"
                        className="p2-btn p2-btn--secondary"
                        onClick={() => setSearchQuery("")}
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
                              const toneStyle =
                                chip.tone === "urgent"
                                  ? "border-[#dba898] bg-[#f7e7e0] text-[#1a1208]"
                                  : chip.tone === "expired"
                                    ? "border-[#dfd4c3] bg-[#ede6d8] text-[#5c4d3e]"
                                    : "border-[#c4d3c8] bg-[#eef4f0] text-[#2a4431]";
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
                                  Nova mensagem da cliente
                                </span>
                              ) : null}
                              {item.endingSoon ? (
                                <span className="p2-desk__pill p2-desk__pill--urgent">
                                  <Clock size={12} aria-hidden />
                                  Encerra em breve
                                </span>
                              ) : null}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </aside>

            {/* COLUNA 2: CONVERSA */}
            <section
              className="p2-desk-pro__chat"
              aria-label="Conversa selecionada"
            >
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
                          onClick={() =>
                            setFilter(suggestedFilterForSelected.id)
                          }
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
                          <span>
                            {selectedThread.seasonName || "Sem estação"}
                          </span>
                          <span aria-hidden>·</span>
                          <span>
                            {selectedThread.assignedConsultantName ||
                              "Sem responsável"}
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
                            onClick={() =>
                              void handleArchiveToggle("unarchive")
                            }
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
                          href={`/consultant/reviews/${selectedThread.analysisId}`}
                          className="p2-btn p2-btn--secondary"
                        >
                          <ExternalLink size={15} aria-hidden />
                          <span>Abrir validação</span>
                        </Link>
                      </div>
                    </div>

                    {archiveConfirmOpen ? (
                      <div
                        className="p2-desk-pro__archive-confirm"
                        role="alertdialog"
                        aria-label="Confirmar arquivamento"
                      >
                        <span>
                          Arquivar esta conversa? O histórico permanece
                          disponível em Arquivadas.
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
                            onClick={() =>
                              void loadThreadDetail(selectedThread.id)
                            }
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
                        messages.map((entry, idx) => {
                          const dayLabel = formatDayDividerLabel(
                            entry.createdAt,
                            { now: nowDate },
                          );
                          const prevDayLabel =
                            idx > 0
                              ? formatDayDividerLabel(
                                  messages[idx - 1]!.createdAt,
                                  { now: nowDate },
                                )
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
                                      Encaminhada para{" "}
                                      <strong>{entry.toName}</strong>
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
                                      <span>
                                        Nota interna — invisível à cliente
                                      </span>
                                    </span>
                                    <span className="p2-desk-pro__note-meta">
                                      {entry.authorName || "Equipe"} ·{" "}
                                      <time dateTime={entry.createdAt}>
                                        {formatTimeOnly(entry.createdAt)}
                                      </time>
                                    </span>
                                  </header>
                                  <p className="p2-care__bubble-body">
                                    {entry.body}
                                  </p>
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
                                </article>
                              )}
                            </div>
                          );
                        })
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

                  {/* COMPOSITOR */}
                  {selectedThread.archivedAt ? (
                    <div className="p2-desk-pro__archived-bar">
                      <span>
                        Esta conversa está arquivada. Reabra para enviar novas
                        mensagens.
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
                          Responder à cliente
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
                          <Lock size={14} aria-hidden />
                          <span>Nota interna</span>
                        </button>
                      </div>

                      {composerMode === "internal_note" ? (
                        <p className="p2-desk-pro__note-banner">
                          <Lock size={14} aria-hidden />
                          <span>Só a equipe vê esta nota</span>
                        </p>
                      ) : (
                        <div className="p2-desk-pro__tools-row">
                          <div className="p2-desk-pro__quick-wrap">
                            <button
                              type="button"
                              className="p2-desk-pro__tool-btn"
                              aria-expanded={quickMenuOpen}
                              onClick={() => setQuickMenuOpen((v) => !v)}
                            >
                              <Sparkles size={15} aria-hidden />
                              <span>Respostas rápidas</span>
                            </button>
                            {quickMenuOpen ? (
                              <div
                                className="p2-desk-pro__quick-menu"
                                role="menu"
                                aria-label="Modelos de respostas rápidas"
                              >
                                {quickReplies.map((tpl) => (
                                  <button
                                    key={tpl.id}
                                    type="button"
                                    role="menuitem"
                                    className="p2-desk-pro__quick-item"
                                    onClick={() => {
                                      setQuickMenuOpen(false);
                                      insertTextIntoReply(
                                        tpl.body,
                                        "paragraph",
                                      );
                                    }}
                                  >
                                    <strong>{tpl.label}</strong>
                                    <span>{tpl.body}</span>
                                  </button>
                                ))}
                              </div>
                            ) : null}
                          </div>

                          <button
                            type="button"
                            className="p2-desk-pro__tool-btn"
                            disabled={
                              sending ||
                              currentDraft.files.length >=
                                MAX_ATTACHMENTS_PER_MESSAGE
                            }
                            onClick={() => fileInputRef.current?.click()}
                          >
                            <ImagePlus size={15} aria-hidden />
                            <span>
                              Adicionar imagens ({currentDraft.files.length}/
                              {MAX_ATTACHMENTS_PER_MESSAGE})
                            </span>
                          </button>

                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            multiple
                            className="sr-only"
                            onChange={handleSelectFiles}
                          />
                        </div>
                      )}

                      <label
                        htmlFor="consultant-composer-input"
                        className="sr-only"
                      >
                        {composerMode === "reply"
                          ? "Mensagem para a cliente"
                          : "Escreva uma nota para a equipe"}
                      </label>
                      <textarea
                        ref={textareaRef}
                        id="consultant-composer-input"
                        className="p2-care__textarea p2-desk-pro__textarea"
                        rows={3}
                        maxLength={2000}
                        value={
                          composerMode === "reply"
                            ? currentDraft.reply
                            : currentDraft.note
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
                            : "Escreva uma nota para a equipe…"
                        }
                      />

                      {composerMode === "reply" &&
                      currentDraft.files.length > 0 ? (
                        <div className="p2-desk-pro__draft-files">
                          <div className="p2-desk-pro__draft-thumbs">
                            {currentDraft.files.map((item) => (
                              <div
                                key={item.id}
                                className="p2-desk-pro__draft-thumb"
                              >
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

                      {composerMode === "reply" ? (
                        <p className="p2-care__privacy-hint">
                          {PUBLIC_COMPOSER_PRIVACY_HINT}
                        </p>
                      ) : null}

                      <div className="p2-desk-pro__composer-foot">
                        <div className="p2-desk-pro__composer-meta">
                          <span className="p2-care__char-count">
                            {(composerMode === "reply"
                              ? currentDraft.reply
                              : currentDraft.note
                            ).length}{" "}
                            / 2000
                          </span>
                          {composerMode === "reply" ? (
                            <span className="p2-desk-pro__shortcut">
                              Ctrl + Enter para enviar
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
                              <span>
                                {sending
                                  ? "Salvando…"
                                  : "Salvar nota interna"}
                              </span>
                            </>
                          ) : (
                            <>
                              <Send size={15} aria-hidden />
                              <span>
                                {sending ? "Enviando…" : "Enviar resposta"}
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </section>

            {/* COLUNA 3: DOSSIÊ (desktop >= 1280px) */}
            <aside
              className="p2-desk-pro__dossier"
              aria-label="Dossiê da cliente"
            >
              <ClientDossierPanel
                thread={selectedThread}
                dossier={dossier}
                serverNow={serverNow}
                loading={loadingDetail}
                error={detailError}
                composerMode={composerMode}
                composerDisabled={Boolean(selectedThread?.archivedAt)}
                onRetry={() => {
                  if (selectedId) void loadThreadDetail(selectedId);
                }}
                onInsertColor={handleInsertColorFromDossier}
              />
            </aside>
          </div>
        ) : (
          <section
            className="p2-desk__validations"
            aria-labelledby="validations-heading"
          >
            <div className="p2-desk__validations-head">
              <h2 id="validations-heading" className="font-display text-2xl">
                Validações de cartela
              </h2>
              <p className="p2-desk__validations-sub">
                Fila de leituras para validação da equipe. Priorize as cartelas
                em validação, ajuste a estação se necessário e aprove o laudo.
              </p>
            </div>

            {initialValidations.length === 0 ? (
              <div className="p2-desk__empty">
                <p>Nenhuma cartela aguarda validação.</p>
              </div>
            ) : (
              <ul className="p2-desk__val-list">
                {initialValidations.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={`/consultant/reviews/${item.id}`}
                      className="p2-desk__val-card"
                    >
                      <div>
                        <p className="p2-desk__val-title">
                          {item.clientName} ·{" "}
                          {item.seasonName || "Sem estação"}
                        </p>
                        <p className="p2-desk__val-meta">
                          {VALIDATION_STATUS_LABEL[item.status] || item.status}
                          {item.confidence != null
                            ? ` · referência ${Math.round(item.confidence * 100)}%`
                            : ""}{" "}
                          · {formatShortDate(item.createdAt)}
                        </p>
                      </div>
                      <span className="p2-btn p2-btn--secondary">
                        Abrir validação
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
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
              loading={loadingDetail}
              error={detailError}
              composerMode={composerMode}
              composerDisabled={Boolean(selectedThread?.archivedAt)}
              isDrawer
              onCloseDrawer={() => {
                setDossierDrawerOpen(false);
                window.requestAnimationFrame(() =>
                  dossierBtnRef.current?.focus(),
                );
              }}
              onRetry={() => {
                if (selectedId) void loadThreadDetail(selectedId);
              }}
              onInsertColor={handleInsertColorFromDossier}
            />
          </div>
        </div>
      ) : null}

      {/* Diálogo Encaminhar conversa */}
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
    </section>
  );
}
