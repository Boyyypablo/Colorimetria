import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaffRole } from "@/lib/auth-helpers";
import { prisma } from "@/lib/db/prisma";
import { buildRecommendations, getSeasonById } from "@/lib/color/recommendations";

const schema = z.object({
  overrideSeasonId: z.string().min(1),
  notes: z.string().max(2000).optional(),
  approved: z.boolean().default(true),
});

async function guardStaff() {
  try {
    const { session } = await requireStaffRole();
    return { ok: true as const, session };
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return {
        ok: false as const,
        response: NextResponse.json(
          { error: "Faça login para continuar." },
          { status: 401 },
        ),
      };
    }
    return {
      ok: false as const,
      response: NextResponse.json({ error: "Acesso negado." }, { status: 403 }),
    };
  }
}

export async function GET() {
  const access = await guardStaff();
  if (!access.ok) return access.response;

  const queue = await prisma.analysis.findMany({
    where: { status: { in: ["NEEDS_REVIEW", "READY"] } },
    orderBy: { createdAt: "asc" },
    include: {
      user: { select: { id: true, name: true, email: true } },
      season: true,
      overrideSeason: true,
    },
    take: 50,
  });

  return NextResponse.json({ queue });
}

export async function POST(request: Request) {
  const access = await guardStaff();
  if (!access.ok) return access.response;
  const { session } = access;

  const body = await request.json();
  const analysisId = body.analysisId as string | undefined;
  if (!analysisId) {
    return NextResponse.json({ error: "analysisId obrigatório" }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  }

  const season = getSeasonById(parsed.data.overrideSeasonId);
  if (!season) {
    return NextResponse.json({ error: "Estação inválida" }, { status: 400 });
  }

  const analysis = await prisma.analysis.findUnique({ where: { id: analysisId } });
  if (!analysis) {
    return NextResponse.json({ error: "Análise não encontrada" }, { status: 404 });
  }

  const context =
    analysis.context === "trabalho" || analysis.context === "noite"
      ? analysis.context
      : "casual";
  const features = analysis.features as {
    temperatureScore?: number;
    labUndertone?: { L: number; a: number; b: number };
    valueScore?: number;
    contrastScore?: number;
  } | null;
  const recommendations = buildRecommendations(season, context, {
    temperatureScore: features?.temperatureScore,
    goals: analysis.goals,
    skinLab: features?.labUndertone,
    valueScore: features?.valueScore,
    contrastScore: features?.contrastScore,
  });

  const [review, updated] = await prisma.$transaction([
    prisma.consultantReview.create({
      data: {
        analysisId,
        reviewerId: session.user.id,
        overrideSeasonId: parsed.data.overrideSeasonId,
        notes: parsed.data.notes,
        approved: parsed.data.approved,
      },
    }),
    prisma.analysis.update({
      where: { id: analysisId },
      data: {
        overrideSeasonId: parsed.data.overrideSeasonId,
        recommendations,
        consultantApproved: parsed.data.approved,
        status: parsed.data.approved ? "APPROVED" : "NEEDS_REVIEW",
        undertoneLabel: season.temperature === "warm" ? "quente" : "frio",
      },
      include: {
        season: true,
        overrideSeason: true,
      },
    }),
  ]);

  // Label gold para treino (Fase 2)
  await prisma.analysisSample.updateMany({
    where: { analysisId },
    data: {
      labelSeasonId: parsed.data.overrideSeasonId,
      labelSource: "consultant_review",
    },
  });

  return NextResponse.json({ review, analysis: updated });
}
