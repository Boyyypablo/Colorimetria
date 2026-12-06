import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

const { isAdminRole } = await import("@/lib/security/session");
const { canEditQuickReply } = await import("@/lib/desk/quick-replies");

describe("papéis da equipe", () => {
  it("só ADMIN é administradora", () => {
    expect(isAdminRole("ADMIN")).toBe(true);
    expect(isAdminRole("CONSULTANT")).toBe(false);
    expect(isAdminRole("CLIENT" as never)).toBe(false);
    expect(isAdminRole(null)).toBe(false);
    expect(isAdminRole(undefined)).toBe(false);
  });

  it("respostas da equipe: só ADMIN edita", () => {
    const team = { id: "q", title: "t", body: "b", ownerId: null, sortOrder: 0 };
    expect(canEditQuickReply(team, { id: "c1", role: "CONSULTANT" })).toBe(false);
    expect(canEditQuickReply(team, { id: "a1", role: "ADMIN" })).toBe(true);
  });
});
