/**
 * Aplica a estação escolhida pela consultora às recomendações já salvas da análise.
 *
 * Regras:
 * - Mesma estação prevista (consultora só confirma): mantém tudo, inclusive o ranking
 *   personalizado pela pele medida (rankedUse/rankedAvoid).
 * - Estação diferente: troca as listas pelas da nova estação e REMOVE o que foi calculado
 *   para a estação antiga (rankedUse, rankedAvoid, personalNote, coaching, descrição, dica de
 *   subtom). Quem lê `rankedUse` primeiro (painel e app da cliente) passa a ver a estação nova.
 * - Listas vazias de propósito (objetivo não pedido no upload) continuam vazias.
 */

export type OverrideSeason = {
  id: string;
  namePt: string;
  temperature: string;
  description: string;
  useColors: unknown;
  avoidColors: unknown;
  clothing: unknown;
  lipstick: unknown;
  eyeshadow: unknown;
  base: unknown;
};

const LIST_KEYS = [
  "useColors",
  "avoidColors",
  "clothing",
  "lipstick",
  "eyeshadow",
  "base",
] as const;

const STALE_KEYS = [
  "rankedUse",
  "rankedAvoid",
  "personalNote",
  "coaching",
] as const;

export function undertoneLabelForTemperature(temperature: string): "quente" | "frio" {
  const t = temperature.trim().toLowerCase();
  return t === "warm" || t.includes("quente") ? "quente" : "frio";
}

export function undertoneHintForSeason(season: {
  id: string;
  temperature: string;
}): string {
  if (season.id === "bright_winter") {
    return "Metais mistos (ouro, prata, platina) com acabamento brilhante; dourado funciona bem em joias, com cuidado em roupa perto do rosto.";
  }
  return undertoneLabelForTemperature(season.temperature) === "quente"
    ? "Prefira metais dourados e tons terrosos/amarelados."
    : "Prefira metais prateados e tons rosados/azulados.";
}

function asRecord(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === "object" && !Array.isArray(raw)
    ? { ...(raw as Record<string, unknown>) }
    : {};
}

export function applySeasonOverride(
  previousRecommendations: unknown,
  season: OverrideSeason,
  current: { predictedSeasonId: string | null; overrideSeasonId: string | null },
): Record<string, unknown> {
  const prev = asRecord(previousRecommendations);
  const effectiveBefore = current.overrideSeasonId ?? current.predictedSeasonId;

  // Confirmação da mesma estação que já vale: nada a trocar.
  if (effectiveBefore && effectiveBefore === season.id) {
    return prev;
  }

  const next: Record<string, unknown> = { ...prev };
  for (const key of STALE_KEYS) delete next[key];

  for (const key of LIST_KEYS) {
    const before = prev[key];
    const intentionallyEmpty = Array.isArray(before) && before.length === 0;
    if (intentionallyEmpty) continue;
    next[key] = season[key];
  }

  next.seasonId = season.id;
  next.seasonName = season.namePt;
  next.description = season.description;
  next.undertoneHint = undertoneHintForSeason(season);
  return next;
}
