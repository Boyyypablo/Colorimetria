import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authMock,
  findUniqueUserMock,
  findManyAnalysisMock,
  findUniqueAnalysisMock,
  findUniqueDeskMessageMock,
} = vi.hoisted(() => ({
  authMock: vi.fn(),
  findUniqueUserMock: vi.fn(),
  findManyAnalysisMock: vi.fn(),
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
      findMany: findManyAnalysisMock,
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
import { GET as getConsultantReviews, POST as postConsultantReviews } from "@/app/api/consultant/reviews/route";
import { GET as getConsultantConversations } from "@/app/api/consultant/conversations/route";
import {
  GET as getConversationDetail,
  POST as postConversationReply,
  PATCH as patchConversation,
} from "@/app/api/consultant/conversations/[threadId]/route";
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

  it("bloqueia GET e POST de /api/consultant/reviews com 403 para conta USER (mesmo com JWT desatualizado)", async () => {
    authMock.mockResolvedValue({
      user: { id: "user_1", email: "cliente@demo.com", role: "CONSULTANT" },
    });
    findUniqueUserMock.mockResolvedValue({ role: "USER" });

    const getRes = await getConsultantReviews();
    expect(getRes.status).toBe(403);
    expect(findManyAnalysisMock).not.toHaveBeenCalled();

    const postRes = await postConsultantReviews(
      new Request("http://localhost/api/consultant/reviews", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          analysisId: "an_1",
          overrideSeasonId: "soft_summer",
          approved: true,
        }),
      }),
    );
    expect(postRes.status).toBe(403);
  });

  it("retorna 401 em /api/consultant/reviews quando não autenticado", async () => {
    authMock.mockResolvedValue(null);

    const res = await getConsultantReviews();
    expect(res.status).toBe(401);
    expect(findUniqueUserMock).not.toHaveBeenCalled();
  });

  it("libera conta CONSULTANT confirmada no banco em requireStaffRole e GET /api/consultant/reviews", async () => {
    authMock.mockResolvedValue({
      user: { id: "cons_1", email: "consultora@glowing.com", role: "CONSULTANT" },
    });
    findUniqueUserMock.mockResolvedValue({ role: "CONSULTANT" });
    findManyAnalysisMock.mockResolvedValue([]);

    const result = await requireStaffRole();
    expect(result.role).toBe("CONSULTANT");

    const res = await getConsultantReviews();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ queue: [] });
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

  it("bloqueia conta USER com 403 nas novas rotas /api/consultant/conversations (P2-2 + P0-4)", async () => {
    authMock.mockResolvedValue({
      user: { id: "user_cliente", email: "cliente@demo.com", role: "CONSULTANT" },
    });
    findUniqueUserMock.mockResolvedValue({ role: "USER" });

    const listRes = await getConsultantConversations();
    expect(listRes.status).toBe(403);

    const ctx = { params: Promise.resolve({ threadId: "th_1" }) };
    const detailRes = await getConversationDetail(
      new Request("http://localhost/api/consultant/conversations/th_1"),
      ctx,
    );
    expect(detailRes.status).toBe(403);

    const replyRes = await postConversationReply(
      new Request("http://localhost/api/consultant/conversations/th_1", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body: "Tentativa indevida" }),
      }),
      ctx,
    );
    expect(replyRes.status).toBe(403);

    const patchRes = await patchConversation(
      new Request("http://localhost/api/consultant/conversations/th_1", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "mark_read" }),
      }),
      ctx,
    );
    expect(patchRes.status).toBe(403);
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
