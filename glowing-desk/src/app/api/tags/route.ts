import { NextResponse } from "next/server";
import { listKnownTags } from "@/lib/desk/client-dossier";
import { guardDeskRequest } from "@/lib/security/api-guard";

export const runtime = "nodejs";

/** Etiquetas já usadas pela equipe (filtro da fila e sugestões no dossiê). */
export async function GET(request: Request) {
  const guard = await guardDeskRequest(request);
  if (!guard.ok) return guard.response;
  return NextResponse.json({ tags: await listKnownTags() });
}
