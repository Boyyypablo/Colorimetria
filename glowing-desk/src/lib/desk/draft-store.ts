/**
 * Rascunhos do compositor salvos no navegador (localStorage), por consultora.
 * Só texto: imagens anexadas não sobrevivem ao recarregar.
 */

export type StoredDraft = { reply: string; note: string; savedAt: number };
export type StoredDrafts = Record<string, StoredDraft>;

export const DRAFT_TTL_MS = 14 * 24 * 60 * 60 * 1000;
export const DRAFT_MAX_THREADS = 50;

function isStoredDraft(v: unknown): v is StoredDraft {
  if (!v || typeof v !== "object") return false;
  const d = v as Record<string, unknown>;
  return (
    typeof d.reply === "string" &&
    typeof d.note === "string" &&
    typeof d.savedAt === "number"
  );
}

/** Remove rascunhos vazios, antigos (> 14 dias) e o excesso (mantém os 50 mais recentes). */
export function pruneDraftStore(
  drafts: StoredDrafts,
  now: number = Date.now(),
): StoredDrafts {
  const entries = Object.entries(drafts)
    .filter(
      ([, d]) =>
        isStoredDraft(d) &&
        (d.reply.trim() || d.note.trim()) &&
        now - d.savedAt <= DRAFT_TTL_MS,
    )
    .sort(([, a], [, b]) => b.savedAt - a.savedAt)
    .slice(0, DRAFT_MAX_THREADS)
    .map(([id, d]) => [
      id,
      { reply: d.reply.slice(0, 2000), note: d.note.slice(0, 2000), savedAt: d.savedAt },
    ]);
  return Object.fromEntries(entries);
}

export function parseDraftStore(raw: string | null): StoredDrafts | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const out: StoredDrafts = {};
    for (const [id, d] of Object.entries(parsed as Record<string, unknown>)) {
      if (isStoredDraft(d)) out[id] = d;
    }
    return pruneDraftStore(out);
  } catch {
    return null;
  }
}

export function loadDraftStore(key: string): StoredDrafts | null {
  try {
    return parseDraftStore(window.localStorage.getItem(key));
  } catch {
    return null;
  }
}

export function saveDraftStore(key: string, drafts: StoredDrafts): void {
  try {
    if (Object.keys(drafts).length === 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(drafts));
    }
  } catch {
    /* localStorage cheio ou bloqueado: rascunho fica só na memória */
  }
}
