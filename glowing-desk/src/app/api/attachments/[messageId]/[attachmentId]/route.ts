import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { parseStoredAttachments } from "@/lib/desk/attachments";
import { getDeskSession } from "@/lib/security/session";
import { readUpload } from "@/lib/storage/local";

export const runtime = "nodejs";

type Params = { params: Promise<{ messageId: string; attachmentId: string }> };

export async function GET(_request: Request, { params }: Params) {
  const session = await getDeskSession({ requireVerified: true });
  if (!session) {
    return NextResponse.json({ error: "Não autenticada." }, { status: 401 });
  }

  const { messageId, attachmentId } = await params;
  const message = await prisma.deskMessage.findUnique({
    where: { id: messageId },
    select: { id: true, attachments: true },
  });
  if (!message) {
    return NextResponse.json(
      { error: "Imagem não encontrada." },
      { status: 404 },
    );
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
