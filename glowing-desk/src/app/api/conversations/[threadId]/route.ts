import { randomUUID } from "node:crypto";
import { after, NextResponse } from "next/server";
import sharp from "sharp";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import {
  ATTACHMENT_ERRORS,
  MAX_ATTACHMENTS_PER_MESSAGE,
  extensionForAttachmentMime,
  validateAttachmentBuffer,
  type StoredDeskAttachment,
} from "@/lib/desk/attachments";
import {
  getConsultantConversation,
  getConversationQueueItem,
  markConversationReadByConsultant,
  replyToConversation,
  saveInternalNote,
  updateConversationStatus,
} from "@/lib/desk/consultant-inbox";
import { notifyClientAppOfReply } from "@/lib/desk/notify-client-app";
import { checkPersonalContact } from "@/lib/desk/pii-filter";
import { writeStaffAuditLog } from "@/lib/security/audit";
import {
  extractClientIp,
  verifySameOriginRequest,
} from "@/lib/security/csrf";
import { getDeskSession } from "@/lib/security/session";
import { deleteUpload, saveUserImage } from "@/lib/storage/local";

export const runtime = "nodejs";

type Params = { params: Promise<{ threadId: string }> };

const jsonPostSchema = z.object({
  mode: z.enum(["reply", "internal_note"]).default("reply"),
  body: z.string().trim().min(1).max(2000),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("mark_read") }),
  z.object({
    action: z.literal("assign"),
    expectedAssigneeId: z.string().nullable().optional(),
  }),
  z.object({ action: z.literal("archive") }),
  z.object({ action: z.literal("unarchive") }),
  z.object({
    action: z.literal("transfer"),
    toConsultantId: z.string().min(1),
    note: z.string().max(500).optional(),
    expectedAssigneeId: z.string().nullable().optional(),
  }),
]);

async function stripMetadataAndNormalize(
  buffer: Buffer,
  mime: "image/jpeg" | "image/png" | "image/webp",
): Promise<Buffer> {
  const pipeline = sharp(buffer).rotate();
  if (mime === "image/png") {
    return pipeline.png({ compressionLevel: 8 }).toBuffer();
  }
  if (mime === "image/webp") {
    return pipeline.webp({ quality: 88 }).toBuffer();
  }
  return pipeline.jpeg({ quality: 88 }).toBuffer();
}

export async function GET(request: Request, { params }: Params) {
  const session = await getDeskSession({ requireVerified: true });
  if (!session) {
    return NextResponse.json(
      { error: "Faça login com 2FA para continuar." },
      { status: 401 },
    );
  }

  const { threadId } = await params;
  const before = new URL(request.url).searchParams.get("before") || undefined;
  const detail = await getConsultantConversation(threadId, { before });
  if (!detail) {
    return NextResponse.json(
      { error: "Conversa não encontrada." },
      { status: 404 },
    );
  }
  return NextResponse.json(detail);
}

/**
 * Resposta enviada com o chat da cliente encerrado (permitido, com aviso no painel):
 * fica registrada na auditoria para acompanhamento.
 */
async function auditReplyAfterClose(input: {
  inserted: boolean;
  canClientSend: boolean | undefined;
  consultantId: string;
  threadId: string;
  ip: string;
}) {
  if (!input.inserted || input.canClientSend !== false) return;
  await writeStaffAuditLog({
    actorId: input.consultantId,
    action: "REPLY_AFTER_CLOSE",
    targetId: input.threadId,
    ip: input.ip,
    metadata: { afterClose: true },
  });
}

/**
 * Depois de responder à consultora, avisa o app da cliente (e-mail "sua consultora
 * respondeu", decidido lá). Só para resposta nova; nunca atrasa nem derruba o envio.
 */
function scheduleClientReplyNotice(threadId: string, messageId: string | null) {
  if (!messageId) return;
  after(() => notifyClientAppOfReply({ threadId, messageId }));
}

