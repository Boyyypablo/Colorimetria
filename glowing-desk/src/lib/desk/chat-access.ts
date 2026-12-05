import { prisma } from "@/lib/db/prisma";
import { paymentsEnabled } from "@/lib/security/config";

/** Janela padrão de chat individual com a consultora: 3 dias (72 horas). */
export const CHAT_WINDOW_MS = 72 * 60 * 60 * 1000;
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
};

/**
 * Cálculo determinístico da expiração da janela de chat:
 * - A compra da análise (`ANALYSIS`) libera apenas o serviço/cartela, sem incluir chat.
 * - Cada pedido de chat (`CHAT_EXTENSION`) PAID daquela analysisId, ordenado por `paidAt` crescente,
 *   abre ou estende a janela em +72h (3 dias):
 *   `expiresAt = max(expiresAtAnterior, extensionOrder.paidAt) + 72h`.
 */
export function computeChatWindowExpiresAt(input: {
  analysisPaidAt?: Date | null;
  extensionPaidAts?: Date[];
}): Date | null {
  const validExtensions = [...(input.extensionPaidAts ?? [])]
    .filter((d): d is Date => d instanceof Date && !Number.isNaN(d.getTime()))
    .sort((a, b) => a.getTime() - b.getTime());

  let expiresAtMs: number | null = null;

  for (const extPaidAt of validExtensions) {
    const extMs = extPaidAt.getTime();
    const baseMs: number =
      expiresAtMs !== null ? Math.max(expiresAtMs, extMs) : extMs;
    expiresAtMs = baseMs + CHAT_WINDOW_MS;
  }

  return expiresAtMs !== null ? new Date(expiresAtMs) : null;
}

export function describeChatAccess(input: {
  analysisPaidAt: Date | null;
  extensionPaidAts?: Date[];
  /** Compras antigas do SKU legado REVIEW preservam acesso sem data de expiração. */
  reviewPaid?: boolean;
  paymentsOn: boolean;
  now?: Date;
}): ChatAccess {
  const now = input.now ?? new Date();
  const extensionsCount = (input.extensionPaidAts ?? []).filter(
    (d) => d instanceof Date && !Number.isNaN(d.getTime()),
  ).length;

  if (!input.paymentsOn) {
    return {
      canSend: true,
      reason: "payments_off",
      expiresAt: null,
      trialEndsAt: null,
      daysLeft: 0,
      extensionsCount,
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
    };
  }

  const expiresAt = computeChatWindowExpiresAt({
    analysisPaidAt: input.analysisPaidAt,
    extensionPaidAts: input.extensionPaidAts,
  });

  if (!expiresAt) {
    const hasPaidAnalysis = Boolean(
      input.analysisPaidAt && !Number.isNaN(input.analysisPaidAt.getTime()),
    );
    return {
      canSend: false,
      reason: hasPaidAnalysis ? "chat_unpaid" : "analysis_unpaid",
      expiresAt: null,
      trialEndsAt: null,
      daysLeft: 0,
      extensionsCount: 0,
    };
  }

  const remaining = expiresAt.getTime() - now.getTime();
  const iso = expiresAt.toISOString();

  if (remaining > 0) {
    const daysLeft = Math.max(1, Math.ceil(remaining / (24 * 60 * 60 * 1000)));
    return {
      canSend: true,
      reason: "trial",
      expiresAt: iso,
      trialEndsAt: iso,
      daysLeft,
      extensionsCount,
    };
  }

  return {
    canSend: false,
    reason: "expired",
    expiresAt: iso,
    trialEndsAt: iso,
    daysLeft: 0,
    extensionsCount,
  };
}

export async function resolveChatAccess(
  userId: string,
  analysisId?: string,
  now?: Date,
): Promise<ChatAccess> {
  const paymentsOn = paymentsEnabled();
  if (!paymentsOn) {
    return describeChatAccess({
      analysisPaidAt: null,
      extensionPaidAts: [],
      reviewPaid: false,
      paymentsOn: false,
      now,
    });
  }

  const orders = await prisma.paymentOrder.findMany({
    where: {
      userId,
      status: "PAID",
      sku: { in: ["ANALYSIS", "CHAT_EXTENSION", "REVIEW"] },
      ...(analysisId ? { analysisId } : {}),
    },
    orderBy: [{ paidAt: "asc" }, { createdAt: "asc" }],
    select: {
      sku: true,
      paidAt: true,
      updatedAt: true,
    },
  });

  let reviewPaid = false;
  let analysisPaidAt: Date | null = null;
  const extensionPaidAts: Date[] = [];

  for (const order of orders) {
    const stamp = order.paidAt ?? order.updatedAt;
    if (order.sku === "REVIEW") {
      reviewPaid = true;
    } else if (order.sku === "ANALYSIS") {
      // Usa o pagamento da análise (se houver mais de um, o mais recente).
      if (!analysisPaidAt || stamp.getTime() > analysisPaidAt.getTime()) {
        analysisPaidAt = stamp;
      }
    } else if (order.sku === "CHAT_EXTENSION") {
      extensionPaidAts.push(stamp);
    }
  }

  return describeChatAccess({
    analysisPaidAt,
    extensionPaidAts,
    reviewPaid,
    paymentsOn,
    now,
  });
}
