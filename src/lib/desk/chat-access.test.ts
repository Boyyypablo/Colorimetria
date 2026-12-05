import { describe, expect, it } from "vitest";
import {
  CHAT_WINDOW_MS,
  computeChatWindowExpiresAt,
  describeChatAccess,
} from "@/lib/desk/chat-access";

const HOUR = 60 * 60 * 1000;
const paidAt = new Date("2026-11-01T12:00:00.000Z");

describe("chat da consultora — janela de 72h (3 dias) renovável", () => {
  it("bloqueia antes de pagar a análise quando pagamentos estão ativos", () => {
    const access = describeChatAccess({
      analysisPaidAt: null,
      reviewPaid: false,
      paymentsOn: true,
      now: paidAt,
    });
    expect(access.canSend).toBe(false);
    expect(access.reason).toBe("analysis_unpaid");
    expect(access.expiresAt).toBeNull();
  });

  it("mantém chat bloqueado (chat_unpaid) após pagar apenas a análise, sem contratar o chat", () => {
    const access = describeChatAccess({
      analysisPaidAt: paidAt,
      extensionPaidAts: [],
      reviewPaid: false,
      paymentsOn: true,
      now: new Date(paidAt.getTime() + HOUR),
    });
    expect(access.canSend).toBe(false);
    expect(access.reason).toBe("chat_unpaid");
    expect(access.expiresAt).toBeNull();
    expect(access.daysLeft).toBe(0);
  });

  it("libera por exatamente 72 horas (3 dias) após pagar o acesso ao chat (CHAT_EXTENSION)", () => {
    const chatPaidAt = new Date(paidAt.getTime() + 2 * HOUR);
    const at48h = describeChatAccess({
      analysisPaidAt: paidAt,
      extensionPaidAts: [chatPaidAt],
      paymentsOn: true,
      now: new Date(chatPaidAt.getTime() + 48 * HOUR),
    });
    expect(at48h.canSend).toBe(true);
    expect(at48h.reason).toBe("trial");
    expect(at48h.daysLeft).toBe(1);
    expect(at48h.expiresAt).toBe(
      new Date(chatPaidAt.getTime() + CHAT_WINDOW_MS).toISOString(),
    );

    const lastSecond = describeChatAccess({
      analysisPaidAt: paidAt,
      extensionPaidAts: [chatPaidAt],
      paymentsOn: true,
      now: new Date(chatPaidAt.getTime() + CHAT_WINDOW_MS - 1000),
    });
    expect(lastSecond.canSend).toBe(true);
    expect(lastSecond.reason).toBe("trial");
  });

  it("bloqueia no instante exato após 72 horas sem renovação", () => {
    const chatPaidAt = new Date(paidAt.getTime() + 2 * HOUR);
    const atExactEnd = describeChatAccess({
      analysisPaidAt: paidAt,
      extensionPaidAts: [chatPaidAt],
      paymentsOn: true,
      now: new Date(chatPaidAt.getTime() + CHAT_WINDOW_MS),
    });
    expect(atExactEnd.canSend).toBe(false);
    expect(atExactEnd.reason).toBe("expired");
    expect(atExactEnd.daysLeft).toBe(0);
  });

  it("suporta múltiplas renovações (+72h cada), tanto antes quanto depois de expirar", () => {
    // 1ª renovação após a janela inicial ter expirado (no dia 5 = +120h)
    const ext1 = new Date(paidAt.getTime() + 120 * HOUR);
    // 2ª renovação ainda dentro da 1ª extensão (+180h, antes de 120+72=192h) -> acumula sem perder horas!
    const ext2 = new Date(paidAt.getTime() + 180 * HOUR);

    // Mesmo se chegarem fora de ordem, o cálculo ordena por paidAt crescente
    const expires = computeChatWindowExpiresAt({
      analysisPaidAt: paidAt,
      extensionPaidAts: [ext2, ext1],
    });
    // ext1: max(72h, 120h) + 72h = 192h
    // ext2: max(192h, 180h) + 72h = 264h
    expect(expires?.getTime()).toBe(paidAt.getTime() + 264 * HOUR);

    const duringExt2 = describeChatAccess({
      analysisPaidAt: paidAt,
      extensionPaidAts: [ext1, ext2],
      paymentsOn: true,
      now: new Date(paidAt.getTime() + 250 * HOUR),
    });
    expect(duringExt2.canSend).toBe(true);
    expect(duringExt2.reason).toBe("trial");
    expect(duringExt2.extensionsCount).toBe(2);

    const afterExt2 = describeChatAccess({
      analysisPaidAt: paidAt,
      extensionPaidAts: [ext1, ext2],
      paymentsOn: true,
      now: new Date(paidAt.getTime() + 265 * HOUR),
    });
    expect(afterExt2.canSend).toBe(false);
    expect(afterExt2.reason).toBe("expired");
  });

  it("preserva direito adquirido de compras antigas REVIEW sem expiração", () => {
    const access = describeChatAccess({
      analysisPaidAt: paidAt,
      reviewPaid: true,
      paymentsOn: true,
      now: new Date(paidAt.getTime() + 30 * 24 * HOUR),
    });
    expect(access.canSend).toBe(true);
    expect(access.reason).toBe("paid");
    expect(access.expiresAt).toBeNull();
  });

  it("libera no modo beta quando PAYMENTS_ENABLED=false", () => {
    const access = describeChatAccess({
      analysisPaidAt: null,
      reviewPaid: false,
      paymentsOn: false,
    });
    expect(access.canSend).toBe(true);
    expect(access.reason).toBe("payments_off");
  });
});
