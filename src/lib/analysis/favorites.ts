/**
 * Armazenamento leve de favoritos (cores da paleta e itens de looks) em localStorage,
 * compatível com React 19 `useSyncExternalStore` (sem mismatch de hidratação).
 */

const EMPTY_LIST: readonly string[] = Object.freeze([]);

const listeners = new Set<() => void>();
const snapshotCache = new Map<string, { raw: string | null; list: readonly string[] }>();

export function favoritesStorageKey(
  analysisId: string,
  bucket: "palette" | "looks",
): string {
  return `glowing:fav:${bucket}:${analysisId}`;
}

export function normalizeFavoriteId(value: string): string {
  return value.trim().toUpperCase();
}

export function toggleFavoriteInList(
  current: readonly string[],
  rawId: string,
): string[] {
  const id = normalizeFavoriteId(rawId);
  if (!id) return [...current];
  if (current.includes(id)) {
    return current.filter((item) => item !== id);
  }
  return [...current, id];
}

function emitChange() {
  for (const fn of listeners) fn();
}

export function subscribeFavorites(callback: () => void): () => void {
  listeners.add(callback);
  if (typeof window === "undefined") {
    return () => {
      listeners.delete(callback);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith("glowing:fav:")) {
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

export function getFavoritesServerSnapshot(): readonly string[] {
  return EMPTY_LIST;
}

export function getFavoritesSnapshot(key: string): readonly string[] {
  if (typeof window === "undefined") return EMPTY_LIST;
  try {
    const raw = window.localStorage.getItem(key);
    const cached = snapshotCache.get(key);
    if (cached && cached.raw === raw) {
      return cached.list;
    }
    if (!raw) {
      snapshotCache.set(key, { raw: null, list: EMPTY_LIST });
      return EMPTY_LIST;
    }
    const parsed = JSON.parse(raw);
    const list: readonly string[] = Array.isArray(parsed)
      ? [
          ...new Set(
            parsed
              .filter((v): v is string => typeof v === "string")
              .map(normalizeFavoriteId)
              .filter(Boolean),
          ),
        ]
      : EMPTY_LIST;
    snapshotCache.set(key, { raw, list });
    return list;
  } catch {
    return EMPTY_LIST;
  }
}

export function toggleStoredFavorite(key: string, rawId: string): void {
  if (typeof window === "undefined") return;
  try {
    const current = getFavoritesSnapshot(key);
    const next = toggleFavoriteInList(current, rawId);
    const serialized = JSON.stringify(next);
    window.localStorage.setItem(key, serialized);
    snapshotCache.set(key, { raw: serialized, list: next });
    emitChange();
  } catch {
    // ignora restrição de storage privado
  }
}
