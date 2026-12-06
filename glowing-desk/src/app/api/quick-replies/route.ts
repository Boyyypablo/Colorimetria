import { NextResponse } from "next/server";
import { z } from "zod";
import {
  QUICK_REPLY_BODY_MAX,
  QUICK_REPLY_TITLE_MAX,
} from "@/lib/desk/quick-replies";
import {
  createQuickReply,
  listQuickRepliesFor,
} from "@/lib/desk/quick-replies-store";
import { guardDeskRequest } from "@/lib/security/api-guard";
import { writeStaffAuditLog } from "@/lib/security/audit";
import { extractClientIp } from "@/lib/security/csrf";
import { isAdminRole } from "@/lib/security/session";

export const runtime = "nodejs";

const createSchema = z.object({
  title: z.string().trim().min(2).max(QUICK_REPLY_TITLE_MAX),
  body: z.string().trim().min(2).max(QUICK_REPLY_BODY_MAX),
  /** true = resposta da equipe (só ADMIN). */
  shared: z.boolean().optional(),
});

export async function GET(request: Request) {
  const guard = await guardDeskRequest(request);
  if (!guard.ok) return guard.response;
  const items = await listQuickRepliesFor(guard.session.user.id);
  return NextResponse.json({
    items,
    canEditShared: isAdminRole(guard.session.user.role),
  });
}

export async function POST(request: Request) {
  const guard = await guardDeskRequest(request);
  if (!guard.ok) return guard.response;
  const { session } = guard;

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Informe um título e um texto válidos." },
      { status: 400 },
    );
  }
  if (parsed.data.shared && !isAdminRole(session.user.role)) {
    return NextResponse.json(
      { error: "Somente administradoras criam respostas da equipe." },
      { status: 403 },
    );
  }

  const item = await createQuickReply({
    title: parsed.data.title,
    body: parsed.data.body,
    ownerId: parsed.data.shared ? null : session.user.id,
  });
  await writeStaffAuditLog({
    actorId: session.user.id,
    action: "QUICK_REPLY_CREATED",
    targetId: item.id,
    ip: extractClientIp(request),
    metadata: { shared: item.ownerId === null },
  });
  return NextResponse.json({ item }, { status: 201 });
}
