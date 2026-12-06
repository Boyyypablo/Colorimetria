import { prisma } from "@/lib/db/prisma";
import {
  computeResponseSamples,
  dailySeries,
  percentile,
  type MetricMessage,
} from "./metrics-calc";

export const METRIC_PERIODS = [7, 30, 90] as const;
export type MetricPeriod = (typeof METRIC_PERIODS)[number];

/** Perguntas feitas até 7 dias antes do período ainda contam se a resposta caiu nele. */
const LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_MESSAGES = 20_000;

export type ConsultantMetricsRow = {
  consultantId: string;
  name: string;
  replies: number;
  threads: number;
  medianResponseMs: number | null;
  reviews: number;
};

export type DeskMetrics = {
  periodDays: MetricPeriod;
  from: string;
  to: string;
  scope: { consultantId: string | null; consultantName: string | null };
  pendingNow: number;
  oldestPendingSince: string | null;
  firstResponse: { medianMs: number | null; p90Ms: number | null; n: number };
  anyResponse: { medianMs: number | null; p90Ms: number | null; n: number };
  replies: number;
  threadsAttended: number;
  repliesByDay: Array<{ day: string; count: number }>;
  reviews: { total: number; changedSeason: number; agreementRate: number | null };
  sales: {
    chatExtensions: number;
    chatExtensionsCents: number;
    analyses: number;
    analysesCents: number;
    premiums: number;
    premiumsCents: number;
    currency: string;
  };
  perConsultant: ConsultantMetricsRow[];
  truncated: boolean;
};

