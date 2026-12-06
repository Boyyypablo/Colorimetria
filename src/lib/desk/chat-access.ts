import { prisma } from "@/lib/db/prisma";
import { paymentsEnabled } from "@/lib/payments/config";
import {
  CHAT_WINDOW_DAYS,
  grantedChatDays,
  type ChatPlanSku,
} from "./chat-plans";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Janela padrão de chat (Essencial e cada extensão avulsa): 7 dias. */
export const CHAT_WINDOW_MS = CHAT_WINDOW_DAYS * DAY_MS;
/** Alias mantido por compatibilidade com imports anteriores. */
export const CHAT_TRIAL_MS = CHAT_WINDOW_MS;

export type ChatAccessReason =
  | "trial"
  | "paid"
  | "expired"
  | "chat_unpaid"
  | "analysis_unpaid"
  | "payments_off";

export type ChatAccess = {
  canSend: boolean;
  reason: ChatAccessReason;
  /** ISO timestamp exato do fim da janela atual (mantido também em trialEndsAt por compatibilidade). */
  expiresAt?: string | null;
  trialEndsAt: string | null;
  daysLeft: number;
  extensionsCount?: number;
  /** A cliente comprou o pacote Premium (videochamada + 30 dias de chat). */
  premium?: boolean;
};

/** Um pagamento que abre ou estende a janela de chat. */
export type ChatGrant = {
  paidAt: Date;
  days: number;
  /** "included" = dias que vêm com a cartela (Essencial/Premium); "extension" = renovação avulsa. */
  kind: "included" | "extension";
};

const isValidDate = (d: unknown): d is Date =>
  d instanceof Date && !Number.isNaN(d.getTime());

/**
 * Cálculo determinístico da expiração da janela de chat. Cada pagamento com dias de chat,
 * ordenado por `paidAt` crescente, abre ou estende a janela sem perder horas:
 * `expiresAt = max(expiresAtAnterior, paidAt) + dias`.
 */
export function computeChatWindowExpiresAt(grants: ChatGrant[]): Date | null {
  const valid = grants
    .filter((g) => isValidDate(g.paidAt) && g.days > 0)
    .sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime());

  let expiresAtMs: number | null = null;
  for (const grant of valid) {
    const paidMs = grant.paidAt.getTime();
    const baseMs: number =
      expiresAtMs !== null ? Math.max(expiresAtMs, paidMs) : paidMs;
    expiresAtMs = baseMs + grant.days * DAY_MS;
  }
  return expiresAtMs !== null ? new Date(expiresAtMs) : null;
}

export function describeChatAccess(input: {
  hasPaidAnalysis: boolean;
  grants?: ChatGrant[];
  /** Compras antigas do SKU legado REVIEW preservam acesso sem data de expiração. */
  reviewPaid?: boolean;
  premium?: boolean;
  paymentsOn: boolean;
  now?: Date;
}): ChatAccess {
  const now = input.now ?? new Date();
  const grants = (input.grants ?? []).filter((g) => isValidDate(g.paidAt));
  const extensionsCount = grants.filter((g) => g.kind === "extension").length;
  const premium = Boolean(input.premium);

  if (!input.paymentsOn) {
    return {
      canSend: true,
      reason: "payments_off",
      expiresAt: null,
      trialEndsAt: null,
      daysLeft: 0,
      extensionsCount,
      premium,
    };
  }

  if (input.reviewPaid) {
    return {
      canSend: true,
      reason: "paid",
      expiresAt: null,
      trialEndsAt: null,
      daysLeft: 0,
      extensionsCount,
      premium,
    };
  }

  const expiresAt = computeChatWindowExpiresAt(grants);

  if (!expiresAt) {
    return {
      canSend: false,
      reason: input.hasPaidAnalysis ? "chat_unpaid" : "analysis_unpaid",
      expiresAt: null,
      trialEndsAt: null,
      daysLeft: 0,
      extensionsCount: 0,
      premium,
    };
  }

  const remaining = expiresAt.getTime() - now.getTime();
  const iso = expiresAt.toISOString();

  if (remaining > 0) {
    const daysLeft = Math.max(1, Math.ceil(remaining / DAY_MS));
    return {
      canSend: true,
      reason: "trial",
      expiresAt: iso,
      trialEndsAt: iso,
      daysLeft,
      extensionsCount,
      premium,
    };
  }

  return {
    canSend: false,
    reason: "expired",
    expiresAt: iso,
    trialEndsAt: iso,
    daysLeft: 0,
    extensionsCount,
    premium,
  };
}

