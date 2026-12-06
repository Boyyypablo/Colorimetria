// Cópia idêntica em src/lib/desk e glowing-desk/src/lib/desk (ver shared-copies.test.ts no app das clientes).
import { describe, expect, it } from "vitest";
import {
  CHAT_WINDOW_MS,
  accessFromOrders,
  computeChatWindowExpiresAt,
  describeChatAccess,
  type ChatGrant,
} from "@/lib/desk/chat-access";
import {
  CHAT_WINDOW_DAYS,
  PREMIUM_CHAT_DAYS,
  chatDaysForSku,
  grantedChatDays,
} from "@/lib/desk/chat-plans";
import { DAY_MS, HOUR_MS, formatDeskAccessChip } from "@/lib/desk/chat-window";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const paidAt = new Date("2026-11-01T12:00:00.000Z");
const at = (base: Date, ms: number) => new Date(base.getTime() + ms);
const included = (d: Date, days = CHAT_WINDOW_DAYS): ChatGrant => ({
  paidAt: d,
  days,
  kind: "included",
});
const extension = (d: Date, days = CHAT_WINDOW_DAYS): ChatGrant => ({
  paidAt: d,
  days,
  kind: "extension",
});

describe("planos de chat", () => {
  it("Essencial e extensão valem 7 dias; Premium 30; REVIEW legado sem prazo", () => {
    expect(chatDaysForSku("ANALYSIS")).toBe(7);
    expect(chatDaysForSku("CHAT_EXTENSION")).toBe(7);
    expect(chatDaysForSku("PREMIUM")).toBe(30);
    expect(chatDaysForSku("REVIEW")).toBeNull();
    expect(CHAT_WINDOW_MS).toBe(7 * DAY);
  });

  it("pedidos antigos (chatDays null) mantêm a regra da época", () => {
    expect(grantedChatDays("ANALYSIS", null)).toBe(0);
    expect(grantedChatDays("CHAT_EXTENSION", null)).toBe(3);
    expect(grantedChatDays("ANALYSIS", 7)).toBe(7);
    expect(grantedChatDays("PREMIUM", 30)).toBe(30);
  });
});

