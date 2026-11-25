import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { writeStaffAuditLog } from "@/lib/security/audit";
import {
  extractClientIp,
  verifySameOriginRequest,
} from "@/lib/security/csrf";
import { getDeskSession } from "@/lib/security/session";

export const runtime = "nodejs";

const schema = z.object({
  analysisId: z.string().min(1),
  overrideSeasonId: z.string().min(1),
  notes: z.string().max(2000).optional(),
  approved: z.boolean().default(true),
});

export async function GET() {
  const session = await getDeskSession({ requireVerified: true });
  if (!session) {
    return NextResponse.json({ error: "Não autenticada." }, { status: 401 });
  }

  const queue = await prisma.analysis.findMany({
    where: { status: { in: ["NEEDS_REVIEW", "READY"] } },
    orderBy: [{ status: "asc" }, { createdAt: "asc" }],
    include: {
      user: { select: { name: true } },
      season: { select: { id: true, namePt: true } },
      overrideSeason: { select: { id: true, namePt: true } },
    },
    take: 50,
  });

  return NextResponse.json({
    queue: queue.map((item) => ({
      id: item.id,
      clientName: item.user.name?.trim() || "Cliente",
      seasonName: item.overrideSeason?.namePt || item.season?.namePt || null,
      status: item.status,
      confidence: item.confidence,
      createdAt: item.createdAt.toISOString(),
    })),
  });
}

export async function POST(request: Request) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 403 });
  }

  const session = await getDeskSession({ requireVerified: true });
  if (!session) {
    return NextResponse.json({ error: "Não autenticada." }, { status: 401 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  const { analysisId, overrideSeasonId, notes, approved } = parsed.data;

  const [analysis, season] = await Promise.all([
    prisma.analysis.findUnique({ where: { id: analysisId } }),
    prisma.seasonPalette.findUnique({ where: { id: overrideSeasonId } }),
  ]);

  if (!analysis) {
    return NextResponse.json(
      { error: "Análise não encontrada." },
      { status: 404 },
    );
  }
  if (!season) {
    return NextResponse.json({ error: "Estação inválida." }, { status: 400 });
  }

  const prevRecs =
    analysis.recommendations &&
    typeof analysis.recommendations === "object" &&
    !Array.isArray(analysis.recommendations)
      ? (analysis.recommendations as Record<string, unknown>)
      : {};

  const nextRecommendations = {
    ...prevRecs,
    useColors: season.useColors,
    avoidColors: season.avoidColors,
    clothing: season.clothing,
    lipstick: season.lipstick,
    eyeshadow: season.eyeshadow,
    base: season.base,
  } as Prisma.InputJsonValue;

  const [review, updated] = await prisma.$transaction([
    prisma.consultantReview.create({
      data: {
        analysisId,
        reviewerId: session.user.id,
        overrideSeasonId,
        notes: notes?.trim() || null,
        approved,
      },
    }),
    prisma.analysis.update({
      where: { id: analysisId },
      data: {
        overrideSeasonId,
        recommendations: nextRecommendations,
        consultantApproved: approved,
        status: approved ? "APPROVED" : "NEEDS_REVIEW",
        undertoneLabel:
          season.temperature.toLowerCase().includes("quente") ||
          season.temperature.toLowerCase().includes("warm")
            ? "quente"
            : "frio",
      },
      select: {
        id: true,
        status: true,
        overrideSeasonId: true,
        consultantApproved: true,
      },
    }),
    prisma.analysisSample.updateMany({
      where: { analysisId },
      data: {
        labelSeasonId: overrideSeasonId,
        labelSource: "consultant_review",
      },
    }),
  ]);

  await writeStaffAuditLog({
    actorId: session.user.id,
    action: "REVIEW_SUBMITTED",
    targetId: analysisId,
    ip: extractClientIp(request),
    metadata: { overrideSeasonId, approved },
  });

  return NextResponse.json({ review, analysis: updated });
}
