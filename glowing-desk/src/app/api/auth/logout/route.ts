import { NextResponse } from "next/server";
import { writeStaffAuditLog } from "@/lib/security/audit";
import {
  extractClientIp,
  verifySameOriginRequest,
} from "@/lib/security/csrf";
import {
  clearDeskSessionCookie,
  getDeskSession,
  revokeDeskSession,
} from "@/lib/security/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 403 });
  }

  const session = await getDeskSession({ requireVerified: false, touch: false });
  if (session) {
    await revokeDeskSession(session.id);
    await writeStaffAuditLog({
      actorId: session.user.id,
      action: "LOGOUT",
      targetId: session.id,
      ip: extractClientIp(request),
    });
  }
  await clearDeskSessionCookie();
  return NextResponse.json({ ok: true });
}
