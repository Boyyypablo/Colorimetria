import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { normalizeHex, resolveColorName } from "@/lib/color/color-names";
import {
  isInternalNoteMarker,
  parseStoredAttachments,
  toPublicAttachments,
  type PublicDeskAttachment,
  type StoredDeskAttachment,
} from "./attachments";
import {
  resolveChatAccessForAnalyses,
  type ChatAccess,
} from "./chat-access";
import {
  URGENT_WINDOW_MS,
  filterAndSortConsultantQueue,
  formatSharedMessagePreview,
  type ConsultantQueueFilter,
  type ConsultantQueueItem,
} from "./chat-window";
import { extractPublicLinks } from "./pii-filter";

export type ConsultantTimelineEntry =
  | {
      id: string;
      kind: "client" | "consultant";
      body: string;
      authorName: string | null;
      attachments: PublicDeskAttachment[];
      externalLinks: string[];
      createdAt: string;
    }
  | {
      id: string;
      kind: "internal_note";
      body: string;
      authorName: string | null;
      createdAt: string;
    }
  | {
      id: string;
      kind: "transfer";
      fromName: string | null;
      toName: string;
      note: string | null;
      createdAt: string;
    };

export type ConsultantConversationDetail = {
  thread: ConsultantQueueItem;
  messages: ConsultantTimelineEntry[];
  /** Há mensagens mais antigas que as carregadas (use `before`). */
  hasOlder: boolean;
  /** Última leitura da cliente (para marcar "Lida" nas respostas). */
  clientLastReadAt: string | null;
  serverNow: string;
};

export type ConsultantInboxPage = {
  items: ConsultantQueueItem[];
  nextCursor: string | null;
  counts: { pending: number };
  consultants: Array<{ id: string; name: string }>;
  serverNow: string;
};

export const INBOX_PAGE_SIZE = 50;
/** "A responder" é ordenada em memória (janela de chat vem dos pagamentos): teto de segurança. */
export const PENDING_QUEUE_CAP = 300;
export const THREAD_PAGE_SIZE = 50;
/** Mensagens recentes por conversa usadas para prévia e tempo de espera na fila. */
const QUEUE_RECENT_MESSAGES = 20;

const SHARED_ROLES = ["CLIENT", "CONSULTANT"] as const;

type AutoReportMeta = Record<string, unknown> & {
  recentStaffKeys?: Record<string, string>;
};

function asMeta(raw: unknown): AutoReportMeta {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return { ...(raw as Record<string, unknown>) };
  }
  return {};
}

export function computeSharedWaitingSince(
  messages: Array<{ role: "CLIENT" | "CONSULTANT" | "SYSTEM"; createdAt: Date }>,
): string | null {
  let firstUnansweredClient: Date | null = null;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i]!;
    if (m.role === "SYSTEM") continue;
    if (m.role === "CONSULTANT") break;
    if (m.role === "CLIENT") {
      firstUnansweredClient = m.createdAt;
    }
  }
  return firstUnansweredClient ? firstUnansweredClient.toISOString() : null;
}

export function safeClientDisplayName(
  userName: string | null | undefined,
  threadClientLabel: string | null | undefined,
): string {
  const fromUser = userName?.trim();
  if (fromUser && !fromUser.includes("@")) return fromUser;
  const fromThread = threadClientLabel?.trim();
  if (fromThread && !fromThread.includes("@")) return fromThread;
  return "Cliente";
}

function isLegacyTransferSystemBody(body: string): boolean {
  return /^(?:conversa|atendimento)\s+encaminhad[ao]\s+para\s+/i.test(
    body.trim(),
  );
}

export type ClientDossierSwatch = {
  hex: string;
  name: string;
};

