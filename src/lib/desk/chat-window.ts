import type { AppLocale } from "@/lib/i18n/locale";
import type { ChatAccess } from "./chat-access";

export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
/** Aviso final suave nas últimas 12 horas da janela de chat. */
export const URGENT_WINDOW_MS = 12 * HOUR_MS;
export const DEFAULT_TIMEZONE = "America/Sao_Paulo";

/** Formata tempo de espera relativo a partir de waitingSince: Agora, há 14 min, há 2 h, há 3 d. */
export function formatRelativeWait(
  isoDate: string | null | undefined,
  now: Date = new Date(),
  locale: AppLocale = "pt",
): string {
  if (!isoDate) return "";
  const time = new Date(isoDate).getTime();
  if (Number.isNaN(time)) return "";
  const diffMs = Math.max(0, now.getTime() - time);
  const mins = Math.floor(diffMs / MINUTE_MS);
  if (locale === "en") {
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  }
  if (mins < 1) return "Agora";
  if (mins < 60) return `há ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  return `há ${days} d`;
}

/** Rótulo de separador de dia no histórico: Hoje / Today, Ontem / Yesterday ou data formatada. */
export function formatDayDividerLabel(
  isoDate: string,
  options?: { now?: Date; timeZone?: string; locale?: AppLocale },
): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  const now = options?.now ?? new Date();
  const locale = options?.locale ?? "pt";
  const intlLocale = locale === "en" ? "en-US" : "pt-BR";
  let tz = options?.timeZone || DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat(intlLocale, { timeZone: tz }).format(date);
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
  if (targetKey === todayKey) return locale === "en" ? "Today" : "Hoje";

  const yesterday = new Date(now.getTime() - DAY_MS);
  if (targetKey === dayKey(yesterday)) {
    return locale === "en" ? "Yesterday" : "Ontem";
  }

  const sameYear = targetKey.slice(0, 4) === todayKey.slice(0, 4);
  return new Intl.DateTimeFormat(intlLocale, {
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

/** Prévia da última mensagem compartilhada na fila (para anexos sem texto). */
export function formatSharedMessagePreview(
  body: string | null | undefined,
  attachmentsCount: number,
  locale: AppLocale = "pt",
): string | null {
  const clean = (body || "").trim();
  if (clean) return clean.slice(0, 120);
  if (locale === "en") {
    if (attachmentsCount === 1) return "1 image";
    if (attachmentsCount > 1) return `${attachmentsCount} images`;
    return null;
  }
  if (attachmentsCount === 1) return "1 imagem";
  if (attachmentsCount > 1) return `${attachmentsCount} imagens`;
  return null;
}

/**
 * Formata a duração restante com dias e horas completas, minutos completos abaixo de 1 h,
 * e "Menos de 1 min" / "Less than 1 min" no último minuto (spec UX-CHAT3D-I18N).
 */
export function formatCompactRemaining(
  remainingMs: number,
  locale: AppLocale = "pt",
): string {
  if (remainingMs <= 0) return locale === "en" ? "0 min" : "0 min";
  if (remainingMs < MINUTE_MS) {
    return locale === "en" ? "Less than 1 min" : "Menos de 1 min";
  }
  if (remainingMs < HOUR_MS) {
    const mins = Math.floor(remainingMs / MINUTE_MS);
    return `${mins} min`;
  }
  if (remainingMs < DAY_MS) {
    const hours = Math.floor(remainingMs / HOUR_MS);
    return `${hours}h`;
  }
  const days = Math.floor(remainingMs / DAY_MS);
  const hours = Math.floor((remainingMs % DAY_MS) / HOUR_MS);
  return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
}

export type ChatWindowDisplay = {
  showCounter: boolean;
  urgent: boolean;
  expired: boolean;
  remainingMs: number | null;
  compactRemaining: string | null;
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
  const timeSegment =
    minute && minute !== "00" ? `${hour}h${minute}` : `${hour}h`;
  const tzLabel = tz === DEFAULT_TIMEZONE ? "horário de Brasília" : tz;

  return `Até ${day} de ${month}${yearSegment}, às ${timeSegment} (${tzLabel})`;
}

export function formatDeadline(
  isoDate: string,
  options?: { now?: Date; timeZone?: string; locale?: AppLocale },
): string {
  const locale = options?.locale ?? "pt";
  if (locale === "pt") {
    return formatDeadlinePtBr(isoDate, options);
  }

  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";

  const now = options?.now ?? new Date();
  let tz = options?.timeZone || "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz }).format(date);
  } catch {
    tz = "UTC";
  }

  const sameYear =
    new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric" }).format(
      date,
    ) ===
    new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric" }).format(
      now,
    );

  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);

  return `Until ${formatted}`;
}

export function formatChatWindow(
  access: ChatAccess | null | undefined,
  options?: { now?: Date; timeZone?: string; locale?: AppLocale },
): ChatWindowDisplay {
  const now = options?.now ?? new Date();
  const locale = options?.locale ?? "pt";

  if (!access) {
    return {
      showCounter: false,
      urgent: false,
      expired: false,
      remainingMs: null,
      compactRemaining: null,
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
      compactRemaining: null,
      remainingLabel: null,
      deadlineLabel: null,
      warningText: null,
      activePlanBadge: locale === "en" ? "Chat open" : "Chat ativo",
    };
  }

  if (
    access.reason === "payments_off" ||
    access.reason === "analysis_unpaid" ||
    access.reason === "chat_unpaid"
  ) {
    return {
      showCounter: false,
      urgent: false,
      expired: false,
      remainingMs: null,
      compactRemaining: null,
      remainingLabel: null,
      deadlineLabel: null,
      warningText: null,
      activePlanBadge: null,
    };
  }

  const endsIso = access.expiresAt ?? access.trialEndsAt;
  const endsMs = endsIso ? new Date(endsIso).getTime() : Number.NaN;
  const hasValidEnd = Number.isFinite(endsMs);
  const remainingMs = hasValidEnd ? endsMs - now.getTime() : 0;
  const deadlineLabel = hasValidEnd
    ? formatDeadline(endsIso!, {
        now,
        timeZone: options?.timeZone,
        locale,
      })
    : null;

  if (access.reason === "expired" || remainingMs <= 0) {
    return {
      showCounter: true,
      urgent: false,
      expired: true,
      remainingMs: 0,
      compactRemaining: null,
      remainingLabel: locale === "en" ? "Window closed" : "Prazo encerrado",
      deadlineLabel,
      warningText: null,
      activePlanBadge: null,
    };
  }

  const urgent = remainingMs <= URGENT_WINDOW_MS;
  const compactRemaining = formatCompactRemaining(remainingMs, locale);
  const isSubMinute = remainingMs < MINUTE_MS;

  const remainingLabel = isSubMinute
    ? compactRemaining
    : locale === "en"
      ? `${compactRemaining} left`
      : `Restam ${compactRemaining}`;

  const warningText = urgent
    ? locale === "en"
      ? "There’s still time to chat with your consultant."
      : "Ainda dá tempo de conversar com sua consultora."
    : null;

  return {
    showCounter: true,
    urgent,
    expired: false,
    remainingMs,
    compactRemaining,
    remainingLabel,
    deadlineLabel,
    warningText,
    activePlanBadge: null,
  };
}

export type DeskAccessChip = {
  tone: "active" | "urgent" | "expired" | "none";
  fullLabel: string;
  compactLabel: string;
  deadlineLabel: string | null;
};

/**
 * Formata o chip de status de acesso do chat para a fila e o dossiê do glowing-desk.
 * Segue UX-CHAT3D-I18N:
 * - Ativo (>12h): "Chat ativo · 2d 14h" (compacto: "2d 14h")
 * - Até 12h: "Chat ativo · 12h" (compacto: "12h")
 * - Encerrado: "Chat encerrado · Aguardando renovação" (compacto: "Chat encerrado")
 * - Acesso legado sem expiração: "Chat ativo"
 */
export function formatDeskAccessChip(
  input: {
    accessReason: ChatAccess["reason"];
    trialEndsAt: string | null;
  },
  options?: { now?: Date; timeZone?: string; locale?: AppLocale },
): DeskAccessChip {
  const locale = options?.locale ?? "pt";
  const now = options?.now ?? new Date();

  if (input.accessReason === "payments_off") {
    return {
      tone: "none",
      fullLabel: "",
      compactLabel: "",
      deadlineLabel: null,
    };
  }

  if (input.accessReason === "paid") {
    const label = locale === "en" ? "Chat open" : "Chat ativo";
    return {
      tone: "active",
      fullLabel: label,
      compactLabel: label,
      deadlineLabel: null,
    };
  }

  if (input.accessReason === "analysis_unpaid") {
    return {
      tone: "expired",
      fullLabel:
        locale === "en"
          ? "Chat locked · Awaiting analysis"
          : "Chat aguardando liberação",
      compactLabel: locale === "en" ? "Locked" : "Aguardando",
      deadlineLabel: null,
    };
  }

  if (input.accessReason === "chat_unpaid") {
    return {
      tone: "expired",
      fullLabel:
        locale === "en"
          ? "Chat locked · Not added yet"
          : "Chat ainda não liberado",
      compactLabel: locale === "en" ? "Locked" : "Não liberado",
      deadlineLabel: null,
    };
  }

  const win = formatChatWindow(
    {
      canSend: input.accessReason === "trial",
      reason: input.accessReason,
      expiresAt: input.trialEndsAt,
      trialEndsAt: input.trialEndsAt,
      daysLeft: 0,
      extensionsCount: 0,
    },
    { now, timeZone: options?.timeZone, locale },
  );

  if (win.expired || !win.compactRemaining) {
    return {
      tone: "expired",
      fullLabel:
        locale === "en"
          ? "Chat ended · Awaiting renewal"
          : "Chat encerrado · Aguardando renovação",
      compactLabel: locale === "en" ? "Chat ended" : "Chat encerrado",
      deadlineLabel: win.deadlineLabel,
    };
  }

  return {
    tone: win.urgent ? "urgent" : "active",
    fullLabel:
      locale === "en"
        ? `Chat open · ${win.compactRemaining} left`
        : `Chat ativo · ${win.compactRemaining}`,
    compactLabel: win.compactRemaining,
    deadlineLabel: win.deadlineLabel,
  };
}

export type ClientConversationDerived = {
  /** Última mensagem compartilhada é da cliente (aguardando consultora). */
  awaitingReply: boolean;
  /** Há resposta da consultora posterior à última mensagem lida pela cliente. */
  hasUnreadFromConsultant: boolean;
  /** ID da primeira mensagem da consultora ainda não vista pela cliente. */
  firstUnreadMessageId: string | null;
  /** ID da última mensagem da consultora no histórico. */
  latestConsultantMessageId: string | null;
};

export function deriveClientConversationState(
  messages: Array<{
    id: string;
    role: "user" | "consultant" | "system";
    createdAt: string;
  }>,
  lastSeenConsultantMessageId: string | null,
): ClientConversationDerived {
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
  /** Id da cliente (User) dona da análise — notas/etiquetas por cliente. */
  clientId?: string | null;
  clientName: string;
  seasonName: string | null;
  status: "OPEN" | "WAITING" | "CLOSED";
  hasPendingReply: boolean;
  hasUnreadFromClient: boolean;
  unreadForConsultant: number;
  endingSoon: boolean;
  /** A cliente ainda pode responder (janela de chat aberta ou pagamentos desligados). */
  canClientSend?: boolean;
  trialEndsAt: string | null;
  accessReason: ChatAccess["reason"];
  /** Cliente Premium: tem videochamada de 30 min a combinar e garantia de reanálise. */
  premium?: boolean;
  waitingSince: string | null;
  lastMessageAt: string | null;
  lastClientMessageId: string | null;
  lastMessagePreview: string | null;
  assignedConsultantId: string | null;
  assignedConsultantName: string | null;
  archivedAt: string | null;
  /** Etiquetas internas da cliente. */
  tags?: string[];
};

/**
 * Filtra e ordena a fila de conversas da consultora:
 * - A responder (padrão): primeiro janelas encerrando em <= 12 h (vencimento crescente),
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