describe("chat da consultora — janela incluída na cartela e renovável", () => {
  it("bloqueia antes de pagar a análise quando pagamentos estão ativos", () => {
    const access = describeChatAccess({
      hasPaidAnalysis: false,
      paymentsOn: true,
      now: paidAt,
    });
    expect(access.canSend).toBe(false);
    expect(access.reason).toBe("analysis_unpaid");
    expect(access.expiresAt).toBeNull();
  });

  it("Essencial abre 7 dias de chat a partir do pagamento", () => {
    const day6 = describeChatAccess({
      hasPaidAnalysis: true,
      grants: [included(paidAt)],
      paymentsOn: true,
      now: at(paidAt, 6 * DAY),
    });
    expect(day6.canSend).toBe(true);
    expect(day6.reason).toBe("trial");
    expect(day6.daysLeft).toBe(1);
    expect(day6.extensionsCount).toBe(0);
    expect(day6.expiresAt).toBe(at(paidAt, CHAT_WINDOW_MS).toISOString());

    const lastSecond = describeChatAccess({
      hasPaidAnalysis: true,
      grants: [included(paidAt)],
      paymentsOn: true,
      now: at(paidAt, CHAT_WINDOW_MS - 1000),
    });
    expect(lastSecond.canSend).toBe(true);
  });

  it("bloqueia no instante exato após 7 dias sem renovação", () => {
    const atExactEnd = describeChatAccess({
      hasPaidAnalysis: true,
      grants: [included(paidAt)],
      paymentsOn: true,
      now: at(paidAt, CHAT_WINDOW_MS),
    });
    expect(atExactEnd.canSend).toBe(false);
    expect(atExactEnd.reason).toBe("expired");
    expect(atExactEnd.daysLeft).toBe(0);
  });

  it("análise antiga sem chat incluído fica em chat_unpaid até contratar o chat", () => {
    const access = accessFromOrders(
      [{ sku: "ANALYSIS", paidAt, updatedAt: paidAt, chatDays: null }],
      at(paidAt, HOUR),
    );
    expect(access.canSend).toBe(false);
    expect(access.reason).toBe("chat_unpaid");
    expect(access.expiresAt).toBeNull();
  });

  it("extensões somam +7 dias sem perder horas, antes ou depois de expirar", () => {
    // Essencial: 0 → 7d. Extensão 1 no dia 10 (expirado): 10d → 17d. Extensão 2 no dia 15: 17d → 24d.
    const ext1 = at(paidAt, 10 * DAY);
    const ext2 = at(paidAt, 15 * DAY);
    const grants = [extension(ext2), included(paidAt), extension(ext1)];
    expect(computeChatWindowExpiresAt(grants)?.getTime()).toBe(
      paidAt.getTime() + 24 * DAY,
    );

    const during = describeChatAccess({
      hasPaidAnalysis: true,
      grants,
      paymentsOn: true,
      now: at(paidAt, 23 * DAY),
    });
    expect(during.canSend).toBe(true);
    expect(during.extensionsCount).toBe(2);

    const after = describeChatAccess({
      hasPaidAnalysis: true,
      grants,
      paymentsOn: true,
      now: at(paidAt, 24 * DAY + 1000),
    });
    expect(after.reason).toBe("expired");
  });

  it("Premium abre 30 dias e marca a cliente como premium", () => {
    const access = accessFromOrders(
      [{ sku: "PREMIUM", paidAt, updatedAt: paidAt, chatDays: PREMIUM_CHAT_DAYS }],
      at(paidAt, 29 * DAY),
    );
    expect(access.canSend).toBe(true);
    expect(access.premium).toBe(true);
    expect(access.expiresAt).toBe(at(paidAt, 30 * DAY).toISOString());
  });

  it("extensão comprada na regra antiga continua valendo 72h", () => {
    const ext = at(paidAt, 2 * DAY);
    const access = accessFromOrders(
      [
        { sku: "ANALYSIS", paidAt, updatedAt: paidAt, chatDays: null },
        { sku: "CHAT_EXTENSION", paidAt: ext, updatedAt: ext, chatDays: null },
      ],
      at(ext, HOUR),
    );
    expect(access.canSend).toBe(true);
    expect(access.premium).toBe(false);
    expect(access.expiresAt).toBe(at(ext, 72 * HOUR).toISOString());
  });

  it("preserva direito adquirido de compras antigas REVIEW sem expiração", () => {
    const access = describeChatAccess({
      hasPaidAnalysis: true,
      reviewPaid: true,
      paymentsOn: true,
      now: at(paidAt, 30 * DAY),
    });
    expect(access.canSend).toBe(true);
    expect(access.reason).toBe("paid");
    expect(access.expiresAt).toBeNull();
  });

  it("libera no modo beta quando PAYMENTS_ENABLED=false", () => {
    const access = describeChatAccess({
      hasPaidAnalysis: false,
      paymentsOn: false,
    });
    expect(access.canSend).toBe(true);
    expect(access.reason).toBe("payments_off");
  });
});

const BASE = new Date("2026-11-24T12:00:00.000Z");

describe("janela de chat e selos de status do painel", () => {
  it("chips do painel: não liberado, ativo e encerrado", () => {
    const unpaidChip = formatDeskAccessChip(
      { accessReason: "chat_unpaid", trialEndsAt: null },
      { now: BASE, locale: "pt" },
    );
    expect(unpaidChip.tone).toBe("expired");
    expect(unpaidChip.fullLabel).toBe("Chat ainda não liberado");

    const expired = describeChatAccess({
      hasPaidAnalysis: true,
      grants: [included(BASE)],
      paymentsOn: true,
      now: at(BASE, CHAT_WINDOW_MS + 1000),
    });
    expect(expired.canSend).toBe(false);
    expect(expired.reason).toBe("expired");

    const activeChip = formatDeskAccessChip(
      {
        accessReason: "trial",
        trialEndsAt: at(BASE, 2 * DAY_MS + 14 * HOUR_MS).toISOString(),
      },
      { now: BASE, locale: "pt" },
    );
    expect(activeChip.tone).toBe("active");
    expect(activeChip.fullLabel).toBe("Chat ativo · 2d 14h");

    const expiredChip = formatDeskAccessChip(
      { accessReason: "expired", trialEndsAt: expired.trialEndsAt },
      { now: at(BASE, CHAT_WINDOW_MS + 1000), locale: "pt" },
    );
    expect(expiredChip.tone).toBe("expired");
    expect(expiredChip.fullLabel).toBe("Chat encerrado · Aguardando renovação");
  });
});
