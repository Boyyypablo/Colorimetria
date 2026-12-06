import { prisma } from "@/lib/db/prisma";
import { computeAgeFromBirthDate } from "./chat-window";
import {
  extractDossierSwatches,
  safeClientDisplayName,
  type ClientDossierSwatch,
} from "./consultant-inbox";

export type { ClientDossierSwatch };

const CONTEXT_LABELS: Record<string, string> = {
  casual: "Casual",
  trabalho: "Trabalho",
  noite: "Noite",
};

const GOAL_LABELS: Record<string, string> = {
  harmonia: "Harmonia de cores",
  roupas: "Roupas",
  maquiagem: "Maquiagem",
  cabelo: "Cabelo",
  olheiras: "Olheiras",
  manchas: "Manchas",
  vermelhidao: "Vermelhidão",
  base: "Base",
};

export const SKU_LABELS: Record<string, string> = {
  ANALYSIS: "Essencial (cartela + 7 dias de chat)",
  PREMIUM: "Premium (videochamada + 30 dias de chat)",
  CHAT_EXTENSION: "Chat +7 dias",
  REVIEW: "Revisão (legado)",
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  PENDING: "Pendente",
  AWAITING_PAYMENT: "Aguardando pagamento",
  PAID: "Pago",
  EXPIRED: "Expirado",
  REFUNDED: "Reembolsado",
  CANCELLED: "Cancelado",
};

export const ANALYSIS_STATUS_LABELS: Record<string, string> = {
  PENDING: "Em preparação",
  READY: "A validar",
  NEEDS_REVIEW: "Em validação",
  APPROVED: "Validada",
};

export type ClientNoteView = {
  id: string;
  body: string;
  pinned: boolean;
  authorId: string | null;
  authorName: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ClientDossier = {
  clientId: string | null;
  clientName: string;
  avatarUrl: string | null;
  age: number | null;
  city: string | null;
  state: string | null;
  about: string | null;
  memberSince: string | null;
  intention: string | null;
  contextLabel: string | null;
  goals: string[];
  seasonName: string | null;
  seasonDescription: string | null;
  /** Estação prevista pela análise automática. */
  predictedSeasonName: string | null;
  /** Estação definida pela consultora (quando diferente da prevista). */
  overrideSeasonName: string | null;
  analysisStatus: string | null;
  confidence: number | null;
  undertoneLabel: string | null;
  photoQualityNotes: string[];
  swatches: ClientDossierSwatch[];
  previousAnalyses: Array<{
    id: string;
    createdAt: string;
    seasonName: string | null;
    status: string;
  }>;
  payments: Array<{
    id: string;
    sku: string;
    skuLabel: string;
    amountCents: number;
    currency: string;
    status: string;
    statusLabel: string;
    paidAt: string | null;
    createdAt: string;
  }>;
  feedback: Array<{
    id: string;
    helped: boolean;
    target: string;
    note: string | null;
    createdAt: string;
  }>;
  notes: ClientNoteView[];
  tags: string[];
};

const QUALITY_BAND_LABELS: Record<string, string> = {
  boa: "Foto boa",
  aceitavel: "Foto aceitável",
  ruim: "Foto ruim",
};

/**
 * Resumo legível de Analysis.photoQuality (tipo PhotoQuality do app principal:
 * qualityBand, warnings, intake). Tolerante a dados antigos/incompletos.
 */
export function summarizePhotoQuality(raw: unknown): string[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const pq = raw as Record<string, unknown>;
  const out: string[] = [];

  if (typeof pq.qualityBand === "string") {
    out.push(QUALITY_BAND_LABELS[pq.qualityBand] || pq.qualityBand);
  }
  if (Array.isArray(pq.warnings)) {
    for (const w of pq.warnings) {
      if (typeof w === "string" && w.trim()) out.push(w.trim());
    }
  }
  const intake = pq.intake as Record<string, unknown> | undefined;
  if (intake && typeof intake === "object") {
    if (intake.makeupOnPhoto === true) out.push("Cliente declarou maquiagem na foto");
    if (intake.dyedHair === true) out.push("Cliente declarou cabelo tingido");
    if (intake.artificialLight === true) out.push("Cliente declarou luz artificial");
  }
  return [...new Set(out)].slice(0, 6);
}

function noteView(n: {
  id: string;
  body: string;
  pinned: boolean;
  authorId: string | null;
  createdAt: Date;
  updatedAt: Date;
  author: { name: string | null } | null;
}): ClientNoteView {
  return {
    id: n.id,
    body: n.body,
    pinned: n.pinned,
    authorId: n.authorId,
    authorName: n.author?.name?.trim() || null,
    createdAt: n.createdAt.toISOString(),
    updatedAt: n.updatedAt.toISOString(),
  };
}

export async function listClientNotes(clientId: string): Promise<ClientNoteView[]> {
  const rows = await prisma.clientNote.findMany({
    where: { clientId },
    orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
    take: 100,
    include: { author: { select: { name: true } } },
  });
  return rows.map(noteView);
}

export async function listClientTags(clientId: string): Promise<string[]> {
  const rows = await prisma.clientTag.findMany({
    where: { clientId },
    orderBy: { label: "asc" },
    select: { label: true },
  });
  return rows.map((r) => r.label);
}

/** Etiquetas já usadas pela equipe (sugestões no dossiê e filtro da fila). */
export async function listKnownTags(): Promise<string[]> {
  const rows = await prisma.clientTag.groupBy({
    by: ["label"],
    _count: { label: true },
    orderBy: { _count: { label: "desc" } },
    take: 50,
  });
  return rows.map((r) => r.label);
}

export async function isClientUser(clientId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: clientId },
    select: { role: true },
  });
  return user?.role === "USER";
}

