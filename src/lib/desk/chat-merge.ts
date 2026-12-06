/**
 * Junção do histórico do chat da cliente com as mensagens novas vindas do
 * polling incremental (`GET /api/analyses/[id]/chat?after=<id>`).
 *
 * Regras:
 * - Deduplica por `id`: se a mesma mensagem chegar de novo, a versão nova vence
 *   (ex.: anexos processados depois).
 * - Ordem igual à do servidor: `createdAt` crescente e, no empate, `id` crescente.
 * - Sem novidade, devolve o mesmo array (mesma referência) para não re-renderizar.
 */
export type MergeableChatMessage = { id: string; createdAt: string };

function compareMessages(a: MergeableChatMessage, b: MergeableChatMessage): number {
  const ta = Date.parse(a.createdAt);
  const tb = Date.parse(b.createdAt);
  if (ta !== tb) return ta - tb;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function mergeChatMessages<T extends MergeableChatMessage>(
  current: readonly T[],
  incoming: readonly T[],
): T[] {
  if (incoming.length === 0) return current as T[];

  const byId = new Map<string, T>();
  for (const m of current) byId.set(m.id, m);
  let changed = false;
  for (const m of incoming) {
    const prev = byId.get(m.id);
    if (prev !== m) changed = true;
    byId.set(m.id, m);
  }
  if (!changed) return current as T[];

  return [...byId.values()].sort(compareMessages);
}

/** Cursor para o próximo polling: a última mensagem confirmada pelo servidor. */
export function chatCursor(messages: readonly MergeableChatMessage[]): string | null {
  return messages.length > 0 ? messages[messages.length - 1]!.id : null;
}
