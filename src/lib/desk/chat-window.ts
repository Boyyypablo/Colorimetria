import type { ChatAccess } from "./chat-access";

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;
export const URGENT_WINDOW_MS = 48 * HOUR_MS;
export const DEFAULT_TIMEZONE = "America/Sao_Paulo";

/** Formata tempo de espera relativo a partir de waitingSince: Agora, há 14 min, há 2 h, há 3 d. */
export function formatRelativeWait(
  isoDate: string | null | undefined,
  now: Date = new Date(),
): string {
  if (!isoDate) return "";
  const time = new Date(isoDate).getTime();
  if (Number.isNaN(time)) return "";
  const diffMs = Math.max(0, now.getTime() - time);
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "Agora";
  if (mins < 60) return `há ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  return `há ${days} d`;
}

/** Rótulo de separador de dia no histórico: Hoje, Ontem ou "24 de novembro" (com ano se diferente). */
export function formatDayDividerLabel(
  isoDate: string,
  options?: { now?: Date; timeZone?: string },
): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  const now = options?.now ?? new Date();
  let tz = options?.timeZone || DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat("pt-BR", { timeZone: tz }).format(date);
  } catch {
    tz = DEFAULT_TIMEZONE;
  }

  const dayKey = (d: Date) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);

  const targetKey = dayKey(date);
  const todayKey = dayKey(now);
  if (targetKey === todayKey) return "Hoje";

  const yesterday = new Date(now.getTime() - DAY_MS);
  if (targetKey === dayKey(yesterday)) return "Ontem";

  const sameYear = targetKey.slice(0, 4) === todayKey.slice(0, 4);
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: tz,
    day: "numeric",
    month: "long",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(date);
}

/** Calcula idade inteira sem expor a data de nascimento completa. */
export function computeAgeFromBirthDate(
  birthDate: Date | string | null | undefined,
  now: Date = new Date(),
): number | null {
  if (!birthDate) return null;
  const d = typeof birthDate === "string" ? new Date(birthDate) : birthDate;
  if (Number.isNaN(d.getTime())) return null;
  let age = now.getUTCFullYear() - d.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - d.getUTCMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && now.getUTCDate() < d.getUTCDate())
  ) {
    age -= 1;
  }
  return age >= 0 && age <= 120 ? age : null;
}

/** Prévia da última mensagem compartilhada na fila (para anexos sem texto: "1 imagem" / "{N} imagens"). */
export function formatSharedMessagePreview(
  body: string | null | undefined,
  attachmentsCount: number,
): string | null {
  const clean = (body || "").trim();
  if (clean) return clean.slice(0, 120);
  if (attachmentsCount === 1) return "1 imagem";
  if (attachmentsCount > 1) return `${attachmentsCount} imagens`;
  return null;
}

export type ChatWindowDisplay = {
  showCounter: boolean;
  urgent: boolean;
  expired: boolean;
  remainingMs: number | null;
  remainingLabel: string | null;
  deadlineLabel: string | null;
  warningText: string | null;
  activePlanBadge: string | null;
};

export function formatDeadlinePtBr(
  isoDate: string,
  options?: { now?: Date; timeZone?: string },
): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";

  const now = options?.now ?? new Date();
  let tz = options?.timeZone || DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat("pt-BR", { timeZone: tz }).format(date);
  } catch {
    tz = DEFAULT_TIMEZONE;
  }

  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: tz,
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value || "";

  const day = get("day");
  const month = get("month");
  const year = get("year");
  const hour = get("hour").replace(/^0(?=\d)/, "");
  const minute = get("minute");

  const nowYear = new Intl.DateTimeFormat("pt-BR", {
    timeZone: tz,
    year: "numeric",
  }).format(now);

  const yearSegment = year && year !== nowYear ? ` de ${year}` : "";
  const timeSegment = minute && minute !== "00" ? `${hour}h${minute}` : `${hour}h`;
  const tzLabel =
    tz === DEFAULT_TIMEZONE ? "horário de Brasília" : tz;

  return `Até ${day} de ${month}${yearSegment}, às ${timeSegment} (${tzLabel})`;
}

/**
 * Formata o estado da janela de acompanhamento de 7 dias conforme p2-ux-spec.md:
 * - > 24 h: dias arredondados para cima ("Restam 3 dias" / "Resta 1 dia")
 * - 1 h <= remaining <= 24 h: horas arredondadas para cima
 * - 0 < remaining < 1 h: "Menos de 1 hora"
 * - <= 48 h: destaque urgente com aviso
 * - payments_off: oculta contador e CTA comercial
 * - paid: exibe badge "Consultoria individual ativa"
 */
export function formatChatWindow(
  access: ChatAccess | null | undefined,
  options?: { now?: Date; timeZone?: string },
): ChatWindowDisplay {
  const now = options?.now ?? new Date();
  if (!access || access.reason === "payments_off" || access.reason === "analysis_unpaid") {
    return {
      showCounter: false,
      urgent: false,
      expired: false,
      remainingMs: null,
      remainingLabel: null,
      deadlineLabel: null,
      warningText: null,
      activePlanBadge: null,
    };
  }

  if (access.reason === "paid") {
    return {
      showCounter: false,
      urgent: false,
      expired: false,
      remainingMs: null,
      remainingLabel: null,
      deadlineLabel: null,
      warningText: null,
      activePlanBadge: "Consultoria individual ativa",
    };
  }

  const deadlineLabel = access.trialEndsAt
    ? formatDeadlinePtBr(access.trialEndsAt, { now, timeZone: options?.timeZone })
    : null;

  if (access.reason === "expired") {
    return {
      showCounter: true,
      urgent: false,
      expired: true,
      remainingMs: 0,
      remainingLabel: "Prazo encerrado",
      deadlineLabel,
      warningText:
        "Seus 7 dias de acompanhamento incluso terminaram. Você pode reler suas mensagens aqui.",
      activePlanBadge: null,
    };
  }

  if (!access.trialEndsAt) {
    return {
      showCounter: false,
      urgent: false,
      expired: false,
      remainingMs: null,
      remainingLabel: null,
      deadlineLabel: null,
      warningText: null,
      activePlanBadge: null,
    };
  }

  const remainingMs = new Date(access.trialEndsAt).getTime() - now.getTime();
  if (remainingMs <= 0) {
    return {
      showCounter: true,
      urgent: false,
      expired: true,
      remainingMs: 0,
      remainingLabel: "Prazo encerrado",
      deadlineLabel,
      warningText:
        "Seus 7 dias de acompanhamento incluso terminaram. Você pode reler suas mensagens aqui.",
      activePlanBadge: null,
    };
  }

  let remainingLabel: string;
  if (remainingMs > DAY_MS) {
    const days = Math.ceil(remainingMs / DAY_MS);
    remainingLabel = days === 1 ? "Resta 1 dia" : `Restam ${days} dias`;
  } else if (remainingMs >= HOUR_MS) {
    const hours = Math.ceil(remainingMs / HOUR_MS);
    remainingLabel = hours === 1 ? "Resta 1 hora" : `Restam ${hours} horas`;
  } else {
    remainingLabel = "Menos de 1 hora";
  }

  const urgent = remainingMs <= URGENT_WINDOW_MS;

  return {
    showCounter: true,
    urgent,
    expired: false,
    remainingMs,
    remainingLabel,
    deadlineLabel,
    warningText: urgent ? "Seu acompanhamento incluso termina em breve." : null,
    activePlanBadge: null,
  };
}

export type MinimalChatMessage = {
  id: string;
  role: "user" | "consultant" | "system";
  createdAt: string;
};

export type ClientConversationState = {
  awaitingReply: boolean;
  hasUnreadFromConsultant: boolean;
  firstUnreadMessageId: string | null;
  latestConsultantMessageId: string | null;
};

/**
 * Deriva separadamente pendência de resposta da equipe e novidade não lida pela cliente.
 * Mensagens de sistema não contam como resposta da consultora nem alteram pendência.
 */
export function deriveClientConversationState(
  messages: MinimalChatMessage[],
  lastSeenConsultantMessageId: string | null,
): ClientConversationState {
  const relevant = messages.filter(
    (m) => m.role === "user" || m.role === "consultant",
  );
  const lastRelevant = relevant[relevant.length - 1] ?? null;
  const awaitingReply = lastRelevant?.role === "user";

  const consultantMsgs = messages.filter((m) => m.role === "consultant");
  const latestConsultantMessageId =
    consultantMsgs[consultantMsgs.length - 1]?.id ?? null;

  if (consultantMsgs.length === 0) {
    return {
      awaitingReply,
      hasUnreadFromConsultant: false,
      firstUnreadMessageId: null,
      latestConsultantMessageId: null,
    };
  }

  if (!lastSeenConsultantMessageId) {
    return {
      awaitingReply,
      hasUnreadFromConsultant: true,
      firstUnreadMessageId: consultantMsgs[0]!.id,
      latestConsultantMessageId,
    };
  }

  const seenIdx = consultantMsgs.findIndex(
    (m) => m.id === lastSeenConsultantMessageId,
  );
  if (seenIdx === -1) {
    return {
      awaitingReply,
      hasUnreadFromConsultant: true,
      firstUnreadMessageId: consultantMsgs[0]!.id,
      latestConsultantMessageId,
    };
  }

  const nextUnread = consultantMsgs[seenIdx + 1] ?? null;
  return {
    awaitingReply,
    hasUnreadFromConsultant: Boolean(nextUnread),
    firstUnreadMessageId: nextUnread?.id ?? null,
    latestConsultantMessageId,
  };
}

export type ConsultantQueueFilter =
  | "pending"
  | "all"
  | "answered"
  | "archived";

export type ConsultantQueueItem = {
  id: string;
  analysisId: string;
  clientName: string;
  seasonName: string | null;
  status: "OPEN" | "WAITING" | "CLOSED";
  hasPendingReply: boolean;
  hasUnreadFromClient: boolean;
  unreadForConsultant: number;
  endingSoon: boolean;
  trialEndsAt: string | null;
  accessReason: ChatAccess["reason"];
  waitingSince: string | null;
  lastMessageAt: string | null;
  lastClientMessageId: string | null;
  lastMessagePreview: string | null;
  assignedConsultantId: string | null;
  assignedConsultantName: string | null;
  archivedAt: string | null;
};

/**
 * Filtra e ordena a fila de conversas da consultora segundo p2-ux-spec.md:
 * - A responder (padrão): primeiro janelas encerrando em <= 48 h (vencimento crescente),
 *   depois maior tempo de espera (waitingSince crescente), com desempate estável por id.
 *   Conversas expiradas com pergunta pendente permanecem na fila.
 * - Todas / Respondidas / Arquivadas: mensagem mais recente primeiro.
 *   Arquivadas ficam fora de Todas e Respondidas.
 */
export function filterAndSortConsultantQueue(
  items: ConsultantQueueItem[],
  options: {
    filter: ConsultantQueueFilter;
    query?: string;
    onlyMineOrUnassigned?: boolean;
    consultantId?: string | null;
  },
): ConsultantQueueItem[] {
  const q = (options.query || "").trim().toLowerCase();

  const filtered = items.filter((item) => {
    const isArchived = Boolean(item.archivedAt);
    if (options.filter === "archived") {
      if (!isArchived) return false;
    } else {
      if (isArchived) return false;
      if (options.filter === "pending" && !item.hasPendingReply) return false;
      if (options.filter === "answered" && item.hasPendingReply) return false;
    }

    if (options.onlyMineOrUnassigned && options.consultantId) {
      if (
        item.assignedConsultantId &&
        item.assignedConsultantId !== options.consultantId
      ) {
        return false;
      }
    }

    if (q) {
      const hay = `${item.clientName} ${item.seasonName || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });

  if (options.filter === "pending") {
    return [...filtered].sort((a, b) => {
      if (a.endingSoon !== b.endingSoon) {
        return a.endingSoon ? -1 : 1;
      }
      if (a.endingSoon && b.endingSoon) {
        const aEnd = a.trialEndsAt
          ? new Date(a.trialEndsAt).getTime()
          : Number.POSITIVE_INFINITY;
        const bEnd = b.trialEndsAt
          ? new Date(b.trialEndsAt).getTime()
          : Number.POSITIVE_INFINITY;
        if (aEnd !== bEnd) return aEnd - bEnd;
      }
      const aWait = a.waitingSince
        ? new Date(a.waitingSince).getTime()
        : a.lastMessageAt
          ? new Date(a.lastMessageAt).getTime()
          : Number.POSITIVE_INFINITY;
      const bWait = b.waitingSince
        ? new Date(b.waitingSince).getTime()
        : b.lastMessageAt
          ? new Date(b.lastMessageAt).getTime()
          : Number.POSITIVE_INFINITY;
      if (aWait !== bWait) return aWait - bWait;
      return a.id.localeCompare(b.id);
    });
  }

  return [...filtered].sort((a, b) => {
    const aLast = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
    const bLast = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
    if (aLast !== bLast) return bLast - aLast;
    return a.id.localeCompare(b.id);
  });
}
