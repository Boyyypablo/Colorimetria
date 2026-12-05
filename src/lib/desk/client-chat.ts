import type { DeskMessageRole, Prisma } from "@prisma/client";
import { getConsultantChatDisplayName } from "../../../data/knowledge/consultant-persona";
import { shouldRespectAssignedConsultant } from "@/lib/ai/consultant-chat-provider";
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
  aiPaused?: boolean;
  lastAiReply?: {
    messageId: string;
    provider: string;
    model: string;
    cardIds: string[];
    repliedAt: string;
  };
};

const SHARED_ROLES: DeskMessageRole[] = ["CLIENT", "CONSULTANT"];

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
  const thread = await prisma.deskThread.findFirst({
    where: { analysisId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      assignedConsultant: { select: { name: true } },
      review: { select: { autoReport: true } },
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

  const rows = await prisma.deskMessage.findMany({
    where: { threadId: thread.id, role: { in: SHARED_ROLES } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      role: true,
      body: true,
      attachments: true,
      externalLinks: true,
      createdAt: true,
      author: { select: { name: true } },
    },
  });

  const messages = projectSharedClientMessages(rows);
  const autoReport = asAutoReport(thread.review?.autoReport);
  const clientLastSeenMessageId =
    typeof autoReport.clientRead?.lastSeenMessageId === "string"
      ? autoReport.clientRead.lastSeenMessageId
      : null;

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

/**
 * Avança monotonicamente a posição da última mensagem da consultora vista pela cliente,
 * sem apagar sinalização de mensagens mais novas que tenham chegado em paralelo.
 */
export async function markClientChatRead(
  analysisId: string,
  lastSeenMessageId: string,
): Promise<{ clientLastSeenMessageId: string | null }> {
  const thread = await prisma.deskThread.findFirst({
    where: { analysisId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      reviewId: true,
      review: { select: { autoReport: true } },
    },
  });
  if (!thread) return { clientLastSeenMessageId: null };

  const consultantMsgs = await prisma.deskMessage.findMany({
    where: { threadId: thread.id, role: "CONSULTANT" },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true },
  });

  const nextIdx = consultantMsgs.findIndex((m) => m.id === lastSeenMessageId);
  if (nextIdx === -1) {
    return {
      clientLastSeenMessageId:
        asAutoReport(thread.review?.autoReport).clientRead?.lastSeenMessageId ??
        null,
    };
  }

  const autoReport = asAutoReport(thread.review?.autoReport);
  const prevId =
    typeof autoReport.clientRead?.lastSeenMessageId === "string"
      ? autoReport.clientRead.lastSeenMessageId
      : null;
  const prevIdx = prevId
    ? consultantMsgs.findIndex((m) => m.id === prevId)
    : -1;

  if (prevIdx >= nextIdx) {
    return { clientLastSeenMessageId: prevId };
  }

  const nextReport: AutoReportRecord = {
    ...autoReport,
    clientRead: {
      lastSeenMessageId,
      lastSeenAt: new Date().toISOString(),
    },
  };

  await prisma.deskReview.update({
    where: { id: thread.reviewId },
    data: { autoReport: nextReport as Prisma.InputJsonValue },
  });

  return { clientLastSeenMessageId: lastSeenMessageId };
}

export type PostClientChatResult = {
  messages: ClientChatMessage[];
  threadId: string;
  inserted: boolean;
  aiEligible: boolean;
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

    const report = asAutoReport(thread.review?.autoReport);
    const key = input.idempotencyKey?.trim();
    const recentKeys =
      report.recentClientKeys && typeof report.recentClientKeys === "object"
        ? { ...report.recentClientKeys }
        : {};

    if (key && recentKeys[key]) {
      const rows = await tx.deskMessage.findMany({
        where: { threadId: thread.id, role: { in: SHARED_ROLES } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          role: true,
          body: true,
          attachments: true,
          externalLinks: true,
          createdAt: true,
          author: { select: { name: true } },
        },
      });
      return {
        rows,
        threadId: thread.id,
        inserted: false,
        aiEligible: false,
      };
    }

    const links = input.externalLinks ?? extractPublicLinks(input.body);
    const msg = await tx.deskMessage.create({
      data: {
        threadId: thread.id,
        role: "CLIENT",
        body: input.body,
        externalLinks: links.length > 0 ? links : undefined,
        authorId: input.userId,
      },
    });

    if (key) {
      recentKeys[key] = msg.id;
      const entries = Object.entries(recentKeys).slice(-20);
      await tx.deskReview.update({
        where: { id: thread.reviewId },
        data: {
          autoReport: {
            ...report,
            recentClientKeys: Object.fromEntries(entries),
          } as Prisma.InputJsonValue,
        },
      });
    }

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
      select: {
        id: true,
        role: true,
        body: true,
        attachments: true,
        externalLinks: true,
        createdAt: true,
        author: { select: { name: true } },
      },
    });

    const assignedBlocksAi =
      shouldRespectAssignedConsultant() && Boolean(thread.assignedConsultantId);
    const aiEligible = report.aiPaused !== true && !assignedBlocksAi;

    return {
      rows,
      threadId: thread.id,
      inserted: true,
      aiEligible,
    };
  });

  return {
    messages: projectSharedClientMessages(result.rows),
    threadId: result.threadId,
    inserted: result.inserted,
    aiEligible: result.aiEligible,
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

/**
 * Grava a resposta gerada pela consultora IA como mensagem CONSULTANT na thread,
 * mantendo o histórico unificado para a cliente e para o glowing-desk.
 */
export async function saveAiConsultantChatReply(input: {
  threadId: string;
  body: string;
  provider: string;
  model: string;
  cardIds: string[];
}): Promise<ClientChatMessage[]> {
  const rows = await prisma.$transaction(async (tx) => {
    const thread = await tx.deskThread.findUnique({
      where: { id: input.threadId },
      select: {
        id: true,
        reviewId: true,
        review: { select: { autoReport: true } },
      },
    });
    if (!thread) throw new Error("THREAD_NOT_FOUND");

    const msg = await tx.deskMessage.create({
      data: {
        threadId: thread.id,
        role: "CONSULTANT",
        body: input.body,
        authorId: null,
      },
    });

    await tx.deskThread.update({
      where: { id: thread.id },
      data: {
        lastMessageAt: msg.createdAt,
        unreadForConsultant: 0,
        status: "OPEN",
        archivedAt: null,
      },
    });

    const report = asAutoReport(thread.review?.autoReport);
    await tx.deskReview.update({
      where: { id: thread.reviewId },
      data: {
        autoReport: {
          ...report,
          lastAiReply: {
            messageId: msg.id,
            provider: input.provider,
            model: input.model,
            cardIds: input.cardIds,
            repliedAt: msg.createdAt.toISOString(),
          },
        } as Prisma.InputJsonValue,
      },
    });

    return tx.deskMessage.findMany({
      where: { threadId: thread.id, role: { in: SHARED_ROLES } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        role: true,
        body: true,
        attachments: true,
        externalLinks: true,
        createdAt: true,
        author: { select: { name: true } },
      },
    });
  });

  return projectSharedClientMessages(rows);
}
