import { Prisma, type DeskMessageRole } from "@prisma/client";
import { getConsultantChatDisplayName } from "../../../data/knowledge/consultant-persona";
import { prisma } from "@/lib/db/prisma";
import {
  toPublicAttachments,
  type PublicDeskAttachment,
} from "./attachments";
import { deriveClientConversationState } from "./chat-window";
import { extractPublicLinks } from "./pii-filter";

export type ClientChatMessage = {
  id: string;
  role: "user" | "consultant";
  body: string;
  authorName: string | null;
  attachments: PublicDeskAttachment[];
  externalLinks: string[];
  createdAt: string;
};

export type ClientChatState = {
  messages: ClientChatMessage[];
  assignedConsultantName: string | null;
  clientLastSeenMessageId: string | null;
  awaitingReply: boolean;
  hasUnreadFromConsultant: boolean;
  firstUnreadMessageId: string | null;
  serverNow: string;
};

type AutoReportRecord = Record<string, unknown> & {
  clientRead?: {
    lastSeenMessageId?: string;
    lastSeenAt?: string;
  };
  recentClientKeys?: Record<string, string>;
};

const SHARED_ROLES: DeskMessageRole[] = ["CLIENT", "CONSULTANT"];

const SHARED_MESSAGE_SELECT = {
  id: true,
  role: true,
  body: true,
  attachments: true,
  externalLinks: true,
  createdAt: true,
  author: { select: { name: true } },
} satisfies Prisma.DeskMessageSelect;

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002"
  );
}

/**
 * Última mensagem da consultora que a cliente já viu.
 * Fonte: `DeskThread.clientLastReadAt` (coluna, sem corrida). Conversas antigas que
 * só têm o marcador no JSON `autoReport.clientRead` continuam funcionando.
 */
function resolveLastSeenMessageId(
  rows: Array<{ id: string; role: DeskMessageRole; createdAt: Date }>,
  clientLastReadAt: Date | null,
  legacyAutoReport: unknown,
): string | null {
  if (clientLastReadAt) {
    let seen: string | null = null;
    for (const r of rows) {
      if (r.role !== "CONSULTANT") continue;
      if (r.createdAt.getTime() <= clientLastReadAt.getTime()) seen = r.id;
    }
    if (seen) return seen;
  }
  const legacy = asAutoReport(legacyAutoReport).clientRead?.lastSeenMessageId;
  return typeof legacy === "string" ? legacy : null;
}

function asAutoReport(raw: unknown): AutoReportRecord {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return { ...(raw as Record<string, unknown>) };
  }
  return {};
}

/**
 * Projeção explícita de mensagens compartilhadas com a cliente.
 * Notas internas e mensagens SYSTEM (legadas ou novas de encaminhamento)
 * NUNCA entram nesta projeção.
 */
export function projectSharedClientMessages(
  rows: Array<{
    id: string;
    role: DeskMessageRole;
    body: string;
    attachments?: unknown;
    externalLinks?: unknown;
    createdAt: Date;
    author?: { name: string | null } | null;
  }>,
): ClientChatMessage[] {
  const out: ClientChatMessage[] = [];
  for (const row of rows) {
    if (row.role !== "CLIENT" && row.role !== "CONSULTANT") continue;
    const storedLinks = Array.isArray(row.externalLinks)
      ? row.externalLinks.filter((u): u is string => typeof u === "string")
      : [];
    const externalLinks =
      storedLinks.length > 0 ? storedLinks : extractPublicLinks(row.body);

    out.push({
      id: row.id,
      role: row.role === "CLIENT" ? "user" : "consultant",
      body: row.body,
      authorName:
        row.role === "CONSULTANT"
          ? row.author?.name?.trim() || getConsultantChatDisplayName("pt")
          : "Você",
      attachments: toPublicAttachments(row.id, row.attachments),
      externalLinks,
      createdAt: row.createdAt.toISOString(),
    });
  }
  return out;
}

export async function listClientChat(
  analysisId: string,
): Promise<ClientChatMessage[]> {
  const state = await getClientChatState(analysisId);
  return state.messages;
}

