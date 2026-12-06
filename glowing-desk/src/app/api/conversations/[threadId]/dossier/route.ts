import { NextResponse } from "next/server";
import { getClientDossier } from "@/lib/desk/client-dossier";
import { getDeskSession } from "@/lib/security/session";

export const runtime = "nodejs";

type Params = { params: Promise<{ threadId: string }> };

/** Dossiê da cliente (separado do polling da conversa para mantê-lo leve). */
export async function GET(_request: Request, { params }: Params) {
  const session = await getDeskSession({ requireVerified: true });
  if (!session) {
    return NextResponse.json(
      { error: "Faça login com 2FA para continuar." },
      { status: 401 },
    );
  }

  const { threadId } = await params;
  const dossier = await getClientDossier(threadId);
  if (!dossier) {
    return NextResponse.json(
      { error: "Conversa não encontrada." },
      { status: 404 },
    );
  }
  return NextResponse.json({ dossier });
}