export function extractDossierSwatches(
  recommendations: unknown,
  seasonUseColors: unknown,
): ClientDossierSwatch[] {
  const rec = recommendations as {
    rankedUse?: Array<{ hex?: string; label?: string }>;
    useColors?: string[];
    clothing?: Array<{ hex?: string; label?: string }>;
  } | null;

  const explicitLabels = new Map<string, string>();
  for (const item of rec?.clothing || []) {
    const norm = item.hex ? normalizeHex(item.hex) : null;
    const lbl = item.label?.trim();
    if (norm && lbl && !explicitLabels.has(norm)) {
      explicitLabels.set(norm, lbl);
    }
  }
  for (const item of rec?.rankedUse || []) {
    const norm = item.hex ? normalizeHex(item.hex) : null;
    const lbl = item.label?.trim();
    if (norm && lbl && !explicitLabels.has(norm)) {
      explicitLabels.set(norm, lbl);
    }
  }

  const seasonList = Array.isArray(seasonUseColors)
    ? seasonUseColors.filter((c): c is string => typeof c === "string")
    : [];

  const sources: string[] = [
    ...(rec?.rankedUse || [])
      .map((r) => r.hex)
      .filter((h): h is string => typeof h === "string"),
    ...(rec?.useColors || []).filter((h): h is string => typeof h === "string"),
    ...seasonList,
  ];

  const seen = new Set<string>();
  const out: ClientDossierSwatch[] = [];
  for (const raw of sources) {
    const norm = normalizeHex(raw);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push({
      hex: norm,
      name: resolveColorName(norm, explicitLabels.get(norm)),
    });
    if (out.length >= 6) break;
  }
  return out;
}

const NO_ACCESS_INFO: ChatAccess = {
  canSend: true,
  reason: "payments_off",
  trialEndsAt: null,
  daysLeft: 0,
};

type QueueThreadRow = {
  id: string;
  analysisId: string;
  clientLabel: string;
  status: "OPEN" | "WAITING" | "CLOSED";
  unreadForConsultant: number;
  lastMessageAt: Date | null;
  createdAt: Date;
  archivedAt: Date | null;
  assignedConsultantId: string | null;
  assignedConsultant: { id: string; name: string | null } | null;
  review: { seasonName: string | null } | null;
  /** Mensagens compartilhadas mais recentes, em ordem DESC. */
  messages: Array<{
    id: string;
    role: "CLIENT" | "CONSULTANT" | "SYSTEM";
    body: string;
    attachments: Prisma.JsonValue;
    createdAt: Date;
  }>;
};

type QueueAnalysisRow = {
  id: string;
  userId: string;
  user: { name: string | null };
  season: { namePt: string } | null;
  overrideSeason: { namePt: string } | null;
};

/** Monta o item da fila a partir de dados já carregados (sem consultas). */
export function buildQueueItem(
  thread: QueueThreadRow,
  analysis: QueueAnalysisRow | undefined,
  access: ChatAccess,
  tags: string[],
  now: Date,
): ConsultantQueueItem {
  const remainingMs = access.trialEndsAt
    ? new Date(access.trialEndsAt).getTime() - now.getTime()
    : null;
  const endingSoon =
    access.reason === "trial" &&
    remainingMs != null &&
    remainingMs > 0 &&
    remainingMs <= URGENT_WINDOW_MS;

  const shared = [...thread.messages]
    .filter((m) => m.role === "CLIENT" || m.role === "CONSULTANT")
    .reverse();
  const lastShared = shared[shared.length - 1] ?? null;
  const lastClient =
    [...shared].reverse().find((m) => m.role === "CLIENT") ?? null;

  const hasPendingReply =
    thread.status === "WAITING" || lastShared?.role === "CLIENT";

  return {
    id: thread.id,
    analysisId: thread.analysisId,
    clientId: analysis?.userId ?? null,
    clientName: safeClientDisplayName(analysis?.user?.name, thread.clientLabel),
    seasonName:
      analysis?.overrideSeason?.namePt ||
      analysis?.season?.namePt ||
      thread.review?.seasonName ||
      null,
    status: thread.status,
    hasPendingReply,
    hasUnreadFromClient: thread.unreadForConsultant > 0,
    unreadForConsultant: thread.unreadForConsultant,
    endingSoon,
    canClientSend: access.canSend,
    trialEndsAt: access.trialEndsAt,
    accessReason: access.reason,
    premium: Boolean(access.premium),
    waitingSince: hasPendingReply ? computeSharedWaitingSince(shared) : null,
    lastMessageAt:
      lastShared?.createdAt.toISOString() ??
      thread.lastMessageAt?.toISOString() ??
      thread.createdAt.toISOString(),
    lastClientMessageId: lastClient?.id ?? null,
    lastMessagePreview: formatSharedMessagePreview(
      lastShared?.body,
      lastShared ? parseStoredAttachments(lastShared.attachments).length : 0,
    ),
    assignedConsultantId: thread.assignedConsultantId,
    assignedConsultantName: thread.assignedConsultant?.name?.trim() || null,
    archivedAt: thread.archivedAt?.toISOString() ?? null,
    tags,
  };
}