type AccessOrderRow = {
  sku: ChatPlanSku;
  paidAt: Date | null;
  updatedAt: Date;
  chatDays?: number | null;
};

/** Regra única: pedidos PAID de uma análise → acesso ao chat. */
export function accessFromOrders(
  orders: AccessOrderRow[],
  now?: Date,
): ChatAccess {
  let reviewPaid = false;
  let hasPaidAnalysis = false;
  let premium = false;
  const grants: ChatGrant[] = [];

  for (const order of orders) {
    const stamp = order.paidAt ?? order.updatedAt;
    if (order.sku === "REVIEW") {
      reviewPaid = true;
      continue;
    }
    if (order.sku === "ANALYSIS" || order.sku === "PREMIUM") {
      hasPaidAnalysis = true;
      if (order.sku === "PREMIUM") premium = true;
    }
    const days = grantedChatDays(order.sku, order.chatDays);
    if (days > 0) {
      grants.push({
        paidAt: stamp,
        days,
        kind: order.sku === "CHAT_EXTENSION" ? "extension" : "included",
      });
    }
  }

  return describeChatAccess({
    hasPaidAnalysis,
    grants,
    reviewPaid,
    premium,
    paymentsOn: true,
    now,
  });
}

const ACCESS_SKUS = ["ANALYSIS", "PREMIUM", "CHAT_EXTENSION", "REVIEW"] as const;

const ACCESS_SELECT = {
  sku: true,
  paidAt: true,
  updatedAt: true,
  chatDays: true,
} as const;

function paymentsOffAccess(now?: Date): ChatAccess {
  return describeChatAccess({ hasPaidAnalysis: false, paymentsOn: false, now });
}

export async function resolveChatAccess(
  userId: string,
  analysisId?: string,
  now?: Date,
): Promise<ChatAccess> {
  if (!paymentsEnabled()) return paymentsOffAccess(now);

  const orders = await prisma.paymentOrder.findMany({
    where: {
      userId,
      status: "PAID",
      sku: { in: [...ACCESS_SKUS] },
      ...(analysisId ? { analysisId } : {}),
    },
    orderBy: [{ paidAt: "asc" }, { createdAt: "asc" }],
    select: ACCESS_SELECT,
  });

  return accessFromOrders(orders as AccessOrderRow[], now);
}

/**
 * Mesmo resultado de `resolveChatAccess(userId, analysisId)` para várias análises
 * com UMA consulta (fila do painel). Chave do mapa: analysisId.
 */
export async function resolveChatAccessForAnalyses(
  pairs: Array<{ analysisId: string; userId: string }>,
  now?: Date,
): Promise<Map<string, ChatAccess>> {
  const out = new Map<string, ChatAccess>();
  if (pairs.length === 0) return out;

  if (!paymentsEnabled()) {
    const off = paymentsOffAccess(now);
    for (const p of pairs) out.set(p.analysisId, off);
    return out;
  }

  const ownerByAnalysis = new Map(pairs.map((p) => [p.analysisId, p.userId]));
  const orders = await prisma.paymentOrder.findMany({
    where: {
      analysisId: { in: [...ownerByAnalysis.keys()] },
      status: "PAID",
      sku: { in: [...ACCESS_SKUS] },
    },
    orderBy: [{ paidAt: "asc" }, { createdAt: "asc" }],
    select: { ...ACCESS_SELECT, analysisId: true, userId: true },
  });

  const grouped = new Map<string, AccessOrderRow[]>();
  for (const o of orders) {
    if (!o.analysisId) continue;
    // Mesma regra da consulta individual: só pedidos da dona da análise.
    if (ownerByAnalysis.get(o.analysisId) !== o.userId) continue;
    const list = grouped.get(o.analysisId) ?? [];
    list.push(o as AccessOrderRow);
    grouped.set(o.analysisId, list);
  }

  for (const p of pairs) {
    out.set(p.analysisId, accessFromOrders(grouped.get(p.analysisId) ?? [], now));
  }
  return out;
}
