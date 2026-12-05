import { describe, expect, it } from "vitest";
import {
  CHAT_WINDOW_MS,
  computeChatWindowExpiresAt,
  describeChatAccess,
} from "@/lib/desk/chat-access";
import { DAY_MS, HOUR_MS, formatDeskAccessChip } from "@/lib/desk/chat-window";

const BASE = new Date("2026-11-24T12:00:00.000Z");

describe("glowing-desk chat window 72h & status chips", () => {
  it("calcula 72h iniciais e múltiplas renovações determinísticas", () => {
    const ext1 = new Date(BASE.getTime() + 90 * HOUR_MS);
    const ext2 = new Date(BASE.getTime() + 150 * HOUR_MS);
    const exp = computeChatWindowExpiresAt({
      analysisPaidAt: BASE,
      extensionPaidAts: [ext1, ext2],
    });
    expect(exp?.getTime()).toBe(BASE.getTime() + (90 + 72 + 72) * HOUR_MS);

    const active = describeChatAccess({
      analysisPaidAt: BASE,
      extensionPaidAts: [ext1, ext2],
      paymentsOn: true,
      now: new Date(BASE.getTime() + 200 * HOUR_MS),
    });
    expect(active.canSend).toBe(true);
    expect(active.reason).toBe("trial");
    expect(active.expiresAt).toBe(exp?.toISOString());
  });

  it("bloqueia após pagar só a análise (chat_unpaid), expira após 72h do chat pago e gera chips corretos", () => {
    const chatUnpaid = describeChatAccess({
      analysisPaidAt: BASE,
      extensionPaidAts: [],
      paymentsOn: true,
      now: new Date(BASE.getTime() + HOUR_MS),
    });
    expect(chatUnpaid.canSend).toBe(false);
    expect(chatUnpaid.reason).toBe("chat_unpaid");

    const unpaidChip = formatDeskAccessChip(
      {
        accessReason: "chat_unpaid",
        trialEndsAt: null,
      },
      { now: BASE, locale: "pt" },
    );
    expect(unpaidChip.tone).toBe("expired");
    expect(unpaidChip.fullLabel).toBe("Chat ainda não liberado");

    const expired = describeChatAccess({
      analysisPaidAt: BASE,
      extensionPaidAts: [BASE],
      paymentsOn: true,
      now: new Date(BASE.getTime() + CHAT_WINDOW_MS + 1000),
    });
    expect(expired.canSend).toBe(false);
    expect(expired.reason).toBe("expired");

    const activeChip = formatDeskAccessChip(
      {
        accessReason: "trial",
        trialEndsAt: new Date(BASE.getTime() + 2 * DAY_MS + 14 * HOUR_MS).toISOString(),
      },
      { now: BASE, locale: "pt" },
    );
    expect(activeChip.tone).toBe("active");
    expect(activeChip.fullLabel).toBe("Chat ativo · 2d 14h");

    const expiredChip = formatDeskAccessChip(
      {
        accessReason: "expired",
        trialEndsAt: expired.trialEndsAt,
      },
      { now: new Date(BASE.getTime() + CHAT_WINDOW_MS + 1000), locale: "pt" },
    );
    expect(expiredChip.tone).toBe("expired");
    expect(expiredChip.fullLabel).toBe("Chat encerrado · Aguardando renovação");
  });
});
