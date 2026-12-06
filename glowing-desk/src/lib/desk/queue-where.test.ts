import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));

const { buildQueueWhere } = await import("@/lib/desk/consultant-inbox");

describe("buildQueueWhere", () => {
  it("a responder = aguardando e não arquivada", () => {
    expect(buildQueueWhere({ filter: "pending" })).toEqual({
      AND: [{ archivedAt: null }, { status: "WAITING" }],
    });
  });

  it("respondidas exclui WAITING; todas só exclui arquivadas", () => {
    expect(buildQueueWhere({ filter: "answered" })).toEqual({
      AND: [{ archivedAt: null }, { status: { not: "WAITING" } }],
    });
    expect(buildQueueWhere({ filter: "all" })).toEqual({
      AND: [{ archivedAt: null }],
    });
  });

  it("arquivadas ignora o status", () => {
    expect(buildQueueWhere({ filter: "archived" })).toEqual({
      AND: [{ archivedAt: { not: null } }],
    });
  });

  it("'minhas' inclui as sem responsável e as da consultora", () => {
    expect(
      buildQueueWhere({ filter: "pending", mineOrUnassigned: true, consultantId: "c1" }),
    ).toEqual({
      AND: [
        { archivedAt: null },
        { status: "WAITING" },
        { OR: [{ assignedConsultantId: null }, { assignedConsultantId: "c1" }] },
      ],
    });
  });

  it("'minhas' sem id da consultora não filtra (nunca vira 'ninguém')", () => {
    expect(buildQueueWhere({ filter: "pending", mineOrUnassigned: true })).toEqual({
      AND: [{ archivedAt: null }, { status: "WAITING" }],
    });
  });
});
