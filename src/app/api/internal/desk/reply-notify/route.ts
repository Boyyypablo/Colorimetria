import { after, NextResponse } from "next/server";
import { z } from "zod";
import {
  DESK_NOTIFY_HEADER,
  deskNotifySecret,
  verifyDeskNotify,
} from "@/lib/desk/desk-notify-signature";
import { processConsultantReplyEmail, replyEmailGraceMs } from "@/lib/desk/reply-email";

/** Folga de até 90 s + envio do e-mail rodam em `after()` depois da resposta 202. */
export const maxDuration = 120;

const idSchema = z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);
const bodySchema = z.object({ threadId: idSchema, messageId: idSchema }).strict();

/**
 * Aviso do painel (glowing-desk): a consultora respondeu. Só aceita chamada
 * assinada com DESK_NOTIFY_SECRET; o e-mail sai (ou não) em segundo plano.
 */
export async function POST(request: Request) {
  const secret = deskNotifySecret();
  if (!secret) {
    return NextResponse.json({ error: "Aviso desativado." }, { status: 503 });
  }

  const raw = await request.text();
  if (raw.length > 512) {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 413 });
  }
  if (!verifyDeskNotify(secret, request.headers.get(DESK_NOTIFY_HEADER), raw)) {
    return NextResponse.json({ error: "Assinatura inválida." }, { status: 401 });
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }

  const graceMs = replyEmailGraceMs();
  after(async () => {
    if (graceMs > 0) await new Promise((resolve) => setTimeout(resolve, graceMs));
    try {
      const outcome = await processConsultantReplyEmail(parsed.data);
      console.info(`[desk-reply-email] conversa=${parsed.data.threadId} resultado=${outcome}`);
    } catch {
      console.error(`[desk-reply-email] conversa=${parsed.data.threadId} resultado=erro`);
    }
  });

  return NextResponse.json({ accepted: true }, { status: 202 });
}
