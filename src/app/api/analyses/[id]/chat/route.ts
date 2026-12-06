import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { resolveChatAccess } from "@/lib/desk/chat-access";
import { CHAT_WINDOW_DAYS } from "@/lib/desk/chat-plans";
import {
  getClientChatState,
  getClientChatUpdates,
  markClientChatRead,
  postClientChatWithMeta,
} from "@/lib/desk/client-chat";
import { checkPersonalContact } from "@/lib/desk/pii-filter";
import { formatMoneyFromCents, resolveMarketFromRequest } from "@/lib/i18n/locale";
import { priceCentsForSku } from "@/lib/payments/config";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const maxDuration = 30;

const postBody = z.object({
  body: z.string().trim().min(1).max(2000),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

/** Cursor do polling: id de mensagem (cuid). Inválido → ignorado (histórico completo). */
const afterQuery = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[A-Za-z0-9_-]+$/);

const patchBody = z.object({
  action: z.literal("mark_read"),
  lastMessageId: z.string().trim().min(1).max(120),
});

async function assertOwner(analysisId: string, userId: string) {
  const analysis = await prisma.analysis.findUnique({
    where: { id: analysisId },
    select: { userId: true },
  });
  if (!analysis) return { ok: false as const, status: 404 as const };
  if (analysis.userId !== userId)
    return { ok: false as const, status: 403 as const };
  return { ok: true as const };
}

export async function GET(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const market = resolveMarketFromRequest(request);
  const isEn = market.locale === "en";
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: isEn ? "Not signed in." : "Não autenticada." },
      { status: 401 },
    );
  }

  const { id } = await ctx.params;
  // `?after=<id da última mensagem>`: polling incremental (só o que é novo + estado).
  const afterParam = afterQuery.safeParse(
    new URL(request.url).searchParams.get("after") ?? undefined,
  );
  const after = afterParam.success ? afterParam.data : undefined;
  // Dona + dados em paralelo (1 etapa em vez de 3); nada sai antes de confirmar a dona.
  const [access, chatState, chatAccess] = await Promise.all([
    assertOwner(id, session.user.id),
    after
      ? getClientChatUpdates(id, after)
      : getClientChatState(id).then((s) => ({ ...s, incremental: false })),
    resolveChatAccess(session.user.id, id),
  ]);
  if (!access.ok) {
    return NextResponse.json(
      {
        error:
          access.status === 404
            ? isEn
              ? "Not found."
              : "Não encontrado."
            : isEn
              ? "Access denied."
              : "Sem permissão.",
      },
      { status: access.status },
    );
  }

  return NextResponse.json({
    messages: chatState.messages,
    incremental: chatState.incremental,
    access: chatAccess,
    assignedConsultantName: chatState.assignedConsultantName,
    clientLastSeenMessageId: chatState.clientLastSeenMessageId,
    awaitingReply: chatState.awaitingReply,
    hasUnreadFromConsultant: chatState.hasUnreadFromConsultant,
    firstUnreadMessageId: chatState.firstUnreadMessageId,
    serverNow: chatState.serverNow,
  });
}

export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const market = resolveMarketFromRequest(request);
  const isEn = market.locale === "en";
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: isEn ? "Not signed in." : "Não autenticada." },
      { status: 401 },
    );
  }

  const rl = rateLimit(
    `chat:${session.user.id}:${clientIp(request)}`,
    20,
    60_000,
  );
  if (!rl.ok) {
    return NextResponse.json(
      {
        error: isEn
          ? "Too many messages. Please wait a moment."
          : "Muitas mensagens. Aguarde um momento.",
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
    );
  }

  const { id } = await ctx.params;
  const access = await assertOwner(id, session.user.id);
  if (!access.ok) {
    return NextResponse.json(
      {
        error:
          access.status === 404
            ? isEn
              ? "Not found."
              : "Não encontrado."
            : isEn
              ? "Access denied."
              : "Sem permissão.",
      },
      { status: access.status },
    );
  }

  const parsed = postBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: isEn ? "Invalid message." : "Mensagem inválida." },
      { status: 400 },
    );
  }

  const pii = checkPersonalContact(parsed.data.body);
  if (!pii.ok) {
    return NextResponse.json(
      {
        error: isEn
          ? "For your safety, please do not share phone numbers, emails, social handles, or external contact links here."
          : pii.message,
      },
      { status: 422 },
    );
  }

  const chatAccess = await resolveChatAccess(session.user.id, id);
  if (!chatAccess.canSend) {
    const renewPrice = formatMoneyFromCents(
      priceCentsForSku("CHAT_EXTENSION", market.currency),
      market.currency,
    );
    const days = CHAT_WINDOW_DAYS;
    const msg =
      chatAccess.reason === "analysis_unpaid"
        ? isEn
          ? `Unlock your reading first: it comes with ${days} days of chat with your specialist.`
          : `Libere a avaliação primeiro: ela já vem com ${days} dias de chat com a sua consultora.`
        : chatAccess.reason === "chat_unpaid"
          ? isEn
            ? `Open ${days} days of 1-on-1 chat with your specialist for ${renewPrice} to start the conversation.`
            : `Abra ${days} dias de chat com a sua consultora por ${renewPrice} para iniciar a conversa.`
          : isEn
            ? `Your chat period has ended. Add ${days} more days for ${renewPrice} to keep chatting.`
            : `Seu período de chat terminou. Some mais ${days} dias por ${renewPrice} para continuar a conversa.`;
    return NextResponse.json(
      {
        error: msg,
        code: "CHAT_PAYMENT_REQUIRED",
        access: chatAccess,
      },
      { status: 402 },
    );
  }

  // Atendimento 100% humano: a mensagem vai para a fila do glowing-desk e só a consultora responde.
  await postClientChatWithMeta({
    analysisId: id,
    userId: session.user.id,
    body: parsed.data.body,
    externalLinks: pii.externalLinks,
    idempotencyKey: parsed.data.idempotencyKey,
  });

  const nextState = await getClientChatState(id);
  const messages = nextState.messages;

  return NextResponse.json(
    {
      message: messages[messages.length - 1],
      messages,
      access: chatAccess,
      awaitingReply: nextState.awaitingReply,
      hasUnreadFromConsultant: nextState.hasUnreadFromConsultant,
      firstUnreadMessageId: nextState.firstUnreadMessageId,
      serverNow: nextState.serverNow,
    },
    { status: 201 },
  );
}

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const market = resolveMarketFromRequest(request);
  const isEn = market.locale === "en";
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: isEn ? "Not signed in." : "Não autenticada." },
      { status: 401 },
    );
  }

  const { id } = await ctx.params;
  const access = await assertOwner(id, session.user.id);
  if (!access.ok) {
    return NextResponse.json(
      {
        error:
          access.status === 404
            ? isEn
              ? "Not found."
              : "Não encontrado."
            : isEn
              ? "Access denied."
              : "Sem permissão.",
      },
      { status: access.status },
    );
  }

  const parsed = patchBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: isEn ? "Invalid action." : "Ação inválida." },
      { status: 400 },
    );
  }

  const result = await markClientChatRead(id, parsed.data.lastMessageId);
  return NextResponse.json(result);
}
