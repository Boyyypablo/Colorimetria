import { NextResponse } from "next/server";
import { z } from "zod";
import {
  addClientTag,
  isClientUser,
  normalizeTagLabel,
  removeClientTag,
} from "@/lib/desk/client-dossier";
import { guardDeskRequest } from "@/lib/security/api-guard";
import { writeStaffAuditLog } from "@/lib/security/audit";
import { extractClientIp } from "@/lib/security/csrf";

export const runtime = "nodejs";

type Params = { params: Promise<{ clientId: string }> };

const bodySchema = z.object({ label: z.string().min(1).max(64) });

async function parseLabel(request: Request): Promise<string | null> {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  return parsed.success ? normalizeTagLabel(parsed.data.label) : null;
}

export async function POST(request: Request, { params }: Params) {
  const guard = await guardDeskRequest(request);
  if (!guard.ok) return guard.response;
  const { clientId } = await params;
  if (!(await isClientUser(clientId))) {
    return NextResponse.json({ error: "Cliente não encontrada." }, { status: 404 });
  }
  const label = await parseLabel(request);
  if (!label) {
    return NextResponse.json(
      { error: "A etiqueta precisa ter de 2 a 32 caracteres." },
      { status: 400 },
    );
  }

  const tags = await addClientTag({
    clientId,
    label,
    createdById: guard.session.user.id,
  });
  await writeStaffAuditLog({
    actorId: guard.session.user.id,
    action: "CLIENT_TAG_ADDED",
    targetId: clientId,
    ip: extractClientIp(request),
    metadata: { label },
  });
  return NextResponse.json({ tags });
}

export async function DELETE(request: Request, { params }: Params) {
  const guard = await guardDeskRequest(request);
  if (!guard.ok) return guard.response;
  const { clientId } = await params;
  const label = await parseLabel(request);
  if (!label) {
    return NextResponse.json({ error: "Etiqueta inválida." }, { status: 400 });
  }

  const tags = await removeClientTag({ clientId, label });
  await writeStaffAuditLog({
    actorId: guard.session.user.id,
    action: "CLIENT_TAG_REMOVED",
    targetId: clientId,
    ip: extractClientIp(request),
    metadata: { label },
  });
  return NextResponse.json({ tags });
}
