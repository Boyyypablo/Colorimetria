import { describe, expect, it } from "vitest";
import {
  DAY_MS,
  HOUR_MS,
  MINUTE_MS,
  deriveClientConversationState,
  filterAndSortConsultantQueue,
  formatChatWindow,
  formatDeskAccessChip,
  type ConsultantQueueItem,
} from "@/lib/desk/chat-window";

const BASE_NOW = new Date("2026-11-24T15:00:00.000Z"); // 12h em Brasília

function makeItem(
  overrides: Partial<ConsultantQueueItem>,
): ConsultantQueueItem {
  return {
    id: "th_1",
    analysisId: "an_1",
    clientName: "Ana Paula",
    seasonName: "Outono Verdadeiro",
    status: "WAITING",
    hasPendingReply: true,
    hasUnreadFromClient: false,
    unreadForConsultant: 0,
    endingSoon: false,
    trialEndsAt: null,
    accessReason: "trial",
    waitingSince: "2026-11-24T10:00:00.000Z",
    lastMessageAt: "2026-11-24T10:00:00.000Z",
    lastClientMessageId: null,
    lastMessagePreview: "Olá, tenho uma dúvida.",
    assignedConsultantId: null,
    assignedConsultantName: null,
    archivedAt: null,
    ...overrides,
  };
}

describe("Janela de 72h (formatChatWindow + formatDeskAccessChip)", () => {
  it("formata dias e horas completas e ativa alerta final somente em <= 12h", () => {
    const ends2d14h = new Date(
      BASE_NOW.getTime() + 2 * DAY_MS + 14 * HOUR_MS + 10 * MINUTE_MS,
    ).toISOString();
    const normal = formatChatWindow(
      { canSend: true, reason: "trial", trialEndsAt: ends2d14h, daysLeft: 3 },
      { now: BASE_NOW, locale: "pt" },
    );
    expect(normal.showCounter).toBe(true);
    expect(normal.urgent).toBe(false);
    expect(normal.remainingLabel).toBe("Restam 2d 14h");
    expect(normal.deadlineLabel).toContain("horário de Brasília");
    expect(normal.warningText).toBeNull();

    // 12h + 1s ainda NÃO é urgente
    const ends12h1s = new Date(
      BASE_NOW.getTime() + 12 * HOUR_MS + 1000,
    ).toISOString();
    const justOver12h = formatChatWindow(
      { canSend: true, reason: "trial", trialEndsAt: ends12h1s, daysLeft: 1 },
      { now: BASE_NOW, locale: "pt" },
    );
    expect(justOver12h.urgent).toBe(false);
    expect(justOver12h.remainingLabel).toBe("Restam 12h");

    // Exatamente 12h ativa aviso final suave
    const endsExact12h = new Date(
      BASE_NOW.getTime() + 12 * HOUR_MS,
    ).toISOString();
    const urgent = formatChatWindow(
      {
        canSend: true,
        reason: "trial",
        trialEndsAt: endsExact12h,
        daysLeft: 1,
      },
      { now: BASE_NOW, locale: "pt" },
    );
    expect(urgent.urgent).toBe(true);
    expect(urgent.remainingLabel).toBe("Restam 12h");
    expect(urgent.warningText).toBe(
      "Ainda dá tempo de conversar com sua consultora.",
    );
  });

  it("formata minutos abaixo de 1h, último minuto e versão EN-US", () => {
    const ends25m = new Date(
      BASE_NOW.getTime() + 25 * MINUTE_MS + 30_000,
    ).toISOString();
    const minsPt = formatChatWindow(
      { canSend: true, reason: "trial", trialEndsAt: ends25m, daysLeft: 1 },
      { now: BASE_NOW, locale: "pt" },
    );
    expect(minsPt.urgent).toBe(true);
    expect(minsPt.remainingLabel).toBe("Restam 25 min");

    const ends40s = new Date(BASE_NOW.getTime() + 40_000).toISOString();
    const lastMinPt = formatChatWindow(
      { canSend: true, reason: "trial", trialEndsAt: ends40s, daysLeft: 1 },
      { now: BASE_NOW, locale: "pt" },
    );
    expect(lastMinPt.remainingLabel).toBe("Menos de 1 min");

    const lastMinEn = formatChatWindow(
      { canSend: true, reason: "trial", trialEndsAt: ends40s, daysLeft: 1 },
      { now: BASE_NOW, locale: "en" },
    );
    expect(lastMinEn.remainingLabel).toBe("Less than 1 min");
    expect(lastMinEn.warningText).toBe(
      "There’s still time to chat with your consultant.",
    );
  });

  it("trata janela expirada, acesso legado ativo e pagamentos desativados", () => {
    const expiredPt = formatChatWindow(
      {
        canSend: false,
        reason: "expired",
        trialEndsAt: new Date(BASE_NOW.getTime() - HOUR_MS).toISOString(),
        daysLeft: 0,
      },
      { now: BASE_NOW, locale: "pt" },
    );
    expect(expiredPt.expired).toBe(true);
    expect(expiredPt.remainingLabel).toBe("Prazo encerrado");

    const expiredEn = formatChatWindow(
      {
        canSend: false,
        reason: "expired",
        trialEndsAt: new Date(BASE_NOW.getTime() - HOUR_MS).toISOString(),
        daysLeft: 0,
      },
      { now: BASE_NOW, locale: "en" },
    );
    expect(expiredEn.expired).toBe(true);
    expect(expiredEn.remainingLabel).toBe("Window closed");

    const paidPt = formatChatWindow(
      { canSend: true, reason: "paid", trialEndsAt: null, daysLeft: 0 },
      { now: BASE_NOW, locale: "pt" },
    );
    expect(paidPt.showCounter).toBe(false);
    expect(paidPt.activePlanBadge).toBe("Chat ativo");

    const paidEn = formatChatWindow(
      { canSend: true, reason: "paid", trialEndsAt: null, daysLeft: 0 },
      { now: BASE_NOW, locale: "en" },
    );
    expect(paidEn.activePlanBadge).toBe("Chat open");

    const off = formatChatWindow(
      { canSend: true, reason: "payments_off", trialEndsAt: null, daysLeft: 0 },
      { now: BASE_NOW },
    );
    expect(off.showCounter).toBe(false);
    expect(off.activePlanBadge).toBeNull();
  });

  it("formata o chip da fila e do dossiê no glowing-desk conforme spec UX", () => {
    const activeChip = formatDeskAccessChip(
      {
        accessReason: "trial",
        trialEndsAt: new Date(
          BASE_NOW.getTime() + 2 * DAY_MS + 14 * HOUR_MS,
        ).toISOString(),
      },
      { now: BASE_NOW, locale: "pt" },
    );
    expect(activeChip.tone).toBe("active");
    expect(activeChip.fullLabel).toBe("Chat ativo · 2d 14h");
    expect(activeChip.compactLabel).toBe("2d 14h");

    const urgentChip = formatDeskAccessChip(
      {
        accessReason: "trial",
        trialEndsAt: new Date(BASE_NOW.getTime() + 12 * HOUR_MS).toISOString(),
      },
      { now: BASE_NOW, locale: "pt" },
    );
    expect(urgentChip.tone).toBe("urgent");
    expect(urgentChip.fullLabel).toBe("Chat ativo · 12h");

    const expiredChip = formatDeskAccessChip(
      {
        accessReason: "expired",
        trialEndsAt: new Date(BASE_NOW.getTime() - HOUR_MS).toISOString(),
      },
      { now: BASE_NOW, locale: "pt" },
    );
    expect(expiredChip.tone).toBe("expired");
    expect(expiredChip.fullLabel).toBe("Chat encerrado · Aguardando renovação");
    expect(expiredChip.compactLabel).toBe("Chat encerrado");

    const chatUnpaidChip = formatDeskAccessChip(
      {
        accessReason: "chat_unpaid",
        trialEndsAt: null,
      },
      { now: BASE_NOW, locale: "pt" },
    );
    expect(chatUnpaidChip.tone).toBe("expired");
    expect(chatUnpaidChip.fullLabel).toBe("Chat ainda não liberado");
    expect(chatUnpaidChip.compactLabel).toBe("Não liberado");
  });
});

