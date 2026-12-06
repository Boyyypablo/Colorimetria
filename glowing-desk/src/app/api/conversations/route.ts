import { NextResponse } from "next/server";
import type { ConsultantQueueFilter } from "@/lib/desk/chat-window";
import { listConsultantConversations } from "@/lib/desk/consultant-inbox";
import { getDeskSession } from "@/lib/security/session";

export const runtime = "nodejs";

const FILTERS: ReadonlySet<ConsultantQueueFilter> = new Set([
  "pending",
  "all",
  "answered",
  "archived",
]);

export async function GET(request: Request) {
  const session = await getDeskSession({ requireVerified: true });
  if (!session) {
    return NextResponse.json(
      { error: "Faça login com 2FA para continuar." },
      { status: 401 },
    );
  }

  const url = new URL(request.url);
  const rawFilter = url.searchParams.get("filter") as ConsultantQueueFilter | null;
  const filter = rawFilter && FILTERS.has(rawFilter) ? rawFilter : "pending";

  const data = await listConsultantConversations({
    filter,
    q: url.searchParams.get("q") || undefined,
    tag: url.searchParams.get("tag") || undefined,
    cursor: url.searchParams.get("cursor") || undefined,
    mineOrUnassigned: url.searchParams.get("mine") === "1",
    consultantId: session.user.id,
  });
  return NextResponse.json(data);
}
