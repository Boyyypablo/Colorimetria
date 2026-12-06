import { NextResponse } from "next/server";
import { z } from "zod";
import {
  QUICK_REPLY_BODY_MAX,
  QUICK_REPLY_TITLE_MAX,
  canEditQuickReply,
} from "@/lib/desk/quick-replies";
import {
  deleteQuickReply,
  findQuickReply,
  updateQuickReply,
} from "@/lib/desk/quick-replies-store";
import { guardDeskRequest } from "@/lib/security/api-guard";
import { writeStaffAuditLog } from "@/lib/security/audit";
import { extractClientIp } from "@/lib/security/csrf";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

const patchSchema = z
  .object({
    title: z.string().trim().min(2).max(QUICK_REPLY_TITLE_MAX).optional(),
    body: z.string().trim().min(2).max(QUICK_REPLY_BODY_MAX).optional(),
    sortOrder: z.number().int().min(0).max(100_000).optional(),
  })
  .refine((v) => Object.keys(v).length > 0);

async function loadEditable(request: Request, id: string) {
  const guard = await guardDeskRequest(request);
  if (!guard.ok) return { error: guard.response } as const;
  const record = await findQuickReply(id);
  if (!record) {
    return {
      error: NextResponse.json(
        { error: "Resposta rápida não encontrada." },
        { status: 404 },
      ),
    } as const;
  }
  if (!canEditQuickReply(record, guard.session.user)) {
    return {
      error: NextResponse.json(
        { error: "Você não pode editar esta resposta rápida." },
        { status: 403 },
      ),
    } as const;
  }
  return { session: guard.session, record } as const;
}

export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  const loaded = await loadEditable(request, id);
  if ("error" in loaded) return loaded.error;

  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Informe um título e um texto válidos." },
      { status: 400 },
    );
  }

  const item = await updateQuickReply(id, parsed.data);
  await writeStaffAuditLog({
    actorId: loaded.session.user.id,
    action: "QUICK_REPLY_UPDATED",
    targetId: id,
    ip: extractClientIp(request),
  });
  return NextResponse.json({ item });
}

export async function DELETE(request: Request, { params }: Params) {
  const { id } = await params;
  const loaded = await loadEditable(request, id);
  if ("error" in loaded) return loaded.error;

  await deleteQuickReply(id);
  await writeStaffAuditLog({
    actorId: loaded.session.user.id,
    action: "QUICK_REPLY_DELETED",
    targetId: id,
    ip: extractClientIp(request),
    metadata: { title: loaded.record.title },
  });
  return NextResponse.json({ ok: true });
}
