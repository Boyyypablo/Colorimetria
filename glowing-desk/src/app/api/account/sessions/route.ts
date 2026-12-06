import { NextResponse } from "next/server";
import { guardDeskRequest } from "@/lib/security/api-guard";
import { listActiveDeskSessions } from "@/lib/security/session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const guard = await guardDeskRequest(request);
  if (!guard.ok) return guard.response;
  const sessions = await listActiveDeskSessions(guard.session.user.id);
  return NextResponse.json({
    currentSessionId: guard.session.id,
    sessions: sessions.map((s) => ({
      id: s.id,
      userAgent: s.userAgent,
      createdAt: s.createdAt.toISOString(),
      lastSeenAt: s.lastSeenAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
    })),
  });
}
