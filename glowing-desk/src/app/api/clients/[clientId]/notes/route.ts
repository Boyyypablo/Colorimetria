import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createClientNote,
  isClientUser,
  listClientNotes,
} from "@/lib/desk/client-dossier";
import { checkPersonalContact } from "@/lib/desk/pii-filter";
import { guardDeskRequest } from "@/lib/security/api-guard";
import { writeStaffAuditLog } from "@/lib/security/audit";
import { extractClientIp } from "@/lib/security/csrf";

export const runtime = "nodejs";

type Params = { params: Promise<{ clientId: string }> };

const CLIENT_NOTE_MAX = 1000;

const createSchema = z.object({
  body: z.string().trim().min(1).max(CLIENT_NOTE_MAX),
  pinned: z.boolean().optional(),
});

export async function GET(request: Request, { params }: Params) {
  const guard = await guardDeskRequest(request);
  if (!guard.ok) return guard.response;
  const { clientId } = await params;
  if (!(await isClientUser(clientId))) {
    return NextResponse.json({ error: "Cliente não encontrada." }, { status: 404 });
  }
  return NextResponse.json({ notes: await listClientNotes(clientId) });
}

export async function POST(request: Request, { params }: Params) {
  const guard = await guardDeskRequest(request);
  if (!guard.ok) return guard.response;
  const { clientId } = await params;
  if (!(await isClientUser(clientId))) {
    return NextResponse.json({ error: "Cliente não encontrada." }, { status: 404 });
  }

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Nota inválida." }, { status: 400 });
  }
  // Notas são internas, mas não devem virar cadastro de contato fora da plataforma.
  const pii = checkPersonalContact(parsed.data.body);
  if (!pii.ok) {
    return NextResponse.json({ error: pii.message }, { status: 422 });
  }

  const note = await createClientNote({
    clientId,
    authorId: guard.session.user.id,
    body: parsed.data.body,
    pinned: parsed.data.pinned,
  });
  await writeStaffAuditLog({
    actorId: guard.session.user.id,
    action: "CLIENT_NOTE_CREATED",
    targetId: clientId,
    ip: extractClientIp(request),
    metadata: { noteId: note.id },
  });
  return NextResponse.json({ note }, { status: 201 });
}
