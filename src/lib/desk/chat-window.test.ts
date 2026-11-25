import { describe, expect, it } from "vitest";
import {
  DAY_MS,
  HOUR_MS,
  deriveClientConversationState,
  filterAndSortConsultantQueue,
  formatChatWindow,
  type ConsultantQueueItem,
} from "@/lib/desk/chat-window";

const BASE_NOW = new Date("2026-11-24T15:00:00.000Z"); // 12h em Brasília

function makeItem(overrides: Partial<ConsultantQueueItem>): ConsultantQueueItem {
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

describe("P2-2 — formatação da janela de 7 dias (formatChatWindow)", () => {
  it("formata > 24 h em dias arredondados para cima e alerta urgente <= 48 h", () => {
    const ends5d = new Date(BASE_NOW.getTime() + 4.3 * DAY_MS).toISOString();
    const normal = formatChatWindow(
      { canSend: true, reason: "trial", trialEndsAt: ends5d, daysLeft: 5 },
      { now: BASE_NOW },
    );
    expect(normal.showCounter).toBe(true);
    expect(normal.urgent).toBe(false);
    expect(normal.remainingLabel).toBe("Restam 5 dias");
    expect(normal.deadlineLabel).toContain("horário de Brasília");
    expect(normal.warningText).toBeNull();

    const ends36h = new Date(BASE_NOW.getTime() + 36 * HOUR_MS).toISOString();
    const urgent = formatChatWindow(
      { canSend: true, reason: "trial", trialEndsAt: ends36h, daysLeft: 2 },
      { now: BASE_NOW },
    );
    expect(urgent.showCounter).toBe(true);
    expect(urgent.urgent).toBe(true);
    expect(urgent.remainingLabel).toBe("Restam 2 dias");
    expect(urgent.warningText).toBe(
      "Seu acompanhamento incluso termina em breve.",
    );
  });

  it("formata 1 h <= remaining <= 24 h em horas e < 1 h como 'Menos de 1 hora'", () => {
    const ends6h = new Date(BASE_NOW.getTime() + 5.2 * HOUR_MS).toISOString();
    const hours = formatChatWindow(
      { canSend: true, reason: "trial", trialEndsAt: ends6h, daysLeft: 1 },
      { now: BASE_NOW },
    );
    expect(hours.urgent).toBe(true);
    expect(hours.remainingLabel).toBe("Restam 6 horas");

    const ends25m = new Date(BASE_NOW.getTime() + 25 * 60 * 1000).toISOString();
    const subHour = formatChatWindow(
      { canSend: true, reason: "trial", trialEndsAt: ends25m, daysLeft: 1 },
      { now: BASE_NOW },
    );
    expect(subHour.urgent).toBe(true);
    expect(subHour.remainingLabel).toBe("Menos de 1 hora");
  });

  it("trata janela expirada, consultoria paga ativa e pagamentos desativados", () => {
    const expired = formatChatWindow(
      {
        canSend: false,
        reason: "expired",
        trialEndsAt: new Date(BASE_NOW.getTime() - HOUR_MS).toISOString(),
        daysLeft: 0,
      },
      { now: BASE_NOW },
    );
    expect(expired.expired).toBe(true);
    expect(expired.remainingLabel).toBe("Prazo encerrado");

    const paid = formatChatWindow(
      { canSend: true, reason: "paid", trialEndsAt: null, daysLeft: 0 },
      { now: BASE_NOW },
    );
    expect(paid.showCounter).toBe(false);
    expect(paid.activePlanBadge).toBe("Consultoria individual ativa");

    const off = formatChatWindow(
      { canSend: true, reason: "payments_off", trialEndsAt: null, daysLeft: 0 },
      { now: BASE_NOW },
    );
    expect(off.showCounter).toBe(false);
    expect(off.activePlanBadge).toBeNull();
  });
});

describe("P2-2 — separação de pendência vs novidade e ordenação da fila", () => {
  it("mantém pendência e novidade como estados distintos para a cliente", () => {
    const messages = [
      { id: "m1", role: "user" as const, createdAt: "2026-11-24T10:00:00Z" },
      { id: "m2", role: "consultant" as const, createdAt: "2026-11-24T10:05:00Z" },
      { id: "m3", role: "user" as const, createdAt: "2026-11-24T10:10:00Z" },
      { id: "m4", role: "system" as const, createdAt: "2026-11-24T10:12:00Z" },
    ];

    // Ainda não leu m2, mas já mandou m3 (sistema não apaga pendência)
    const both = deriveClientConversationState(messages, null);
    expect(both.awaitingReply).toBe(true);
    expect(both.hasUnreadFromConsultant).toBe(true);
    expect(both.firstUnreadMessageId).toBe("m2");

    // Após ler m2, novidade some, mas pendência continua verdadeira
    const seenOnly = deriveClientConversationState(messages, "m2");
    expect(seenOnly.hasUnreadFromConsultant).toBe(false);
    expect(seenOnly.awaitingReply).toBe(true);
  });

  it("ordena 'A responder' com urgência <= 48 h primeiro, depois maior espera, mantendo expiradas pendentes e separando arquivadas", () => {
    const items: ConsultantQueueItem[] = [
      makeItem({
        id: "th_normal_old",
        endingSoon: false,
        waitingSince: "2026-11-22T09:00:00Z",
        hasUnreadFromClient: false, // lida pela consultora mas ainda pendente!
      }),
      makeItem({
        id: "th_urgent_20h",
        endingSoon: true,
        trialEndsAt: new Date(BASE_NOW.getTime() + 20 * HOUR_MS).toISOString(),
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
      "th_urgent_20h",
      "th_normal_old",
      "th_expired_pending",
    ]);

    const all = filterAndSortConsultantQueue(items, { filter: "all" });
    expect(all.some((i) => i.id === "th_archived")).toBe(false);
    expect(all[0]?.id).toBe("th_answered");

    const answered = filterAndSortConsultantQueue(items, { filter: "answered" });
    expect(answered.map((i) => i.id)).toEqual(["th_answered"]);

    const archived = filterAndSortConsultantQueue(items, { filter: "archived" });
    expect(archived.map((i) => i.id)).toEqual(["th_archived"]);
  });
});
