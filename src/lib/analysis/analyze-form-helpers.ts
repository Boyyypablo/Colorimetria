/** Helpers puros do fluxo guiado de análise (câmera + chips de intenção). */

export type LightingStatus = {
  level: "low" | "ok" | "high";
  label: string;
};

export type CameraFrameLevel = "low" | "ok" | "high" | "warm_cast";

export type CameraFrameStatus = {
  level: CameraFrameLevel;
  label: string;
  isWarmCast: boolean;
};

export const INTENTION_SUGGESTION_CHIPS: readonly string[] = [
  "Descobrir cores que iluminam meu rosto",
  "Acertar no tom de base e batom",
  "Montar guarda-roupa versátil para o trabalho",
  "Suavizar olheiras no dia a dia",
] as const;

export const INTENTION_SUGGESTION_CHIPS_EN: readonly string[] = [
  "Find colors that brighten my face",
  "Nail my foundation and lipstick shades",
  "Build a versatile work wardrobe",
  "Soften dark circles day to day",
] as const;

export const ANALYSIS_SENDING_STAGES_PT: readonly string[] = [
  "Conferindo luz natural e nitidez da foto",
  "Mapeando subtom, profundidade e contraste",
  "Preparando a prévia da sua cartela",
] as const;

export const ANALYSIS_SENDING_STAGES_EN: readonly string[] = [
  "Checking natural lighting and focus",
  "Mapping undertone, depth, and contrast",
  "Preparing your palette preview",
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

/**
 * Classifica luminosidade + dominante amarelada (lâmpada interna quente) do quadro
 * central da câmera. O limiar de warm cast é conservador para não confundir peles
 * quentes em luz natural com iluminação artificial amarelada.
 */
export function classifyCameraFrame(
  rgb: { r: number; g: number; b: number },
  locale: "pt" | "en" = "pt",
): CameraFrameStatus {
  const isEn = locale === "en";
  const avgLuminance = 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;

  if (avgLuminance < 68) {
    return {
      level: "low",
      label: isEn
        ? "Low light — step closer to a window"
        : "Pouca luz — aproxime-se de uma janela",
      isWarmCast: false,
    };
  }
  if (avgLuminance > 208) {
    return {
      level: "high",
      label: isEn
        ? "Too bright — step out of direct sun or flash"
        : "Luz excessiva — evite sol direto ou flash",
      isWarmCast: false,
    };
  }

  const warmRedBlueGap = rgb.r - rgb.b;
  const warmGreenBlueGap = rgb.g - rgb.b;
  if (warmRedBlueGap >= 54 && warmGreenBlueGap >= 26) {
    return {
      level: "warm_cast",
      label: isEn
        ? "Warm indoor light detected — face a window if you can"
        : "Luz amarelada — vire de frente para uma janela se puder",
      isWarmCast: true,
    };
  }

  return {
    level: "ok",
    label: isEn ? "Balanced natural light" : "Luz equilibrada",
    isWarmCast: false,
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