export async function getClientDossier(
  threadId: string,
): Promise<ClientDossier | null> {
  const thread = await prisma.deskThread.findUnique({
    where: { id: threadId },
    select: { analysisId: true, clientLabel: true, review: { select: { seasonName: true } } },
  });
  if (!thread) return null;

  const analysis = await prisma.analysis.findUnique({
    where: { id: thread.analysisId },
    select: {
      id: true,
      userId: true,
      status: true,
      context: true,
      goals: true,
      intention: true,
      confidence: true,
      undertoneLabel: true,
      photoQuality: true,
      recommendations: true,
      user: {
        select: {
          name: true,
          avatarPath: true,
          birthDate: true,
          city: true,
          state: true,
          about: true,
          createdAt: true,
        },
      },
      season: { select: { namePt: true, description: true, useColors: true } },
      overrideSeason: {
        select: { namePt: true, description: true, useColors: true },
      },
    },
  });

  const now = new Date();
  const clientName = safeClientDisplayName(
    analysis?.user?.name,
    thread.clientLabel,
  );
  const effectiveSeason = analysis?.overrideSeason || analysis?.season || null;

  if (!analysis) {
    return {
      clientId: null,
      clientName,
      avatarUrl: null,
      age: null,
      city: null,
      state: null,
      about: null,
      memberSince: null,
      intention: null,
      contextLabel: null,
      goals: [],
      seasonName: thread.review?.seasonName ?? null,
      seasonDescription: null,
      predictedSeasonName: null,
      overrideSeasonName: null,
      analysisStatus: null,
      confidence: null,
      undertoneLabel: null,
      photoQualityNotes: [],
      swatches: [],
      previousAnalyses: [],
      payments: [],
      feedback: [],
      notes: [],
      tags: [],
    };
  }

  const clientId = analysis.userId;
  const [previous, payments, feedback, notes, tags] = await Promise.all([
    prisma.analysis.findMany({
      where: { userId: clientId, id: { not: analysis.id } },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        createdAt: true,
        status: true,
        season: { select: { namePt: true } },
        overrideSeason: { select: { namePt: true } },
      },
    }),
    prisma.paymentOrder.findMany({
      where: { userId: clientId },
      orderBy: { createdAt: "desc" },
      take: 20,
      // Nunca selecionar dados de cartão/sessão: só o necessário para a equipe.
      select: {
        id: true,
        sku: true,
        amountCents: true,
        currency: true,
        status: true,
        paidAt: true,
        createdAt: true,
      },
    }),
    prisma.feedbackEvent.findMany({
      where: { userId: clientId },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, kind: true, target: true, note: true, createdAt: true },
    }),
    listClientNotes(clientId),
    listClientTags(clientId),
  ]);

  const predictedName = analysis.season?.namePt ?? null;
  const overrideName = analysis.overrideSeason?.namePt ?? null;

  return {
    clientId,
    clientName,
    avatarUrl: analysis.user.avatarPath
      ? `/api/uploads/${analysis.user.avatarPath}`
      : null,
    age: computeAgeFromBirthDate(analysis.user.birthDate, now),
    city: analysis.user.city?.trim() || null,
    state: analysis.user.state?.trim() || null,
    about: analysis.user.about?.trim() || null,
    memberSince: analysis.user.createdAt.toISOString(),
    intention: analysis.intention?.trim() || null,
    contextLabel: analysis.context
      ? CONTEXT_LABELS[analysis.context] || analysis.context
      : null,
    goals: analysis.goals.map((g) => GOAL_LABELS[g] || g),
    seasonName: effectiveSeason?.namePt || thread.review?.seasonName || null,
    seasonDescription: effectiveSeason?.description?.trim() || null,
    predictedSeasonName: predictedName,
    overrideSeasonName:
      overrideName && overrideName !== predictedName ? overrideName : null,
    analysisStatus: ANALYSIS_STATUS_LABELS[analysis.status] || analysis.status,
    confidence: analysis.confidence,
    undertoneLabel: analysis.undertoneLabel?.trim() || null,
    photoQualityNotes: summarizePhotoQuality(analysis.photoQuality),
    swatches: extractDossierSwatches(
      analysis.recommendations,
      effectiveSeason?.useColors,
    ),
    previousAnalyses: previous.map((a) => ({
      id: a.id,
      createdAt: a.createdAt.toISOString(),
      seasonName: a.overrideSeason?.namePt || a.season?.namePt || null,
      status: ANALYSIS_STATUS_LABELS[a.status] || a.status,
    })),
    payments: payments.map((p) => ({
      id: p.id,
      sku: p.sku,
      skuLabel: SKU_LABELS[p.sku] || p.sku,
      amountCents: p.amountCents,
      currency: p.currency,
      status: p.status,
      statusLabel: PAYMENT_STATUS_LABELS[p.status] || p.status,
      paidAt: p.paidAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
    })),
    feedback: feedback.map((f) => ({
      id: f.id,
      helped: f.kind === "HELPED",
      target: f.target,
      note: f.note?.trim() || null,
      createdAt: f.createdAt.toISOString(),
    })),
    notes,
    tags,
  };
}

