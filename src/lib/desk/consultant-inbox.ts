import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { normalizeHex, resolveColorName } from "@/lib/color/color-names";
import {
  isInternalNoteMarker,
  parseStoredAttachments,
  toPublicAttachments,
  type PublicDeskAttachment,
  type StoredDeskAttachment,
} from "./attachments";
import { resolveChatAccess } from "./chat-access";
import {
  URGENT_WINDOW_MS,
  computeAgeFromBirthDate,
  formatSharedMessagePreview,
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

export type ClientDossierSwatch = {
  hex: string;
  name: string;
};

export type ClientDossier = {
  clientName: string;
  avatarUrl: string | null;
  age: number | null;
  city: string | null;
  state: string | null;
  about: string | null;
  intention: string | null;
  contextLabel: string | null;
  seasonName: string | null;
  seasonDescription: string | null;
  swatches: ClientDossierSwatch[];
};

export type ConsultantConversationDetail = {
  thread: ConsultantQueueItem;
  messages: ConsultantTimelineEntry[];
  dossier: ClientDossier;
  serverNow: string;
};

const CONTEXT_LABELS: Record<string, string> = {
  casual: "Casual",
  trabalho: "Trabalho",
  noite: "Noite",
};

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

function safeClientDisplayName(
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

function extractDossierSwatches(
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

export async function listConsultantConversations(): Promise<{
  items: ConsultantQueueItem[];
  consultants: Array<{ id: string; name: string }>;
  serverNow: string;
}> {
  const now = new Date();
  const [threads, consultantsRaw] = await Promise.all([
    prisma.deskThread.findMany({
      include: {
        assignedConsultant: { select: { id: true, name: true } },
        review: { select: { seasonName: true } },
        messages: {
          where: { role: { in: ["CLIENT", "CONSULTANT"] } },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: {
            id: true,
            role: true,
            body: true,
            attachments: true,
            createdAt: true,
          },
        },
      },
      orderBy: [{ lastMessageAt: "desc" }, { createdAt: "desc" }],
      take: 100,
    }),
    prisma.user.findMany({
      where: { role: { in: ["CONSULTANT", "ADMIN"] } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const analysisIds = [...new Set(threads.map((t) => t.analysisId))];
  const analyses =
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

  const items: ConsultantQueueItem[] = await Promise.all(
    threads.map(async (thread) => {
      const analysis = analysisMap.get(thread.analysisId);
      const access = analysis
        ? await resolveChatAccess(analysis.userId, analysis.id)
        : {
            canSend: true,
            reason: "payments_off" as const,
            trialEndsAt: null,
            daysLeft: 0,
          };

      const remainingMs = access.trialEndsAt
        ? new Date(access.trialEndsAt).getTime() - now.getTime()
        : null;
      const endingSoon =
        access.reason === "trial" &&
        remainingMs != null &&
        remainingMs > 0 &&
        remainingMs <= URGENT_WINDOW_MS;

      // Apenas mensagens compartilhadas (CLIENT/CONSULTANT) entram em pendência, waitingSince e prévia
      const sharedMessages = thread.messages;
      const lastShared = sharedMessages[sharedMessages.length - 1] ?? null;
      const lastClient =
        [...sharedMessages].reverse().find((m) => m.role === "CLIENT") ?? null;

      const hasPendingReply =
        thread.status === "WAITING" || lastShared?.role === "CLIENT";
      const waitingSince = hasPendingReply
        ? computeSharedWaitingSince(sharedMessages)
        : null;

      const lastSharedAtts = lastShared
        ? parseStoredAttachments(lastShared.attachments).length
        : 0;

      return {
        id: thread.id,
        analysisId: thread.analysisId,
        clientName: safeClientDisplayName(
          analysis?.user?.name,
          thread.clientLabel,
        ),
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
        trialEndsAt: access.trialEndsAt,
        accessReason: access.reason,
        waitingSince,
        lastMessageAt:
          lastShared?.createdAt.toISOString() ??
          thread.lastMessageAt?.toISOString() ??
          thread.createdAt.toISOString(),
        lastClientMessageId: lastClient?.id ?? null,
        lastMessagePreview: formatSharedMessagePreview(
          lastShared?.body,
          lastSharedAtts,
        ),
        assignedConsultantId: thread.assignedConsultantId,
        assignedConsultantName:
          thread.assignedConsultant?.name?.trim() || null,
        archivedAt: thread.archivedAt?.toISOString() ?? null,
      };
    }),
  );

  const consultants = consultantsRaw.map((c) => ({
    id: c.id,
    name: c.name?.trim() || "Consultora Glowing",
  }));

  return {
    items,
    consultants,
    serverNow: now.toISOString(),
  };
}

export async function getConsultantConversation(
  threadId: string,
): Promise<ConsultantConversationDetail | null> {
  const thread = await prisma.deskThread.findUnique({
    where: { id: threadId },
    include: {
      assignedConsultant: { select: { id: true, name: true } },
      review: { select: { seasonName: true } },
      messages: {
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
      },
      transfers: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          note: true,
          createdAt: true,
          from: { select: { name: true } },
          to: { select: { name: true } },
        },
      },
    },
  });
  if (!thread) return null;

  const analysis = await prisma.analysis.findUnique({
    where: { id: thread.analysisId },
    select: {
      id: true,
      userId: true,
      context: true,
      intention: true,
      recommendations: true,
      user: {
        select: {
          name: true,
          avatarPath: true,
          birthDate: true,
          city: true,
          state: true,
          about: true,
        },
      },
      season: {
        select: { namePt: true, description: true, useColors: true },
      },
      overrideSeason: {
        select: { namePt: true, description: true, useColors: true },
      },
    },
  });

  const now = new Date();
  const access = analysis
    ? await resolveChatAccess(analysis.userId, analysis.id)
    : {
        canSend: true,
        reason: "payments_off" as const,
        trialEndsAt: null,
        daysLeft: 0,
      };

  const remainingMs = access.trialEndsAt
    ? new Date(access.trialEndsAt).getTime() - now.getTime()
    : null;
  const endingSoon =
    access.reason === "trial" &&
    remainingMs != null &&
    remainingMs > 0 &&
    remainingMs <= URGENT_WINDOW_MS;

  const sharedMessages = thread.messages.filter(
    (m) => m.role === "CLIENT" || m.role === "CONSULTANT",
  );
  const lastShared = sharedMessages[sharedMessages.length - 1] ?? null;
  const lastClient =
    [...sharedMessages].reverse().find((m) => m.role === "CLIENT") ?? null;
  const hasPendingReply =
    thread.status === "WAITING" || lastShared?.role === "CLIENT";

  const clientName = safeClientDisplayName(
    analysis?.user?.name,
    thread.clientLabel,
  );
  const effectiveSeason = analysis?.overrideSeason || analysis?.season || null;
  const seasonName =
    effectiveSeason?.namePt || thread.review?.seasonName || null;

  // Monta linha do tempo da equipe combinando mensagens + notas internas + DeskThreadTransfer
  // Deduplicando mensagens SYSTEM legadas que correspondem a um DeskThreadTransfer já presente.
  const transferTimestamps = thread.transfers.map((t) => t.createdAt.getTime());

  const timeline: ConsultantTimelineEntry[] = [];

  for (const m of thread.messages) {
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
            : clientName,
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
      const hasMatchingTransfer = transferTimestamps.some(
        (ts) => Math.abs(ts - mTime) <= 15_000,
      );
      if (hasMatchingTransfer) continue;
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

  for (const tr of thread.transfers) {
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

  const lastSharedAtts = lastShared
    ? parseStoredAttachments(lastShared.attachments).length
    : 0;

  const dossier: ClientDossier = {
    clientName,
    avatarUrl: analysis?.user?.avatarPath
      ? `/api/uploads/${analysis.user.avatarPath}`
      : null,
    age: computeAgeFromBirthDate(analysis?.user?.birthDate, now),
    city: analysis?.user?.city?.trim() || null,
    state: analysis?.user?.state?.trim() || null,
    about: analysis?.user?.about?.trim() || null,
    intention: analysis?.intention?.trim() || null,
    contextLabel: analysis?.context
      ? CONTEXT_LABELS[analysis.context] || analysis.context
      : null,
    seasonName,
    seasonDescription: effectiveSeason?.description?.trim() || null,
    swatches: extractDossierSwatches(
      analysis?.recommendations,
      effectiveSeason?.useColors,
    ),
  };

  return {
    thread: {
      id: thread.id,
      analysisId: thread.analysisId,
      clientName,
      seasonName,
      status: thread.status,
      hasPendingReply,
      hasUnreadFromClient: thread.unreadForConsultant > 0,
      unreadForConsultant: thread.unreadForConsultant,
      endingSoon,
      trialEndsAt: access.trialEndsAt,
      accessReason: access.reason,
      waitingSince: hasPendingReply
        ? computeSharedWaitingSince(sharedMessages)
        : null,
      lastMessageAt:
        lastShared?.createdAt.toISOString() ??
        thread.lastMessageAt?.toISOString() ??
        thread.createdAt.toISOString(),
      lastClientMessageId: lastClient?.id ?? null,
      lastMessagePreview: formatSharedMessagePreview(
        lastShared?.body,
        lastSharedAtts,
      ),
      assignedConsultantId: thread.assignedConsultantId,
      assignedConsultantName: thread.assignedConsultant?.name?.trim() || null,
      archivedAt: thread.archivedAt?.toISOString() ?? null,
    },
    messages: timeline,
    dossier,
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

/** Grava resposta pública da consultora (texto e/ou até 3 imagens) e resolve pendência. */
export async function replyToConversation(input: {
  threadId: string;
  consultantId: string;
  body: string;
  attachments?: StoredDeskAttachment[];
  externalLinks?: string[];
  idempotencyKey?: string;
}): Promise<ConsultantConversationDetail> {
  const existing = await prisma.deskThread.findUnique({
    where: { id: input.threadId },
    include: { review: { select: { id: true, autoReport: true } } },
  });
  if (!existing) throw new Error("THREAD_NOT_FOUND");
  if (existing.archivedAt) throw new Error("THREAD_ARCHIVED");

  const meta = asMeta(existing.review?.autoReport);
  const key = input.idempotencyKey?.trim();
  const recentKeys =
    meta.recentStaffKeys && typeof meta.recentStaffKeys === "object"
      ? { ...meta.recentStaffKeys }
      : {};

  if (key && recentKeys[key]) {
    const detail = await getConsultantConversation(input.threadId);
    if (!detail) throw new Error("THREAD_NOT_FOUND");
    return detail;
  }

  const links = input.externalLinks ?? extractPublicLinks(input.body);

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
      },
    });

    if (key) {
      recentKeys[key] = msg.id;
      const entries = Object.entries(recentKeys).slice(-25);
      await tx.deskReview.update({
        where: { id: existing.reviewId },
        data: {
          autoReport: {
            ...meta,
            recentStaffKeys: Object.fromEntries(entries),
          } as Prisma.InputJsonValue,
        },
      });
    }

    await tx.deskThread.update({
      where: { id: input.threadId },
      data: {
        status: "OPEN",
        unreadForConsultant: 0,
        lastMessageAt: msg.createdAt,
        archivedAt: null,
        assignedConsultantId:
          existing.assignedConsultantId ?? input.consultantId,
      },
    });

    if (!existing.assignedConsultantId) {
      await tx.deskReview.updateMany({
        where: { id: existing.reviewId },
        data: { assignedConsultantId: input.consultantId },
      });
    }
  });

  const detail = await getConsultantConversation(input.threadId);
  if (!detail) throw new Error("THREAD_NOT_FOUND");
  return detail;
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
  const existing = await prisma.deskThread.findUnique({
    where: { id: input.threadId },
    include: { review: { select: { id: true, autoReport: true } } },
  });
  if (!existing) throw new Error("THREAD_NOT_FOUND");

  const meta = asMeta(existing.review?.autoReport);
  const key = input.idempotencyKey?.trim();
  const recentKeys =
    meta.recentStaffKeys && typeof meta.recentStaffKeys === "object"
      ? { ...meta.recentStaffKeys }
      : {};

  if (key && recentKeys[key]) {
    const detail = await getConsultantConversation(input.threadId);
    if (!detail) throw new Error("THREAD_NOT_FOUND");
    return detail;
  }

  await prisma.$transaction(async (tx) => {
    const msg = await tx.deskMessage.create({
      data: {
        threadId: input.threadId,
        role: "SYSTEM",
        body: input.body,
        attachments: { __internal: "note" } as Prisma.InputJsonValue,
        authorId: input.consultantId,
      },
    });

    if (key) {
      recentKeys[key] = msg.id;
      const entries = Object.entries(recentKeys).slice(-25);
      await tx.deskReview.update({
        where: { id: existing.reviewId },
        data: {
          autoReport: {
            ...meta,
            recentStaffKeys: Object.fromEntries(entries),
          } as Prisma.InputJsonValue,
        },
      });
    }
  });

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