const queueThreadInclude = {
  assignedConsultant: { select: { id: true, name: true } },
  review: { select: { seasonName: true } },
  messages: {
    where: { role: { in: [...SHARED_ROLES] } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: QUEUE_RECENT_MESSAGES,
    select: {
      id: true,
      role: true,
      body: true,
      attachments: true,
      createdAt: true,
    },
  },
} satisfies Prisma.DeskThreadInclude;

/** Carrega análises, acesso ao chat (1 consulta) e etiquetas e monta os itens da fila. */
async function hydrateQueueItems(
  threads: QueueThreadRow[],
  now: Date,
): Promise<ConsultantQueueItem[]> {
  const analysisIds = [...new Set(threads.map((t) => t.analysisId))];
  const analyses: QueueAnalysisRow[] =
    analysisIds.length > 0
      ? await prisma.analysis.findMany({
          where: { id: { in: analysisIds } },
          select: {
            id: true,
            userId: true,
            user: { select: { name: true } },
            season: { select: { namePt: true } },
            overrideSeason: { select: { namePt: true } },
          },
        })
      : [];
  const analysisMap = new Map(analyses.map((a) => [a.id, a]));

  const userIds = [...new Set(analyses.map((a) => a.userId))];
  const [accessMap, tagRows] = await Promise.all([
    resolveChatAccessForAnalyses(
      analyses.map((a) => ({ analysisId: a.id, userId: a.userId })),
      now,
    ),
    userIds.length > 0
      ? prisma.clientTag.findMany({
          where: { clientId: { in: userIds } },
          orderBy: { label: "asc" },
          select: { clientId: true, label: true },
        })
      : Promise.resolve([] as Array<{ clientId: string; label: string }>),
  ]);

  const tagsByClient = new Map<string, string[]>();
  for (const t of tagRows) {
    const list = tagsByClient.get(t.clientId) ?? [];
    list.push(t.label);
    tagsByClient.set(t.clientId, list);
  }

  return threads.map((thread) => {
    const analysis = analysisMap.get(thread.analysisId);
    return buildQueueItem(
      thread,
      analysis,
      (analysis && accessMap.get(analysis.id)) || NO_ACCESS_INFO,
      (analysis && tagsByClient.get(analysis.userId)) || [],
      now,
    );
  });
}

export type ListConversationsOptions = {
  filter?: ConsultantQueueFilter;
  q?: string;
  tag?: string;
  /** Só conversas da consultora ou sem responsável. */
  mineOrUnassigned?: boolean;
  consultantId?: string;
  /** id da última conversa da página anterior (filtros que não são "A responder"). */
  cursor?: string;
};

/** Filtro do banco equivalente a filterAndSortConsultantQueue (sem a busca). */
export function buildQueueWhere(
  opts: Pick<ListConversationsOptions, "filter" | "mineOrUnassigned" | "consultantId">,
): Prisma.DeskThreadWhereInput {
  const filter = opts.filter ?? "pending";
  const and: Prisma.DeskThreadWhereInput[] = [];

  if (filter === "archived") {
    and.push({ archivedAt: { not: null } });
  } else {
    and.push({ archivedAt: null });
    if (filter === "pending") and.push({ status: "WAITING" });
    if (filter === "answered") and.push({ status: { not: "WAITING" } });
  }

  if (opts.mineOrUnassigned && opts.consultantId) {
    and.push({
      OR: [
        { assignedConsultantId: null },
        { assignedConsultantId: opts.consultantId },
      ],
    });
  }

  return { AND: and };
}

/** Busca no servidor: nome da cliente, estação e texto das mensagens; filtro por etiqueta. */
async function buildSearchWhere(
  q: string | undefined,
  tag: string | undefined,
): Promise<Prisma.DeskThreadWhereInput | null> {
  const and: Prisma.DeskThreadWhereInput[] = [];

  if (tag) {
    const tagged = await prisma.analysis.findMany({
      where: { user: { clientTags: { some: { label: tag } } } },
      select: { id: true },
      take: 2000,
    });
    and.push({ analysisId: { in: tagged.map((a) => a.id) } });
  }

  if (q) {
    const byName = await prisma.analysis.findMany({
      where: { user: { name: { contains: q, mode: "insensitive" } } },
      select: { id: true },
      take: 500,
    });
    and.push({
      OR: [
        { clientLabel: { contains: q, mode: "insensitive" } },
        { review: { seasonName: { contains: q, mode: "insensitive" } } },
        {
          messages: {
            some: {
              role: { in: [...SHARED_ROLES] },
              body: { contains: q, mode: "insensitive" },
            },
          },
        },
        ...(byName.length > 0
          ? [{ analysisId: { in: byName.map((a) => a.id) } }]
          : []),
      ],
    });
  }

  return and.length > 0 ? { AND: and } : null;
}

export async function listConsultantConversations(
  opts: ListConversationsOptions = {},
): Promise<ConsultantInboxPage> {
  const now = new Date();
  const filter = opts.filter ?? "pending";
  const q = opts.q?.trim().slice(0, 80) || undefined;
  const tag = opts.tag?.trim().slice(0, 40) || undefined;

  const baseWhere = buildQueueWhere(opts);
  const searchWhere = await buildSearchWhere(q, tag);
  const where: Prisma.DeskThreadWhereInput = searchWhere
    ? { AND: [baseWhere, searchWhere] }
    : baseWhere;

  const pendingWhere = buildQueueWhere({
    filter: "pending",
    mineOrUnassigned: opts.mineOrUnassigned,
    consultantId: opts.consultantId,
  });

  const isPending = filter === "pending";
  const [threads, pendingCount, consultantsRaw] = await Promise.all([
    prisma.deskThread.findMany({
      where,
      include: queueThreadInclude,
      orderBy: [
        { lastMessageAt: { sort: "desc", nulls: "last" } },
        { id: "desc" },
      ],
      take: isPending ? PENDING_QUEUE_CAP : INBOX_PAGE_SIZE + 1,
      ...(!isPending && opts.cursor
        ? { cursor: { id: opts.cursor }, skip: 1 }
        : {}),
    }),
    prisma.deskThread.count({ where: pendingWhere }),
    prisma.user.findMany({
      where: { role: { in: ["CONSULTANT", "ADMIN"] }, deactivatedAt: null },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const hasMore = !isPending && threads.length > INBOX_PAGE_SIZE;
  const pageThreads = hasMore ? threads.slice(0, INBOX_PAGE_SIZE) : threads;

  const hydrated = await hydrateQueueItems(pageThreads as QueueThreadRow[], now);
  // A ordenação de "A responder" depende da janela de chat (calculada acima).
  const items = isPending
    ? filterAndSortConsultantQueue(hydrated, { filter: "pending" })
    : hydrated;

  return {
    items,
    nextCursor: hasMore ? pageThreads[pageThreads.length - 1]!.id : null,
    counts: { pending: pendingCount },
    consultants: consultantsRaw.map((c) => ({
      id: c.id,
      name: c.name?.trim() || "Consultora Glowing",
    })),
    serverNow: now.toISOString(),
  };
}

/** Item da fila de UMA conversa (usado após ações e no detalhe). */
export async function getConversationQueueItem(
  threadId: string,
  now: Date = new Date(),
): Promise<ConsultantQueueItem | null> {
  const thread = await prisma.deskThread.findUnique({
    where: { id: threadId },
    include: queueThreadInclude,
  });
  if (!thread) return null;
  const [item] = await hydrateQueueItems([thread as QueueThreadRow], now);
  return item ?? null;
}

/** Coluna nova; conversas antigas guardavam o "lido" no JSON da revisão. */
function legacyLastSeenMessageId(legacyAutoReport: unknown): string | null {
  if (!legacyAutoReport || typeof legacyAutoReport !== "object") return null;
  const legacyId = (legacyAutoReport as { clientRead?: { lastSeenMessageId?: unknown } })
    .clientRead?.lastSeenMessageId;
  return typeof legacyId === "string" ? legacyId : null;
}

/** Usa as mensagens já carregadas; só consulta o banco se a lida for mais antiga. */
async function resolveClientLastReadAt(
  threadId: string,
  column: Date | null,
  legacyAutoReport: unknown,
  loaded: ReadonlyArray<{ id: string; createdAt: Date }>,
): Promise<Date | null> {
  if (column) return column;
  const legacyId = legacyLastSeenMessageId(legacyAutoReport);
  if (!legacyId) return null;
  const inPage = loaded.find((m) => m.id === legacyId);
  if (inPage) return inPage.createdAt;
  const msg = await prisma.deskMessage.findFirst({
    where: { id: legacyId, threadId },
    select: { createdAt: true },
  });
  return msg?.createdAt ?? null;
}

const detailThreadInclude = {
  ...queueThreadInclude,
  review: { select: { seasonName: true, autoReport: true } },
} satisfies Prisma.DeskThreadInclude;

/**
 * Detalhe da conversa. Conversa, mensagens e encaminhamentos saem em paralelo
 * (antes eram 4 etapas em fila); no pooler cada consulta custa ~4 idas ao banco.
 */
export async function getConsultantConversation(
  threadId: string,
  opts?: { before?: string; limit?: number },
): Promise<ConsultantConversationDetail | null> {
  const now = new Date();
  const limit = Math.min(Math.max(opts?.limit ?? THREAD_PAGE_SIZE, 1), 200);
  const before = opts?.before ? new Date(opts.before) : null;
  const validBefore = before && !Number.isNaN(before.getTime()) ? before : null;

  const threadPromise = prisma.deskThread.findUnique({
    where: { id: threadId },
    include: detailThreadInclude,
  });
  const itemPromise = threadPromise.then(async (thread) => {
    if (!thread) return null;
    const [hydrated] = await hydrateQueueItems([thread as QueueThreadRow], now);
    return hydrated ?? null;
  });

  const [thread, item, rowsDesc, transfersInRange] = await Promise.all([
    threadPromise,
    itemPromise,
    prisma.deskMessage.findMany({
      where: {
        threadId,
        ...(validBefore ? { createdAt: { lt: validBefore } } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      select: {
        id: true,
        role: true,
        body: true,
        attachments: true,
        externalLinks: true,
        createdAt: true,
        author: { select: { name: true } },
      },
    }),
    // Poucos por conversa: o corte pelo início da página é feito em memória.
    prisma.deskThreadTransfer.findMany({
      where: {
        threadId,
        ...(validBefore ? { createdAt: { lt: validBefore } } : {}),
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        note: true,
        createdAt: true,
        from: { select: { name: true } },
        to: { select: { name: true } },
      },
    }),
  ]);
  if (!thread || !item) return null;

  const hasOlder = rowsDesc.length > limit;
  const rows = (hasOlder ? rowsDesc.slice(0, limit) : rowsDesc).reverse();

  const clientLastReadAt = await resolveClientLastReadAt(
    threadId,
    thread.clientLastReadAt,
    thread.review?.autoReport,
    rows,
  );

  // Encaminhamentos dentro do intervalo carregado.
  const oldestLoaded = hasOlder ? rows[0]?.createdAt : undefined;
  const transfers = oldestLoaded
    ? transfersInRange.filter((t) => t.createdAt >= oldestLoaded)
    : transfersInRange;

  const transferTimestamps = transfers.map((t) => t.createdAt.getTime());
  const timeline: ConsultantTimelineEntry[] = [];

  for (const m of rows) {
    if (m.role === "CLIENT" || m.role === "CONSULTANT") {
      const storedLinks = Array.isArray(m.externalLinks)
        ? m.externalLinks.filter((u): u is string => typeof u === "string")
        : [];
      timeline.push({
        id: m.id,
        kind: m.role === "CLIENT" ? "client" : "consultant",
        body: m.body,
        authorName:
          m.role === "CONSULTANT"
            ? m.author?.name?.trim() || "Consultora"
            : item.clientName,
        attachments: toPublicAttachments(m.id, m.attachments),
        externalLinks:
          storedLinks.length > 0 ? storedLinks : extractPublicLinks(m.body),
        createdAt: m.createdAt.toISOString(),
      });
      continue;
    }

    // role === "SYSTEM"
    if (isInternalNoteMarker(m.attachments)) {
      timeline.push({
        id: m.id,
        kind: "internal_note",
        body: m.body,
        authorName: m.author?.name?.trim() || "Consultora",
        createdAt: m.createdAt.toISOString(),
      });
      continue;
    }

    // Deduplica eventos legados de encaminhamento quando já há DeskThreadTransfer próximo (±15s)
    if (isLegacyTransferSystemBody(m.body)) {
      const mTime = m.createdAt.getTime();
      if (transferTimestamps.some((ts) => Math.abs(ts - mTime) <= 15_000)) {
        continue;
      }
    }

    // Qualquer SYSTEM legado residual fica visível apenas para equipe como registro interno
    timeline.push({
      id: m.id,
      kind: "internal_note",
      body: m.body,
      authorName: m.author?.name?.trim() || "Equipe Glowing",
      createdAt: m.createdAt.toISOString(),
    });
  }

  for (const tr of transfers) {
    timeline.push({
      id: `transfer:${tr.id}`,
      kind: "transfer",
      fromName: tr.from?.name?.trim() || null,
      toName: tr.to?.name?.trim() || "Consultora Glowing",
      note: tr.note?.trim() || null,
      createdAt: tr.createdAt.toISOString(),
    });
  }

  timeline.sort((a, b) => {
    const diff =
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });

  return {
    thread: item,
    messages: timeline,
    hasOlder,
    clientLastReadAt: clientLastReadAt?.toISOString() ?? null,
    serverNow: now.toISOString(),
  };
}

/** Zera apenas a novidade (unreadForConsultant), mantendo status WAITING até resposta confirmada. */
export async function markConversationReadByConsultant(
  threadId: string,
): Promise<void> {
  await prisma.deskThread.updateMany({
    where: { id: threadId },
    data: { unreadForConsultant: 0 },
  });
}

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002"
  );
}

/**
 * Já existe mensagem com esta chave? Olha a coluna única e, para envios antigos,
 * as chaves que ficavam no JSON `autoReport.recentStaffKeys` (somente leitura).
 */
function findMessageByKey(threadId: string, key: string | null) {
  if (!key) return Promise.resolve(null);
  return prisma.deskMessage.findUnique({
    where: { threadId_idempotencyKey: { threadId, idempotencyKey: key } },
    select: { id: true },
  });
}

function isLegacyStaffKey(key: string, legacyAutoReport: unknown): boolean {
  const legacy = asMeta(legacyAutoReport).recentStaffKeys;
  return Boolean(legacy && typeof legacy === "object" && legacy[key]);
}

/** Conversa + mensagem já gravada com a chave, em paralelo (1 etapa em vez de 2). */
async function loadThreadForWrite(threadId: string, key: string | null) {
  const [existing, byKey] = await Promise.all([
    prisma.deskThread.findUnique({
      where: { id: threadId },
      include: { review: { select: { autoReport: true } } },
    }),
    findMessageByKey(threadId, key),
  ]);
  const duplicate = Boolean(
    key && (byKey || (existing && isLegacyStaffKey(key, existing.review?.autoReport))),
  );
  return { existing, duplicate };
}

/** Grava resposta pública da consultora (texto e/ou até 3 imagens) e resolve pendência. */
export async function replyToConversation(input: {
  threadId: string;
  consultantId: string;
  body: string;
  attachments?: StoredDeskAttachment[];
  externalLinks?: string[];
  idempotencyKey?: string;
}): Promise<{
  detail: ConsultantConversationDetail;
  inserted: boolean;
  /** Id da resposta gravada agora (null em reenvio idempotente). */
  messageId: string | null;
}> {
  const key = input.idempotencyKey?.trim() || null;
  const { existing, duplicate } = await loadThreadForWrite(input.threadId, key);
  if (!existing) throw new Error("THREAD_NOT_FOUND");
  if (existing.archivedAt) throw new Error("THREAD_ARCHIVED");

  let inserted = false;
  let messageId: string | null = null;

  if (!duplicate) {
    const links = input.externalLinks ?? extractPublicLinks(input.body);
    // Já tem responsável: pula as 2 consultas de atribuição.
    const mayClaim = existing.assignedConsultantId === null;
    try {
      await prisma.$transaction(async (tx) => {
        const msg = await tx.deskMessage.create({
          data: {
            threadId: input.threadId,
            role: "CONSULTANT",
            body: input.body,
            attachments:
              input.attachments && input.attachments.length > 0
                ? (input.attachments as unknown as Prisma.InputJsonValue)
                : undefined,
            externalLinks: links.length > 0 ? links : undefined,
            authorId: input.consultantId,
            idempotencyKey: key,
          },
        });
        messageId = msg.id;

        // Atribuição atômica: só assume se ainda estiver sem responsável.
        await tx.deskThread.update({
          where: { id: input.threadId },
          data: {
            status: "OPEN",
            unreadForConsultant: 0,
            lastMessageAt: msg.createdAt,
            archivedAt: null,
          },
        });
        if (!mayClaim) return;
        const claimed = await tx.deskThread.updateMany({
          where: { id: input.threadId, assignedConsultantId: null },
          data: { assignedConsultantId: input.consultantId },
        });
        if (claimed.count > 0) {
          await tx.deskReview.updateMany({
            where: { id: existing.reviewId, assignedConsultantId: null },
            data: { assignedConsultantId: input.consultantId },
          });
        }
      });
      inserted = true;
    } catch (err) {
      // Mesmo envio repetido em paralelo: a chave única já gravou a primeira.
      if (!isUniqueViolation(err)) throw err;
    }
  }

  const detail = await getConsultantConversation(input.threadId);
  if (!detail) throw new Error("THREAD_NOT_FOUND");
  return { detail, inserted, messageId: inserted ? messageId : null };
}

/**
 * Salva nota interna (invisível à cliente).
 * NÃO altera status, waitingSince, unreadForConsultant ou lastMessageAt.
 */
export async function saveInternalNote(input: {
  threadId: string;
  consultantId: string;
  body: string;
  idempotencyKey?: string;
}): Promise<ConsultantConversationDetail> {
  const key = input.idempotencyKey?.trim() || null;
  const { existing, duplicate } = await loadThreadForWrite(input.threadId, key);
  if (!existing) throw new Error("THREAD_NOT_FOUND");

  if (!duplicate) {
    try {
      await prisma.deskMessage.create({
        data: {
          threadId: input.threadId,
          role: "SYSTEM",
          body: input.body,
          attachments: { __internal: "note" } as Prisma.InputJsonValue,
          authorId: input.consultantId,
          idempotencyKey: key,
        },
      });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }

  const detail = await getConsultantConversation(input.threadId);
  if (!detail) throw new Error("THREAD_NOT_FOUND");
  return detail;
}

export async function updateConversationStatus(input: {
  threadId: string;
  consultantId: string;
  action: "assign" | "archive" | "unarchive" | "transfer";
  toConsultantId?: string;
  note?: string;
  expectedAssigneeId?: string | null;
}): Promise<ConsultantConversationDetail> {
  const thread = await prisma.deskThread.findUnique({
    where: { id: input.threadId },
    select: {
      id: true,
      reviewId: true,
      assignedConsultantId: true,
      archivedAt: true,
    },
  });
  if (!thread) throw new Error("THREAD_NOT_FOUND");

  if (
    input.expectedAssigneeId !== undefined &&
    thread.assignedConsultantId !== input.expectedAssigneeId
  ) {
    throw new Error("ASSIGNEE_CONFLICT");
  }

  if (input.action === "assign") {
    if (thread.archivedAt) throw new Error("THREAD_ARCHIVED");
    await prisma.$transaction([
      prisma.deskThread.update({
        where: { id: input.threadId },
        data: { assignedConsultantId: input.consultantId },
      }),
      prisma.deskReview.updateMany({
        where: { id: thread.reviewId },
        data: { assignedConsultantId: input.consultantId },
      }),
    ]);
  } else if (input.action === "archive") {
    await prisma.deskThread.update({
      where: { id: input.threadId },
      data: { archivedAt: new Date() },
    });
  } else if (input.action === "unarchive") {
    await prisma.deskThread.update({
      where: { id: input.threadId },
      data: { archivedAt: null },
    });
  } else if (input.action === "transfer" && input.toConsultantId) {
    if (thread.archivedAt) throw new Error("THREAD_ARCHIVED");
    if (
      input.toConsultantId === input.consultantId ||
      input.toConsultantId === thread.assignedConsultantId
    ) {
      throw new Error("INVALID_TRANSFER_TARGET");
    }
    const target = await prisma.user.findFirst({
      where: {
        id: input.toConsultantId,
        role: { in: ["CONSULTANT", "ADMIN"] },
        deactivatedAt: null,
      },
      select: { id: true, name: true },
    });
    if (!target) throw new Error("TARGET_NOT_FOUND");

    // Motivo salvo exclusivamente em DeskThreadTransfer.note (nunca em DeskMessage público!)
    // Preserva status, unreadForConsultant, waitingSince e lastMessageAt.
    await prisma.$transaction([
      prisma.deskThreadTransfer.create({
        data: {
          threadId: input.threadId,
          fromConsultantId: input.consultantId,
          toConsultantId: target.id,
          note: input.note?.trim() || null,
        },
      }),
      prisma.deskThread.update({
        where: { id: input.threadId },
        data: { assignedConsultantId: target.id },
      }),
      prisma.deskReview.updateMany({
        where: { id: thread.reviewId },
        data: { assignedConsultantId: target.id },
      }),
    ]);
  }

  const detail = await getConsultantConversation(input.threadId);
  if (!detail) throw new Error("THREAD_NOT_FOUND");
  return detail;
}
