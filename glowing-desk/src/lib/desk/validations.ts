import type { AnalysisStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";

export type ValidationFilter = "pending" | "approved" | "all";

export type ValidationQueueItem = {
  id: string;
  clientName: string;
  seasonName: string | null;
  status: AnalysisStatus;
  confidence: number | null;
  createdAt: string;
};

const STATUS_BY_FILTER: Record<ValidationFilter, AnalysisStatus[]> = {
  pending: ["NEEDS_REVIEW", "READY"],
  approved: ["APPROVED"],
  all: ["NEEDS_REVIEW", "READY", "APPROVED"],
};

/** Fila de validação de cartelas, com filtro de status e busca por nome da cliente. */
export async function listValidationQueue(input: {
  filter: ValidationFilter;
  q?: string;
  take?: number;
}): Promise<{ items: ValidationQueueItem[]; pendingCount: number }> {
  const where: Prisma.AnalysisWhereInput = {
    status: { in: STATUS_BY_FILTER[input.filter] },
    ...(input.q
      ? { user: { name: { contains: input.q, mode: "insensitive" } } }
      : {}),
  };

  const [rows, pendingCount] = await Promise.all([
    prisma.analysis.findMany({
      where,
      // Pendentes: mais antigas primeiro (fila). Aprovadas/todas: mais recentes primeiro.
      orderBy:
        input.filter === "pending"
          ? [{ status: "asc" }, { createdAt: "asc" }]
          : [{ updatedAt: "desc" }],
      include: {
        user: { select: { name: true } },
        season: { select: { namePt: true } },
        overrideSeason: { select: { namePt: true } },
      },
      take: input.take ?? 50,
    }),
    prisma.analysis.count({
      where: { status: { in: STATUS_BY_FILTER.pending } },
    }),
  ]);

  return {
    items: rows.map((item) => ({
      id: item.id,
      clientName: item.user.name?.trim() || "Cliente",
      seasonName: item.overrideSeason?.namePt || item.season?.namePt || null,
      status: item.status,
      confidence: item.confidence,
      createdAt: item.createdAt.toISOString(),
    })),
    pendingCount,
  };
}
