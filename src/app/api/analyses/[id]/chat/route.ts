import { NextResponse } from "next/server";
import { z } from "zod";
import { generateConsultantChatReply } from "@/lib/ai/consultant-chat";
import { isConsultantChatAiConfigured } from "@/lib/ai/consultant-chat-provider";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/prisma";
import { resolveChatAccess } from "@/lib/desk/chat-access";
import {
  getClientChatState,
  markClientChatRead,
  postClientChatWithMeta,
  saveAiConsultantChatReply,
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

  const [chatState, chatAccess] = await Promise.all([
    getClientChatState(id),
    resolveChatAccess(session.user.id, id),
  ]);
  return NextResponse.json({
    messages: chatState.messages,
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
    const msg =
      chatAccess.reason === "analysis_unpaid"
        ? isEn
          ? "Unlock your reading first, then add 3 days of chat with your specialist whenever you’d like."
          : "Libere a avaliação primeiro e depois adicione 3 dias de chat com a sua consultora quando quiser."
        : chatAccess.reason === "chat_unpaid"
          ? isEn
            ? `Unlock 3 days of 1-on-1 chat with your specialist for ${renewPrice} to start the conversation.`
            : `Libere 3 dias de chat com a sua consultora por ${renewPrice} para iniciar a conversa.`
          : isEn
            ? `Your 3 days of chat have ended. Add 3 more days for ${renewPrice} to keep chatting.`
            : `Estes 3 dias chegaram ao fim. Libere mais 3 dias de chat por ${renewPrice} para continuar a conversa.`;
    return NextResponse.json(
      {
        error: msg,
        code: "CHAT_PAYMENT_REQUIRED",
        access: chatAccess,
      },
      { status: 402 },
    );
  }

  const posted = await postClientChatWithMeta({
    analysisId: id,
    userId: session.user.id,
    body: parsed.data.body,
    externalLinks: pii.externalLinks,
    idempotencyKey: parsed.data.idempotencyKey,
  });

  if (posted.aiEligible && isConsultantChatAiConfigured()) {
    try {
      const aiResult = await generateConsultantChatReply({
        analysisId: id,
        threadId: posted.threadId,
        latestClientMessage: parsed.data.body,
        locale: market.locale,
      });
      if (aiResult.ok) {
        await saveAiConsultantChatReply({
          threadId: posted.threadId,
          body: aiResult.reply,
          provider: aiResult.provider,
          model: aiResult.model,
          cardIds: aiResult.cardIds,
        });
      } else if (aiResult.reason !== "disabled") {
        console.warn("[chat-ai] fallback para atendimento humano:", aiResult.reason);
      }
    } catch (err) {
      console.warn(
        "[chat-ai] erro inesperado ao responder no chat:",
        err instanceof Error ? err.message : "unknown",
      );
    }
  }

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