describe("Separação de pendência vs novidade e ordenação da fila", () => {
  it("mantém pendência e novidade como estados distintos para a cliente", () => {
    const messages = [
      { id: "m1", role: "user" as const, createdAt: "2026-11-24T10:00:00Z" },
      {
        id: "m2",
        role: "consultant" as const,
        createdAt: "2026-11-24T10:05:00Z",
      },
      { id: "m3", role: "user" as const, createdAt: "2026-11-24T10:10:00Z" },
      { id: "m4", role: "system" as const, createdAt: "2026-11-24T10:12:00Z" },
    ];

    const both = deriveClientConversationState(messages, null);
    expect(both.awaitingReply).toBe(true);
    expect(both.hasUnreadFromConsultant).toBe(true);
    expect(both.firstUnreadMessageId).toBe("m2");

    const seenOnly = deriveClientConversationState(messages, "m2");
    expect(seenOnly.hasUnreadFromConsultant).toBe(false);
    expect(seenOnly.awaitingReply).toBe(true);
  });

  it("ordena 'A responder' com urgência primeiro, depois maior espera, mantendo expiradas pendentes e separando arquivadas", () => {
    const items: ConsultantQueueItem[] = [
      makeItem({
        id: "th_normal_old",
        endingSoon: false,
        waitingSince: "2026-11-22T09:00:00Z",
        hasUnreadFromClient: false,
      }),
      makeItem({
        id: "th_urgent_10h",
        endingSoon: true,
        trialEndsAt: new Date(BASE_NOW.getTime() + 10 * HOUR_MS).toISOString(),
        waitingSince: "2026-11-24T12:00:00Z",
      }),
      makeItem({
        id: "th_urgent_5h",
        endingSoon: true,
        trialEndsAt: new Date(BASE_NOW.getTime() + 5 * HOUR_MS).toISOString(),
        waitingSince: "2026-11-24T13:00:00Z",
      }),
      makeItem({
        id: "th_expired_pending",
        endingSoon: false,
        accessReason: "expired",
        waitingSince: "2026-11-23T08:00:00Z",
      }),
      makeItem({
        id: "th_answered",
        status: "OPEN",
        hasPendingReply: false,
        lastMessageAt: "2026-11-24T14:30:00Z",
      }),
      makeItem({
        id: "th_archived",
        archivedAt: "2026-11-24T14:00:00Z",
        hasPendingReply: true,
      }),
    ];

    const pending = filterAndSortConsultantQueue(items, { filter: "pending" });
    expect(pending.map((i) => i.id)).toEqual([
      "th_urgent_5h",
      "th_urgent_10h",
      "th_normal_old",
      "th_expired_pending",
    ]);

    const all = filterAndSortConsultantQueue(items, { filter: "all" });
    expect(all.some((i) => i.id === "th_archived")).toBe(false);
    expect(all[0]?.id).toBe("th_answered");

    const answered = filterAndSortConsultantQueue(items, {
      filter: "answered",
    });
    expect(answered.map((i) => i.id)).toEqual(["th_answered"]);

    const archived = filterAndSortConsultantQueue(items, {
      filter: "archived",
    });
    expect(archived.map((i) => i.id)).toEqual(["th_archived"]);
  });
});