export async function createClientNote(input: {
  clientId: string;
  authorId: string;
  body: string;
  pinned?: boolean;
}): Promise<ClientNoteView> {
  const row = await prisma.clientNote.create({
    data: {
      clientId: input.clientId,
      authorId: input.authorId,
      body: input.body,
      pinned: Boolean(input.pinned),
    },
    include: { author: { select: { name: true } } },
  });
  return noteView(row);
}

export async function updateClientNote(input: {
  clientId: string;
  noteId: string;
  body?: string;
  pinned?: boolean;
}): Promise<ClientNoteView | null> {
  const existing = await prisma.clientNote.findFirst({
    where: { id: input.noteId, clientId: input.clientId },
    select: { id: true },
  });
  if (!existing) return null;
  const row = await prisma.clientNote.update({
    where: { id: input.noteId },
    data: {
      ...(input.body !== undefined ? { body: input.body } : {}),
      ...(input.pinned !== undefined ? { pinned: input.pinned } : {}),
    },
    include: { author: { select: { name: true } } },
  });
  return noteView(row);
}

export async function deleteClientNote(input: {
  clientId: string;
  noteId: string;
}): Promise<boolean> {
  const res = await prisma.clientNote.deleteMany({
    where: { id: input.noteId, clientId: input.clientId },
  });
  return res.count > 0;
}

export function normalizeTagLabel(raw: string): string | null {
  const clean = raw.replace(/\s+/g, " ").trim().slice(0, 32);
  return clean.length >= 2 ? clean : null;
}

export async function addClientTag(input: {
  clientId: string;
  label: string;
  createdById: string;
}): Promise<string[]> {
  await prisma.clientTag.upsert({
    where: { clientId_label: { clientId: input.clientId, label: input.label } },
    create: {
      clientId: input.clientId,
      label: input.label,
      createdById: input.createdById,
    },
    update: {},
  });
  return listClientTags(input.clientId);
}

export async function removeClientTag(input: {
  clientId: string;
  label: string;
}): Promise<string[]> {
  await prisma.clientTag.deleteMany({
    where: { clientId: input.clientId, label: input.label },
  });
  return listClientTags(input.clientId);
}
