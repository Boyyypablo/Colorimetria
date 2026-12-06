/**
 * Respostas rápidas do painel (editáveis, salvas em DeskQuickReply).
 * Este arquivo roda no navegador: só preenche os marcadores — sem acesso ao banco.
 *
 * Marcadores aceitos no texto:
 * - {saudacao} → "Olá, Ana!" (ou "Olá!" sem nome)
 * - {nome}     → primeiro nome (ou vazio)
 * - {cartela}  → "cartela Inverno Frio" (ou "sua cartela")
 * - {estacao}  → "Inverno Frio" (ou "sua estação")
 */

export type QuickReplyRecord = {
  id: string;
  title: string;
  body: string;
  /** null = resposta da equipe (editada por ADMIN). */
  ownerId: string | null;
  sortOrder: number;
};

export type QuickReplyTemplate = {
  id: string;
  label: string;
  body: string;
  shared: boolean;
};

export const QUICK_REPLY_PLACEHOLDERS = [
  { token: "{saudacao}", hint: "Olá, Ana!" },
  { token: "{nome}", hint: "Ana" },
  { token: "{cartela}", hint: "cartela Inverno Frio" },
  { token: "{estacao}", hint: "Inverno Frio" },
] as const;

export const QUICK_REPLY_TITLE_MAX = 60;
export const QUICK_REPLY_BODY_MAX = 1500;

export function extractFirstName(clientName?: string | null): string | null {
  const cleaned = (clientName || "").trim();
  if (!cleaned || cleaned.includes("@")) return null;
  if (cleaned.toLowerCase() === "cliente") return null;
  const first = cleaned.split(/\s+/)[0]?.trim();
  return first && first.length >= 2 ? first : null;
}

export function renderQuickReply(
  body: string,
  ctx: { clientName?: string | null; seasonName?: string | null },
): string {
  const firstName = extractFirstName(ctx.clientName);
  const season = ctx.seasonName?.trim() || null;
  return body
    .replace(/\{saudacao\}/g, firstName ? `Olá, ${firstName}!` : "Olá!")
    .replace(/\{nome\}/g, firstName ?? "")
    .replace(/\{cartela\}/g, season ? `cartela ${season}` : "sua cartela")
    .replace(/\{estacao\}/g, season ?? "sua estação")
    .replace(/ {2,}/g, " ")
    .replace(/ ([,.!?])/g, "$1")
    .trim();
}

/** Lista para o menu: as da consultora primeiro, depois as da equipe. */
export function buildQuickReplies(
  records: QuickReplyRecord[],
  ctx: { clientName?: string | null; seasonName?: string | null },
): QuickReplyTemplate[] {
  return [...records]
    .sort((a, b) => {
      const aShared = a.ownerId === null ? 1 : 0;
      const bShared = b.ownerId === null ? 1 : 0;
      if (aShared !== bShared) return aShared - bShared;
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return a.title.localeCompare(b.title, "pt-BR");
    })
    .map((r) => ({
      id: r.id,
      label: r.title,
      body: renderQuickReply(r.body, ctx),
      shared: r.ownerId === null,
    }));
}

/** Quem pode editar: a dona; respostas da equipe só ADMIN. */
export function canEditQuickReply(
  record: { ownerId: string | null },
  actor: { id: string; role: string },
): boolean {
  if (record.ownerId === null) return actor.role === "ADMIN";
  return record.ownerId === actor.id;
}