export async function getClientChatState(
  analysisId: string,
): Promise<ClientChatState> {
  // Conversa + mensagens num único SQL (relationJoins): o polling de 8s faz 1 consulta aqui.
  const thread = await prisma.deskThread.findFirst({
    where: { analysisId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      assignedConsultant: { select: { name: true } },
      clientLastReadAt: true,
      review: { select: { autoReport: true } },
      messages: {
        where: { role: { in: SHARED_ROLES } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: SHARED_MESSAGE_SELECT,
      },
    },
  });

  const serverNow = new Date().toISOString();
  if (!thread) {
    return {
      messages: [],
      assignedConsultantName: null,
      clientLastSeenMessageId: null,
      awaitingReply: false,
      hasUnreadFromConsultant: false,
      firstUnreadMessageId: null,
      serverNow,
    };
  }

  const rows = thread.messages;
  const messages = projectSharedClientMessages(rows);
  const clientLastSeenMessageId = resolveLastSeenMessageId(
    rows,
    thread.clientLastReadAt,
    thread.review?.autoReport,
  );

  const derived = deriveClientConversationState(
    messages,
    clientLastSeenMessageId,
  );

  return {
    messages,
    assignedConsultantName: thread.assignedConsultant?.name?.trim() || null,
    clientLastSeenMessageId,
    awaitingReply: derived.awaitingReply,
    hasUnreadFromConsultant: derived.hasUnreadFromConsultant,
    firstUnreadMessageId: derived.firstUnreadMessageId,
    serverNow,
  };
}

export type ClientChatUpdate = ClientChatState & {
  /** true: `messages` traz só o que veio depois do cursor; false: histórico completo (substituir). */
  incremental: boolean;
};

/**
 * Polling incremental do chat da cliente.
 *
 * 1 consulta leve (conversa + id/papel/data de cada mensagem, sem corpo nem anexos)
 * basta para o estado (aguardando resposta, não lidas). O conteúdo só é buscado para
 * as mensagens posteriores ao cursor — no caso comum (nada novo) não há 2ª consulta.
 * Cursor desconhecido (ex.: mensagem removida) → devolve o histórico completo.
 */
export async function getClientChatUpdates(
  analysisId: string,
  afterMessageId: string,
): Promise<ClientChatUpdate> {
  const thread = await prisma.deskThread.findFirst({
    where: { analysisId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      assignedConsultant: { select: { name: true } },
      clientLastReadAt: true,
      review: { select: { autoReport: true } },
      messages: {
        where: { role: { in: SHARED_ROLES } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true, role: true, createdAt: true },
      },
    },
  });

  const cursorIdx = thread
    ? thread.messages.findIndex((r) => r.id === afterMessageId)
    : -1;
  if (!thread || cursorIdx === -1) {
    return { ...(await getClientChatState(analysisId)), incremental: false };
  }

  const rows = thread.messages;
  const newIds = rows.slice(cursorIdx + 1).map((r) => r.id);
  const newRows =
    newIds.length > 0
      ? await prisma.deskMessage.findMany({
          where: { id: { in: newIds }, threadId: thread.id },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: SHARED_MESSAGE_SELECT,
        })
      : [];

  const clientLastSeenMessageId = resolveLastSeenMessageId(
    rows,
    thread.clientLastReadAt,
    thread.review?.autoReport,
  );
  const derived = deriveClientConversationState(
    rows.map((r) => ({
      id: r.id,
      role: r.role === "CLIENT" ? ("user" as const) : ("consultant" as const),
      createdAt: r.createdAt.toISOString(),
    })),
    clientLastSeenMessageId,
  );

  return {
    messages: projectSharedClientMessages(newRows),
    incremental: true,
    assignedConsultantName: thread.assignedConsultant?.name?.trim() || null,
    clientLastSeenMessageId,
    awaitingReply: derived.awaitingReply,
    hasUnreadFromConsultant: derived.hasUnreadFromConsultant,
    firstUnreadMessageId: derived.firstUnreadMessageId,
    serverNow: new Date().toISOString(),
  };
}

/**
 * Avança monotonicamente a posição da última mensagem da consultora vista pela cliente.
 * O `updateMany` com condição na própria coluna garante que uma leitura atrasada
 * nunca volte o marcador (e não reescreve JSON compartilhado com a equipe).
 */
export async function markClientChatRead(
  analysisId: string,
  lastSeenMessageId: string,
): Promise<{ clientLastSeenMessageId: string | null }> {
  const thread = await prisma.deskThread.findFirst({
    where: { analysisId },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (!thread) return { clientLastSeenMessageId: null };

  const seen = await prisma.deskMessage.findFirst({
    where: { id: lastSeenMessageId, threadId: thread.id, role: "CONSULTANT" },
    select: { createdAt: true },
  });
  if (seen) {
    await prisma.deskThread.updateMany({
      where: {
        id: thread.id,
        OR: [
          { clientLastReadAt: null },
          { clientLastReadAt: { lt: seen.createdAt } },
        ],
      },
      data: { clientLastReadAt: seen.createdAt },
    });
  }

  const current = await prisma.deskThread.findUnique({
    where: { id: thread.id },
    select: { clientLastReadAt: true, review: { select: { autoReport: true } } },
  });
  const consultantRows = await prisma.deskMessage.findMany({
    where: { threadId: thread.id, role: "CONSULTANT" },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, role: true, createdAt: true },
  });
  return {
    clientLastSeenMessageId: resolveLastSeenMessageId(
      consultantRows,
      current?.clientLastReadAt ?? null,
      current?.review?.autoReport,
    ),
  };
}

export type PostClientChatResult = {
  messages: ClientChatMessage[];
  threadId: string;
  inserted: boolean;
};

/**
 * Cria a thread canônica do atendimento (se ainda não existe) e grava a mensagem da cliente,
 * suportando chave idempotente e projeção estrita de mensagens compartilhadas.
 */
export async function postClientChatWithMeta(input: {
  analysisId: string;
  userId: string;
  body: string;
  externalLinks?: string[];
  idempotencyKey?: string;
}): Promise<PostClientChatResult> {
  const analysis = await prisma.analysis.findUnique({
    where: { id: input.analysisId },
    select: {
      season: { select: { namePt: true } },
      overrideSeason: { select: { namePt: true } },
      user: { select: { name: true, email: true } },
    },
  });
  if (!analysis) throw new Error("ANALYSIS_NOT_FOUND");

  const clientLabel = analysis.user.name?.trim() || "Cliente";
  const seasonName =
    analysis.overrideSeason?.namePt || analysis.season?.namePt || null;

  const result = await prisma.$transaction(async (tx) => {
    let thread = await tx.deskThread.findFirst({
      where: { analysisId: input.analysisId },
      orderBy: { createdAt: "asc" },
      include: { review: { select: { id: true, autoReport: true } } },
    });

    if (!thread) {
      const review = await tx.deskReview.create({
        data: {
          analysisId: input.analysisId,
          clientLabel,
          seasonName,
          status: "PENDING",
          autoReport: {
            summary: seasonName
              ? `Cliente abriu conversa sobre a cartela ${seasonName}.`
              : "Cliente abriu conversa sobre a cartela.",
            seasonName,
            tips: [],
          },
        },
      });
      thread = await tx.deskThread.create({
        data: {
          analysisId: input.analysisId,
          reviewId: review.id,
          clientLabel,
          status: "WAITING",
          unreadForConsultant: 0,
        },
        include: { review: { select: { id: true, autoReport: true } } },
      });
    }

    const key = input.idempotencyKey?.trim().slice(0, 120) || null;
    if (key) {
      const existing = await tx.deskMessage.findUnique({
        where: { threadId_idempotencyKey: { threadId: thread.id, idempotencyKey: key } },
        select: { id: true },
      });
      // Chaves antigas ficavam no JSON da revisão (antes da coluna).
      const legacyKeys = asAutoReport(thread.review?.autoReport).recentClientKeys;
      const legacyHit =
        legacyKeys && typeof legacyKeys === "object" && Boolean(legacyKeys[key]);
      if (existing || legacyHit) {
        const rows = await tx.deskMessage.findMany({
          where: { threadId: thread.id, role: { in: SHARED_ROLES } },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: SHARED_MESSAGE_SELECT,
        });
        return { rows, threadId: thread.id, inserted: false };
      }
    }

    const links = input.externalLinks ?? extractPublicLinks(input.body);
    const msg = await tx.deskMessage.create({
      data: {
        threadId: thread.id,
        role: "CLIENT",
        body: input.body,
        externalLinks: links.length > 0 ? links : undefined,
        authorId: input.userId,
        idempotencyKey: key,
      },
    });

    await tx.deskThread.update({
      where: { id: thread.id },
      data: {
        lastMessageAt: msg.createdAt,
        unreadForConsultant: { increment: 1 },
        status: "WAITING",
        archivedAt: null,
        clientLabel,
      },
    });

    const rows = await tx.deskMessage.findMany({
      where: { threadId: thread.id, role: { in: SHARED_ROLES } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: SHARED_MESSAGE_SELECT,
    });

    return {
      rows,
      threadId: thread.id,
      inserted: true,
    };
  }).catch(async (err: unknown) => {
    // Duas abas mandando a mesma chave ao mesmo tempo: a segunda bate na
    // constraint única e devolve o estado atual, sem duplicar a mensagem.
    if (!isUniqueViolation(err) || !input.idempotencyKey?.trim()) throw err;
    const thread = await prisma.deskThread.findFirst({
      where: { analysisId: input.analysisId },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    if (!thread) throw err;
    const rows = await prisma.deskMessage.findMany({
      where: { threadId: thread.id, role: { in: SHARED_ROLES } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: SHARED_MESSAGE_SELECT,
    });
    return { rows, threadId: thread.id, inserted: false };
  });

  return {
    messages: projectSharedClientMessages(result.rows),
    threadId: result.threadId,
    inserted: result.inserted,
  };
}

export async function postClientChat(input: {
  analysisId: string;
  userId: string;
  body: string;
  externalLinks?: string[];
  idempotencyKey?: string;
}): Promise<ClientChatMessage[]> {
  const result = await postClientChatWithMeta(input);
  return result.messages;
}