export async function getDeskMetrics(input: {
  periodDays: MetricPeriod;
  /** Só a consultora (null = equipe toda). */
  consultantId: string | null;
  now?: Date;
}): Promise<DeskMetrics> {
  const to = input.now ?? new Date();
  const from = new Date(to.getTime() - input.periodDays * 24 * 60 * 60 * 1000);
  const scopeId = input.consultantId;

  const [rawMessages, pendingNow, oldestPending, reviews, orders, staff] =
    await Promise.all([
      prisma.deskMessage.findMany({
        where: {
          role: { in: ["CLIENT", "CONSULTANT"] },
          createdAt: { gte: new Date(from.getTime() - LOOKBACK_MS), lte: to },
        },
        // Se passar do limite, ficam as mais recentes (os cálculos reordenam).
        orderBy: { createdAt: "desc" },
        select: { threadId: true, role: true, authorId: true, createdAt: true },
        take: MAX_MESSAGES,
      }),
      prisma.deskThread.count({
        where: {
          status: "WAITING",
          archivedAt: null,
          ...(scopeId
            ? { OR: [{ assignedConsultantId: scopeId }, { assignedConsultantId: null }] }
            : {}),
        },
      }),
      prisma.deskThread.findFirst({
        where: {
          status: "WAITING",
          archivedAt: null,
          ...(scopeId
            ? { OR: [{ assignedConsultantId: scopeId }, { assignedConsultantId: null }] }
            : {}),
        },
        orderBy: { lastMessageAt: "asc" },
        select: { lastMessageAt: true },
      }),
      prisma.consultantReview.findMany({
        where: {
          createdAt: { gte: from, lte: to },
          ...(scopeId ? { reviewerId: scopeId } : {}),
        },
        select: {
          reviewerId: true,
          overrideSeasonId: true,
          analysis: { select: { seasonId: true } },
        },
      }),
      // Vendas são da operação toda (não dependem de quem atendeu).
      prisma.paymentOrder.findMany({
        where: {
          status: "PAID",
          sku: { in: ["CHAT_EXTENSION", "ANALYSIS", "PREMIUM"] },
          paidAt: { gte: from, lte: to },
        },
        select: { sku: true, amountCents: true, currency: true },
      }),
      prisma.user.findMany({
        where: { role: { in: ["CONSULTANT", "ADMIN"] } },
        select: { id: true, name: true },
      }),
    ]);

  const messages = rawMessages as MetricMessage[];
  const staffName = new Map(
    staff.map((s) => [s.id, s.name?.trim() || "Consultora"]),
  );

  const inPeriod = (d: Date) => d >= from && d <= to;
  const samples = computeResponseSamples(messages).filter(
    (s) => inPeriod(s.repliedAt) && (!scopeId || s.consultantId === scopeId),
  );
  const firstMs = samples.filter((s) => s.isFirstReply).map((s) => s.ms);
  const allMs = samples.map((s) => s.ms);

  const myReplies = messages.filter(
    (m) =>
      m.role === "CONSULTANT" &&
      inPeriod(m.createdAt) &&
      (!scopeId || m.authorId === scopeId),
  );

  // Por consultora
  const rows = new Map<string, ConsultantMetricsRow & { _ms: number[]; _threads: Set<string> }>();
  const rowFor = (id: string) => {
    let r = rows.get(id);
    if (!r) {
      r = {
        consultantId: id,
        name: staffName.get(id) || "Consultora",
        replies: 0,
        threads: 0,
        medianResponseMs: null,
        reviews: 0,
        _ms: [],
        _threads: new Set(),
      };
      rows.set(id, r);
    }
    return r;
  };
  for (const m of myReplies) {
    if (!m.authorId) continue;
    const r = rowFor(m.authorId);
    r.replies += 1;
    r._threads.add(m.threadId);
  }
  for (const s of samples) {
    if (s.consultantId) rowFor(s.consultantId)._ms.push(s.ms);
  }
  for (const rv of reviews) rowFor(rv.reviewerId).reviews += 1;

  const perConsultant: ConsultantMetricsRow[] = [...rows.values()]
    .map(({ _ms, _threads, ...r }) => ({
      ...r,
      threads: _threads.size,
      medianResponseMs: percentile(_ms, 0.5),
    }))
    .sort((a, b) => b.replies - a.replies || a.name.localeCompare(b.name, "pt-BR"));

  const changedSeason = reviews.filter(
    (r) => r.overrideSeasonId && r.overrideSeasonId !== r.analysis.seasonId,
  ).length;

  const sumCents = (sku: string) =>
    orders.filter((o) => o.sku === sku).reduce((s, o) => s + o.amountCents, 0);

  return {
    periodDays: input.periodDays,
    from: from.toISOString(),
    to: to.toISOString(),
    scope: {
      consultantId: scopeId,
      consultantName: scopeId ? staffName.get(scopeId) ?? null : null,
    },
    pendingNow,
    oldestPendingSince: oldestPending?.lastMessageAt?.toISOString() ?? null,
    firstResponse: {
      medianMs: percentile(firstMs, 0.5),
      p90Ms: percentile(firstMs, 0.9),
      n: firstMs.length,
    },
    anyResponse: {
      medianMs: percentile(allMs, 0.5),
      p90Ms: percentile(allMs, 0.9),
      n: allMs.length,
    },
    replies: myReplies.length,
    threadsAttended: new Set(myReplies.map((m) => m.threadId)).size,
    repliesByDay: dailySeries(
      myReplies.map((m) => m.createdAt),
      from,
      to,
    ),
    reviews: {
      total: reviews.length,
      changedSeason,
      agreementRate:
        reviews.length > 0 ? (reviews.length - changedSeason) / reviews.length : null,
    },
    sales: {
      chatExtensions: orders.filter((o) => o.sku === "CHAT_EXTENSION").length,
      chatExtensionsCents: sumCents("CHAT_EXTENSION"),
      analyses: orders.filter((o) => o.sku === "ANALYSIS").length,
      analysesCents: sumCents("ANALYSIS"),
      premiums: orders.filter((o) => o.sku === "PREMIUM").length,
      premiumsCents: sumCents("PREMIUM"),
      currency: orders[0]?.currency || "BRL",
    },
    perConsultant: scopeId
      ? perConsultant.filter((r) => r.consultantId === scopeId)
      : perConsultant,
    truncated: rawMessages.length >= MAX_MESSAGES,
  };
}
