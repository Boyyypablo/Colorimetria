import { prisma } from "@/lib/db/prisma";
import { buildAnalysisChatUrl, sendConsultantReplyEmail } from "@/lib/email/mailer";

/** No máximo 1 aviso por e-mail a cada 30 min por conversa. */
export const REPLY_EMAIL_THROTTLE_MS = 30 * 60_000;
/** Folga antes de checar a leitura: com o chat aberto, a cliente lê em ~8 s (polling). */
export const REPLY_EMAIL_DEFAULT_GRACE_MS = 60_000;
const REPLY_EMAIL_MAX_GRACE_SECONDS = 90;

/** `DESK_REPLY_EMAIL_GRACE_SECONDS` (0–90, padrão 60). */
export function replyEmailGraceMs(
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = env.DESK_REPLY_EMAIL_GRACE_SECONDS?.trim();
  if (!raw) return REPLY_EMAIL_DEFAULT_GRACE_MS;
  const seconds = Number(raw);
  if (!Number.isFinite(seconds) || seconds < 0) return REPLY_EMAIL_DEFAULT_GRACE_MS;
  return Math.min(seconds, REPLY_EMAIL_MAX_GRACE_SECONDS) * 1000;
}

export type ReplyEmailOutcome =
  | "sent"
  | "read"
  | "throttled"
  | "not_found"
  | "unverified"
  | "no_link"
  | "failed";

/**
 * Decide e envia o aviso de "a consultora respondeu":
 * - só para resposta pública (role CONSULTANT) desta conversa;
 * - só se a cliente ainda não leu essa resposta (`clientLastReadAt`);
 * - no máximo 1 a cada 30 min por conversa (`clientEmailNotifiedAt`, reserva atômica);
 * - só para e-mail confirmado, com link para a cartela e sem dados da consultora.
 */
export async function processConsultantReplyEmail(
  input: { threadId: string; messageId: string },
  now: () => Date = () => new Date(),
): Promise<ReplyEmailOutcome> {
  const message = await prisma.deskMessage.findUnique({
    where: { id: input.messageId },
    select: { threadId: true, role: true, createdAt: true },
  });
  if (!message || message.threadId !== input.threadId || message.role !== "CONSULTANT") {
    return "not_found";
  }

  const thread = await prisma.deskThread.findUnique({
    where: { id: input.threadId },
    select: { analysisId: true, clientLastReadAt: true, clientEmailNotifiedAt: true },
  });
  if (!thread) return "not_found";
  if (thread.clientLastReadAt && thread.clientLastReadAt >= message.createdAt) return "read";

  const at = now();
  const cutoff = new Date(at.getTime() - REPLY_EMAIL_THROTTLE_MS);
  if (thread.clientEmailNotifiedAt && thread.clientEmailNotifiedAt > cutoff) return "throttled";

  const analysis = await prisma.analysis.findUnique({
    where: { id: thread.analysisId },
    select: { user: { select: { email: true, name: true, emailVerifiedAt: true } } },
  });
  const user = analysis?.user;
  if (!user?.email) return "not_found";
  if (!user.emailVerifiedAt) return "unverified";

  const analysisUrl = buildAnalysisChatUrl(thread.analysisId);
  if (!analysisUrl) return "no_link";

  // Reserva atômica: dois avisos simultâneos não passam juntos, e a leitura
  // feita entre a checagem acima e agora também cancela o envio.
  const claim = await prisma.deskThread.updateMany({
    where: {
      id: input.threadId,
      AND: [
        { OR: [{ clientEmailNotifiedAt: null }, { clientEmailNotifiedAt: { lte: cutoff } }] },
        { OR: [{ clientLastReadAt: null }, { clientLastReadAt: { lt: message.createdAt } }] },
      ],
    },
    data: { clientEmailNotifiedAt: at },
  });
  if (claim.count === 0) return "throttled";

  try {
    await sendConsultantReplyEmail({
      to: user.email,
      recipientName: user.name,
      locale: "pt",
      analysisUrl,
    });
    return "sent";
  } catch {
    // Devolve a vaga para a próxima resposta tentar de novo.
    await prisma.deskThread
      .updateMany({
        where: { id: input.threadId, clientEmailNotifiedAt: at },
        data: { clientEmailNotifiedAt: thread.clientEmailNotifiedAt },
      })
      .catch(() => undefined);
    return "failed";
  }
}
