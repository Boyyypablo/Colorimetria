import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  findUniqueUserMock,
  findUniqueAnalysisMock,
  findUniqueDeskMessageMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  findUniqueUserMock: vi.fn(),
  findUniqueAnalysisMock: vi.fn(),
  findUniqueDeskMessageMock: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  auth: authMock,
}));

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    user: {
      findUnique: findUniqueUserMock,
    },
    analysis: {
      findUnique: findUniqueAnalysisMock,
    },
    deskMessage: {
      findUnique: findUniqueDeskMessageMock,
    },
  },
}));

import {
  getFreshUserRole,
  requireAdminRole,
  requireStaffRole,
} from "@/lib/auth-helpers";
import { GET as getDeskAttachment } from "@/app/api/desk/attachments/[messageId]/[attachmentId]/route";

describe("P0-4 — controle de acesso rigoroso com checagem direta no banco", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("bloqueia conta USER com FORBIDDEN mesmo quando o JWT ainda simula CONSULTANT", async () => {
    authMock.mockResolvedValue({
      user: { id: "user_rebaixado", email: "cliente@demo.com", role: "CONSULTANT" },
    });
    findUniqueUserMock.mockResolvedValue({ role: "USER" });

    await expect(requireStaffRole()).rejects.toThrow("FORBIDDEN");
    expect(findUniqueUserMock).toHaveBeenCalledWith({
      where: { id: "user_rebaixado" },
      select: { role: true },
    });
  });

  it("libera conta CONSULTANT confirmada no banco em requireStaffRole", async () => {
    authMock.mockResolvedValue({
      user: { id: "cons_1", email: "consultora@glowing.com", role: "CONSULTANT" },
    });
    findUniqueUserMock.mockResolvedValue({ role: "CONSULTANT" });

    const result = await requireStaffRole();
    expect(result.role).toBe("CONSULTANT");
  });

  it("libera conta ADMIN confirmada no banco em requireStaffRole e requireAdminRole, mas bloqueia CONSULTANT em requireAdminRole", async () => {
    authMock.mockResolvedValue({
      user: { id: "admin_1", email: "admin@glowing.com", role: "ADMIN" },
    });
    findUniqueUserMock.mockResolvedValue({ role: "ADMIN" });

    const staff = await requireStaffRole();
    expect(staff.role).toBe("ADMIN");

    const admin = await requireAdminRole();
    expect(admin.role).toBe("ADMIN");

    authMock.mockResolvedValue({
      user: { id: "cons_2", email: "cons@glowing.com", role: "ADMIN" },
    });
    findUniqueUserMock.mockResolvedValue({ role: "CONSULTANT" });
    await expect(requireAdminRole()).rejects.toThrow("FORBIDDEN");
  });

  it("retorna null em getFreshUserRole quando o usuário não existe no banco", async () => {
    findUniqueUserMock.mockResolvedValue(null);
    expect(await getFreshUserRole("inexistente")).toBeNull();
  });

  it("bloqueia acesso a anexo de conversa de outra cliente e a notas internas com 403 (DESK-PRO-1)", async () => {
    authMock.mockResolvedValue({
      user: { id: "user_intruso", email: "outra@demo.com", role: "USER" },
    });
    findUniqueUserMock.mockResolvedValue({ role: "USER" });
    findUniqueDeskMessageMock.mockResolvedValue({
      id: "msg_1",
      role: "CONSULTANT",
      attachments: [
        {
          id: "att_1",
          storagePath: "user_dona/foto.jpg",
          name: "ref.jpg",
          mime: "image/jpeg",
          size: 500,
        },
      ],
      thread: { analysisId: "an_dona" },
    });
    findUniqueAnalysisMock.mockResolvedValue({ userId: "user_dona" });

    const forbiddenRes = await getDeskAttachment(
      new Request("http://localhost/api/desk/attachments/msg_1/att_1"),
      { params: Promise.resolve({ messageId: "msg_1", attachmentId: "att_1" }) },
    );
    expect(forbiddenRes.status).toBe(403);

    // Mesmo sendo dona, não pode acessar registro SYSTEM
    authMock.mockResolvedValue({
      user: { id: "user_dona", email: "dona@demo.com", role: "USER" },
    });
    findUniqueDeskMessageMock.mockResolvedValue({
      id: "msg_sys",
      role: "SYSTEM",
      attachments: { __internal: "note" },
      thread: { analysisId: "an_dona" },
    });

    const sysRes = await getDeskAttachment(
      new Request("http://localhost/api/desk/attachments/msg_sys/att_1"),
      { params: Promise.resolve({ messageId: "msg_sys", attachmentId: "att_1" }) },
    );
    expect(sysRes.status).toBe(403);
  });
});
