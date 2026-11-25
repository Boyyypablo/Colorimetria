import { NextResponse } from "next/server";
import { writeStaffAuditLog } from "@/lib/security/audit";
import {
  extractClientIp,
  verifySameOriginRequest,
} from "@/lib/security/csrf";
import {
  clearDeskSessionCookie,
  getDeskSession,
  revokeAllDeskSessionsForUser,
} from "@/lib/security/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 403 });
  }

  const session = await getDeskSession({ requireVerified: true, touch: false });
  if (!session) {
    return NextResponse.json({ error: "Não autenticada." }, { status: 401 });
  }

  const revokedCount = await revokeAllDeskSessionsForUser(session.user.id);
  await clearDeskSessionCookie();

  await writeStaffAuditLog({
    actorId: session.user.id,
    action: "LOGOUT_ALL",
    ip: extractClientIp(request),
    metadata: { revokedCount },
  });

  return NextResponse.json({ ok: true, revokedCount });
}
