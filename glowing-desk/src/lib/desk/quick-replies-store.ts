import { prisma } from "@/lib/db/prisma";
import type { QuickReplyRecord } from "./quick-replies";
export { canEditQuickReply } from "./quick-replies";

const SELECT = {
  id: true,
  title: true,
  body: true,
  ownerId: true,
  sortOrder: true,
} as const;

/** Respostas visíveis para a consultora: as dela + as da equipe. */
export async function listQuickRepliesFor(
  userId: string,
): Promise<QuickReplyRecord[]> {
  return prisma.deskQuickReply.findMany({
    where: { OR: [{ ownerId: userId }, { ownerId: null }] },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: SELECT,
  });
}

export async function createQuickReply(input: {
  title: string;
  body: string;
  ownerId: string | null;
}): Promise<QuickReplyRecord> {
  const last = await prisma.deskQuickReply.findFirst({
    where: { ownerId: input.ownerId },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  return prisma.deskQuickReply.create({
    data: {
      title: input.title,
      body: input.body,
      ownerId: input.ownerId,
      sortOrder: (last?.sortOrder ?? 0) + 10,
    },
    select: SELECT,
  });
}

export async function findQuickReply(id: string) {
  return prisma.deskQuickReply.findUnique({ where: { id }, select: SELECT });
}

export async function updateQuickReply(
  id: string,
  data: { title?: string; body?: string; sortOrder?: number },
): Promise<QuickReplyRecord> {
  return prisma.deskQuickReply.update({ where: { id }, data, select: SELECT });
}

export async function deleteQuickReply(id: string): Promise<void> {
  await prisma.deskQuickReply.delete({ where: { id } });
}
