import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { deleteClientNote, updateClientNote } from "@/lib/desk/client-dossier";
import { checkPersonalContact } from "@/lib/desk/pii-filter";
import { guardDeskRequest } from "@/lib/security/api-guard";
import { writeStaffAuditLog } from "@/lib/security/audit";
import { extractClientIp } from "@/lib/security/csrf";
import { isAdminRole, type ActiveDeskSession } from "@/lib/security/session";

export const runtime = "nodejs";

type Params = { params: Promise<{ clientId: string; noteId: string }> };

/** Texto e exclusão: só a autora ou ADMIN. Fixar/desafixar: toda a equipe. */
async function canChangeNoteContent(
  session: ActiveDeskSession,
  clientId: string,
  noteId: string,
): Promise<"ok" | "missing" | "forbidden"> {
  const note = await prisma.clientNote.findFirst({
    where: { id: noteId, clientId },
    select: { authorId: true },
  });
  if (!note) return "missing";
  if (isAdminRole(session.user.role) || note.authorId === session.user.id) {
    return "ok";
  }
  return "forbidden";
}

function denied(state: "missing" | "forbidden") {
  return state === "missing"
    ? NextResponse.json({ error: "Nota não encontrada." }, { status: 404 })
    : NextResponse.json(
        { error: "Só a autora da nota (ou uma administradora) pode alterá-la." },
        { status: 403 },
      );
}

const patchSchema = z
  .object({
    body: z.string().trim().min(1).max(1000).optional(),
    pinned: z.boolean().optional(),
  })
  .refine((v) => v.body !== undefined || v.pinned !== undefined);

export async function PATCH(request: Request, { params }: Params) {
  const guard = await guardDeskRequest(request);
  if (!guard.ok) return guard.response;
  const { clientId, noteId } = await params;

  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Nota inválida." }, { status: 400 });
  }
  if (parsed.data.body !== undefined) {
    const allowed = await canChangeNoteContent(guard.session, clientId, noteId);
    if (allowed !== "ok") return denied(allowed);
  }
  if (parsed.data.body) {
    const pii = checkPersonalContact(parsed.data.body);
    if (!pii.ok) {
      return NextResponse.json({ error: pii.message }, { status: 422 });
    }
  }

  const note = await updateClientNote({ clientId, noteId, ...parsed.data });
  if (!note) {
    return NextResponse.json({ error: "Nota não encontrada." }, { status: 404 });
  }
  await writeStaffAuditLog({
    actorId: guard.session.user.id,
    action: "CLIENT_NOTE_UPDATED",
    targetId: clientId,
    ip: extractClientIp(request),
    metadata: { noteId },
  });
  return NextResponse.json({ note });
}

export async function DELETE(request: Request, { params }: Params) {
  const guard = await guardDeskRequest(request);
  if (!guard.ok) return guard.response;
  const { clientId, noteId } = await params;
  const allowed = await canChangeNoteContent(guard.session, clientId, noteId);
  if (allowed !== "ok") return denied(allowed);

  const removed = await deleteClientNote({ clientId, noteId });
  if (!removed) {
    return NextResponse.json({ error: "Nota não encontrada." }, { status: 404 });
  }
  await writeStaffAuditLog({
    actorId: guard.session.user.id,
    action: "CLIENT_NOTE_DELETED",
    targetId: clientId,
    ip: extractClientIp(request),
    metadata: { noteId },
  });
  return NextResponse.json({ ok: true });
}