export async function POST(request: Request, { params }: Params) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 403 });
  }

  const session = await getDeskSession({ requireVerified: true });
  if (!session) {
    return NextResponse.json(
      { error: "Faça login com 2FA para continuar." },
      { status: 401 },
    );
  }

  const { threadId } = await params;
  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        { error: ATTACHMENT_ERRORS.uploadFailed },
        { status: 400 },
      );
    }

    const modeRaw = String(formData.get("mode") || "reply");
    if (modeRaw !== "reply") {
      return NextResponse.json(
        { error: "Anexos só estão disponíveis ao responder à cliente." },
        { status: 400 },
      );
    }

    const body = String(formData.get("body") || "").trim();
    const idempotencyKey =
      String(formData.get("idempotencyKey") || "").trim() || undefined;
    const files = formData
      .getAll("images")
      .filter((entry): entry is File => entry instanceof File && entry.size > 0);

    if (body.length > 2000) {
      return NextResponse.json(
        { error: "A mensagem excede o limite de 2.000 caracteres." },
        { status: 400 },
      );
    }
    if (!body && files.length === 0) {
      return NextResponse.json(
        { error: "Escreva uma mensagem ou adicione ao menos uma imagem." },
        { status: 400 },
      );
    }
    if (files.length > MAX_ATTACHMENTS_PER_MESSAGE) {
      return NextResponse.json(
        { error: ATTACHMENT_ERRORS.tooMany },
        { status: 400 },
      );
    }

    let externalLinks: string[] = [];
    if (body) {
      const pii = checkPersonalContact(body);
      if (!pii.ok) {
        return NextResponse.json({ error: pii.message }, { status: 422 });
      }
      externalLinks = pii.externalLinks;
    }

    const threadRow = await prisma.deskThread.findUnique({
      where: { id: threadId },
      select: { id: true, analysisId: true, archivedAt: true },
    });
    if (!threadRow) {
      return NextResponse.json(
        { error: "Conversa não encontrada." },
        { status: 404 },
      );
    }
    if (threadRow.archivedAt) {
      return NextResponse.json(
        { error: "Reabra a conversa antes de responder." },
        { status: 409 },
      );
    }

    const analysis = await prisma.analysis.findUnique({
      where: { id: threadRow.analysisId },
      select: { userId: true },
    });
    if (!analysis) {
      return NextResponse.json(
        { error: "Conversa não encontrada." },
        { status: 404 },
      );
    }

    const savedPaths: string[] = [];
    const attachments: StoredDeskAttachment[] = [];

    try {
      for (const file of files) {
        const rawBuf = Buffer.from(await file.arrayBuffer());
        const validation = validateAttachmentBuffer({
          name: file.name,
          size: file.size,
          bytes: rawBuf,
        });
        if (!validation.ok) {
          await Promise.all(savedPaths.map((p) => deleteUpload(p)));
          return NextResponse.json(
            { error: validation.message },
            { status: 400 },
          );
        }

        const cleanBuf = await stripMetadataAndNormalize(
          rawBuf,
          validation.mime,
        );
        const ext = extensionForAttachmentMime(validation.mime);
        const storagePath = await saveUserImage(analysis.userId, cleanBuf, ext);
        savedPaths.push(storagePath);

        attachments.push({
          id: randomUUID(),
          storagePath,
          name: file.name.slice(0, 120) || `imagem.${ext}`,
          mime: validation.mime,
          size: cleanBuf.length,
        });
      }

      const { detail, inserted, messageId } = await replyToConversation({
        threadId,
        consultantId: session.user.id,
        body,
        attachments,
        externalLinks,
        idempotencyKey,
      });
      if (!inserted) {
        // Reenvio da mesma mensagem: descarta as imagens duplicadas recém-salvas.
        await Promise.all(savedPaths.map((p) => deleteUpload(p)));
      }
      await auditReplyAfterClose({
        inserted,
        canClientSend: detail.thread.canClientSend,
        consultantId: session.user.id,
        threadId,
        ip: extractClientIp(request),
      });
      scheduleClientReplyNotice(threadId, messageId);
      return NextResponse.json(detail, { status: 201 });
    } catch {
      await Promise.all(savedPaths.map((p) => deleteUpload(p)));
      return NextResponse.json(
        { error: ATTACHMENT_ERRORS.uploadFailed },
        { status: 500 },
      );
    }
  }

  const parsed = jsonPostSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json({ error: "Mensagem inválida." }, { status: 400 });
  }

  try {
    if (parsed.data.mode === "internal_note") {
      const detail = await saveInternalNote({
        threadId,
        consultantId: session.user.id,
        body: parsed.data.body,
        idempotencyKey: parsed.data.idempotencyKey,
      });
      return NextResponse.json(detail, { status: 201 });
    }

    const pii = checkPersonalContact(parsed.data.body);
    if (!pii.ok) {
      return NextResponse.json({ error: pii.message }, { status: 422 });
    }

    const { detail, inserted, messageId } = await replyToConversation({
      threadId,
      consultantId: session.user.id,
      body: parsed.data.body,
      externalLinks: pii.externalLinks,
      idempotencyKey: parsed.data.idempotencyKey,
    });
    await auditReplyAfterClose({
      inserted,
      canClientSend: detail.thread.canClientSend,
      consultantId: session.user.id,
      threadId,
      ip: extractClientIp(request),
    });
    scheduleClientReplyNotice(threadId, messageId);
    return NextResponse.json(detail, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "THREAD_NOT_FOUND") {
      return NextResponse.json(
        { error: "Conversa não encontrada." },
        { status: 404 },
      );
    }
    if (err instanceof Error && err.message === "THREAD_ARCHIVED") {
      return NextResponse.json(
        { error: "Reabra a conversa antes de responder." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Não foi possível enviar a mensagem." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request, { params }: Params) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 403 });
  }

  const session = await getDeskSession({ requireVerified: true });
  if (!session) {
    return NextResponse.json(
      { error: "Faça login com 2FA para continuar." },
      { status: 401 },
    );
  }

  const { threadId } = await params;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  }

  const ip = extractClientIp(request);

  try {
    if (parsed.data.action === "mark_read") {
      // Só o item da fila: o painel já tem as mensagens (evita remontar a conversa).
      await markConversationReadByConsultant(threadId);
      const thread = await getConversationQueueItem(threadId);
      if (!thread) {
        return NextResponse.json(
          { error: "Conversa não encontrada." },
          { status: 404 },
        );
      }
      return NextResponse.json({ thread });
    }

    const detail = await updateConversationStatus({
      threadId,
      consultantId: session.user.id,
      action: parsed.data.action,
      toConsultantId:
        parsed.data.action === "transfer"
          ? parsed.data.toConsultantId
          : undefined,
      note: parsed.data.action === "transfer" ? parsed.data.note : undefined,
      expectedAssigneeId:
        "expectedAssigneeId" in parsed.data
          ? parsed.data.expectedAssigneeId
          : undefined,
    });

    const auditActionMap = {
      assign: "THREAD_ASSIGN",
      transfer: "THREAD_TRANSFER",
      archive: "THREAD_ARCHIVE",
      unarchive: "THREAD_UNARCHIVE",
    } as const;

    await writeStaffAuditLog({
      actorId: session.user.id,
      action: auditActionMap[parsed.data.action],
      targetId: threadId,
      ip,
      metadata:
        parsed.data.action === "transfer"
          ? { toConsultantId: parsed.data.toConsultantId }
          : undefined,
    });

    return NextResponse.json(detail);
  } catch (err) {
    if (err instanceof Error && err.message === "THREAD_NOT_FOUND") {
      return NextResponse.json(
        { error: "Conversa não encontrada." },
        { status: 404 },
      );
    }
    if (err instanceof Error && err.message === "ASSIGNEE_CONFLICT") {
      const current = await getConsultantConversation(threadId);
      return NextResponse.json(
        {
          error: "A responsável desta conversa já foi alterada.",
          code: "ASSIGNEE_CONFLICT",
          detail: current,
        },
        { status: 409 },
      );
    }
    if (
      err instanceof Error &&
      (err.message === "TARGET_NOT_FOUND" ||
        err.message === "INVALID_TRANSFER_TARGET")
    ) {
      return NextResponse.json(
        { error: "Escolha uma consultora válida para o encaminhamento." },
        { status: 400 },
      );
    }
    if (err instanceof Error && err.message === "THREAD_ARCHIVED") {
      return NextResponse.json(
        { error: "Reabra a conversa antes de realizar esta ação." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Não foi possível atualizar a conversa." },
      { status: 500 },
    );
  }
}
