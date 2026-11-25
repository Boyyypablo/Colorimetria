import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getFreshUserRole, isStaffRole } from "@/lib/auth-helpers";
import { prisma } from "@/lib/db/prisma";
import { parseStoredAttachments } from "@/lib/desk/attachments";
import { readUpload } from "@/lib/storage/local";

type Params = { params: Promise<{ messageId: string; attachmentId: string }> };

/**
 * Rota autenticada para anexos de imagem do atendimento.
 * Autoriza exclusivamente a dona da análise vinculada ou staff validado direto no banco.
 */
export async function GET(_request: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Faça login para continuar." },
      { status: 401 },
    );
  }

  const { messageId, attachmentId } = await params;

  const message = await prisma.deskMessage.findUnique({
    where: { id: messageId },
    select: {
      id: true,
      role: true,
      attachments: true,
      thread: { select: { analysisId: true } },
    },
  });
  if (!message) {
    return NextResponse.json(
      { error: "Imagem não encontrada." },
      { status: 404 },
    );
  }

  const analysis = await prisma.analysis.findUnique({
    where: { id: message.thread.analysisId },
    select: { userId: true },
  });
  if (!analysis) {
    return NextResponse.json(
      { error: "Imagem não encontrada." },
      { status: 404 },
    );
  }

  const isOwner = analysis.userId === session.user.id;
  const isStaff = isOwner
    ? false
    : isStaffRole(await getFreshUserRole(session.user.id));

  if (!isOwner && !isStaff) {
    return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
  }

  // Notas internas nunca são acessíveis para contas cliente
  if (message.role === "SYSTEM" && !isStaff) {
    return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
  }

  const list = parseStoredAttachments(message.attachments);
  const found = list.find((a) => a.id === attachmentId);
  if (!found) {
    return NextResponse.json(
      { error: "Imagem não encontrada." },
      { status: 404 },
    );
  }

  try {
    const buffer = await readUpload(found.storagePath);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": found.mime,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Imagem indisponível." },
      { status: 404 },
    );
  }
}
