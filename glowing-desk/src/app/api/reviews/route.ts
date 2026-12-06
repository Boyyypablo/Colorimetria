import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import {
  applySeasonOverride,
  undertoneLabelForTemperature,
} from "@/lib/desk/season-override";
import { listValidationQueue, type ValidationFilter } from "@/lib/desk/validations";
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

const FILTERS: ReadonlySet<ValidationFilter> = new Set([
  "pending",
  "approved",
  "all",
]);

export async function GET(request: Request) {
  const session = await getDeskSession({ requireVerified: true });
  if (!session) {
    return NextResponse.json({ error: "Não autenticada." }, { status: 401 });
  }

  const url = new URL(request.url);
  const raw = url.searchParams.get("status") as ValidationFilter | null;
  const filter: ValidationFilter = raw && FILTERS.has(raw) ? raw : "pending";
  const q = url.searchParams.get("q")?.trim().slice(0, 80) || undefined;

  const queue = await listValidationQueue({ filter, q });
  return NextResponse.json(queue);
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

  const nextRecommendations = applySeasonOverride(
    analysis.recommendations,
    season,
    {
      predictedSeasonId: analysis.seasonId,
      overrideSeasonId: analysis.overrideSeasonId,
    },
  ) as Prisma.InputJsonValue;

  const seasonChanged =
    (analysis.overrideSeasonId ?? analysis.seasonId) !== overrideSeasonId;

  const thread = await prisma.deskThread.findFirst({
    where: { analysisId },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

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
        undertoneLabel: seasonChanged
          ? undertoneLabelForTemperature(season.temperature)
          : analysis.undertoneLabel,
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
    // Registro interno na conversa (nunca visível à cliente: SYSTEM + marcador de nota).
    ...(thread
      ? [
          prisma.deskMessage.create({
            data: {
              threadId: thread.id,
              role: "SYSTEM",
              body: approved
                ? `Cartela validada: ${season.namePt}${seasonChanged ? " (estação ajustada pela equipe)" : ""}.`
                : `Cartela devolvida para revisão (estação sugerida: ${season.namePt}).`,
              attachments: { __internal: "note" } as Prisma.InputJsonValue,
              authorId: session.user.id,
            },
          }),
        ]
      : []),
  ]);

  await writeStaffAuditLog({
    actorId: session.user.id,
    action: "REVIEW_SUBMITTED",
    targetId: analysisId,
    ip: extractClientIp(request),
    metadata: { overrideSeasonId, approved, seasonChanged },
  });

  return NextResponse.json({ review, analysis: updated });
}
