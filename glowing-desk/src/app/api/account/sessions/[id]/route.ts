import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { guardDeskRequest } from "@/lib/security/api-guard";
import { writeStaffAuditLog } from "@/lib/security/audit";
import { extractClientIp } from "@/lib/security/csrf";
import { clearDeskSessionCookie } from "@/lib/security/session";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

/** Encerra UMA sessão da própria pessoa (outro aparelho, ou esta). */
export async function DELETE(request: Request, { params }: Params) {
  const guard = await guardDeskRequest(request);
  if (!guard.ok) return guard.response;
  const { id } = await params;

  const res = await prisma.deskSession.updateMany({
    where: { id, userId: guard.session.user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (res.count === 0) {
    return NextResponse.json({ error: "Sessão não encontrada." }, { status: 404 });
  }

  await writeStaffAuditLog({
    actorId: guard.session.user.id,
    action: "SESSION_REVOKED",
    targetId: id,
    ip: extractClientIp(request),
  });

  const isCurrent = id === guard.session.id;
  if (isCurrent) await clearDeskSessionCookie();
  return NextResponse.json({ ok: true, loggedOut: isCurrent });
}
