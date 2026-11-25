/** Helpers puros do fluxo guiado de análise (câmera + chips de intenção). */

export type LightingStatus = {
  level: "low" | "ok" | "high";
  label: string;
};

export const INTENTION_SUGGESTION_CHIPS: readonly string[] = [
  "Descobrir cores que iluminam meu rosto",
  "Acertar no tom de base e batom",
  "Montar guarda-roupa versátil para o trabalho",
  "Suavizar olheiras no dia a dia",
] as const;

/** Classifica a luminosidade média (0–255) capturada do vídeo da câmera. */
export function classifyCameraLuminance(avgLuminance: number): LightingStatus {
  if (avgLuminance < 68) {
    return {
      level: "low",
      label: "Pouca luz — aproxime-se de uma janela",
    };
  }
  if (avgLuminance > 208) {
    return {
      level: "high",
      label: "Luz excessiva — evite sol direto ou flash",
    };
  }
  return {
    level: "ok",
    label: "Luz adequada",
  };
}

/** Preenche ou complementa a intenção ao clicar em um chip de sugestão. */
export function applyIntentionChip(
  current: string,
  chip: string,
  maxLength = 600,
): string {
  const trimmed = current.trim();
  if (!trimmed) return chip.slice(0, maxLength);

  if (trimmed.toLowerCase().includes(chip.toLowerCase())) {
    return current;
  }

  const separator = /[.!?]$/.test(trimmed) ? " " : ". ";
  return `${trimmed}${separator}${chip}`.slice(0, maxLength);
}
